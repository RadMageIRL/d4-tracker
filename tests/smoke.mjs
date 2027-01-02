// Browser checks on the production build, in headless Chrome. Run `npm run build` first.
//
// Serves dist/ under /d4-tracker/ (a GitHub Pages style project path) from a tiny local server
// whose Date header follows the same shifted clock as the page, then checks rollover, time zones,
// unknown states, reminders, settings, layouts and that no request leaves the site.
//
//   node tests/smoke.mjs            run the checks
//   node tests/smoke.mjs --shots D  also save screenshots into folder D

import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchChrome } from './lib/cdp.mjs';
import { previewCheck } from './streamer-preview.mjs';

const root = fileURLToPath(new URL('../dist/', import.meta.url));
if (!existsSync(join(root, 'index.html'))) {
  console.error('dist/index.html is missing: run `npm run build` first.');
  process.exit(1);
}
const shotsAt = process.argv.indexOf('--shots');
const shots = shotsAt > 0 ? process.argv[shotsAt + 1] : null;
if (shots) mkdirSync(shots, { recursive: true });

// The GitHub Pages project path, and the path radmagelabs.com will proxy. Both are served.
const BASES = ['/d4-tracker/', '/d4/'];
const BASE = BASES[0];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };
// The server's idea of "now" = real time + serverShiftMs. Each check sets it to match the page.
let serverShiftMs = 0;
// How a cache in front of the server answers, with a copy stored CACHE_AGE_S before the mode was set:
//   'none'         no cache: the current Date, no Age
//   'cdn'          the current Date plus the copy's growing Age (GitHub Pages' CDN, measured live)
//   'standard'     the copy's original Date plus its growing Age (the standard behavior)
//   'stale'        the copy's original Date and no Age (a misbehaving cache)
//   'inconsistent' a Date that jumps by up to an hour on every answer, and a nonsense Age
let cacheMode = 'none';
// /d4/news.json stands in for radmagelabs.com passing Blizzard's Diablo IV list through:
//   'ok'   the saved copy in tests/fixtures
//   'down' a 502 (Blizzard or the proxy not answering)
//   'gone' Blizzard's own JSON "not found" (the list moved)
// Under /d4-tracker/ nothing answers there, as on GitHub Pages.
let newsMode = 'ok';
let newsRequests = 0;
const NEWS_SAVED = readFileSync(new URL('./fixtures/blizzard-news-2026-10-25.json', import.meta.url));
let storedAt = null;
const CACHE_AGE_S = 120;
function setCache(mode) { cacheMode = mode; storedAt = null; }
const server = createServer((req, res) => {
  const now = Date.now() + serverShiftMs;
  if (storedAt === null) storedAt = now - CACHE_AGE_S * 1000;
  const ageS = String(Math.floor((now - storedAt) / 1000));
  const dateMs = { none: now, cdn: now, standard: storedAt, stale: storedAt, inconsistent: now + Math.round((Math.random() - 0.5) * 7200000) }[cacheMode];
  const date = new Date(dateMs).toUTCString();
  const age = { none: {}, cdn: { Age: ageS }, standard: { Age: ageS }, stale: {}, inconsistent: { Age: String(Math.floor(Math.random() * 1e6)) } }[cacheMode];
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/d4/news.json') {
    newsRequests++;
    if (newsMode === 'down') { res.writeHead(502, { Date: date }); res.end(); return; }
    res.writeHead(newsMode === 'gone' ? 404 : 200, { Date: date, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(newsMode === 'gone' ? '{"error":{"status":404,"statusMessage":"Not Found"}}' : NEWS_SAVED);
    return;
  }
  const base = BASES.find((b) => url.pathname.startsWith(b));
  if (!base) { res.writeHead(404, { Date: date }); res.end(); return; }
  let rel = normalize(decodeURIComponent(url.pathname.slice(base.length)) || 'index.html');
  if (rel.startsWith('..')) { res.writeHead(400, { Date: date }); res.end(); return; }
  let file = join(root, rel);
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!existsSync(file)) { res.writeHead(404, { Date: date }); res.end(); return; }
  res.writeHead(200, { Date: date, ...age, 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
  res.end(req.method === 'HEAD' ? undefined : readFileSync(file));
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const origin = `http://127.0.0.1:${server.address().port}`;
const appUrl = origin + BASE;

let passed = 0;
const failures = [];
function check(name, ok, detail = '') {
  if (ok) passed++;
  else failures.push(`${name}${detail ? `: ${detail}` : ''}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const chrome = await launchChrome();

/** A fresh page whose clock reads `at` on load, with optional saved prefs and time zone. */
async function open(at, { prefs, timezone, width = 1440, height = 900, mobile = false, serverSkewMs = 0, before, url } = {}) {
  const page = await chrome.newPage();
  await page.viewport(width, height, mobile);
  if (timezone) await page.emulate({ timezone, locale: 'en-US' });
  else await page.emulate({ locale: 'en-US' });
  serverShiftMs = Date.parse(at) - Date.now() + serverSkewMs;
  await page.startClockAt(Date.parse(at));
  if (prefs) await page.beforeLoad(`localStorage.setItem('d4-tracker:v1:prefs', ${JSON.stringify(JSON.stringify(prefs))});`);
  if (before) await page.beforeLoad(before);
  await page.goto(url ?? appUrl);
  await page.waitFor("document.querySelector('.event .big') && document.querySelector('.event .big').textContent !== '--:--'");
  return page;
}

const text = (sel) => `(document.querySelector(${JSON.stringify(sel)})?.textContent ?? '')`;
/** The page's own title, the one search engines and bookmarks take. */
const PAGE_TITLE = 'Diablo IV Tracker: Helltide, World Boss and Legion Timers';
const CANONICAL = 'https://radmagelabs.com/d4/';
const VERSION = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
/** Select a region on the radar: its panel lists its events, its places (opened) and its chest spots. */
async function openPlaces(page, name) {
  await page.eval(`[...document.querySelectorAll('.atlas-region')].find(x => x.getAttribute('aria-label').startsWith('${name}')).dispatchEvent(new MouseEvent('click', { bubbles: true }))`);
  await page.eval(`document.querySelector('.map-info details.places')?.setAttribute('open', '')`);
}
const selectRegion = (page, id) => page.eval(`document.querySelector('.atlas-region[data-region="${id}"]').dispatchEvent(new MouseEvent('click', { bubbles: true }))`);
/** The regions a Helltide lights, with how: "nahantu:possible,scosglen:predicted". */
const litRegions = (page) => page.eval("[...document.querySelectorAll('.region-lit')].map(g => g.dataset.region + ':' + g.getAttribute('class').split('helltide-')[1]).sort().join(',')");
/** The event lines on the drawing: "legion:skovos:predicted:pulse". */
const mapRows = (page) => page.eval("[...document.querySelectorAll('.radar-row')].map(t => [t.classList[1], t.dataset.region, t.classList[2], t.classList.contains('pulse') ? 'pulse' : ''].filter(Boolean).join(':')).sort().join(',')");
/** The radar's status strip, a row per event: "helltide/base: Scosglen Predicted | ...". */
const stripText = (page) => page.eval("[...document.querySelectorAll('.strip-row')].map(r => r.dataset.kind + (r.dataset.track ? '/' + r.dataset.track : '') + ': ' + r.querySelector('.strip-where').textContent).join(' | ')");
const seed = (list) => `localStorage.setItem('d4-tracker:v1:observations', ${JSON.stringify(JSON.stringify(list))});`;
const row = (kind, label) => `([...document.querySelectorAll('.event[data-kind="${kind}"] .facts dt')].find(d => d.textContent === '${label}')?.nextElementSibling?.textContent ?? '')`;
const advance = (page, ms) => page.eval(`(() => { const prev = Date.now; Date.now = () => prev() + ${ms}; })()`);
// The shared sightings in data/ grow as real ones are added, so expectations are computed from them.
const SHARED = JSON.parse(readFileSync(new URL('../data/observations.json', import.meta.url), 'utf8')).observations;
const sharedStarts = (event) => SHARED.filter((o) => o.event === event && o.timing === 'start' && o.provenance !== 'reported')
  .map((o) => new Date(o.at).toISOString());
/** The card's progress line toward confirming a start time, for these matched starts (distinct, by day). */
function progressText(starts) {
  const s = new Set(starts);
  const days = new Set([...s].map((x) => x.slice(0, 10)));
  if (s.size >= 3 && days.size >= 2) return `${s.size} in-game starts on ${days.size} days match the schedule.`;
  return `${Math.min(s.size, 3)} of 3 matching in-game starts, on ${Math.min(days.size, 2)} of 2 days`;
}
const wbBlock = text('#sightings-panel .sight-summary > div:first-child');
const card = (kind, sel) => text(`.event[data-kind="${kind}"] ${sel}`);

try {
  // 1. Helltide rollover: 2 s before the hour it is waiting, then it turns active with 55 min left.
  {
    const page = await open('2026-10-24T14:59:58Z', { timezone: 'UTC' });
    const before = { pill: await page.eval(card('helltide', '.pill')), big: await page.eval(card('helltide', '.big')) };
    check('helltide waits before the hour', before.pill === 'Soon' && /^0:0[12]$/.test(before.big), JSON.stringify(before));
    await page.waitFor(`${card('helltide', '.pill')} === 'Active'`, 5000).catch(() => {});
    const after = { pill: await page.eval(card('helltide', '.pill')), big: await page.eval(card('helltide', '.big')) };
    check('helltide turns active on the hour', after.pill === 'Active' && /^5[45]:\d\d$/.test(after.big), JSON.stringify(after));
    await sleep(150);
    const bar = await page.eval(`(() => { const b = document.querySelector('.event[data-kind="helltide"] .progress > span');
      return b.getBoundingClientRect().width / b.parentElement.getBoundingClientRect().width; })()`);
    check('progress bar starts empty at the rollover, without sliding back', bar < 0.05, `fraction ${bar}`);
    const label = await page.eval(card('helltide', '.big-label'));
    check('helltide end time is :55', label.includes('3:55'), label);
    const wb = await page.eval(card('worldBoss', '.big-label'));
    check('world boss next spawn 18:00 UTC', /6:00\s?PM/.test(wb), wb);
    const lastWb = await page.eval(`[...document.querySelectorAll('.event[data-kind="worldBoss"] dd')].map(d => d.textContent).join('|')`);
    check('world boss last spawn 14:30 UTC, about 30 min ago', /2:30\s?PM \((29|30) min ago\)/.test(lastWb), lastWb);
    const unknowns = await page.eval(`[...document.querySelectorAll('.facts dd.unknown')].map(d => d.firstChild.textContent)`);
    const shownUnknowns = await page.eval(`[...document.querySelectorAll('.facts dd.unknown')].filter(d => d.checkVisibility()).length`);
    check('no Unknown row is shown: the World Boss arena row waits out of sight', unknowns.length >= 1 && shownUnknowns === 0
      && await page.eval(`[...document.querySelectorAll('.event[data-kind="worldBoss"] .facts dt')].find(d => d.textContent === 'Location').hidden`), `${JSON.stringify(unknowns)} shown ${shownUnknowns}`);
    const legionBox = await page.eval(`(() => { const d = document.querySelector('.event[data-kind="legion"] details.candidates'); if (!d) return null;
      const li = [...d.querySelectorAll('li')]; return { open: d.open, summary: d.querySelector('summary').textContent, items: li.map(x => x.textContent).join(' | '),
      shown: li[0].checkVisibility(), row: d.closest('dd').textContent.startsWith(d.querySelector('summary').textContent) }; })()`);
    check('the Legion card shows "4 candidates · predicted", folded', !!legionBox && !legionBox.open && !legionBox.shown && legionBox.summary === '4 candidates · predicted' && legionBox.row, JSON.stringify(legionBox));
    check('and folds the next Legion\'s group: group A for 15:20', legionBox?.items === "Kor Dragan, Fractured Peaks | Carrowcrest Ruins, Scosglen | Dilapidated Aqueducts, Kehjistan | Alcarnus, Kehjistan", legionBox?.items);
    const legionOpened = await page.eval(`(() => { const d = document.querySelector('.event[data-kind="legion"] details.candidates'); d.open = true; const s = d.querySelector('li').checkVisibility(); d.open = false; return s; })()`);
    check('opening it shows the sites', legionOpened === true, String(legionOpened));
    check('the Legion countdown stays the big number', /^\d+:\d\d$/.test(await page.eval(card('legion', '.big'))), await page.eval(card('legion', '.big')));
    // Before the Season 16 pins (December 1 and 2) neither the Helltide region nor the boss is predicted.
    const hiddenRows = await page.eval(`[['helltide', 'Region'], ['worldBoss', 'Boss']].map(([k, l]) => [...document.querySelectorAll('.event[data-kind="' + k + '"] .facts dt')].find(d => d.textContent === l)?.hidden)`);
    check('before the Season 16 pins, no Helltide region or World Boss is predicted: both rows wait out of sight', JSON.stringify(hiddenRows) === '[true,true]', JSON.stringify(hiddenRows));
    const laterList = await page.eval(`[...document.querySelectorAll('.event[data-kind="worldBoss"] .next-list li')].map(li => li.textContent).join(' | ')`);
    check('the later spawns stay short: times, and "two bosses" on a double spawn', laterList === '9:30 PM | 1:00 AM Tomorrow · two bosses | 4:30 AM Tomorrow', laterList);
    check('and no later predictions for them', await page.eval(`['helltide', 'worldBoss'].every((k) => { const d = document.querySelector('.event[data-kind="' + k + '"] details.later-predictions'); return !d || !d.checkVisibility(); })`));
    const legionLater = await page.eval(`[...document.querySelectorAll('.event[data-kind="legion"] details.later-predictions li')].map(li => li.textContent).join(' | ')`);
    check('the Legion card folds later Legions\' groups away, alternating', legionLater === '3:45 PM · 4 candidates: Hawezar, Dry Steppes | 4:10 PM · 4 candidates: Fractured Peaks, Scosglen, Kehjistan | 4:35 PM · 4 candidates: Hawezar, Dry Steppes', legionLater);
    const rows = await page.eval(`[...document.querySelectorAll('.facts dd.unknown')].map(d => ({
      hint: d.querySelector('.hint').textContent, reason: d.title, height: d.getBoundingClientRect().height,
      line: parseFloat(getComputedStyle(d).lineHeight) }))`);
    check('each Unknown has a short hint and its full reason on hover', rows.every((r) => r.hint.startsWith(' · ') && r.reason.length > 30), JSON.stringify(rows));
    check('each Unknown takes one line', rows.every((r) => r.height <= r.line * 1.2), JSON.stringify(rows.map((r) => [r.height, r.line])));
    const about = await page.eval(`document.querySelector('.event[data-kind="worldBoss"] details.about').textContent`);
    check('About says where the World Boss prediction comes from, with no end date', about.includes('Boss: Predicted') && about.includes('Counted from the spawn of Dec 1, 2026') && !about.includes('predicted through'), about.slice(-700));
    check('a start time confirmed in game says so, with its evidence and no progress line',
      about.includes('Start time: Confirmed') && about.includes('checked in game: 3 spawns on 2 UTC days') &&
      about.includes('read from the in-game countdown') && !about.includes('matching in-game starts, on'), about.slice(0, 600));
    const legionAbout = await page.eval(`document.querySelector('.event[data-kind="legion"] details.about').textContent`);
    check('the Legion start time is confirmed in game too, its pill and its note', legionAbout.includes('Start time: Confirmed') &&
      legionAbout.includes('checked in game: 3 starts on 2 UTC days') && !legionAbout.includes('matching in-game starts, on'), legionAbout.slice(0, 600));
    const panelOrders = await page.eval(`[...document.querySelectorAll('#sightings-panel .sight-summary li .badge')].map(b => b.textContent)`);
    const cardOrders = await page.eval(`[...document.querySelectorAll('.event details.about .order-note .badge')].map(b => b.textContent)`);
    check('a first visit keeps the order notes out of the Sightings panel; each card still explains them',
      panelOrders.length === 0 && cardOrders.includes('Boss: Predicted') && cardOrders.includes('Expansion Legion: Predicted'),
      `${JSON.stringify(panelOrders)} / ${JSON.stringify(cardOrders)}`);
    const startPills = await page.eval(`[...document.querySelectorAll('.event .trust .badge')].map(b => b.textContent).filter(t => t.startsWith('Start time'))`);
    check('every card\'s Start time pill reads Confirmed', JSON.stringify(startPills) === JSON.stringify(['Start time: Confirmed', 'Start time: Confirmed', 'Start time: Confirmed']), JSON.stringify(startPills));
    const link = await page.eval(`[...document.querySelectorAll('footer a')].map(a => a.href)`);
    check('footer links to radmagelabs.com', link.includes('https://radmagelabs.com/'), JSON.stringify(link));
    const footerLinks = await page.eval(`[...document.querySelectorAll('footer .footer-links a, footer .footer-links button')].map(e => [e.textContent, e.getAttribute('href'), e.target || null, e.rel || null])`);
    check('the footer has Source on GitHub, Streamer Mode, Streamer Tools, Share, Feedback (GitHub Issues) and Buy me a coffee, the links to other sites in a new tab', JSON.stringify(footerLinks) === JSON.stringify([
      ['Source on GitHub', 'https://github.com/RadMageIRL/d4-tracker', '_blank', 'noopener'],
      ['Streamer Mode', null, null, null],
      ['Streamer Tools', 'https://radmagelabs.com/streamer-tools/', null, null],
      ['Share', null, null, null],
      ['Feedback', 'https://github.com/RadMageIRL/d4-tracker/issues', '_blank', 'noopener'],
      ['Buy me a coffee', 'https://buymeacoffee.com/radmageirl', '_blank', 'noopener']]), JSON.stringify(footerLinks));
    const footerOrder = await page.eval(`[...document.querySelector('footer').children].map(e => e.matches('.footer-links') ? 'links' : e.matches('.long') ? 'notice' : e.querySelector('a[href="https://radmagelabs.com/"]') ? 'labs' : e.tagName)`);
    check('the footer reads RadMage Labs, then the fan-tool notice, then the project links last', JSON.stringify(footerOrder) === '["labs","notice","links"]', JSON.stringify(footerOrder));
    const unsafe = await page.eval(`[...document.querySelectorAll('a[target="_blank"]')].filter(a => !a.relList.contains('noopener')).map(a => a.href)`);
    check('every link that opens a new tab has rel="noopener"', unsafe.length === 0, JSON.stringify(unsafe));
    // Share hands the canonical address to the share sheet; with no sheet it copies it and says so.
    const shared = await page.eval(`(async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const sheet = [];
      let copied = null;
      Object.defineProperty(navigator, 'share', { configurable: true, value: async (d) => { sheet.push(d.url); } });
      document.querySelector('#share').click(); await sleep(100);
      const toastsAfterSheet = document.querySelectorAll('.toast').length;
      Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { copied = t; } } });
      document.querySelector('#share').click(); await sleep(100);
      const toast = [...document.querySelectorAll('.toast')].map((t) => t.textContent).join('|');
      delete navigator.share; delete navigator.clipboard;
      document.querySelectorAll('.toast').forEach((t) => t.remove());
      return { sheet, toastsAfterSheet, copied, toast };
    })()`);
    check('Share passes https://radmagelabs.com/d4/ to the share sheet, or copies it where there is none',
      JSON.stringify(shared.sheet) === '["https://radmagelabs.com/d4/"]' && shared.toastsAfterSheet === 0 && shared.copied === 'https://radmagelabs.com/d4/'
        && shared.toast.startsWith('Link copiedhttps://radmagelabs.com/d4/'), JSON.stringify(shared));
    await page.waitFor("document.querySelector('#clock-sub').textContent.includes('UTC')");
    const external = page.requests.filter((u) => !u.startsWith(origin) && !u.startsWith('data:'));
    check('no request leaves the site', external.length === 0, JSON.stringify(external));
    check('no page errors', page.problems.length === 0, JSON.stringify(page.problems));
    if (shots) await page.screenshot(join(shots, 'desktop.png'), true);
  }

  // 1b. Season 16 (patch 3.3.0, from 2026-12-01 17:30 UTC): two Helltides at once. The card is
  // "Helltide" with a row each: Base game (on the hour) and Nahantu or Skovos (on the half hour),
  // each with its own countdown, end time and bar; each row runs 55 minutes of every hour and is dimmed
  // in its 5-minute gap (v0.8.3: the Nahantu or Skovos one every hour too); no notice; a predicted region on
  // the base row only; a region marked in game lands on its own row only; compact keeps both rows;
  // the season panel shows Season 16.
  {
    const rows = (p) => p.eval(`(() => {
      const c = document.querySelector('.event[data-kind="helltide"]');
      const vis = (e) => !!e && e.checkVisibility();
      return { name: c.querySelector('h2').textContent, pill: c.querySelector('.pill').textContent,
        headline: vis(c.querySelector('.big')),
        tracks: [...c.querySelectorAll('.track')].filter(vis).map((t) => ({ id: t.dataset.track,
          label: t.querySelector('.track-label').textContent, big: t.querySelector('.track-big').textContent,
          sub: t.querySelector('.track-sub').textContent,
          region: vis(t.querySelector('.track-facts dd')) ? t.querySelector('.track-facts dd').textContent : '' })) };
    })()`);
    const page = await open('2026-12-02T19:59:58Z', { timezone: 'UTC' });
    const before = await rows(page);
    const [b0, x0] = before.tracks;
    const dimmed = (p) => p.eval(`[...document.querySelectorAll('.event[data-kind="helltide"] .track')].map((t) => t.classList.contains('waiting'))`);
    check('Season 16: one "Helltide" card with two rows, Base game and Nahantu or Skovos, in place of the one headline',
      before.name === 'Helltide' && before.pill === 'Active' && !before.headline && before.tracks.length === 2
      && b0?.label === 'Base game' && x0?.label === 'Nahantu or Skovos', JSON.stringify(before));
    check('Season 16: 2 s before the hour the base row waits out its 5-minute gap (next at 8:00 PM, dimmed) and the Nahantu or Skovos row ends at 8:25 PM',
      /^0:0[12]$/.test(b0?.big) && /until it begins · 8:00\s?PM/.test(b0?.sub) && /^25:0[12]$/.test(x0?.big) && /ends 8:25\s?PM/.test(x0?.sub)
      && JSON.stringify(await dimmed(page)) === '[true,false]', JSON.stringify({ tracks: before.tracks, dimmed: await dimmed(page) }));
    const sample = (p, id, stop) => p.eval(`new Promise((done) => {
      const pills = new Set(); const t0 = Date.now();
      const iv = setInterval(() => {
        const c = document.querySelector('.event[data-kind="helltide"]');
        pills.add(c.querySelector('.pill').textContent + ':' + (c.querySelector('.big').checkVisibility() ? 'headline' : 'rows'));
        const big = c.querySelector('.track[data-track="${id}"] .track-big').textContent;
        if (${stop}.test(big) || Date.now() - t0 > 5000) { clearInterval(iv); done({ pills: [...pills], big }); }
      }, 50);
    })`);
    const turn = await sample(page, 'base', '/^5[45]:/');
    const after = await rows(page);
    check('Season 16: the base row starts on the hour with 55 minutes, runs to 8:55 PM and is no longer dimmed; the card stays Active throughout',
      JSON.stringify(turn.pills) === '["Active:rows"]' && /^5[45]:/.test(turn.big) && /left · ends 8:55\s?PM/.test(after.tracks[0]?.sub)
      && /ends 8:25\s?PM/.test(after.tracks[1]?.sub) && JSON.stringify(await dimmed(page)) === '[false,false]', JSON.stringify({ turn, after: after.tracks }));
    const shown = await page.eval(`(() => { const c = document.querySelector('.event[data-kind="helltide"]');
      return { notice: c.querySelector('.notice').checkVisibility(), predicted: [...c.querySelectorAll('.basis-predicted')].filter((d) => d.checkVisibility()).map((d) => d.closest('.track')?.dataset.track ?? 'card') }; })()`);
    check('Season 16: no notice; a predicted region on the base-game row only', !shown.notice && JSON.stringify(shown.predicted) === '["base"]', JSON.stringify(shown));
    check('Season 16: the radar lights the predicted base-game region (Dry Steppes, 20:00) and Nahantu or Skovos as one of these',
      (await litRegions(page)) === 'dry_steppes:predicted,nahantu:possible,skovos:possible', await litRegions(page));
    const season = await page.eval(`(() => { const p = document.getElementById('season-panel');
      return { title: p.querySelector('p strong').textContent, all: p.textContent }; })()`);
    check('Season 16: the season panel shows Season 16 live from Dec 1, 5:30 PM UTC, and Season 17 not announced',
      season.title === "Season 16: Season of Tyrael's Gambit" && season.all.includes('Started Dec 1, 2026, 5:30 PM · 1 day in')
      && season.all.includes('Season 17: start date not announced yet') && !season.all.includes('Season 16: start date'), season.all.slice(0, 400));
    check('Season 16: the panel says Seasons 15 and 16 are confirmed by Blizzard', season.all.includes('Seasons 15 and 16 and the PTR are confirmed by Blizzard'), season.all.slice(-500));
    await page.close();

    // v0.8.3: the Nahantu or Skovos Helltide runs every hour, for 55 minutes. At 20:25 one ends: its
    // row counts 5 minutes to the next, at 20:30; each starts with no frame missing.
    const half = await open('2026-12-02T20:24:58Z', { timezone: 'UTC' });
    const halfBefore = await rows(half);
    const turnX = await sample(half, 'expansion', '/^4:5/');
    const afterX = await rows(half);
    check('Season 16: at 8:25 PM the Nahantu or Skovos Helltide ends (2 s before: ends 8:25 PM), then its row waits 5:00 for the next, at 8:30 PM, dimmed',
      /^0:0[12]$/.test(halfBefore.tracks[1]?.big) && /left · ends 8:25\s?PM/.test(halfBefore.tracks[1]?.sub)
      && JSON.stringify(turnX.pills) === '["Active:rows"]' && /^4:5/.test(turnX.big) && /until it begins · 8:30\s?PM/.test(afterX.tracks[1]?.sub)
      && /ends 8:55\s?PM/.test(afterX.tracks[0]?.sub) && JSON.stringify(await dimmed(half)) === '[false,true]',
      JSON.stringify({ halfBefore: halfBefore.tracks, turnX, after: afterX.tracks, dimmed: await dimmed(half) }));
    await half.close();

    // v0.8.2: the base-game Helltide ends at :55 and waits 5 minutes for the next. v0.8.3: a Nahantu
    // or Skovos one runs through every such gap, so the card stays Active.
    const end = await open('2026-12-02T20:54:58Z', { timezone: 'UTC' });
    const endBefore = await rows(end);
    const turnEnd = await sample(end, 'base', '/^4:5/');
    const endAfter = await rows(end);
    check('Season 16: at 8:55 PM the base row ends (2 s before: ends 8:55 PM), then waits 5:00 for 9:00 PM, dimmed; the Nahantu or Skovos one runs on to 9:25 PM and the card stays Active',
      /^0:0[12]$/.test(endBefore.tracks[0]?.big) && /left · ends 8:55\s?PM/.test(endBefore.tracks[0]?.sub) && endBefore.pill === 'Active'
      && /^4:5/.test(turnEnd.big) && /until it begins · 9:00\s?PM/.test(endAfter.tracks[0]?.sub) && endAfter.pill === 'Active' && JSON.stringify(turnEnd.pills) === '["Active:rows"]'
      && /left · ends 9:25\s?PM/.test(endAfter.tracks[1]?.sub) && JSON.stringify(await dimmed(end)) === '[true,false]',
      JSON.stringify({ endBefore, turnEnd, endAfter, dimmed: await dimmed(end) }));
    await end.close();

    const nextX = await open('2026-12-02T21:29:58Z', { timezone: 'UTC' });
    const turnX2 = await sample(nextX, 'expansion', '/^5[45]:/');
    const afterX2 = await rows(nextX);
    check('Season 16: at 9:30 PM the next Nahantu or Skovos Helltide starts with no frame missing, then runs 55 minutes, to 10:25 PM',
      JSON.stringify(turnX2.pills) === '["Active:rows"]' && /^5[45]:/.test(turnX2.big) && /left · ends 10:25\s?PM/.test(afterX2.tracks[1]?.sub)
      && /ends 9:55\s?PM/.test(afterX2.tracks[0]?.sub), JSON.stringify({ turnX2, after: afterX2.tracks }));
    await nextX.close();

    // A region seen in game: marked on the radar, it shows on its own row only, until that Helltide ends.
    const marked = await open('2026-12-02T19:40:00Z', { timezone: 'UTC', before: "localStorage.removeItem('d4-tracker:v1:observations')" });
    await marked.eval(`[...document.querySelectorAll('.atlas-region')].find(x => x.getAttribute('aria-label').startsWith('Nahantu')).dispatchEvent(new MouseEvent('click', { bubbles: true }))`);
    await marked.eval("[...document.querySelectorAll('.map-info button')].find(b => b.textContent === 'Helltide is here')?.click()");
    await sleep(300);
    const seen = await rows(marked);
    check('Season 16: a Nahantu Helltide marked in game shows on the Nahantu or Skovos row only, as seen; the base-game row keeps its prediction',
      /^Nahantu · seen in game$/.test(seen.tracks[1]?.region) && seen.tracks[0]?.region === 'Scosglen · predicted', JSON.stringify(seen.tracks));
    // Pages share this browser's storage: leave no mark behind for the blocks that follow.
    await marked.eval("localStorage.removeItem('d4-tracker:v1:observations')");
    await marked.close();

    const compact = await open('2026-12-02T19:30:00Z', { timezone: 'UTC', prefs: { compact: true } });
    const small = await rows(compact);
    check('Season 16: compact view keeps both rows under the one "Helltide" heading', small.name === 'Helltide' && small.tracks.length === 2
      && small.tracks.every((t) => /left · ends/.test(t.sub)), JSON.stringify(small));
    const lefts = await compact.eval(`[...document.querySelectorAll('.event[data-kind="helltide"] .track-big')].map((b) => Math.round(b.getBoundingClientRect().left))`);
    check('Season 16: in compact view the two Helltide countdowns line up', lefts.length === 2 && Math.abs(lefts[0] - lefts[1]) <= 1, JSON.stringify(lefts));
    await compact.eval("localStorage.removeItem('d4-tracker:v1:prefs')");
    await compact.close();
  }


  // 1c. Season 16 predictions on the cards, in Coming up and on the radar (v0.8.0). At 02:52 UTC on
  // December 3: the base-game Helltide (02:00) is predicted in Kehjistan from its cycle; the Nahantu
  // or Skovos one (02:30, v0.8.3: every hour) runs in one of the two, not predicted (its 5-minute gap
  // is checked on this page at 03:26, the next one at 03:31); the 03:00 World Boss is a double spawn,
  // Azmodan predicted; the 02:50 Legion is under way, its base-game site in group A (one of three
  // regions) and its expansion site predicted (Cosmic Archives).
  {
    const AT = '2026-12-03T02:52:00Z';
    const page = await open(AT, { timezone: 'UTC', prefs: {}, before: "localStorage.removeItem('d4-tracker:v1:observations')" });
    const trackRegion = (id) => page.eval(`(() => { const d = document.querySelector('.event[data-kind="helltide"] .track[data-track="${id}"] .track-facts dd'); return d && d.checkVisibility() ? d.textContent : ''; })()`);
    check('Season 16: the base-game row shows its predicted region, labeled predicted; the Nahantu or Skovos row none',
      (await trackRegion('base')) === 'Kehjistan · predicted' && (await trackRegion('expansion')) === '', `${await trackRegion('base')} / ${await trackRegion('expansion')}`);
    const rowState = () => page.eval(`[...document.querySelectorAll('.event[data-kind="helltide"] .track')].map((t) => ({ id: t.dataset.track, waiting: t.classList.contains('waiting'),
      color: getComputedStyle(t.querySelector('.track-big')).color, bar: getComputedStyle(t.querySelector('.progress > span')).backgroundColor, sub: t.querySelector('.track-sub').textContent }))`);
    const bothOn = await rowState();
    check('Season 16: at 02:52, an even UTC hour, the Nahantu or Skovos Helltide from 02:30 runs beside the base-game one, neither dimmed',
      bothOn[0]?.waiting === false && bothOn[1]?.waiting === false && /left · ends 3:25\sAM/.test(bothOn[1]?.sub)
      && bothOn[1].color === bothOn[0].color && bothOn[1].bar === bothOn[0].bar, JSON.stringify(bothOn));
    const htAbout = await page.eval(`document.querySelector('.event[data-kind="helltide"] details.about').textContent`);
    const htTrust = await page.eval(text('.event[data-kind="helltide"] .trust'));
    check('Season 16: the Helltide card explains its predicted region under About only, with its known miss',
      htAbout.includes('Region: Predicted') && htAbout.includes('checked in game falls exactly where the cycle stood before') && htAbout.includes('Known miss: one player') && htAbout.includes('Pinned to the Helltide of Dec 1, 2026')
      && !htTrust.includes('Region'), htAbout.slice(-700));
    check('Season 16: the Helltide card folds no later predictions away (its rows show each Helltide)',
      await page.eval(`(() => { const d = document.querySelector('.event[data-kind="helltide"] details.later-predictions'); return !d || !d.checkVisibility(); })()`));
    const boss = await page.eval(row('worldBoss', 'Boss'));
    check('Season 16: the next World Boss shows its predicted boss, labeled predicted', boss === 'Azmodan · predicted', boss);
    const unknownShown = await page.eval(`[...document.querySelectorAll('.event .facts dd.unknown')].filter(d => d.checkVisibility()).length`);
    check('Season 16: no Unknown row is shown, the World Boss arena row waits out of sight', unknownShown === 0
      && await page.eval(`[...document.querySelectorAll('.event[data-kind="worldBoss"] .facts dt')].find(d => d.textContent === 'Location').hidden`), String(unknownShown));
    const laterList = await page.eval(`[...document.querySelectorAll('.event[data-kind="worldBoss"] .next-list li')].map(li => li.textContent).join(' | ')`);
    check('Season 16: the later spawns stay short, times only', laterList === '6:30 AM | 10:00 AM | 1:30 PM', laterList);
    const folded = await page.eval(`(() => { const d = document.querySelector('.event[data-kind="worldBoss"] details.later-predictions');
      return d ? { hidden: d.hidden, open: d.open, summary: d.querySelector('summary').textContent, items: [...d.querySelectorAll('li')].map(li => li.textContent),
        itemShown: d.querySelector('li')?.checkVisibility() ?? null } : null; })()`);
    check('Season 16: later predictions are folded away under a disclosure', !!folded && !folded.hidden && !folded.open && folded.itemShown === false && folded.summary === 'Later predictions', JSON.stringify(folded));
    check('Season 16: and list each later spawn\'s predicted boss, from the clock-block order', JSON.stringify(folded?.items) === JSON.stringify([
      '6:30 AM · Azmodan', '10:00 AM · Wandering Death', '1:30 PM · Wandering Death']), JSON.stringify(folded?.items));
    const about = await page.eval(`document.querySelector('.event[data-kind="worldBoss"] details.about').textContent`);
    check('Season 16: About says where the boss comes from, with no end date and its known misses',
      about.includes('Boss: Predicted') && about.includes('Counted from the spawn of Dec 1, 2026') && !about.includes('predicted through')
      && about.includes('Known misses') && about.includes('moves the order to fit it'), about.slice(-900));

    // Coming up: both Helltides by name, the base-game one with its predicted region.
    const tl = await page.eval(`[...document.querySelectorAll('#timeline-panel li')].slice(0, 4).map(li => (li.dataset.track ?? '-') + ':' + li.children[1].textContent)`);
    check('Season 16: Coming up lists both Helltides by name, the base-game one with its predicted region', JSON.stringify(tl) === JSON.stringify([
      'base:Base-game Helltide begins (Hawezar)', '-:World Boss spawns (two)', '-:Legion starts (also Skovos)', 'expansion:Nahantu or Skovos Helltide begins']), JSON.stringify(tl));
    await page.eval(`document.querySelector('.tl-picks [data-pick="helltide"]').click()`);
    const picked = await page.eval(`[...document.querySelectorAll('#timeline-panel li')].slice(0, 4).map(li => li.dataset.track + ':' + (li.querySelector('.tl-detail')?.textContent ?? ''))`);
    check('Season 16: Helltide picked lists both tracks in time order, each every hour, the region on the base-game rows only',
      JSON.stringify(picked) === JSON.stringify(['base:Hawezar', 'expansion:', 'base:Fractured Peaks', 'expansion:']), JSON.stringify(picked));
    await page.eval(`document.querySelector('.tl-picks [data-pick="all"]').click()`);

    // The radar's status strip: every event, its countdown and where it is.
    const strip = await stripText(page);
    check('Season 16: the radar strip has a row for each Helltide, the World Boss and the Legion', strip
      === 'helltide/base: Kehjistan Predicted | helltide/expansion: Nahantu or Skovos | worldBoss: Azmodan Predicted · second boss in Nahantu or Skovos | legion: Cosmic Archives, Skovos Predicted · base-game site in Fractured Peaks, Scosglen or Kehjistan', strip);
    const counts = await page.eval(`[...document.querySelectorAll('.strip-row')].map(r => r.querySelector('.strip-count').textContent + ' ' + r.querySelector('.strip-when').textContent)`);
    check('Season 16: each strip row counts down, with its end or start time (the Helltides end at :55 and :25)', /^[23]:\d\d left ends 2:55\sAM$/.test(counts[0]) && /^3[23]:\d\d left ends 3:25\sAM$/.test(counts[1])
      && /^in [78]:\d\d 3:00\sAM$/.test(counts[2]) && /^now 2:50\sAM$/.test(counts[3]), JSON.stringify(counts));
    // The drawing: the base-game Helltide predicted (dashed); the other in Nahantu or Skovos (dotted).
    check('Season 16: the radar lights the predicted base-game region, and Nahantu and Skovos as one of these',
      (await litRegions(page)) === 'kehjistan:predicted,nahantu:possible,skovos:possible', await litRegions(page));
    const rowsNow = await mapRows(page);
    check('Season 16: the drawing names the Legion\'s predicted site and possible regions, and the second boss\'s possible regions', rowsNow
      === 'helltide:kehjistan:predicted,helltide:nahantu:possible,helltide:skovos:possible,legion:fractured_peaks:possible,legion:kehjistan:possible,legion:scosglen:possible,legion:skovos:predicted:pulse,worldBoss:nahantu:possible,worldBoss:skovos:possible', rowsNow);
    const coast = await page.eval(`document.querySelectorAll('.region-lit[data-region="kehjistan"] use.coast').length`);
    check('Season 16: a lit region\'s outline follows its coast', coast === 1, String(coast));
    const keys = await page.eval(`[...document.querySelectorAll('.radar-basis .key')].map(k => k.textContent).join('|')`);
    check('Season 16: the key lists only what the drawing shows', keys === 'Predicted|One of these', keys);
    const switches = await page.eval(`[...document.querySelectorAll('.radar-key .chip')].filter(c => !c.hidden).map(c => c.textContent).join('|')`);
    check('Season 16: a switch for each event with something on the map', switches === 'Helltide|World Boss|Legion', switches);

    // Hover (keyboard focus here), Enter to select, Escape to close.
    await page.eval(`document.querySelector('.atlas-region[data-region="nahantu"]').focus()`);
    const hover = await page.eval(`(() => { const h = document.querySelector('.radar-hover'); return h.hidden ? '' : h.textContent; })()`);
    check('Season 16: focusing a region shows its card: the Helltide and the second World Boss in Nahantu or Skovos, each one of these regions', hover.startsWith('Nahantu')
      && hover.includes('Second World Boss, Nahantu, 3:00 AM: one of these regions, not known which') && hover.includes('Helltide in Nahantu or Skovos, until 3:25 AM: one of these regions, not known which'), hover);
    await page.eval(`document.querySelector('.atlas-region[data-region="kehjistan"]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))`);
    const panel = await page.eval(`(() => { const p = document.querySelector('.map-info'); return { shown: !p.hidden, text: p.textContent,
      pressed: document.querySelector('.atlas-region[data-region="kehjistan"]').getAttribute('aria-pressed'),
      buttons: [...p.querySelectorAll('button')].map(b => b.textContent) }; })()`);
    check('Season 16: Enter on a region opens its panel with its events', panel.shown && panel.pressed === 'true'
      && panel.text.includes('Legion: Dilapidated Aqueducts or Alcarnus, Kehjistan, 2:50 AM: one of these regions, not known which'), JSON.stringify(panel).slice(0, 500));
    check('Season 16: the panel offers "Helltide is here", its places and a chest spot', panel.buttons.includes('Helltide is here') && panel.buttons.includes('Add a chest spot')
      && panel.text.includes('Places in Kehjistan'), JSON.stringify(panel.buttons));
    await page.eval(`document.querySelector('.map-info').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
    check('Season 16: Escape closes it', await page.eval(`document.querySelector('.map-info').hidden && document.querySelector('.atlas-region[data-region="kehjistan"]').getAttribute('aria-pressed') === 'false'`));
    // Switching an event off takes it off the drawing and the strip, and is remembered.
    await page.eval(`document.querySelector('.radar-key .chip.legion input').click()`);
    check('Season 16: switching the Legion off removes it from the map and the strip, and is remembered', !(await mapRows(page)).includes('legion')
      && !(await stripText(page)).includes('legion:') && await page.eval(`JSON.parse(localStorage.getItem('d4-tracker:v1:prefs')).radar.legion === false`), await mapRows(page));
    await page.eval(`document.querySelector('.radar-key .chip.legion input').click()`);
    await page.emulateMedia([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    const motion = await page.eval(`(() => { const a = document.querySelector('.region-lit.helltide-predicted'); const b = document.querySelector('.radar-row.pulse');
      return a && b ? getComputedStyle(a).animationName + '/' + getComputedStyle(b).animationName : 'missing'; })()`);
    check('Season 16: reduced motion, nothing breathes or pulses', motion === 'none/none', motion);
    await page.emulateMedia([]);
    // The drawing is rebuilt as the Helltide's minutes tick down: a region with keyboard focus keeps it.
    await page.eval(`document.querySelector('.atlas-region[data-region="hawezar"]').focus()`);
    const drawnBefore = await page.eval(`document.querySelector('.map-svg') ? 1 : 0`);
    await page.eval(`window.__svg = document.querySelector('.map-svg')`);
    await advance(page, 61000);
    await page.waitFor(`document.querySelector('.map-svg') !== window.__svg`, 4000).catch(() => {});
    const kept = await page.eval(`({ redrawn: document.querySelector('.map-svg') !== window.__svg, region: document.activeElement?.getAttribute('data-region') ?? null,
      hover: !document.querySelector('.radar-hover').hidden })`);
    check('Season 16: keyboard focus stays on its region when the drawing is rebuilt', drawnBefore === 1 && kept.redrawn && kept.region === 'hawezar' && kept.hover, JSON.stringify(kept));
    check('Season 16: the radar makes no outside request and no error', page.requests.every((u) => u.startsWith(origin) || u.startsWith('data:'))
      && page.problems.length === 0, JSON.stringify(page.problems));
    if (shots) await page.screenshot(join(shots, 'radar-s16.png'), true);
    await page.eval("document.getElementById('settings-open').click()");
    const dataLines = await page.eval(`[...[...document.querySelectorAll('#settings fieldset')].find(f => f.querySelector('legend').textContent === 'Data').querySelectorAll('p')].map(p => p.textContent)`);
    check('Season 16: Settings names each Helltide in force with its confidence, and says predictions come from the data, labeled',
      dataLines[0] === 'Base-game Helltide: interval confirmed, start time confirmed. Checked 2026-12-31.'
      && dataLines[1] === 'Nahantu or Skovos Helltide: interval inferred, start time inferred. Checked 2026-12-31.'
      && dataLines.some((l) => l.includes('shown as Predicted')), JSON.stringify(dataLines));
    await page.eval("document.getElementById('settings').close()");

    // 03:26 on the same page: the Nahantu or Skovos Helltide ended at 03:25; its row counts to 03:30,
    // dimmed, its bar muted, and neither region is outlined.
    await advance(page, 33 * 60000);
    await page.waitFor(`/^in /.test(document.querySelector('.strip-row[data-track="expansion"] .strip-count')?.textContent ?? '')`, 4000).catch(() => {});
    const gap = await rowState();
    check('Season 16 at 03:26: in its 5-minute gap the Nahantu or Skovos row counts to its start, dimmed with a muted bar; the running base-game row is not',
      gap[0]?.waiting === false && gap[1]?.waiting === true && /until it begins · 3:30\sAM/.test(gap[1]?.sub)
      && gap[1].color !== gap[0].color && gap[1].bar !== gap[0].bar, JSON.stringify(gap));
    check('Season 16 at 03:26: neither Nahantu nor Skovos is outlined in that gap', (await litRegions(page)) === 'hawezar:predicted', await litRegions(page));
    // 03:31: the next one runs (from 03:30), in one of the two.
    await advance(page, 5 * 60000);
    await page.waitFor(`/left$/.test(document.querySelector('.strip-row[data-track="expansion"] .strip-count')?.textContent ?? '')`, 4000).catch(() => {});
    check('Season 16 at 03:31: the base-game region is predicted and Nahantu and Skovos are one of these',
      (await litRegions(page)) === 'hawezar:predicted,nahantu:possible,skovos:possible', await litRegions(page));
    const onHour = await rowState();
    check('Season 16 at 03:31: the running Nahantu or Skovos row looks like the base-game one again (not dimmed)',
      onHour[1]?.waiting === false && onHour[1].color === onHour[0].color && onHour[1].bar === onHour[0].bar && /left · ends 4:25\sAM/.test(onHour[1]?.sub), JSON.stringify(onHour));
    const nahantu = await page.eval(`[...document.querySelectorAll('.radar-row.helltide')].find(t => t.dataset.region === 'nahantu')?.textContent ?? ''`);
    check('Season 16: a possible region names the other, so two dotted outlines never read as two Helltides', /^Helltide here or in Skovos · (54|55) min left$/.test(nahantu), nahantu);
    const styles = await page.eval(`(() => { const st = (sel) => { const p = document.querySelector(sel); return p ? getComputedStyle(p).strokeDasharray : 'missing'; };
      return [st('.region-lit.helltide-predicted path.region-light'), st('.region-lit.helltide-possible path.region-light')]; })()`);
    check('Season 16: predicted is dashed and one of these is dotted', styles[0] !== 'none' && styles[0] !== 'missing' && styles[1] !== 'none' && styles[0] !== styles[1], JSON.stringify(styles));
    await page.eval(`document.querySelector('.atlas-region[data-region="nahantu"]').focus()`);
    const hoverX = await page.eval(`(() => { const h = document.querySelector('.radar-hover'); return h.hidden ? '' : h.textContent; })()`);
    check('Season 16: focusing a region shows its card: the Helltide in Nahantu or Skovos, until 4:25 AM, one of these regions',
      hoverX.startsWith('Nahantu') && hoverX.includes('Helltide in Nahantu or Skovos, until 4:25 AM: one of these regions, not known which'), hoverX);
    await page.eval(`document.querySelector('.strip-row[data-track="expansion"]')?.dispatchEvent(new PointerEvent('pointerenter'))`);
    const emph = await page.eval(`[...document.querySelectorAll('.atlas-region.emph')].map(g => g.dataset.region).sort().join(',')`);
    check('Season 16: pointing at a strip row picks out its regions on the map', emph === 'nahantu,skovos', emph);
    await page.close();

    // On a phone: the strip carries every event; the drawing keeps big names and its outlines.
    const phone = await open(AT, { timezone: 'UTC', width: 390, height: 844, mobile: true, prefs: {}, before: "localStorage.removeItem('d4-tracker:v1:observations')" });
    const ph = await phone.eval(`({ overflow: document.documentElement.scrollWidth - innerWidth, rows: document.querySelectorAll('.strip-row').length,
      mapText: [...document.querySelectorAll('.radar-row')].filter(t => getComputedStyle(t).display !== 'none').length,
      label: getComputedStyle(document.querySelector('.atlas-label')).fontSize })`);
    check('Season 16 on a phone: no sideways scroll, four strip rows, the drawing\'s event lines left to the strip, bigger names',
      ph.overflow <= 0 && ph.rows === 4 && ph.mapText === 0 && ph.label === '23px', JSON.stringify(ph));
    check('Season 16 on a phone: the lights still show', (await litRegions(phone)) === 'kehjistan:predicted,nahantu:possible,skovos:possible', await litRegions(phone));
    // Coming up on a phone: each time on its own line under its label, so neither is squeezed.
    const tlPhone = await phone.eval(`[...document.querySelectorAll('#timeline-panel li')].map((li) => {
      const label = li.children[1].getBoundingClientRect(), when = li.querySelector('.when').getBoundingClientRect();
      return { below: when.top >= label.bottom - 1 };
    })`);
    check('Season 16 on a phone: Coming up puts each time on its own line under its label',
      tlPhone.length > 10 && tlPhone.every((r) => r.below), JSON.stringify(tlPhone.filter((r) => !r.below).slice(0, 3)));
    await phone.close();

    // Coming up on a desktop, across midnight (Chicago): a long time wraps at its "·", never inside
    // a part, and takes at most 45% of its row, so the label is not squeezed.
    const desk = await open(AT, { timezone: 'America/Chicago', prefs: {}, before: "localStorage.removeItem('d4-tracker:v1:observations')" });
    const tlDesk = await desk.eval(`[...document.querySelectorAll('#timeline-panel li')].map((li) => {
      const row = li.getBoundingClientRect().width, when = li.querySelector('.when').getBoundingClientRect().width;
      const whole = [...li.querySelectorAll('.when .at, .when .in')].every((s) => s.getClientRects().length === 1);
      return { tomorrow: li.textContent.includes('Tomorrow'), share: Math.round(when / row * 1000) / 10, whole };
    })`);
    check('Coming up on a desktop: a time never splits inside its parts and takes at most 45% of its row, Tomorrow rows included',
      tlDesk.some((r) => r.tomorrow) && tlDesk.every((r) => r.whole && r.share <= 45.5), JSON.stringify(tlDesk.filter((r) => !r.whole || r.share > 45.5).slice(0, 3)));
    await desk.close();
  }

  // 1d. Seen in game, Season 16: each Helltide's mark lasts until its own Helltide ends.
  {
    const S = (id, rest) => ({ id, recordedAt: '2026-12-03T02:45:00Z', timing: 'during', ...rest });
    const scene = [
      S('o1', { event: 'helltide', at: '2026-12-03T03:40:00Z', region: 'nahantu' }),
      S('o2', { event: 'helltide', at: '2026-12-03T02:20:00Z', region: 'scosglen' }),
      S('o6', { event: 'helltide', at: '2026-12-03T03:41:00Z', region: 'scosglen' }),
      S('o3', { event: 'legion', at: '2026-12-03T02:50:00Z', timing: 'start', place: 'Pirate Invasion', region: 'skovos' }),
      S('o4', { event: 'worldBoss', at: '2026-12-03T03:00:00Z', timing: 'start', boss: 'Azmodan', place: 'Caen Adar', region: 'scosglen' }),
      S('o5', { event: 'worldBoss', at: '2026-12-03T03:00:00Z', timing: 'start', boss: 'Ashava', region: 'hawezar', provenance: 'reported' }),
    ];
    const page = await open('2026-12-03T02:52:00Z', { timezone: 'UTC', prefs: {}, before: seed(scene) });
    check('Season 16 seen: the base-game Helltide seen in game lights its region solid; the other Helltide, not seen yet, is still one of these at 02:52',
      (await litRegions(page)) === 'nahantu:possible,scosglen:seen,skovos:possible', await litRegions(page));
    const strip = await stripText(page);
    check('Season 16 seen: the strip names what was seen, and keeps what is still only possible', strip
      === 'helltide/base: Scosglen | helltide/expansion: Nahantu or Skovos | worldBoss: Azmodan, Scosglen · second boss in Nahantu or Skovos | legion: Pirate Invasion, Skovos · base-game site in Fractured Peaks, Scosglen or Kehjistan', strip);
    const rowsSeen = await mapRows(page);
    check('Season 16 seen: the boss and the Legion site seen show solid; a report stays dark', rowsSeen.includes('worldBoss:scosglen:seen:pulse') && rowsSeen.includes('legion:skovos:seen')
      && !rowsSeen.includes('legion:skovos:predicted') && !rowsSeen.includes('hawezar'), rowsSeen);
    check('Season 16 seen: the key adds Seen in game', (await page.eval(`[...document.querySelectorAll('.radar-basis .key')].map(k => k.textContent).join('|')`)) === 'Seen in game|One of these');
    // 03:42: both Helltides run, each seen in game (Scosglen at 03:41, Nahantu at 03:40).
    await advance(page, 50 * 60000);
    await page.waitFor(`[...document.querySelectorAll('.region-lit.helltide-seen')].length === 2`, 4000).catch(() => {});
    check('Season 16 seen: each Helltide seen in game lights its region solid, and the possible set goes',
      (await litRegions(page)) === 'nahantu:seen,scosglen:seen', await litRegions(page));
    // 04:01: the base-game Helltide has turned over (the next one is predicted); the Nahantu mark holds to 04:25.
    await advance(page, 19 * 60000);
    await page.waitFor(`[...document.querySelectorAll('.region-lit')].some(g => g.dataset.region === 'fractured_peaks')`, 4000).catch(() => {});
    check('Season 16 seen: at the hour the base-game mark goes out and the next base-game region is predicted; the Nahantu mark stays',
      (await litRegions(page)) === 'fractured_peaks:predicted,nahantu:seen', await litRegions(page));
    await advance(page, 30 * 60000);
    await page.waitFor(`!document.querySelector('.region-lit.helltide-seen')`, 4000).catch(() => {});
    check('Season 16 seen: the Nahantu mark goes out with its own Helltide, and by 04:31 the next one is in Nahantu or Skovos again, one of these',
      (await litRegions(page)) === 'fractured_peaks:predicted,nahantu:possible,skovos:possible', await litRegions(page));
    await page.close();
  }

  // 1e. "Helltide is here" in Season 16: one click per Helltide, each on its own track.
  {
    const page = await open('2026-12-03T02:10:00Z', { timezone: 'UTC', prefs: {}, before: "localStorage.removeItem('d4-tracker:v1:observations')" });
    const trackRegion = (id) => page.eval(`(() => { const d = document.querySelector('.event[data-kind="helltide"] .track[data-track="${id}"] .track-facts dd'); return d && d.checkVisibility() ? d.textContent : ''; })()`);
    check('Season 16 mark: before any mark, the base-game region is predicted and Nahantu or Skovos is one of these', (await litRegions(page)) === 'kehjistan:predicted,nahantu:possible,skovos:possible', await litRegions(page));
    await selectRegion(page, 'hawezar');
    await page.eval("[...document.querySelectorAll('.map-info button')].find(b => b.textContent === 'Helltide is here')?.click()");
    await page.waitFor("!!document.querySelector('.region-lit.helltide-seen')", 3000).catch(() => {});
    check('Season 16 mark: a base-game region marked lights solid in place of the prediction; Nahantu or Skovos is untouched',
      (await litRegions(page)) === 'hawezar:seen,nahantu:possible,skovos:possible', await litRegions(page));
    check('Season 16 mark: the base-game row shows it as seen', (await trackRegion('base')) === 'Hawezar · seen in game', await trackRegion('base'));
    const breath = await page.eval("(() => { const a = document.querySelector('.region-lit.helltide-seen')?.getAnimations()[0]; return a ? `${a.animationName}:${a.playState}` : 'none'; })()");
    check('Season 16 mark: and it breathes', breath === 'radar-breathe:running', breath);
    check('Season 16 mark: once marked, the button goes from that region', !(await page.eval(text('.map-info'))).includes('Helltide is here'), await page.eval(text('.map-info')));
    await selectRegion(page, 'skovos');
    await page.eval("[...document.querySelectorAll('.map-info button')].find(b => b.textContent === 'Helltide is here')?.click()");
    await page.waitFor("!!document.querySelector('.region-lit[data-region=\"skovos\"].helltide-seen')", 3000).catch(() => {});
    check('Season 16 mark: Skovos marked lights solid and Nahantu is no longer one of these', (await litRegions(page)) === 'hawezar:seen,skovos:seen', await litRegions(page));
    check('Season 16 mark: the Nahantu or Skovos row shows Skovos as seen; the base row keeps Hawezar',
      (await trackRegion('expansion')) === 'Skovos · seen in game' && (await trackRegion('base')) === 'Hawezar · seen in game', `${await trackRegion('base')} / ${await trackRegion('expansion')}`);
    await page.eval("localStorage.removeItem('d4-tracker:v1:observations')");
    await page.close();
  }

  // 2. Time zones: the same instant in Kolkata (UTC+5:30) and New York.
  {
    const page = await open('2026-10-24T14:10:00Z', { timezone: 'Asia/Kolkata' });
    const next = await page.eval(card('helltide', '.facts dd'));
    check('Kolkata sees the next Helltide at 8:30 PM', /8:30\s?PM/.test(next), next);
    const wb = await page.eval(card('worldBoss', '.big-label'));
    check('Kolkata sees the World Boss at 8:00 PM', /8:00\s?PM/.test(wb), wb);
    const sub = await page.eval(text('#clock-sub'));
    check('Kolkata clock names its zone', /GMT\+5:30|IST/.test(sub), sub);
  }
  {
    const page = await open('2026-10-24T14:10:00Z', { timezone: 'America/New_York', prefs: { zone: 'utc', clock: '24h' } });
    const wb = await page.eval(card('worldBoss', '.big-label'));
    check('UTC view in 24 h shows the next World Boss at 14:30', wb.includes('14:30'), wb);
  }

  // 3. Clock check: a server 30 s ahead of the device is detected and corrected.
  {
    const page = await open('2026-10-24T14:59:00Z', { timezone: 'UTC', serverSkewMs: 30000 });
    await page.waitFor("document.querySelector('#clock-sub').textContent.includes('corrected')", 9000).catch(() => {});
    const sub = await page.eval(text('#clock-sub'));
    check('clock correction is shown', sub.includes('corrected'), sub);
    const big = await page.eval(card('helltide', '.big'));
    // Device says 14:59:00+, corrected time is 14:59:30+, so about 0:30 is left.
    check('countdown uses the corrected clock', /^0:(2\d|30)$/.test(big), big);
  }

  // 3b. Behind a cache. A right clock is never "corrected" whichever way the cache treats Date
  // (GitHub Pages' CDN sends the current Date with Age; v0.2.0 added the Age and shifted every
  // countdown by it). A wrong clock is still caught behind both well-behaved kinds. Stale and
  // inconsistent answers are refused and never move the countdowns.
  const clockLine = async (page) => {
    await page.waitFor("!document.getElementById('settings').open && true");
    await sleep(6500); // a check takes two readings 5 s apart
    await page.eval("document.getElementById('settings-open').click()");
    const line = (await page.eval("document.getElementById('settings').textContent")).match(/Clock check:[^.]*\./)?.[0] ?? '';
    await page.eval("document.getElementById('settings').close()");
    return line;
  };
  for (const mode of ['none', 'cdn', 'standard']) {
    setCache(mode);
    const page = await open('2026-10-24T15:10:00Z', { timezone: 'UTC' });
    const line = await clockLine(page);
    check(`cache "${mode}": a right clock is left alone`, line.includes('agrees with the server'), line);
  }
  for (const [mode, skew] of [['cdn', 30000], ['standard', -30000]]) {
    setCache(mode);
    const page = await open('2026-10-24T15:10:00Z', { timezone: 'UTC', serverSkewMs: skew });
    const line = await clockLine(page);
    // Date + Age has two seconds of resolution, so the smallest fitting correction can be 28 s.
    check(`cache "${mode}": a clock 30 s ${skew > 0 ? 'slow' : 'fast'} is still corrected`, /about (2[89]|3[0-2]) s/.test(line), line);
  }
  for (const [mode, skew] of [['stale', 0], ['stale', 45000], ['inconsistent', 0]]) {
    setCache(mode);
    const page = await open('2026-10-24T15:10:00Z', { timezone: 'UTC', serverSkewMs: skew });
    const line = await clockLine(page);
    const sub = await page.eval(text('#clock-sub'));
    check(`cache "${mode}"${skew ? ' with the clock 45 s off' : ''}: refused, no correction`, line.includes('could not be read reliably') && !sub.includes('corrected'), `${line} | ${sub}`);
  }
  setCache('none');

  // 4. Reminders: a 5-minute Legion reminder fires as a toast and a system notification.
  {
    await chrome.grantNotifications(origin);
    const record = `(() => { const Real = window.Notification; window.__notes = [];
      class Spy extends Real { constructor(t, o) { super(t, o); window.__notes.push(t); } }
      Object.defineProperty(Spy, 'permission', { get: () => Real.permission });
      Spy.requestPermission = (...a) => Real.requestPermission(...a);
      window.Notification = Spy; })();`;
    const page = await open('2026-10-24T15:14:58Z', {
      timezone: 'UTC', prefs: { reminders: { legion: [5] }, systemNotifications: true }, before: record,
    });
    await page.waitFor("document.querySelector('.toast')", 6000).catch(() => {});
    const toast = await page.eval(text('.toast'));
    check('legion reminder toast at 15:15', /Legion starts in 5 min/.test(toast), toast);
    const notes = await page.eval('window.__notes');
    check('system notification sent once', notes.length === 1 && /Legion/.test(notes[0]), JSON.stringify(notes));
    await sleep(1500);
    check('no duplicate toast', (await page.eval("document.querySelectorAll('.toast').length")) === 1);
  }

  // 5. Settings: compact toggle persists, hiding a card works, light theme applies before paint.
  {
    const page = await open('2026-10-24T15:00:00Z', { timezone: 'UTC' });
    await page.eval("document.getElementById('compact-toggle').click()");
    const saved = await page.eval("JSON.parse(localStorage.getItem('d4-tracker:v1:prefs')).compact");
    check('compact is saved', saved === true);
    await page.reload();
    await page.waitFor("document.querySelector('.event .big').textContent !== '--:--'");
    check('compact survives a reload', await page.eval("document.documentElement.classList.contains('compact')"));
    check('compact hides the map', await page.eval("getComputedStyle(document.getElementById('lower')).display === 'none'"));
    check('compact leaves the footer\'s Share, Feedback and coffee links out', await page.eval("getComputedStyle(document.querySelector('.footer-links')).display === 'none'"));
    await page.viewport(900, 900);
    const tallest = await page.eval("Math.max(...[...document.querySelectorAll('.event')].map(e => e.getBoundingClientRect().height))");
    check('compact cards stay short in a tall window', tallest < 170, `${Math.round(tallest)} px`);
    if (shots) { await page.viewport(900, 260); await page.screenshot(join(shots, 'compact.png'), true); }
    await page.eval("document.getElementById('settings-open').click()");
    check('settings dialog opens', await page.eval("document.getElementById('settings').open"));
    await page.eval(`[...document.querySelectorAll('#settings label.chip')].find(l => l.textContent === 'Legion').querySelector('input').click()`);
    check('hiding Legion hides its card', await page.eval(`document.querySelector('.event[data-kind="legion"]').hidden`));
  }
  // 5b. The reminder choices, and the player's own "done" mark. The next-event strip is off.
  {
    const page = await open('2026-10-24T15:00:00Z', { timezone: 'UTC', prefs: {} });
    check('no next-event strip above the cards', await page.eval("!document.querySelector('.next-strip')"));
    await page.eval("document.getElementById('settings-open').click()");
    const leads = await page.eval(`[...document.querySelectorAll('#settings fieldset')].find(f => f.querySelector('legend').textContent === 'Reminders').textContent`);
    check('reminders offer 15, 10 and 5 minutes before the World Boss, Legion and each Helltide, and a sound',
      (leads.match(/15 min before10 min before5 min before/g) ?? []).length === 4 && (leads.match(/When it begins/g) ?? []).length === 2
      && leads.includes('Play a sound with each reminder') && leads.includes('not guaranteed'), leads.slice(0, 300));
    const rows = await page.eval(`[...document.querySelectorAll('#settings [data-reminder]')].map(r => r.dataset.reminder + ':' + r.firstChild.textContent)`);
    check('the base-game and the Nahantu or Skovos Helltide each have their own reminder row', JSON.stringify(rows) === JSON.stringify([
      'worldBoss:World Boss', 'legion:Legion', 'helltide:Base-game Helltide (on the hour)', 'helltideExpansion:Nahantu or Skovos Helltide (at :30)']), JSON.stringify(rows));
  }
  {
    const page = await open('2026-10-24T15:25:00Z', { timezone: 'UTC', prefs: {} });
    const btn = `document.querySelector('.event[data-kind="legion"] .done-toggle')`;
    check('the Legion card offers "Mark done" on its last start', (await page.eval(`${btn}.textContent`)) === 'Mark done');
    await page.eval(`${btn}.click()`);
    const last = await page.eval(`[...document.querySelectorAll('.event[data-kind="legion"] .facts dt')].find(d => d.textContent === 'Last').nextElementSibling.textContent`);
    check('marked: the last start says it was marked by you, with Undo', /^3:20 PM \(5 min ago\) · done, marked by youUndo$/.test(last), last);
    const rows = () => page.eval(`[...document.querySelectorAll('#timeline-panel li')].map(li => li.dataset.kind + (li.classList.contains('done') ? '*' : '')).join()`);
    const dimmed = await rows();
    check('Coming up dims the Legion rows, and only those', dimmed.split(',').every((r) => r.startsWith('legion') === r.endsWith('*')) && dimmed.includes('legion*'), dimmed);
    check('the mark is the 15:20 start, kept in the settings', (await page.eval(`JSON.parse(localStorage.getItem('d4-tracker:v1:prefs')).done.legion`)) === Date.parse('2026-10-24T15:20:00Z'));
    check('the World Boss is not marked', (await page.eval(`document.querySelector('.event[data-kind="worldBoss"] .done-toggle').textContent`)) === 'Mark done');
    await page.eval(`(() => { const prev = Date.now; Date.now = () => prev() + ${20 * 60000 + 1000}; })()`);
    await page.waitFor(`${btn}.textContent === 'Mark done'`, 6000).catch(() => {});
    check('the next Legion start clears the mark by itself', (await page.eval(`${btn}.textContent`)) === 'Mark done' && !(await rows()).includes('*'), await rows());
  }
  // 5c. Stars, Coming up's Starred list, another window kept in step, and Add to calendar.
  {
    // Calendar downloads are caught instead of saved: the anchor's file name and the file's text.
    const catchFiles = `(() => { window.__files = []; const make = URL.createObjectURL; URL.createObjectURL = (b) => { window.__blob = b; return make(b); };
      const click = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () {
        if (this.download) { window.__files.push({ name: this.download, blob: window.__blob }); return; } return click.call(this); }; })();`;
    const lastFile = "(() => { const f = window.__files.at(-1); return f ? f.blob.text().then(text => ({ name: f.name, text })) : null; })()";
    const a = await open('2026-10-24T15:00:00Z', { timezone: 'UTC', prefs: {}, before: catchFiles });
    const star = (kind) => `document.querySelector('.event[data-kind="${kind}"] .star-btn')`;
    const pick = (p) => a.eval(`document.querySelector('.tl-picks [data-pick="${p}"]').click()`);
    const kinds = (page) => page.eval(`[...new Set([...document.querySelectorAll('#timeline-panel li')].map(li => li.dataset.kind))].join()`);
    check('each card has a star, off, labeled and not pressed', (await a.eval(`[...document.querySelectorAll('.star-btn')].map(b => b.textContent + b.getAttribute('aria-pressed') + b.getAttribute('aria-label')).join('|')`))
      === '☆falseStar Helltide|☆falseStar World Boss|☆falseStar Legion');
    check('the stars add no height to the cards\' heads', (await a.eval(`[...document.querySelectorAll('.event-head')].every(e => e.getBoundingClientRect().height <= e.querySelector('.pill').getBoundingClientRect().height + 1)`)));
    await pick('starred');
    check('Starred with nothing starred says how to star', (await a.eval(text('#timeline-panel .help'))).startsWith('Nothing starred yet.')
      && (await a.eval("document.querySelectorAll('#timeline-panel li').length")) === 0 && (await a.eval("document.querySelector('.tl-calendar').hidden")));
    // A second window, as the pop-out opens it: it takes the saved settings and follows changes.
    const b = await open('2026-10-24T15:00:00Z', { timezone: 'UTC' });
    await b.goto('about:blank');
    await b.goto(`${appUrl}#compact`);
    await b.waitFor("document.querySelector('.event .big') && document.querySelector('.event .big').textContent !== '--:--'");
    await a.eval(`${star('worldBoss')}.click()`);
    check('starring presses the star', (await a.eval(`${star('worldBoss')}.textContent + ${star('worldBoss')}.getAttribute('aria-pressed')`)) === '★true');
    check('Starred lists the World Boss alone, six hours ahead by default', (await kinds(a)) === 'worldBoss' && (await a.eval("document.querySelector('.tl-hours').value")) === '6');
    await b.waitFor(`${star('worldBoss')}.getAttribute('aria-pressed') === 'true'`, 5000).catch(() => {});
    check('the pop-out window follows the star', (await b.eval(`${star('worldBoss')}.getAttribute('aria-pressed')`)) === 'true');
    await b.eval(`${star('legion')}.click()`);
    await a.waitFor(`${star('legion')}.getAttribute('aria-pressed') === 'true'`, 5000).catch(() => {});
    check('and a star set in the pop-out shows in the main window', (await a.eval(`${star('legion')}.getAttribute('aria-pressed')`)) === 'true');
    check('Starred then lists the World Boss and Legion', (await kinds(a)) === 'legion,worldBoss', await kinds(a));
    check('stars leave reminders alone', JSON.stringify(await a.eval(`JSON.parse(localStorage.getItem('d4-tracker:v1:prefs')).reminders`)) === '{"worldBoss":[],"legion":[],"helltide":[],"helltideExpansion":[]}');
    await a.eval("document.querySelector('.tl-calendar').click()");
    const starredFile = await a.eval(lastFile);
    check('Add to calendar in Starred saves the starred starts', starredFile?.name === 'd4-starred.ics' && !/Helltide/.test(starredFile.text)
      && /SUMMARY:Diablo IV: World Boss/.test(starredFile.text) && /SUMMARY:Diablo IV: Legion/.test(starredFile.text), starredFile?.name);
    // The second window seeds no settings of its own, so a reload there reads only what was saved.
    await b.reload();
    await b.waitFor("document.querySelector('.event .big') && document.querySelector('.event .big').textContent !== '--:--'");
    check('stars and the Starred pick survive a reload', (await b.eval(`[...document.querySelectorAll('.star-btn')].map(b => b.getAttribute('aria-pressed')).join()`)) === 'false,true,true'
      && (await b.eval(`document.querySelector('.tl-picks [data-pick="starred"]').getAttribute('aria-pressed')`)) === 'true');
    await pick('worldBoss');
    await a.eval("document.querySelector('.tl-calendar').click()");
    const wb = await a.eval(lastFile);
    const events = (wb?.text.match(/BEGIN:VEVENT/g) ?? []).length;
    // Before the Season 16 pin no boss is predicted, so the file names none (Season 16: block 5l).
    check('Add to calendar with World Boss picked: its 7 spawns, each a 15-minute block with a 10-minute reminder',
      wb?.name === 'd4-world-boss.ics' && events === 7 && (wb.text.match(/TRIGGER:-PT10M/g) ?? []).length === 7
      && /DTSTART:20261024T180000Z\r\nDTEND:20261024T181500Z/.test(wb.text) && !/DESCRIPTION:Predicted/.test(wb.text), `${wb?.name} ${events}`);
    check('and says the file was saved', /d4-world-boss\.ics has 7 events/.test(await a.eval(`[...document.querySelectorAll('.toast')].map(t => t.textContent).join('|')`)));
    await pick('helltide');
    await a.eval("document.querySelector('.tl-calendar').click()");
    const ht = await a.eval(lastFile);
    check('a Helltide is its 55-minute window', ht?.name === 'd4-helltide.ics' && /DTSTART:20261024T160000Z\r\nDTEND:20261024T165500Z/.test(ht.text), ht?.name);
    await a.eval(`${star('worldBoss')}.click()`);
    await a.eval(`${star('legion')}.click()`);
    await pick('starred');
    check('unstarring everything brings back the empty Starred list', (await a.eval(text('#timeline-panel .help'))).startsWith('Nothing starred yet.'));
  }
  {
    const page = await open('2026-10-24T15:00:00Z', { prefs: { theme: 'light' } });
    check('light theme applied', (await page.eval("document.documentElement.dataset.theme")) === 'light');
    if (shots) await page.screenshot(join(shots, 'light.png'), true);
  }

  // 5b. The active event breathes; reduced motion stops the animation. The page keeps its own title
  // while in view; a background tab counts down.
  {
    const page = await open('2026-10-24T15:00:00Z', { timezone: 'UTC' });
    const anim = (kind) => `getComputedStyle(document.querySelector('.event[data-kind="${kind}"]')).animationName`;
    check('active Helltide card breathes', (await page.eval(anim('helltide'))) === 'breathe');
    check('waiting cards do not', (await page.eval(anim('worldBoss'))) === 'none');
    check('the soonest event is outlined', await page.eval(`document.querySelector('.event[data-kind="legion"]').classList.contains('is-next')`));
    const titles = [await page.eval('document.title')];
    await sleep(1200);
    titles.push(await page.eval('document.title'));
    check('in view, the title is the page\'s own and does not tick', titles.every((t) => t === PAGE_TITLE), JSON.stringify(titles));
    const visibility = (state) => `(async () => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => '${state}' });
      document.dispatchEvent(new Event('visibilitychange'));
      await new Promise((r) => setTimeout(r, 100));
      return document.title;
    })()`;
    const hidden = await page.eval(visibility('hidden'));
    check('in a background tab the title counts down to the next event in whole minutes', hidden === 'Legion in 20 min - Diablo IV Tracker', hidden);
    const shown = await page.eval(visibility('visible'));
    check('back in view, the page\'s own title returns', shown === PAGE_TITLE, shown);
    await page.emulateMedia([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    check('reduced motion: no breathing', (await page.eval(anim('helltide'))) === 'none');
    check('reduced motion: still outlined', (await page.eval(`getComputedStyle(document.querySelector('.event[data-kind="helltide"]')).boxShadow`)) !== 'none');
  }

  // 5c. Time zone changed while the page is open (travel, or a system setting).
  {
    const page = await open('2026-10-24T15:10:00Z', { timezone: 'America/New_York' });
    const before = await page.eval(card('worldBoss', '.big-label'));
    check('New York sees the World Boss at 2:00 PM', /2:00\s?PM/.test(before), before);
    await page.setTimezone('Asia/Tokyo');
    await page.waitFor(`/3:00\\s?AM/.test(${card('worldBoss', '.big-label')})`, 4000).catch(() => {});
    const after = await page.eval(card('worldBoss', '.big-label'));
    // 18:00 UTC is 3:00 AM on the 25th in Tokyo, the same Tokyo day as 15:10 UTC (00:10 on the 25th).
    check('after switching to Tokyo it shows 3:00 AM today, without a reload', /3:00\s?AM$/.test(after), after);
  }

  // 5d. Sleep and wake: two hours pass with no ticks. Countdowns jump to the right values, stale
  // reminders are dropped, and the clock is checked again.
  {
    const page = await open('2026-10-24T15:10:00Z', { timezone: 'UTC', prefs: { reminders: { legion: [5] } } });
    const clockRequests = () => page.requests.filter((u) => u.includes('clock=')).length;
    await page.waitFor("document.querySelector('#clock-sub').textContent.includes('UTC')");
    await sleep(7000); // past the first check (two readings 5 s apart) and the gap between checks
    const before = clockRequests();
    serverShiftMs += 2 * 3600000;
    await page.eval(`(() => { const prev = Date.now; Date.now = () => prev() + ${2 * 3600000}; })()`);
    await sleep(1600);
    const big = await page.eval(card('legion', '.big'));
    check('after waking, Legion counts to 17:25', /^1[45]:\d\d$/.test(big), big);
    check('no stale reminders fire after waking', (await page.eval("document.querySelectorAll('.toast').length")) === 0);
    check('the clock is checked again after waking', clockRequests() > before, `${before} -> ${clockRequests()}`);
  }

  // 5e. The system clock jumps 30 s (a time sync) while the server stays put: detected and corrected.
  {
    const page = await open('2026-10-24T15:10:00Z', { timezone: 'UTC' });
    await sleep(7000); // past the first check (two readings 5 s apart) and the gap between checks
    await page.eval(`(() => { const prev = Date.now; Date.now = () => prev() + 30000; })()`);
    await page.waitFor("document.querySelector('#clock-sub').textContent.includes('corrected')", 9000).catch(() => {});
    check('a clock jump is detected and corrected', (await page.eval(text('#clock-sub'))).includes('corrected'));
    const big = await page.eval(card('legion', '.big'));
    check('countdown follows the server, not the jumped clock', /^9:[45]\d$/.test(big), big);
  }

  // 5f. Sightings: log one, keep it across a reload, import a file, refuse the same file twice.
  {
    const page = await open('2026-10-24T18:20:00Z', { timezone: 'UTC', prefs: { zone: 'utc' } });
    await page.eval(`document.querySelector('.event[data-kind="legion"] .log-link').click()`);
    check('a card link opens the form for that event', (await page.eval("document.getElementById('sighting-dialog').open && document.getElementById('sight-event').value")) === 'legion');
    await page.eval("document.getElementById('sighting-dialog').close()");
    await page.eval("document.getElementById('log-open').click()");
    check('the header button opens the sighting form', await page.eval("document.getElementById('sighting-dialog').open"));
    await page.eval(`(() => {
      const set = (id, v) => { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event('change')); };
      set('sight-event', 'worldBoss'); set('sight-date', '2026-10-24'); set('sight-time', '18:00');
      set('sight-timing', 'start'); set('sight-boss', 'Avarice'); set('sight-region', 'scosglen'); set('sight-place', 'Caen Adar');
      document.querySelector('#sighting-dialog form').requestSubmit();
    })()`);
    await sleep(300);
    const status = await page.eval(text('#sightings-panel .status-line'));
    check('logging a sighting confirms it', /Logged: World Boss at 6:00\s?PM/.test(status), status);
    const n = sharedStarts('worldBoss').length + 1;
    const summary = await page.eval(wbBlock);
    check('a sighting on the schedule agrees', summary.includes(`Start times: ${n} of ${n} agree with the schedule.`), summary.slice(0, 200));
    const about = await page.eval(`document.querySelector('.event[data-kind="worldBoss"] details.about').textContent`);
    check('the card reports the sighting', about.includes(`In-game sightings: ${n} of ${n} agree`), about.slice(-200));
    const wbPanelOrders = await page.eval(`[...document.querySelectorAll('#sightings-panel .sight-summary > div:first-child li .badge')].map(b => b.textContent)`);
    const wbCardOrders = await page.eval(`[...document.querySelectorAll('.event[data-kind="worldBoss"] details.about .order-note .badge')].map(b => b.textContent)`);
    const lgPanelOrders = await page.eval(`[...document.querySelectorAll('#sightings-panel .sight-summary > div:nth-child(2) li .badge')].map(b => b.textContent)`);
    check('an own World Boss sighting brings its order notes into the panel, labeled as on the card; the Legion block waits for its own',
      wbPanelOrders.length > 0 && wbPanelOrders.every((b) => wbCardOrders.includes(b)) && !wbPanelOrders.some((b) => /: Inferred$/.test(b)) && lgPanelOrders.length === 0,
      `${JSON.stringify(wbPanelOrders)} / ${JSON.stringify(wbCardOrders)} / ${JSON.stringify(lgPanelOrders)}`);
    await page.reload();
    await page.waitFor("document.querySelector('.event .big').textContent !== '--:--'");
    check('sightings survive a reload', (await page.eval(wbBlock)).includes(`${n} of ${n} agree`));
    const fixture = fileURLToPath(new URL('./fixtures/sightings-import.json', import.meta.url));
    await page.setFiles('#sightings-panel input[type=file]', [fixture]);
    await page.waitFor(`${text('#sightings-panel .status-line')}.startsWith('Imported')`, 4000).catch(() => {});
    const first = await page.eval(text('#sightings-panel .status-line'));
    check('importing a file adds its sightings', first.startsWith('Imported 2, skipped 0'), first);
    const flagged = await page.eval(text('#sightings-panel .sight-summary'));
    check('a sighting 11 minutes off the schedule is flagged', flagged.includes('11 min after the nearest calculated start'), flagged.slice(0, 400));
    const expected = progressText([...sharedStarts('worldBoss'), '2026-10-24T18:00:00.000Z', '2026-10-24T14:30:00.000Z']);
    check('progress toward confirming the World Boss start time is shown (distinct starts, by day)',
      flagged.includes(`Start time confirmation: ${expected}`), `${expected} / ${flagged.slice(0, 500)}`);
    check('places seen are listed as existing, apart from any order',
      ['Places seen in game (each sighting confirms the place exists): ', 'Saraan Caldera (1)', 'Caen Adar (1)'].every((s) => flagged.includes(s)), flagged.slice(0, 600));
    await page.setFiles('#sightings-panel input[type=file]', [fixture]);
    await page.waitFor(`${text('#sightings-panel .status-line')}.includes('skipped 2')`, 4000).catch(() => {});
    const second = await page.eval(text('#sightings-panel .status-line'));
    check('importing the same file again adds nothing', second.startsWith('Imported 0, skipped 2'), second);
    await page.eval(`[...document.querySelectorAll('#sightings-panel button')].find(b => b.textContent === 'Export').click()`);
    await sleep(300);
    const exported = await page.eval(text('#sightings-panel .status-line'));
    check('export works under the CSP', exported === 'Exported 3 sightings.', exported);
    check('no CSP violations on the sightings page', !page.problems.some((p) => /Content Security Policy|Refused/i.test(p)), JSON.stringify(page.problems));
    check('sightings pages make no outside requests', page.requests.every((u) => u.startsWith(origin) || u.startsWith('blob:') || u.startsWith('data:')));
  }

  // 5g. The pop-out window is compact without changing the saved preference.
  {
    const page = await chrome.newPage();
    serverShiftMs = 0; // this page runs on the real clock
    await page.viewport(760, 200);
    await page.goto(`${appUrl}#compact`);
    await page.waitFor("document.querySelector('.event .big').textContent !== '--:--'");
    check('pop-out is compact', await page.eval("document.documentElement.classList.contains('compact') && document.documentElement.classList.contains('popout')"));
    check('pop-out hides its own buttons', await page.eval("getComputedStyle(document.getElementById('popout-open')).display === 'none'"));
    const saved = await page.eval("localStorage.getItem('d4-tracker:v1:prefs')");
    check('pop-out does not save compact', saved === null || JSON.parse(saved).compact !== true, saved);
    check('pop-out fits a 200 px window without scrolling', await page.eval('document.documentElement.scrollHeight <= innerHeight'));
    check('pop-out hides the log button', await page.eval("getComputedStyle(document.getElementById('log-open')).display === 'none'"));
    const popTitle = await page.eval('document.title');
    check('the pop-out\'s title counts down with seconds', /^(Helltide|World Boss|Legion) (\d+:)?\d+:\d\d (left )?- Diablo IV Tracker$/.test(popTitle), popTitle);
    if (shots) await page.screenshot(join(shots, 'popout.png'));
    await page.viewport(400, 300);
    await sleep(200);
    const fit = await page.eval('[document.documentElement.scrollHeight, innerHeight, document.documentElement.scrollWidth, innerWidth]');
    check('a narrow pop-out (400 x 300) stacks rows without scrolling', fit[0] <= fit[1] && fit[2] <= fit[3], JSON.stringify(fit));
    // Wider fonts (Linux's fallbacks, imitated here by Verdana where it is installed) must fit too:
    // a Helltide row's label never wraps, so the pop-out never scrolls.
    const wide = await page.eval(`(() => { const s = document.createElement('style'); s.id = 'wide-font';
      s.textContent = ':root, body, .big, .track-big { font-family: Verdana, "DejaVu Sans", sans-serif !important; }'; document.head.append(s);
      const r = [document.documentElement.scrollHeight, innerHeight, document.documentElement.scrollWidth, innerWidth,
        ...[...document.querySelectorAll('.event[data-kind="helltide"] .track-label')].map((l) => Math.round(l.getBoundingClientRect().height))];
      s.remove(); return r; })()`);
    check('a narrow pop-out still fits with a wide font: no scrolling, each Helltide label on one line', wide[0] <= wide[1] && wide[2] <= wide[3]
      && wide.length === 6 && wide.slice(4).every((hgt) => hgt <= 18), JSON.stringify(wide));
    if (shots) await page.screenshot(join(shots, 'popout-narrow.png'));
  }

  // 5h. Under the proposed radmagelabs.com path: /d4/ (served the way the proxy will present it).
  {
    const page = await chrome.newPage();
    serverShiftMs = 0;
    await page.viewport(1440, 900);
    await page.goto(`${origin}/d4/`);
    await page.waitFor("document.querySelector('.event .big') && document.querySelector('.event .big').textContent !== '--:--'");
    await page.waitFor("document.querySelector('#clock-sub').textContent.includes('UTC')");
    await sleep(500);
    const clockReq = page.requests.find((u) => u.includes('clock='));
    check('under /d4/ the clock check asks /d4/ itself', !!clockReq && new URL(clockReq).pathname === '/d4/', clockReq);
    check('under /d4/ nothing fails to load', page.problems.length === 0, JSON.stringify(page.problems));
    const links = await page.eval(`[...document.querySelectorAll('a[href]')].map(a => a.getAttribute('href'))`);
    check('every link is absolute (https) or in-page, so any base path works', links.every((h) => /^https:\/\//.test(h) || h.startsWith('blob:') || h.startsWith('#')), JSON.stringify(links.filter((h) => !/^https:/.test(h))));
    const canonical = await page.eval(`document.querySelector('link[rel=canonical]')?.href`);
    check('the canonical address is radmagelabs.com/d4/', canonical === 'https://radmagelabs.com/d4/', canonical);
  }

  // 5i. The Content-Security-Policy in the built page blocks any outside request.
  {
    const page = await chrome.newPage();
    await page.goto(appUrl);
    await page.waitFor("document.querySelector('.event .big') && document.querySelector('.event .big').textContent !== '--:--'");
    check('the built page carries a CSP', await page.eval(`!!document.querySelector('meta[http-equiv="Content-Security-Policy"]')`));
    // no-cors: without a CSP this resolves (an opaque response), so only the CSP can make it fail.
    const outside = await page.eval(`fetch('https://example.com/', { mode: 'no-cors' }).then(() => 'reached', () => 'blocked')`);
    check('the CSP blocks a request to another site', outside === 'blocked', outside);
    const sameOrigin = await page.eval(`fetch(location.href, { method: 'HEAD' }).then((r) => 'ok ' + r.status, () => 'blocked')`);
    check('the CSP still allows the clock check to its own address', sameOrigin === 'ok 200', sameOrigin);
    check('no outside request went out', page.requests.every((u) => u.startsWith(origin) || !/^https?:/.test(u)), JSON.stringify(page.requests.filter((u) => !u.startsWith(origin))));
    // What search engines and link previews read from the built page.
    const head = await page.eval(`(() => {
      const meta = (k) => document.querySelector('meta[name="' + k + '"], meta[property="' + k + '"]')?.content ?? null;
      const ld = JSON.parse(document.querySelector('script[type="application/ld+json"]')?.textContent ?? 'null');
      return {
        title: document.querySelector('title')?.textContent, canonical: document.querySelector('link[rel=canonical]')?.href,
        description: meta('description'), ogUrl: meta('og:url'), ogType: meta('og:type'), ogTitle: meta('og:title'),
        ogDescription: meta('og:description'), ogImage: meta('og:image'), ogImageW: meta('og:image:width'), ogImageH: meta('og:image:height'),
        ogImageAlt: meta('og:image:alt'), twitterCard: meta('twitter:card'), robots: meta('robots'),
        icon: document.querySelector('link[rel=icon]')?.getAttribute('href') ?? '',
        ldUrl: ld?.url, ldName: ld?.name, ldType: ld?.['@type'],
      };
    })()`);
    check('the title tag is the page\'s own, descriptive title', head.title === PAGE_TITLE, head.title);
    check('canonical, og:url and the structured data all name radmagelabs.com/d4/', head.canonical === CANONICAL && head.ogUrl === CANONICAL && head.ldUrl === CANONICAL, JSON.stringify([head.canonical, head.ogUrl, head.ldUrl]));
    check('the description and its og copy match, and name Diablo IV and the three events', head.description === head.ogDescription
      && ['Diablo IV', 'Helltide', 'World Boss', 'Legion'].every((w) => head.description?.includes(w)), head.description);
    check('the description fits a search result (140 to 160 characters) and says free and ad-free', head.description.length >= 140
      && head.description.length <= 160 && ['Diablo 4', 'free', 'ad-free', 'timers'].every((w) => head.description.includes(w)), `${head.description.length}: ${head.description}`);
    const tag = await page.eval(`document.querySelector('.brand .tag').textContent`);
    check('the header reads the package version, a spaced dot, RadMage Labs, then Streamer Mode', tag === `v${VERSION} · RadMage Labs · Streamer Mode`, JSON.stringify(tag));
    check('the link preview has a title, a 1200 x 630 https image with alt text, and a large Twitter/X card',
      head.ogType === 'website' && !!head.ogTitle && /^https:\/\/radmagelabs\.com\/assets\/og\/[\w-]+\.png$/.test(head.ogImage ?? '')
      && head.ogImageW === '1200' && head.ogImageH === '630' && (head.ogImageAlt ?? '').length > 20 && head.twitterCard === 'summary_large_image', JSON.stringify(head));
    check('nothing asks search engines to stay away, and the page has its own icon', head.robots === null && head.icon.startsWith('data:image/svg+xml,'), JSON.stringify([head.robots, head.icon.slice(0, 30)]));
    check('the structured data names the app', head.ldType === 'WebApplication' && head.ldName === 'Diablo IV Tracker', JSON.stringify([head.ldType, head.ldName]));
  }

  // 5j. The season panel counts down to a PTR while it runs; once it ends, it is only on record,
  // folded under Past seasons, with no countdown left on the panel.
  {
    const lines = (page) => page.eval(`(() => {
      const panel = document.getElementById('season-panel');
      const open = [...panel.querySelectorAll('.window')].filter((w) => !w.closest('details')).map((w) => w.textContent);
      const past = [...panel.querySelectorAll('details .past-windows .window')].map((w) => w.textContent);
      const outside = [...panel.children[0].children].filter((e) => e.tagName !== 'DETAILS').map((e) => e.textContent).join(' | ');
      return { open, past, outside };
    })()`);
    const during = await lines(await open('2026-10-30T12:00:00Z', { timezone: 'UTC' }));
    check('during the PTR the panel shows it running, with its time left', during.open.length === 1 && during.open[0].includes('Season 16 PTR (3.3.0, PC only)')
      && during.open[0].includes('Running now, ends in 4 d 6 h') && during.past.length === 0, JSON.stringify(during));
    const after = await lines(await open('2026-11-04T00:00:00Z', { timezone: 'UTC' }));
    check('after the PTR the panel has no window, countdown or status line for it', after.open.length === 0
      && !/Starts in|Running now|Ended|ended/.test(after.outside), JSON.stringify(after));
    check('the ended PTR stays on record under Past seasons, with its dates and announcement',
      JSON.stringify(after.past) === JSON.stringify(['Season 16 PTR (3.3.0, PC only) Oct 27, 2026 to Nov 3, 2026 · ended · announcement']), JSON.stringify(after.past));
  }

  // 5k. "Checked ..." counts calendar days in the viewer's zone: late in the evening of the check
  // date, when UTC is already on the next day, the cards still say today.
  {
    const checkedOn = JSON.parse(readFileSync(join(root, '..', 'data', 'events.json'), 'utf8')).checkedOn;
    const evening = new Date(Date.parse(`${checkedOn}T00:30:00Z`) + 86400000).toISOString(); // 6:30 PM CST on the check date
    const checked = (page) => page.eval("[...document.querySelectorAll('.event .checked')].map((e) => e.textContent).join('|')");
    const chicago = await checked(await open(evening, { timezone: 'America/Chicago', prefs: { zone: 'local' } }));
    check('the evening of the check date reads "Checked today" where it is still that date', chicago === 'Checked today|Checked today|Checked today', chicago);
    const tokyo = await checked(await open(evening, { timezone: 'Asia/Tokyo', prefs: { zone: 'local' } }));
    check('and "Checked 1 day ago" where the date has moved on', tokyo === 'Checked 1 day ago|Checked 1 day ago|Checked 1 day ago', tokyo);
  }

  // 5l. Season 16's two Helltides in reminders and calendar files: the base-game reminders a player
  //     already had fire on the hour only; the Nahantu or Skovos ones fire at :30 only when chosen;
  //     each is named by its track; each track exports its own events with its own UIDs.
  {
    const record = `(() => { const Real = window.Notification; window.__notes = [];
      class Spy extends Real { constructor(t, o) { super(t, o); window.__notes.push([t, o?.tag]); } }
      Object.defineProperty(Spy, 'permission', { get: () => Real.permission });
      Spy.requestPermission = (...a) => Real.requestPermission(...a);
      window.Notification = Spy; })();`;
    const toasts = (p) => p.eval("[...document.querySelectorAll('.toast strong')].map(t => t.textContent)");
    // A v0.7.9 preference: a 5-minute Helltide reminder, nothing for the second Helltide.
    const old = await open('2026-12-02T19:24:58Z', { timezone: 'UTC', prefs: { reminders: { helltide: [5] }, systemNotifications: true }, before: record });
    await sleep(3500);
    check('Season 16: a Helltide reminder saved before v0.8.0 does not fire for the Nahantu or Skovos Helltide', (await toasts(old)).length === 0, JSON.stringify(await toasts(old)));
    await advance(old, 30 * 60000);
    await old.waitFor("document.querySelector('.toast')", 5000).catch(() => {});
    check('Season 16: it fires for the base-game Helltide, named so', JSON.stringify(await toasts(old)) === '["Base-game Helltide begins in 5 min"]', JSON.stringify(await toasts(old)));
    const oldNotes = await old.eval('window.__notes');
    check('Season 16: its system notification keeps the id it had before v0.8.0', oldNotes.length === 1 && oldNotes[0][1] === `helltide:${Date.parse('2026-12-02T20:00:00Z')}:5`, JSON.stringify(oldNotes));
    await old.close();
    const both = await open('2026-12-02T19:24:58Z', { timezone: 'UTC', prefs: { reminders: { helltide: [5], helltideExpansion: [5] }, systemNotifications: true }, before: record });
    await both.waitFor("document.querySelector('.toast')", 6000).catch(() => {});
    check('Season 16: chosen, a Nahantu or Skovos reminder fires at :25, named by its track', JSON.stringify(await toasts(both)) === '["Nahantu or Skovos Helltide begins in 5 min"]', JSON.stringify(await toasts(both)));
    const bothNotes = await both.eval('window.__notes');
    check('Season 16: its notification id names the track, so it never replaces a base-game one', bothNotes.length === 1
      && bothNotes[0][1] === `helltide:expansion:${Date.parse('2026-12-02T19:30:00Z')}:5`, JSON.stringify(bothNotes));
    await sleep(1500);
    check('Season 16: no duplicate', (await toasts(both)).length === 1);
    await both.close();

    const catchFiles = `(() => { window.__files = []; const make = URL.createObjectURL; URL.createObjectURL = (b) => { window.__blob = b; return make(b); };
      const click = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () {
        if (this.download) { window.__files.push({ name: this.download, blob: window.__blob }); return; } return click.call(this); }; })();`;
    const lastFile = "(() => { const f = window.__files.at(-1); return f ? f.blob.text().then(text => ({ name: f.name, text })) : null; })()";
    const cal = await open('2026-12-03T02:52:00Z', { timezone: 'UTC', prefs: { reminders: { helltide: [10], helltideExpansion: [5] } }, before: catchFiles });
    await cal.eval(`document.querySelector('.tl-picks [data-pick="helltide"]').click()`);
    await cal.eval("document.querySelector('.tl-calendar').click()");
    const ht = await cal.eval(lastFile);
    const H3 = Date.parse('2026-12-03T03:00:00Z');
    const vevents = (ht?.text ?? '').split('BEGIN:VEVENT').slice(1);
    const baseEv = vevents.find((v) => v.includes(`UID:helltide-${H3}@d4-tracker`)) ?? '';
    const xEv = vevents.find((v) => v.includes(`UID:helltide-expansion-${H3 + 1800000}@d4-tracker`)) ?? '';
    check('Season 16: Add to calendar with Helltide picked exports both tracks: six hours hold six base-game and six Nahantu or Skovos Helltides', ht?.name === 'd4-helltide.ics' && vevents.length === 12, `${ht?.name} ${vevents.length}`);
    check('Season 16: a base-game Helltide keeps its old UID, runs 55 minutes, names its track and predicted region, with its own reminder',
      /DTSTART:20261203T030000Z\r\nDTEND:20261203T035500Z/.test(baseEv) && baseEv.includes('SUMMARY:Diablo IV: Base-game Helltide')
      && baseEv.includes('DESCRIPTION:Predicted: Hawezar') && baseEv.includes('TRIGGER:-PT10M'), baseEv.slice(0, 400));
    check('Season 16: a Nahantu or Skovos Helltide has its own UID, runs 55 minutes from :30, names its track, no region, with its own reminder',
      /DTSTART:20261203T033000Z\r\nDTEND:20261203T042500Z/.test(xEv) && xEv.includes('SUMMARY:Diablo IV: Nahantu or Skovos Helltide')
      && !xEv.includes('Predicted') && xEv.includes('TRIGGER:-PT5M'), xEv.slice(0, 400));
    await cal.eval(`document.querySelector('.tl-picks [data-pick="worldBoss"]').click()`);
    await cal.eval("document.querySelector('.tl-calendar').click()");
    const wbFile = await cal.eval(lastFile);
    check('Season 16: a World Boss calendar file names each spawn\'s predicted boss', /DTSTART:20261203T030000Z[\s\S]*?DESCRIPTION:Predicted: Azmodan/.test(wbFile?.text ?? ''), (wbFile?.text ?? '').slice(0, 500));
    await cal.close();
  }

  // Streamer Mode: a preview taller than its box, with scroll bars that take width and ones that do not.
  for (const [width, height, mobile] of [[1280, 900, false], [390, 560, false], [390, 560, true]]) {
    const page = await open('2026-12-20T18:07:31Z', { timezone: 'America/Chicago', width, height, mobile });
    const fault = await previewCheck(page, { many: 'all-events,next-events,helltide,helltide-expansion,world-boss,legion', few: 'world-boss', bars: !mobile }).then(() => '', (e) => e.message);
    check(`Streamer Mode at ${width} x ${height}${mobile ? ' on a phone' : ''}: a tall preview scrolls up and down and never sideways`, fault === '' && page.problems.length === 0, `${fault} ${JSON.stringify(page.problems)}`);
    await page.close();
  }

  // 6. Opened straight from disk (file://), with no web server.
  {
    const page = await chrome.newPage();
    await page.viewport(1440, 900);
    await page.goto(pathToFileURL(join(root, 'index.html')).href);
    await page.waitFor("document.querySelector('.event .big') && document.querySelector('.event .big').textContent !== '--:--'", 5000).catch(() => {});
    // The Helltide card's countdown on show: its one headline, or (Season 16) its first track row.
    const big = await page.eval(`[...document.querySelectorAll('.event[data-kind="helltide"] .big, .event[data-kind="helltide"] .track-big')].find((e) => e.checkVisibility())?.textContent ?? ''`);
    check('runs from file:// with no server', /^\d+:\d\d(:\d\d)?$/.test(big), big);
    check('file:// page has no errors', page.problems.length === 0, JSON.stringify(page.problems));
    const web = page.requests.filter((u) => /^https?:/.test(u));
    check('file:// page makes no network requests', web.length === 0, JSON.stringify(web));
    await page.eval("document.getElementById('settings-open').click()");
    const data = await page.eval("document.getElementById('settings').textContent");
    check('settings explain the clock check needs a server', data.includes('needs the page to come from a web server'), data.slice(-300));
    await page.eval("document.getElementById('settings').close(); document.querySelector('#news summary').click()");
    await page.waitFor(`${text('#news .news-note')}.includes('radmagelabs.com/d4/')`).catch(() => {});
    check('opened from disk, Latest news points to radmagelabs.com/d4/ and Blizzard News', (await page.eval(text('#news .news-note'))) === 'Headlines load at radmagelabs.com/d4/. Here, read the news on Blizzard News.', await page.eval(text('#news .news-note')));
    check('and still makes no network requests', page.requests.filter((u) => /^https?:/.test(u)).length === 0, JSON.stringify(page.requests.filter((u) => /^https?:/.test(u))));
  }

  // 7. Phone width: no sideways scrolling; the scalable overview and regional atlas stay usable.
  {
    // A first visit: no sightings left over from the earlier checks in this browser.
    const page = await open('2026-10-24T15:00:00Z', { width: 390, height: 844, mobile: true, before: "localStorage.removeItem('d4-tracker:v1:observations')" });
    const overflow = await page.eval('document.documentElement.scrollWidth - innerWidth');
    check('no horizontal scroll at 390 px', overflow <= 0, `overflow ${overflow}px`);
    const footer = await page.eval(`[...document.querySelectorAll('.footer-links a, .footer-links button')].map((e) => { const r = e.getBoundingClientRect(); return [e.textContent, Math.round(r.height), Math.round(r.left), Math.round(r.right)]; })`);
    check('on a phone the footer\'s project links fit the width and are at least 24 px tall', footer.length === 6
      && footer.every(([, height, left, right]) => height >= 24 && left >= 0 && right <= 390), JSON.stringify(footer));
    const vb = await page.eval("document.querySelector('.map-svg').getAttribute('viewBox')");
    check('phone radar uses the scalable overview', vb === '0 0 760 476', vb);
    await openPlaces(page, 'Fractured Peaks');
    const phonePanel = await page.eval(`(() => { const p = document.querySelector('.map-info'); return { shown: !p.hidden, places: p.querySelectorAll('.atlas-location-list li').length,
      overflow: document.documentElement.scrollWidth - innerWidth }; })()`);
    check('phone can open a region\'s panel with its places, without sideways scrolling', phonePanel.shown && phonePanel.places >= 3 && phonePanel.overflow <= 0, JSON.stringify(phonePanel));
    check('the overview stays on screen under the panel', await page.eval("document.querySelector('.atlas-overview') !== null"));
    check('no layer, confidence, realm or placement controls remain', await page.eval(`!document.querySelector('.layers, .conf-filter, .regional-art, .chest-section select, .radar-more')
      && ![...document.querySelectorAll('#map-panel button')].some((b) => /Place on map|Move pin|Add one on the map/.test(b.textContent))`));
    if (shots) await page.screenshot(join(shots, 'phone.png'), true);
  }

  // 8. v0.4: what was seen, the World Boss double spawn, Helltide regions and chest spots.

  // 8a. Every fourth World Boss brings a second one in an expansion region (11:00 UTC on the 24th is one).
  {
    const page = await open('2026-10-24T09:00:00Z', { timezone: 'UTC', before: "localStorage.removeItem('d4-tracker:v1:observations')" });
    const also = await page.eval(row('worldBoss', 'Also'));
    // Shown, not just present in the page: the line is hidden on ordinary spawns.
    const alsoShown = await page.eval(`(() => { const dt = [...document.querySelectorAll('.event[data-kind="worldBoss"] .facts dt')].find(d => d.textContent === 'Also');
      return !!dt && dt.offsetParent !== null && dt.nextElementSibling.offsetParent !== null; })()`);
    check('a double-spawn World Boss says a second one comes, as Inferred', alsoShown && also.includes('a second World Boss in an expansion region') && also.includes('Inferred'), also);
    check('the timeline marks the double spawn', (await page.eval(text('#timeline-panel'))).includes('World Boss spawns (two)'));
    const plain = await open('2026-10-24T05:00:00Z', { timezone: 'UTC', before: "localStorage.removeItem('d4-tracker:v1:observations')" });
    check('an ordinary World Boss hides the Also line', await plain.eval(`[...document.querySelectorAll('.event[data-kind="worldBoss"] .facts dt')].find(d => d.textContent === 'Also').hidden`));
    if (shots) await page.screenshot(join(shots, 'v04-dashboard.png'), { height: 560 });
    await page.close();
    await plain.close();
  }

  // 8b. A boss logged for a spawn shows on the card as seen until that spawn is over, then on the Last line.
  {
    // Season 16, away from the shared sightings: the 23:30 spawn (predicted Ashava), the next at 03:00 (predicted Azmodan).
    const list = [{ id: 'wb1', event: 'worldBoss', at: '2026-12-02T23:30:00Z', timing: 'start', boss: 'Avarice', place: 'Caen Adar', region: 'scosglen', recordedAt: '2026-12-02T22:35:00Z' }];
    const page = await open('2026-12-02T22:50:00Z', { timezone: 'UTC', before: seed(list) });
    const boss = await page.eval(row('worldBoss', 'Boss'));
    check('a boss you logged for this spawn shows as seen', boss.startsWith('Avarice') && boss.includes('seen in game'), boss);
    check('its arena shows as seen', (await page.eval(row('worldBoss', 'Location'))).startsWith('Caen Adar'));
    await advance(page, 45 * 60000);
    await page.waitFor(`${row('worldBoss', 'Boss')}.includes('predicted')`, 4000).catch(() => {});
    // Avarice where the order said Ashava moves it to the nearer Avarice: the next spawn is Ashava, not Azmodan.
    const next = await page.eval(row('worldBoss', 'Boss'));
    check('after the spawn the next one is predicted from the boss you saw', next === 'Ashava · predicted', next);
    check('the Last line keeps what was seen', (await page.eval(row('worldBoss', 'Last'))).includes('Avarice, Caen Adar, Scosglen (seen)'), await page.eval(row('worldBoss', 'Last')));
    await page.close();
    const told = await open('2026-12-02T22:50:00Z', { timezone: 'UTC', before: seed([{ ...list[0], id: 'wb2', provenance: 'reported' }]) });
    const reported = await told.eval(row('worldBoss', 'Boss'));
    // Not checked in game, so it neither shows as seen nor moves the order: 23:30 stays Ashava.
    check('a secondhand report is never shown as seen and does not move the prediction', reported === 'Ashava · predicted', reported);
    const title = await told.eval(`([...document.querySelectorAll('.event[data-kind="worldBoss"] .facts dt')].find(d => d.textContent === 'Boss')?.nextElementSibling?.title ?? '')`);
    check('the report is kept in the prediction\'s note', title.includes('Reported to you, not checked in game: Avarice'), title);
    await told.close();
  }

  // 8c. Marking the Helltide region: on the card and the atlas until that Helltide ends.
  {
    const page = await open('2026-10-24T15:10:00Z', { timezone: 'UTC', before: "localStorage.removeItem('d4-tracker:v1:observations')" });
    await page.eval(`document.querySelector('.event[data-kind="helltide"] .log-link').click()`);
    check('the Helltide card opens the form as already running', (await page.eval("document.getElementById('sight-event').value + '/' + document.getElementById('sight-timing').value")) === 'helltide/during');
    await page.eval(`(() => { const r = document.getElementById('sight-region'); r.value = 'hawezar'; document.querySelector('#sighting-dialog form').requestSubmit(); })()`);
    await sleep(300);
    check('the region you marked shows on the Helltide card as seen', (await page.eval(row('helltide', 'Region'))).startsWith('Hawezar · seen in game'), await page.eval(row('helltide', 'Region')));
    check('the radar lights that region', (await litRegions(page)) === 'hawezar:seen', await litRegions(page));
    await advance(page, 50 * 60000);
    await page.waitFor(`!${row('helltide', 'Region')}.startsWith('Hawezar')`, 4000).catch(() => {});
    check('the mark expires when the Helltide ends', !(await page.eval(row('helltide', 'Region'))).startsWith('Hawezar'), await page.eval(row('helltide', 'Region')));
    check('and the radar light goes out with it', (await litRegions(page)) === '', await litRegions(page));
    await page.close();
  }

  // 8d. Chest spots in a region's panel: listed, marked active, expiring when the chests move.
  {
    const spot = { id: 'ch1', event: 'helltideChest', at: '2026-10-23T12:00:00Z', timing: 'none', region: 'fractured_peaks', place: 'Sarkova Pass, by the cellar', chest: 'mystery', recordedAt: '2026-10-23T12:00:00Z' };
    const page = await open('2026-10-24T15:10:00Z', { timezone: 'UTC', before: seed([spot]) });
    check('the radar overview stays free of chest counts', !(await page.eval(text('.atlas-overview'))).includes('chest spot'));
    await openPlaces(page, 'Fractured Peaks');
    const chestRow = `([...document.querySelectorAll('.chest-list li')].find(li => li.textContent.includes('Sarkova Pass'))?.textContent ?? '')`;
    check('a spot you logged is listed in its region, not verified now', (await page.eval(chestRow)).includes('Not verified now'), await page.eval(chestRow));
    check('a spot has no pin and no placement button: the drawing has no positions', (await page.eval("document.querySelectorAll('.pin').length")) === 0
      && (await page.eval(`[...document.querySelectorAll('.chest-list button')].map(b => b.textContent).join('|')`)) === 'Mark active now');
    await page.eval(`[...document.querySelectorAll('.chest-list li')].find(li => li.textContent.includes('Sarkova Pass')).querySelector('button.small').click()`);
    await sleep(200);
    check('Mark active now makes it active until the chests move at :30', /Active: you saw it at 3:1\d\s?PM, until about 3:30\s?PM/.test(await page.eval(chestRow)), await page.eval(chestRow));
    if (shots) await page.screenshot(join(shots, 'v04-atlas-chests.png'), true);
    await advance(page, 21 * 60000);
    await page.waitFor(`${chestRow}.includes('Not verified now')`, 4000).catch(() => {});
    check('a mark expires when the chests move, and says not verified, never inactive', (await page.eval(chestRow)).includes('Not verified now') && !(await page.eval(text('.map-info'))).toLowerCase().includes('inactive'));
    check('the chest pages make no outside requests', page.requests.every((u) => u.startsWith(origin) || u.startsWith('blob:') || u.startsWith('data:')));
    await page.close();
  }

  // 8e. Realms: the radar has no realm filter (a Seasonal or Eternal mark both show as active there).
  {
    const mark = { id: 'r1', event: 'helltideChest', at: '2026-10-24T15:05:00Z', timing: 'during', region: 'kehjistan', place: 'Gea Kul gate', chest: 'mystery', realm: 'seasonal', recordedAt: '2026-10-24T15:05:00Z' };
    const page = await open('2026-10-24T15:10:00Z', { timezone: 'UTC', prefs: { realm: 'eternal' }, before: seed([mark]) });
    await openPlaces(page, 'Kehjistan');
    check('a mark shows as active whatever realm the sightings form last used, with no realm selector on the radar',
      (await page.eval(text('.chest-list'))).includes('Active: you saw it') && !(await page.eval("!!document.querySelector('.chest-section select')")), await page.eval(text('.chest-list')));
    await page.close();
  }

  // 8g. Phone: a region's chest list and its buttons fit without sideways scrolling.
  {
    const spots = ['Amber Sands, by the cellar', 'Ragged Coastline, north of the waypoint, past the broken bridge'].map((place, i) =>
      ({ id: `ph${i}`, event: 'helltideChest', at: '2026-10-23T12:00:00Z', timing: 'none', region: 'kehjistan', place, chest: 'tortured-gift', recordedAt: '2026-10-23T12:00:00Z' }));
    const page = await open('2026-10-24T15:10:00Z', { width: 390, height: 844, mobile: true, before: seed(spots) });
    await openPlaces(page, 'Kehjistan');
    const overflow = await page.eval('document.documentElement.scrollWidth - innerWidth');
    check('a region with chest spots has no horizontal scroll at 390 px', overflow <= 0 && (await page.eval("document.querySelectorAll('.chest-list li').length")) === 2, `overflow ${overflow}px`);
    await page.close();
  }

  // 8f. A hostile import: markup stays text, bad records are refused, nothing is polluted.
  {
    const page = await open('2026-10-24T15:10:00Z', { timezone: 'UTC', before: "localStorage.removeItem('d4-tracker:v1:observations')" });
    const fixture = fileURLToPath(new URL('./fixtures/sightings-malicious.json', import.meta.url));
    await page.setFiles('#sightings-panel input[type=file]', [fixture]);
    await page.waitFor(`${text('#sightings-panel .status-line')}.startsWith('Imported')`, 4000).catch(() => {});
    const status = await page.eval(text('#sightings-panel .status-line'));
    check('a hostile file imports only its clean record and refuses the rest', status.startsWith('Imported 1, skipped 0 already here, 5 not readable'), status);
    await openPlaces(page, 'Kehjistan');
    await page.eval("document.querySelector('.sight-recent').open = true");
    check('markup in a record shows as text and runs nothing', await page.eval("document.title !== 'pwned' && !document.querySelector('img[src=x]') && document.querySelector('.chest-list').textContent.includes('<img src=x')"));
    check('nothing is polluted by the file', await page.eval('({}).polluted === undefined'));
    await page.close();
  }

  // 9. The event radar: lights only what is known, for its window, the same story as the cards.
  //    (October 24, before Season 16: one Helltide schedule, both kinds of region in it.)
  {
    const S = (id, rest) => ({ id, recordedAt: '2026-10-24T10:30:00Z', ...rest });
    const scene = [
      S('h1', { event: 'helltide', at: '2026-10-24T10:03:00Z', timing: 'during', region: 'hawezar' }),
      S('h2', { event: 'helltide', at: '2026-10-24T10:05:00Z', timing: 'during', region: 'nahantu' }),
      S('b1', { event: 'worldBoss', at: '2026-10-24T11:00:00Z', timing: 'start', boss: 'Ashava', place: 'Seared Basin', region: 'kehjistan' }),
      S('b2', { event: 'worldBoss', at: '2026-10-24T11:00:00Z', timing: 'start', boss: 'Avarice', place: 'The Cauldron', region: 'nahantu' }),
      S('l1', { event: 'legion', at: '2026-10-24T10:45:00Z', timing: 'start', place: 'Kor Dragan', region: 'fractured_peaks' }),
      S('r1', { event: 'worldBoss', at: '2026-10-24T11:00:00Z', timing: 'start', boss: 'Azmodan', region: 'scosglen', provenance: 'reported' }),
    ];

    const page = await open('2026-10-24T10:40:00Z', { timezone: 'UTC', before: seed(scene) });
    check('the radar lights both regions with a Helltide seen in them, solid', (await litRegions(page)) === 'hawezar:seen,nahantu:seen', await litRegions(page));
    check('both World Bosses and the Legion seen show on the map, pulsing this close', (await mapRows(page))
      === 'helltide:hawezar:seen,helltide:nahantu:seen,legion:fractured_peaks:seen:pulse,worldBoss:kehjistan:seen:pulse,worldBoss:nahantu:seen:pulse', await mapRows(page));
    const bossLine = await page.eval(`[...document.querySelectorAll('.radar-row.worldBoss')].find(t => t.dataset.region === 'kehjistan')?.textContent`);
    check('a World Boss seen shows its boss and time, marked solid', bossLine === '◆ Ashava 11:00 AM', bossLine);
    check('a reported region stays dark: no light and no line in Scosglen', !(await mapRows(page)).includes('scosglen') && !(await litRegions(page)).includes('scosglen'));
    const card = await page.eval(row('worldBoss', 'Location'));
    check('the World Boss card and the radar tell the same story', card.startsWith('Seared Basin, Kehjistan') && (await mapRows(page)).includes('worldBoss:kehjistan'), card);
    await selectRegion(page, 'kehjistan');
    const panel = await page.eval(text('.map-info'));
    check('selecting a region lists its events with time and how they are known', panel.includes('World Boss: Ashava, Kehjistan, 11:00 AM: seen in game'), panel);
    const ring = await page.eval("(() => { const g = document.querySelector('.atlas-region.kehjistan'); g.focus(); return getComputedStyle(g).outlineStyle; })()");
    check('a clicked region shows no focus rectangle', ring === 'none', ring);
    const keyboard = await page.eval("(() => { const g = document.querySelector('.atlas-region.dry_steppes'); g.focus({ focusVisible: true }); return `${g.matches(':focus-visible')}|${getComputedStyle(g).outlineStyle}|${getComputedStyle(g.querySelector('.region-land')).strokeWidth}`; })()");
    check('keyboard focus still shows, as the region\'s own outline', keyboard === 'true|none|3.5px', keyboard);
    check('each region says its events in words for screen readers', (await page.eval("document.querySelector('.atlas-region.fractured_peaks').getAttribute('aria-label')"))
      .includes('Legion: Kor Dragan, Fractured Peaks, 10:45 AM: seen in game'));
    await page.eval("document.querySelector('.radar-key .chip.worldBoss input').click()");
    check('turning World Bosses off removes their lines, and is remembered', !(await mapRows(page)).includes('worldBoss') && await page.eval("JSON.parse(localStorage.getItem('d4-tracker:v1:prefs')).radar.worldBoss === false"));
    if (shots) await page.screenshot(join(shots, 'radar.png'), { height: 1240 });
    await page.close();

    // The World Boss arena is not predicted: a predicted boss alone puts nothing on the map, and the
    // card points to the in-game map instead. (Fresh prefs: World Bosses were just switched off.)
    const ahead = await open('2026-10-24T17:40:00Z', { timezone: 'UTC', prefs: {}, before: "localStorage.removeItem('d4-tracker:v1:observations')" });
    check('no World Boss line on the map without a place for it', !(await mapRows(ahead)).includes('worldBoss'), await mapRows(ahead));
    const keys = await ahead.eval("[...document.querySelectorAll('.radar-basis .key')].map(k => k.textContent).join('|')");
    const bases = new Set((await mapRows(ahead)).split(',').filter(Boolean).map((r) => r.split(':')[2]));
    check('the key lists only what the drawing shows', keys === ['seen', 'predicted', 'possible'].filter((b) => bases.has(b)).map((b) => ({ seen: 'Seen in game', predicted: 'Predicted', possible: 'One of these' })[b]).join('|'), `${keys} / ${[...bases]}`);
    check('the World Boss switch waits until something of it can show', await ahead.eval("document.querySelector('.radar-key .chip.worldBoss').hidden"));
    check('the card hides the unknown arena', await ahead.eval(`[...document.querySelectorAll('.event[data-kind="worldBoss"] .facts dt')].find(d => d.textContent === 'Location').hidden`));
    await ahead.close();

    // The map hint: under the World Boss countdown from 60 minutes before, under the Legion's from 10,
    // gone at the start. Checked across each threshold and each start on a running clock.
    const hint = (p, kind) => p.eval(`(() => { const e = document.querySelector('.event[data-kind="${kind}"] .map-hint'); return e && e.checkVisibility() ? e.textContent : ''; })()`);
    const HINT = 'Check in-game map for exact location';
    const WB_HINT = 'Check in-game map for boss and location';
    const big = (p, kind) => p.eval(text(`.event[data-kind="${kind}"] .big`));
    const secs = (s) => s.split(':').map(Number).reduce((a, b) => a * 60 + b, 0);
    const wbEdge = await open('2026-10-24T16:59:57Z', { timezone: 'UTC', prefs: {}, before: "localStorage.removeItem('d4-tracker:v1:observations')" });
    check('no map hint with more than 60 minutes to the World Boss', (await hint(wbEdge, 'worldBoss')) === '', await hint(wbEdge, 'worldBoss'));
    await wbEdge.waitFor(`!!document.querySelector('.event[data-kind="worldBoss"] .map-hint')?.checkVisibility()`, 6000).catch(() => {});
    check('the World Boss map hint appears at 60 minutes: boss and location', (await hint(wbEdge, 'worldBoss')) === WB_HINT && secs(await big(wbEdge, 'worldBoss')) <= 3600, `${await hint(wbEdge, 'worldBoss')} ${await big(wbEdge, 'worldBoss')}`);
    check('the Helltide card never shows it', (await hint(wbEdge, 'helltide')) === '');
    await wbEdge.close();
    const wbStart = await open('2026-10-24T17:59:57Z', { timezone: 'UTC', prefs: {}, before: "localStorage.removeItem('d4-tracker:v1:observations')" });
    check('the World Boss hint stays up to the spawn', (await hint(wbStart, 'worldBoss')) === WB_HINT);
    await wbStart.waitFor(`!document.querySelector('.event[data-kind="worldBoss"] .map-hint')?.checkVisibility()`, 6000).catch(() => {});
    check('and goes at the spawn, as the countdown rolls over to the next one', (await hint(wbStart, 'worldBoss')) === '' && secs(await big(wbStart, 'worldBoss')) > 12500, await big(wbStart, 'worldBoss'));
    await wbStart.close();
    const lgEdge = await open('2026-10-24T19:44:57Z', { timezone: 'UTC', prefs: {}, before: "localStorage.removeItem('d4-tracker:v1:observations')" });
    check('no map hint with more than 10 minutes to the Legion', (await hint(lgEdge, 'legion')) === '', await hint(lgEdge, 'legion'));
    await lgEdge.waitFor(`!!document.querySelector('.event[data-kind="legion"] .map-hint')?.checkVisibility()`, 6000).catch(() => {});
    check('the Legion map hint appears at 10 minutes: exact location', (await hint(lgEdge, 'legion')) === HINT && secs(await big(lgEdge, 'legion')) <= 600, await big(lgEdge, 'legion'));
    await lgEdge.close();
    const lgStart = await open('2026-10-24T19:54:57Z', { timezone: 'UTC', width: 390, height: 844, mobile: true, prefs: {}, before: "localStorage.removeItem('d4-tracker:v1:observations')" });
    const hintBox = await lgStart.eval(`(() => { const e = document.querySelector('.event[data-kind="legion"] .map-hint'); const r = e.getBoundingClientRect(); return { h: r.height, line: parseFloat(getComputedStyle(e).lineHeight) || 18, right: r.right }; })()`);
    check('on a phone the hint is one line and the page does not scroll sideways', (await hint(lgStart, 'legion')) === HINT && hintBox.h <= hintBox.line * 1.4
      && (await lgStart.eval('document.documentElement.scrollWidth - innerWidth')) <= 0, JSON.stringify(hintBox));
    await lgStart.waitFor(`!document.querySelector('.event[data-kind="legion"] .map-hint')?.checkVisibility()`, 6000).catch(() => {});
    check('the Legion hint goes at the start; the next Legion is 25 minutes off', (await hint(lgStart, 'legion')) === '' && secs(await big(lgStart, 'legion')) > 1400, await big(lgStart, 'legion'));
    await lgStart.close();
    const compactHint = await open('2026-10-24T19:50:00Z', { timezone: 'UTC', prefs: { compact: true } });
    check('compact view keeps to the countdowns: no map hint there', (await hint(compactHint, 'legion')) === '');
    await compactHint.close();

    // Legion candidates: the next Legion's group on the card, switching at its start; on the map, its regions as one of these.
    const cands = (p) => p.eval(`[...document.querySelectorAll('.event[data-kind="legion"] details.candidates li')].map(li => li.textContent).join(' | ')`);
    const lgNext = await open('2026-10-24T19:54:57Z', { timezone: 'UTC', prefs: {}, before: "localStorage.removeItem('d4-tracker:v1:observations')" });
    check('the Legion card lists the four possible sites of the next Legion (group B at 19:55)', (await cands(lgNext)) === "Haunted Wreckage, Hawezar | Crusader's Monument, Hawezar | Norgoi Vigil, Dry Steppes | Temple of Rot, Dry Steppes", await cands(lgNext));
    const groupRows = (await mapRows(lgNext)).split(',').filter((r) => r.startsWith('legion:')).join(',');
    check('the group\'s regions show on the map as one of these, never one site as seen or predicted', groupRows === 'legion:dry_steppes:possible,legion:hawezar:possible', groupRows);
    const groupLine = await lgNext.eval(`[...document.querySelectorAll('.radar-row.legion')].find(t => t.dataset.region === 'hawezar')?.textContent`);
    check('each says it is one of two regions', groupLine === '◇ Legion 7:55 PM · 1 of 2 regions', groupLine);
    await lgNext.waitFor(`[...document.querySelectorAll('.event[data-kind="legion"] details.candidates li')][0]?.textContent === 'Kor Dragan, Fractured Peaks'`, 6000).catch(() => {});
    check('at its start the card moves on to the next Legion and its group (A, 20:20)', (await cands(lgNext)) === "Kor Dragan, Fractured Peaks | Carrowcrest Ruins, Scosglen | Dilapidated Aqueducts, Kehjistan | Alcarnus, Kehjistan", await cands(lgNext));
    await lgNext.close();
    const lgSeen = await open('2026-10-24T19:50:00Z', { timezone: 'UTC', prefs: {}, before: seed([S('lg1', { event: 'legion', at: '2026-10-24T19:55:00Z', timing: 'start', place: 'Haunted Wreckage', region: 'hawezar' })]) });
    check('with a Legion seen in game, the key adds Seen in game', (await lgSeen.eval("[...document.querySelectorAll('.radar-basis .key')].map(k => k.textContent).join('|')")).startsWith('Seen in game'));
    check('a Legion site seen in game shows on the card in place of the candidates', (await lgSeen.eval(row('legion', 'Location'))) === 'Haunted Wreckage, Hawezar · seen in game', await lgSeen.eval(row('legion', 'Location')));
    const seenRows = (await mapRows(lgSeen)).split(',').filter((r) => r.startsWith('legion:')).join(',');
    check('and on the map in its region, solid, in place of the group\'s possible regions', seenRows === 'legion:hawezar:seen:pulse', seenRows);
    await lgSeen.close();
    const lgBoth = await open('2026-10-24T20:15:00Z', { timezone: 'UTC', prefs: {}, before: seed([S('lg2', { event: 'legion', at: '2026-10-24T20:20:00Z', timing: 'start', place: 'Chakhir', region: 'nahantu' })]) });
    const bothSummary = await lgBoth.eval(text('.event[data-kind="legion"] details.candidates summary'));
    check('an expansion Legion seen at the same time keeps the base-game candidates and shows beside them', bothSummary === '4 candidates · predicted · also Chakhir, Nahantu (seen)', bothSummary);
    const bothRows = (await mapRows(lgBoth)).split(',').filter((r) => r.startsWith('legion:')).join(',');
    check('and on the map: its own line in Nahantu, solid, and the base-game group still one of these', bothRows
      === 'legion:fractured_peaks:possible,legion:kehjistan:possible,legion:nahantu:seen:pulse,legion:scosglen:possible', bothRows);
    check('before the expansion order\'s pin, no expansion site is predicted', (await lgBoth.eval("document.querySelector('.event[data-kind=\"legion\"] .candidates-expansion').hidden")) === true);
    await lgBoth.close();

    // The expansion Legion's predicted site: inside the folded candidates, apart from them, labeled Predicted.
    const xLine = '.event[data-kind="legion"] details.candidates .candidates-expansion';
    const lgX = await open('2026-10-25T00:25:00Z', { timezone: 'UTC', prefs: {}, before: "localStorage.removeItem('d4-tracker:v1:observations')" });
    const xBox = await lgX.eval(`(() => { const d = document.querySelector('.event[data-kind="legion"] details.candidates'); const x = d.querySelector('.candidates-expansion');
      const folded = x.checkVisibility(); d.open = true; const r = { summary: d.querySelector('summary').textContent, folded, opened: x.checkVisibility(), text: [...x.children].map(p => p.textContent).join(' | '),
        inList: !!x.closest('ul'), items: d.querySelectorAll('li').length }; d.open = false; return r; })()`);
    check('the summary counts six candidates, four base-game and two expansion', xBox.summary === '6 candidates · predicted', JSON.stringify(xBox));
    check('the predicted expansion site is folded away with the candidates', xBox.folded === false && xBox.opened === true, JSON.stringify(xBox));
    check('it is its own line after the four candidates, not one of them', !xBox.inList && xBox.items === 4, JSON.stringify(xBox));
    check('Cosmic Archives (00:30 UTC) shows as Predicted with its visibility caveat, then the group\'s other expansion site',
      xBox.text === 'Expansion: Cosmic Archives, Skovos · Predicted · shows once its stronghold is cleared | Expansion: Siege of Chakhir Ruins, Nahantu', xBox.text);
    const xMap = await lgX.eval(`[...document.querySelectorAll('.radar-row.legion')].find(t => t.dataset.region === 'skovos')?.textContent`);
    check('the predicted expansion site shows on the map in its region, labeled Predicted', xMap === '◇ Cosmic Archives 12:30 AM · Predicted', xMap);
    const xTrust = await lgX.eval(text('.event[data-kind="legion"] .trust'));
    check('and adds no badge to the Legion card\'s trust row', !xTrust.includes('Expansion'), xTrust);
    const xAbout = await lgX.eval(text('.event[data-kind="legion"] details.about'));
    check('About this card explains the expansion order, labeled Predicted', /Expansion Legion: Predicted/.test(xAbout) && xAbout.includes('repeating every 100 minutes'), xAbout.slice(0, 400));
    const xLater = await lgX.eval(`[...document.querySelectorAll('.event[data-kind="legion"] details.later-predictions li')].map(li => li.textContent).join(' | ')`);
    check('later Legions list their expansion site after the group\'s regions', xLater.includes('6 candidates: Hawezar, Dry Steppes; also Pirate Invasion, Skovos')
      && xLater.includes('6 candidates: Fractured Peaks, Scosglen, Kehjistan; also Siege of Chakhir Ruins, Nahantu'), xLater);
    const xRows = await lgX.eval(`[...document.querySelectorAll('#timeline-panel li')].map(li => li.dataset.kind + ':' + li.children[1].textContent)`);
    const xLegionRows = xRows.filter((r) => r.startsWith('legion:')).slice(0, 3).join(' | ');
    check('Coming up notes each Legion start\'s predicted expansion region, compactly, without "predicted"', xLegionRows
      === 'legion:Legion starts (also Skovos) | legion:Legion starts (also Skovos) | legion:Legion starts (also Nahantu)', xLegionRows);
    check('and adds nothing to the other events\' rows', xRows.filter((r) => !r.startsWith('legion:')).every((r) => !r.includes('(also ')), JSON.stringify(xRows));
    // A Coming up note may move to the next line (how much fits depends on the system's fonts), but
    // only whole: never split across lines, on a desktop or on a phone.
    const split = `[...document.querySelectorAll('#timeline-panel .tl-note')].filter(n => n.getClientRects().length !== 1).map(n => n.textContent)`;
    const deskNotes = await lgX.eval("document.querySelectorAll('#timeline-panel .tl-note').length");
    check('on a desktop no expansion note is split across lines', deskNotes > 0 && (await lgX.eval(split)).length === 0, `${deskNotes} notes; split ${JSON.stringify(await lgX.eval(split))}`);
    const xPhone = await open('2026-10-25T00:25:00Z', { timezone: 'UTC', width: 390, height: 844, mobile: true, prefs: {}, before: "localStorage.removeItem('d4-tracker:v1:observations')" });
    const phoneNotes = await xPhone.eval("document.querySelectorAll('#timeline-panel .tl-note').length");
    check('on a 390 px phone no expansion note is split across lines', phoneNotes > 0 && (await xPhone.eval(split)).length === 0, `${phoneNotes} notes; split ${JSON.stringify(await xPhone.eval(split))}`);
    // A double spawn's second boss is in Nahantu or Skovos: on a phone the strip says so.
    const xStrip = await xPhone.eval("document.querySelector('.strip-row[data-kind=\"worldBoss\"] .strip-where')?.textContent ?? ''");
    check('on a phone the strip names the second boss\'s possible regions at a double spawn', xStrip === 'second boss in Nahantu or Skovos', xStrip);
    await xPhone.close();
    const spanOf = () => lgX.eval(`(() => { const li = [...document.querySelectorAll('#timeline-panel li')]; const s = document.querySelector('.tl-hours');
      return { hours: s.value, offered: [...s.options].map(o => o.textContent).join('/'), rows: li.length, lastIn: Number(li.at(-1).dataset.start) - Date.now() }; })()`);
    const span = await spanOf();
    check('Coming up covers the next 6 hours by default, with 6 to 24 offered', span.hours === '6' && span.offered === '6 hours/12 hours/18 hours/24 hours'
      && span.rows > 10 && span.lastIn > 5 * 3600000 && span.lastIn <= 6 * 3600000 + 1000, JSON.stringify(span));
    const setHours = (n) => lgX.eval(`(() => { const s = document.querySelector('.tl-hours'); s.value = '${n}'; s.dispatchEvent(new Event('change')); })()`);
    await setHours(12);
    const twelve = await spanOf();
    check('choosing 12 hours lists twelve hours of starts', twelve.hours === '12' && twelve.lastIn > 11 * 3600000 && twelve.lastIn <= 12 * 3600000 + 1000, JSON.stringify(twelve));
    await setHours(6);
    // One event picked: only its starts, each with its prediction on a line of its own; the World Boss looks a day ahead.
    const picks = () => lgX.eval(`[...document.querySelectorAll('.tl-picks button')].map(b => b.textContent + (b.getAttribute('aria-pressed') === 'true' ? '*' : '')).join(',')`);
    const pickRows = () => lgX.eval(`[...document.querySelectorAll('#timeline-panel li')].map(li => li.dataset.kind + ':' + (li.querySelector('.tl-detail')?.textContent ?? ''))`);
    check('Coming up offers All, Starred (a star), Helltide, World Boss and Legion, with All picked', (await picks()) === 'All*,★,Helltide,World Boss,Legion', await picks());
    await lgX.eval(`document.querySelector('.tl-picks [data-pick="worldBoss"]').click()`);
    const wbRows = await pickRows();
    const wbSpan = await spanOf();
    // Before the Season 16 pin no boss is predicted: the spawns are listed plainly.
    check('World Boss picked: its 7 spawns in the next 24 hours by default', wbSpan.hours === '24' && wbRows.length === 7
      && wbRows.every((r) => r.startsWith('worldBoss:')), `${JSON.stringify(wbSpan)} ${JSON.stringify(wbRows)}`);
    check('the World Boss offers up to 72 hours', wbSpan.offered === '6 hours/12 hours/24 hours/48 hours/72 hours', wbSpan.offered);
    await setHours(72);
    check('72 hours of World Bosses is 21 spawns, and each pick keeps its own choice', (await pickRows()).length === 21
      && JSON.stringify(await lgX.eval(`JSON.parse(localStorage.getItem('d4-tracker:v1:prefs')).comingUpHours`)) === '{"all":6,"starred":6,"helltide":6,"worldBoss":72,"legion":6}');
    await setHours(24);
    await lgX.eval(`document.querySelector('.tl-picks [data-pick="helltide"]').click()`);
    const htRows = await pickRows();
    check('Helltide picked: each hour, with no region before the Season 16 pin', htRows.length === 6 && htRows.every((r) => r === 'helltide:'), JSON.stringify(htRows));
    check('the pick is kept in the settings', (await lgX.eval(`JSON.parse(localStorage.getItem('d4-tracker:v1:prefs')).comingUp`)) === 'helltide');
    await lgX.eval(`document.querySelector('.tl-picks [data-pick="all"]').click()`);
    check('All shows every event again', (await picks()).startsWith('All*') && new Set((await pickRows()).map((r) => r.split(':')[0])).size === 3);
    await advance(lgX, 5 * 60000 + 1000);
    await lgX.waitFor(`document.querySelector('${xLine}')?.textContent.startsWith('Expansion: Pirate Invasion')`, 6000).catch(() => {});
    check('at its start the card moves on to the next expansion site (Pirate Invasion, 00:55), without a caveat',
      (await lgX.eval(`document.querySelector('${xLine}').firstChild.textContent`)) === 'Expansion: Pirate Invasion, Skovos · Predicted', await lgX.eval(`document.querySelector('${xLine}').textContent`));
    check('then group B\'s other expansion site, Of Souls and Spirits', (await lgX.eval(`document.querySelector('${xLine}').lastChild.textContent`)) === 'Expansion: Of Souls and Spirits, Nahantu',
      await lgX.eval(`document.querySelector('${xLine}').textContent`));
    await lgX.close();
    const lgXSeen = await open('2026-10-24T23:35:00Z', { timezone: 'UTC', prefs: {}, before: seed([S('lg3', { event: 'legion', at: '2026-10-24T23:40:00Z', timing: 'start', place: 'Siege of Chakhir Ruins', region: 'nahantu' })]) });
    const xSeenSummary = await lgXSeen.eval(text('.event[data-kind="legion"] details.candidates summary'));
    check('an expansion Legion seen in game replaces the predicted one', xSeenSummary === '4 candidates · predicted · also Siege of Chakhir Ruins, Nahantu (seen)'
      && (await lgXSeen.eval(`document.querySelector('${xLine}').hidden`)) === true, xSeenSummary);
    await lgXSeen.close();

    // Lead-up windows and expiry: 40 minutes before the World Boss nothing shows; the Legion 25 minutes out does not either.
    const early = await open('2026-10-24T10:20:00Z', { timezone: 'UTC', before: seed(scene) });
    // (10:20 is itself a Legion start: its group's regions show; the spawns seen for 10:45 and 11:00 do not yet.)
    check('no spawn seen in game shows before its lead-up window', !/(legion|worldBoss):[a-z_]+:seen/.test(await mapRows(early)), await mapRows(early));
    await early.close();
    const longLead = await open('2026-10-24T10:05:00Z', { timezone: 'UTC', prefs: { radarLead: { worldBoss: 60, legion: 10 } }, before: seed(scene) });
    const longRows = (await mapRows(longLead)).split(',').filter((r) => r.startsWith('worldBoss:')).join(',');
    check('a longer lead-up shows the World Boss earlier, without a pulse until 30 minutes before', longRows === 'worldBoss:kehjistan:seen,worldBoss:nahantu:seen', longRows);
    await longLead.close();
    const after = await open('2026-10-24T11:11:00Z', { timezone: 'UTC', width: 390, height: 844, mobile: true, before: seed(scene) });
    // At 11:11 the 10:00 Helltide and the 11:00 spawn are over, and nothing is predicted before Season 16.
    check('everything seen goes out once its event is over', !/worldBoss|helltide/.test(await mapRows(after)) && (await litRegions(after)) === '', `${await mapRows(after)} / ${await litRegions(after)}`);
    await after.close();

    // Phone and compact.
    const phone = await open('2026-10-24T10:40:00Z', { timezone: 'UTC', width: 390, height: 844, mobile: true, before: seed(scene) });
    check('the radar fits a phone without sideways scrolling', (await phone.eval('document.documentElement.scrollWidth - innerWidth')) <= 0 && (await litRegions(phone)) === 'hawezar:seen,nahantu:seen');
    const phoneStrip = await stripText(phone);
    check('on a phone the strip names what the drawing lights: the Helltide, both World Bosses, the Legion',
      phoneStrip === 'helltide: Hawezar · Nahantu | worldBoss: Ashava, Kehjistan · Avarice, Nahantu | legion: Kor Dragan, Fractured Peaks', phoneStrip);
    await phone.eval("document.querySelector('.radar-key .chip.legion input').click()");
    check('switching an event off removes its strip row too', !(await stripText(phone)).includes('legion:'));
    if (shots) await phone.screenshot(join(shots, 'radar-phone.png'), true);
    await phone.close();
    const compact = await open('2026-10-24T10:40:00Z', { timezone: 'UTC', prefs: { compact: true }, before: seed(scene) });
    check('compact view keeps to the countdowns: the radar is hidden there', await compact.eval("getComputedStyle(document.getElementById('map-panel')).display === 'none' || document.getElementById('lower').offsetParent === null"));
    check('the radar makes no errors in compact view', compact.problems.length === 0, JSON.stringify(compact.problems));
    await compact.close();
  }
  // 8. Latest news: closed and silent until opened; then Blizzard's headlines through this site's
  //    own news.json (under /d4/, as radmagelabs.com passes it through), kept 15 minutes, remembered
  //    open or closed, and a plain link to Blizzard News wherever they cannot load. On their own
  //    address (localhost): pages left open above would otherwise follow the "open" setting too.
  {
    const host = origin.replace('127.0.0.1', 'localhost');
    const NEWS_KEY = 'd4-tracker:v1:news';
    const fresh = `localStorage.removeItem('${NEWS_KEY}');`;
    const items = "document.querySelectorAll('#news .news-list li').length";
    const note = text('#news .news-note');
    const shown = "getComputedStyle(document.getElementById('news')).display !== 'none'";
    newsMode = 'ok';
    newsRequests = 0;
    const a = await open('2026-10-25T15:00:00Z', { timezone: 'UTC', url: `${host}/d4/`, prefs: {}, before: fresh });
    await sleep(300);
    check('Latest news starts closed and asks for nothing', (await a.eval("document.getElementById('news').open")) === false && newsRequests === 0
      && (await a.eval(note)) === 'Opening this loads the newest Diablo IV headlines from Blizzard News.', `${newsRequests} ${await a.eval(note)}`);
    check('it is the bar above the cards', await a.eval("document.getElementById('news').nextElementSibling === document.getElementById('cards') && document.querySelector('#news summary').textContent === 'Latest newsfrom Blizzard News'"));
    await a.eval("document.querySelector('#news summary').click()");
    await a.waitFor(`${items} === 8`).catch(() => {});
    check('opened, it lists the eight newest headlines in two columns', (await a.eval(items)) === 8 && (await a.eval("document.querySelectorAll('#news .news-list').length")) === 2, String(await a.eval(items)));
    const first = await a.eval("document.querySelector('#news .news-list li').textContent");
    check('newest first, with its category and date', first === 'The 3.3.0 PTR: What You Need to KnowNewsOct 22', first);
    const links = await a.eval("[...document.querySelectorAll('#news a')].map(x => [x.href, x.target, x.rel].join(' '))");
    check('every news link goes to news.blizzard.com, in a new tab', links.length === 9 && links.every((l) => /^https:\/\/news\.blizzard\.com\/en-us\/\S+ _blank noopener noreferrer$/.test(l)), JSON.stringify(links));
    check('the note says where they came from and when', (await a.eval(note)) === 'Headlines from Blizzard News, checked at 3:00 PM. Open Blizzard News.', await a.eval(note));
    const asked = a.requests.filter((u) => u.includes('news.json'));
    check("one request, to this site's own news.json", newsRequests === 1 && asked.length === 1 && asked[0] === `${host}/d4/news.json`, JSON.stringify(asked));
    check('opening it is remembered', JSON.parse(await a.eval("localStorage.getItem('d4-tracker:v1:prefs')")).newsOpen === true);
    check('Latest news makes no errors', a.problems.length === 0, JSON.stringify(a.problems));
    if (shots) await a.screenshot(join(shots, 'news.png'));
    await a.viewport(390, 844, true);
    await sleep(200);
    check('news fits a phone', (await a.eval("[...document.querySelectorAll('#news *')].filter(n => n.getBoundingClientRect().right > innerWidth + 1).map(n => n.tagName)")).length === 0
      && (await a.eval('document.documentElement.scrollWidth - innerWidth')) <= 0);
    if (shots) await a.screenshot(join(shots, 'news-phone.png'));
    await a.close();

    // Five minutes later: open again from last time, from the kept copy, without asking.
    const b = await open('2026-10-25T15:05:00Z', { timezone: 'UTC', url: `${host}/d4/` });
    await b.waitFor(`${items} === 8`).catch(() => {});
    await sleep(300);
    check('left open, it opens again from the kept copy without asking', (await b.eval("document.getElementById('news').open")) && (await b.eval(items)) === 8 && newsRequests === 1, `${newsRequests}`);
    await b.eval("document.querySelector('#news summary').click()");
    await b.waitFor("JSON.parse(localStorage.getItem('d4-tracker:v1:prefs')).newsOpen === false").catch(() => {});
    check('closing it is remembered', JSON.parse(await b.eval("localStorage.getItem('d4-tracker:v1:prefs')")).newsOpen === false);
    await b.close();

    // Half an hour on, Blizzard does not answer: the kept headlines stay, saying when they are from.
    newsMode = 'down';
    const c = await open('2026-10-25T15:30:00Z', { timezone: 'UTC', url: `${host}/d4/`, prefs: { newsOpen: true } });
    await c.waitFor(`${note}.startsWith('Blizzard News could not')`).catch(() => {});
    check('when it cannot reach Blizzard, the kept headlines stay with when they were checked', (await c.eval(note)) === 'Blizzard News could not be reached just now; these headlines were checked at 3:00 PM. Open Blizzard News.'
      && (await c.eval(items)) === 8 && newsRequests === 2, `${newsRequests} ${await c.eval(note)}`);
    await c.close();
    const d = await open('2026-10-25T15:30:00Z', { timezone: 'UTC', url: `${host}/d4/`, prefs: { newsOpen: true }, before: fresh });
    await d.waitFor(`${note}.startsWith('News could not')`).catch(() => {});
    check('with nothing kept, it says so and the timers carry on', (await d.eval(note)) === 'News could not load right now. The timers are not affected. Read the news on Blizzard News.'
      && (await d.eval(items)) === 0 && /^\d+:\d\d(:\d\d)?$/.test(await d.eval(card('worldBoss', '.big'))), `${await d.eval(note)} ${await d.eval(card('worldBoss', '.big'))}`);
    await d.close();
    newsMode = 'gone';
    const e = await open('2026-10-25T15:30:00Z', { timezone: 'UTC', url: `${host}/d4/`, prefs: { newsOpen: true }, before: fresh });
    await e.waitFor(`${note}.startsWith('News could not')`).catch(() => {});
    check('Blizzard\'s own "not found" is a failure here, not a missing pass-through', (await e.eval(note)).startsWith('News could not load right now.'), await e.eval(note));
    await e.close();

    // GitHub Pages (/d4-tracker/) does not pass the list through: a link to radmagelabs.com/d4/ and Blizzard News.
    newsMode = 'ok';
    const asked0 = newsRequests;
    const f = await open('2026-10-25T15:30:00Z', { timezone: 'UTC', url: `${host}/d4-tracker/`, prefs: { newsOpen: true }, before: fresh });
    await f.waitFor(`${note}.startsWith('Headlines load at')`).catch(() => {});
    check('on GitHub Pages it points to radmagelabs.com/d4/ and Blizzard News', (await f.eval(note)) === 'Headlines load at radmagelabs.com/d4/. Here, read the news on Blizzard News.'
      && (await f.eval(items)) === 0, await f.eval(note));
    check('with just those two links', JSON.stringify(await f.eval("[...document.querySelectorAll('#news a')].map(x => x.href)")) === JSON.stringify(['https://radmagelabs.com/d4/', 'https://news.blizzard.com/en-us/diablo4']));
    check('and its one miss is that news.json', f.problems.length === 1 && /^HTTP 404 .*\/d4-tracker\/news\.json$/.test(f.problems[0]) && newsRequests === asked0, JSON.stringify(f.problems));
    await f.close();

    // Compact view and the pop-out keep to the countdowns: no bar, and nothing asked.
    for (const [label, path, prefs] of [['compact view', '/d4/', { compact: true, newsOpen: true }], ['the pop-out', '/d4/#compact', { newsOpen: true }]]) {
      const g = await open('2026-10-25T15:30:00Z', { timezone: 'UTC', url: host + path, prefs, before: fresh });
      await sleep(400);
      check(`${label} hides Latest news and asks for nothing`, !(await g.eval(shown)) && newsRequests === asked0, `${newsRequests}`);
      await g.eval('localStorage.clear()');
      await g.close();
    }
  }
} finally {
  await chrome.close();
  server.close();
}

console.log(`${passed} passed, ${failures.length} failed`);
for (const f of failures) console.log(`  FAIL ${f}`);
process.exit(failures.length ? 1 : 0);
