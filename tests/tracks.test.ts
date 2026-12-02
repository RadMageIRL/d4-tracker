// v0.8.0 Phase 1: the Helltide's two tracks (Season 16, patch 3.3.0). A base-game Helltide starts on
// the hour and an expansion one (Nahantu or Skovos) on the half hour, each up the whole hour; they
// run side by side. Everything that existed before tracks (the base schedule, reminder ids, calendar
// ids, the World Boss and Legion) must come out exactly as it did.

import { describe, expect, it } from 'vitest';
import { IntelligenceDetailsSource } from '../src/adapters/intelligence';
import { OfflineDetailsSource } from '../src/adapters/offline-details';
import { bossNames, DETAIL_REASONS, eventDefinitions, EVENTS, HELLTIDE_CYCLES, LOCATIONS, ROTATIONS, SEASONS } from '../src/data';
import { checkEvents, type EventsFile } from '../src/data/schema';
import {
  eventStatus, nextChange, timingAt, TRACK_LABELS, type EventDefinition, type EventKind, type EventStatus, type TrackId, type TrackStatus,
} from '../src/engine/events';
import { clockTime } from '../src/engine/format';
import { calendarUid } from '../src/engine/ics';
import { dueReminders, reminderId, remindersBetween, type ReminderRule } from '../src/engine/reminders';
import type { Observation } from '../src/engine/observations';

const MIN = 60000;
const HOUR = 60 * MIN;
const at = (iso: string) => Date.parse(iso);
const clone = <T>(x: T): T => structuredClone(x);
const LAUNCH = at('2026-12-01T17:30:00Z');
const DEFS = eventDefinitions();
const def = (k: EventKind): EventDefinition => DEFS.find((d) => d.kind === k)!;
const offline = new OfflineDetailsSource(DETAIL_REASONS);
const status = (t: number, k: EventKind = 'helltide'): EventStatus => eventStatus(def(k), offline.details(k), t);
const track = (st: EventStatus, id: TrackId): TrackStatus => st.tracks!.find((t) => t.id === id)!;
const helltide = (): EventsFile['events'][number] => clone(EVENTS).events.find((e) => e.id === 'helltide')!;

// The events data as v0.7.9 shipped it: the Helltide without its expansion track.
const BEFORE_TRACKS: EventsFile = clone(EVENTS);
BEFORE_TRACKS.events[0]!.schedules = BEFORE_TRACKS.events[0]!.schedules.filter((s) => s.track === undefined);
const v079 = eventDefinitions(BEFORE_TRACKS).find((d) => d.kind === 'helltide')!;

describe('the schedule data and its checks, with tracks', () => {
  it('accepts the real data: the expansion track overlaps the base track, as two Helltides do', () => {
    expect(checkEvents(EVENTS)).toEqual([]);
    const e = EVENTS.events.find((x) => x.id === 'helltide')!;
    expect(e.schedules.filter((s) => s.track === 'expansion')).toHaveLength(1);
  });

  it('refuses two expansion-track schedules that overlap, naming the track', () => {
    const bad = clone(EVENTS);
    const x = bad.events[0]!.schedules.find((s) => s.track === 'expansion')!;
    bad.events[0]!.schedules.push({ ...clone(x), from: '2026-12-05T00:00:00Z' });
    expect(checkEvents(bad)).toContain('helltide expansion track: schedules overlap');
    expect(checkEvents(bad).join()).not.toMatch(/helltide: schedules overlap/);
  });

  it('still refuses base-track schedules that overlap, while an expansion track exists', () => {
    const bad = clone(EVENTS);
    const s = bad.events[0]!.schedules.find((y) => y.track === undefined && y.until === null)!;
    bad.events[0]!.schedules.push({ ...clone(s), from: '2026-12-05T00:00:00Z' });
    expect(checkEvents(bad)).toContain('helltide: schedules overlap');
  });

  it('refuses an unknown track, an expansion track on the World Boss or Legion, and an event with no base track', () => {
    const bad = clone(EVENTS);
    (bad.events[0]!.schedules[0] as { track?: string }).track = 'skovos';
    bad.events[1]!.schedules[0]!.track = 'expansion';
    bad.events[2]!.schedules[0]!.track = 'expansion';
    const problems = checkEvents(bad).join('\n');
    expect(problems).toMatch(/helltide schedule 0: track must be one of base, expansion/);
    expect(problems).toMatch(/worldBoss schedule 0: only the Helltide has an expansion track/);
    expect(problems).toMatch(/legion: needs a base-track schedule/);
  });

  it('starts the expansion track at the Season 16 launch, on the half hour, 60 of every 60 minutes, by Blizzard\'s words', () => {
    const x = helltide().schedules.find((s) => s.track === 'expansion')!;
    expect([x.from, x.until, x.periodMinutes, x.durationMinutes]).toEqual(['2026-12-01T17:30:00Z', null, 60, 60]);
    expect((Date.parse(x.anchor) / 1000) % 3600).toBe(1800);
    expect([x.interval.confidence, x.phase.confidence]).toEqual(['confirmed', 'confirmed']);
    for (const c of [x.interval, x.phase]) expect(c.sources.every((s) => s.kind === 'blizzard' && s.quote && s.url)).toBe(true);
    // The season record, the base switch and the expansion start are one instant.
    const s16 = SEASONS.seasons.find((s) => s.number === 16)!;
    const base = helltide().schedules.filter((s) => s.track === undefined);
    expect([Date.parse(s16.startUtc!), Date.parse(x.from!), Date.parse(base[0]!.until!), Date.parse(base[1]!.from!)]).toEqual([LAUNCH, LAUNCH, LAUNCH, LAUNCH]);
  });
});

describe('event definitions', () => {
  it('give the Helltide two tracks, base first, labeled "Base game" and "Nahantu or Skovos"', () => {
    const d = def('helltide');
    expect(d.tracks!.map((t) => [t.id, t.label])).toEqual([['base', 'Base game'], ['expansion', 'Nahantu or Skovos']]);
    expect(TRACK_LABELS).toEqual({ base: 'Base game', expansion: 'Nahantu or Skovos' });
    expect(d.tracks![0]!.segments).toBe(d.segments);
    expect(d.tracks![1]!.segments.map((s) => [s.fromMs, s.untilMs])).toEqual([[LAUNCH, Infinity]]);
  });

  it('give the World Boss and the Legion no tracks, and the same segments as before', () => {
    for (const k of ['worldBoss', 'legion'] as const) {
      expect(def(k).tracks).toBeUndefined();
      expect(def(k).segments).toEqual(eventDefinitions(BEFORE_TRACKS).find((d) => d.kind === k)!.segments);
    }
  });

  it('keep the base track exactly as v0.7.9 had it', () => {
    expect(def('helltide').segments).toEqual(v079.segments);
  });
});

describe('the base track is unchanged by the second one', () => {
  it('gives the same timing as v0.7.9 at 3,000 instants from Season 15 into 2027, each boundary included', () => {
    const times: number[] = [];
    for (let t = at('2026-09-15T00:00:00Z'); t < at('2027-02-01T00:00:00Z'); t += 61 * MIN + 7000) times.push(t);
    for (const b of [LAUNCH, at('2026-12-01T17:00:00Z'), at('2026-12-01T17:55:00Z'), at('2026-12-01T18:00:00Z'), at('2026-09-15T16:30:00Z')]) times.push(b - 1, b, b + 1);
    const differ = times.filter((t) => {
      const now = timingAt(def('helltide').segments, t);
      const then = timingAt(v079.segments, t);
      return JSON.stringify({ ...now, segment: !!now.segment }) !== JSON.stringify({ ...then, segment: !!then.segment });
    });
    expect(times.length).toBeGreaterThan(3000);
    expect(differ).toEqual([]);
  });

  it('keeps the event\'s own timing on the base track: status.tracks[0] matches the top-level fields', () => {
    for (const t of [LAUNCH - 1, LAUNCH, at('2026-12-02T18:29:59.999Z'), at('2026-12-02T18:30:00Z')]) {
      const st = status(t);
      const { id, label, ...baseTiming } = track(st, 'base');
      expect([id, label]).toEqual(['base', 'Base game']);
      expect(baseTiming).toEqual({ phase: st.phase, active: st.active, next: st.next, previous: st.previous, msLeft: st.msLeft,
        msToNext: st.msToNext, progress: st.progress, later: st.later, segment: st.segment });
    }
  });

  it('gives the World Boss and the Legion no tracks on their status', () => {
    expect(status(at('2026-12-02T18:00:00Z'), 'worldBoss').tracks).toBeUndefined();
    expect(status(at('2026-12-02T18:00:00Z'), 'legion').tracks).toBeUndefined();
  });
});

describe('the :00 and :30 changeovers (Season 16)', () => {
  const H = at('2026-12-02T18:00:00Z');
  const both = (t: number) => { const st = status(t); return { base: track(st, 'base'), x: track(st, 'expansion') }; };

  it('at :00:00.000 a new base-game Helltide starts with 60:00 left; the expansion one is half way, 30:00 left', () => {
    const { base, x } = both(H);
    expect([base.phase, base.active?.startMs, base.active?.endMs, base.msLeft, base.progress]).toEqual(['active', H, H + HOUR, HOUR, 0]);
    expect([x.phase, x.active?.startMs, x.active?.endMs, x.msLeft, x.progress]).toEqual(['active', H - 30 * MIN, H + 30 * MIN, 30 * MIN, 0.5]);
  });

  it('at :29:59.999 the expansion Helltide has 1 ms left and the base one 30:00.001', () => {
    const { base, x } = both(H + 30 * MIN - 1);
    expect([x.phase, x.active?.startMs, x.msLeft]).toEqual(['active', H - 30 * MIN, 1]);
    expect([base.phase, base.active?.startMs, base.msLeft]).toEqual(['active', H, 30 * MIN + 1]);
  });

  it('at :30:00.000 a new expansion Helltide starts with 60:00 left; the base one is half way', () => {
    const { base, x } = both(H + 30 * MIN);
    expect([x.phase, x.active?.startMs, x.msLeft, x.progress]).toEqual(['active', H + 30 * MIN, HOUR, 0]);
    expect([base.phase, base.active?.startMs, base.msLeft, base.progress]).toEqual(['active', H, 30 * MIN, 0.5]);
  });

  it('at :59:59.999 the base Helltide has 1 ms left and the expansion one 30:00.001', () => {
    const { base, x } = both(H + HOUR - 1);
    expect([base.active?.startMs, base.msLeft]).toEqual([H, 1]);
    expect([x.active?.startMs, x.msLeft]).toEqual([H + 30 * MIN, 30 * MIN + 1]);
  });

  it('keeps both active through 48 hours: every minute, and 1 ms either side of every :00 and :30', () => {
    const bad: string[] = [];
    for (let m = 0; m < 48 * 60; m++) {
      const t0 = H + m * MIN;
      const ts = m % 30 === 0 ? [t0 - 1, t0, t0 + 1] : [t0];
      for (const t of ts) {
        const { base, x } = both(t);
        if (base.phase !== 'active' || x.phase !== 'active') bad.push(`${new Date(t).toISOString()} ${base.phase}/${x.phase}`);
        else if (new Date(base.active!.startMs).getUTCMinutes() !== 0 || new Date(x.active!.startMs).getUTCMinutes() !== 30) bad.push(`${new Date(t).toISOString()} off grid`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('runs the two side by side: they overlap by 30 minutes and never start at the same instant', () => {
    for (let k = 0; k < 24; k++) {
      const t = H + k * HOUR + 10 * MIN;
      const { base, x } = both(t);
      const overlap = Math.min(base.active!.endMs, x.active!.endMs) - Math.max(base.active!.startMs, x.active!.startMs);
      expect(overlap).toBe(30 * MIN);
      expect(base.active!.startMs).not.toBe(x.active!.startMs);
    }
  });

  it('lists each track\'s next starts on its own grid', () => {
    const { base, x } = both(H + 10 * MIN);
    expect([base.next?.startMs, ...base.later.map((o) => o.startMs)]).toEqual([1, 2, 3, 4].map((h) => H + h * HOUR));
    expect([x.next?.startMs, ...x.later.map((o) => o.startMs)]).toEqual([0, 1, 2, 3].map((h) => H + h * HOUR + 30 * MIN));
  });

  it('names the next change of either track (the tab title\'s countdown, D7)', () => {
    expect(nextChange(status(H + 10 * MIN))).toEqual({ track: 'expansion', startMs: H + 30 * MIN, msTo: 20 * MIN });
    expect(nextChange(status(H + 40 * MIN))).toEqual({ track: 'base', startMs: H + HOUR, msTo: 20 * MIN });
    // At a changeover the one that just started is not "next": the other track's start is.
    expect(nextChange(status(H + 30 * MIN))).toEqual({ track: 'base', startMs: H + HOUR, msTo: 30 * MIN });
    expect(nextChange(status(H))).toEqual({ track: 'expansion', startMs: H + 30 * MIN, msTo: 30 * MIN });
    // An event without tracks: its own next start.
    const wb = status(H, 'worldBoss');
    expect(nextChange(wb)).toEqual({ track: 'base', startMs: wb.next!.startMs, msTo: wb.msToNext });
  });
});

describe('season transitions in the Helltide schedule', () => {
  it('before Season 16 there is only the base Helltide; the expansion track waits for the launch', () => {
    for (const t of [at('2026-10-24T15:14:30Z'), at('2026-09-15T16:30:00Z'), LAUNCH - 1]) {
      const x = track(status(t), 'expansion');
      expect([x.phase, x.active, x.previous, x.next?.startMs]).toEqual(['waiting', null, null, LAUNCH]);
    }
  });

  it('on launch day: the 17:00 base Helltide keeps its 55 minutes, the expansion track starts at 17:30, the base one again at 18:00', () => {
    const step = (iso: string) => { const st = status(at(iso)); const b = track(st, 'base'); const x = track(st, 'expansion');
      return [b.phase, b.active?.startMs ?? null, b.next?.startMs ?? null, x.phase, x.active?.startMs ?? null]; };
    const T = (hm: string) => at(`2026-12-01T${hm}:00Z`);
    expect(step('2026-12-01T17:29:59.999Z')).toEqual(['active', T('17:00'), T('18:00'), 'waiting', null]);
    expect(step('2026-12-01T17:30:00Z')).toEqual(['active', T('17:00'), T('18:00'), 'active', T('17:30')]);
    expect(step('2026-12-01T17:55:00Z')).toEqual(['waiting', null, T('18:00'), 'active', T('17:30')]);
    expect(step('2026-12-01T18:00:00Z')).toEqual(['active', T('18:00'), T('19:00'), 'active', T('17:30')]);
    expect(step('2026-12-01T18:30:00Z')).toEqual(['active', T('18:00'), T('19:00'), 'active', T('18:30')]);
  });

  it('across the Season 15 launch (2026-09-15 16:30 UTC) the Helltide kept its hourly 55 minutes', () => {
    const s15 = at('2026-09-15T16:30:00Z');
    const b = track(status(s15), 'base');
    expect([b.phase, b.active?.startMs, b.active?.endMs]).toEqual(['active', at('2026-09-15T16:00:00Z'), at('2026-09-15T16:55:00Z')]);
  });
});

describe('time zones and daylight saving', () => {
  const hhmm = (ms: number, zone: string) => clockTime(ms, zone, '24h', false, 'en-GB').padStart(5, '0');

  it('in a :30 zone (Kolkata) the base Helltide changes at :30 local and the expansion one on the hour', () => {
    const st = status(at('2026-12-02T18:10:00Z'));
    expect(hhmm(track(st, 'base').next!.startMs, 'Asia/Kolkata')).toBe('00:30');
    expect(hhmm(track(st, 'expansion').next!.startMs, 'Asia/Kolkata')).toBe('00:00');
  });

  it('keeps both tracks hourly in UTC through a spring-forward night (New York, 2027-03-14) and an autumn one (2027-11-07)', () => {
    for (const [from, expectBase, expectX] of [
      ['2027-03-14T04:10:00Z', ['00:00', '01:00', '03:00', '04:00'], ['23:30', '00:30', '01:30', '03:30']],
      ['2027-11-07T04:10:00Z', ['01:00', '01:00', '02:00', '03:00'], ['00:30', '01:30', '01:30', '02:30']],
    ] as const) {
      const st = status(at(from));
      const b = [track(st, 'base').next!, ...track(st, 'base').later].map((o) => o.startMs);
      const x = [track(st, 'expansion').next!, ...track(st, 'expansion').later].map((o) => o.startMs);
      for (const list of [b, x]) expect(list.slice(1).map((v, i) => v - list[i]!)).toEqual([HOUR, HOUR, HOUR]);
      expect(b.map((v) => hhmm(v, 'America/New_York'))).toEqual([...expectBase]);
      expect(x.map((v) => hhmm(v, 'America/New_York'))).toEqual([...expectX]);
    }
  });

  it('keeps both tracks hourly through the European spring change (Berlin, 2027-03-28)', () => {
    // 01:00 UTC on 2027-03-28 is 02:00 CET becoming 03:00 CEST: the local 02:00 never happens.
    const st = status(at('2027-03-27T23:10:00Z'));
    const b = [track(st, 'base').next!, ...track(st, 'base').later].map((o) => hhmm(o.startMs, 'Europe/Berlin'));
    expect(b).toEqual(['01:00', '03:00', '04:00', '05:00']);
  });
});

describe('Helltide regions for each Season 16 track: the base-game one from its cycle, the other not predicted', () => {
  const source = new IntelligenceDetailsSource({
    reasons: DETAIL_REASONS, sightings: () => [], segments: (k) => def(k).segments, registered: [], boundaries: [],
    regions: LOCATIONS.regions, arenas: LOCATIONS.worldBossArenas, bosses: bossNames(), helltideCycles: HELLTIDE_CYCLES,
  });
  const NOW = at('2026-12-02T18:40:00Z');

  it('pins the base-game cycle under the Season 16 schedule, and has no cycle for Nahantu or Skovos', () => {
    expect(Date.parse(ROTATIONS.helltide!.base.pin.start)).toBeGreaterThanOrEqual(LAUNCH);
    expect(ROTATIONS.helltide!.expansion).toBeUndefined();
  });

  it('predicts the region of a base start on the hour, and none for a start on the half hour', () => {
    expect(source.predicted('helltide', at('2026-12-02T18:00:00Z'), NOW)).toEqual({ location: 'Kehjistan' });
    expect(source.predicted('helltide', at('2026-12-03T05:00:00Z'), NOW)).toEqual({ location: 'Hawezar' });
    expect(source.radarPredictions('helltide', at('2026-12-02T18:00:00Z'), NOW, 'base')).toEqual([{ region: 'kehjistan', confidence: 'inferred' }]);
    for (const iso of ['2026-12-02T18:30:00Z', '2026-12-03T05:30:00Z']) {
      expect(source.predicted('helltide', at(iso), NOW)).toEqual({});
      expect(source.helltideAt(at(iso))).toMatchObject({ base: null, expansion: null });
      expect(source.radarPredictions('helltide', at(iso), NOW, 'expansion').map((p) => [p.region, p.possible])).toEqual([['nahantu', true], ['skovos', true]]);
    }
  });
});

describe('reminder ids and calendar ids', () => {
  const H = at('2026-12-02T18:00:00Z');
  const segs = { helltide: def('helltide').segments };
  const tracks = { helltide: { expansion: def('helltide').tracks![1]!.segments } };

  it('keeps a base reminder id exactly as before tracks: kind, start, lead', () => {
    expect(reminderId('helltide', H, 5)).toBe(`helltide:${H}:5`);
    expect(reminderId('helltide', H, 5, 'base')).toBe(`helltide:${H}:5`);
    expect(reminderId('worldBoss', H, 15)).toBe(`worldBoss:${H}:15`);
    expect(reminderId('helltide', H + 30 * MIN, 5, 'expansion')).toBe(`helltide:expansion:${H + 30 * MIN}:5`);
  });

  it('fires base reminders on the hour only, with their old ids, when only the base track is chosen', () => {
    const r = remindersBetween(segs, [{ kind: 'helltide', leadMinutes: 0 }], H, H + 2 * HOUR, tracks);
    expect(r.map((x) => x.id)).toEqual([`helltide:${H}:0`, `helltide:${H + HOUR}:0`]);
    expect(r.every((x) => x.track === undefined)).toBe(true);
  });

  it('fires expansion reminders on the half hour, named by track, never sharing an id with a base one', () => {
    const rules: ReminderRule[] = [{ kind: 'helltide', leadMinutes: 5 }, { kind: 'helltide', leadMinutes: 5, track: 'expansion' }];
    const r = remindersBetween(segs, rules, H, H + 2 * HOUR, tracks);
    expect(r.map((x) => [x.id, x.fireAtMs])).toEqual([
      [`helltide:expansion:${H + 30 * MIN}:5`, H + 25 * MIN],
      [`helltide:${H + HOUR}:5`, H + 55 * MIN],
      [`helltide:expansion:${H + 90 * MIN}:5`, H + 85 * MIN],
      [`helltide:${H + 2 * HOUR}:5`, H + 115 * MIN],
    ]);
    expect(new Set(r.map((x) => x.id)).size).toBe(r.length);
  });

  it('treats a rule naming the base track like one naming none: same starts, same ids', () => {
    const plain = remindersBetween(segs, [{ kind: 'helltide', leadMinutes: 10 }], H, H + 3 * HOUR, tracks);
    const named = remindersBetween(segs, [{ kind: 'helltide', leadMinutes: 10, track: 'base' }], H, H + 3 * HOUR, tracks);
    expect(named).toEqual(plain);
    expect(plain.map((x) => x.id)).toEqual([1, 2, 3].map((h) => `helltide:${H + h * HOUR}:10`));
  });

  it('fires nothing for an expansion rule when no expansion schedule is given', () => {
    expect(remindersBetween(segs, [{ kind: 'helltide', leadMinutes: 0, track: 'expansion' }], H, H + 2 * HOUR)).toEqual([]);
  });

  it('fires a changeover reminder once across checks at the :30 boundary (a reload or a second tab)', () => {
    const rules: ReminderRule[] = [{ kind: 'helltide', leadMinutes: 0 }, { kind: 'helltide', leadMinutes: 0, track: 'expansion' }];
    const first = dueReminders(segs, rules, H + 30 * MIN - 1, H + 30 * MIN + 500, tracks);
    expect(first.map((x) => x.id)).toEqual([`helltide:expansion:${H + 30 * MIN}:0`]);
    expect(dueReminders(segs, rules, H + 30 * MIN + 500, H + 31 * MIN, tracks)).toEqual([]);
  });

  it('keeps a base calendar UID exactly as before tracks, so a new export updates the old 55-minute entries', () => {
    expect(calendarUid('helltide', H)).toBe(`helltide-${H}@d4-tracker`);
    expect(calendarUid('helltide', H, 'base')).toBe(`helltide-${H}@d4-tracker`);
    expect(calendarUid('legion', H)).toBe(`legion-${H}@d4-tracker`);
    expect(calendarUid('helltide', H + 30 * MIN, 'expansion')).toBe(`helltide-expansion-${H + 30 * MIN}@d4-tracker`);
  });
});

describe('each Helltide track shows only its own sightings (the two rows of the card)', () => {
  let n = 0;
  const mark = (iso: string, region: string): Observation =>
    ({ id: `tk${n++}`, event: 'helltide', at: iso, timing: 'during', region, recordedAt: iso });
  const source = (list: Observation[]) => new IntelligenceDetailsSource({
    reasons: DETAIL_REASONS, sightings: () => list, segments: (k) => def(k).segments,
    trackSegments: (k, t) => def(k).tracks?.find((x) => x.id === t)?.segments, registered: [], boundaries: [],
    regions: LOCATIONS.regions, arenas: LOCATIONS.worldBossArenas, bosses: bossNames(), helltideCycles: HELLTIDE_CYCLES,
  });
  const occ = (iso: string) => ({ index: 0, startMs: at(iso), endMs: at(iso) + HOUR });
  const NOW = at('2026-12-02T18:45:00Z');

  it('puts a Nahantu mark on the Nahantu or Skovos row and a Kehjistan mark on the base row, each alone', () => {
    const s = source([mark('2026-12-02T18:40:00Z', 'nahantu'), mark('2026-12-02T18:41:00Z', 'kehjistan')]);
    expect(s.trackDetails('helltide', 'expansion', occ('2026-12-02T18:30:00Z'), NOW).location).toMatchObject({ known: true, value: 'Nahantu', basis: 'seen' });
    expect(s.trackDetails('helltide', 'base', occ('2026-12-02T18:00:00Z'), NOW).location).toMatchObject({ known: true, value: 'Kehjistan', basis: 'seen' });
  });

  it('matches a Nahantu or Skovos mark to the half-hour Helltide it falls in, not the base hour', () => {
    const s = source([mark('2026-12-02T18:20:00Z', 'skovos')]);
    expect(s.trackDetails('helltide', 'expansion', occ('2026-12-02T18:30:00Z'), NOW).location.known).toBe(false);
    expect(s.trackDetails('helltide', 'expansion', occ('2026-12-02T17:30:00Z'), NOW).location).toMatchObject({ known: true, value: 'Skovos' });
    // The base row keeps its own prediction: a Skovos mark is not about it.
    expect(s.trackDetails('helltide', 'base', occ('2026-12-02T18:00:00Z'), NOW).location).toMatchObject({ value: 'Kehjistan', basis: 'predicted' });
  });

  it('predicts a region on the base-game row only', () => {
    const s = source([]);
    expect(s.trackDetails('helltide', 'base', occ('2026-12-02T18:00:00Z'), NOW).location).toMatchObject({ known: true, value: 'Kehjistan', basis: 'predicted' });
    expect(s.trackDetails('helltide', 'expansion', occ('2026-12-02T18:30:00Z'), NOW).location.known).toBe(false);
  });

  it('gives an event without tracks its plain details', () => {
    const s = source([]);
    const legion = { index: 0, startMs: at('2026-12-02T18:55:00Z'), endMs: at('2026-12-02T18:55:00Z') };
    expect(s.trackDetails('legion', 'expansion', legion, NOW)).toEqual(s.details('legion', legion, NOW));
  });
});
