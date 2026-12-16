/* @noflow */

import test from 'ava';
import { findApiChains, isSupported, resolveApi } from '../safariApiAudit.js';

test('isSupported honours version_added, version_removed and flags', t => {
	const compat = safari => ({ support: { safari } });
	t.true(isSupported(compat({ version_added: '15.4' }), '18.4'));
	t.false(isSupported(compat({ version_added: false }), '18.4'));
	t.false(isSupported(compat({ version_added: '26' }), '18.4'));
	t.false(isSupported(compat({ version_added: '14', version_removed: '18' }), '18.4'));
	t.true(isSupported(compat([{ version_added: '18.4' }, { version_added: '14', version_removed: '18.4' }]), '18.4'));
	t.false(isSupported(compat({ version_added: '14', flags: [{}] }), '18.4'));
	t.false(isSupported(undefined, '18.4'));
});

test('findApiChains drops branches that are dead for the build target', async t => {
	const chains = await findApiChains(`
		("safari" === "firefox" ? chrome.pageAction : chrome.action).setIcon({});
		if ("safari" === "firefox") chrome.identity.launchWebAuthFlow({});
		chrome.tabs.query({});
		const url = "https://chrome.google.com/webstore";
	`);
	t.deepEqual([...chains].sort(), ['chrome.action.setIcon', 'chrome.tabs.query']);
});

test('findApiChains reads apiToPromise(namespace, method) as namespace.method', async t => {
	const chains = await findApiChains('apiToPromise(chrome.storage.local, "get")({}); apiToPromise(chrome.tabs, "sendMessage")(1, {});');
	t.true(chains.has('chrome.storage.local.get'));
	t.true(chains.has('chrome.tabs.sendMessage'));
});

test('resolveApi resolves event methods to their event and flags Safari-missing APIs', t => {
	const { path, compat } = resolveApi('chrome.tabs.onUpdated.addListener');
	t.is(path, 'tabs.onUpdated');
	t.true(isSupported(compat, '18.4'));
	t.false(isSupported(resolveApi('chrome.identity.launchWebAuthFlow').compat, '18.4'));
	t.false(isSupported(resolveApi('chrome.history.getVisits').compat, '18.4'));
	t.is(resolveApi('chrome.notARealApi').path, '');
});
