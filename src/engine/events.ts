// Event state at an instant: what is up now, what comes next and when, and what is known about
// where. Timing comes from schedule segments; location and identity come from a details source,
// and stay unknown (with the reason) when nothing reliable supplies them.

import type { Claim, RosterEntry } from '../data/schema';
import type { Fact } from './facts';
import { offsetFromSchedule, TIMING_TOLERANCE_MS, type Observation } from './observations';
import type { Occurrence } from './schedule';
import {
  activeOccurrence, lastStart, nextStart, segmentAt, startsAfter, type Segment,
} from './segments';

export type EventKind = 'helltide' | 'worldBoss' | 'legion';

export const EVENT_KINDS: EventKind[] = ['helltide', 'worldBoss', 'legion'];

/**
 * An event's concurrent schedules. Since Season 16 (patch 3.3.0) two Helltides run at once: one in
 * the base-game regions, starting on the hour, and one in Nahantu or Skovos, starting at :30. Every
 * other event, and the Helltide before Season 16, has the base track only.
 */
export type TrackId = 'base' | 'expansion';
export const TRACK_IDS: readonly TrackId[] = ['base', 'expansion'];
export const TRACK_LABELS: Record<TrackId, string> = { base: 'Base game', expansion: 'Nahantu or Skovos' };

/** One track of an event: its own sequence of segments (they may not overlap within a track). */
export interface TrackDefinition {
  id: TrackId;
  label: string;
  segments: TimedSegment[];
}

/** A schedule segment with how sure we are of its interval and of its start point. */
export interface TimedSegment extends Segment {
  interval: Claim;
  phase: Claim;
}

/** Every nth start brings a second one at the same time, with how sure we are of it. */
export interface ExtraSpawn {
  every: number;
  /** One start that has the extra one (epoch ms). */
  anchorMs: number;
  claim: Claim;
}

export interface EventDefinition {
  kind: EventKind;
  name: string;
  /** The base track's segments. Empty when no schedule can be trusted; the card then says so. */
  segments: TimedSegment[];
  /**
   * Every track, the base one first (its segments are `segments`), when the event has more than
   * one; absent otherwise.
   */
  tracks?: TrackDefinition[];
  /** The day the data was last checked against current sources (YYYY-MM-DD). */
  checkedOn: string;
  /** An announced change that is not live yet, shown under the card. */
  notice: string | null;
  roster?: RosterEntry[];
  extra?: ExtraSpawn;
}

/** Does the start at startMs bring the extra one? Counted in starts of the schedule in force then. */
export function hasExtraSpawn(def: EventDefinition, startMs: number): boolean {
  const seg = def.extra ? segmentAt(def.segments, startMs) : null;
  if (!def.extra || !seg) return false;
  const k = (startMs - def.extra.anchorMs) / seg.schedule.periodMs;
  return Number.isInteger(k) && ((k % def.extra.every) + def.extra.every) % def.extra.every === 0;
}

export interface EventDetails {
  location: Fact<string>;
  /** Which boss, for the World Boss; not used by the other events. */
  identity?: Fact<string>;
  /** Legion: the possible sites when only their group is predicted (folded away on the card). */
  candidates?: { place: string; region: string }[];
  /** Legion: an expansion-region Legion seen at the same time, shown beside the candidates. */
  also?: string;
  /** Legion: the expansion-region site predicted for the same start, folded with the candidates. */
  alsoPredicted?: { place: string; region: string; caveat?: string };
  /** Legion: the other expansion site of this group's turns, listed after the predicted one. */
  alsoOther?: { place: string; region: string; caveat?: string };
}

export type Phase = 'active' | 'waiting' | 'unknown';

/** Where one sequence of segments stands at an instant: the timing part of a status. */
export interface Timing {
  phase: Phase;
  /** The occurrence in progress, if any. */
  active: Occurrence | null;
  /** The next occurrence to start (strictly after now). */
  next: Occurrence | null;
  /** The most recent start at or before now, for "spawned 3 min ago". */
  previous: Occurrence | null;
  msLeft: number | null;
  msToNext: number | null;
  /** 0..1: how far through the active window, or through the wait for the next start. */
  progress: number | null;
  /** Starts after `next`, for the short list on the card. */
  later: Occurrence[];
  /** The segment in force now, for its confidence notes. */
  segment: TimedSegment | null;
}

/** One track's timing, with which track it is, and its own details once the caller adds them. */
export interface TrackStatus extends Timing {
  id: TrackId;
  label: string;
  details?: EventDetails;
}

/** The event's timing is its base track's; `tracks` has every track when there is more than one. */
export interface EventStatus extends Timing {
  kind: EventKind;
  name: string;
  details: EventDetails;
  definition: EventDefinition;
  tracks?: TrackStatus[];
}

/** The timing of one sequence of segments at nowMs. */
export function timingAt(segs: TimedSegment[], nowMs: number, laterCount = 3): Timing {
  const next = nextStart(segs, nowMs);
  if (!next) {
    return { phase: 'unknown', active: null, next: null, previous: null, msLeft: null, msToNext: null, progress: null, later: [], segment: null };
  }
  const active = activeOccurrence(segs, nowMs);
  const previous = lastStart(segs, nowMs);
  let progress: number;
  let msLeft: number | null = null;
  if (active) {
    msLeft = active.endMs - nowMs;
    progress = (nowMs - active.startMs) / (active.endMs - active.startMs);
  } else {
    // Waiting: measure from the end of the previous occurrence (its start, for a spawn).
    const waitFrom = previous ? previous.endMs : nowMs;
    progress = (nowMs - waitFrom) / (next.startMs - waitFrom);
  }
  return {
    phase: active ? 'active' : 'waiting',
    active,
    next,
    previous,
    msLeft,
    msToNext: next.startMs - nowMs,
    progress: Math.min(1, Math.max(0, progress)),
    later: startsAfter(segs, next.startMs, laterCount),
    segment: (segmentAt(segs, nowMs) as TimedSegment | null) ?? null,
  };
}

export function eventStatus(
  def: EventDefinition,
  details: EventDetails,
  nowMs: number,
  laterCount = 3,
): EventStatus {
  const timing = timingAt(def.segments, nowMs, laterCount);
  const tracks = def.tracks?.map((t): TrackStatus => ({
    id: t.id, label: t.label, ...(t.segments === def.segments ? timing : timingAt(t.segments, nowMs, laterCount)),
  }));
  return { kind: def.kind, name: def.name, ...timing, details, definition: def, ...(tracks ? { tracks } : {}) };
}

/**
 * The next change of any track: a running Helltide's end, or with none running on that track, its
 * next start (a track without a gap ends as its next one starts; the Nahantu or Skovos Helltide,
 * every other hour, ends with none after it). An event without tracks: its next start. Null when
 * nothing comes.
 */
export function nextChange(st: EventStatus): { track: TrackId; startMs: number; msTo: number } | null {
  if (!st.tracks) return st.next && st.msToNext !== null ? { track: 'base', startMs: st.next.startMs, msTo: st.msToNext } : null;
  let best: { track: TrackId; startMs: number; msTo: number } | null = null;
  for (const t of st.tracks) {
    const running = t.phase === 'active' && t.active && t.msLeft !== null;
    const change = running ? { at: t.active!.endMs, msTo: t.msLeft! } : t.next && t.msToNext !== null ? { at: t.next.startMs, msTo: t.msToNext } : null;
    if (change && (!best || change.at < best.startMs)) best = { track: t.id, startMs: change.at, msTo: change.msTo };
  }
  return best;
}

/** More than one track has a schedule in force now (Season 16's two Helltides). */
export function hasConcurrentTracks(st: EventStatus): boolean {
  return (st.tracks?.filter((t) => t.segment !== null).length ?? 0) > 1;
}

/** The segments of one track (the base track's are the event's own). */
export function trackSegmentsOf(def: EventDefinition, track: TrackId): TimedSegment[] {
  return track === 'base' ? def.segments : def.tracks?.find((t) => t.id === track)?.segments ?? [];
}

/** More than one track has a schedule in force at t. */
export function concurrentAt(def: EventDefinition, t: number): boolean {
  return (def.tracks?.filter((tr) => segmentAt(tr.segments, t) !== null).length ?? 0) > 1;
}

/**
 * The name of one track's occurrence where two run at once: "Base-game Helltide", "Nahantu or
 * Skovos Helltide". Where only one runs, the event's own name.
 */
export function trackName(def: EventDefinition, track: TrackId | undefined, t: number): string {
  if (!track || !concurrentAt(def, t)) return def.name;
  return track === 'base' ? `Base-game ${def.name}` : `${TRACK_LABELS[track]} ${def.name}`;
}

/**
 * Which track a sighting belongs to. A region decides it (a base-game region, or Nahantu and
 * Skovos); without one, the track with a start nearest the sighting's time. An event with one
 * track: the base track.
 */
export function trackOfSighting(def: EventDefinition, o: Observation, seriesOf: (region: string) => TrackId): TrackId {
  const tracks = def.tracks;
  if (!tracks) return 'base';
  const t = Date.parse(o.at);
  if (o.region) {
    // Before its track began (Season 16), an expansion region's Helltide ran on the base schedule.
    const series = seriesOf(o.region);
    const segs = tracks.find((x) => x.id === series)?.segments;
    return segs && segmentAt(segs, t + (o.timing === 'start' ? TIMING_TOLERANCE_MS : 0)) ? series : 'base';
  }
  let best: { id: TrackId; off: number } = { id: 'base', off: Infinity };
  for (const tr of tracks) {
    const off = Math.abs(offsetFromSchedule(tr.segments, t) ?? Infinity);
    if (off < best.off) best = { id: tr.id, off };
  }
  return best.id;
}

/** The schedule each sighting of the event is checked against: its own track's. */
export function sightingSegments(def: EventDefinition, seriesOf: (region: string) => TrackId): (o: Observation) => TimedSegment[] {
  return (o) => trackSegmentsOf(def, trackOfSighting(def, o, seriesOf));
}

/** True when the segment in force at t has spawns with no known length (World Boss, Legion). */
export function isInstant(def: EventDefinition, t: number): boolean {
  const seg = segmentAt(def.segments, t);
  return !!seg && seg.schedule.durationMs === 0;
}
