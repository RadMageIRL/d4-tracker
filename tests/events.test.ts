import { describe, expect, it } from 'vitest';
import { OfflineDetailsSource } from '../src/adapters/offline-details';
import { DETAIL_REASONS, eventDefinitions, EVENTS as EVENTS_FILE } from '../src/data';
import { eventStatus, type EventDefinition, type EventKind } from '../src/engine/events';
import type { PeriodicSchedule } from '../src/engine/schedule';

const EVENT_DEFINITIONS = eventDefinitions();
const MIN = 60000;

function def(kind: EventKind): EventDefinition {
  const d = EVENT_DEFINITIONS.find((x) => x.kind === kind);
  if (!d) throw new Error(kind);
  return d;
}
const sched = (kind: EventKind): PeriodicSchedule => def(kind).segments[0]!.schedule;
const offline = new OfflineDetailsSource(DETAIL_REASONS);

// The start times are checked against our own in-game sightings (tests/verification.test.ts); the
// outside cross-check that stood in for them until then was deleted in v0.7.8.
describe('the schedules follow the published cycle rules', () => {
  it('matches the published cycle rules: boss at unix mod 12600 = 10800, Legion at mod 1500 = 1200', () => {
    expect((sched('worldBoss').anchorMs / 1000) % 12600).toBe(10800);
    expect((sched('legion').anchorMs / 1000) % 1500).toBe(1200);
    expect((sched('helltide').anchorMs / 1000) % 3600).toBe(0);
  });

  it('uses Blizzard\'s cadences: 60/55 min Helltide until Season 16, 210 min World Boss, 25 min Legion', () => {
    expect(sched('helltide')).toMatchObject({ periodMs: 60 * MIN, durationMs: 55 * MIN });
    expect(sched('worldBoss')).toMatchObject({ periodMs: 210 * MIN, durationMs: 0 });
    expect(sched('legion')).toMatchObject({ periodMs: 25 * MIN, durationMs: 0 });
  });
});

describe('Helltide state at the boundaries before Season 16 (55 minutes, then a gap)', () => {
  const top = Date.UTC(2026, 9, 24, 15, 0);
  const at = (t: number) => eventStatus(def('helltide'), offline.details('helltide'), t);

  it('is active at the top of the hour with 55:00 left', () => {
    const st = at(top);
    expect(st.phase).toBe('active');
    expect(st.msLeft).toBe(55 * MIN);
    expect(st.progress).toBe(0);
  });

  it('is active one ms before :55 and inactive at :55', () => {
    expect(at(top + 55 * MIN - 1).phase).toBe('active');
    const st = at(top + 55 * MIN);
    expect(st.phase).toBe('waiting');
    expect(st.msToNext).toBe(5 * MIN);
    expect(st.progress).toBe(0);
  });

  it('counts the gap and reaches the next hour', () => {
    const st = at(top + 59 * MIN);
    expect(st.phase).toBe('waiting');
    expect(st.next?.startMs).toBe(top + 60 * MIN);
    expect(st.progress).toBeCloseTo(0.8, 10);
  });

  it('lists the three starts after the next one', () => {
    const st = at(top + 10 * MIN);
    expect(st.later.map((o) => o.startMs)).toEqual([2, 3, 4].map((h) => top + h * 60 * MIN));
  });
});

// Season 16 (patch 3.3.0, launched 2026-12-01 17:30 UTC): the base-game Helltide still starts on the
// hour and runs 55 minutes, then a 5-minute gap (3.3.0 changed the starts, not the length; seen in
// game ending at :55). The second one, in Nahantu or Skovos from :30, is its own track (tracks.test.ts).
describe('Season 16: the base-game Helltide runs 55 minutes from the hour, then a 5-minute gap', () => {
  const launch = Date.UTC(2026, 11, 1, 17, 30);
  const top = Date.UTC(2026, 11, 2, 18, 0);
  const at = (t: number) => eventStatus(def('helltide'), offline.details('helltide'), t);

  it('switches to a confirmed 55-minute Helltide on the hour at the Season 16 launch', () => {
    const segs = def('helltide').segments;
    expect(segs).toHaveLength(2);
    expect(segs[0]!.untilMs).toBe(launch);
    expect(segs[1]!.fromMs).toBe(launch);
    expect(segs[1]!.untilMs).toBe(Infinity);
    expect(segs[1]!.schedule).toMatchObject({ periodMs: 60 * MIN, durationMs: 55 * MIN });
    expect((segs[1]!.schedule.anchorMs / 1000) % 3600).toBe(0);
    expect([segs[1]!.interval.confidence, segs[1]!.phase.confidence]).toEqual(['confirmed', 'confirmed']);
  });

  it('is active one ms before :55, then waits 5:00 for the next on the hour', () => {
    const before = at(top + 55 * MIN - 1);
    expect([before.phase, before.msLeft, before.active?.endMs]).toEqual(['active', 1, top + 55 * MIN]);
    const st = at(top + 55 * MIN);
    expect(st.phase).toBe('waiting');
    expect(st.msToNext).toBe(5 * MIN);
    expect(st.next?.startMs).toBe(top + 60 * MIN);
  });

  it('turns active again at the top of the hour with 55:00 left', () => {
    const before = at(top + 60 * MIN - 1);
    expect([before.phase, before.next?.startMs]).toEqual(['waiting', top + 60 * MIN]);
    const after = at(top + 60 * MIN);
    expect([after.phase, after.active?.startMs, after.msLeft, after.progress]).toEqual(['active', top + 60 * MIN, 55 * MIN, 0]);
  });

  it('is active from :00 to :54:59.999 and waiting from :55 to :59:59.999, every hour of a day', () => {
    const wrong: number[] = [];
    for (let m = 0; m < 1440; m++) {
      const want = m % 60 < 55 ? 'active' : 'waiting';
      for (const t of [top + m * MIN, top + (m + 1) * MIN - 1]) if (at(t).phase !== want) wrong.push(t);
    }
    expect(wrong).toEqual([]);
  });

  it('keeps the same 55 minutes across the launch: the 17:00 Helltide ends at 17:55, the next starts at 18:00', () => {
    // A player reported the 17:00 UTC Helltide on December 1 ending at :55.
    const gap = at(Date.UTC(2026, 11, 1, 17, 55));
    expect([gap.phase, gap.next?.startMs]).toEqual(['waiting', Date.UTC(2026, 11, 1, 18, 0)]);
    expect(at(Date.UTC(2026, 11, 1, 18, 0)).msLeft).toBe(55 * MIN);
  });

  it('lists the next starts on the hour', () => {
    expect(at(top + 10 * MIN).later.map((o) => o.startMs)).toEqual([2, 3, 4].map((h) => top + h * 60 * MIN));
  });

  it('carries no notice now that both Season 16 Helltides are timed (the interim one is retired)', () => {
    expect(def('helltide').notice).toBeNull();
    const changes = EVENTS_FILE.events.find((e) => e.id === 'helltide')!.announcedChanges;
    expect(changes.every((c) => c.effective === '2026-12-01T17:30:00Z')).toBe(true);
  });
});

describe('World Boss and Legion state', () => {
  const spawn = Date.UTC(2026, 9, 24, 7, 30);

  it('counts down to the spawn and then to the following one', () => {
    const before = eventStatus(def('worldBoss'), offline.details('worldBoss'), spawn - 1000);
    expect(before.phase).toBe('waiting');
    expect(before.msToNext).toBe(1000);
    const after = eventStatus(def('worldBoss'), offline.details('worldBoss'), spawn);
    expect(after.next?.startMs).toBe(spawn + 210 * MIN);
    expect(after.previous?.startMs).toBe(spawn);
  });

  it('never reports a spawn-only event as active', () => {
    for (const t of [spawn, spawn + MIN, spawn + 14 * MIN]) {
      expect(eventStatus(def('worldBoss'), offline.details('worldBoss'), t).phase).toBe('waiting');
      expect(eventStatus(def('legion'), offline.details('legion'), t).phase).toBe('waiting');
    }
  });

  it('keeps progress within 0..1 across a whole cycle', () => {
    for (let t = spawn; t < spawn + 210 * MIN; t += 7 * MIN + 13) {
      for (const kind of ['worldBoss', 'legion', 'helltide'] as const) {
        const p = eventStatus(def(kind), offline.details(kind), t).progress!;
        expect(p).toBeGreaterThanOrEqual(0);
        expect(p).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe('unavailable data is never presented as known', () => {
  it('an event without a schedule is unknown, with no times', () => {
    const st = eventStatus({ ...def('worldBoss'), segments: [] }, offline.details('worldBoss'), Date.now());
    expect(st.phase).toBe('unknown');
    expect(st.next).toBeNull();
    expect(st.msToNext).toBeNull();
    expect(st.later).toEqual([]);
  });

  it('with no live source, every location and the boss name are unknown, each with a reason', () => {
    for (const kind of ['helltide', 'worldBoss', 'legion'] as const) {
      const d = offline.details(kind);
      expect(d.location.known).toBe(false);
      if (!d.location.known) expect(d.location.reason.length).toBeGreaterThan(20);
    }
    const boss = offline.details('worldBoss').identity;
    expect(boss?.known).toBe(false);
    expect(offline.details('helltide').identity).toBeUndefined();
  });
});
