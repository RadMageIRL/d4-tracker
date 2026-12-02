// Details from the player's own sightings and from predictions. For each occurrence, in this order
// of trust:
//   1. seen in game for this very occurrence (the player's log, or our shared data)
//   2. reported to the player by someone else (shown as such, never as seen)
//   3. predicted: a World Boss from the rotation in the data (src/engine/rotation.ts), re-pinned by
//      the player's own sightings; a Helltide region from the region cycles in the data; for a
//      Legion, the group of sites it comes from (candidates, never one site)
//   4. otherwise unknown, with the reason
// A sighting belongs to one occurrence, so it stops showing when that event is over.
//
// Two things run side by side and are kept apart: a Helltide in a base-game region and one in an
// expansion region, and every fourth World Boss's second boss in an expansion arena.

import type { EventDetails, EventKind, TrackId } from '../engine/events';
import { known, unknown, type Fact } from '../engine/facts';
import { isSeen, occurrenceOf, type Observation } from '../engine/observations';
import {
  buildModel, observedAt, PAIR_JOIN, predictAt, type RegisteredRule, type SequenceField, type SequenceModel,
} from '../engine/prediction';
import type { RadarPrediction } from '../engine/radar';
import { cycleAt, predictMain, predictSecond, repin, type Cycle, type Rotation, type RotationStep, type Sighted } from '../engine/rotation';
import type { Occurrence } from '../engine/schedule';
import { segmentAt, type Segment } from '../engine/segments';
import type { DetailReasons } from './offline-details';
import type { DetailsSource } from './types';

export interface IntelligenceInput {
  reasons: DetailReasons;
  /** Shared and local sightings together. */
  sightings: () => Observation[];
  segments: (kind: EventKind) => Segment[];
  /** Another track's segments (the Helltide's Nahantu or Skovos one, Season 16); undefined when the event has none. */
  trackSegments?: (kind: EventKind, track: TrackId) => Segment[] | undefined;
  registered: RegisteredRule[];
  /** Season starts and other moments an order may reset. */
  boundaries: number[];
  regions: { id: string; name: string; release: string }[];
  arenas: { name: string; region: string }[];
  bosses: string[];
  /** Legion sites by name, to place a logged site in its region. */
  sites?: { name: string; region: string }[];
  /** A record from the repository's shared data (shown to every visitor), not the player's own. */
  isShared?: (o: Observation) => boolean;
  /** The World Boss rotation (data/rotations.json); without it no World Boss is predicted. */
  rotation?: Rotation;
  /** Double spawns: every how many spawns, whether a start brings one, and how sure that rule is. */
  extra?: { every: number; has: (startMs: number) => boolean; confidence?: 'confirmed' | 'inferred' };
  /** The Helltide region cycles (data/rotations.json); without them Helltide regions come from sightings. */
  helltideCycles?: { base?: Cycle; expansion?: Cycle };
  /** The Legion's site groups and their cycle (data/rotations.json); without them, sightings only. */
  legionGroups?: { groups: Record<string, string[]>; cycle: Cycle };
  /** The expansion-region Legion's site order (data/rotations.json); without it, none is predicted. */
  legionExpansion?: { cycle: Cycle; caveats: Record<string, string> };
}

/** One track's view of the sightings: its schedule, its kind of region. */
interface TrackScope {
  segments: Segment[];
  include: (o: Observation) => boolean;
  series: TrackId;
}

export interface ModelSpec {
  /** Unique within the event. */
  key: string;
  field: SequenceField;
  /** For the card, e.g. "Boss order". */
  label: string;
  /** How many values are possible (0: count the ones seen). */
  domain: number;
  include?: (o: Observation) => boolean;
}

export type Models = Record<string, SequenceModel>;

export interface Prediction {
  identity?: string;
  location?: string;
  /** World Boss only: where the second boss of a double spawn appears. */
  second?: string;
}

/** The rotation's say on one World Boss spawn. */
interface RotationCall {
  main: RotationStep | null;
  /** The second boss's region, at a double spawn. */
  second: string | null;
  /** The pin it was worked out from. */
  pinMs: number;
}

export class IntelligenceDetailsSource implements DetailsSource {
  readonly id = 'intelligence';
  readonly label = 'your own sightings, and the repeating orders in the tracker\'s data, shown as Predicted';
  private cache = new Map<EventKind, { key: unknown[]; models: Models }>();
  private rotationCache: { key: unknown; rotation: Rotation | null } | null = null;
  private specList: Record<EventKind, ModelSpec[]>;
  private expansionRegions: Set<string>;
  private expansionArenas: Set<string>;

  constructor(private input: IntelligenceInput) {
    this.expansionRegions = new Set(input.regions.filter((r) => r.release !== 'base').map((r) => r.id));
    this.expansionArenas = new Set(input.arenas.filter((a) => this.expansionRegions.has(a.region)).map((a) => a.name));
    const base = input.regions.filter((r) => r.release === 'base').map((r) => r.id);
    const baseArenas = input.arenas.length - this.expansionArenas.size;
    const isBase = (o: Observation) => !!o.region && base.includes(o.region);
    const isExpansion = (o: Observation) => !!o.region && this.expansionRegions.has(o.region);
    this.specList = {
      // World Bosses come from the rotation; without one, the player's sightings can find an order.
      worldBoss: input.rotation ? [] : [
        { key: 'boss', field: 'boss', label: 'Boss order', domain: input.bosses.length, include: (o) => this.isMainSpawn(o) },
        { key: 'place', field: 'place', label: 'Arena order', domain: baseArenas, include: (o) => this.isMainSpawn(o) },
        { key: 'pair', field: 'pair', label: 'Boss and arena order', domain: input.bosses.length * baseArenas, include: (o) => this.isMainSpawn(o) },
      ],
      // A Legion's site group comes from the data; without it, the player's sightings can find an order.
      legion: input.legionGroups ? [] : [
        { key: 'place', field: 'place', label: 'Site order', domain: 0 },
        { key: 'region', field: 'region', label: 'Region order', domain: input.regions.length },
      ],
      // Helltide regions come from the cycles; without them, the player's sightings can find an order.
      helltide: input.helltideCycles?.base ? [] : [
        { key: 'base', field: 'region', label: 'Base-game region order', domain: base.length, include: isBase },
        { key: 'expansion', field: 'region', label: 'Expansion region order', domain: this.expansionRegions.size, include: isExpansion },
      ],
    };
  }

  /** A World Boss sighting of the main spawn: not in an expansion region or arena. */
  isMainSpawn(o: Observation): boolean {
    return !(o.region && this.expansionRegions.has(o.region)) && !(o.place && this.expansionArenas.has(o.place));
  }

  specs(kind: EventKind): ModelSpec[] {
    return this.specList[kind];
  }

  /** The order models for one event, recomputed only when the sightings or the schedule in force change. */
  models(kind: EventKind, nowMs: number): Models {
    const segs = this.input.segments(kind);
    const seg = segs.find((s) => nowMs >= s.fromMs && nowMs < s.untilMs) ?? null;
    const since = Math.max(-Infinity, ...this.input.boundaries.filter((b) => b <= nowMs));
    const next = Math.min(Infinity, ...this.input.boundaries.filter((b) => b > nowMs));
    const sightings = this.input.sightings();
    const key = [sightings, seg, since, next];
    const hit = this.cache.get(kind);
    if (hit && hit.key.every((k, i) => k === key[i])) return hit.models;
    const models: Models = {};
    for (const spec of this.specList[kind]) {
      const allowed = (v: string) => (spec.include ? spec.include({ id: 'x', event: kind, at: '', timing: 'start', recordedAt: '', region: v, place: v }) : true);
      models[spec.key] = buildModel({
        event: kind, field: spec.field, observations: sightings, segments: segs, nowMs,
        boundariesMs: this.input.boundaries, domainSize: spec.domain, registered: this.input.registered,
        include: spec.include,
        // A registered order applies to the spec whose sightings it describes.
        ruleFilter: (r) => r.event === kind && r.field === spec.field && r.sequence.every(allowed),
      });
    }
    this.cache.set(kind, { key, models });
    return models;
  }

  /**
   * The World Boss rotation as the player's own in-game sightings leave it: each one since the pin
   * that the rotation did not predict moves it (src/engine/rotation.ts).
   */
  rotation(): Rotation | null {
    const rot = this.input.rotation;
    if (!rot) return null;
    const sightings = this.input.sightings();
    if (this.rotationCache?.key === sightings) return this.rotationCache.rotation;
    const segs = this.input.segments('worldBoss');
    const seg = segmentAt(segs, rot.pin.startMs);
    let rotation: Rotation | null = null;
    if (seg) {
      const main: Sighted[] = [];
      const second: Sighted[] = [];
      for (const o of sightings) {
        if (o.event !== 'worldBoss' || o.timing === 'none' || !isSeen(o) || this.input.isShared?.(o)) continue;
        const occ = occurrenceOf(segs, o);
        if (!occ || occ.segment.fromMs !== seg.fromMs) continue;
        const region = o.region ?? (o.place ? this.placeRegion('worldBoss', o.place) : undefined);
        (this.isMainSpawn(o) ? main : second).push({ startMs: occ.startMs, ...(o.boss ? { boss: o.boss } : {}), ...(region ? { region } : {}) });
      }
      const period = seg.schedule.periodMs;
      rotation = repin(rot, main, second, period, period * (this.input.extra?.every ?? 1));
    }
    this.rotationCache = { key: sightings, rotation };
    return rotation;
  }

  /** What the rotation says about the World Boss starting at startMs (nothing under another schedule). */
  private rotationAt(startMs: number): RotationCall | null {
    const rot = this.rotation();
    const segs = this.input.segments('worldBoss');
    const seg = segmentAt(segs, startMs);
    if (!rot || !seg || segmentAt(segs, rot.pin.startMs)?.fromMs !== seg.fromMs) return null;
    const period = seg.schedule.periodMs;
    const extra = this.input.extra;
    return {
      main: predictMain(rot, startMs, period),
      second: extra?.has(startMs) ? predictSecond(rot, startMs, period * extra.every) : null,
      pinMs: rot.pin.startMs,
    };
  }

  /** The Helltide regions the cycles give for the Helltide starting at startMs (none under another schedule). */
  helltideAt(startMs: number): { base: string | null; expansion: string | null; pinMs: number } | null {
    const cycles = this.input.helltideCycles;
    if (!cycles?.base) return null;
    const segs = this.input.segments('helltide');
    const seg = segmentAt(segs, startMs);
    if (!seg) return null;
    const at = (c: Cycle | undefined) => (c && segmentAt(segs, c.pin.startMs)?.fromMs === seg.fromMs ? cycleAt(c, startMs, seg.schedule.periodMs) : null);
    return { base: at(cycles.base), expansion: at(cycles.expansion), pinMs: cycles.base.pin.startMs };
  }

  /** The group of sites the Legion starting at startMs comes from (none under another schedule). */
  legionGroupAt(startMs: number): string[] | null {
    const lg = this.input.legionGroups;
    if (!lg) return null;
    const segs = this.input.segments('legion');
    const seg = segmentAt(segs, startMs);
    if (!seg || segmentAt(segs, lg.cycle.pin.startMs)?.fromMs !== seg.fromMs) return null;
    const id = cycleAt(lg.cycle, startMs, seg.schedule.periodMs);
    return id ? lg.groups[id] ?? null : null;
  }

  /** The expansion-region site predicted for the Legion starting at startMs (none under another schedule). */
  legionExpansionAt(startMs: number): { place: string; region: string; caveat?: string } | null {
    const x = this.input.legionExpansion;
    if (!x) return null;
    const segs = this.input.segments('legion');
    const seg = segmentAt(segs, startMs);
    if (!seg || segmentAt(segs, x.cycle.pin.startMs)?.fromMs !== seg.fromMs) return null;
    const place = cycleAt(x.cycle, startMs, seg.schedule.periodMs);
    const region = place ? this.placeRegion('legion', place) : undefined;
    if (!place || !region) return null;
    const caveat = x.caveats[place];
    return { place, region: this.regionName(region), ...(caveat ? { caveat } : {}) };
  }

  /** The other expansion site of the same group's turns: the one two Legions on (none without a prediction). */
  private legionExpansionOtherAt(startMs: number): { place: string; region: string; caveat?: string } | null {
    const x = this.legionExpansionAt(startMs);
    const periodMs = segmentAt(this.input.segments('legion'), startMs)?.schedule.periodMs;
    const other = x && periodMs ? this.legionExpansionAt(startMs + 2 * periodMs) : null;
    return other && other.place !== x?.place ? other : null;
  }

  /** "Caen Adar, Scosglen": the arena of a region when the data has exactly one there. */
  private arenaIn(region: string): string {
    const here = this.input.arenas.filter((a) => a.region === region);
    return this.placeLabel('worldBoss', here.length === 1 ? here[0]!.name : undefined, region) ?? region;
  }

  /** For the World Boss card's About section: the pin predictions come from, and until when. */
  rotationNote(nowMs: number): { pinMs: number; untilMs: number; predicting: boolean } | null {
    const rot = this.rotation();
    if (!rot) return null;
    const untilMs = rot.pin.startMs + rot.holdMs;
    return { pinMs: rot.pin.startMs, untilMs, predicting: nowMs <= untilMs };
  }

  /** What the rotation (World Boss) or the trusted orders say about the occurrence starting at startMs. */
  predicted(kind: EventKind, startMs: number, nowMs: number): Prediction {
    const out: Prediction = {};
    if (kind === 'worldBoss' && this.input.rotation) {
      const r = this.rotationAt(startMs);
      if (r?.main) {
        out.identity = r.main.boss;
        if (r.main.region) out.location = this.arenaIn(r.main.region);
      }
      if (r?.second) out.second = this.arenaIn(r.second);
      return out;
    }
    if (kind === 'helltide' && this.input.helltideCycles?.base) {
      const c = this.helltideAt(startMs);
      const regions = [c?.base, c?.expansion].filter((r): r is string => !!r).map((r) => this.regionName(r));
      if (regions.length) out.location = regions.join(' and ');
      return out;
    }
    if (kind === 'legion' && this.input.legionGroups) {
      const sites = this.legionGroupAt(startMs);
      const regions = [...new Set((sites ?? []).map((s) => this.placeRegion('legion', s)).filter((r): r is string => !!r))];
      const x = this.legionExpansionAt(startMs);
      // Counted as on the card: the group's sites and the two expansion sites of its turns.
      const count = (sites?.length ?? 0) + (x ? 1 : 0) + (this.legionExpansionOtherAt(startMs) ? 1 : 0);
      const parts = [
        sites?.length ? `${count} candidates: ${regions.map((r) => this.regionName(r)).join(', ')}` : '',
        x ? `also ${x.place}, ${x.region}${x.caveat ? ` (${x.caveat})` : ''}` : '',
      ].filter(Boolean);
      if (parts.length) out.location = parts.join('; ');
      return out;
    }
    const m = this.models(kind, nowMs);
    const at = (key: string) => (m[key] ? predictAt(m[key]!, startMs) : null);
    if (kind === 'worldBoss') {
      const [pairBoss, pairPlace] = at('pair')?.split(PAIR_JOIN) ?? [];
      const boss = pairBoss ?? at('boss');
      const place = pairPlace ?? at('place');
      if (boss) out.identity = boss;
      if (place) out.location = this.placeLabel('worldBoss', place, undefined);
    } else if (kind === 'helltide') {
      const regions = [at('base'), at('expansion')].filter((r): r is string => !!r).map((r) => this.regionName(r));
      if (regions.length) out.location = regions.join(' and ');
    } else {
      const place = at('place');
      const region = at('region');
      if (place) out.location = this.placeLabel('legion', place, undefined);
      else if (region) out.location = this.regionName(region);
    }
    return out;
  }

  /**
   * What the trusted orders (Inferred or Confirmed) say about an occurrence, as raw ids for the
   * event radar. A predicted boss without a predicted place gives no region, so it lights nothing.
   */
  radarPredictions(kind: EventKind, startMs: number, nowMs: number, track?: TrackId): RadarPrediction[] {
    // The second World Boss of a double spawn is in an expansion region; which one is not predicted.
    const secondPossible = (): RadarPrediction[] => (this.input.extra?.has(startMs)
      ? [...this.expansionRegions].map((region) => ({ region, extra: true, possible: true, confidence: this.input.extra!.confidence ?? 'inferred' }))
      : []);
    if (kind === 'worldBoss' && this.input.rotation) {
      const r = this.rotationAt(startMs);
      return [
        // Only a predicted arena places a spawn; a predicted boss alone lights nothing.
        ...(r?.main?.region ? [{ region: r.main.region, boss: r.main.boss, confidence: 'inferred' as const }] : []),
        ...(r?.second ? [{ region: r.second, extra: true, confidence: 'inferred' as const }] : secondPossible()),
      ];
    }
    // Season 16's Nahantu or Skovos Helltide: Blizzard names the two regions; which one is not predicted.
    if (kind === 'helltide' && track === 'expansion') {
      return [...this.expansionRegions].map((region) => ({ region, possible: true, confidence: 'confirmed' as const }));
    }
    if (kind === 'helltide' && this.input.helltideCycles?.base) {
      const c = this.helltideAt(startMs);
      const regions = track === 'base' ? [c?.base] : [c?.base, c?.expansion];
      return regions.filter((r): r is string => !!r).map((region) => ({ region, confidence: 'inferred' as const }));
    }
    if (kind === 'legion' && this.input.legionGroups) {
      // The base-game Legion: one of its group's sites, so each of their regions is possible. The
      // expansion Legion: its site predicted on its own.
      const sites = this.legionGroupAt(startMs) ?? [];
      const byRegion = new Map<string, string[]>();
      for (const site of sites) {
        const region = this.placeRegion('legion', site);
        if (region) byRegion.set(region, [...(byRegion.get(region) ?? []), site]);
      }
      const x = this.legionExpansionAt(startMs);
      return [
        ...[...byRegion].map(([region, names]) => ({ region, possible: true, label: names.join(' or '), confidence: 'inferred' as const })),
        ...(x ? [{ place: x.place, confidence: 'inferred' as const }] : []),
      ];
    }
    const m = this.models(kind, nowMs);
    const trusted = (key: string): { v: string; confidence: 'confirmed' | 'inferred' } | null => {
      const model = m[key];
      const v = model ? predictAt(model, startMs) : null;
      return model && v ? { v, confidence: model.confidence === 'confirmed' ? 'confirmed' : 'inferred' } : null;
    };
    if (kind === 'worldBoss') {
      const pair = trusted('pair');
      if (pair) {
        const [boss, place] = pair.v.split(PAIR_JOIN);
        return place ? [{ place, ...(boss ? { boss } : {}), confidence: pair.confidence }] : [];
      }
      const place = trusted('place');
      const boss = trusted('boss');
      if (!place) return [];
      const confidence = place.confidence === 'confirmed' && (!boss || boss.confidence === 'confirmed') ? 'confirmed' : 'inferred';
      return [{ place: place.v, ...(boss ? { boss: boss.v } : {}), confidence }];
    }
    if (kind === 'helltide') {
      return ['base', 'expansion'].map(trusted).filter((r): r is NonNullable<typeof r> => !!r).map((r) => ({ region: r.v, confidence: r.confidence }));
    }
    const place = trusted('place');
    if (place) return [{ place: place.v, confidence: place.confidence }];
    const region = trusted('region');
    return region ? [{ region: region.v, confidence: region.confidence }] : [];
  }

  regionName(id: string): string {
    return this.input.regions.find((r) => r.id === id)?.name ?? id;
  }

  /** The region of a named World Boss arena or Legion site, from the data. */
  placeRegion(kind: EventKind, place: string): string | undefined {
    const list = kind === 'worldBoss' ? this.input.arenas : kind === 'legion' ? (this.input.sites ?? []) : [];
    return list.find((x) => x.name === place)?.region;
  }

  /** "Seared Basin, Kehjistan": a place with its region when the region is known. */
  placeLabel(kind: EventKind, place: string | undefined, region: string | undefined): string | undefined {
    const r = region ?? (place ? this.placeRegion(kind, place) : undefined);
    if (place && r) return `${place}, ${this.regionName(r)}`;
    return place ?? (r ? this.regionName(r) : undefined);
  }

  /**
   * The details of one track's occurrence. For the Helltide's two Season 16 tracks, only sightings
   * of that track's regions count (base-game regions, or Nahantu and Skovos), matched against that
   * track's own schedule, so each row of the card shows its own Helltide. Without tracks, the same
   * as details().
   */
  trackDetails(kind: EventKind, track: TrackId, occurrence: Occurrence | null, nowMs: number): EventDetails {
    const segments = this.input.trackSegments?.(kind, track);
    if (kind !== 'helltide' || !segments) return this.details(kind, occurrence, nowMs);
    const include = (o: Observation) => !!o.region && (this.expansionRegions.has(o.region) ? 'expansion' : 'base') === track;
    return this.details(kind, occurrence, nowMs, { segments, include, series: track });
  }

  /**
   * The card's details for one occurrence. They follow the same rule as the event radar, so the
   * card and the map tell the same story: a value is shown only when it was seen in game (by the
   * player, for this occurrence) or predicted by an order the sightings bore out (labeled). The
   * player's own unchecked reports appear only as a hint ("reported: ..., not checked").
   */
  details(kind: EventKind, occurrence: Occurrence | null, nowMs: number, scope?: TrackScope): EventDetails {
    const r = this.input.reasons[kind];
    const fallbackLocation = unknown(r.location.reason, r.location.hint);
    const fallbackIdentity = r.identity ? unknown(r.identity.reason, r.identity.hint) : undefined;
    const withIdentity = (location: Fact<string>, identity: Fact<string> | undefined): EventDetails =>
      (identity ? { location, identity } : { location });
    if (!occurrence) return withIdentity(fallbackLocation, fallbackIdentity);

    // Unchecked records that are research, not news, are left out entirely: a third-party
    // prediction (showing it would relay another tracker's prediction) and any report in the
    // shared data (it would reach every visitor).
    const here = observedAt(this.input.sightings().filter((o) => !scope || scope.include(o)), scope?.segments ?? this.input.segments(kind), kind, occurrence.startMs)
      .filter((o) => isSeen(o) || (!o.thirdParty && !this.input.isShared?.(o)));
    const regionOf = (o: Observation) => (o.region ? this.regionName(o.region) : undefined);
    const distinct = (values: (string | undefined)[]) => [...new Set(values.filter((v): v is string => !!v))];
    /** What was seen (a fact), and what was only reported (for a hint). */
    const gather = (list: Observation[], value: (o: Observation) => string | undefined) => {
      const seen = distinct(list.filter(isSeen).map(value));
      const told = distinct(list.filter((o) => !isSeen(o)).map(value)).filter((v) => !seen.includes(v));
      const source = told.length ? `Seen in game for this one. Also reported to you, not checked: ${told.join(' and ')}.` : 'Seen in game for this one';
      return { fact: seen.length ? known(seen.join(' and '), source, 'seen') : null, told };
    };
    const orElse = (g: { fact: Fact<string> | null; told: string[] }, predicted: Fact<string> | null, fallback: Fact<string>): Fact<string> => {
      if (g.fact) return g.fact;
      if (predicted?.known && g.told.length) return { ...predicted, source: `${predicted.source}. Reported to you, not checked in game: ${g.told.join(' and ')}.` };
      if (predicted) return predicted;
      if (g.told.length && !fallback.known) {
        return unknown(`${fallback.reason} Reported to you, not checked in game: ${g.told.join(' and ')}.`, `reported: ${g.told.join(' and ')}, not checked`);
      }
      return fallback;
    };
    const models = this.models(kind, nowMs);
    const p = this.predicted(kind, occurrence.startMs, nowMs);
    const predictedFact = (value: string | undefined, keys: string[]): Fact<string> | null => {
      if (!value) return null;
      const m = keys.map((k) => models[k]).find((x) => x && predictAt(x, occurrence.startMs));
      return known(value, m?.explanation ?? 'Predicted', 'predicted', m?.confidence === 'confirmed' ? 'confirmed' : 'inferred');
    };

    if (kind === 'helltide') {
      // Regions in the data's order (base-game first), whatever order they were logged in.
      const order = (o: Observation) => this.input.regions.findIndex((x) => x.id === o.region);
      const sorted = [...here].sort((a, b) => order(a) - order(b));
      const g = gather(sorted, regionOf);
      if (this.input.helltideCycles?.base) {
        // A Helltide seen in game wins for its kind (base-game or expansion); the other stays predicted.
        const c = this.helltideAt(occurrence.startMs);
        const seenKinds = new Set(sorted.filter((o) => isSeen(o) && o.region).map((o) => (this.expansionRegions.has(o.region!) ? 'expansion' : 'base')));
        const predicted = c ? [seenKinds.has('base') || scope?.series === 'expansion' ? null : c.base, seenKinds.has('expansion') || scope?.series === 'base' ? null : c.expansion]
          .filter((r): r is string => !!r).map((r) => this.regionName(r)) : [];
        const source = c ? `Predicted from the Helltide region cycle, pinned to the Helltide of ${new Date(c.pinMs).toISOString().slice(0, 16).replace('T', ' ')} UTC` : '';
        if (g.fact && predicted.length) return { location: known(`${g.fact.value} (seen); ${predicted.join(' and ')} (predicted)`, `${g.fact.source}. ${source}.`) };
        return { location: orElse(g, predicted.length ? known(predicted.join(' and '), source, 'predicted', 'inferred') : null, fallbackLocation) };
      }
      return { location: orElse(g, predictedFact(p.location, ['base', 'expansion']), fallbackLocation) };
    }
    if (kind === 'legion') {
      const where = (o: Observation) => this.placeLabel('legion', o.place, o.region);
      if (!this.input.legionGroups) return { location: orElse(gather(here, where), predictedFact(p.location, ['place', 'region']), fallbackLocation) };
      // Two Legions can run at once, as with Helltides: the base-game one (its group is predicted)
      // and one in an expansion region (its site predicted on its own, when the data has an order).
      // Each kind is judged on its own sightings.
      const inExpansion = (o: Observation) => {
        const r = o.region ?? (o.place ? this.placeRegion('legion', o.place) : undefined);
        return !!r && this.expansionRegions.has(r);
      };
      const g = gather(here.filter((o) => !inExpansion(o)), where);
      const x = gather(here.filter(inExpansion), where);
      const also = x.fact ? x.fact.value : undefined;
      const told = [...g.told, ...x.told];
      const toldNote = told.length ? ` Reported to you, not checked in game: ${told.join(' and ')}.` : '';
      // The base-game site seen in game wins; otherwise the group it comes from, as candidates.
      const sites = g.fact ? null : this.legionGroupAt(occurrence.startMs);
      if (sites?.length) {
        // A seen expansion Legion replaces the predicted one.
        const xPredicted = also ? null : this.legionExpansionAt(occurrence.startMs);
        const other = also ? null : this.legionExpansionOtherAt(occurrence.startMs);
        const count = sites.length + (xPredicted ? 1 : 0) + (other ? 1 : 0);
        const xNote = this.input.legionExpansion
          ? 'An expansion-region Legion runs at the same time; its site is predicted on its own, from a fixed order of expansion sites.'
          : 'An expansion-region Legion can run at the same time; it is not predicted.';
        const source = `Predicted: the base-game Legion's site group alternates every Legion, so it is at one of these ${sites.length} sites; which one is not predicted. ${xNote}${toldNote}`;
        return {
          location: known(`${count} candidates`, source, 'predicted', 'inferred'),
          candidates: sites.map((s) => ({ place: s, region: this.regionName(this.placeRegion('legion', s) ?? '') })),
          ...(also ? { also } : {}),
          ...(xPredicted ? { alsoPredicted: xPredicted } : {}),
          ...(other ? { alsoOther: other } : {}),
        };
      }
      const seen = g.fact && also ? known(`${g.fact.value}; also ${also}`, g.fact.source, 'seen') : g.fact ?? (also ? known(`also ${also}`, x.fact!.source, 'seen') : null);
      return { location: orElse({ fact: seen, told }, null, fallbackLocation) };
    }
    // World Boss: the main spawn first; a second boss in an expansion arena is added as "also".
    const main = here.filter((o) => this.isMainSpawn(o));
    const extra = here.filter((o) => !this.isMainSpawn(o));
    const both = (value: (o: Observation) => string | undefined) => {
      const a = gather(main, value);
      const b = gather(extra, value);
      let fact = a.fact;
      if (b.fact) fact = fact ? { ...fact, value: `${fact.value}; also ${b.fact.value}` } : known(`also ${b.fact.value}`, b.fact.source, 'seen');
      return { fact, told: [...a.told, ...b.told.map((v) => `also ${v}`)] };
    };
    const where = (o: Observation) => this.placeLabel('worldBoss', o.place, o.region);
    if (this.input.rotation) {
      const r = this.rotationAt(occurrence.startMs);
      const pinned = r ? new Date(r.pinMs).toISOString().slice(0, 16).replace('T', ' ') : '';
      const fromRotation = (value: string | undefined) =>
        (value ? known(value, `Predicted from the World Boss order, counted from the spawn of ${pinned} UTC`, 'predicted', 'inferred') : null);
      const place = p.location ? (p.second ? `${p.location}; also ${p.second}` : p.location) : p.second ? `also ${p.second}` : undefined;
      const location = orElse(both(where), fromRotation(place), fallbackLocation);
      const identity = fallbackIdentity ? orElse(both((o) => o.boss), fromRotation(p.identity), fallbackIdentity) : undefined;
      return withIdentity(location, identity);
    }
    const location = orElse(both(where), predictedFact(p.location, ['pair', 'place']), fallbackLocation);
    const identity = fallbackIdentity ? orElse(both((o) => o.boss), predictedFact(p.identity, ['pair', 'boss']), fallbackIdentity) : undefined;
    return withIdentity(location, identity);
  }
}
