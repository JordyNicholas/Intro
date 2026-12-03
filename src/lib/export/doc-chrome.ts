/**
 * Document chrome derived from CV / letter models.
 * Builders and exporters should read these helpers — do not invent a parallel design system.
 */

import type { LetterTemplate } from '$lib/domain/letter-template';
import type { CvTemplate } from '$lib/domain/template';

export type LetterLength = LetterTemplate['length'];
export type CvDensity = CvTemplate['density'];
export type CvHeadingStyle = CvTemplate['headingStyle'];
export type CvLayout = NonNullable<CvTemplate['layout']>;

export const BULLET_HANGING_INDENT_PT = 12;

/** Typographic rhythm from letter model `length`. */
export function letterLengthStyle(length: LetterLength): {
	wrapper: string;
	bodyMargin: string;
	nameSize: string;
	pdf: { body: number; lineHeight: number; afterBody: number; title: number };
	docxAfter: number;
} {
	if (length === 'brief') {
		return {
			wrapper: 'font-size:10.5pt;line-height:1.35;color:#1a2330',
			bodyMargin: '0 0 0.55em',
			nameSize: '13pt',
			pdf: { body: 10.5, lineHeight: 1.35, afterBody: 4, title: 14 },
			docxAfter: 140
		};
	}
	if (length === 'concise') {
		return {
			wrapper: 'font-size:11pt;line-height:1.4;color:#1a2330',
			bodyMargin: '0 0 0.7em',
			nameSize: '14pt',
			pdf: { body: 11, lineHeight: 1.4, afterBody: 5, title: 15 },
			docxAfter: 170
		};
	}
	return {
		wrapper: 'font-size:11pt;line-height:1.5;color:#1a2330',
		bodyMargin: '0 0 0.85em',
		nameSize: '15pt',
		pdf: { body: 11, lineHeight: 1.5, afterBody: 6, title: 16 },
		docxAfter: 200
	};
}

/** Typographic rhythm from CV model `density`. */
export function cvDensityStyle(density: CvDensity): {
	wrapper: string;
	pdf: { body: number; lineHeight: number; afterBody: number; afterHeading: number; title: number };
	docxBodyAfter: number;
	docxHeadingAfter: number;
} {
	if (density === 'compact') {
		return {
			wrapper: 'font-size:10pt;line-height:1.35;color:#1a2330',
			pdf: { body: 10, lineHeight: 1.35, afterBody: 3, afterHeading: 6, title: 14 },
			docxBodyAfter: 100,
			docxHeadingAfter: 80
		};
	}
	if (density === 'air') {
		return {
			wrapper: 'font-size:11.5pt;line-height:1.55;color:#1a2330',
			pdf: { body: 11, lineHeight: 1.5, afterBody: 5, afterHeading: 10, title: 16 },
			docxBodyAfter: 180,
			docxHeadingAfter: 140
		};
	}
	return {
		wrapper: 'font-size:11pt;line-height:1.45;color:#1a2330',
		pdf: { body: 10.5, lineHeight: 1.4, afterBody: 4, afterHeading: 8, title: 15 },
		docxBodyAfter: 140,
		docxHeadingAfter: 110
	};
}

/** Heading chrome from CV model `headingStyle`. */
export function cvHeadingHtml(
	label: string,
	style: CvHeadingStyle,
	escapeHtml: (s: string) => string
): string {
	const base =
		'font-size:12pt;margin:1.1em 0 0.35em;letter-spacing:0.04em;text-transform:uppercase';
	if (style === 'accent') {
		return `<h2 class="doc-h doc-h--accent" style="font-weight:700;${base};border-bottom:1px solid #1a2330;padding-bottom:0.2em">${escapeHtml(label)}</h2>`;
	}
	if (style === 'ruled') {
		return `<h2 class="doc-h doc-h--ruled" style="${base};border-bottom:1px solid #1a2330;padding-bottom:0.2em">${escapeHtml(label)}</h2>`;
	}
	return `<h2 class="doc-h doc-h--plain" style="${base};border:0">${escapeHtml(label)}</h2>`;
}

export function escapeDocHtml(s: string): string {
	return s
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');
}

/**
 * Assemble letter HTML from model length + salutation/close geometry.
 * Shared by deterministic and LLM tailor paths.
 */
export function assembleLetterHtml(input: {
	length: LetterLength;
	templateId?: string;
	headerLines: string[];
	date?: string;
	insideAddress?: string[];
	salutation: string;
	paragraphs: string[];
	close: string;
	signName: string;
}): string {
	const chrome = letterLengthStyle(input.length);
	const esc = escapeDocHtml;
	const [nameLine, ...restHeader] = input.headerLines;
	const name = nameLine ? esc(nameLine) : '';
	const meta = restHeader.map(esc).join(' · ');
	const body = input.paragraphs
		.map((p) => `<p class="doc-p" style="margin:${chrome.bodyMargin}">${esc(p)}</p>`)
		.join('');
	const inside = (input.insideAddress ?? []).filter(Boolean);
	const templateAttr = input.templateId ? ` data-template-id="${esc(input.templateId)}"` : '';

	return [
		`<div class="doc-sheet doc-letter doc-letter--${input.length}" data-letter-length="${input.length}"${templateAttr} style="${chrome.wrapper}">`,
		name
			? `<h1 class="doc-name" style="font-size:${chrome.nameSize};font-weight:600;margin:0 0 0.2em;letter-spacing:0;text-transform:none;border:0">${name}</h1>`
			: '',
		meta ? `<p class="doc-meta" style="margin:0 0 0.8em">${meta}</p>` : '',
		input.date ? `<p class="doc-date" style="margin:0 0 0.9em">${esc(input.date)}</p>` : '',
		inside.length
			? `<p class="doc-inside" style="margin:0 0 0.9em">${inside.map(esc).join('<br>')}</p>`
			: '',
		`<p class="doc-salutation" style="margin:0 0 0.9em">${esc(input.salutation)}</p>`,
		`<div class="doc-body">${body}</div>`,
		`<p class="doc-close" style="margin:1.15em 0 0">${esc(input.close)}<br>${esc(input.signName)}</p>`,
		`</div>`
	].join('');
}

/** Print / preview CSS — honors model length + CV density/heading classes. */
export function documentPrintCss(page: 'A4' | 'Letter' = 'Letter'): string {
	return `
  @page { size: ${page}; margin: 19mm; }
  body {
    font-family: 'Times New Roman', Times, Georgia, serif;
    font-size: 11pt;
    line-height: 1.45;
    color: #1a2330;
    max-width: 100%;
  }
  .doc-letter--brief { font-size: 10.5pt; line-height: 1.35; }
  .doc-letter--concise { font-size: 11pt; line-height: 1.4; }
  .doc-letter--standard { font-size: 11pt; line-height: 1.5; }
  .doc-cv--compact { font-size: 10pt; line-height: 1.35; }
  .doc-cv--balanced { font-size: 11pt; line-height: 1.45; }
  .doc-cv--air { font-size: 11.5pt; line-height: 1.55; }
  .doc-name, h1.doc-name {
    font-size: 15pt;
    font-weight: 600;
    margin: 0 0 0.25em;
    text-transform: none;
    letter-spacing: 0;
    border: 0;
  }
  .doc-meta { margin: 0 0 1em; }
  .doc-salutation { margin: 0 0 0.9em; }
  .doc-close { margin: 1.15em 0 0; }
  .doc-p, p { margin: 0 0 0.75em; }
  .doc-letter--brief .doc-p { margin-bottom: 0.55em; }
  h2, .doc-h {
    font-family: inherit;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    font-size: 11pt;
    margin: 1em 0 0.35em;
    padding-bottom: 0.15em;
  }
  .doc-h--ruled, h2.doc-h--ruled { border-bottom: 1px solid #1a2330; }
  .doc-h--accent, h2.doc-h--accent { color: #1a2330; font-weight: 700; border-bottom: 1px solid #1a2330; }
  .doc-h--plain, h2.doc-h--plain { border: 0; }
  ul {
    margin: 0.2em 0 0.7em;
    padding-left: 1.25em;
    list-style: disc;
  }
  li { margin: 0.15em 0; line-height: 1.4; }
  strong { font-weight: 600; }
`.trim();
}
