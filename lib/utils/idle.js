/* @flow */

// Safari has no `requestIdleCallback` (it is behind a flag in Technology Preview only),
// so fall back to a short timeout there. Use this instead of the global.

type IdleDeadline = { didTimeout: boolean, timeRemaining: () => number };

const IDLE_FALLBACK_BUDGET_MS = 50;

export function requestIdleCallback(callback: (deadline: IdleDeadline) => unknown, options?: { timeout?: number }): unknown {
	if (typeof globalThis.requestIdleCallback === 'function') {
		return globalThis.requestIdleCallback(callback, options);
	}
	const start = Date.now();
	return setTimeout(() => callback({
		didTimeout: false,
		timeRemaining: () => Math.max(0, IDLE_FALLBACK_BUDGET_MS - (Date.now() - start)),
	}), 1);
}
