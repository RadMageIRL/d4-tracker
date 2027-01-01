// Streamer Mode's shared files: the same bytes in every RadMage Labs tracker, kept here as they
// come (streamer-core.js, streamer-dialog.js). They hand themselves over as a CommonJS module in
// the build and as a global in the dev server; this gives the rest of the app one typed way in.

import * as coreFile from './streamer-core.js';
import * as dialogFile from './streamer-dialog.js';

export interface StreamerItem { id: string; name: string; icon: string; short?: string; note?: string; list?: boolean; live?: boolean }
export interface StreamerRow {
  name?: string; short?: string; detail?: string; tag?: string; icon?: string;
  state: 'on' | 'next' | 'info' | 'none';
  until?: number; word?: string; text?: string; change?: number;
}
export interface StreamerSource {
  id: string; name: string; accent: string;
  clock?: object;
  defaults: string[];
  groups: { id: string; name: string; note?: string; items: StreamerItem[] }[];
  rows(id: string, nowMs: number, opts: { options: Record<string, string>; count: number }): StreamerRow[];
  theme: Record<string, string>;
}
interface Core { boot(source: StreamerSource): void; itemsOf(source: StreamerSource): StreamerItem[] }
interface Dialog { create(opts: { source: StreamerSource; now: () => number }): { open(opener: HTMLElement): void } }

const shared = globalThis as unknown as { Streamer: Core; StreamerDialog: Dialog };
const given = <T>(file: object): T | undefined => (file as { default?: T }).default;
shared.Streamer = given<Core>(coreFile) ?? shared.Streamer;
shared.StreamerDialog = given<Dialog>(dialogFile) ?? shared.StreamerDialog;

export const Streamer = shared.Streamer;
export const StreamerDialog = shared.StreamerDialog;
