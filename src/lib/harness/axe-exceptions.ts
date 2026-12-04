import type { AxeException } from '$lib/testing/axe';

/**
 * Named serious/critical waivers for the /dev/harness grid.
 * Selectors use `[data-harness-cell]` — no hashed Svelte classes.
 * QA-AXE-004 (LetterEditor name) and QA-AXE-005 (BusyBar name) were fixed in U-F0-8.
 * QA-AXE-006 (dark error contrast) was cleared by M3 tokens + Uno in U-F2-2.
 */
export const HARNESS_AXE_EXCEPTIONS: readonly AxeException[] = [];
