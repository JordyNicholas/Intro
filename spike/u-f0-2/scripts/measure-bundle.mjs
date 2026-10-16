import { gzipSync } from 'node:zlib';
import { readdirSync, readFileSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = resolve(here, '..');
const which = process.argv[2] === 'b' ? 'b' : 'a';
const clientDir = resolve(root, `path-${which}`, '.svelte-kit/output/client');

function walk(dir) {
	const out = [];
	for (const name of readdirSync(dir)) {
		const full = join(dir, name);
		if (statSync(full).isDirectory()) out.push(...walk(full));
		else out.push(full);
	}
	return out;
}

const files = walk(clientDir)
	.filter((f) => !f.endsWith('.map'))
	.map((file) => {
		const buf = readFileSync(file);
		const rel = relative(clientDir, file);
		const kind = rel.includes('roboto') || rel.endsWith('.woff2') || rel.endsWith('.woff')
			? 'font'
			: rel.endsWith('.css')
				? 'css'
				: rel.endsWith('.js')
					? 'js'
					: 'other';
		return {
			file: rel,
			kind,
			bytes: buf.length,
			gzip: gzipSync(buf).length
		};
	})
	.sort((a, b) => b.gzip - a.gzip);

const sum = (kind) =>
	files.filter((f) => (kind ? f.kind === kind : true)).reduce(
		(acc, f) => ({ bytes: acc.bytes + f.bytes, gzip: acc.gzip + f.gzip, count: acc.count + 1 }),
		{ bytes: 0, gzip: 0, count: 0 }
	);

const report = {
	path: which,
	clientDir,
	totals: {
		all: sum(),
		js: sum('js'),
		css: sum('css'),
		font: sum('font'),
		jsPlusCss: {
			bytes: sum('js').bytes + sum('css').bytes,
			gzip: sum('js').gzip + sum('css').gzip
		}
	},
	files
};

const outDir = resolve(root, 'evidence');
mkdirSync(outDir, { recursive: true });
writeFileSync(resolve(outDir, `bundle-path-${which}.json`), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report.totals, null, 2));
