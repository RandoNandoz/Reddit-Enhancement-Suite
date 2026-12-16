/* @flow */

// Calls `namespace[method]` on its namespace: Safari silently ignores detached calls.
export function apiToPromise(namespace: { readonly [string]: any }, method: string): (...args: unknown[]) => Promise<any> {
	return (...args) =>
		new Promise((resolve, reject) => {
			namespace[method](...args, (...results: unknown[]) => {
				if (chrome.runtime.lastError) {
					reject(new Error(chrome.runtime.lastError.message));
				} else {
					resolve(results.length > 1 ? results : results[0]);
				}
			});
		});
}
