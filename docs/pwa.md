# Install and use Crux offline

Build with `pnpm build` and serve with `pnpm start` or deploy the same build command to an HTTPS host. The build script emits `public/sw.js` after Next generates the production bundles. Run the production build and the development server on separate ports so an installed worker cannot serve older assets during development.

1. Open the home page online. Use HTTPS on a phone or localhost on the same computer.
2. Choose the browser’s install or Add to Home Screen action. Open the installed app online once before heading to the gym.
3. Wait for offline readiness. In airplane mode, reopen the home page, start a sample draft and verify that the draft survives a reload. Use a test profile if you have real training history.
4. Reconnect before switching devices. Keep regular private JSON backups even if cloud sync is enabled. Clearing browser storage can remove unsynced records.

## What gets cached

The worker stores the public HTML at `/`, production JavaScript and CSS, bundled web fonts, icons and the manifest. The build checks that Next prerendered the home page. The worker fetches the shell without credentials and rejects private or non-cacheable HTML. Always keep the HTML shell independent of account data.

API calls, authorization headers, login callbacks, cross-origin requests and writes bypass this cache. Athlete records use the journal’s separate IndexedDB store. The readiness flag means the worker verified all shell files. It does not indicate that cloud sync has finished.

Each build gets its own cache. A new worker waits for the previous version’s windows to close before activating. Close all Crux tabs and the installed app, then reopen to pick up an update. The worker removes only earlier Crux shell caches.

## Verify a release

Run `pnpm test` to check icon dimensions, cache eligibility and private request bypasses. Test the exact hosted build online and offline as described above. Hosts that require a login to access the HTML or static assets may prevent offline installation.

See the [Next.js PWA guide](https://nextjs.org/docs/app/guides/progressive-web-apps) and [MDN guide to service worker installation](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API/Using_Service_Workers).
