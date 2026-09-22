import { describe, expect, it } from 'vitest';
import { emptyWizardDraft, WizardDraftSchema } from '../job/wizard-draft';
import * as v from 'valibot';

describe('wizard draft', () => {
	it('validates the empty draft shape', () => {
		const draft = emptyWizardDraft('br-estrategico');
		expect(draft.templateId).toBe('br-estrategico');
		expect(() => v.parse(WizardDraftSchema, draft)).not.toThrow();
	});
});
