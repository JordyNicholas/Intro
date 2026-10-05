import * as v from 'valibot';

/** Locked H2s — every INSTRUCTION.md must use this order. See templates/SCHEMA.md. */
export const INSTRUCTION_HEADINGS = [
	'Voice / language',
	'CV layout & formatting',
	'Cover-letter layout & formatting',
	'Exemplars',
	'Rules'
] as const;

export type InstructionHeading = (typeof INSTRUCTION_HEADINGS)[number];

/** ~2500 tokens at ~4 chars/token. */
export const MAX_INSTRUCTION_BODY_CHARS = 10_000;

export const ThemeHintsSchema = v.object({
	paper: v.optional(v.picklist(['a4', 'letter'])),
	density: v.optional(v.picklist(['air', 'balanced', 'compact'])),
	headingStyle: v.optional(v.picklist(['ruled', 'plain', 'accent'])),
	layout: v.optional(v.picklist(['us-classic', 'uk-education', 'europass', 'br-strategic'])),
	letterLength: v.optional(v.picklist(['standard', 'concise', 'brief']))
});

export type ThemeHints = v.InferOutput<typeof ThemeHintsSchema>;

export const InstructionSourceSchema = v.object({
	name: v.string(),
	org: v.string(),
	url: v.string(),
	notes: v.string(),
	referenceFile: v.optional(v.string())
});

export const InstructionFrontmatterSchema = v.object({
	id: v.string(),
	kind: v.picklist(['cv', 'letter']),
	name: v.string(),
	version: v.literal('v1'),
	lang: v.picklist(['en', 'pt']),
	status: v.picklist(['ready', 'stub']),
	companionId: v.optional(v.string()),
	source: InstructionSourceSchema,
	themeHints: v.optional(ThemeHintsSchema)
});

export type InstructionFrontmatter = v.InferOutput<typeof InstructionFrontmatterSchema>;

export type ParsedInstruction = {
	frontmatter: InstructionFrontmatter;
	body: string;
	rules: string[];
};
