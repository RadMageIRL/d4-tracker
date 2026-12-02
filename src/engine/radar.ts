// The event radar: which regions of the overview to light, and why.
//
// A region lights when its event is known, predicted or narrowed down for that very occurrence:
//   - seen: a sighting the player checked in game names the region (or the arena or site, whose
//     region is then known), for this Helltide or this spawn;
//   - predicted: the World Boss rotation (src/engine/rotation.ts), an order in the data, or an
//     order the player's sightings bore out (src/engine/prediction.ts) gives it, labeled Predicted;
//   - possible: the event is in one of a few regions and which one is not known ("one of these":
//     the Nahantu or Skovos Helltide, the base-game Legion's site group, a second World Boss).
// For each part of an occurrence (a Helltide track, the base-game or expansion Legion, the main or
// second World Boss), what was seen wins over a prediction, and a prediction over a set of
// possible regions. Never from a secondhand report, an unchecked third-party prediction, a record
// in the shared data, or a sighting of another occurrence; and never because a region merely has
// a possible arena or Legion site. A light goes out when its event is over.

import type { TrackId } from './events';
import { isSeen, occurrenceOf, type Observation } from './observations';
import { activeOccurrence, segmentAt, startsInRange, type Segment } from './segments';

export type RadarKind = 'helltide' | 'worldBoss' | 'legion';
export type RadarBasis = 'seen' | 'predicted' | 'possible';

export interface RadarLight {
  kind: RadarKind;
  region: string;
  startMs: number;
  /** When the light goes out: the Helltide's end, or a spawn's start plus its grace. */
  untilMs: number;
  /** The boss (World Boss) or the place (arena, Legion site, or a possible site's names), when known. */
  label?: string;
  /** World Boss only: the second boss of a double spawn, in an expansion region. */
  extra?: boolean;
  /** Helltide only, from Season 16: which of the two running at once. */
  track?: TrackId;
  basis: RadarBasis;
  /**
   * Seen in game: Confirmed. Predicted: Inferred (Confirmed only when Blizzard documents the
   * order). Possible: how sure the set of regions is (Confirmed when Blizzard names it).
   */
  confidence: 'confirmed' | 'inferred';
}

export interface RadarPrediction {
  region?: string;
  /** An arena or site name; its region is looked up. */
  place?: string;
  boss?: string;
  /** World Boss only: the second boss of a double spawn. */
  extra?: boolean;
  /** One of a set of possible regions, not a prediction of this one. */
  possible?: boolean;
  /** For a possible region: what may be there (the candidate sites). */
  label?: string;
  confidence: 'confirmed' | 'inferred';
}

/** One Helltide track's schedule (Season 16 runs two at once). */
export interface RadarTrack {
  id: TrackId;
  segments: Segment[];
}

export interface RadarInput {
  nowMs: number;
  sightings: Observation[];
  segments: Record<RadarKind, Segment[]>;
  /**
   * The Helltide's tracks when it has more than one (Season 16): each is lit on its own, from the
   * sightings and predictions of its own kind of region, until its own occurrence ends.
   */
  helltideTracks?: RadarTrack[];
  /** How long before a spawn its marker shows. */
  leadMs: { worldBoss: number; legion: number };
  /** How long after a spawn its marker stays (the fight or event is under way). */
  graceMs: { worldBoss: number; legion: number };
  /** Predictions for an occurrence (and a Helltide track): predicted and possible regions. */
  predict: (kind: RadarKind, startMs: number, track?: TrackId) => RadarPrediction[];
  /** The region of a named World Boss arena or Legion site. */
  placeRegion: (kind: RadarKind, place: string) => string | undefined;
  /** Which kind of region it is: base game, or expansion (Nahantu, Skovos). */
  series: (region: string) => TrackId;
  /** A World Boss sighting of the second spawn of a double spawn (in an expansion arena or region). */
  isExtraSpawn: (o: Observation) => boolean;
  /** Records in the repository's shared data: research records, never lit. */
  isShared?: (o: Observation) => boolean;
}

/** May this record light a region? Only one the player checked in game, from their own log. */
function trusted(o: Observation, input: RadarInput): boolean {
  return isSeen(o) && !input.isShared?.(o);
}

function regionOf(o: Observation, kind: RadarKind, input: RadarInput): string | undefined {
  if (o.region) return o.region;
  return o.place ? input.placeRegion(kind, o.place) : undefined;
}

/**
 * Lights for one occurrence, part by part: `slot` names the part a region belongs to. Seen
 * regions first; then predictions for parts with nothing seen; then possible regions for parts
 * with nothing seen or predicted.
 */
function lightOccurrence(
  out: RadarLight[], base: Omit<RadarLight, 'region' | 'basis' | 'confidence'>,
  seen: { region: string; slot: string; label?: string; extra?: boolean }[],
  predictions: RadarPrediction[], slotOf: (region: string, p?: RadarPrediction) => string,
  regionOfPrediction: (p: RadarPrediction) => string | undefined, labelOf: (p: RadarPrediction) => string | undefined = () => undefined,
): void {
  const lit = new Set<string>();
  /** Parts with a light so far. */
  const known = new Set<string>();
  const push = (region: string, slot: string, basis: RadarBasis, confidence: RadarLight['confidence'], label?: string, extra?: boolean) => {
    const key = `${region}|${slot}`;
    if (lit.has(key)) return;
    lit.add(key);
    known.add(slot);
    out.push({ ...base, region, basis, confidence, ...(label ? { label } : {}), ...(extra ? { extra } : {}) });
  };
  for (const s of seen) push(s.region, s.slot, 'seen', 'confirmed', s.label, s.extra);
  // A part seen in game is not predicted over; a part predicted is not widened to a set.
  const seenSlots = new Set(known);
  for (const p of predictions.filter((x) => !x.possible)) {
    const region = regionOfPrediction(p);
    if (!region) continue;
    const slot = slotOf(region, p);
    if (seenSlots.has(slot)) continue;
    push(region, slot, 'predicted', p.confidence, labelOf(p), p.extra);
  }
  const placedSlots = new Set(known);
  for (const p of predictions.filter((x) => x.possible)) {
    const region = regionOfPrediction(p);
    if (!region) continue;
    const slot = slotOf(region, p);
    if (placedSlots.has(slot)) continue;
    push(region, slot, 'possible', p.confidence, p.label, p.extra);
  }
}

export function radarLights(input: RadarInput): RadarLight[] {
  const out: RadarLight[] = [];
  const { nowMs } = input;

  // Helltides: each track's occurrence in progress. One track (before Season 16) takes every
  // region, base-game and expansion apart; with two, each takes only its own kind of region.
  // Tracks count apart only while both are in force (Season 16); before that the one schedule
  // covered every region.
  const inForce = (input.helltideTracks ?? []).filter((t) => segmentAt(t.segments, nowMs) !== null);
  const tracks: { id?: TrackId; segments: Segment[] }[] = inForce.length > 1 ? inForce : [{ segments: input.segments.helltide }];
  for (const tr of tracks) {
    const ht = activeOccurrence(tr.segments, nowMs);
    if (!ht) continue;
    const mine = (region: string) => !tr.id || input.series(region) === tr.id;
    const seen: { region: string; slot: string }[] = [];
    for (const o of input.sightings) {
      if (o.event !== 'helltide' || o.timing === 'none' || !o.region || !mine(o.region) || !trusted(o, input)) continue;
      if (Date.parse(o.at) > nowMs || occurrenceOf(tr.segments, o)?.startMs !== ht.startMs) continue;
      seen.push({ region: o.region, slot: input.series(o.region) });
    }
    const predictions = input.predict('helltide', ht.startMs, tr.id).filter((p) => !p.region || mine(p.region));
    lightOccurrence(out, { kind: 'helltide', startMs: ht.startMs, untilMs: ht.endMs, ...(tr.id ? { track: tr.id } : {}) },
      seen, predictions, (region) => input.series(region), (p) => p.region);
  }

  // World Boss and Legion: each start in its window, from lead-up to just after the start. The
  // World Boss has two parts (the main spawn, the second boss); the Legion two (its base-game site,
  // its expansion site).
  for (const kind of ['worldBoss', 'legion'] as const) {
    const lead = input.leadMs[kind];
    const grace = input.graceMs[kind];
    for (const occ of startsInRange(input.segments[kind], nowMs - grace + 1, nowMs + lead + 1)) {
      const seen: { region: string; slot: string; label?: string; extra?: boolean }[] = [];
      for (const o of input.sightings) {
        if (o.event !== kind || o.timing === 'none' || !trusted(o, input)) continue;
        if (occurrenceOf(input.segments[kind], o)?.startMs !== occ.startMs) continue;
        const region = regionOf(o, kind, input);
        if (!region) continue;
        const extra = kind === 'worldBoss' && input.isExtraSpawn(o);
        const label = kind === 'worldBoss' ? o.boss : o.place;
        seen.push({ region, slot: kind === 'worldBoss' ? (extra ? 'extra' : 'main') : input.series(region), ...(label ? { label } : {}), ...(extra ? { extra } : {}) });
      }
      lightOccurrence(out, { kind, startMs: occ.startMs, untilMs: occ.startMs + grace }, seen, input.predict(kind, occ.startMs),
        (region, p) => (kind === 'worldBoss' ? (p?.extra ? 'extra' : 'main') : input.series(region)),
        (p) => p.region ?? (p.place ? input.placeRegion(kind, p.place) : undefined),
        (p) => (kind === 'worldBoss' ? p.boss : p.place));
    }
  }
  return out;
}
