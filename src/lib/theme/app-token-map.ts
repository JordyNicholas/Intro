/**
 * U-F2-2: app aliases → generated M3 tokens (seed #1e4d6b).
 * `--rule` maps to `outline` (functional, ≥ 3:1), not `outline-variant`.
 */

export const APP_COLOR_ALIASES = {
	'--canvas': 'var(--md-sys-color-surface)',
	'--canvas-muted': 'var(--md-sys-color-surface-container-low)',
	'--surface': 'var(--md-sys-color-surface-container)',
	'--ink': 'var(--md-sys-color-on-surface)',
	'--ink-muted': 'var(--md-sys-color-on-surface-variant)',
	'--accent': 'var(--md-sys-color-primary)',
	'--accent-soft': 'var(--md-sys-color-primary-container)',
	'--rule': 'var(--md-sys-color-outline)',
	'--danger': 'var(--md-sys-color-error)',
	'--caution': 'var(--intro-caution)',
	'--on-accent': 'var(--md-sys-color-on-primary)',
	'--danger-wash': 'var(--md-sys-color-error-container)',
	'--caution-wash': 'var(--intro-caution-container)',
	'--ok-wash': 'var(--md-sys-color-secondary-container)'
} as const;

/** U-F2-2c: caution role, not a generator override. */
export const INTRO_CAUTION_ALIASES = {
	'--intro-caution': 'var(--md-sys-color-tertiary)',
	'--intro-caution-container': 'var(--md-sys-color-tertiary-container)'
} as const;

export const PAPER_COLOR_ALIASES = {
	'--canvas': 'var(--intro-paper-canvas)',
	'--canvas-muted': 'var(--intro-paper-canvas-muted)',
	'--surface': 'var(--intro-paper-surface)',
	'--ink': 'var(--intro-paper-ink)',
	'--ink-muted': 'var(--intro-paper-ink-muted)',
	'--accent': 'var(--intro-paper-accent)',
	'--accent-soft': 'var(--intro-paper-accent-soft)',
	'--rule': 'var(--intro-paper-rule)',
	'--danger': 'var(--intro-paper-danger)',
	'--caution': 'var(--intro-paper-caution)',
	'--on-accent': 'var(--intro-paper-on-accent)',
	'--danger-wash': 'var(--intro-paper-danger-wash)',
	'--caution-wash': 'var(--intro-paper-caution-wash)',
	'--ok-wash': 'var(--intro-paper-ok-wash)'
} as const;

export const M3_SEED = '#1e4d6b';
export const M3_PRIMARY_NOT = '#6750a4';

export const UI_FONT_STACK = "'Roboto Flex Variable', 'Roboto Flex', system-ui, sans-serif";

export const LIGHT_BACKDROP = '#181c2073';
export const DARK_BACKDROP = '#e0e3e873';
export const PAPER_BACKDROP = '#1a233073';

/** Material 3 type scale (px at 16px root → rem). */
export const M3_TYPE_SCALE = {
	'display-large': {
		size: '3.5625rem',
		lineHeight: '4rem',
		tracking: '-0.015625rem',
		weight: '400'
	},
	'display-medium': { size: '2.8125rem', lineHeight: '3.25rem', tracking: '0', weight: '400' },
	'display-small': { size: '2.25rem', lineHeight: '2.75rem', tracking: '0', weight: '400' },
	'headline-large': { size: '2rem', lineHeight: '2.5rem', tracking: '0', weight: '400' },
	'headline-medium': { size: '1.75rem', lineHeight: '2.25rem', tracking: '0', weight: '400' },
	'headline-small': { size: '1.5rem', lineHeight: '2rem', tracking: '0', weight: '400' },
	'title-large': { size: '1.375rem', lineHeight: '1.75rem', tracking: '0', weight: '400' },
	'title-medium': { size: '1rem', lineHeight: '1.5rem', tracking: '0.009375rem', weight: '500' },
	'title-small': { size: '0.875rem', lineHeight: '1.25rem', tracking: '0.00625rem', weight: '500' },
	'body-large': { size: '1rem', lineHeight: '1.5rem', tracking: '0.03125rem', weight: '400' },
	'body-medium': {
		size: '0.875rem',
		lineHeight: '1.25rem',
		tracking: '0.015625rem',
		weight: '400'
	},
	'body-small': { size: '0.75rem', lineHeight: '1rem', tracking: '0.025rem', weight: '400' },
	'label-large': { size: '0.875rem', lineHeight: '1.25rem', tracking: '0.00625rem', weight: '500' },
	'label-medium': { size: '0.75rem', lineHeight: '1rem', tracking: '0.03125rem', weight: '500' },
	'label-small': { size: '0.6875rem', lineHeight: '1rem', tracking: '0.03125rem', weight: '500' }
} as const;

export function typeScaleVar(
	role: keyof typeof M3_TYPE_SCALE,
	axis: 'size' | 'line-height' | 'tracking' | 'weight'
): string {
	return `--md-sys-typescale-${role}-${axis}`;
}
