// The schedule and details every view answers from, set up once for the page and for the overlay
// Streamer Mode makes, so the two cannot disagree.

import { IntelligenceDetailsSource } from './adapters/intelligence';
import { LocalScheduleSource } from './adapters/local-schedule';
import type { ScheduleSource } from './adapters/types';
import {
  bossNames, DETAIL_REASONS, eventDefinitions, HELLTIDE_CYCLES, LEGION_EXPANSION, LEGION_GROUPS, LOCATIONS, REGISTERED_RULES,
  resetBoundaries, SHARED_SIGHTINGS, WORLD_BOSS_ROTATION,
} from './data';
import { hasExtraSpawn, type EventKind } from './engine/events';
import type { Observation } from './engine/observations';

export const scheduleSource: ScheduleSource = new LocalScheduleSource(eventDefinitions());
export const SHARED_IDS = new Set(SHARED_SIGHTINGS.map((o) => o.id));
const WORLD_BOSS = eventDefinitions().find((d) => d.kind === 'worldBoss');

/** How long a spawn's marker stays after it starts, while the fight or event is under way. */
export const RADAR_GRACE_MS = { worldBoss: 10 * 60000, legion: 5 * 60000 };

/** Places and bosses, from the sightings given and the repeating orders in the data. */
export function createDetailsSource(sightings: () => Observation[], nowMs: () => number): IntelligenceDetailsSource {
  const definition = (kind: EventKind) => scheduleSource.definitions(nowMs()).find((d) => d.kind === kind);
  return new IntelligenceDetailsSource({
    reasons: DETAIL_REASONS,
    sightings,
    segments: (kind) => definition(kind)?.segments ?? [],
    trackSegments: (kind, track) => definition(kind)?.tracks?.find((t) => t.id === track)?.segments,
    registered: REGISTERED_RULES,
    boundaries: resetBoundaries(),
    regions: LOCATIONS.regions,
    arenas: LOCATIONS.worldBossArenas.map((a) => ({ name: a.name, region: a.region })),
    bosses: bossNames(),
    sites: LOCATIONS.legionSites.map((s) => ({ name: s.name, region: s.region })),
    isShared: (o) => SHARED_IDS.has(o.id),
    ...(WORLD_BOSS_ROTATION ? { rotation: WORLD_BOSS_ROTATION } : {}),
    helltideCycles: HELLTIDE_CYCLES,
    ...(LEGION_GROUPS ? { legionGroups: LEGION_GROUPS } : {}),
    ...(LEGION_EXPANSION ? { legionExpansion: LEGION_EXPANSION } : {}),
    ...(WORLD_BOSS?.extra ? { extra: { every: WORLD_BOSS.extra.every, has: (startMs: number) => hasExtraSpawn(WORLD_BOSS, startMs), confidence: WORLD_BOSS.extra.claim.confidence === 'confirmed' ? 'confirmed' as const : 'inferred' as const } } : {}),
  });
}
