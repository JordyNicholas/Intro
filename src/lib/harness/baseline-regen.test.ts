import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
	HARNESS_LINUX_PNG_DIR,
	assertRegenBranch,
	isHarnessLinuxPng,
	normalizeRegenBranch,
	selectHarnessLinuxPngs
} from './baseline-regen';

const root = resolve(import.meta.dirname, '../../..');
const workflow = readFileSync(resolve(root, '.github/workflows/baseline-regen.yml'), 'utf8');
const ci = readFileSync(resolve(root, '.github/workflows/ci.yml'), 'utf8');
const script = readFileSync(resolve(root, 'scripts/baseline-regen.mjs'), 'utf8');
const contributing = readFileSync(resolve(root, 'CONTRIBUTING.md'), 'utf8');
const harnessDoc = readFileSync(resolve(root, 'docs/reference/visual-harness.md'), 'utf8');
const adr = readFileSync(resolve(root, 'docs/decisions/004-checkpoint-fase-0.md'), 'utf8');

describe('baseline regen (recomendação c)', () => {
	it('rejects main and empty branches', () => {
		expect(normalizeRegenBranch(' refs/heads/ux/foo ')).toBe('ux/foo');
		expect(assertRegenBranch('ux/baseline-update')).toBe('ux/baseline-update');
		expect(assertRegenBranch('refs/heads/ux/baseline-update')).toBe('ux/baseline-update');
		expect(() => assertRegenBranch('main')).toThrow(/nunca na main/);
		expect(() => assertRegenBranch(' refs/heads/main ')).toThrow(/nunca na main/);
		expect(() => assertRegenBranch('origin/main')).toThrow(/nunca na main/);
		expect(() => assertRegenBranch('')).toThrow(/vazia/);
		expect(() => assertRegenBranch('foo bar')).toThrow(/inválida/);
	});

	it('keeps only harness *-linux.png under the snapshot dir', () => {
		expect(
			isHarnessLinuxPng(`${HARNESS_LINUX_PNG_DIR}/theme-toggle--default--light-linux.png`)
		).toBe(true);
		expect(
			selectHarnessLinuxPngs([
				`${HARNESS_LINUX_PNG_DIR}/theme-toggle--default--light-linux.png`,
				`${HARNESS_LINUX_PNG_DIR}/theme-toggle--default--light-darwin.png`,
				'e2e/harness-visual-contact-sheet.png',
				'src/app.css',
				`${HARNESS_LINUX_PNG_DIR}/nested/foo-linux.png`
			])
		).toEqual([`${HARNESS_LINUX_PNG_DIR}/theme-toggle--default--light-linux.png`]);
	});

	it('workflow is maintainer workflow_dispatch on ubuntu-24.04 with the e2e Playwright pin', () => {
		expect(workflow).toContain('workflow_dispatch:');
		expect(workflow).toContain('branch:');
		expect(workflow).toContain('ubuntu-24.04');
		expect(workflow).toContain("bun-version: '1.4.3'");
		expect(workflow).toContain('bunx playwright install chromium --with-deps');
		expect(workflow).toContain('bun run test:e2e:visual:update');
		expect(workflow).toContain('contents: write');
		expect(workflow).not.toContain('branches: [main]');
		expect(workflow).not.toContain('git push origin main');
		expect(script).toContain('selectHarnessLinuxPngs');
		expect(script).toContain('assertRegenBranch');
		expect(ci).toContain('ubuntu-24.04');
		expect(ci).toContain('bunx playwright install chromium --with-deps');
	});

	it('passes the branch through env, pins actions by SHA, and never trusts the target tree', () => {
		expect(workflow).toContain('BRANCH: ${{ inputs.branch }}');
		expect(workflow).toContain('git check-ref-format --branch');
		expect(workflow).toContain('"$BRANCH"');
		expect(workflow).toContain('"$name"');
		expect(workflow).not.toContain('guard "${{ inputs.branch }}"');
		expect(workflow).not.toContain('commit "${{ inputs.branch }}"');
		expect(workflow).not.toContain('baseline-regen.mjs');
		expect(workflow).toContain('persist-credentials: false');
		expect(workflow).toMatch(/uses: actions\/checkout@[0-9a-f]{40} # v4/);
		expect(workflow).toMatch(/uses: oven-sh\/setup-bun@[0-9a-f]{40} # v2/);
		expect(workflow).toMatch(/uses: actions\/cache@[0-9a-f]{40} # v4/);
		expect(workflow).not.toMatch(/uses: actions\/checkout@v\d/);
		expect(workflow).not.toMatch(/uses: actions\/cache@v\d/);
		expect(workflow).not.toMatch(/uses: oven-sh\/setup-bun@v\d/);
		const pushIdx = workflow.lastIndexOf('- name: Push');
		const commitIdx = workflow.lastIndexOf('- name: Commit changed *-linux.png');
		expect(pushIdx).toBeGreaterThan(commitIdx);
		expect(workflow.slice(pushIdx)).toContain('GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}');
		expect(workflow.slice(0, pushIdx)).not.toContain('git push');
		expect(adr).toContain('GITHUB_TOKEN');
		expect(harnessDoc).toContain('GITHUB_TOKEN');
		expect(contributing).toContain('GITHUB_TOKEN');
	});

	it('documents the two workflows, the label, T4 = U-F2-2c, and the PNG rule', () => {
		expect(contributing).toContain('baseline-regen.yml');
		expect(contributing).toContain('baseline-update');
		expect(contributing).toContain('workflow_dispatch');
		expect(contributing.toLowerCase()).toContain('nunca na `main`');
		expect(harnessDoc).toContain('baseline-regen.yml');
		expect(harnessDoc).toContain('só as PNGs que o job Linux mudar');
		expect(harnessDoc).not.toContain('é **proposta**');
		expect(adr).toContain('T4 = U-F2-2c');
		expect(adr).toContain('baseline-regen.yml');
		expect(adr).toContain('o mantenedor cria');
	});
});
