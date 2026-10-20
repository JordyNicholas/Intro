/** Playwright viewport for the U-F0-5 harness baseline. */
export const HARNESS_VISUAL_VIEWPORT = { width: 1280, height: 800 } as const;

/**
 * Low ratio for Linux Chromium antialiasing of Newsreader Variable.
 * A 320×200 cell is 64_000 pixels; 0.2% is ~128 fringe pixels.
 */
export const HARNESS_VISUAL_MAX_DIFF_PIXEL_RATIO = 0.002;

export const HARNESS_VISUAL_NEGATIVE_CELL = 'btn-primary--default--light';
