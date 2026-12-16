/* @flow */

import { apiToPromise } from '../utils/api';
import { addListener } from './messaging';

// Safari has no `history` API; features depending on it are removed in Safari builds
if (chrome.history) {
	addListener('addURLToHistory', url => {
		chrome.history.addUrl({ url });
	});

	addListener('isURLVisited', async url => {
		const visits = await apiToPromise(chrome.history, 'getVisits')({ url });
		return visits.length > 0;
	});
}
