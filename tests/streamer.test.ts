import { describe, expect, it } from 'vitest';
import { SHARED_SIGHTINGS } from '../src/data';
import { eventStatus, type EventKind } from '../src/engine/events';
import { Streamer } from '../src/streamer/shared';
import { streamerSource } from '../src/streamer/source';
import { createDetailsSource, RADAR_GRACE_MS, scheduleSource } from '../src/tracker';
import overlayHtml from '../overlay.html?raw';
import indexHtml from '../index.html?raw';
import ids from './fixtures/streamer-ids.json';
import readme from '../README.md?raw';
import { coreTests, fileTests, readmeTests, sourceTests } from './streamer-shared.mjs';

const FROM = Date.parse('2026-12-28T00:00:03Z');
const MOMENTS = Array.from({ length: 400 }, (_, i) => FROM + i * 17 * 60000 + i * 1000);
let clock = FROM;
const made = streamerSource(() => clock);
/** The source, with its clock at the moment asked about, as on a page. */
const source = { ...made, rows: (id: string, now: number, o: { count: number; options: Record<string, string> }) => { clock = now; return made.rows(id, now, o); } };
const rows = (id: string, now: number, count = 1) => source.rows(id, now, { count, options: {} });
const status = (kind: EventKind, now: number) =>
  eventStatus(scheduleSource.definitions(now).find((d) => d.kind === kind)!, { location: { known: false, reason: '' } }, now);

// What every RadMage Labs tracker checks. The page here is bundled, so it has two of the three shared files.
fileTests(it, 'src/streamer', ['streamer-core.js', 'streamer-dialog.js']);
coreTests(it, Streamer);
readmeTests(it, Streamer, source, readme);
sourceTests(it, Streamer, source, { ids, from: FROM, days: 3, step: 4 * 60000 + 7000 });

describe('Streamer Mode: the overlay and the cards', () => {
  it('a Helltide runs and ends when the engine says, on both tracks', () => {
    let on = 0;
    for (const now of MOMENTS) for (const [id, track] of [['helltide', 'base'], ['helltide-expansion', 'expansion']] as const) {
      const t = status('helltide', now).tracks!.find((x) => x.id === track)!;
      const [row] = rows(id, now);
      expect([row!.state, row!.until]).toEqual(t.active ? ['on', t.active.endMs] : ['next', t.next!.startMs]);
      if (t.active) on++;
    }
    expect(on).toBeGreaterThan(100);
  });

  it('a World Boss and a Legion count down to the next spawn, and say Now with no count while the map marks one', () => {
    let now_ = 0;
    for (const now of MOMENTS) for (const [id, kind] of [['world-boss', 'worldBoss'], ['legion', 'legion']] as const) {
      const s = status(kind, now), [row] = rows(id, now);
      if (s.previous && now - s.previous.startMs < RADAR_GRACE_MS[kind]) { now_++; expect([row!.state, row!.text, row!.until]).toEqual(['on', 'Now', undefined]); }
      else expect([row!.state, row!.until]).toEqual(['next', s.next!.startMs]);
    }
    expect(now_).toBeGreaterThan(10);
  });

  it('a start time that is not confirmed says so: the Nahantu or Skovos Helltide is Inferred, the others carry no mark', () => {
    for (const now of MOMENTS) {
      expect(rows('helltide-expansion', now)[0]!.tag).toBe('Inferred');
      for (const id of ['helltide', 'world-boss', 'legion']) expect(rows(id, now)[0]!.tag).toBe('');
      for (const r of rows('all-events', now, 10)) expect(r.tag).toBe(/Nahantu or Skovos/.test(r.name!) ? 'Inferred' : '');
    }
  });

  it('a region or a boss never stands there without how it is known, and the mark comes first', () => {
    const details = createDetailsSource(() => SHARED_SIGHTINGS, () => clock);
    let predicted = 0;
    for (const now of MOMENTS) for (const id of ['helltide', 'helltide-expansion', 'world-boss', 'legion']) {
      const { detail } = rows(id, now)[0]!;
      if (detail) expect(detail).toMatch(/^(Predicted|Seen in game|Reported, not checked): \S/);
      if (detail?.startsWith('Predicted: ')) predicted++;
      if (id === 'world-boss') {
        const boss = details.details('worldBoss', { ...(status('worldBoss', now).next!) }, now).identity;
        if (boss?.known && rows(id, now)[0]!.state === 'next') expect(detail).toContain(boss.value);
      }
    }
    expect(predicted).toBeGreaterThan(MOMENTS.length);
    for (const now of MOMENTS) expect(rows('helltide-expansion', now)[0]!.detail).toBe(''); // its region is not predicted
  });
});

describe('Streamer Mode: the pages', () => {
  it('overlay.html stays out of search results and is empty until the address is read', () => {
    expect(overlayHtml).toMatch(/<meta name="robots" content="noindex">/);
    expect(overlayHtml).toMatch(/<body><\/body>/);
    expect(overlayHtml).not.toMatch(/https?:/);
  });
  it('the page names it in two buttons', () => {
    expect([...indexHtml.matchAll(/<button[^>]*data-streamer[^>]*aria-haspopup="dialog"/g)].length).toBe(2);
  });
});
