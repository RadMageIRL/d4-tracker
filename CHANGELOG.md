# Changelog

## Since v0.9.1

- A link to [Streamer Tools](https://radmagelabs.com/streamer-tools/), the page with the overlays of all my trackers, in the footer. The title and description for search results are shorter. No timer changed.

## v0.9.1 (2027-01-01)

- Streamer Mode: a live preview taller than its box got a scroll bar at the bottom as well as the one
  at the side, and could be moved 15 pixels sideways. It now takes the room that is really left and
  only scrolls up and down. Going from a tall overlay to a short one shows the short one as large as
  it fits.
- Only the preview in the dialog changed. Overlays, their sizes and their addresses are as in
  v0.9.0, and so are the timers, predictions, data files and settings.

## v0.9.0 (2027-01-01)

Streamer Mode: overlays of these timers for OBS.

- **Streamer Mode**, beside the version at the top and at the bottom of the page, opens a dialog where
  you pick timers and a look, watch the overlay live, and copy its address for an OBS browser
  source. It offers the base-game Helltide, the Nahantu or Skovos Helltide, the World Boss and the
  Legion one by one, and lists of what is on and what comes next.
- Three layouts, a transparent, see-through or solid background, text size, colors, a shadow or
  outline, and names, places, icons and a heading to turn on or off. The dialog also says what size
  the browser source should have.
- Everything is in the address: no account, and nothing is saved. Each source can have its own, and
  the README lists every setting. Addresses of this version will keep working.
- The overlay answers from the same schedule and predictions as the cards, and says how sure they
  are: a region or boss reads Predicted or Seen in game, and the Nahantu or Skovos start times read
  Inferred. Sightings you log stay in your browser and are not in an overlay.
- It keeps counting when the connection drops, and picks up a new version of the tracker by itself.
- A small radmagelabs.com line is on by default and can be turned off.
- The build makes a second file, `overlay.html`, beside `index.html`. The data files, their format
  and their addresses are unchanged, and so are the timers, the page's layout and your settings.

## v0.8.3 (2026-12-31)

The Nahantu or Skovos Helltide runs every hour, not every other hour.

- It starts at every :30 and runs 55 minutes, to :25, so there is one in every hour. Blizzard's
  Season 16 post says there will always be a Helltide up in Nahantu or Skovos, and I checked it in
  game at the end of December. v0.8.1 and v0.8.2 timed it every other hour, because on December 2 I
  found none in game after some half hours. Those checks do not fit this timer and I do not know
  why, so it is still labeled Inferred. Its region is not predicted: Nahantu and Skovos stay shown
  as one of these.
- Coming up, reminders, calendar files, the radar and the tab title follow: a Nahantu or Skovos
  start every hour. With the two Helltides half an hour apart, one is always running, so the
  Helltide card always reads Active; each row still dims for its own 5-minute gap. If you exported
  a calendar file before, export it again to get the added starts; the ones you have stay as they
  are.
- Checked dates are now December 31, 2026 for the event timers, the rotations and the seasons. Map
  locations were not checked again and keep their date.
- The full set of browser checks has now run in Firefox and in WebKit, the engine Safari uses, as well
  as in Chrome.
- Vite 8.3.8, for a security fix in the development server (the page itself was not affected), and
  an unused source file is gone.
- Unchanged: the base-game Helltide (timer and region cycle), the World Boss and the Legion, and the
  dashboard and radar design. Settings and sightings load as they are.

## v0.8.2 (2026-12-02)

Both Season 16 Helltides run 55 minutes, not the whole hour.

- The base-game Helltide runs 55 minutes again, from the hour, with a 5-minute gap before the next,
  as before Season 16. v0.7.9 to v0.8.1 read Blizzard's Season 16 post ("One Helltide will always
  be up in the original zones for one hour") as a Helltide lasting the whole hour, but the 3.3.0
  patch notes change only when Helltides start, and in game I saw one end at :55 and the next begin
  on the hour. Still Confirmed (Blizzard's 1.3.0 notes, "55 minutes of every hour", and my in-game
  check).
- The Nahantu or Skovos Helltide runs 55 minutes too, from :30 to :25, every other hour (17:30 to
  18:25, 19:30 to 20:25 UTC and so on). In game its timer ended it at :25, and after :25 no Helltide
  ran in Nahantu or Skovos. Still labeled Inferred, for its every-other-hour rhythm.
- Each row ends at its :55 or :25 and then counts down to its next start, dimmed. For the minutes
  when neither Helltide runs, the card reads Next. The radar outlines a Helltide's region only while
  it runs; in the base-game gap the row names the next Helltide's predicted region. Calendar files
  end each Helltide 55 minutes after it starts, and the tab title counts to the next start or end
  of either.
- Unchanged: the start times (:00 and :30), the every-other-hour Nahantu or Skovos rhythm, the
  base-game region cycle, Nahantu and Skovos shown as one of these (no region predicted), the World
  Boss and Legion, reminders (they fire before a start), and the dashboard and radar design.

## v0.8.1 (2026-12-02)

- The base-game Helltide region is predicted in the place the cycle had before Season 16. v0.8.0
  pinned the cycle to one player's forum report of a Kehjistan Helltide (December 2, 03:00 UTC),
  which put every prediction three regions off. A Season 16 Helltide I checked in game falls
  exactly where the cycle stood before the patch, which the community tracker records fit for over
  2,000 hours, so Season 16 did not move it. The cycle now runs on from the first Season 16
  Helltide (December 1, 18:00 UTC), and the forum report is listed as a known miss. Still labeled
  Predicted; a region you mark as seen still wins.
- The Nahantu or Skovos Helltide runs every other hour, not every hour: from 17:30, 19:30, 21:30 UTC
  and so on, for the hour. Blizzard's 3.3.0 notes promise a Helltide always only in the base-game
  zones; before Season 16 the expansion Helltide ran every other hour; and in game I found one
  running from a :30 start and none in the hour after the next :30. v0.8.0 timed it every hour and
  labeled that Confirmed; it is now labeled Inferred. Between two of them its row counts down to the
  next start, dimmed with a muted bar so it never reads as a running Helltide, the radar shows no
  Nahantu or Skovos outline, and Coming up, reminders and calendar files list only the hours it
  runs. The tab title's Helltide countdown counts to the next change of either Helltide, a start or
  an end.
- Unchanged: the base-game Helltide timer (every hour, on the hour, Confirmed), the Nahantu or
  Skovos Helltide's region (not predicted), the World Boss and Legion schedules and predictions,
  and the radar's design.

## v0.8.0 (2026-12-02)

Full support for Season 16 (Season of Tyrael's Gambit, patch 3.3.0): both Helltides timed at once,
a redesigned Sanctuary Event Radar, and the World Boss and base-game Helltide predictions back.

- **Two Helltides at once.** The Helltide card has a row for each: the base-game Helltide, on the
  hour for the whole hour, and the Nahantu or Skovos Helltide, from :30 past each hour for the
  whole hour. Each row has its own countdown, end time and progress bar, and neither ever shows a
  gap or a "waiting" moment at its changeover. Compact view and the pop-out show both rows. Both
  schedules are Confirmed by Blizzard's Season 16 announcement and the 3.3.0 patch notes, and I
  checked both changeovers in game. The card is named "Helltide" again.
- **Coming up** lists both Helltides' starts, each named ("Base-game Helltide begins", "Nahantu or
  Skovos Helltide begins"), under All, the Helltide pick and your stars.
- **Reminders and calendar per Helltide.** The Nahantu or Skovos Helltide has its own reminders in
  Settings, off until you choose them. The Helltide reminders you already had stay with the
  base-game Helltide and keep their old ids, so nothing new fires after the update and nothing
  fires twice. Notifications name the Helltide. Add to calendar exports each Helltide with its
  own entries; the base-game ones keep their old ids, so importing again updates the 55-minute
  entries from older exports instead of adding copies. The two overlap by half an hour, by design.
- **Tab title.** "Helltide" counts down to the next change of either Helltide; "Next event" counts
  them too.
- **Sanctuary Event Radar, redesigned.** A new original drawing of Sanctuary: one coastline, the
  six mainland regions sharing their borders, Skovos as islands off Nahantu, light terrain
  texture, and larger region names (bigger still on a phone). Above it, a status strip with a row
  for each Helltide, the World Boss and the Legion: the countdown, the time, and where. On the map
  a region is lit three ways: seen in game (solid), Predicted (dashed), or one of these (dotted,
  for a set of regions with the member unknown, such as Nahantu or Skovos; the line names the
  other region, so two outlines never read as two Helltides). Hover or keyboard focus shows a
  region's events; click, tap, Enter or Space opens its panel (events, "Helltide is here" for its
  own Helltide, its places, Helltide chest spots); Escape closes it. The key lists only what the
  map shows, and an event's switch appears only when it can light something.
- **World Boss boss predicted again.** The boss follows a fixed order on a clock of its own, every
  6 hours 33 minutes 45 seconds, so most bosses come twice in a row and the order repeats every 15
  spawns. It does not drift, so the prediction no longer runs out after 7 days. Labeled Predicted:
  it fits 404 of 440 spawns a community tracker published and 13 of 17 first-hand player reports it
  was not fitted to, and the card names its known misses. A boss you log as seen moves the order
  to fit it. The arena is still left to the in-game map.
- **Base-game Helltide region predicted again.** The five-region cycle from before Season 16,
  pinned to a Season 16 Helltide a player reported from in game (Kehjistan, December 2, 03:00
  UTC). Labeled Predicted; it rests on that one report, so it is the least certain prediction on
  the page. The Nahantu or Skovos Helltide's region is not predicted (no order is known): the radar
  and the strip show it as one of these. A region you mark still shows as seen until its own
  Helltide ends.
- **Legion on the map.** The radar shows the base-game Legion in each of its possible regions (one
  of three, or one of two) and the expansion Legion at its predicted site, with their start
  times. The Legion orders themselves are unchanged and still Predicted.
- **Second World Boss.** On a double spawn the radar shows Nahantu or Skovos as one of these.
- A region's panel says plainly that the region can host a Helltide, with no Confirmed or
  Inferred label. The data keeps the sources: Blizzard names Nahantu and Skovos for the second
  Helltide (not which of the two hosts it, or any order) and says "base game zones" for the other.
- Sightings are matched to their own Helltide: a Nahantu or Skovos sighting is checked against the
  :30 schedule, a base-game one against the hour. Helltide chest marks follow their region's
  Helltide.
- **Removed:** the radar's layer and confidence switches (their saved settings are ignored), the
  empty per-region drawings and placing chest spots on them, the realm selector on the radar (the
  sightings form keeps its realm), the phone summary list under the map (the strip replaces it),
  the decorative route lines and the long introduction.
- Coming up keeps long labels readable: the time wraps at its "·" instead of squeezing the label,
  and on a phone it sits on its own line under the label. In compact view and the pop-out the two
  Helltide countdowns line up, and in a narrow pop-out each Helltide row stays on one line.
- Unchanged: the World Boss and Legion schedules and their Confirmed start times, the Legion site
  groups and the expansion Legion order, stars, done marks, Latest news and the season panel.
  Preferences and sightings saved by earlier versions load as they are.

## v0.7.9 (2026-12-02)

An interim correction for Season 16 (Season of Tyrael's Gambit, patch 3.3.0), which began on
December 1, 2026 at 9:30 a.m. PT (17:30 UTC). Full support for both Season 16 Helltides comes in
v0.8.0.

- Season 16 has two Helltides at once: one in the base-game regions, starting on the hour and up
  the whole hour, and one in Nahantu or Skovos, starting at :30 past each hour (Blizzard's Season 16
  announcement and the 3.3.0 patch notes). From the launch, the Helltide card times the base-game
  one: active all hour, ending on the hour, with no 5-minute gap. I checked the changeovers in game
  after the launch. Helltides that began before the launch keep their old 55-minute window.
- The card is named "Base-game Helltide" for now, and says that the Nahantu or Skovos Helltide at
  :30 is not timed yet. Coming up, reminders, the tab title and calendar files follow the base-game
  one, on the hour, as before.
- Helltide regions are no longer predicted. The region cycles were fitted to Helltides before
  Season 16, and nothing shows they carry over to the new schedule, so the card, Coming up and the
  radar leave the region to the in-game map (or to your own "Helltide is here" mark).
- The season panel shows Season 16 as live, with Season 15 under Past seasons, and names every
  season Blizzard confirms. The PTR notice and the "Season 16 not announced" lines are gone.
- Unchanged: the World Boss and Legion schedules and their Confirmed start times, the World Boss
  boss order, the Legion site groups and the expansion Legion order (still Predicted), the radar's
  World Boss and Legion markers, stars, done marks and the pop-out.

## v0.7.8 (2026-11-20)

- The World Boss and Legion start times are Confirmed. Blizzard publishes the intervals but not
  where the cycles start, so they were Inferred until my own in-game checks met the rule: at least
  three matching starts on two different UTC days, none against. World Boss: October 24 at 14:30
  and 21:30 UTC and November 20 at 07:00 UTC. Legion: October 24 at 19:55 and 20:45 UTC and
  November 20 at 06:05 UTC. Five of the six were read from the in-game countdown, to the second,
  not watched as they began; the cards say so.
- Those six start times are published in `data/observations.json`, the start time only: no place,
  boss, region or screenshot. The data checks still refuse Confirmed without them, and the tests
  show that removing any one of them, or moving one off the schedule, brings the refusal back.
- The outside cross-check (start times read from other trackers in October, kept only for the
  tests until my own checks covered both start times) is deleted, as planned.
- A card's About line counting sightings now reads "In-game sightings" instead of "Your
  sightings", since it includes the shared start times. The Sightings panel shows its notes on the
  boss order and the expansion Legion order only once you have logged a sighting of that event
  yourself (the shared start times alone do not bring them out; each card's About this card
  explains them either way), and labels each one as its card does ("Predicted", not "Inferred").
- The rules and season dates were checked again on November 20, 2026, against Blizzard's own
  pages. Nothing changed: no 3.3.0 patch notes, no Season 15 end or Season 16 start date, and the
  Season 16 Helltide change is still only in the PTR notes, so the Helltide schedule stays every
  hour on the hour. Blizzard's November 24 Developer Update livestream (11:00 AM PT) shows in
  Latest news as Blizzard's newest post.
- Unchanged: every schedule and countdown, the Helltide regions, the World Boss boss order and
  its 7-day hold, the Legion site groups and the expansion Legion order (still Predicted), the
  radar, Coming up, stars, done marks, reminders, Add to calendar and the pop-out.

## v0.7.7 (2026-11-13)

- "Checked today" is judged by your own calendar date. The cards counted the days since the rules
  were last checked from midnight UTC, so on the evening of a check day in the Americas they
  already said "Checked 1 day ago". They now compare the check date with today's date in the time
  zone the page is showing. The schedules and countdowns are not involved.
- Cosmic Archives, the Skovos Legion site, is marked Confirmed in the data: it has been seen in
  game there repeatedly since its stronghold was cleared. Its turn in the expansion Legion order
  is still labeled Predicted, and the page shows it as before.
- The rules were checked again on November 13, 2026, against Blizzard's own pages: the Helltide,
  World Boss and Legion intervals, the Season 16 Helltide change in the 3.3.0 PTR notes, and the
  season dates. Nothing changed, so the cards and the season panel now say they were checked on
  that day instead of October 23.
- Blizzard has not announced when Season 15 ends or Season 16 starts, so the season panel still
  says so, and the Helltide schedule stays every hour on the hour. The 3.3.0 PTR ended on
  November 3 and sits under Past seasons.
- The README screenshot is v0.7.7.
- Unchanged: the schedules, every prediction and its label, the radar, Coming up, stars, done
  marks, reminders, Add to calendar and Latest news.

## v0.7.6 (2026-10-30)

- The page keeps its own title (Diablo IV Tracker - Helltide, World Boss and Legion Timers |
  RadMage Labs) while its tab is in view, so search results and bookmarks show that instead of a
  ticking countdown. In a background tab the title still counts down, in whole minutes, and the
  pop-out window's title counts down all the time. Settings says so under Tab title.
- The footer ends with Source on GitHub (new), Share, Feedback and Buy me a coffee, after the
  RadMage Labs line and the fan-tool notice; the line used to be first.
- A PTR that has ended leaves the season panel: no countdown or status line is left for it. It
  stays on record, with its dates and announcement, under Past seasons, and the data file keeps
  every window.
- The README describes the pending Season 16 Helltide change: what is announced, what the
  tracker does until the date is, and what the update will need then.
- A shorter page description (152 characters, short enough for search results): "A free,
  ad-free Diablo IV (Diablo 4) tracker: Helltide, World Boss and Legion timers in your time zone,
  with predicted regions, bosses and Legion sites." The link preview and structured data use the
  same words.
- The header reads "v0.7.6 · RadMage Labs", with a space after the dot.
- A new link-preview image: the title over terrain art of the seven regions, beside the Helltide,
  World Boss and Legion cards. The page's description of the image (og:image:alt) matches it.
- The README screenshot is v0.7.6.
- Unchanged: the Helltide, World Boss and Legion schedules, every prediction and its label, the
  radar, Coming up, reminders and Latest news.

## v0.7.5 (2026-10-26)

- Share, Feedback and Buy me a coffee, in a line at the top of the footer. Share always passes
  https://radmagelabs.com/d4/, whichever address the page was opened at: where the device has a
  share sheet it opens that; otherwise, or if the sheet fails, it copies the link and says so.
  Feedback opens the GitHub Issues page. Both links open in a new tab, so the timers and reminders
  keep running in this one. Compact view leaves the line out, and the pop-out has no footer.
- The README has a Feedback section.
- Unchanged: the schedules, every prediction and its label, the radar, Coming up, stars, done marks,
  reminders and Latest news.

## v0.7.4 (2026-10-25)

- Latest news. A bar above the cards, closed until you open it, with the eight newest posts from
  Blizzard News, each with its category (News, Patch Notes, PTR, Season Update...) and date, linked
  to the post. Opening it asks radmagelabs.com, which passes Blizzard's Diablo IV news list through;
  nothing is fetched until then. The headlines are kept in this browser for 15 minutes and checked
  again every 15 minutes while the bar stays open; it remembers being left open. Where the list
  cannot load (GitHub Pages, a file opened from disk, Blizzard not answering) the bar says so and
  links to Blizzard News; the timers are never affected. Compact view and the pop-out leave it out.
- Realmwalkers are not tracked, and the README now says why: they were seasonal (every 15 minutes
  in a rotating region in Season 6, out of Pandemonium Ruptures in Season 14), neither runs in
  Season 15, and nothing in the game schedules them now. They will be looked at again when Season
  16's mechanics are announced.

## v0.7.3 (2026-10-25)

- How far ahead. A small dropdown beside Coming up's heading replaces "next 6 hours": 6, 12, 18 or
  24 hours, and for the World Boss 6 to 72 hours (24 by default, about seven spawns; 72 is about
  21). Each pick remembers its own.

- Add to calendar. A small pill beside Coming up's heading saves what the list shows (All, Starred
  or one event) as a calendar file (.ics) for Google Calendar, Outlook or Apple Calendar. Each start
  carries its prediction, labeled Predicted, and a reminder at your own reminder time for that event
  (10 minutes when none is set). A Helltide is its 55-minute window; a spawn, a 15-minute block.
  Importing again updates those starts instead of adding copies.
- Stars. A small ☆ beside each card's name stars that event; Coming up's ★ pick lists only the
  starred events (a day ahead when the World Boss is the only one), and says how to star when none
  is. Stars are kept in this browser, apart from reminders, and a pop-out window keeps in step
  with the main one (so do done marks and the other settings).

- Mark done. The World Boss and Legion cards can mark their last start done, for your own tracking:
  the card says "done, marked by you" (the tracker cannot see the game), Coming up dims that event,
  and the mark clears by itself when the next one starts. Undo clears it sooner.
- Reminders. 15, 10 or 5 minutes before for the World Boss, the Legion and the Helltide (and when a
  Helltide begins); before, the Legion offered 5 minutes and the Helltide only its start. An
  optional sound plays with each one, a short chime made in the page (nothing is fetched). The
  settings say reminders are not guaranteed and need the page open; system notifications stay opt-in.

## v0.7.2 (2026-10-25)

- Coming up by event. Pick All, Helltide, World Boss or Legion above the list. One event picked
  lists only its starts, each with what is predicted for it on a line of its own: the Helltide's
  regions, the World Boss's boss, the Legion's candidates. World Boss looks a whole day ahead (about
  seven spawns); the others six hours. The pick is remembered.

## v0.7.1 (2026-10-25)

- Six Legion candidates. The Legion card's Location reads "6 candidates · predicted": the group's
  four base-game sites and the two expansion sites of its turns (Siege of Chakhir Ruins or Cosmic
  Archives with one group, Of Souls and Spirits or Pirate Invasion with the other). Open it for all
  six; the expansion site the order predicts is listed first, labeled Predicted. Later predictions
  count the same way.
- Cosmic Archives seen in game. Its Legion appeared at its predicted turn once its stronghold was
  cleared, after earlier turns showed no second Legion, so its line now says "shows once its
  stronghold is cleared". All four expansion sites have now been seen in game.

## v0.7.0 (2026-10-24)

- Expansion Legion intelligence. An expansion-region Legion runs beside the base-game one, and the
  Legion card now predicts its site, provisionally: one per Legion in a fixed order of four,
  repeating every 100 minutes (Siege of Chakhir Ruins, Of Souls and Spirits in Nahantu; Cosmic
  Archives, Pirate Invasion in Skovos), fitted to in-game checks. It sits inside the folded
  "4 candidates", on its own line, labeled Predicted. Coming up notes each Legion start's
  expansion region ("Legion starts (also Skovos)"), and Later predictions and About this card cover
  it.
  No Cosmic Archives marker has been seen in game, so its line says its visibility may depend on
  campaign or stronghold progress. A Legion you log as seen replaces the prediction. The radar
  lights nothing for it; the base-game countdown, groups and candidates are unchanged. The order
  can be switched off in the data on its own.
- Legion sites. Nahantu's Legions are Siege of Chakhir Ruins and Of Souls and Spirits (the earlier
  Chakhir, Viz-jun and Basin of Souls entries were two events under three names); Skovos's Pirate
  Invasion and Cosmic Archives are added. Twelve sites, matching the game's own list.
- Coming up looks 6 hours ahead (it showed at most 10 starts, under 3 hours). On a narrow screen a
  Legion row's "(also ...)" moves to the next line whole instead of splitting.

## v0.6.0 (2026-10-24)

- Helltide region predictions. The Helltide card names the region of the Helltide in progress,
  base-game and expansion, labeled Predicted, and the Event Radar lights it with a dashed,
  breathing outline marked (Predicted). The base-game Helltide moves one region along a fixed cycle
  every hour (Fractured Peaks, Scosglen, Dry Steppes, Kehjistan, Hawezar): community trackers'
  records of the current region fit it in every recorded hour since 2026-04-29 19:00 UTC (2,083
  hours). The expansion Helltide follows an hourly pattern (Skovos, none, Nahantu, none) with fewer
  checks behind it. Later Helltides' regions are under "Later predictions".
- Legion sites. The Legion card's Location reads "4 candidates · predicted"; open it for the
  sites. The base-game Legion comes from one of two groups of four, and the group alternates every
  Legion (community tracker records fit every recorded Legion since 2026-03-18). Which site it is,
  is not predicted, so the radar shows a Legion dot only for a site seen in game. An expansion
  Legion (Nahantu, Skovos) can run at the same time; one you log shows beside the candidates.
  Chakhir and Viz-jun (Nahantu) are now Legion sites in the data.
- Helltide is here: during a Helltide, select a region on the radar and mark it in one click. It
  lights as seen until the Helltide ends, and the card shows it. A mark corrects its own Helltide
  only; it does not move the cycle.
- When to look: from an hour before a World Boss the card says "Check in-game map for boss and
  location", and from ten minutes before a Legion "Check in-game map for exact location"; the hint
  goes when the event starts.
- World Boss arenas are no longer predicted, nor the region of a double spawn's second boss: no
  arena order holds in tracker records. The boss is still predicted, and the arena list stays.
- Less on the cards: a Boss or Location row with nothing known yet stays hidden (the reason is under
  About this card).
- The README screenshot shows v0.6.

## v0.5.0 (2026-10-24)

- World Boss predictions. The card names the boss and arena of the next spawn, labeled Predicted
  (later spawns' predictions are folded under "Later predictions"), and the Event Radar lights the
  arena's region with a gold dot marked (Predicted). They follow the 8-spawn boss order community
  trackers publish, with each spawn's arena, pinned to a spawn checked in game; each pin is used
  for 7 days, because first-hand reports show the order shifting between weeks. At a double spawn the second boss's region is predicted too (Nahantu and
  Skovos in turn); which boss it is, is not.
- What you see beats what is predicted: a boss you log for a spawn shows as seen, and the rotation
  re-pins to it in your browser. A boss someone told you about does neither; it stays in the
  prediction's note.
- Predictions say Predicted everywhere (cards, radar, phone summary), instead of Inferred.

## v0.4.0 (2026-10-24)

- What you log shows on the cards: the boss and arena you logged for a World Boss spawn, the
  region you marked for the Helltide in progress, the site of a Legion. Each says whether you saw
  it or someone told you, and it clears when that event is over. The World Boss card keeps what
  was seen on its Last line.
- Every fourth World Boss brings a second one in an expansion region. The card, its list of later
  spawns and Coming up say so (Inferred: every dated first-hand report of two at once since
  October 2024 falls on these spawns; Blizzard does not document it).
- Order predictions, from sightings only. The tracker looks for a repeating order of World Boss
  bosses and arenas, Helltide regions (base-game and expansion regions apart, since both can run
  at once) and Legion sites. An order counts only after it predicts 3 or more later sightings right,
  none wrong, with a lucky match under 1%; it is then Inferred, never Confirmed. A sighting that
  breaks it withdraws it and learning starts again from there. Orders can also be registered from a
  source (data/rotations.json) and are shown only once later sightings bear them out. None is
  registered or inferred today: the research found no order that holds.
- The Sanctuary Atlas is now the Sanctuary Event Radar: the seven regions at a glance, with a
  breathing orange-red outline on each region that has a Helltide on, a gold dot (boss and time)
  for the next World Boss from 30 minutes before (15 or 60 in the settings), and a violet dot for
  the next Legion from 10 minutes before. Markers pulse only when their event is close; nothing
  moves under reduced motion. A region lights only when its event's place is known, seen in game
  or predicted by an order the sightings bear out (labeled Inferred); a report, an unchecked
  third-party prediction or a region that merely has an arena never lights it, and lights go out
  when the event is over. The cards follow the same rule, so they tell the same story: a report
  nobody checked shows only as a note ("reported: ..., not checked"), and places show with their
  region ("Seared Basin, Kehjistan"). On a phone, where the labels in the drawing are too small,
  the lit events are also written out under it, one line per event type.
- A region's details (secondary) list its places and Helltide chest spots: "Active" when someone
  marked them during this Helltide, or "Not verified now", never "inactive". A mark lasts until the
  chests move (players report about half an hour in) or the Helltide ends. Chest types: Tortured
  Gift of Mysteries, Hell's Prize, and the other Tortured Gifts.
- Sightings record whether you saw it yourself or were told (only your own sightings count as
  evidence), the realm, Hardcore, and the chest type. Files are version 2; version 1 files still
  import. Records with unknown values, markup or out-of-range placements are refused or kept as
  plain text.
- The World Boss, Helltide and Legion notes say what the research found: no source documents or
  claims an order for any of them.
- The overview places the regions as published descriptions do: Scosglen in the north, the Dry
  Steppes and Kehjistan in the west, the Fractured Peaks toward the middle, Hawezar in the
  south-east, Nahantu the southernmost with its north-east reaching Hawezar, and the Skovos islands
  off Nahantu's western coast. A test checks each placement against its source.
- The World Boss and Legion start-time sources link to the README's explanation instead of naming
  a file that is not published.
- The README screenshot shows v0.4.
- Ashava is Confirmed in the World Boss roster, seen in game on 2026-10-24.
- A sighting can note where a prediction was first shown, apart from whether it was checked in
  game; one that was not checked is never used as evidence or shown on a card. Reports kept in the
  tracker's own data are not shown on the cards either; only your own are.
- The 8-spawn World Boss order other trackers publish is registered to be tested (it predicts
  nothing until our in-game sightings bear it out). Dated first-hand reports fit one place in it
  for two days at most.
- A start time's confirmation counts distinct spawns, dated by the spawn: two records of one spawn
  (a double spawn, or the same one logged twice) count once.

## v0.3.0 (2026-10-24)

- Sanctuary Atlas replaces the schematic map: a stylized overview of the seven regions and an
  original illustration for each one (Fractured Peaks, Scosglen, Dry Steppes, Kehjistan, Hawezar,
  Nahantu and Skovos), opened from the overview with the mouse or keyboard, with a button back.
  All of it is drawn for this project and built into the page: no outside images, fonts, scripts
  or map services.
- Layers for waypoints, World Boss arenas, Legion sites and the regions that can host a Helltide.
  Each place shows its sources, its confidence and when its sources were checked. A place is
  pinned only when a source supports its position; none does yet, so every place is listed by
  name instead.
- Tests that the atlas art has no scripts or outside links, and browser checks for opening a
  region and going back on a phone.

## v0.2.0 (2026-10-23)

First public release, at radmagelabs.com/d4/ and radmageirl.github.io/d4-tracker/.

- Independence: every timer comes from rules kept in this repository (data/*.json); the page names
  and links no other tracker, and a test enforces it. The season panel links only Blizzard's pages.
- Data model: events, seasons and locations are JSON files where every record says Confirmed
  (Blizzard's own words, quoted, or our own sighting), Inferred, or Unknown, with its sources and
  the date it was checked. The build refuses data that breaks the rules.
- Confidence badges on every card and in the season panel; "How this is timed" shows Blizzard's
  quoted words and links; each card says how long ago its data was checked and flags it after 60
  days.
- Schedules can change on a date: the Season 16 Helltide split (base-game zones on the hour,
  expansion zones on the half hour) goes in as a dated schedule once Blizzard announces the date.
- Sightings log: record what the game showed (start time, boss, arena, region, chest spot) in the
  browser; export and import JSON files; sightings are checked against the schedule, and repeating
  rotations are reported only with enough evidence, never as proven.
- Map: Blizzard's published waypoints for each region, and a confidence badge on every arena and
  Legion site.
- The active event's card breathes (a slow glow in its color; steady under reduced motion), and the
  soonest event gets a quiet outline.
- Tab title countdown: the next event, or a chosen one, or off. Whole minutes in a background tab.
- Pop out: a small compact window for a second monitor, without changing the main window's view.
- Clock check: takes two readings of its own server's time 5 seconds apart and trusts a server time
  only if it moved in step with real time: Date when it advances, Date plus Age when only that
  advances (the cache in front of GitHub Pages sends the current time in Date together with the
  copy's Age). Frozen, jumping or malformed answers correct nothing. It checks again after the
  computer wakes or its clock is changed.
- The browser tests serve the page the way five kinds of server answer: no cache, a cache like
  GitHub's, a standard cache, a stale cache without Age, and inconsistent headers.
- The time zone is read live, so changing it while the page is open takes effect at once.
- Long-open tabs no longer keep every reminder they have fired.
- Renamed to d4-tracker (storage keys d4-tracker:v1:).
- A GitHub Pages workflow that runs by hand only, after the tests.
- Verification rules: an inferred start time becomes Confirmed only with 3 matching in-game starts
  on 2 different days and none against; a place is confirmed to exist by one sighting; a repeating
  order is never Confirmed from sightings. The data checks enforce all three, and the cards show the
  progress toward confirming a start time.
- Unknown details take one line ("Unknown · shown in game when it begins"); the full reasons and the
  rotation status are under "About this card".
- Log a sighting from the header or from any card (it opens for that event).
- The breathing glow is gentler and slower.
- Compact view in a narrow window lists one row per event, so a small pop-out never scrolls.
- The built page carries a Content-Security-Policy: nothing can load or connect outside its own
  address.
- Canonical address https://radmagelabs.com/d4/.

## v0.1 (unreleased)

First working version, local only.

- Helltide, World Boss and Legion cards: live countdowns that update every second, active or
  waiting state, when the current Helltide ends, the last World Boss and Legion start, and the next
  three starts of each.
- Schedules are calculated in the browser from Blizzard's cadences (Helltide hourly for 55
  minutes, World Boss every 3.5 hours, Legion every 25 minutes) and the cycle start points that
  community trackers agree on, checked 2026-10-23. Times are kept in UTC and shown in your time
  zone or in UTC, with a 12- or 24-hour clock.
- Helltide region, World Boss name and arena, and Legion location show as Unknown with the reason,
  since no public source forecasts them.
- The Helltide card notes the Season 16 change announced in the 3.3.0 PTR notes (expansion zones at
  :30); live servers keep the hourly schedule until then.
- Clock check: the page compares the computer's clock with its own web server's and corrects the
  countdowns when they differ by 2 seconds or more.
- Coming up: every start in the next four hours in one list.
- Season panel: the live season (Season 15, Season of Hell's Legacy) with its start and days in,
  the end and next season once announced, the Season 16 PTR window with a countdown, and every past
  season with its dates and length.
- Sanctuary map: an original schematic of the seven regions grouped by release, with layers for
  World Boss arenas, Legion sites and Helltide regions, and details with sources on selection. A
  two-column layout on phones.
- Reminders: World Boss 15, 10 or 5 minutes before, Legion 5 minutes before, Helltide when it
  begins, shown in the page and, with permission, as system notifications. The settings say what
  the browser can and cannot deliver.
- Settings: show or hide each card, compact view, dark or light theme, saved in this browser.
- Compact view keeps the cards short (countdown, time and progress only) however tall the window.
- The build is one self-contained file, dist/index.html, that runs when opened straight from disk
  with no web server, as well as on any host.
- Unit tests for the schedule math, boundaries, time zones, reminders, seasons and saved settings,
  and browser checks on the built site.
