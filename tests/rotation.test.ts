import { describe, expect, it } from 'vitest';
import { IntelligenceDetailsSource } from '../src/adapters/intelligence';
import { bossNames, DETAIL_REASONS, eventDefinitions, LOCATIONS, ROTATIONS, WORLD_BOSS_ROTATION } from '../src/data';
import { checkRotations, type RotationsFile } from '../src/data/schema';
import { EVENTS } from '../src/data';
import { hasExtraSpawn, type EventKind } from '../src/engine/events';
import type { Observation } from '../src/engine/observations';
import { predictMain, predictSecond, repin, type Rotation } from '../src/engine/rotation';

const MIN = 60000;
const DAY = 1440 * MIN;
const PERIOD = 210 * MIN;
const at = (iso: string) => Date.parse(iso);
const PIN = at('2026-10-24T14:30:00Z');
const spawn = (k: number) => PIN + k * PERIOD;

// A small cycle to test the mechanics: A and B take two spawns each, in two regions.
const ROT: Rotation = {
  cycle: [
    { boss: 'A', region: 'north' }, { boss: 'A', region: 'south' },
    { boss: 'B', region: 'north' }, { boss: 'B', region: 'east' },
  ],
  pin: { startMs: PIN, position: 1 },
  holdMs: 7 * DAY,
  second: { regions: ['isle', 'jungle'], pin: { startMs: PIN, position: 0 } },
};

describe('predicting from a pin', () => {
  it('steps one place per spawn from the pin, and wraps around the cycle', () => {
    expect([0, 1, 2, 3, 4].map((k) => predictMain(ROT, spawn(k), PERIOD)?.region)).toEqual(['south', 'north', 'east', 'north', 'south']);
    expect(predictMain(ROT, spawn(2), PERIOD)).toEqual({ boss: 'B', region: 'east' });
  });

  it('predicts nothing before the pin, after its hold, or off the spawn grid', () => {
    expect(predictMain(ROT, spawn(-1), PERIOD)).toBeNull();
    // A week is exactly 48 spawns: the spawn a week after the pin is the last one predicted.
    expect(predictMain(ROT, spawn(48), PERIOD)).not.toBeNull();
    expect(predictMain(ROT, spawn(49), PERIOD)).toBeNull();
    expect(predictMain(ROT, spawn(1) + MIN, PERIOD)).toBeNull();
  });

  it('gives the second boss of a double spawn the expansion regions in turn, on the double-spawn grid only', () => {
    const every = 4 * PERIOD;
    expect([0, 1, 2, 3].map((k) => predictSecond(ROT, PIN + k * every, every))).toEqual(['isle', 'jungle', 'isle', 'jungle']);
    expect(predictSecond(ROT, spawn(1), every)).toBeNull();
    expect(predictSecond(ROT, PIN - every, every)).toBeNull();
    expect(predictSecond({ ...ROT, second: undefined } as Rotation, PIN, every)).toBeNull();
  });
});

describe('re-pinning from the player\'s own sightings', () => {
  const pinOf = (r: Rotation) => [r.pin.startMs, r.pin.position];
  const go = (main: { k: number; boss?: string; region?: string }[]) =>
    repin(ROT, main.map(({ k, ...rest }) => ({ startMs: spawn(k), ...rest })), [], PERIOD, 4 * PERIOD);

  it('moves the pin forward when the rotation predicted what was seen, keeping its place', () => {
    const r = go([{ k: 2, boss: 'B', region: 'east' }]);
    expect(pinOf(r)).toEqual([spawn(2), 3]);
    // So the hold now runs from the new pin.
    const lastInNewHold = spawn(2 + Math.floor((7 * DAY) / PERIOD));
    expect(predictMain(r, lastInNewHold, PERIOD)).not.toBeNull();
    expect(predictMain(ROT, lastInNewHold, PERIOD)).toBeNull();
  });

  it('moves to the one place that fits a boss and region the rotation did not predict', () => {
    // Predicted B in the east at spawn 2; A was seen in the south: place 1.
    expect(pinOf(go([{ k: 2, boss: 'A', region: 'south' }]))).toEqual([spawn(2), 1]);
  });

  it('with only a boss, moves to the nearer of its places', () => {
    // Predicted place 3 (B, east) at spawn 2; A was seen: places 0 and 1, and 0 is nearer (one step ahead).
    expect(pinOf(go([{ k: 2, boss: 'A' }]))).toEqual([spawn(2), 0]);
    // A boss it predicted keeps the place.
    expect(pinOf(go([{ k: 2, boss: 'B' }]))).toEqual([spawn(2), 3]);
  });

  it('breaks a tie between two equally near places forward', () => {
    // Predicted place 3 at spawn 2; the north is places 0 (one ahead) and 2 (one behind).
    expect(pinOf(go([{ k: 2, region: 'north' }]))).toEqual([spawn(2), 0]);
  });

  it('falls back to the boss alone when the region fits nowhere with it, and ignores what fits nowhere at all', () => {
    expect(pinOf(go([{ k: 2, boss: 'A', region: 'east' }]))).toEqual([spawn(2), 0]);
    expect(pinOf(go([{ k: 2, region: 'desert' }]))).toEqual([PIN, 1]);
  });

  it('ignores sightings before the pin and off the grid, and follows several in time order', () => {
    expect(go([{ k: -2, boss: 'A', region: 'north' }])).toBe(ROT);
    expect(repin(ROT, [{ startMs: spawn(1) + MIN, boss: 'B' }], [], PERIOD, 4 * PERIOD)).toBe(ROT);
    // In time order: A in the north at spawn 1 is place 0, so B at spawn 3 is place 2 as predicted.
    // (Taken first, B alone at spawn 3 would land on place 3, the nearer of its two.)
    const r = go([{ k: 3, boss: 'B' }, { k: 1, boss: 'A', region: 'north' }]);
    expect(pinOf(r)).toEqual([spawn(3), 2]);
  });

  it('re-pins the second boss\'s turn from a second boss seen in an expansion region', () => {
    const every = 4 * PERIOD;
    const r = repin(ROT, [], [{ startMs: PIN + every, region: 'isle' }], PERIOD, every);
    expect(predictSecond(r, PIN + 2 * every, every)).toBe('jungle');
    expect(r.pin).toBe(ROT.pin);
  });
});

describe('the World Boss rotation in the data', () => {
  const rot = WORLD_BOSS_ROTATION!;
  // The clock-block order the data encodes: the boss changes every 23,625 s (6 h 33 min 45 s), in
  // this order, counted from 25,775 s after the Unix epoch.
  const ORDER = ['Wandering Death', 'Avarice', 'Ashava', 'Azmodan'];
  const blockBoss = (ms: number) => ORDER[(((Math.floor((ms / 1000 - 25775) / 23625)) % 4) + 4) % 4];

  it('passes the data checks, and they refuse a bad one', () => {
    expect(checkRotations(ROTATIONS, EVENTS, LOCATIONS)).toEqual([]);
    const bad = structuredClone(ROTATIONS) as RotationsFile;
    bad.worldBoss!.cycle[0]!.region = 'nahantu';
    bad.worldBoss!.pin.position = 15;
    bad.worldBoss!.holdDays = 0;
    bad.worldBoss!.second = { regions: ['scosglen'], pin: { start: '2026-10-24T11:00:00Z', position: 0 } };
    const problems = checkRotations(bad, EVENTS, LOCATIONS).join('\n');
    expect(problems).toMatch(/not a base-game region/);
    expect(problems).toMatch(/position must be 0 to 14/);
    expect(problems).toMatch(/holdDays must be 1 to 28/);
    expect(problems).toMatch(/distinct expansion region ids/);
  });

  it('gives the clock-block boss at every spawn for two years either side of its pin', () => {
    for (let k = -5000; k <= 5000; k++) {
      const t = rot.pin.startMs + k * PERIOD;
      expect(predictMain(rot, t, PERIOD)?.boss ?? blockBoss(t)).toBe(blockBoss(t));
      if (k >= 0) expect(predictMain(rot, t, PERIOD)?.boss).toBe(blockBoss(t));
    }
  });

  it('has every boss in the roster, in the order Wandering Death, Avarice, Ashava, Azmodan, over 15 spawns', () => {
    const bosses = rot.cycle.map((s) => s.boss);
    expect(bosses).toHaveLength(15);
    expect([...new Set(bosses)].sort()).toEqual([...bossNames()].sort());
    const runs = bosses.filter((b, i) => b !== bosses[(i + 14) % 15]);
    for (let i = 0; i < runs.length; i++) expect(ORDER.indexOf(runs[(i + 1) % runs.length]!)).toBe((ORDER.indexOf(runs[i]!) + 1) % 4);
  });

  it('has no hold: the order does not drift, so it is predicted with no end date', () => {
    expect(ROTATIONS.worldBoss!.holdDays).toBeUndefined();
    expect(rot.holdMs).toBe(Infinity);
    expect(predictMain(rot, rot.pin.startMs + 2000 * PERIOD, PERIOD)).not.toBeNull();
  });

  it('predicts no arena and no second-boss region: no arena order holds', () => {
    expect(rot.cycle.every((s) => s.region === undefined)).toBe(true);
    expect(rot.second).toBeUndefined();
  });

  it('is pinned to a World Boss start', () => {
    expect(Number.isInteger((rot.pin.startMs - at('2026-10-24T04:00:00Z')) / PERIOD)).toBe(true);
  });

  it("predicts its own pinned spawn from the pin's place in the cycle", () => {
    expect(predictMain(rot, rot.pin.startMs, PERIOD)).toEqual(rot.cycle[rot.pin.position]);
  });
});

describe('World Boss details and radar from the rotation', () => {
  const defs = eventDefinitions();
  const def = (kind: EventKind) => defs.find((d) => d.kind === kind)!;
  const wb = def('worldBoss');
  let n = 0;
  const sighting = (rest: Partial<Observation> & Pick<Observation, 'at'>): Observation =>
    ({ id: `rot${n++}`, event: 'worldBoss', timing: 'start', recordedAt: rest.at, ...rest });
  const source = (list: Observation[], rotation: Rotation | null = WORLD_BOSS_ROTATION ?? null, isShared?: () => boolean) => new IntelligenceDetailsSource({
    reasons: DETAIL_REASONS, sightings: () => list, segments: (k) => def(k).segments, registered: [], boundaries: [],
    regions: LOCATIONS.regions, arenas: LOCATIONS.worldBossArenas, bosses: bossNames(),
    ...(rotation ? { rotation } : {}), ...(isShared ? { isShared } : {}),
    extra: { every: wb.extra!.every, has: (ms) => hasExtraSpawn(wb, ms) },
  });
  const occ = (iso: string) => ({ index: 0, startMs: at(iso), endMs: at(iso) });
  const NOW = at('2026-12-02T21:00:00Z');

  it('predicts the boss of the next spawn, labeled predicted, and leaves the arena Unknown', () => {
    const d = source([]).details('worldBoss', occ('2026-12-02T23:30:00Z'), NOW);
    expect(d.identity).toMatchObject({ known: true, value: 'Ashava', basis: 'predicted' });
    expect(d.identity?.known && d.identity.source).toMatch(/counted from the spawn of 2026-12-01 19:30 UTC/);
    expect(d.location).toMatchObject({ known: false });
    expect(source([]).predicted('worldBoss', at('2026-12-03T03:00:00Z'), NOW)).toEqual({ identity: 'Azmodan' });
  });

  it('lights nothing on the radar from a predicted boss alone; a double spawn\'s second boss is in Nahantu or Skovos', () => {
    expect(source([]).radarPredictions('worldBoss', at('2026-12-02T23:30:00Z'), NOW)).toEqual([]);
    // 03:00 on the 3rd brings a second boss in an expansion region: one of the two, not predicted.
    expect(source([]).radarPredictions('worldBoss', at('2026-12-03T03:00:00Z'), NOW)).toEqual([
      { region: 'nahantu', extra: true, possible: true, confidence: 'inferred' },
      { region: 'skovos', extra: true, possible: true, confidence: 'inferred' },
    ]);
  });

  it('shows the arena seen in game, and the boss seen instead of the prediction', () => {
    const arenaOnly = source([sighting({ at: '2026-12-02T23:30:00Z', place: 'Saraan Caldera', region: 'dry_steppes' })]).details('worldBoss', occ('2026-12-02T23:30:00Z'), NOW);
    expect(arenaOnly.location).toMatchObject({ value: 'Saraan Caldera, Dry Steppes', basis: 'seen' });
    expect(arenaOnly.identity).toMatchObject({ value: 'Ashava', basis: 'predicted' });
    const both = source([sighting({ at: '2026-12-02T23:30:00Z', boss: 'Avarice', place: 'Seared Basin', region: 'kehjistan' })]).details('worldBoss', occ('2026-12-02T23:30:00Z'), NOW);
    expect(both.identity).toMatchObject({ value: 'Avarice', basis: 'seen' });
  });

  it("keeps a report about a spawn in the prediction's note, without showing it", () => {
    const told = [sighting({ at: '2026-12-02T23:30:00Z', boss: 'Avarice', provenance: 'reported' })];
    const d = source(told).details('worldBoss', occ('2026-12-02T23:30:00Z'), NOW);
    expect(d.identity).toMatchObject({ value: 'Ashava', basis: 'predicted' });
    expect(d.identity?.known && d.identity.source).toMatch(/Reported to you, not checked in game: Avarice\.$/);
  });

  it("re-pins the boss order to the player's own boss sighting, not to a report, a shared record or an arena alone", () => {
    // 23:30 is place 8 (Ashava). Avarice seen there moves the order to the nearer Avarice place, 6,
    // so 03:00 on the 3rd (the next spawn) is place 7, Ashava, instead of place 9, Azmodan.
    const mine = [sighting({ at: '2026-12-02T23:30:00Z', boss: 'Avarice' })];
    const next = at('2026-12-03T03:00:00Z');
    expect(source(mine).predicted('worldBoss', next, NOW)).toEqual({ identity: 'Ashava' });
    expect(source([]).predicted('worldBoss', next, NOW)).toEqual({ identity: 'Azmodan' });
    const told = [sighting({ at: '2026-12-02T23:30:00Z', boss: 'Avarice', provenance: 'reported' })];
    expect(source(told).predicted('worldBoss', next, NOW)).toEqual({ identity: 'Azmodan' });
    expect(source(mine, WORLD_BOSS_ROTATION, () => true).predicted('worldBoss', next, NOW)).toEqual({ identity: 'Azmodan' });
    const arena = [sighting({ at: '2026-12-02T23:30:00Z', place: 'Caen Adar', region: 'scosglen' })];
    expect(source(arena).predicted('worldBoss', next, NOW)).toEqual({ identity: 'Azmodan' });
  });

  it("never re-pins the boss order from a double spawn's second boss", () => {
    // 03:00 on the 3rd brings a second boss; one seen in Nahantu says nothing about the main order.
    const second = [sighting({ at: '2026-12-03T03:00:00Z', boss: 'Wandering Death', place: 'The Cauldron', region: 'nahantu' })];
    expect(source(second).predicted('worldBoss', at('2026-12-03T06:30:00Z'), NOW)).toEqual({ identity: 'Azmodan' });
  });

  it("would place a spawn, and a double spawn's second boss, if an arena order were ever in the data", () => {
    const base = WORLD_BOSS_ROTATION!;
    const withArenas: Rotation = {
      ...base,
      cycle: base.cycle.map((s, i) => ({ ...s, region: i % 2 ? 'scosglen' : 'kehjistan' })),
      second: { regions: ['nahantu', 'skovos'], pin: { startMs: at('2026-10-24T11:00:00Z'), position: 0 } },
    };
    const s = source([], withArenas);
    // 03:00 on the 3rd: place 9 of the cycle (Scosglen here), and the 68th double spawn after the 11:00 pin (Nahantu).
    expect(s.details('worldBoss', occ('2026-12-03T03:00:00Z'), NOW).location)
      .toMatchObject({ value: 'Caen Adar, Scosglen; also The Cauldron, Nahantu', basis: 'predicted' });
    expect(s.radarPredictions('worldBoss', at('2026-12-03T03:00:00Z'), NOW)).toEqual([
      { region: 'scosglen', boss: 'Azmodan', confidence: 'inferred' },
      { region: 'nahantu', extra: true, confidence: 'inferred' },
    ]);
  });

  it('keeps predicting with no end date, and a rotation with a hold says Unknown once it runs out', () => {
    const s = source([]);
    // A spawn about six months on (1,250 spawns after the pin).
    const far = WORLD_BOSS_ROTATION!.pin.startMs + 1250 * PERIOD;
    const late = far - 30 * MIN;
    expect(s.details('worldBoss', { index: 0, startMs: far, endMs: far }, late).identity).toMatchObject({ known: true, basis: 'predicted' });
    expect(s.rotationNote(late)).toMatchObject({ predicting: true, untilMs: Infinity });
    const held = source([], { ...WORLD_BOSS_ROTATION!, holdMs: 7 * DAY });
    expect(held.details('worldBoss', occ('2026-12-09T00:30:00Z'), at('2026-12-09T00:00:00Z')).identity).toMatchObject({ known: false });
    expect(held.rotationNote(at('2026-12-09T00:00:00Z'))).toMatchObject({ predicting: false, untilMs: at('2026-12-08T19:30:00Z') });
  });

  it('without a rotation, predicts no World Boss', () => {
    expect(source([], null).predicted('worldBoss', at('2026-12-02T23:30:00Z'), NOW)).toEqual({});
  });
});
