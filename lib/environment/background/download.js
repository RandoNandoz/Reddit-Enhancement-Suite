/* @flow */

import { addListener } from './messaging';

addListener('download', ({ url, filename }, { tab: { incognito } }) => {
	// Safari has no `downloads` API; the foreground handles downloads itself there
	if (!chrome.downloads) throw new Error('downloads API unavailable');
	chrome.downloads.download({ url, filename, ...(process.env.BUILD_TARGET !== 'firefox' ? {} : { incognito }) });
});
