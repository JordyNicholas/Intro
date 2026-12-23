import { describe, expect, it } from 'vitest';
import { draftFailureMessage } from './draft-failure-message';

describe('AI draft failure copy', () => {
	it.each(['timeout', 'unauthorized', 'schema_invalid', 'rate_limited', undefined])(
		'explains %s without claiming a basic draft replaced the original',
		(code) => {
			expect(draftFailureMessage(code, 'en')).toContain('Your saved draft was preserved.');
			expect(draftFailureMessage(code, 'pt')).toContain('Seu rascunho foi preservado.');
			expect(draftFailureMessage(code, 'en')).not.toContain('Showing the basic draft');
			expect(draftFailureMessage(code, 'pt')).not.toContain('Mostramos o rascunho básico');
		}
	);
});
