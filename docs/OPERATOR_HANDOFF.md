# Operator handoff: Brief to Page

Brief to Page is a single-operator, local editorial workspace. Its primary workflow turns a supplied article, source links, metadata and rights-reviewed images into an editable draft and a standalone HTML/export package. The optional research and AI-writing tools require separate provider configuration. It is not a hosted CMS, multi-tenant service, autonomous publisher, or guarantee of SEO performance.

## Install and verify

1. Extract the official source ZIP into a writable folder. On Windows run `setup.bat`, then `start-studio.bat` for later starts. The supported Node versions are specified in `package.json`. The launcher uses the lockfile and displays startup diagnostics; installation never makes an AI completion. Keep the local browser origin stable.
2. Start the local app. In Publishing Studio, paste a short original test article, add a supplied public source and optional authorized image, create a draft, review its canonical URL, render the desktop/mobile preview, and export HTML or ZIP. This requires no provider key. Reopen the draft and verify local persistence.
3. For a developer verification build: `npm ci`, `npm run lint`, `npm test`, `npm run build`. Browser tests require local Chrome/Chromium; `npm run test:browser` uses mocked AI/media. The publishing gate also runs the isolated PHP staging acceptance and native filesystem rollback test. See the repository Actions runs for exact-commit results.
4. Optional AI: configure an OpenAI-compatible local gateway, model and quota in the app. Discovery is not a paid completion; verify provider cost and terms before testing or generating. Web research sends queries to configured public sources.

## Configuration and local state

Never commit credentials, private article notes, browser data or generated exports. Use only the nonsecret example names from `.env.example`: `LOCAL_AI_BASE_URL`, `LOCAL_AI_MODEL`, `LOCAL_AI_API_KEY`, optional `GEMINI_API_KEY`, `SEARXNG_URL`, `TAVILY_API_KEY`, `PUBLIC_SITE_URL`, `FOUND_FORWARD_PUBLISH_TOKEN` and `CUSTOM_PUBLISH_TARGETS_JSON`. Host and port are local configuration, not public deployment settings. Legacy supported gateway names are described in README. Session-only keys or an explicitly remembered matching loopback key using Windows DPAPI stay local; supported stored credentials are not transferable identity assets.

Browser drafts are per origin. Back up via Drafts → Download backup, preserve the local installation folder's private state as appropriate, and retain a recovery copy before updating. Keep `.env`, `data/`, `logs/`, and untracked user files separate from distributed source. Never send browser profile storage or the credential vault as part of a buyer export. Reissue scoped credentials for new operators instead.

## Update / restore

Check for Updates verifies the immutable official repository commit and staged archive, dependencies, tests and build before the managed launcher swaps source and restarts. Review the approved update, keep the original installation and backup, and use the same localhost origin so drafts remain reachable. Altered/unrecorded installations may require the documented one-time migration; do not force an update over local changes. See README's update section. A source ZIP is not a signed installer.

## Publisher activation is optional and separate

The website profile and reviewed HTTPS connection are present, but the live endpoint is not installed or activated by this source download. Keep tokens unset until an authorized operator has a compatible website, backup, private environment storage and recovery plan. The default path is local export. Use [the staging-only bridge guide](../integrations/found-forward/README.md) before activating: direct local origin, fixed HTTPS destination, DNS-pinned connection, short-lived preflight receipt, explicit content-bound approval and remote validation. The endpoint accepts the reviewed built-in article layout only; other themes can use manual export. It rejects existing slugs, updates staged index/sitemap files and stops when an interrupted transaction needs reconciliation. Never run manual FTP or another writer concurrently. The app does not connect YouTube, guarantee ranking, approve ads, or verify affiliate enrollment.

**Before any live activation**: verify the exact host can provide private configuration, PHP/DOM support and same-filesystem hard links; test backup and rollback on a separate staging copy; reconcile existing listing files and sitemap; review the source, images, links, disclosures and draft. If the host rejects automation, keep the local export workflow rather than bypassing access controls.

## Security and ownership boundaries

The app is designed for one trusted person on a local computer. Keep it on loopback; do not expose it to LAN or internet clients. No shared account isolation or adversarial execution sandbox is claimed. External publication requires a separately configured and reviewed website. Use original or authorized assets only and independently fact-check supplied or generated article claims before sharing.

An operator handoff must identify who maintains the source repository, release verification, local data recovery and each separately owned website and provider account. This repository being public does not establish redistribution or commercial license terms. Check the project's current explicit licensing documentation, package licenses and rights to source and media before distributing or transferring the product. No license grant or commercial exclusivity is created by this guide.
