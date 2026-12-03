import { describe, expect, it } from 'vitest';
import { IntelligenceDetailsSource } from '../src/adapters/intelligence';
import { bossNames, DETAIL_REASONS, eventDefinitions, EVENTS, HELLTIDE_CYCLES, LOCATIONS, ROTATIONS } from '../src/data';
import { checkRotations, type RotationsFile } from '../src/data/schema';
import type { EventKind, TrackId } from '../src/engine/events';
import type { Observation } from '../src/engine/observations';
import { cycleAt, type Cycle } from '../src/engine/rotation';
import type { Segment } from '../src/engine/segments';

const HOUR = 3600000;
const at = (iso: string) => Date.parse(iso);
const PIN = at('2026-10-24T18:00:00Z');

describe('a Helltide region cycle', () => {
  const c: Cycle = { values: ['a', null, 'b'], pin: { startMs: PIN, position: 1 } };

  it('steps one place per Helltide from its pin, wrapping, with null where none runs', () => {
    expect([0, 1, 2, 3, 4].map((k) => cycleAt(c, PIN + k * HOUR, HOUR))).toEqual([null, 'b', 'a', null, 'b']);
  });

  it('gives nothing before its pin or off the hour', () => {
    expect(cycleAt(c, PIN - HOUR, HOUR)).toBeNull();
    expect(cycleAt(c, PIN + HOUR + 60000, HOUR)).toBeNull();
  });
});

describe('the Helltide region cycle in the data (Season 16)', () => {
  // The order the records fitted before Season 16; Season 16 kept the order and its place in it.
  const ORDER = ['fractured_peaks', 'scosglen', 'dry_steppes', 'kehjistan', 'hawezar'];
  const base = HELLTIDE_CYCLES.base!;
  /** The first Season 16 base-game Helltide, where the cycle is pinned. */
  const PINNED = at('2026-12-01T18:00:00Z');
  /** One player's forum report of a Kehjistan Helltide: a known miss. */
  const REPORTED = at('2026-12-02T03:00:00Z');

  it('passes the data checks, and the checks refuse bad cycles', () => {
    expect(checkRotations(ROTATIONS, EVENTS, LOCATIONS)).toEqual([]);
    const bad = structuredClone(ROTATIONS) as RotationsFile;
    bad.helltide!.base.cycle[0] = null;
    bad.helltide!.base.cycle[1] = 'nahantu';
    bad.helltide!.expansion = { cycle: [null, 'scosglen'], pin: { start: '2026-12-02T03:30:00Z', position: 2 } };
    const problems = checkRotations(bad, EVENTS, LOCATIONS).join('\n');
    expect(problems).toMatch(/helltide rotation base step 0: null is not a base-game region/);
    expect(problems).toMatch(/helltide rotation base step 1: nahantu is not a base-game region/);
    expect(problems).toMatch(/helltide rotation expansion step 1: scosglen is not an expansion region/);
    expect(problems).toMatch(/helltide rotation expansion pin: position must be 0 to 1/);
  });

  it('is pinned on the hour at the first Season 16 Helltide, in the place the cycle had before Season 16; the forum report is a known miss', () => {
    expect(base.pin.startMs % HOUR).toBe(0);
    expect(base.pin.startMs).toBe(PINNED);
    expect(cycleAt(base, PINNED, HOUR)).toBe('scosglen');
    // Before Season 16 the records fitted the cycle from 2026-04-29 19:00 UTC (Kehjistan): the same place.
    const before = at('2026-04-29T19:00:00Z');
    for (const t of [PINNED, PINNED + 6 * HOUR, PINNED + 1000 * HOUR]) expect(cycleAt(base, t, HOUR)).toBe(ORDER[(3 + (t - before) / HOUR) % 5]);
    expect(cycleAt(base, REPORTED, HOUR)).toBe('fractured_peaks');
    expect(ROTATIONS.helltide!.basis).toMatch(/Known miss: one player's forum report of a Kehjistan Helltide/);
  });

  it('visits every base-game region once per cycle, in the order the records fitted', () => {
    expect([...base.values].sort()).toEqual([...ORDER].sort());
    const start = base.values.indexOf(ORDER[0]!);
    expect(ORDER.map((_, i) => base.values[(start + i) % 5])).toEqual(ORDER);
  });

  it('gives the base region of each hour one step on along that order, for weeks ahead, never the same twice in a row', () => {
    for (let t = PINNED; t < PINNED + 30 * 24 * HOUR; t += HOUR) {
      expect(cycleAt(base, t, HOUR)).toBe(ORDER[(1 + (t - PINNED) / HOUR) % 5]);
      expect(cycleAt(base, t + HOUR, HOUR)).not.toBe(cycleAt(base, t, HOUR));
    }
  });

  it('has no cycle for the Nahantu or Skovos Helltide: no order for it is known', () => {
    expect(HELLTIDE_CYCLES.expansion).toBeUndefined();
    expect(ROTATIONS.helltide!.expansion).toBeUndefined();
  });
});

describe('the Helltide card and radar from the cycle', () => {
  const defs = eventDefinitions();
  const helltide = defs.find((d) => d.kind === 'helltide')!;
  const segsOf = (k: EventKind) => defs.find((d) => d.kind === k)!.segments;
  const trackSegs = (k: EventKind, t: TrackId) => defs.find((d) => d.kind === k)?.tracks?.find((x) => x.id === t)?.segments;
  let n = 0;
  const mark = (iso: string, region: string, rest: Partial<Observation> = {}): Observation =>
    ({ id: `hc${n++}`, event: 'helltide', at: iso, timing: 'during', region, recordedAt: iso, ...rest });
  const source = (list: Observation[], opts: { cycles?: boolean; segments?: (k: EventKind) => Segment[] } = {}) => new IntelligenceDetailsSource({
    reasons: DETAIL_REASONS, sightings: () => list, segments: opts.segments ?? segsOf, trackSegments: trackSegs, registered: [], boundaries: [],
    regions: LOCATIONS.regions, arenas: LOCATIONS.worldBossArenas, bosses: bossNames(),
    ...(opts.cycles === false ? {} : { helltideCycles: HELLTIDE_CYCLES }),
  });
  const occ = (iso: string) => ({ index: 0, startMs: at(iso), endMs: at(iso) + HOUR });
  const NOW = at('2026-12-02T19:10:00Z');

  it('predicts the base-game region of the Helltide in progress, labeled predicted', () => {
    // From the pin (18:00 UTC on December 1, Scosglen): 19:00 on December 2 (25 hours on) Scosglen, 20:00 Dry Steppes.
    expect(source([]).details('helltide', occ('2026-12-02T19:00:00Z'), NOW).location)
      .toMatchObject({ known: true, value: 'Scosglen', basis: 'predicted' });
    expect(source([]).trackDetails('helltide', 'base', occ('2026-12-02T20:00:00Z'), NOW).location)
      .toMatchObject({ value: 'Dry Steppes', basis: 'predicted' });
  });

  it('predicts no region for the Nahantu or Skovos row', () => {
    expect(source([]).trackDetails('helltide', 'expansion', occ('2026-12-02T19:30:00Z'), NOW).location.known).toBe(false);
    expect(source([]).predicted('helltide', at('2026-12-02T19:30:00Z'), NOW)).toEqual({});
  });

  it('lights the base-game region as Predicted, and Nahantu and Skovos as one of these', () => {
    expect(source([]).radarPredictions('helltide', at('2026-12-02T19:00:00Z'), NOW, 'base')).toEqual([{ region: 'scosglen', confidence: 'inferred' }]);
    expect(source([]).radarPredictions('helltide', at('2026-12-02T19:30:00Z'), NOW, 'expansion')).toEqual([
      { region: 'nahantu', possible: true, confidence: 'confirmed' }, { region: 'skovos', possible: true, confidence: 'confirmed' },
    ]);
  });

  it('shows the base-game region seen in game instead of the prediction', () => {
    const d = source([mark('2026-12-02T19:05:00Z', 'kehjistan')]).trackDetails('helltide', 'base', occ('2026-12-02T19:00:00Z'), NOW).location;
    expect(d).toMatchObject({ known: true, value: 'Kehjistan', basis: 'seen' });
  });

  it('is not moved by a mark: the next hour stays on the cycle', () => {
    const s = source([mark('2026-12-02T19:05:00Z', 'kehjistan')]);
    expect(s.predicted('helltide', at('2026-12-02T20:00:00Z'), NOW)).toEqual({ location: 'Dry Steppes' });
  });

  it('keeps a report in the prediction\'s note, never as the region', () => {
    const d = source([mark('2026-12-02T19:05:00Z', 'kehjistan', { provenance: 'reported' })]).trackDetails('helltide', 'base', occ('2026-12-02T19:00:00Z'), NOW).location;
    expect(d).toMatchObject({ value: 'Scosglen', basis: 'predicted' });
    expect(d.known && d.source).toMatch(/Reported to you, not checked in game: Kehjistan\.$/);
  });

  it('predicts nothing under a new Helltide schedule until the data pins the cycle there', () => {
    const now = segsOf('helltide').find((s) => s.fromMs <= NOW && NOW < s.untilMs)!;
    const split = at('2026-12-10T00:00:00Z');
    const segments = (k: EventKind) => (k === 'helltide' ? [{ ...now, untilMs: split }, { ...now, fromMs: split }] : segsOf(k));
    const s = source([], { segments });
    expect(s.predicted('helltide', at('2026-12-09T23:00:00Z'), NOW).location).toBeTruthy();
    expect(s.predicted('helltide', at('2026-12-10T01:00:00Z'), NOW)).toEqual({});
  });

  it('predicts no region before Season 16 or before its pin', () => {
    const s = source([]);
    expect(s.predicted('helltide', at('2026-11-30T12:00:00Z'), NOW)).toEqual({});
    expect(s.radarPredictions('helltide', at('2026-11-30T12:00:00Z'), NOW)).toEqual([]);
    // From the pin on (a cycle predicts nothing before its pin).
    expect(s.predicted('helltide', at('2026-12-01T17:00:00Z'), NOW)).toEqual({});
    expect(s.predicted('helltide', at('2026-12-01T18:00:00Z'), NOW)).toEqual({ location: 'Scosglen' });
    expect(helltide.tracks?.map((t) => t.id)).toEqual(['base', 'expansion']);
  });

  it('without the cycle, predicts no base-game region; Nahantu or Skovos stays one of the two', () => {
    expect(source([], { cycles: false }).radarPredictions('helltide', at('2026-12-02T19:00:00Z'), NOW, 'base')).toEqual([]);
    expect(source([], { cycles: false }).radarPredictions('helltide', at('2026-12-02T19:30:00Z'), NOW, 'expansion')).toHaveLength(2);
  });
});
