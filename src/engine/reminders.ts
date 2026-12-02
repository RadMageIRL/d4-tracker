// Reminder planning. Pure: given the schedules, the player's chosen lead times and a time span,
// it lists which reminders fall due. The page checks once a second, but browsers slow timers in
// background tabs (Chrome can hold them to about once a minute), so a check can arrive late.
// Each check covers the span since the previous one, so nothing is fired twice, and a reminder
// that is more than GRACE_MS late (the computer slept, say) is dropped instead of firing stale.

import type { EventKind, TrackId } from './events';
import { startsInRange, type Segment } from './segments';

export interface ReminderRule {
  kind: EventKind;
  /** Minutes before the start. 0 means when it starts. */
  leadMinutes: number;
  /** Which track's starts (the Helltide's two, from Season 16); absent means the base track. */
  track?: TrackId;
}

export interface Reminder {
  /** Stable across tabs and reloads, so a system notification can use it as its tag. */
  id: string;
  kind: EventKind;
  /** Set only for a track other than the base one. */
  track?: TrackId;
  leadMinutes: number;
  fireAtMs: number;
  eventStartMs: number;
}

export const GRACE_MS = 3 * 60 * 1000;

/** The base track's segments, per event. */
export type ScheduleMap = Partial<Record<EventKind, Segment[]>>;
/** Every other track's segments, per event and track. */
export type TrackScheduleMap = Partial<Record<EventKind, Partial<Record<TrackId, Segment[]>>>>;

/**
 * A reminder's id. A base-track id is exactly what it was before tracks existed (kind, start,
 * lead), so a reminder fired before an upgrade is not fired again after it; another track's id
 * names the track, so two tracks can never share one.
 */
export function reminderId(kind: EventKind, startMs: number, leadMinutes: number, track?: TrackId): string {
  return track && track !== 'base' ? `${kind}:${track}:${startMs}:${leadMinutes}` : `${kind}:${startMs}:${leadMinutes}`;
}

/** Every reminder whose fire time falls in [fromMs, toMs). */
export function remindersBetween(schedules: ScheduleMap, rules: ReminderRule[], fromMs: number, toMs: number, tracks: TrackScheduleMap = {}): Reminder[] {
  const out: Reminder[] = [];
  for (const rule of rules) {
    const other = rule.track && rule.track !== 'base' ? rule.track : undefined;
    const segs = other ? tracks[rule.kind]?.[other] : schedules[rule.kind];
    if (!segs) continue;
    const lead = rule.leadMinutes * 60000;
    for (const o of startsInRange(segs, fromMs + lead, toMs + lead)) {
      out.push({
        id: reminderId(rule.kind, o.startMs, rule.leadMinutes, other),
        kind: rule.kind,
        ...(other ? { track: other } : {}),
        leadMinutes: rule.leadMinutes,
        fireAtMs: o.startMs - lead,
        eventStartMs: o.startMs,
      });
    }
  }
  return out.sort((a, b) => a.fireAtMs - b.fireAtMs || a.id.localeCompare(b.id));
}

/**
 * Reminders due at a check: fire time in (lastCheckMs, nowMs], and no more than GRACE_MS ago.
 */
export function dueReminders(schedules: ScheduleMap, rules: ReminderRule[], lastCheckMs: number, nowMs: number, tracks: TrackScheduleMap = {}): Reminder[] {
  if (nowMs <= lastCheckMs) return [];
  const from = Math.max(lastCheckMs + 1, nowMs - GRACE_MS);
  return remindersBetween(schedules, rules, from, nowMs + 1, tracks);
}
