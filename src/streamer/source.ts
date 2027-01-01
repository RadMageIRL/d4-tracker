// The timers Streamer Mode offers, and what each one says at a moment. Times, places and bosses come
// from the same engine as the cards; nothing is worked out a second time here.
//
// The ids are part of overlay addresses people keep in OBS: add to them, never rename one.

import { SHARED_SIGHTINGS } from '../data';
import * as Clock from '../engine/clock';
import { eventStatus, hasExtraSpawn, trackName, type EventDefinition, type EventDetails, type EventKind, type TrackId } from '../engine/events';
import type { Fact } from '../engine/facts';
import type { Occurrence } from '../engine/schedule';
import { activeOccurrence, lastStart, nextStart } from '../engine/segments';
import { createDetailsSource, RADAR_GRACE_MS, scheduleSource } from '../tracker';
import { timelineItems } from '../ui/timeline';
import type { StreamerItem, StreamerRow, StreamerSource } from './shared';

const ICON: Record<EventKind, string> = { helltide: 'flame', worldBoss: 'boss', legion: 'swords' };
const AHEAD_MS = 48 * 3600000; // far enough for the longest list of World Bosses
/** The single events, and which of an event's tracks each one follows. */
const EVENTS: Record<string, { kind: EventKind; track?: TrackId }> = {
  helltide: { kind: 'helltide', track: 'base' },
  'helltide-expansion': { kind: 'helltide', track: 'expansion' },
  'world-boss': { kind: 'worldBoss' },
  legion: { kind: 'legion' },
};
/** The lists: of one event or of all (null), and whether what runs now comes first. */
const LISTS: Record<string, { kind: EventKind | null; running: boolean }> = {
  'all-events': { kind: null, running: true },
  'next-events': { kind: null, running: false },
  'next-helltide': { kind: 'helltide', running: false },
  'next-world-boss': { kind: 'worldBoss', running: false },
  'next-legion': { kind: 'legion', running: false },
};

const ITEMS: StreamerItem[] = [
  { id: 'helltide', name: 'Helltide', note: 'Base game', icon: ICON.helltide },
  { id: 'helltide-expansion', name: 'Helltide in Nahantu or Skovos', icon: ICON.helltide },
  { id: 'world-boss', name: 'World Boss', icon: ICON.worldBoss },
  { id: 'legion', name: 'Legion', icon: ICON.legion },
];
const LIST_ITEMS: StreamerItem[] = [
  { id: 'all-events', name: 'Everything: now, then next', icon: 'calendar', list: true },
  { id: 'next-events', name: 'Everything: next only', icon: 'calendar', list: true },
  { id: 'next-helltide', name: 'Next Helltides', icon: ICON.helltide, list: true },
  { id: 'next-world-boss', name: 'Next World Bosses', icon: ICON.worldBoss, list: true },
  { id: 'next-legion', name: 'Next Legions', icon: ICON.legion, list: true },
];

const KNOWN_HOW = { seen: 'Seen in game', reported: 'Reported, not checked', predicted: 'Predicted' } as const;

/**
 * Who and where, each marked with how it is known: "Predicted: Scosglen". The mark comes first, so a
 * narrow overlay that cuts the line cuts a name, and a prediction never reads as a sighting.
 */
function whoAndWhere(d: EventDetails): string {
  // A Legion is at one of several sites: the regions they are in, never one site as if it were known.
  const regions = [...new Set((d.candidates ?? []).map((c) => c.region))];
  if (regions.length) return `Predicted: ${regions.join(' or ')}${d.also ? `, also ${d.also} (seen)` : d.alsoPredicted ? `, also ${d.alsoPredicted.region}` : ''}`;
  const facts = [d.identity, d.location].filter((f): f is Fact<string> & { known: true } => !!f?.known);
  const mark = (f: (typeof facts)[number]) => (f.basis ? `${KNOWN_HOW[f.basis]}: ` : '');
  // One mark for both when they are known the same way.
  if (facts.length === 2 && facts[0]!.basis === facts[1]!.basis) return `${mark(facts[0]!)}${facts[0]!.value}, ${facts[1]!.value}`;
  return facts.map((f) => `${mark(f)}${f.value}`).join('; ');
}

/** What the page says of a start time that is not confirmed; nothing for one that is. */
function timeTag(def: EventDefinition, track: TrackId | undefined, startMs: number): string {
  const segments = def.tracks?.find((t) => t.id === track)?.segments ?? def.segments;
  const seg = segments.find((x) => startMs >= x.fromMs && startMs < x.untilMs);
  const c = seg ? [seg.interval.confidence, seg.phase.confidence] : [];
  return c.includes('unknown') ? 'Unverified' : c.includes('inferred') ? 'Inferred' : '';
}

/**
 * The source for the clock given. It knows the sightings every visitor gets, not the ones kept in
 * one browser: an overlay in OBS has no access to those, and the preview shows what OBS will show.
 */
export function streamerSource(nowMs: () => number): StreamerSource {
  const details = createDetailsSource(() => SHARED_SIGHTINGS, nowMs);
  const definition = (kind: EventKind) => scheduleSource.definitions(nowMs()).find((d) => d.kind === kind);

  const segmentsOf = (def: EventDefinition, track: TrackId | undefined) => def.tracks?.find((t) => t.id === track)?.segments ?? def.segments;

  function row(def: EventDefinition, track: TrackId | undefined, o: Occurrence, now: number): StreamerRow {
    const started = o.startMs <= now;
    const d = track && def.tracks ? details.trackDetails(def.kind, track, o, now) : details.details(def.kind, o, now);
    const name = `${trackName(def, def.tracks ? track : undefined, o.startMs)}${hasExtraSpawn(def, o.startMs) ? ' (two)' : ''}`;
    const base = { name, detail: whoAndWhere(d), tag: timeTag(def, track, o.startMs), icon: ICON[def.kind] };
    if (!started) return { ...base, state: 'next', until: o.startMs };
    // A spawn has no known length: it says so for as long as the page's map marks it, with no count.
    return o.endMs > now ? { ...base, state: 'on', until: o.endMs }
      : { ...base, state: 'on', text: 'Now', change: o.startMs + RADAR_GRACE_MS[def.kind as keyof typeof RADAR_GRACE_MS] };
  }
  /** What runs now on one track: a Helltide until its end, a spawn for as long as the map marks it. */
  function running(def: EventDefinition, track: TrackId | undefined, now: number): Occurrence | null {
    const segments = segmentsOf(def, track);
    if (def.kind === 'helltide') return activeOccurrence(segments, now);
    const last = lastStart(segments, now);
    return last && now - last.startMs < RADAR_GRACE_MS[def.kind] ? last : null;
  }

  function rows(id: string, now: number, { count }: { count: number }): StreamerRow[] {
    const event = EVENTS[id];
    if (event) {
      const def = definition(event.kind);
      const track = def?.tracks ? event.track : undefined;
      const segments = def?.tracks?.find((t) => t.id === track)?.segments ?? (event.track === 'expansion' ? [] : def?.segments ?? []);
      const o = def && segments.length ? running(def, track, now) ?? nextStart(segments, now) : null;
      return o ? [row(def!, track, o, now)] : [{ state: 'none', text: 'Not scheduled' }];
    }
    const list = LISTS[id]!;
    const defs = scheduleSource.definitions(now).filter((d) => !list.kind || d.kind === list.kind);
    const on = !list.running ? [] : defs.flatMap((def) => (def.tracks ?? [{ id: undefined }])
      .flatMap((t) => { const o = running(def, t.id, now); return o ? [{ def, track: t.id, o }] : []; }))
      .sort((a, b) => a.o.endMs - b.o.endMs);
    const none: EventDetails = { location: { known: false, reason: '' } };
    const next = timelineItems(defs.map((d) => eventStatus(d, none, now)), now, AHEAD_MS, count)
      .map((i) => { const def = defs.find((d) => d.kind === i.kind)!; return { def, track: i.track, o: nextStart(segmentsOf(def, i.track), i.startMs - 1)! }; });
    return [...on, ...next].slice(0, count).map((x) => row(x.def, x.track, x.o, now));
  }

  return {
    id: 'd4', name: 'Diablo IV Tracker', accent: 'e0523a', clock: Clock,
    defaults: ['helltide', 'helltide-expansion', 'world-boss', 'legion'],
    groups: [{ id: 'events', name: 'Events', items: ITEMS }, { id: 'lists', name: 'Coming up', items: LIST_ITEMS }],
    rows,
    theme: { surface: 'var(--surface)', raised: 'var(--surface-2)', line: 'var(--line-strong)', text: 'var(--text)', dim: 'var(--text-dim)', accent: 'var(--helltide)', ink: 'var(--surface)', focus: 'var(--focus)' },
  };
}
