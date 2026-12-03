import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import axe from 'axe-core';
import { emptyProfile } from '$lib/domain/profile';
import DraftEvidenceReview from './DraftEvidenceReview.svelte';

describe('DraftEvidenceReview', () => {
	it('shows profile evidence and draft mentions separately, and updates when the draft changes', async () => {
		const screen = await render(DraftEvidenceReview, {
			documentKind: 'cv',
			profile: emptyProfile({ skills: ['TypeScript'] }),
			mustHave: ['TypeScript', 'Kubernetes', 'SQL'],
			html: '<p>Interested in <strong>Kubernetes</strong>. Used PostgreSQL.</p>'
		});
		await screen.getByText('Profile and draft evidence').click();
		const requirement = (name: string) =>
			screen.container.querySelector(`[data-draft-requirement="${name}"]`);

		expect(requirement('TypeScript')?.textContent).toContain('Profile: Covered');
		expect(requirement('TypeScript')?.textContent).toContain('Draft: No mention found');
		expect(requirement('Kubernetes')?.textContent).toContain('Profile: Gap');
		expect(requirement('Kubernetes')?.textContent).toContain('Draft: Mentioned');
		expect(requirement('SQL')?.textContent).toContain('Draft: No mention found');
		expect(screen.container.textContent).toContain('does not prove a requirement is met');

		await screen.rerender({
			html: '<p>Developed internal tools in <strong>TypeScript</strong>.</p>'
		});
		expect(requirement('TypeScript')?.textContent).toContain('Draft: Mentioned');
		expect(requirement('Kubernetes')?.textContent).toContain('Draft: No mention found');
		expect((await axe.run(screen.container)).violations).toEqual([]);
	});

	it('matches phrases within a passage only, with Brazilian Portuguese copy', async () => {
		const screen = await render(DraftEvidenceReview, {
			documentKind: 'letter',
			profile: emptyProfile({ skills: ['Análise de dados'] }),
			mustHave: ['Análise de dados'],
			html: '<p>Análise de</p><p>dados.</p>',
			lang: 'pt'
		});
		await screen.getByText('Evidências no perfil e no rascunho').click();
		expect(screen.container.textContent).toContain('Perfil: Coberto');
		expect(screen.container.textContent).toContain('Rascunho: Menção não encontrada');
	});

	it('stays hidden when no requirements are available', async () => {
		const screen = await render(DraftEvidenceReview, {
			documentKind: 'letter',
			profile: emptyProfile(),
			mustHave: [],
			html: '<p>Draft.</p>'
		});
		expect(screen.container.querySelector('details')).toBeNull();
	});
});
