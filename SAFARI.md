# RES on Safari (and other WebKit browsers)

## Build and load

```sh
yarn build --browsers safari      # -> dist/safari
yarn safari-audit                 # API/manifest compatibility check
```

Requires **Safari 18.4 or later**, the first version with full `webRequest.onBeforeRedirect` support, which silent backup-provider login needs.

To load it for development (no Xcode needed):

1. Safari → Settings → Advanced → enable "Show features for web developers".
2. Safari → Settings → Developer → enable "Allow unsigned extensions". Safari turns this off again when it quits.
3. Safari → Settings → Developer → "Add Temporary Extension…", then choose `dist/safari`.
4. Grant the extension access to `reddit.com` in Safari → Settings → Extensions.

Distributing it as a signed app needs Xcode and an Apple developer account:
`xcrun safari-web-extension-converter dist/safari`.

Other WebKit browsers that load Chrome extensions, such as Orion, can use the Chrome build. The Safari-specific fallbacks use runtime feature detection, so they work there too.

## Differences from Chrome

Safari doesn't implement some extension APIs. Following the project's rule ("if it can't be done well, remove it"):

| Feature | Safari | Why |
|---|---|---|
| filteReddit "Visited" and "Comments opened" filters | **Removed**. Saved filters that use them become inert. | Safari has no `history` API, so it can't tell whether a link was visited. |
| showImages "add links to history" option | **Removed** (hidden). | No `history` API. Marking posts visited on Reddit itself still works. |
| Image download button | Downloads via a blob `<a download>`. If the image can't be fetched, it opens in a new tab instead. | No `downloads` API. |
| Optional host permissions (e.g. `*.redd.it` expandos) | Safari asks through its own per-site prompts. | Safari's permission model. |
| `extension.inIncognitoContext` on extension pages | Always `false` on extension pages, such as the settings console frame. It's correct in content scripts. | Safari limitation ([webkit.org/b/315916](https://webkit.org/b/315916)). |

WebKit also lacks some web platform APIs that RES used:

- **`requestIdleCallback`**: not shipped in Safari (it's behind a flag in Technology Preview). RES called it at startup, so it **failed to initialize at all in WebKit**. `lib/utils/idle.js` now falls back to a timeout, and an eslint rule (`no-restricted-globals`) prevents new direct uses.

`build/safariApiAudit.js` keeps this list honest. It constant-folds the Safari bundle, then checks every reachable `chrome.*` API, every manifest key and every permission against `@mdn/browser-compat-data` for the minimum Safari version. Anything unsupported fails the audit unless it is listed in `GUARDED`, together with where the runtime guard is.
