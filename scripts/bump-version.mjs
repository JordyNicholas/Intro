#!/usr/bin/env bun
/**
 * Sync product version across package.json, Tauri conf, and Cargo.toml.
 * Usage: bun run bump-version -- 0.1.0
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const version = process.argv[2]?.replace(/^v/, '');
if (!version || !/^\d+\.\d+\.\d+(-[\w.]+)?$/.test(version)) {
	console.error('Usage: bun run bump-version -- <semver>   e.g. 0.1.0');
	process.exit(1);
}

const root = join(import.meta.dir, '..');

const pkgPath = join(root, 'package.json');
const pkg = JSON.parse(readFileSync(pkgPath, 'utf8')) as { version: string };
pkg.version = version;
writeFileSync(pkgPath, `${JSON.stringify(pkg, null, '\t')}\n`);

const tauriPath = join(root, 'src-tauri/tauri.conf.json');
const tauri = JSON.parse(readFileSync(tauriPath, 'utf8')) as {
	version?: string;
	productName?: string;
};
tauri.version = version;
writeFileSync(tauriPath, `${JSON.stringify(tauri, null, '\t')}\n`);

const cargoPath = join(root, 'src-tauri/Cargo.toml');
let cargo = readFileSync(cargoPath, 'utf8');
cargo = cargo.replace(/^version\s*=\s*"[^"]+"/m, `version = "${version}"`);
writeFileSync(cargoPath, cargo);

console.log(`Bumped version to ${version} in package.json, tauri.conf.json, Cargo.toml`);
console.log(`Next: commit, then git tag v${version} && git push --tags`);
