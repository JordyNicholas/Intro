import type { CvDraftLayout } from '$lib/domain/draft-layout';
import { cvDensityFromHtml } from '$lib/export/draft-layout';
import {
	Document,
	LevelFormat,
	Packer,
	Paragraph,
	Tab,
	TabStopType,
	TextRun,
	type FileChild
} from 'docx';
import { BULLET_HANGING_INDENT_PT, cvDensityStyle, type CvDensity } from '$lib/export/doc-chrome';
import { docxTextRuns } from '$lib/export/docx-text';
import { htmlToCvLines } from '$lib/export/html-lines';
import { docxPage, ptToTwip, templateIdFromHtml } from '$lib/export/paper';
import { downloadCvPdf as downloadPdf, layoutCvHtml } from '$lib/export/pdf';
import { enforceCvPageLimit } from './length';
import { saveBlob } from '$lib/export/save-blob';

const CV_BULLET_LIST = 'cv-bullet-list';

export async function downloadCvDocx(options: {
	html: string;
	filename: string;
	density?: CvDensity;
	layout?: CvDraftLayout;
}): Promise<void> {
	await downloadCvDocxWithHeadings(options);
}

export async function downloadCvPdf(options: {
	html: string;
	filename: string;
	density?: CvDensity;
	layout?: CvDraftLayout;
}): Promise<void> {
	await downloadPdf({
		...options,
		cvDensity: options.density ?? cvDensityFromHtml(options.html) ?? 'balanced'
	});
}

/** Browser print dialog for the same sheet the preview draws. */
export async function printCvHtml(
	html: string,
	title: string,
	layout?: CvDraftLayout
): Promise<void> {
	const { printLaidOutHtml } = await import('$lib/export/pdf');
	await printLaidOutHtml({ html, title, kind: 'cv', layout });
}

export function createCvDocument(
	html: string,
	density?: CvDensity,
	layout?: CvDraftLayout
): Document {
	const resolved = layout?.density ?? density ?? cvDensityFromHtml(html) ?? 'balanced';
	const chrome = cvDensityStyle(resolved);
	const templateId = layout?.templateId ?? templateIdFromHtml(html);
	const page = docxPage('cv', templateId);
	const contentWidth = page.size.width - page.margin.left - page.margin.right;
	const lines = htmlToCvLines(html);
	const bulletIndent = ptToTwip(BULLET_HANGING_INDENT_PT);
	const children: FileChild[] = lines.map((line) => {
		const { text, heading, title, bold, right, keepWithNext, listItem } = line;
		const isTitle = Boolean(title);
		const isHeading = Boolean(heading) && !isTitle;
		const body = listItem ? text.slice('• '.length) : text;
		const format = {
			font: 'Times New Roman',
			size: isTitle ? 28 : isHeading ? 22 : 21,
			bold: isTitle || isHeading || bold,
			allCaps: isHeading
		};
		const runs = docxTextRuns(body, format);
		if (right) runs.push(new TextRun({ ...format, children: [new Tab(), right] }));
		return new Paragraph({
			keepNext: keepWithNext && !listItem ? true : undefined,
			numbering: listItem ? { reference: CV_BULLET_LIST, level: 0 } : undefined,
			tabStops: right ? [{ type: TabStopType.RIGHT, position: contentWidth }] : undefined,
			spacing: {
				after: isTitle ? 120 : isHeading ? chrome.docxHeadingAfter : chrome.docxBodyAfter
			},
			children: runs
		});
	});
	return new Document({
		numbering: {
			config: [
				{
					reference: CV_BULLET_LIST,
					levels: [
						{
							level: 0,
							format: LevelFormat.BULLET,
							text: '•',
							style: {
								paragraph: {
									leftTabStop: bulletIndent,
									indent: { left: bulletIndent, hanging: bulletIndent }
								}
							}
						}
					]
				}
			]
		},
		sections: [
			{
				properties: { page },
				children
			}
		]
	});
}

/** Richer DOCX that preserves headings from CV HTML, spaced by model density. */
export async function downloadCvDocxWithHeadings(options: {
	html: string;
	filename: string;
	density?: CvDensity;
	layout?: CvDraftLayout;
}): Promise<void> {
	// An editable DOCX can repaginate in another editor. Use Intro’s exact paper
	// preview as an export gate, not as a guarantee about third-party rendering.
	const paint = await layoutCvHtml(options.html, options.density, options.layout);
	enforceCvPageLimit(paint.pages.length);
	const doc = createCvDocument(options.html, options.density, options.layout);
	const blob = await Packer.toBlob(doc);
	const filename = options.filename.endsWith('.docx')
		? options.filename
		: `${options.filename}.docx`;
	await saveBlob(blob, filename);
}
