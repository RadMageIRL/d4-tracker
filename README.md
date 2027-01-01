# Diablo IV Tracker

Helltide, World Boss and Legion countdowns for Diablo IV, in your own time zone, sized for a second
monitor. It is one static page: no account, no backend, no ads, no tracking, and it makes no
requests to any other site (its Content-Security-Policy blocks them). The one thing it fetches is
Latest news, and only once you open it, from its own address. [Streamer Mode](#streamer-mode) makes
overlays of its timers for OBS. Every timer is calculated in your browser from rules kept in this repository; it does not depend on any other tracker.

Live at https://radmagelabs.com/d4/

![Diablo IV Tracker v0.9.0 at 8:21 PM UTC on a first visit: Streamer Mode beside the version at the top; the Latest news bar from Blizzard News, closed, above the cards; the Helltide card with a row for each Season 16 Helltide, the base-game one with 33:47 left, ending at 8:55 PM, its region Kehjistan predicted, and the Nahantu or Skovos one with 3:47 left, ending at 8:25 PM; the World Boss in 8:47, Wandering Death predicted, and the next Legion in 3:47 with its six candidate sites folded, both with a line to check the in-game map and a Mark done link for the last one; the World Boss and Legion cards marked Interval and Start time: Confirmed and the Helltide card Inferred (for its Nahantu or Skovos row), each Checked today; the Sanctuary Event Radar with its status strip for both Helltides, the World Boss and the Legion, Kehjistan outlined as the predicted base-game Helltide and Nahantu and Skovos dotted as one of these for the other Helltide; six hours of Coming up with both Helltides named, each every hour; the sightings log with the shared start-time checks; the Season 16 panel, Season of Tyrael's Gambit, 30 days in; and the footer, ending with Source on GitHub, Streamer Mode, Share, Feedback and Buy me a coffee](screenshots/dashboard.png)

## What it shows

- **Helltide.** Season 16 has two Helltides, and the card has a row for each: the base-game
  Helltide, on the hour for 55 minutes, every hour, and the Nahantu or Skovos Helltide, from :30
  for 55 minutes, every hour too. Each row has its own
  countdown and progress bar, with the end time while it runs or the next start (dimmed) while it
  does not, and the base-game row shows its predicted region. The card breathes while a Helltide is
  on. Mark the region a Helltide is in and the card and the radar show it as seen until that
  Helltide ends.
- **World Boss.** A countdown to the next spawn, when the last one spawned, the next three, and
  the predicted boss. Every fourth spawn brings a second World Boss in Nahantu or Skovos, and the
  card says so. From an hour before a spawn the card says to check the in-game map, which then shows
  the boss and its arena.
- **Legion.** A countdown to the next Legion event, when the last one started, the next three, and
  its six candidate sites, four base-game and two expansion. From ten minutes before, the card says
  to check the in-game map.
- **Done.** Once you have done a World Boss or a Legion, mark it done on its card. The card says
  "done, marked by you" (the tracker cannot see the game), Coming up dims that event, and the mark
  clears by itself when the next one starts.
- **Coming up.** Every start in the next six hours in one list, both Helltides named ("Base-game
  Helltide begins", "Nahantu or Skovos Helltide begins"). Pick Helltide, World Boss or Legion to
  list only that event's starts, each with what is predicted for it: the base-game Helltide's
  region, the World Boss's boss, the Legion's candidates. The dropdown beside the heading sets how
  far ahead each list looks, 6 to 24 hours (the World Boss starts at a day and goes up to 72 hours),
  and each list remembers its own. Star an event (☆ beside its name on its card) and the ★ pick
  lists just your starred events. **Add to calendar** saves what the list shows as a calendar file
  (.ics) for Google Calendar, Outlook or Apple Calendar: each start with its prediction written out
  and a reminder (your own reminder time for that event, otherwise 10 minutes before). The two
  Helltides are separate entries that overlap by half an hour when both run, as they do in game.
  Importing it again updates those starts instead of adding copies, including base-game Helltides
  exported by earlier versions.
- **Latest news.** A bar above the cards, closed until you open it, with the eight newest posts
  from Blizzard News (patch notes, PTRs, season updates and the rest), each with its category, its
  date and a link to the post on news.blizzard.com. Opening it asks radmagelabs.com, which passes
  Blizzard's Diablo IV news list through, so your browser does not contact Blizzard. The headlines
  are kept in this browser for 15 minutes, the bar remembers whether you left it open, and compact
  view and the pop-out leave it out. At radmageirl.github.io it links to Blizzard News instead.
- **Season.** The live season, when it started and how many days in it is, its end and the next
  season's start once Blizzard announces them, and announced windows such as a PTR while they are
  coming up or running. Folded under Past seasons: every past season with its dates and length,
  and every window that has ended.
- **Sanctuary Event Radar.** An original drawing of the seven regions, with a status strip above
  it: a row for each Helltide, the World Boss and the Legion, with the countdown, the time and
  where. On the map a region with a Helltide on breathes red, in one of three ways: **seen** in
  game (a solid outline), **Predicted** (dashed), or **one of these** (dotted: a set of regions
  with the one unknown, such as Nahantu or Skovos; the line names the other region, so two
  outlines never read as two Helltides). The World Boss and the Legion are written in their
  regions in gold and violet, seen (◆) or predicted or one of a few regions (◇), from 30 minutes
  before a World Boss (or 15 or 60, as you choose) and 10 minutes before a Legion (or 5 or 15),
  and pulse only when they are close. The key lists only what the map shows, and an event's switch
  appears only when it can light something. Unlit means not known. Hover over a region, or move the
  keyboard focus to it, to see its events; click, tap, Enter or Space opens its panel, and Escape
  closes it. During a Helltide, open the region the game shows and choose **Helltide is here**: it
  lights as seen until that Helltide ends. On a phone the strip carries the event lines and the
  region names are larger. Regions sit where published descriptions place them (a test checks
  each), but it is a regional overview, not a navigation map.
- **A region's panel**: its events, its waypoints, World Boss arena and Legion sites with their
  sources, and the Helltide chest spots you log. Mark a chest active when you see it and it shows as
  active until the chests move (players report about half an hour into a Helltide) or the
  Helltide ends; otherwise it says "not verified now", never "inactive". Spots are a list, not pins:
  the drawing has no positions.
- **Sightings.** Log what you see in game (a spawn time, the boss, the arena, the Helltide region,
  a chest spot). The tracker checks your times against its schedule, re-pins the World Boss
  rotation to what you saw, and tests for other repeating orders.
- **Reminders.** 15, 10 or 5 minutes before a World Boss, a Legion or either Helltide (and when a
  Helltide begins), in the page with an optional sound and, if you allow them, as system
  notifications that name the Helltide. The base-game and Nahantu or Skovos Helltides have their
  own choices; reminders set before v0.8.0 stay with the base-game one, and the Nahantu or Skovos
  ones are off until you choose them. Your choices are kept in this browser.
- **Tab title.** While the tab is in the background, the next event's countdown (or a chosen
  event's; for the Helltide, the next change of either one) in whole minutes. With the tab in view
  the title is the page's own name, since the countdowns are on the page. The pop-out window's
  title counts down all the time.
- **Second monitor.** Compact view, or **Pop out** for a small window with just the countdowns
  (both Helltides included). A star or a done mark set in one window shows in the other.
- **Settings.** Show or hide each panel, dark (default) or light, 12- or 24-hour clock, your time
  zone or UTC. Saved in this browser only.

## Streamer Mode

Overlays for OBS, or any other program with a browser source: either Helltide, the World Boss, the
Legion, or a list of what is on and what comes next. Open **Streamer Mode** beside the version at
the top of the page (on a narrow screen, at the bottom), pick timers and a look, watch the live
preview, and copy the address. Everything is in that address. There is no account and nothing to
install, nothing is saved, and every browser source can have its own.

![Streamer Mode open over the tracker: both Helltides, the World Boss and the Legion picked and in order, the layout, background and text size under the live preview of the overlay, the recommended source size, the overlay address, and the Copy OBS URL button](screenshots/streamer-mode.png)

### Add it to OBS

1. In Streamer Mode, press **Copy OBS URL**, and note the recommended width and height shown under
   the preview.
2. In OBS, under **Sources**, choose **+** and then **Browser**.
3. Paste the address into **URL**, and enter the **Width** and **Height**.
4. Leave **Custom CSS** as OBS fills it in, and confirm.
5. For another set of timers, add another browser source with its own address.

The overlay is transparent unless you choose a background, updates by itself, and keeps counting
if the connection drops. It starts again correctly when OBS does, and it works with "Shutdown
source when not visible" and "Refresh browser source when scene becomes active" on or off.

### Examples

- Both Helltides and the World Boss:  
  <https://radmagelabs.com/d4/overlay.html?v=1&events=helltide,helltide-expansion,world-boss>
- Everything as a thin strip, on a dark background:  
  <https://radmagelabs.com/d4/overlay.html?v=1&events=all-events&layout=compact&bg=semi&rows=4>
- Only the next World Boss, large, without places or bosses:  
  <https://radmagelabs.com/d4/overlay.html?v=1&events=world-boss&font=36&details=0>

### The address

The dialog writes it for you. By hand, anything left out has its default, a value that isn't
allowed falls back to it, and unknown timers are left out. Version 1 addresses keep working: timer
ids are never renamed and these defaults never change.

| Setting | Values | Default | What it does |
| --- | --- | --- | --- |
| `v` | `1` | `1` | Version of the address format |
| `events` | timer ids with commas between them, up to 24 | a few to start with | Which timers, in this order |
| `layout` | `vertical`, `horizontal`, `compact` | `vertical` | How the timers are arranged |
| `bg` | `transparent`, `semi`, `solid` | `transparent` | Background behind the timers |
| `bgcolor` | 3 or 6 hex digits, without # | `0b0d12` | Background color for semi and solid |
| `opacity` | 0 to 100 | `60` | How solid the semi background is, in percent |
| `font` | 10 to 72 | `20` | Text size in pixels |
| `color` | 3 or 6 hex digits, without # | `ffffff` | Text color |
| `accent` | 3 or 6 hex digits, without # | the tracker's | Color of running timers, icons and the heading |
| `gap` | 0 to 60 | `8` | Space between timers in pixels |
| `pad` | 0 to 60 | `8` | Space around the timers in pixels |
| `labels` | `1`, `0` | `1` | Timer names |
| `details` | `1`, `0` | `1` | The second line: the place, the weather and the like |
| `icons` | `1`, `0` | `1` | Icons |
| `heading` | `1`, `0` | `0` | The tracker's name on top |
| `fx` | `shadow`, `outline`, `none` | `shadow` | Shadow or outline that keeps text readable over a game |
| `rows` | 1 to 10 | `3` | How many entries each list shows |
| `brand` | `1`, `0` | `1` | The small radmagelabs.com line |

The timers, by id:

- **Events:** `helltide` (base game), `helltide-expansion` (Nahantu or Skovos), `world-boss`,
  `legion`
- **Lists:** `all-events` (what is on, then what is next), `next-events`, `next-helltide`,
  `next-world-boss`, `next-legion`

To find an id, tick the timer in the dialog and look at the address.

### Good to know

- A predicted region or boss says Predicted first, one seen in game says so, and the Nahantu or
  Skovos Helltide's start time says Inferred, as on the page.
- A World Boss or a Legion that has just started shows Now for as long as the radar marks it (10
  and 5 minutes), since the tracker cannot see when it ends.
- Sightings you log are kept in that browser, so an overlay does not know them. It has the shared
  sightings and the predictions, and so has the preview.
- The overlay corrects a wrong computer clock the way the page does.
- A small radmagelabs.com line is shown by default. Turn off **Show RadMage Labs branding**
  (`brand=0`) and it is gone, with no space left in its place.
- An overlay stores nothing and contacts only the site it came from: it loads its files, then asks
  for its own address every six hours to see whether there is a newer version, and to check the
  clock. It is kept out of search results.

## How sure each piece is

Every piece of data carries one of three labels, shown as badges on the page:

- **Confirmed**: in Blizzard's own words (patch notes, announcements), quoted and linked in the
  data, or seen in game by us.
- **Inferred**: consistent across secondary sources or reasoning, not yet confirmed by Blizzard or
  by our own observation.
- **Unknown**: not available. Shown as Unknown with the reason; never guessed.

| Event | Interval | Where the cycle starts |
| --- | --- | --- |
| Helltide (base game) | every hour, active 55 minutes, then a 5-minute gap (Confirmed, patch 1.3.0; Season 16's 3.3.0 notes moved only the starts, and an in-game check agrees) | on the hour, UTC (Confirmed, patches 1.3.0 and 3.3.0) |
| Helltide (Nahantu or Skovos) | every hour, active 55 minutes, then a 5-minute gap, from Season 16 (Inferred, see below) | at :30 past the hour, UTC (Inferred: patch 3.3.0 and in-game checks) |
| World Boss | every 3.5 hours (Confirmed, patch 1.2.0) | Unix time mod 12600 = 10800, e.g. 04:00, 07:30, 11:00 UTC on 2026-10-24 (Confirmed, in-game checks) |
| Legion | every 25 minutes (Confirmed, patch 1.2.0) | Unix time mod 1500 = 1200, e.g. 01:35, 02:00, 02:25 UTC (Confirmed, in-game checks) |

Blizzard publishes the intervals but not where the World Boss and Legion cycles start. A start point
is Confirmed only by my own in-game checks: **at least three in-game starts that match the
schedule, on at least two different (UTC) days, and none that disagree.** Both met that on
November 20, 2026:

- World Boss: October 24 at 14:30 and 21:30 UTC, November 20 at 07:00 UTC.
- Legion: October 24 at 19:55 and 20:45 UTC, November 20 at 06:05 UTC.

Five of the six were read from the in-game countdown, to the second, not watched as they began;
the October 24, 14:30 spawn was checked in game without its countdown noted. They are published in
`data/observations.json`, start times only. The data checks refuse a Confirmed start point without
enough of them, and a card shows the progress while a start point is still Inferred.

Every fourth World Boss spawn (Unix time mod 50400 = 10800, every 14 hours) brings a second boss in
an expansion region. That is Inferred: Blizzard does not document it, and every dated first-hand
report of two at once on Blizzard's forums, from October 2024 to September 2026, falls on these
spawns.

**Predicted** marks a boss, a region or a site worked out from a rotation rather than seen.
Blizzard documents no order, so a prediction is never Confirmed and can be wrong. Each one below is
the best-supported model I have, with its known limits; what you log as seen in game always wins
over it.

The World Boss's boss follows a fixed order (Wandering Death, Avarice, Ashava, Azmodan) on a clock
of its own: the boss changes every 6 hours 33 minutes 45 seconds, so most bosses come twice in a
row, one Avarice in every 15 spawns comes once, and the order repeats every 15 spawns
(`data/rotations.json`). It does not drift, so the prediction has no end date. It fits 404 of 440
spawns a community tracker published (September to December 2026) and 13 of 17 first-hand player
reports it was not fitted to; its known misses are one in-game check (November 20) and three
player reports, and the card says so. A boss you log as seen moves the order to fit it, in your
browser. The arena is not predicted: tracker records follow no arena order, and every boss turns up
in every region. The game names both the boss and the arena on its map about an hour before the
spawn. The second boss of a double spawn is shown as one of Nahantu or Skovos.

The base-game Helltide moves one region along a fixed cycle every hour (Fractured Peaks, Scosglen,
Dry Steppes, Kehjistan, Hawezar, then again): community trackers' records of the current region fit
this in every recorded hour from 2026-04-29 19:00 UTC to the end of Season 15, over 2,000 hours
across two season starts. Season 16 kept its place in the cycle: a Season 16 Helltide I checked in
game falls exactly where the cycle stood before, so the cycle runs on from the first Season 16
Helltide (December 1, 18:00 UTC) in its old place. Known miss: one player's forum report of a
Kehjistan Helltide at 03:00 UTC on December 2, an hour the cycle gives to Fractured Peaks (v0.8.0
was pinned to that report, so it predicted the wrong region every hour). The Nahantu or Skovos
Helltide's region is not predicted, because no order for it is known: Blizzard says only that it
is "either Nahantu or Skovos", so the radar shows both as one of these. A region you mark shows as
seen for that Helltide only.

A region's panel says plainly that it can host a Helltide. The data keeps the sources: Blizzard
names Nahantu and Skovos as the second Helltide's regions (which says nothing about which one has
it now), and says "base game zones" for the other without naming them, so the five base-game
regions rest on community guides as well.

Legion sites are predicted as a group. The base-game Legion comes from one of two groups of four
sites (Kor Dragan, Carrowcrest Ruins, Dilapidated Aqueducts, Alcarnus; or Haunted Wreckage,
Crusader's Monument, Norgoi Vigil, Temple of Rot), and the group alternates every Legion: community
tracker records of the group fit this for every recorded Legion since 2026-03-18. The Legion card
shows "6 candidates", folded, labeled Predicted: the group's four sites and two expansion sites.
Which base-game site it is, is not predicted, so the radar writes the Legion in each region its
group's sites are in, as one of those regions (one of three for the first group, one of two for the
second). An expansion-region Legion runs at the same time, and its site is predicted on its own,
provisionally: one per Legion in a fixed order of four, repeating every 100 minutes (Siege of
Chakhir Ruins, Of Souls and Spirits in Nahantu; Cosmic Archives, Pirate Invasion in Skovos), fitted
to in-game checks. The predicted one is listed first, labeled Predicted, then the other expansion
site of that group's turns; the radar shows the predicted one in its region. Cosmic Archives shows in game
only once its stronghold is cleared: its turns showed no second Legion before that, and it appeared
at its predicted turn after. It has been seen in game there repeatedly since, so the site itself is
Confirmed; its turn in the order stays Predicted. One you log as seen shows beside the candidates instead.

Without these models in the data, the tracker looks for a repeating order in your own sightings
instead. Such an order is never Confirmed, however many sightings fit: only Blizzard's own words
could confirm it. It becomes Inferred only after it predicts later sightings: **at least three
correct predictions, none wrong, on sightings it was not found in, with a lucky match under 1%**
(judged against a guesser who knows how often each value has turned up). A sighting that breaks it
withdraws it, and learning starts again from there, with a stricter bar each time.

Announced changes are part of the data. **Season 16's Helltides.** From the Season 16 launch
(December 1, 2026, 17:30 UTC), Blizzard's announcement and the 3.3.0 patch notes give two Helltides
at once: "One Helltide will always be up in the original zones for one hour. Another will be up in
either Nahantu or Skovos, offset by 30 minutes." The base-game Helltide starts on the hour, the
other on the half hour, and I checked both changeovers in game after the launch. "For one hour" is
not the length: the 3.3.0 notes change only when Helltides start, and in game a base-game Helltide
still ends at :55, with the next on the hour, as Blizzard's 1.3.0 notes set it ("Helltide will be
active 55 minutes of every hour"). The Nahantu or Skovos Helltide runs 55 minutes too: in game its
timer ended it at :25. It runs every hour, from every :30 to the next :25: Blizzard's Season 16 post
says "there will always be a Helltide up in one of those two regions", and I checked it in game at
the end of December 2026. On December 2 I had found none in game after some half hours, so v0.8.1
and v0.8.2 timed it every other hour. I do not know why those checks came up empty, so it stays
labeled Inferred. Which of the two regions it is in is not predicted. The tracker's schedules switch
at the launch, as two schedules (tracks) of the one Helltide event; the base-game one keeps its 55
minutes across the launch.

## What it does not know

- **Which site the Legion is at.** The card lists the four possible sites of the base-game
  Legion; the game marks the site shortly before it starts: log it and the card shows it.
- **Which arena the World Boss uses.** The in-game map shows it about an hour before the spawn.
- **Which World Boss, for certain.** It is predicted, not known, and the model has known misses.
- **Whether the Nahantu or Skovos Helltide is in Nahantu or in Skovos.** Not predicted; the in-game
  map shows it.
- **When the Nahantu or Skovos Helltide runs, for certain.** Every hour from :30, for 55 minutes, is
  Inferred from Blizzard's Season 16 post and my in-game checks at the end of December 2026; my
  checks on December 2 did not all fit it. The base-game Helltide (every hour, on the hour, 55
  minutes) is Confirmed.
- **Which region the base-game Helltide is in, for certain.** Predicted from a cycle that
  fitted over 2,000 hours before Season 16 and my in-game checks since; one forum report did not fit
  it, and the game can change it at any patch.
- **Which chests are active right now.** Chest spots are a fixed set in each Helltide zone and the
  active ones move during a Helltide, by players' reports from before Season 16. Only someone in
  that Helltide can say which are active; a region's panel keeps the spots you log and lets you
  mark the active ones.
- **Realmwalkers.** Not tracked: they were seasonal. In Season 6 one spawned every 15 minutes in a
  rotating region; in Season 14 they came out of Pandemonium Ruptures. Neither ran in Season 15,
  and Blizzard's Season 16 announcement and 3.3.0 patch notes do not mention them, so there is no
  time to count down to.

## Time and clocks

Times are kept in UTC and shown in your zone, so they are right in zones with half-hour offsets (a
Helltide starts at :30 in India), across daylight saving changes, and when you change time zone
while the page is open. When the page comes from a web server, it compares the computer's clock
with that server's own clock (no time service), once at load, every six hours, and after the
computer wakes or its clock is changed. Caches in front of a web server report time differently
(GitHub Pages' cache sends the current time with the copy's age), so each check takes two readings
a few seconds apart and trusts only a server time that moved in step with real time. If the
computer is a couple of seconds or more off, the countdowns are corrected and the header says so;
if the answers are inconsistent, nothing is corrected and the settings say why.

## Reminders: what to expect

Reminders come from this page's own timers, so they are not guaranteed:

- They work only while the page is open in a browser tab.
- The sound plays once you have clicked anywhere in the page since opening it (browsers keep a
  page silent until then).
- In a background tab the browser can hold timers back, so a reminder can be up to about a minute
  late, and the tab title shows whole minutes. A reminder that would be more than 3 minutes late
  (the computer was asleep) is skipped.
- Closing the tab or the browser stops them; nothing is sent from anywhere else.
- System notifications also need your browser's permission. Without it, or in browsers that do not
  allow notifications from web pages (Safari on iPhone outside an installed web app, Android
  Chrome), reminders show in the page only. The settings say which case you are in.

## Sightings

**Log a sighting** records the event, the start time from the game (or "already running"), the
region, place, boss or chest type, the realm and Hardcore, and whether you saw it yourself or
someone told you, in your browser only. What someone told you is shown as reported and never used
as evidence. **Export** saves them as a JSON file (version 2; version 1 files still import);
**Import** merges a file back, skips duplicates and refuses records it cannot read. Sightings added
to `data/observations.json` in this repository are loaded for everyone. A World Boss you saw
yourself re-pins the rotation; a reported one does not. Orders someone describes can be added to
`data/rotations.json` to be tested; they show only once later sightings bear them out.

The analysis is deliberately cautious. A start time more than 2 minutes from the schedule is
flagged. An order is looked for only when every position in a cycle has been seen at least twice,
and counts only after it predicts later sightings, as above. Sightings from before the current
season are not used, and a known upcoming season start ends any prediction.

## Feedback

To report a problem or suggest something, open an issue on [GitHub Issues](https://github.com/RadMageIRL/d4-tracker/issues). If you'd like to support future projects, you can [buy me a coffee](https://buymeacoffee.com/radmageirl).

## Running it without a web server

`npm run build` puts the whole page into one file, `dist/index.html`, and the overlay of Streamer Mode
into a second, `dist/overlay.html`. Open the page straight from disk and it runs; copy that one file
anywhere and it still runs, and with the second beside it Streamer Mode works too. Only the clock check
needs a web server.

## Development

Needs Node 20.19+ or 22.12+.

```
npm install
npm run dev        # local server with reload, http://localhost:5173/ (passes news.json through)
npm test           # unit tests and the data checks (vitest)
npm run typecheck
npm run build      # type check, then dist/index.html and dist/overlay.html
npm run smoke      # browser checks on dist/ in headless Chrome (run the build first)
npm run preview    # serve dist/ locally (or just open dist/index.html)
```

`npm test` also covers Streamer Mode: the address format, that every timer id stays, that an overlay
and a freshly opened one always agree, and this README's examples and settings table.

`npm run smoke` needs Chrome or Edge (or `CHROME_PATH`). It serves the build under a project path
with a shifted clock and checks: both Helltides' changeovers at :00 and :30 with no waiting
moment, other time zones and a zone change while open, the clock correction, sleep and wake, a
system clock jump, reminders with notifications allowed (each Helltide's own), calendar entries
per Helltide, the breathing card and reduced motion, the tab title, logging, exporting and
importing sightings, the settings, compact and pop-out views, the phone layout, opening the file
from disk, the World Boss double spawn, a logged boss and a marked Helltide region showing until
their event ends, the event radar (the status strip, the right regions lit as seen, Predicted or
one of these, each Helltide on its own, lead-up windows, pulses only near the event, expiry, the
same story as the cards, hover, keyboard and Escape, reduced motion, phone and compact), chest
spots marked active and expiring, realms kept apart, a hostile import file,
Latest news (closed and silent until opened, the headlines from a saved copy of Blizzard's list, the
kept copy, Blizzard not answering, GitHub Pages, opened from disk, compact and pop-out), and that no
request leaves the site. `-- --shots DIR` saves screenshots.

Layout:

```
data/          the tracker's own data: events, seasons, locations, the World Boss rotation, shared sightings (JSON)
src/data/      the data's types and checks (a bad edit fails the build) and loader
src/engine/    schedules, event state, seasons, clock check, reminders, sightings analysis, the
               World Boss rotation, order predictions, chest spots, title, news list reading
src/adapters/  where data comes from: local schedules; details from sightings and predictions
src/tracker.ts the schedule and details the page and the overlay both answer from
src/streamer/  Streamer Mode: its timers (source.ts), and the overlay and dialog files that every RadMage
               Labs tracker carries its own copy of (streamer-core.js, streamer-dialog.js)
src/ui/        cards, timeline, season panel, map, sightings, settings, notifications, news bar
src/store/     preferences, sightings and the latest headlines in localStorage (key prefix d4-tracker:v1:)
tests/         unit tests, fixtures and the browser smoke test
```

## Keeping the data current

The data lives in `data/` with a checked date and sources on every record; the page shows how
long ago it was checked and flags anything older than 60 days. After a patch or a season change:

- `data/seasons.json`: add an announced season end, start or PTR window. A window that has ended
  stays in the file; the page moves it under Past seasons by itself.
- `data/events.json`: close a schedule with `until` and add the next one with `from` when a timing
  change goes live.
- `data/locations.json`: add waypoints, arenas, Legion sites or chest spots, marked Confirmed only
  with a Blizzard quote or our own sighting (a chest spot only with our own sighting).
- `data/rotations.json`: when a World Boss is seen in game that the rotation got wrong, move the
  pin to that spawn (`pin.start` and its `position` in the cycle). Do the same for a base-game
  Helltide region (`helltide.base`) checked in game that the cycle got wrong, and after a new
  Helltide schedule starts; removing that pin switches the region prediction off. Register an order
  someone describes, with its source and the day it was added; only sightings after that day test
  it. Add a reset when a patch is known to restart an order.

`npm test` checks every file: confirmed claims need a Blizzard source (with its quoted words) or
our own observation, dates must be UTC instants, schedules must not overlap, season times must fall
on their announced Pacific day, and no data file may link to a competing tracker.

## Deploying

`dist/index.html` and `dist/overlay.html` are the whole site and work at any address; the canonical
address is https://radmagelabs.com/d4/. `.github/workflows/pages.yml` builds, tests and deploys them to
GitHub Pages when run by hand from the Actions tab (it does not run on push); the repository's Pages
source must be set to "GitHub Actions".

GitHub Pages serves it at https://radmageirl.github.io/d4-tracker/, and https://radmagelabs.com/d4/
serves the same files through the RadMage Labs site. Browsers keep settings and sightings per
address, so each address has its own.

Latest news reads `news.json` next to the page. Blizzard's Diablo IV news list
(https://news.blizzard.com/en-us/api/feed/diablo-4) does not allow cross-origin reads, so
radmagelabs.com rewrites `/d4/news.json` to it. GitHub Pages cannot, so at `/d4-tracker/` the bar
links to Blizzard News instead. The list is the one Blizzard's own news page reads, not a published
feed: if it changes, the bar says the news could not load and links to Blizzard News, and the
timers carry on. `npm run dev` and `npm run preview` pass `news.json` through the same way.

## Dependencies and licenses

The built page contains no third-party code and loads nothing at run time: it is this project's
own code, styles and data in one file. There are no runtime dependencies. The development tools,
which are not shipped, are:

| Package | License | Used for |
| --- | --- | --- |
| vite | MIT | the dev server and the build |
| vitest | MIT | the unit tests |
| typescript | Apache-2.0 | type checking |

With their own dependencies that is 88 packages in `package-lock.json`: 50 MIT, 23 Apache-2.0
(TypeScript and its per-platform binaries, and two small helpers), 12 MPL-2.0 (lightningcss, the CSS
minifier Vite uses, and its per-platform binaries), 1 ISC, 1 BSD-3-Clause and 1 0BSD. The browser tests drive
an installed Chrome directly and add no packages.

## License

MIT, see [LICENSE](LICENSE). The license covers the code and this project's own data compilation.
Diablo, its place and character names, and the short Blizzard quotations in `data/` belong to
Blizzard Entertainment.

Diablo IV Tracker is an unofficial fan tool, not affiliated with or endorsed by Blizzard
Entertainment. Diablo and Blizzard Entertainment are trademarks or registered trademarks of
Blizzard Entertainment, Inc. in the U.S. and/or other countries.
