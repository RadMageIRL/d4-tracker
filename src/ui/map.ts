// The Sanctuary Event Radar: an original vector overview of Sanctuary's regions, lit by what is
// known about each event, with a status strip above it that names every running and next event,
// its countdown and where it is.
//
// One vocabulary everywhere: seen in game (solid), Predicted (dashed), and "one of these" (dotted:
// the event is in one of a few regions, which one is not known). Nothing lights without evidence;
// the map gains detail as predictions and sightings allow, and stays useful with none.
//
// Places have no positions on the drawing (none is supported by a source), so they are listed in a
// region's panel, never pinned.
import { ATLAS_ART } from '../data/atlas-art';
import { BIOME, CONTINENT_REGIONS, OVERVIEW_LAYOUT, OVERVIEW_VIEWBOX } from '../data/atlas-layout';
import type { MapData, MapMarker, MapRegion } from '../data/map';
import type { ChestSpot, ChestState } from '../engine/chests';
import type { TrackId } from '../engine/events';
import { clockTime } from '../engine/format';
import type { RadarBasis, RadarKind, RadarLight } from '../engine/radar';
import { RADAR_IDS, type RadarId } from '../store/prefs';
import { badge, confidenceBadge, type ViewContext } from './cards';
import { h, nodes, s, setText } from './dom';

export interface ChestView extends ChestSpot {
  state: ChestState;
}

/** One part of a strip row: a place or a boss, and how it is known. */
export interface StripPart {
  text: string;
  basis: RadarBasis | 'unknown';
}

/** One row of the status strip: an event in progress or next, its countdown and where it is. */
export interface StripRow {
  kind: RadarKind;
  track?: TrackId;
  /** "Base-game Helltide", "World Boss", "Legion". */
  label: string;
  /** The live countdown: "23:10 left" or "in 12:40". */
  count: string;
  /** When: "ends 8:00 PM" or "8:10 PM". */
  when: string;
  where: StripPart[];
  /** The regions this row is about, for highlighting them together. */
  regions: string[];
  /** The start is close, or the event is under way: worth attention now. */
  hot: boolean;
}

export interface MapHooks {
  /** What the radar lights now (src/engine/radar.ts): the same rule as the cards. */
  radar: () => RadarLight[];
  /** The status strip's rows, for the events switched on. */
  strip: () => StripRow[];
  /** Which events the radar shows. */
  radarOn: () => Record<RadarId, boolean>;
  setRadar: (id: RadarId, on: boolean) => void;
  /** Chest spots in one region, with their state now. */
  chests: (regionId: string) => ChestView[];
  /** The Helltide this region belongs to (base game, or Nahantu or Skovos) is in progress. */
  helltideActiveIn: (regionId: string) => boolean;
  /** Record that the Helltide in progress is in this region, seen in game. */
  markHelltide: (regionId: string) => void;
  markActive: (spot: ChestView) => void;
  addSpot: (regionId: string) => void;
  chestTypeName: (id: string) => string;
  ctx: () => ViewContext;
}

const KIND_LABEL: Record<RadarId, string> = { helltide: 'Helltide', worldBoss: 'World Boss', legion: 'Legion' };
const BASIS_WORD: Record<RadarBasis, string> = { seen: 'Seen in game', predicted: 'Predicted', possible: 'One of these' };

/** A spawn pulses in its last stretch before it starts, and while it is under way. */
export const PULSE_BEFORE_MS = { worldBoss: 30 * 60000, legion: 10 * 60000 };

/** Run on click, and on Enter or Space for keyboard users. */
function activate(el: Element, run: () => void): void {
  el.addEventListener('click', (e) => { e.stopPropagation(); run(); });
  el.addEventListener('keydown', (e) => {
    const k = (e as KeyboardEvent).key;
    if (k === 'Enter' || k === ' ') { e.preventDefault(); run(); }
  });
}

export class SanctuaryMap {
  readonly el: HTMLElement;
  private strip = h('div', { class: 'radar-strip', role: 'list', 'aria-label': 'Events now and next' });
  private chips = h('div', { class: 'radar-key', role: 'group', 'aria-label': 'Events on the map' });
  private holder = h('div', { class: 'radar-map' });
  private hover = h('div', { class: 'radar-hover', role: 'tooltip', hidden: true });
  private panel = h('div', { class: 'map-info', 'aria-live': 'polite' });
  private toggles = new Map<RadarId, { label: HTMLLabelElement; input: HTMLInputElement }>();
  private keys = h('span', { class: 'radar-basis' });
  /** The region whose panel is open, or null. */
  private selected: string | null = null;
  /** The region under the pointer or keyboard focus, for the hover card. */
  private hovered: string | null = null;
  private stateKey = '';
  private stripKey = '';

  constructor(private data: MapData, private hooks: MapHooks) {
    for (const id of RADAR_IDS) {
      const input = h('input', { type: 'checkbox', checked: hooks.radarOn()[id] });
      input.addEventListener('change', () => { hooks.setRadar(id, input.checked); this.refresh(); });
      const label = h('label', { class: `chip ${id}` }, input, h('span', { class: 'swatch' }), KIND_LABEL[id]);
      this.toggles.set(id, { label, input });
      this.chips.append(label);
    }
    this.chips.append(this.keys);
    this.el = h('div', {},
      h('div', { class: 'radar-head' }, h('h2', { id: 'map-title' }, 'Sanctuary Event Radar'), this.chips),
      this.strip,
      h('div', { class: 'radar-stage' }, this.holder, this.hover),
      h('p', { class: 'radar-note' }, data.banner),
      this.panel,
    );
    this.el.addEventListener('keydown', (e) => {
      if ((e as KeyboardEvent).key === 'Escape' && this.selected) { this.select(null); }
    });
    this.refresh();
  }

  /** Called every tick: the strip's countdowns each second; the drawing only when what it shows changed. */
  update(): void {
    this.updateStrip();
    if (this.currentKey() !== this.stateKey) this.refresh();
    else this.updateHover();
  }

  private ctx(): ViewContext { return this.hooks.ctx(); }

  private at(ms: number): string {
    const c = this.ctx();
    return clockTime(ms, c.timeZone, c.clock);
  }

  private regionName(id: string): string {
    return this.data.regions.find((r) => r.id === id)?.name ?? id;
  }

  /** The lights shown: the events switched on. */
  private lights(): RadarLight[] {
    const on = this.hooks.radarOn();
    return this.hooks.radar().filter((l) => on[l.kind]);
  }

  private pulsing(l: RadarLight, nowMs: number): boolean {
    return l.kind !== 'helltide' && l.basis !== 'possible' && nowMs >= l.startMs - PULSE_BEFORE_MS[l.kind];
  }

  /** Whole minutes left of a Helltide (the drawing changes once a minute; the strip has the seconds). */
  private minutesLeft(l: RadarLight, nowMs: number): number {
    return Math.max(1, Math.ceil((l.untilMs - nowMs) / 60000));
  }

  private currentKey(): string {
    const now = this.ctx().nowMs;
    const all = this.hooks.radar();
    const lights = this.lights().map((l) => [l.kind, l.track, l.region, l.label, l.basis, l.startMs, l.extra,
      l.kind === 'helltide' ? this.minutesLeft(l, now) : this.pulsing(l, now)].join(':'));
    const c = this.ctx();
    return [this.selected, lights.join(','), RADAR_IDS.map((k) => all.some((l) => l.kind === k)).join(''), c.timeZone, c.clock].join('#');
  }

  private refresh(): void {
    this.stateKey = this.currentKey();
    const all = this.hooks.radar();
    const on = this.hooks.radarOn();
    // A kind's switch shows only when something of that kind can light (or it was switched off).
    for (const [id, t] of this.toggles) {
      t.input.checked = on[id];
      t.label.hidden = on[id] && !all.some((l) => l.kind === id);
    }
    const lights = this.lights();
    const bases = new Set(lights.map((l) => l.basis));
    this.keys.replaceChildren(...(['seen', 'predicted', 'possible'] as RadarBasis[]).filter((b) => bases.has(b))
      .map((b) => h('span', { class: `key ${b}` }, h('span', { class: 'mark', 'aria-hidden': 'true' }), BASIS_WORD[b])));
    this.draw(lights);
    this.renderPanel();
    this.updateHover();
  }

  // The status strip

  private updateStrip(): void {
    const rows = this.hooks.strip();
    const key = rows.map((r) => [r.kind, r.track, r.label, r.when, r.hot, r.where.map((w) => `${w.basis}${w.text}`).join('/')].join('|')).join('#');
    if (key !== this.stripKey) {
      this.stripKey = key;
      this.strip.replaceChildren(...rows.map((r) => {
        const row = h('div', {
          class: `strip-row ${r.kind}${r.hot ? ' hot' : ''}`, role: 'listitem', 'data-kind': r.kind, 'data-track': r.track ?? null,
          'data-regions': r.regions.join(' '),
        },
          h('span', { class: 'strip-label' }, r.label),
          h('span', { class: 'strip-count' }, r.count),
          h('span', { class: 'strip-when' }, r.when),
          h('span', { class: 'strip-where' }, ...r.where.flatMap((w, i) => [
            i ? h('span', { class: 'sep', 'aria-hidden': 'true' }, ' · ') : null,
            h('span', { class: `where ${w.basis}` }, w.text, w.basis === 'predicted' ? h('span', { class: 'tag' }, ' Predicted') : null),
          ])));
        // Pointing at a row lights its regions on the drawing.
        row.addEventListener('pointerenter', () => this.emphasize(r.regions));
        row.addEventListener('pointerleave', () => this.emphasize([]));
        return row;
      }));
    }
    rows.forEach((r, i) => { const c = this.strip.children[i]?.querySelector('.strip-count'); if (c) setText(c, r.count); });
    this.strip.hidden = rows.length === 0;
  }

  private emphasize(regions: string[]): void {
    for (const g of this.holder.querySelectorAll<SVGGElement>('.atlas-region')) g.classList.toggle('emph', regions.includes(g.dataset.region ?? ''));
  }

  // The drawing

  /** The other regions of a possible light's set: one event in one of them, not one in each. */
  private others(l: RadarLight, lights: RadarLight[]): string[] {
    return lights.filter((x) => x.kind === l.kind && x.basis === 'possible' && x.startMs === l.startMs && x.track === l.track
      && !!x.extra === !!l.extra && x.region !== l.region).map((x) => this.regionName(x.region));
  }

  /** One line of text for a light on the drawing. */
  private rowText(l: RadarLight, lights: RadarLight[], nowMs: number): string {
    if (l.kind === 'helltide') {
      // "Helltide here or in Skovos": two dotted outlines never read as two Helltides.
      const left = `${this.minutesLeft(l, nowMs)} min left`;
      if (l.basis === 'possible') return `Helltide here or in ${this.others(l, lights).join(' or ') || 'another region'} · ${left}`;
      return `Helltide · ${left}${l.basis === 'predicted' ? ' · Predicted' : ''}`;
    }
    const name = l.kind === 'worldBoss' ? (l.extra ? 'Second World Boss' : 'World Boss') : 'Legion';
    if (l.basis === 'possible') return `◇ ${name} ${this.at(l.startMs)} · 1 of ${this.others(l, lights).length + 1} regions`;
    const what = l.label ?? name;
    return `${l.basis === 'seen' ? '◆' : '◇'} ${what} ${this.at(l.startMs)}${l.basis === 'predicted' ? ' · Predicted' : ''}`;
  }

  /** A full sentence for a light, for the hover card, the panel and screen readers. */
  private describe(l: RadarLight, lights: RadarLight[]): string {
    const region = this.regionName(l.region);
    const how = l.basis === 'seen' ? 'seen in game' : l.basis === 'predicted' ? 'Predicted' : 'one of these regions, not known which';
    if (l.kind === 'helltide') {
      const others = lights.filter((x) => x.kind === 'helltide' && x.basis === 'possible' && x.track === l.track && x.region !== l.region).map((x) => this.regionName(x.region));
      const where = l.basis === 'possible' ? `in ${[region, ...others].join(' or ')}` : `in ${region}`;
      return `Helltide ${where}, until ${this.at(l.untilMs)}: ${how}`;
    }
    const what = l.kind === 'worldBoss' ? `${l.extra ? 'Second World Boss' : 'World Boss'}${l.label && l.basis !== 'possible' ? `: ${l.label}` : ''}`
      : `Legion${l.label ? `: ${l.label}` : ''}`;
    return `${what}, ${region}, ${this.at(l.startMs)}: ${how}`;
  }

  private draw(lights: RadarLight[]): void {
    const now = this.ctx().nowMs;
    const svg = s('svg', {
      class: 'map-svg atlas-overview', viewBox: `0 0 ${OVERVIEW_VIEWBOX.width} ${OVERVIEW_VIEWBOX.height}`, role: 'group',
      'aria-label': 'Sanctuary event radar. Select a region for its events and places.',
    });
    svg.innerHTML = (ATLAS_ART.sanctuary ?? '').replace(/^[\s\S]*?<svg[^>]*>|<\/svg>\s*$/g, '');
    const land = s('g', { class: 'atlas-regions' });
    const continent = s('g', { 'clip-path': 'url(#atlas-coast)' });
    // Each region's own outline as a clip, so a light's stroke stays inside its region (half of it
    // shows, on every edge alike) and follows the coast where the region meets the sea.
    const clips = s('defs', {});
    const lit = s('g', { class: 'radar-lights', 'clip-path': 'url(#atlas-coast)' });
    const litIslands = s('g', { class: 'radar-lights' });
    const overlay = s('g', { class: 'radar-overlay' });
    for (const r of this.data.regions) {
      const { x, y, d } = OVERVIEW_LAYOUT[r.id]!;
      const here = lights.filter((l) => l.region === r.id);
      const helltide = here.find((l) => l.kind === 'helltide' && l.basis === 'seen') ?? here.find((l) => l.kind === 'helltide' && l.basis === 'predicted')
        ?? here.find((l) => l.kind === 'helltide');
      const summary = here.length ? here.map((l) => this.describe(l, lights)).join('. ') : 'nothing known here right now';
      const group = s('g', {
        class: ['atlas-region', r.id, CONTINENT_REGIONS.includes(r.id) ? '' : 'island', helltide ? `helltide-${helltide.basis}` : '',
          this.selected === r.id ? 'selected' : ''].filter(Boolean).join(' '),
        'data-region': r.id, tabindex: 0, role: 'button', 'aria-pressed': String(this.selected === r.id),
        'aria-label': `${r.name}: ${summary}. Select for details.`,
      },
        // The land's color (the stylesheet's, per theme) and its texture.
        s('path', { class: 'region-land', d }),
        s('path', { class: 'region-tex', d, fill: `url(#bio-${BIOME[r.id] ?? 'rocks'})` }));
      clips.append(s('clipPath', { id: `region-clip-${r.id}` }, s('path', { d })));
      if (helltide) {
        const onCoast = CONTINENT_REGIONS.includes(r.id);
        (onCoast ? lit : litIslands).append(s('g', { class: `region-lit helltide-${helltide.basis}`, 'clip-path': `url(#region-clip-${r.id})`, 'data-region': r.id },
          s('path', { class: 'region-light', d }),
          onCoast ? s('use', { href: '#atlas-coastline', class: 'region-light coast' }) : null));
      }
      activate(group, () => this.select(this.selected === r.id ? null : r.id));
      group.addEventListener('pointerenter', (e) => { if ((e as PointerEvent).pointerType === 'mouse') this.showHover(r.id); });
      group.addEventListener('pointerleave', () => this.showHover(null));
      group.addEventListener('focus', () => this.showHover(r.id));
      group.addEventListener('blur', () => this.showHover(null));
      (CONTINENT_REGIONS.includes(r.id) ? continent : land).append(group);

      overlay.append(s('text', { class: 'atlas-label', x, y, 'text-anchor': 'middle', 'data-region': r.id }, r.name));
      // Rows under the name (above it near the bottom edge): the Helltide, then each spawn.
      const rows = [...here.filter((l) => l.kind === 'helltide'), ...here.filter((l) => l.kind === 'worldBoss'), ...here.filter((l) => l.kind === 'legion')]
        .filter((l, i, list) => l.kind !== 'helltide' || list.findIndex((m) => m.kind === 'helltide') === i);
      const up = y + 16 + 15 * rows.length > OVERVIEW_VIEWBOX.height - 4;
      rows.forEach((l, i) => {
        overlay.append(s('text', {
          class: `radar-row ${l.kind} ${l.basis}${this.pulsing(l, now) ? ' pulse' : ''}`, x, y: up ? y - 18 - 15 * i : y + 17 + 15 * i,
          'text-anchor': 'middle', 'data-region': r.id,
        }, this.rowText(l, lights, now)));
      });
    }
    land.prepend(continent);
    svg.append(clips, land, s('use', { href: '#atlas-coastline', class: 'atlas-coastline' }), s('use', { href: '#atlas-islands', class: 'atlas-coastline' }),
      lit, litIslands, overlay);
    // The drawing is rebuilt when what it shows changes (once a minute while a Helltide runs): a
    // region that had keyboard focus keeps it.
    const active = document.activeElement;
    const focused = active && this.holder.contains(active) ? active.getAttribute('data-region') : null;
    this.holder.replaceChildren(svg);
    if (focused) svg.querySelector<SVGGElement>(`.atlas-region[data-region="${focused}"]`)?.focus({ preventScroll: true });
  }

  // The hover card (pointer and keyboard focus) and the selected region's panel

  private showHover(id: string | null): void {
    this.hovered = id;
    this.updateHover();
  }

  private updateHover(): void {
    const id = this.hovered;
    if (!id || id === this.selected) { this.hover.hidden = true; return; }
    const lights = this.lights();
    const here = lights.filter((l) => l.region === id);
    const lines = here.map((l) => h('li', { class: `${l.kind} ${l.basis}` }, this.describe(l, lights)));
    this.hover.replaceChildren(
      h('strong', {}, this.regionName(id)),
      lines.length ? h('ul', {}, ...lines) : h('p', {}, 'Nothing known here right now.'),
      h('p', { class: 'hint' }, 'Select for its places and chest spots.'));
    const lay = OVERVIEW_LAYOUT[id]!;
    // Over the region's label, kept inside the drawing.
    const fx = lay.x / OVERVIEW_VIEWBOX.width;
    const fy = lay.y / OVERVIEW_VIEWBOX.height;
    this.hover.style.left = `${Math.min(70, Math.max(2, fx * 100 - 14))}%`;
    this.hover.style.top = `${fy * 100}%`;
    this.hover.classList.toggle('above', fy > 0.55);
    this.hover.hidden = false;
  }

  private select(id: string | null): void {
    this.selected = id;
    this.hovered = null;
    this.refresh();
    if (id) this.panel.scrollIntoView?.({ block: 'nearest' });
  }

  private renderPanel(): void {
    const id = this.selected;
    const r = id ? this.data.regions.find((x) => x.id === id) : undefined;
    if (!r) { this.panel.replaceChildren(); this.panel.hidden = true; return; }
    this.panel.hidden = false;
    const lights = this.lights();
    const here = lights.filter((l) => l.region === r.id);
    const close = h('button', { class: 'link', type: 'button' }, 'Close');
    close.addEventListener('click', () => this.select(null));
    // One click when the game shows the Helltide here: the region lights until that Helltide ends.
    const seenHere = here.some((l) => l.kind === 'helltide' && l.basis === 'seen');
    let mark: HTMLButtonElement | null = null;
    if (r.helltide && this.hooks.helltideActiveIn(r.id) && !seenHere) {
      mark = h('button', { class: 'btn small helltide-mark', type: 'button', title: 'The game shows the Helltide in this region now' }, 'Helltide is here');
      mark.addEventListener('click', () => this.hooks.markHelltide(r.id));
    }
    this.panel.replaceChildren(...nodes(
      h('div', { class: 'panel-head' }, h('h3', {}, r.name), h('span', { class: 'muted' }, `${r.terrain} · ${r.note.replace(/\.$/, '')}`), close),
      here.length
        ? h('ul', { class: 'radar-events' }, ...here.map((l) => h('li', { class: `${l.kind} ${l.basis}` }, this.describe(l, lights))))
        : h('p', { class: 'muted' }, 'Nothing known here right now. A region lights when its event is seen in game, predicted, or narrowed down to a few regions.'),
      mark ? h('div', { class: 'options' }, mark) : null,
      r.helltide ? h('p', { class: 'muted small' }, r.helltideNote) : null,
      this.placesSection(r),
      this.chestSection(r),
    ));
  }

  private placesSection(r: MapRegion): HTMLElement {
    const markers = this.data.markers.filter((m) => m.regionId === r.id);
    const order: MapMarker['layer'][] = ['legion', 'worldBoss', 'waypoint'];
    markers.sort((a, b) => order.indexOf(a.layer) - order.indexOf(b.layer));
    return h('details', { class: 'places' },
      h('summary', {}, `Places in ${r.name} `, h('span', { class: 'note' }, String(markers.length))),
      h('ul', { class: 'atlas-location-list' }, ...markers.map((m) => h('li', { class: `location-item ${m.layer}`, title: m.detail },
        `${typeLabel(m.layer)}: ${m.name} `, confidenceBadge(m.confidence)))),
      h('p', { class: 'atlas-placement-note' }, 'Listed, not pinned: no source supports a position on this drawing.'));
  }

  private chestSection(r: MapRegion): HTMLElement | null {
    if (!r.helltide) return null;
    const spots = this.hooks.chests(r.id);
    const add = h('button', { class: 'btn small', type: 'button' }, 'Add a chest spot');
    add.addEventListener('click', () => this.hooks.addSpot(r.id));
    const active = this.hooks.helltideActiveIn(r.id);
    return h('section', { class: 'chest-section', 'aria-label': `Helltide chests in ${r.name}` },
      h('h4', {}, 'Helltide chests ', h('span', { class: 'note' }, `${spots.length} spot${spots.length === 1 ? '' : 's'}`)),
      spots.length ? h('ul', { class: 'chest-list' }, ...spots.map((c) => this.chestRow(c, active))) : null,
      h('div', { class: 'options' }, add),
      h('p', { class: 'atlas-placement-note' },
        'A spot you log stays listed for later Helltides. "Mark active now" lasts until that Helltide ends or its chests move (players have reported about half an hour in); "Not verified now" means nobody marked it, not that it is empty. Kept in this browser.'));
  }

  private chestRow(c: ChestView, helltide: boolean): HTMLElement {
    const ctx = this.ctx();
    const on = c.state.state === 'active';
    const stateText = c.state.state !== 'active' ? 'Not verified now'
      : `Active: ${c.state.basis === 'seen' ? 'you saw it' : 'reported to you'} at ${clockTime(c.state.seenMs, ctx.timeZone, ctx.clock)}, until about ${clockTime(c.state.untilMs, ctx.timeZone, ctx.clock)}`;
    const mark = h('button', {
      class: 'btn small', type: 'button', disabled: !helltide || (c.state.state === 'active' && c.state.basis === 'seen'),
      title: helltide ? 'You see it in game now' : 'No Helltide is in progress here',
    }, 'Mark active now');
    mark.addEventListener('click', () => { this.hooks.markActive(c); this.refresh(); });
    return h('li', { class: on ? 'active' : '' },
      h('span', { class: `location-item chest${on ? ' active' : ''}` }, c.name, h('span', { class: 'note' }, ` · ${this.hooks.chestTypeName(c.type)}`), ' ', badge('Spot', c.confidence)),
      h('span', { class: `chest-state${on ? ' active' : ''}` }, stateText), mark);
  }
}

function typeLabel(layer: MapMarker['layer']): string {
  return ({ worldBoss: 'World Boss arena', legion: 'Legion site', waypoint: 'Waypoint', helltide: 'Helltide' } as Record<string, string>)[layer] ?? layer;
}

