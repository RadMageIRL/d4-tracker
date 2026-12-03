import { describe, expect, it } from 'vitest';
import { DETAIL_REASONS, eventDefinitions } from '../src/data';
import { OfflineDetailsSource } from '../src/adapters/offline-details';
import { eventStatus } from '../src/engine/events';
import { APP_TITLE, documentTitle, tabTitle } from '../src/engine/title';

const offline = new OfflineDetailsSource(DETAIL_REASONS);
const at = (t: number) => eventDefinitions().map((d) => eventStatus(d, offline.details(d.kind), t));
// 2026-10-24 15:14:30 UTC: Helltide active until 15:55, Legion next at 15:20, World Boss at 18:00.
const now = Date.UTC(2026, 9, 24, 15, 14, 30);

describe('tab title', () => {
  it('counts down to the soonest start with seconds while visible', () => {
    expect(tabTitle(at(now), 'next', true)).toBe(`Legion 5:30 - ${APP_TITLE}`);
  });

  it('shows whole minutes, rounded up, in a background tab', () => {
    expect(tabTitle(at(now), 'next', false)).toBe(`Legion in 6 min - ${APP_TITLE}`);
  });

  it('follows a chosen event', () => {
    expect(tabTitle(at(now), 'worldBoss', true)).toBe(`World Boss 2:45:30 - ${APP_TITLE}`);
  });

  it('counts a running Helltide down to its end when Helltide is chosen', () => {
    expect(tabTitle(at(now), 'helltide', true)).toBe(`Helltide 40:30 left - ${APP_TITLE}`);
    expect(tabTitle(at(now), 'helltide', false)).toBe(`Helltide 41 min left - ${APP_TITLE}`);
  });

  it('is just the app name when turned off or when nothing is shown', () => {
    expect(tabTitle(at(now), 'off', true)).toBe(APP_TITLE);
    expect(tabTitle([], 'next', true)).toBe(APP_TITLE);
  });

  it('picks the next event among those passed in (hidden cards are left out by the caller)', () => {
    const noLegion = at(now).filter((s) => s.kind !== 'legion');
    expect(tabTitle(noLegion, 'next', true)).toBe(`Helltide 45:30 - ${APP_TITLE}`);
  });
});

describe('document title', () => {
  const PAGE = 'Diablo IV Tracker - Helltide, World Boss and Legion Timers | RadMage Labs';

  it('keeps the page\'s own title in the main window while it is in view, whatever is chosen', () => {
    for (const choice of ['next', 'helltide', 'worldBoss', 'legion', 'off'] as const) {
      expect(documentTitle(at(now), choice, true, false, PAGE)).toBe(PAGE);
    }
  });

  it('counts down in whole minutes when the main window\'s tab is in the background', () => {
    expect(documentTitle(at(now), 'next', false, false, PAGE)).toBe(`Legion in 6 min - ${APP_TITLE}`);
    expect(documentTitle(at(now), 'helltide', false, false, PAGE)).toBe(`Helltide 41 min left - ${APP_TITLE}`);
  });

  it('counts down in the pop-out, with seconds while it is in view', () => {
    expect(documentTitle(at(now), 'next', true, true, PAGE)).toBe(`Legion 5:30 - ${APP_TITLE}`);
    expect(documentTitle(at(now), 'next', false, true, PAGE)).toBe(`Legion in 6 min - ${APP_TITLE}`);
  });

  it('falls back to the page\'s own title, not the short name, when there is nothing to count down', () => {
    expect(documentTitle(at(now), 'off', false, false, PAGE)).toBe(PAGE);
    expect(documentTitle(at(now), 'off', true, true, PAGE)).toBe(PAGE);
    expect(documentTitle([], 'next', false, true, PAGE)).toBe(PAGE);
  });
});

// Season 16: two Helltides at once (base game from the hour, Nahantu or Skovos from the half hour).
// The title counts down to the next changeover of either one (decision D7).
describe('tab title with two Helltides (Season 16)', () => {
  // 2026-12-02 18:10:00 UTC: the Nahantu or Skovos Helltide ends at 18:25 (the next one at 19:30), the
  // base one ends at 18:55 and starts again at 19:00, Legions start at 18:30, 18:55 and 19:20, the
  // World Boss spawns at 20:00.
  const s16 = Date.UTC(2026, 11, 2, 18, 10);

  it('counts a chosen Helltide down to the next changeover of either track', () => {
    expect(tabTitle(at(s16), 'helltide', true)).toBe(`Helltide 15:00 left - ${APP_TITLE}`);
    // 18:35: the base one ends at 18:55.
    expect(tabTitle(at(s16 + 25 * 60000), 'helltide', true)).toBe(`Helltide 20:00 left - ${APP_TITLE}`);
  });

  it('lets a Helltide changeover be the next event when it comes first', () => {
    const noLegion = at(s16).filter((s) => s.kind !== 'legion');
    expect(tabTitle(noLegion, 'next', true)).toBe(`Helltide 15:00 - ${APP_TITLE}`);
    // 19:01: the Legion at 19:20 comes before the Nahantu or Skovos start at 19:30 and the base end at 19:55.
    expect(tabTitle(at(s16 + 51 * 60000), 'next', false)).toBe(`Legion in 19 min - ${APP_TITLE}`);
  });
});
