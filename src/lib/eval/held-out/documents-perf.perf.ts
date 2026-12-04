import { Buffer } from 'node:buffer';
import { expect, it, vi } from 'vitest';
import { generateArtifacts, replayProvider } from './documents-harness';
import { FIXTURE_VERSION, releaseCases } from './fixtures';
import { round, summarize, warmRuns } from './performance-metrics';

vi.mock('$lib/export/save-blob', () => ({ saveBlob: vi.fn() }));

const stages = ['generate', 'pdf', 'docx'] as const;

it('measures real exports from synthetic documents without recording document or prompt text', async () => {
	for (const fixture of releaseCases) {
		for (const mode of ['manual', 'replay'] as const) {
			for (const document of ['cv', 'letter'] as const) {
				let calls = 0;
				let promptBytes = 0;
				const provider =
					mode === 'manual'
						? null
						: replayProvider(fixture, ({ messages }) => {
								calls++;
								for (const { content } of messages) {
									promptBytes += Buffer.byteLength(content, 'utf8');
								}
							});
				const timings = [];
				const promptSizes = [];
				let fallbacks = 0;
				let providerCalls = 0;
				let retries = 0;
				for (let run = 0; run <= warmRuns; run++) {
					calls = 0;
					promptBytes = 0;
					const { result, artifacts, timing } = await generateArtifacts(
						fixture,
						document,
						provider
					);
					// An empty export or a silent switch to Manual must not improve this baseline.
					expect(result.via).toBe(mode === 'manual' ? 'deterministic' : 'llm');
					expect(artifacts.map(({ kind }) => kind)).toEqual(['pdf', 'docx']);
					for (const { text } of artifacts) {
						expect(text).toContain(fixture.profile.identity.fullName);
					}
					expect(calls).toBe(mode === 'manual' ? 0 : 1);
					if (mode === 'replay') expect(promptBytes).toBeGreaterThan(0);
					timings.push(timing);
					promptSizes.push(promptBytes);
					if (mode === 'replay' && result.fallbackReason) fallbacks++;
					providerCalls += calls;
					retries += Math.max(0, calls - 1);
				}
				const [first, ...warm] = timings;
				process.stdout.write(
					`${JSON.stringify({
						kind: 'synthetic-document-performance',
						samples: warmRuns + 1,
						fixture: fixture.id,
						fixtureVersion: FIXTURE_VERSION,
						environment: { platform: process.platform, arch: process.arch, node: process.version },
						mode,
						document,
						firstMs: Object.fromEntries(stages.map((stage) => [stage, round(first![stage])])),
						warmRuns,
						warmMs: Object.fromEntries(
							stages.map((stage) => [stage, summarize(warm.map((sample) => sample[stage]))])
						),
						calls: providerCalls,
						promptBytes: { min: Math.min(...promptSizes), max: Math.max(...promptSizes) },
						retries,
						fallbacks
					})}\n`
				);
			}
		}
	}
}, 90_000);
