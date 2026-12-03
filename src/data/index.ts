// Loads the repository's data files (data/*.json), checks them, and shapes them for the app.
// A failed check throws, so a bad edit breaks the build and the tests rather than the page.

import eventsJson from '../../data/events.json';
import locationsJson from '../../data/locations.json';
import observationsJson from '../../data/observations.json';
import rotationsJson from '../../data/rotations.json';
import seasonsJson from '../../data/seasons.json';
import type { DetailReasons } from '../adapters/offline-details';
import {
  sightingSegments, TRACK_IDS, TRACK_LABELS, trackOfSighting, trackSegmentsOf, type EventDefinition, type EventKind, type TimedSegment, type TrackId,
} from '../engine/events';
import { parseFile, type Observation, type ObservedEvent } from '../engine/observations';
import type { RegisteredRule } from '../engine/prediction';
import type { Cycle, Rotation } from '../engine/rotation';
import { anchorEvidence, MIN_DAYS, MIN_MATCHING } from '../engine/verification';
import type { MapData, MapMarker, MapRegion } from './map';
import {
  checkEvents, checkLocations, checkRotations, checkSeasons,
  type EventsFile, type LegionExpansionRecord, type LocationsFile, type RotationsFile, type SeasonsFile, type Source,
} from './schema';

export const EVENTS = eventsJson as EventsFile;
export const LOCATIONS = locationsJson as LocationsFile;
export const SEASONS = seasonsJson as SeasonsFile;
export const ROTATIONS = rotationsJson as RotationsFile;

const DAY_MS = 86400000;
const wb = ROTATIONS.worldBoss;

/** The World Boss rotation predictions come from (data/rotations.json). */
export const WORLD_BOSS_ROTATION: Rotation | undefined = wb && {
  cycle: wb.cycle,
  pin: { startMs: Date.parse(wb.pin.start), position: wb.pin.position },
  // An order that does not drift has no hold: it is predicted with no end date.
  holdMs: wb.holdDays === undefined ? Infinity : wb.holdDays * DAY_MS,
  ...(wb.second ? { second: { regions: wb.second.regions, pin: { startMs: Date.parse(wb.second.pin.start), position: wb.second.pin.position } } } : {}),
};

const ht = ROTATIONS.helltide;
const cycleOf = (c: { cycle: (string | null)[]; pin: { start: string; position: number } }): Cycle =>
  ({ values: c.cycle, pin: { startMs: Date.parse(c.pin.start), position: c.pin.position } });

/** The Helltide region cycles predictions come from (data/rotations.json), base-game and expansion. */
export const HELLTIDE_CYCLES: { base?: Cycle; expansion?: Cycle } = ht
  ? { base: cycleOf(ht.base), ...(ht.expansion ? { expansion: cycleOf(ht.expansion) } : {}) }
  : {};

const lg = ROTATIONS.legion;

/** The Legion's site groups and the cycle they come in (data/rotations.json). */
export const LEGION_GROUPS: { groups: Record<string, string[]>; cycle: Cycle } | undefined = lg
  ? { groups: lg.groups, cycle: cycleOf({ cycle: lg.cycle, pin: lg.pin }) }
  : undefined;

/**
 * The expansion-region Legion's site order and its caveats (data/rotations.json legion.expansion),
 * or nothing when it is absent or switched off ("enabled": false).
 */
export function legionExpansionOf(x: LegionExpansionRecord | undefined): { cycle: Cycle; caveats: Record<string, string> } | undefined {
  return x?.enabled ? { cycle: cycleOf(x), caveats: x.caveats ?? {} } : undefined;
}

export const LEGION_EXPANSION = legionExpansionOf(lg?.expansion);

/** Orders registered for our sightings to test; none is shown until sightings bear it out. */
export const REGISTERED_RULES: RegisteredRule[] = ROTATIONS.rules.map((r) => ({
  id: r.id, event: r.event, field: r.field, sequence: r.sequence, anchor: r.anchor, registeredOn: r.registeredOn,
  basis: r.basis, documented: r.sources.some((s) => s.kind === 'blizzard'),
}));

/**
 * Moments an order may reset: every season start, and any patch or maintenance the data names.
 * Order predictions use only sightings since the last one, and stop at the next one.
 */
export function resetBoundaries(): number[] {
  const seasons = SEASONS.seasons.filter((s) => s.startUtc).map((s) => Date.parse(s.startUtc!));
  const next = SEASONS.nextStartUtc ? [Date.parse(SEASONS.nextStartUtc)] : [];
  return [...seasons, ...next, ...ROTATIONS.resets.map((r) => Date.parse(r.at))].sort((a, b) => a - b);
}

// Our own in-game sightings, added to the repository from exported files. Every record must read
// cleanly: a damaged entry fails the check instead of being dropped quietly.
const parsedSightings = parseFile(JSON.stringify(observationsJson));
export const SHARED_SIGHTINGS: Observation[] = parsedSightings.observations;

const MIN = 60000;
const instant = (iso: string | null, fallback: number) => (iso === null ? fallback : Date.parse(iso));

/**
 * Checks across files: our shared sightings must agree with the schedules, and an anchor marked
 * Confirmed on the strength of our sightings must have enough of them (MIN_MATCHING starts on
 * MIN_DAYS different UTC days).
 */
export function crossCheck(events: EventsFile, sightings: Observation[]): string[] {
  const out: string[] = [];
  const seriesOf = (region: string): TrackId => (LOCATIONS.regions.find((r) => r.id === region)?.release === 'base' ? 'base' : 'expansion');
  for (const def of eventDefinitions(events)) {
    // Each sighting against its own track's schedule (a Nahantu Helltide against the :30 one).
    const ev = anchorEvidence(sightings, sightingSegments(def, seriesOf), def.kind);
    if (ev.disagreeing) out.push(`${def.kind}: ${ev.disagreeing} shared sighting(s) disagree with the schedule; fix the record or the anchor`);
    const trackEvidence = (track: TrackId) => (def.tracks
      ? anchorEvidence(sightings.filter((o) => trackOfSighting(def, o, seriesOf) === track), trackSegmentsOf(def, track), def.kind)
      : ev);
    const e = events.events.find((x) => x.id === def.kind)!;
    e.schedules.forEach((s, i) => {
      const byBlizzard = s.phase.sources.some((x) => x.kind === 'blizzard');
      const ev = trackEvidence(s.track ?? 'base');
      if (s.phase.confidence === 'confirmed' && !byBlizzard && !ev.qualifies) {
        out.push(`${def.kind} schedule ${i} phase: confirmed by sightings needs ${MIN_MATCHING} matching starts on ${MIN_DAYS} days (have ${ev.matching} on ${ev.days.length})`);
      }
    });
  }
  return out;
}

/** The event definitions the schedule source serves. */
export function eventDefinitions(file: EventsFile = EVENTS): EventDefinition[] {
  return file.events.map((e) => {
    const segmentsOf = (track: TrackId): TimedSegment[] => e.schedules
      .filter((s) => (s.track ?? 'base') === track)
      .map((s): TimedSegment => ({
        fromMs: instant(s.from, -Infinity),
        untilMs: instant(s.until, Infinity),
        schedule: { anchorMs: Date.parse(s.anchor), periodMs: s.periodMinutes * MIN, durationMs: s.durationMinutes * MIN },
        interval: s.interval,
        phase: s.phase,
      }))
      .sort((a, b) => a.fromMs - b.fromMs);
    const segments = segmentsOf('base');
    // Every track the data has, the base one first; a single-track event gets none.
    const ids = TRACK_IDS.filter((t) => e.schedules.some((s) => (s.track ?? 'base') === t));
    return {
      kind: e.id,
      name: e.name,
      checkedOn: file.checkedOn,
      notice: e.announcedChanges.find((c) => c.effective === null)?.summary ?? null,
      roster: e.roster,
      ...(e.extraSpawn ? { extra: { every: e.extraSpawn.every, anchorMs: Date.parse(e.extraSpawn.anchor), claim: e.extraSpawn } } : {}),
      segments,
      ...(ids.length > 1
        ? { tracks: ids.map((t) => ({ id: t, label: TRACK_LABELS[t], segments: t === 'base' ? segments : segmentsOf(t) })) }
        : {}),
    };
  });
}

export const DETAIL_REASONS: DetailReasons = Object.fromEntries(EVENTS.events.map((e) => [e.id, {
  location: { hint: e.details.location.hint, reason: e.details.location.reason },
  ...(e.details.identity ? { identity: { hint: e.details.identity.hint, reason: e.details.identity.reason } } : {}),
}])) as DetailReasons;

/** World Boss names, for the observation form. */
export function bossNames(): string[] {
  return EVENTS.events.find((e) => e.id === 'worldBoss')?.roster?.map((r) => r.name) ?? [];
}

/** Known place names for the sightings form. */
export function knownPlaces(event: ObservedEvent): string[] {
  if (event === 'worldBoss') return LOCATIONS.worldBossArenas.map((a) => a.name);
  if (event === 'legion') return LOCATIONS.legionSites.map((l) => l.name);
  if (event === 'helltideChest') return LOCATIONS.helltideChests.map((c) => c.name);
  return [];
}

function sourceText(ids: string[]): string {
  return ids.map((id) => LOCATIONS.sources[id]).filter((s): s is Source => !!s).map((s) => s.title).join('; ');
}

function buildMap(): MapData {
  const hostGroup = (id: string) => LOCATIONS.helltideRegions.find((g) => g.regions.includes(id));
  const regions: MapRegion[] = LOCATIONS.regions.map((r) => ({
    id: r.id,
    name: r.name,
    note: r.release === 'base' ? 'Base game region.' : `${r.release} region.`,
    waypoints: r.waypoints,
    waypointSource: sourceText(r.sources),
    helltide: !!hostGroup(r.id),
    // The panel states the mechanic plainly; how sure the data is, and its sources, stay in
    // data/locations.json (helltideRegions).
    helltideNote: `Can host a Helltide. ${r.release === 'base'
      ? 'In Season 16 (patch 3.3.0), base-game Helltides start on the hour and last 55 minutes.'
      : 'Needs the expansion. In Season 16 (patch 3.3.0), a Helltide runs in Nahantu or Skovos from :30 past the hour, for 55 minutes, every other hour.'}`,
    terrain: ({ fractured_peaks: 'snowbound highlands', scosglen: 'rainy coast and forest', dry_steppes: 'wind-carved grassland', kehjistan: 'desert and salt coast', hawezar: 'wetlands and swamp', nahantu: 'dense jungle', skovos: 'rocky island' } as Record<string, string>)[r.id] ?? 'Sanctuary',
  }));
  const markers: MapMarker[] = [
    ...LOCATIONS.regions.flatMap((r) => r.waypoints.map((name): MapMarker => ({
      id: `wp-${r.id}-${name}`, layer: 'waypoint', regionId: r.id, name, confidence: r.confidence,
      detail: 'Waypoint name verified by the listed official source. Its display placement is intentionally omitted until a position is independently verified.',
      source: sourceText(r.sources), checkedOn: LOCATIONS.checkedOn,
    }))),
    ...LOCATIONS.worldBossArenas.map((a): MapMarker => ({
      id: `wb-${a.region}`, layer: 'worldBoss', regionId: a.region, name: a.name, confidence: a.confidence,
      detail: 'One of the seven World Boss arenas. Any boss can appear in any arena; the in-game map shows which arena before the spawn.',
      source: sourceText(a.sources), checkedOn: LOCATIONS.checkedOn,
    })),
    ...LOCATIONS.legionSites.map((l): MapMarker => ({
      id: `legion-${l.region}`, layer: 'legion', regionId: l.region, name: l.name, confidence: l.confidence,
      detail: l.note ?? 'A Gathering Legions site.',
      source: sourceText(l.sources), checkedOn: LOCATIONS.checkedOn,
    })),
  ];
  return {
    banner: 'An overview, not a navigation map: a region lights when its event is seen in game, predicted, or narrowed to a few regions. Use the in-game map to travel.',
    regions,
    markers,
  };
}

// Check everything before anything is used. The constants and functions above must exist first.
const problems = [...checkEvents(EVENTS), ...checkLocations(LOCATIONS), ...checkSeasons(SEASONS), ...checkRotations(ROTATIONS, EVENTS, LOCATIONS)];
if (parsedSightings.rejected) problems.push(`observations: ${parsedSightings.rejected} unreadable record(s)`);
if (!problems.length) problems.push(...crossCheck(EVENTS, SHARED_SIGHTINGS));
if (problems.length) throw new Error(`Data check failed:\n${problems.join('\n')}`);

export const MAP_DATA: MapData = buildMap();

export type { EventKind };
