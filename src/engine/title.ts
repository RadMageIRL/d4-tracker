// The browser tab title: the next event's countdown, so a background tab still tells the time.
// Browsers slow timers in background tabs (Chrome to about once a minute after a few minutes), so
// a hidden tab shows whole minutes, rounded up, instead of seconds that would be stale.
//
// The main window keeps the page's own title while it is in view: that is the title search engines
// and bookmarks take, and the countdowns are on the page itself. The pop-out always counts down.

import { hasConcurrentTracks, nextChange, type EventKind, type EventStatus } from './events';
import { countdown, spanWords } from './format';

export type TitleChoice = 'next' | EventKind | 'off';
export const TITLE_CHOICES: TitleChoice[] = ['next', 'helltide', 'worldBoss', 'legion', 'off'];

export const APP_TITLE = 'Diablo IV Tracker';

/**
 * Time to the event's next change: its next start, or with concurrent tracks (Season 16's two
 * Helltides) the next changeover of either track.
 */
function msToChange(st: EventStatus): number | null {
  return hasConcurrentTracks(st) ? nextChange(st)?.msTo ?? null : st.msToNext;
}

function pick(statuses: EventStatus[], choice: TitleChoice): EventStatus | null {
  const known = statuses.filter((s) => s.phase !== 'unknown' && msToChange(s) !== null);
  if (choice === 'off') return null;
  if (choice !== 'next') return known.find((s) => s.kind === choice) ?? null;
  return known.reduce<EventStatus | null>((best, s) => (!best || msToChange(s)! < msToChange(best)! ? s : best), null);
}

/**
 * @param statuses The events shown on the page.
 * @param visible  Whether the tab is visible (seconds) or hidden (whole minutes).
 */
export function tabTitle(statuses: EventStatus[], choice: TitleChoice, visible: boolean): string {
  const st = pick(statuses, choice);
  if (!st) return APP_TITLE;
  // A chosen Helltide that is running counts down its time left; with two at once, to the next
  // changeover of either.
  const left = hasConcurrentTracks(st) ? msToChange(st) : st.phase === 'active' ? st.msLeft : null;
  if (choice === 'helltide' && left !== null) {
    return `${st.name} ${visible ? countdown(left) : spanWords(left)} left - ${APP_TITLE}`;
  }
  const ms = msToChange(st)!;
  return `${st.name} ${visible ? countdown(ms) : `in ${spanWords(ms)}`} - ${APP_TITLE}`;
}

/**
 * The document title to set.
 * @param pageTitle The page's own title, from its HTML.
 * @param popout    Whether this is the pop-out window.
 */
export function documentTitle(statuses: EventStatus[], choice: TitleChoice, visible: boolean, popout: boolean, pageTitle: string): string {
  if (visible && !popout) return pageTitle;
  const title = tabTitle(statuses, choice, visible);
  return title === APP_TITLE ? pageTitle : title;
}
