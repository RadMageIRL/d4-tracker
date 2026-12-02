import { describe, expect, it } from 'vitest';
import { MAP_DATA } from '../src/data';
import { ATLAS_ART } from '../src/data/atlas-art';
import { BIOME } from '../src/data/atlas-layout';

const ids = MAP_DATA.regions.map((r) => r.id);

describe('map data', () => {
  it('has the seven regions as of Lord of Hatred', () => {
    expect(MAP_DATA.regions.map((r) => r.name)).toEqual(
      ['Fractured Peaks', 'Scosglen', 'Dry Steppes', 'Hawezar', 'Kehjistan', 'Nahantu', 'Skovos']);
  });

  it('attaches every marker to a region that exists, with a source', () => {
    for (const m of MAP_DATA.markers) {
      expect(ids).toContain(m.regionId);
      expect(m.source?.length ?? 0).toBeGreaterThan(10);
    }
  });

  it('lists exactly one World Boss arena per region', () => {
    const arenas = MAP_DATA.markers.filter((m) => m.layer === 'worldBoss').map((m) => m.regionId);
    expect([...arenas].sort()).toEqual([...ids].sort());
  });

  it('has one original local SVG, the overview, small, with nothing from outside', () => {
    expect(Object.keys(ATLAS_ART)).toEqual(['sanctuary']);
    const svg = ATLAS_ART.sanctuary!;
    expect(svg).toMatch(/<svg/);
    expect(svg).not.toMatch(/<(script|image|foreignObject)\b|\b(?:href|src)=["']https?:/i);
    expect(svg.length).toBeLessThan(10000);
    // The drawing gives the coastline the regions are clipped to, and every texture they use.
    expect(svg).toMatch(/<clipPath id="atlas-coast">/);
    for (const b of new Set(Object.values(BIOME))) expect(svg).toContain(`id="bio-${b}"`);
  });

  it('keeps places without supported display coordinates in the list', () => {
    expect(MAP_DATA.markers.every((m) => m.position === undefined)).toBe(true);
    expect(MAP_DATA.markers.some((m) => m.layer === 'waypoint')).toBe(true);
  });
});
