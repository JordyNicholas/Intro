/**
 * Completa evidence/ com greps de CSS, vite dev, GitHub e vendoring.
 * Não inventa: só escreve o que o comando devolve.
 */
import { execSync } from 'node:child_process';
import { writeFileSync, mkdirSync, readdirSync, statSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('.', import.meta.url)), '..');
const ev = join(root, 'evidence');
mkdirSync(ev, { recursive: true });

function walk(dir, acc = []) {
	for (const name of readdirSync(dir)) {
		const full = join(dir, name);
		if (statSync(full).isDirectory()) walk(full, acc);
		else acc.push(full);
	}
	return acc;
}

function countNeedle(hay, needle) {
	if (!hay.includes(needle)) return 0;
	return hay.split(needle).length - 1;
}

const features = [
	'linear(',
	'oklch(',
	'oklch(from',
	'calc(infinity',
	'light-dark(',
	'@starting-style',
	'anchor-name',
	'interpolate-size'
];

const cssReport = { generatedAt: new Date().toISOString(), command: 'scripts/collect-evidence.mjs', paths: {} };

for (const which of ['a', 'b']) {
	const client = resolve(root, `path-${which}`, '.svelte-kit/output/client');
	const cssFiles = walk(client).filter((f) => f.endsWith('.css'));
	const perFile = [];
	const totals = Object.fromEntries(features.map((f) => [f, 0]));
	for (const file of cssFiles) {
		const text = readFileSync(file, 'utf8');
		const counts = Object.fromEntries(features.map((f) => [f, countNeedle(text, f)]));
		for (const f of features) totals[f] += counts[f];
		perFile.push({ file: file.slice(client.length + 1), bytes: text.length, counts });
	}
	cssReport.paths[which] = { client, totals, files: perFile };
}

const pkgCss = resolve(root, 'path-b/node_modules/m3-svelte/package');
if (statSync(pkgCss).isDirectory()) {
	const files = walk(pkgCss).filter((f) => f.endsWith('.css') || f.endsWith('.svelte'));
	const totals = Object.fromEntries(features.map((f) => [f, 0]));
	for (const file of files) {
		const text = readFileSync(file, 'utf8');
		for (const f of features) totals[f] += countNeedle(text, f);
	}
	cssReport.m3SveltePackage = { dir: pkgCss, fileCount: files.length, totals };
}

writeFileSync(join(ev, 'css-features.json'), JSON.stringify(cssReport, null, 2));
console.log('css-features', JSON.stringify(cssReport.paths, null, 2));
if (cssReport.m3SveltePackage) console.log('m3-svelte package', cssReport.m3SveltePackage.totals);

function du(path) {
	try {
		return execSync(`du -sb ${JSON.stringify(path)}`, { encoding: 'utf8' }).trim();
	} catch (e) {
		return String(e);
	}
}

const vendoring = {
	generatedAt: new Date().toISOString(),
	bitsUi: {
		path: 'path-a/node_modules/bits-ui',
		du: du(join(root, 'path-a/node_modules/bits-ui')),
		distFiles: walk(join(root, 'path-a/node_modules/bits-ui/dist')).length
	},
	m3Svelte: {
		path: 'path-b/node_modules/m3-svelte',
		du: du(join(root, 'path-b/node_modules/m3-svelte')),
		packageFiles: walk(join(root, 'path-b/node_modules/m3-svelte/package')).length,
		svelteFiles: walk(join(root, 'path-b/node_modules/m3-svelte/package')).filter((f) =>
			f.endsWith('.svelte')
		).length
	}
};
writeFileSync(join(ev, 'vendoring.json'), JSON.stringify(vendoring, null, 2));
console.log('vendoring', vendoring);

async function gh(url) {
	const res = await fetch(url, { headers: { 'User-Agent': 'u-f0-2-spike' } });
	if (!res.ok) return { error: res.status, url };
	return res.json();
}

const [bitsRepo, m3Repo, bitsContrib, m3Contrib] = await Promise.all([
	gh('https://api.github.com/repos/huntabyte/bits-ui'),
	gh('https://api.github.com/repos/KTibow/m3-svelte'),
	gh('https://api.github.com/repos/huntabyte/bits-ui/contributors?per_page=5'),
	gh('https://api.github.com/repos/KTibow/m3-svelte/contributors?per_page=5')
]);

const github = {
	generatedAt: new Date().toISOString(),
	bitsUi: bitsRepo.error
		? bitsRepo
		: {
				full_name: bitsRepo.full_name,
				stargazers_count: bitsRepo.stargazers_count,
				open_issues_count: bitsRepo.open_issues_count,
				pushed_at: bitsRepo.pushed_at,
				license: bitsRepo.license
			},
	m3Svelte: m3Repo.error
		? m3Repo
		: {
				full_name: m3Repo.full_name,
				stargazers_count: m3Repo.stargazers_count,
				open_issues_count: m3Repo.open_issues_count,
				pushed_at: m3Repo.pushed_at,
				license: m3Repo.license
			},
	bitsContributors: Array.isArray(bitsContrib)
		? bitsContrib.map((c) => ({ login: c.login, contributions: c.contributions }))
		: bitsContrib,
	m3Contributors: Array.isArray(m3Contrib)
		? m3Contrib.map((c) => ({ login: c.login, contributions: c.contributions }))
		: m3Contrib
};
writeFileSync(join(ev, 'github.json'), JSON.stringify(github, null, 2));
console.log('github', JSON.stringify(github, null, 2));
