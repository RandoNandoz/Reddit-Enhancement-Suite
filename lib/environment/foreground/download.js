/* @flow */

import { sendMessage } from './messaging';
import * as Permissions from './permissions';

// Safari has no `downloads` extension API
export const hasNativeDownloads: boolean = process.env.BUILD_TARGET !== 'safari';

export async function download(url: string, filename?: string) {
	// resolve relative URLs
	const href = new URL(url, location.href).href;

	if (hasNativeDownloads) {
		await Permissions.request(['downloads']);
		// Firefox and Chrome <a download> is same-origin only
		sendMessage('download', { url: href, filename });
		return;
	}

	// Safari: fetch into a same-origin blob URL so that <a download> is honored
	try {
		const blob = await (await fetch(href)).blob();
		const blobUrl = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = blobUrl;
		a.download = filename || new URL(href).pathname.split('/').pop() || 'download';
		document.body?.append(a);
		a.click();
		a.remove();
		setTimeout(() => URL.revokeObjectURL(blobUrl), 60 * 1000);
	} catch (e) {
		console.error('Download via blob failed, opening in a new tab instead:', e);
		window.open(href, '_blank', 'noopener');
	}
}
