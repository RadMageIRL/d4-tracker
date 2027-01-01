// Season 16's two Helltides through Coming up, sightings, the radar and chests (v0.8.0 Phase 3).
import { describe, expect, it } from 'vitest';
import { crossCheck, eventDefinitions, EVENTS, LOCATIONS, SHARED_SIGHTINGS } from '../src/data';
import { chestState } from '../src/engine/chests';
import {
  concurrentAt, eventStatus, sightingSegments, trackName, trackOfSighting, trackSegmentsOf, type EventKind, type TrackId,
} from '../src/engine/events';
import { timingCheck, type Observation } from '../src/engine/observations';
import { radarLights, type RadarInput, type RadarPrediction } from '../src/engine/radar';
import { timelineItems } from '../src/ui/timeline';

const MIN = 60000;
const HOUR = 60 * MIN;
const at = (iso: string) => Date.parse(iso);
const defs = eventDefinitions();
const def = (k: EventKind) => defs.find((d) => d.kind === k)!;
const helltide = def('helltide');
const seriesOf = (region: string): TrackId => (LOCATIONS.regions.find((r) => r.id === region)?.release === 'base' ? 'base' : 'expansion');
let n = 0;
const obs = (rest: Partial<Observation> & Pick<Observation, 'event' | 'at'>): Observation =>
  ({ id: `in${n++}`, timing: 'during', recordedAt: rest.at, ...rest });
const status = (k: EventKind, nowMs: number) => eventStatus(def(k), { location: { known: false, reason: '' } }, nowMs);

describe('track names', () => {
  it('names each Helltide by its track while two run at once, and plainly before Season 16', () => {
    expect(trackName(helltide, 'base', at('2026-12-02T19:00:00Z'))).toBe('Base-game Helltide');
    expect(trackName(helltide, 'expansion', at('2026-12-02T19:30:00Z'))).toBe('Nahantu or Skovos Helltide');
    expect(trackName(helltide, 'base', at('2026-11-30T19:00:00Z'))).toBe('Helltide');
    expect(trackName(def('legion'), undefined, at('2026-12-02T19:00:00Z'))).toBe('Legion');
    expect(concurrentAt(helltide, at('2026-12-01T17:29:59Z'))).toBe(false);
    expect(concurrentAt(helltide, at('2026-12-01T17:30:00Z'))).toBe(true);
  });
});

describe('Coming up with two Helltides', () => {
  const NOW = at('2026-12-02T19:10:00Z');

  it('lists both tracks\' starts, in time order, each named and marked by its track, each every hour', () => {
    const items = timelineItems([status('helltide', NOW)], NOW, 3 * HOUR, 50);
    expect(items.map((i) => [new Date(i.startMs).toISOString().slice(11, 16), i.track, i.name])).toEqual([
      ['19:30', 'expansion', 'Nahantu or Skovos Helltide'],
      ['20:00', 'base', 'Base-game Helltide'],
      ['20:30', 'expansion', 'Nahantu or Skovos Helltide'],
      ['21:00', 'base', 'Base-game Helltide'],
      ['21:30', 'expansion', 'Nahantu or Skovos Helltide'],
      ['22:00', 'base', 'Base-game Helltide'],
    ]);
    // Each runs 55 minutes (v0.8.2), so a calendar entry of one overlaps the other by 25 minutes.
    expect(items.map((i) => [i.track, (i.endMs - i.startMs) / MIN])).toEqual([
      ['expansion', 55], ['base', 55], ['expansion', 55], ['base', 55], ['expansion', 55], ['base', 55],
    ]);
  });

  it('passes the track to the note, so only the base-game start gets a region', () => {
    const items = timelineItems([status('helltide', NOW)], NOW, HOUR, 50, (_k, _s, track) => (track === 'base' ? 'Fractured Peaks' : null));
    expect(items.map((i) => i.note ?? null)).toEqual([null, 'Fractured Peaks']);
  });

  it('lists the Helltide plainly before Season 16, without a track name', () => {
    const before = at('2026-11-30T19:10:00Z');
    const items = timelineItems([status('helltide', before)], before, 2 * HOUR, 50);
    expect(items.map((i) => [i.name, i.track])).toEqual([['Helltide', 'base'], ['Helltide', 'base']]);
  });

  it('keeps every other event as it was: one track, no track field', () => {
    const items = timelineItems([status('legion', NOW), status('worldBoss', NOW)], NOW, 6 * HOUR, 50);
    expect(items.every((i) => i.track === undefined && (i.name === 'Legion' || i.name === 'World Boss'))).toBe(true);
  });
});

describe('a sighting belongs to its own track', () => {
  it('goes by its region: a base-game region to the hourly Helltide, Nahantu or Skovos to the :30 one', () => {
    expect(trackOfSighting(helltide, obs({ event: 'helltide', at: '2026-12-02T19:40:00Z', region: 'kehjistan' }), seriesOf)).toBe('base');
    expect(trackOfSighting(helltide, obs({ event: 'helltide', at: '2026-12-02T19:40:00Z', region: 'nahantu' }), seriesOf)).toBe('expansion');
  });

  it('puts an expansion region before Season 16 on the one schedule there was', () => {
    expect(trackOfSighting(helltide, obs({ event: 'helltide', at: '2026-11-20T06:10:00Z', region: 'nahantu' }), seriesOf)).toBe('base');
  });

  it('without a region, goes to the track with the nearest start', () => {
    const start = (iso: string) => obs({ event: 'helltide', at: iso, timing: 'start' });
    expect(trackOfSighting(helltide, start('2026-12-02T19:31:00Z'), seriesOf)).toBe('expansion');
    expect(trackOfSighting(helltide, start('2026-12-02T20:01:00Z'), seriesOf)).toBe('base');
    expect(trackOfSighting(def('legion'), start('2026-12-02T20:01:00Z'), seriesOf)).toBe('base');
  });

  it('checks a :30 start against the :30 schedule: it agrees there, and would not against the hourly one', () => {
    const list = [obs({ event: 'helltide', at: '2026-12-02T19:30:00Z', timing: 'start', region: 'skovos' })];
    expect(timingCheck(list, sightingSegments(helltide, seriesOf), 'helltide')).toMatchObject({ checked: 1, agree: 1 });
    expect(timingCheck(list, helltide.segments, 'helltide').disagree).toHaveLength(1);
  });

  it('lets a shared :30 start pass the data check, which would fail it against the hourly schedule alone', () => {
    const shared = [obs({ event: 'helltide', at: '2026-12-02T19:30:00Z', timing: 'start', region: 'nahantu' })];
    expect(crossCheck(EVENTS, [...SHARED_SIGHTINGS, ...shared])).toEqual([]);
    const offGrid = [obs({ event: 'helltide', at: '2026-12-02T19:15:00Z', timing: 'start', region: 'nahantu' })];
    expect(crossCheck(EVENTS, [...SHARED_SIGHTINGS, ...offGrid]).join('\n')).toMatch(/helltide: 1 shared sighting\(s\) disagree/);
  });
});

describe('the radar with two Helltides', () => {
  const tracks = helltide.tracks!.map((t) => ({ id: t.id, segments: t.segments }));
  const EXP = new Set(['nahantu', 'skovos']);
  const input = (nowIso: string, sightings: Observation[], predict: RadarInput['predict'] = () => []): RadarInput => ({
    nowMs: at(nowIso), sightings,
    segments: { helltide: helltide.segments, worldBoss: def('worldBoss').segments, legion: def('legion').segments },
    helltideTracks: tracks,
    leadMs: { worldBoss: 30 * MIN, legion: 10 * MIN }, graceMs: { worldBoss: 10 * MIN, legion: 5 * MIN },
    predict, placeRegion: (_k, place) => LOCATIONS.legionSites.find((s) => s.name === place)?.region,
    series: (r) => (EXP.has(r) ? 'expansion' : 'base'), isExtraSpawn: (o) => !!o.region && EXP.has(o.region),
  });
  const possibleExpansion: RadarPrediction[] = [
    { region: 'nahantu', possible: true, confidence: 'confirmed' }, { region: 'skovos', possible: true, confidence: 'confirmed' },
  ];
  const predict: RadarInput['predict'] = (kind, _s, track) => (kind !== 'helltide' ? []
    : track === 'expansion' ? possibleExpansion : [{ region: 'fractured_peaks', confidence: 'inferred' }]);

  it('keeps a Nahantu mark lit for its own Helltide, to :25, past the base hour\'s end', () => {
    const mark = obs({ event: 'helltide', at: '2026-12-02T19:40:00Z', region: 'nahantu' });
    const lit = (iso: string) => radarLights(input(iso, [mark])).filter((l) => l.region === 'nahantu');
    expect(lit('2026-12-02T19:50:00Z')).toEqual([{
      kind: 'helltide', region: 'nahantu', startMs: at('2026-12-02T19:30:00Z'), untilMs: at('2026-12-02T20:25:00Z'),
      track: 'expansion', basis: 'seen', confidence: 'confirmed',
    }]);
    expect(lit('2026-12-02T20:10:00Z')).toHaveLength(1);
    expect(lit('2026-12-02T20:24:59Z')).toHaveLength(1);
    expect(lit('2026-12-02T20:25:00Z')).toEqual([]);
  });

  it('before Season 16, with one schedule in force, lights a Nahantu mark on it like any region', () => {
    const marks = [obs({ event: 'helltide', at: '2026-11-20T06:05:00Z', region: 'nahantu' }), obs({ event: 'helltide', at: '2026-11-20T06:06:00Z', region: 'fractured_peaks' })];
    const ls = radarLights(input('2026-11-20T06:10:00Z', marks));
    expect(ls.map((l) => [l.region, l.basis, l.track ?? null, l.untilMs])).toEqual([
      ['nahantu', 'seen', null, at('2026-11-20T06:55:00Z')], ['fractured_peaks', 'seen', null, at('2026-11-20T06:55:00Z')],
    ]);
  });

  it('keeps a base-game mark to its end at :55, not to :30', () => {
    const mark = obs({ event: 'helltide', at: '2026-12-02T19:40:00Z', region: 'kehjistan' });
    expect(radarLights(input('2026-12-02T19:54:59Z', [mark]))).toHaveLength(1);
    expect(radarLights(input('2026-12-02T19:55:00Z', [mark]))).toEqual([]);
  });

  it('shows Nahantu and Skovos as one of these until one is seen, and the base-game region as predicted', () => {
    const ls = radarLights(input('2026-12-02T19:50:00Z', [], predict));
    expect(ls.map((l) => [l.region, l.track, l.basis])).toEqual([
      ['fractured_peaks', 'base', 'predicted'], ['nahantu', 'expansion', 'possible'], ['skovos', 'expansion', 'possible'],
    ]);
    const seen = radarLights(input('2026-12-02T19:50:00Z', [obs({ event: 'helltide', at: '2026-12-02T19:45:00Z', region: 'skovos' })], predict));
    expect(seen.map((l) => [l.region, l.basis])).toEqual([['fractured_peaks', 'predicted'], ['skovos', 'seen']]);
  });

  it('never lets one track\'s sighting or prediction light the other\'s kind of region', () => {
    const cross: RadarInput['predict'] = (kind, _s, track) => (kind === 'helltide' && track === 'base' ? [{ region: 'skovos', confidence: 'inferred' }] : []);
    expect(radarLights(input('2026-12-02T19:50:00Z', [], cross))).toEqual([]);
  });

  it('lights a Legion\'s possible base-game regions and its predicted expansion site, and a seen expansion site leaves the possible ones', () => {
    const legion: RadarInput['predict'] = (kind) => (kind !== 'legion' ? [] : [
      { region: 'hawezar', possible: true, label: 'Haunted Wreckage or Crusader\'s Monument', confidence: 'inferred' },
      { region: 'dry_steppes', possible: true, label: 'Norgoi Vigil or Temple of Rot', confidence: 'inferred' },
      { place: 'Pirate Invasion', confidence: 'inferred' },
    ]);
    // A Legion starts at 20:10 UTC on December 2 (on the 25-minute grid); 20:05 is in its 10-minute lead-up.
    const ls = radarLights(input('2026-12-02T20:05:00Z', [], legion)).filter((l) => l.kind === 'legion');
    expect(ls.map((l) => [l.region, l.basis, l.label])).toEqual([
      ['skovos', 'predicted', 'Pirate Invasion'],
      ['hawezar', 'possible', 'Haunted Wreckage or Crusader\'s Monument'],
      ['dry_steppes', 'possible', 'Norgoi Vigil or Temple of Rot'],
    ]);
    const seenX = obs({ event: 'legion', at: '2026-12-02T20:10:00Z', timing: 'start', place: 'Cosmic Archives', region: 'skovos' });
    const withSeen = radarLights(input('2026-12-02T20:08:00Z', [seenX], legion)).filter((l) => l.kind === 'legion');
    expect(withSeen.map((l) => [l.region, l.basis])).toEqual([['skovos', 'seen'], ['hawezar', 'possible'], ['dry_steppes', 'possible']]);
    const seenBase = obs({ event: 'legion', at: '2026-12-02T20:10:00Z', timing: 'start', place: 'Norgoi Vigil', region: 'dry_steppes' });
    const baseSeen = radarLights(input('2026-12-02T20:08:00Z', [seenBase], legion)).filter((l) => l.kind === 'legion');
    expect(baseSeen.map((l) => [l.region, l.basis])).toEqual([['dry_steppes', 'seen'], ['skovos', 'predicted']]);
  });
});

describe('chest marks follow their own Helltide', () => {
  it('keeps a Nahantu chest active within the :30 Helltide, not past it', () => {
    const types = [{ id: 'mystery', name: 'Mystery', relocatesAtMinutes: [30] }];
    const spot = { key: 'nahantu|spot|hells-prize', region: 'nahantu', name: 'Spot', type: 'hells-prize', origin: 'yours' as const, confidence: 'confirmed' as const, sightings: 1, lastSeenMs: null };
    const mark = obs({ event: 'helltideChest', at: '2026-12-02T19:40:00Z', region: 'nahantu', place: 'Spot', chest: 'hells-prize' });
    const segs = trackSegmentsOf(helltide, 'expansion');
    expect(chestState(spot, [mark], segs, types, at('2026-12-02T20:15:00Z'))).toMatchObject({ state: 'active', untilMs: at('2026-12-02T20:25:00Z') });
    expect(chestState(spot, [mark], segs, types, at('2026-12-02T20:25:00Z'))).toEqual({ state: 'unverified' });
    // Against the base-game schedule the same mark would have ended at 19:55.
    expect(chestState(spot, [mark], helltide.segments, types, at('2026-12-02T20:15:00Z'))).toEqual({ state: 'unverified' });
  });
});
