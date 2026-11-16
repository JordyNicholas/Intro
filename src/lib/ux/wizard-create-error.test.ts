import { describe, expect, it } from 'vitest';
import { NO_OUTPUT_SELECTED } from '$lib/domain/application';
import { studioCopy } from './studio-copy';
import {
	wizardCreateErrorMessage,
	wizardIngestErrorMessage,
	wizardResearchErrorMessage
} from './wizard-create-error';

function coded(message: string, code: string) {
	return Object.assign(new Error(message), { code });
}

describe('wizardCreateErrorMessage', () => {
	it('maps no_output_selected to bilingual wizard copy, never the raw throw', () => {
		const err = coded('Choose at least one output. RAW', NO_OUTPUT_SELECTED);
		expect(wizardCreateErrorMessage(err, 'en')).toBe(studioCopy('en').wizard.outputsNeedOne);
		expect(wizardCreateErrorMessage(err, 'pt')).toBe(studioCopy('pt').wizard.outputsNeedOne);
		expect(wizardCreateErrorMessage(err, 'en')).not.toBe(err.message);
		expect(wizardCreateErrorMessage(err, 'pt')).not.toBe(err.message);
	});

	it('uses generic bilingual fallback for unknown codes and never surfaces raw messages', () => {
		const raw = coded('INTERNAL STACK TRACE', 'not_a_wizard_code');
		expect(wizardCreateErrorMessage(raw, 'en')).toBe(studioCopy('en').wizard.createFailed);
		expect(wizardCreateErrorMessage(raw, 'pt')).toBe(studioCopy('pt').wizard.createFailed);
		expect(wizardCreateErrorMessage(raw, 'en')).not.toBe(raw.message);
		expect(wizardCreateErrorMessage(raw, 'pt')).not.toBe(raw.message);
		expect(wizardCreateErrorMessage(new Error('Choose at least one output.'), 'en')).toBe(
			studioCopy('en').wizard.createFailed
		);
		expect(wizardCreateErrorMessage('Choose at least one output.', 'pt')).toBe(
			studioCopy('pt').wizard.createFailed
		);
		expect(wizardCreateErrorMessage(null, 'en')).toBe(studioCopy('en').wizard.createFailed);
	});
});

describe('wizard ingest and research errors', () => {
	it('maps failed ingest payloads to bilingual copy and never surfaces data.message', () => {
		const data = { ok: false, code: 'too_short', message: 'Paste the job description RAW' };
		expect(wizardIngestErrorMessage(data, 'en')).toBe(studioCopy('en').wizard.jobIngestFailed);
		expect(wizardIngestErrorMessage(data, 'pt')).toBe(studioCopy('pt').wizard.jobIngestFailed);
		expect(wizardIngestErrorMessage(data, 'en')).not.toBe(data.message);
		expect(wizardIngestErrorMessage(data, 'pt')).not.toBe(data.message);
	});

	it('maps failed research payloads to bilingual copy and never surfaces data.message', () => {
		const data = { ok: false, code: 'invalid_json', message: 'Body must be JSON. RAW' };
		expect(wizardResearchErrorMessage(data, 'en')).toBe(
			studioCopy('en').wizard.companyResearchFailed
		);
		expect(wizardResearchErrorMessage(data, 'pt')).toBe(
			studioCopy('pt').wizard.companyResearchFailed
		);
		expect(wizardResearchErrorMessage(data, 'en')).not.toBe(data.message);
		expect(wizardResearchErrorMessage(data, 'pt')).not.toBe(data.message);
	});

	it('uses generic bilingual fallback for throws and unknown payloads', () => {
		const raw = new Error('Could not reach job ingest.');
		expect(wizardIngestErrorMessage(raw, 'en')).toBe(studioCopy('en').wizard.requestFailed);
		expect(wizardIngestErrorMessage(raw, 'pt')).toBe(studioCopy('pt').wizard.requestFailed);
		expect(wizardIngestErrorMessage(raw, 'en')).not.toBe(raw.message);
		expect(wizardResearchErrorMessage(null, 'en')).toBe(studioCopy('en').wizard.requestFailed);
		expect(wizardResearchErrorMessage('Company research failed.', 'pt')).toBe(
			studioCopy('pt').wizard.requestFailed
		);
	});
});
