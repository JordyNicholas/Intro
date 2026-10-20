/** Playwright viewport for the U-F0-5 harness baseline. */
export const HARNESS_VISUAL_VIEWPORT = { width: 1280, height: 800 } as const;

/**
 * Low ratio for Linux Chromium antialiasing of Newsreader Variable.
 * A 320×200 cell is 64_000 pixels; 0.2% is ~128 fringe pixels.
 */
export const HARNESS_VISUAL_MAX_DIFF_PIXEL_RATIO = 0.002;

/**
 * pixelmatch YIQ threshold. Playwright default is 0.2, which lets
 * `--accent` #1e4d6b → #3a6a8a pass. 0.1 is the top of the 0.05–0.1
 * band that fails that token shift (QA #91) without treating Newsreader
 * fringe as a full-pixel change.
 */
export const HARNESS_VISUAL_THRESHOLD = 0.1;

export const HARNESS_VISUAL_NEGATIVE_ACCENT_CELL = 'btn-primary--default--light';
export const HARNESS_VISUAL_NEGATIVE_PADDING_CELL = 'chip-btn--default--light';
export const HARNESS_VISUAL_NEGATIVE_ACCENT = '#3a6a8a';
/** chip-btn uses Uno `px-3` (0.75rem); this is +1px on every side. */
export const HARNESS_VISUAL_NEGATIVE_CHIP_PADDING = '1px calc(0.75rem + 1px)';
