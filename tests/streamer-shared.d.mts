// Types for streamer-shared.mjs, the checks every RadMage Labs tracker shares.
type Run = (name: string, fn: () => void) => void;
export const SHARED: string[];
export function fileTests(test: Run, dir: string, names?: string[]): void;
export function coreTests(run: Run, S: unknown): void;
export function readmeTests(run: Run, S: unknown, Source: unknown, readme: string): void;
export function sourceTests(run: Run, S: unknown, Source: unknown, options: { ids: string[]; from: number; days?: number; step?: number; sample?: (item: { id: string }) => boolean }): void;
