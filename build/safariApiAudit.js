/* @noflow */
/* eslint-disable import/no-nodejs-modules */

// Checks that every extension API, manifest key and permission used by the Safari build
// is supported by the minimum Safari version, per @mdn/browser-compat-data.
//
// Usage: node build/safariApiAudit.js [distDir]   (after `yarn build --browsers safari`)

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';
import bcd from '@mdn/browser-compat-data' with { type: 'json' };

// APIs Safari lacks, but which are only touched behind runtime feature detection.
// Each entry must say where the guard is.
export const GUARDED = {
	history: 'lib/environment/background/history.js: `if (chrome.history)`; dependent features are removed for Safari',
	downloads: 'lib/environment/background/download.js: `if (!chrome.downloads)`; foreground uses a blob download',
};

// Manifest keys that Safari ignores harmlessly
const IGNORED_MANIFEST_KEYS = new Set(['manifest_version', 'author']);

function compareVersions(a, b) {
	const pa = a.split('.').map(Number);
	const pb = b.split('.').map(Number);
	const length = Math.max(pa.length, pb.length);
	return Array.from({ length }, (_, i) => (pa[i] || 0) - (pb[i] || 0)).find(Boolean) || 0;
}

/** Whether a BCD `__compat` entry says Safari supports it at `minVersion`. */
export function isSupported(compat, minVersion) {
	if (!compat) return false;
	const support = compat.support?.safari;
	const entries = Array.isArray(support) ? support : [support];
	return entries.some(s => {
		if (!s || typeof s.version_added !== 'string') return false;
		if (s.flags || s.prefix || s.alternative_name) return false;
		const added = s.version_added.replace(/^≤/, '');
		if (compareVersions(added, minVersion) > 0) return false;
		return !s.version_removed || compareVersions(s.version_removed, minVersion) > 0;
	});
}

/**
 * `chrome.a.b.c` member chains in `code`, after constant folding away dead branches.
 * `apiToPromise(chrome.a, "b")` counts as `chrome.a.b`.
 */
export async function findApiChains(code) {
	const { code: folded } = await esbuild.transform(code, { minifySyntax: true });
	const chains = new Set(folded.match(/(?<![\w$./-])chrome(?:\.[A-Za-z_$][\w$]*)+/g) || []);
	for (const [, namespace, method] of folded.matchAll(/(?<![\w$./-])(chrome(?:\.[A-Za-z_$][\w$]*)+),\s*"([A-Za-z_$][\w$]*)"/g)) {
		chains.add(`${namespace}.${method}`);
	}
	return chains;
}

/**
 * Resolve the deepest BCD node for `chrome.ns.member...`.
 * Returns `{ path, compat }`; event methods like `addListener` resolve to their event.
 */
export function resolveApi(chain, api = bcd.webextensions.api) {
	const parts = chain.split('.').slice(1);
	let node = api;
	const resolved = [];
	for (const part of parts) {
		if (!node[part]) break;
		node = node[part];
		resolved.push(part);
	}
	return { path: resolved.join('.'), compat: resolved.length ? node.__compat : undefined };
}

export async function audit(distDir) {
	const manifest = JSON.parse(fs.readFileSync(path.join(distDir, 'manifest.json'), 'utf8'));
	const minVersion = manifest.browser_specific_settings?.safari?.strict_min_version;
	if (!minVersion) throw new Error('manifest is missing browser_specific_settings.safari.strict_min_version');

	const problems = [];
	const guardedSeen = new Set();
	const report = [];

	const files = fs.readdirSync(distDir).filter(f => f.endsWith('.entry.js'));
	const chainsByFile = await Promise.all(files.map(file => findApiChains(fs.readFileSync(path.join(distDir, file), 'utf8'))));
	for (const [i, file] of files.entries()) {
		const chains = chainsByFile[i];
		for (const chain of [...chains].sort()) {
			const ns = chain.split('.')[1];
			const { path: apiPath, compat } = resolveApi(chain);
			if (!apiPath) {
				problems.push(`${file}: ${chain} is not a known extension API`);
				continue;
			}
			if (isSupported(compat, minVersion)) {
				report.push(`ok       ${file}: ${chain}`);
			} else if (GUARDED[ns]) {
				guardedSeen.add(ns);
				report.push(`guarded  ${file}: ${chain}`);
			} else {
				problems.push(`${file}: ${chain} (as ${apiPath}) is not supported in Safari ${minVersion}`);
			}
		}
	}

	const manifestCompat = bcd.webextensions.manifest;
	for (const key of Object.keys(manifest)) {
		if (IGNORED_MANIFEST_KEYS.has(key)) continue;
		if (!isSupported(manifestCompat[key]?.__compat, minVersion)) problems.push(`manifest key "${key}" is not supported in Safari ${minVersion}`);
	}
	if (manifest.background && !isSupported(manifestCompat.background[Object.keys(manifest.background)[0]]?.__compat, minVersion)) {
		problems.push(`manifest background.${Object.keys(manifest.background)[0]} is not supported in Safari ${minVersion}`);
	}
	for (const perm of [...manifest.permissions || [], ...manifest.optional_permissions || []]) {
		if (!isSupported(manifestCompat.permissions[perm]?.__compat, minVersion)) problems.push(`permission "${perm}" is not supported in Safari ${minVersion}`);
	}

	for (const ns of Object.keys(GUARDED)) {
		if (!guardedSeen.has(ns)) problems.push(`GUARDED entry "${ns}" is unused; remove it from build/safariApiAudit.js`);
	}

	return { minVersion, problems, report };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const distDir = process.argv[2] || 'dist/safari';
	audit(distDir).then(({ minVersion, problems, report }) => {
		console.log(`Safari API audit of ${distDir} (minimum Safari ${minVersion})`);
		if (process.env.VERBOSE) console.log(report.join('\n'));
		if (problems.length) {
			console.error(`\n${problems.length} problem(s):\n${problems.map(p => `  - ${p}`).join('\n')}`);
			process.exit(1);
		}
		console.log(`OK: ${report.length} API references checked, ${report.filter(r => r.startsWith('guarded')).length} feature-guarded`);
	}, e => {
		console.error(e);
		process.exit(1);
	});
}
