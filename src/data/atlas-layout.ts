// Where each region sits on the Sanctuary overview (the SVG's own units, 760 x 476). An original
// drawing, not the game's map: only the regions' places relative to each other are meant, and
// tests/atlas-geography.test.ts checks those against what published sources say (see that file).
//
// The six continent regions are one partition: neighbors share their border points, and each
// outline reaches past the coast where it meets the sea (the drawing clips it to the coastline in
// src/assets/atlas/sanctuary.svg). Skovos is its own islands. Generated with
// local/scripts/atlas/overview.py, which also writes the drawing.
//
// x, y: the label's center. d: the region's outline (absolute M and L commands only).

export interface OverviewRegion {
  x: number;
  y: number;
  d: string;
}

export const OVERVIEW_VIEWBOX = { width: 760, height: 476 };

/** Regions drawn inside the coastline (clipped to it); the others are islands. */
export const CONTINENT_REGIONS = ['scosglen', 'fractured_peaks', 'dry_steppes', 'kehjistan', 'hawezar', 'nahantu'];

export const OVERVIEW_LAYOUT: Record<string, OverviewRegion> = {
  // The northernmost region, north-west of the Fractured Peaks.
  scosglen: { x: 252, y: 84, d: 'M30 0 L560 0 L470 95 L395 128 L300 140 L200 118 L30 125 Z' },
  // The north and middle, east of the Dry Steppes and Kehjistan, beside Hawezar.
  fractured_peaks: { x: 500, y: 150, d: 'M300 140 L395 128 L470 95 L560 0 L760 0 L760 150 L530 160 L445 268 L330 296 L318 236 Z' },
  // The west side, south of Scosglen.
  dry_steppes: { x: 168, y: 186, d: 'M30 125 L200 118 L300 140 L318 236 L180 252 L30 245 Z' },
  // The west side, below the Dry Steppes.
  kehjistan: { x: 176, y: 298, d: 'M30 245 L180 252 L318 236 L330 296 L250 345 L235 358 L30 356 Z' },
  // The south-east, beside the Fractured Peaks.
  hawezar: { x: 604, y: 268, d: 'M530 160 L760 150 L760 430 L520 430 L470 330 L445 268 Z' },
  // The southernmost region of the continent, in its south-west half; its north-east meets Hawezar.
  nahantu: { x: 368, y: 340, d: 'M330 296 L445 268 L470 330 L520 430 L250 430 L235 358 L250 345 Z' },
  // Islands off Nahantu's western coast.
  skovos: { x: 140, y: 391, d: 'M76 376 L104 364 L146 364 L186 372 L206 388 L196 404 L160 414 L118 412 L86 402 L70 390 Z M212 398 L226 392 L238 400 L232 412 L216 412 Z M40 404 L54 396 L64 404 L56 416 L42 414 Z' },
};

/** The texture each region is drawn with (patterns in the drawing's defs: bio-<name>). */
export const BIOME: Record<string, string> = {
  scosglen: 'forest', fractured_peaks: 'peaks', dry_steppes: 'grass', kehjistan: 'dunes', hawezar: 'swamp', nahantu: 'jungle', skovos: 'rocks',
};
