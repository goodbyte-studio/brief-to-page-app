## AI gateway verification

Use **AI & Research → AI Engine → Discover models** to verify the endpoint and populate the model suggestions without sending a completion. A listed model is not a guarantee of free billing; use **Test completion** only when you have verified the provider's quota and pricing. The studio retains your chosen model and does not auto-switch to a discovered model. Draft readiness is a local checklist, not a search ranking or traffic forecast. See [Google Search Central's snippet guidance](https://developers.google.com/search/docs/appearance/snippet) and [outbound link qualification](https://developers.google.com/search/docs/crawling-indexing/qualify-outbound-links).

# Brief to Page

Local editorial studio for writing, researching, editing and exporting HTML articles. The studio serves a single trusted user on this computer. It has no public login or tenant isolation. Keep it on loopback. Publish the exported articles separately.

## Quick start on Windows

Extract the complete repository ZIP to a writable folder and double-click **setup.bat**. Node.js 22.13+, 24 or 26 LTS is supported ([official release schedule](https://nodejs.org/en/about/previous-releases)); an existing supported Node install is reused. If Node is absent, the launcher offers the normal official WinGet Node LTS installer, with your approval and ordinary Windows prompts. If WinGet is unavailable or you decline, install from [nodejs.org](https://nodejs.org/en/download) and run setup again. Dependencies come from the lockfile. Use **start-studio.bat** thereafter. No model or paid API request is made during setup.

Startup diagnostics are in **logs/setup.log**. The log contains version/build identifiers, Node/npm version, dependency outcome, selected port and readiness, not keys, arbitrary provider traffic, draft text or environment values. It remains local; you can choose to share it for troubleshooting. When an old/different server occupies the preferred port, setup leaves it alone, uses a free port and explains that browser drafts live per origin. Download a draft backup from the old browser origin before switching.

For developers: use a supported Node LTS, run `npm ci`, then `npm run studio`. The launcher creates a missing .env from the template, never overwrites existing settings.

### Connect an AI model
   - Open **AI & Research → AI Engine** and enter the base URL and model ID for your OpenAI-compatible endpoint.
   - For **LM Studio**, load a model, start the server, and use its displayed URL (usually `http://127.0.0.1:1234/v1`) and model ID.
   - For **Ollama**, run `ollama pull qwen2.5:7b`, then use `http://127.0.0.1:11434/v1` and `qwen2.5:7b`.
   - **OpenAI-compatible routers:** enter the base URL and model displayed by your own gateway. In a fresh checkout, set `LOCAL_AI_BASE_URL`, `LOCAL_AI_MODEL` and `LOCAL_AI_API_KEY` in the local `.env`. Restart the server after changing the file. An existing `LM_STUDIO_API_KEY` also works for its matching `LM_STUDIO_BASE_URL`.
   - Use **Test Connection**. Keys entered through the browser override the server key for the session. Server keys apply only to the exact configured endpoint. Keep credentials out of URLs and version control.
   - The router can select upstream services. Check its routing settings before entering private material. Web research sends queries to search services and fetches external pages.
   - Set `PUBLIC_SITE_URL` to the public journal origin before exporting for another domain. Verify canonical links, author and any affiliate settings in the editor.

## Drafting and recovery

Choose **Write**, enter a topic, then use **Options** for reference pages, length and research settings. If the writer fails, **Retry writing** reuses the research in the current session. Changing the brief or reloading resets that in-memory checkpoint. **Stop** cancels the active request. A long router cooldown is reported to the user.

Check the draft's warnings, especially figures, anecdotes and section citations. The writer can retry malformed or incomplete responses, supplement short drafts and request missing citation links. Text matching cannot prove that a claim follows from a passage. A complete short draft may be retained with a length warning. Review and edit before publication.

Drafts are stored per browser and origin. Keep using the same host and port. Open **Drafts → Download backup** to save all articles, including the active draft, as editable JSON. Use **Restore backup** to merge that file into another browser or local installation without replacing existing articles; conflicting IDs become separate recovered copies. Only the article documents are exported, not the AI connection settings or API keys. HTML downloads remain useful for publication. **Publish** opens a local ZIP package by default. The publication review shows editorial checks and the planned URL; direct FTP upload requires the author to explicitly acknowledge the current article and destination. If browser storage fills up or becomes unreadable, download a backup before switching articles or closing the page.

---

## Built-In Research Web Browser (Internet Access for Offline Local AI)

Open **AI & Research** to use the built-in research browser with a local model.

With web research enabled, the server searches for pages and reads relevant excerpts. Add authoritative references or pin pages for specialist subjects. If no usable pages are found, supply references or explicitly turn off web research. Optional search providers can be configured in `.env`.

## Repeatable evaluation

`npm run evaluate` runs twelve live topic cases from `scripts/article-topics.json` through the research and writing endpoints. This uses the configured router and its quota. Run a subset with `npm run evaluate -- moon garden`. The runner saves research and draft checkpoints plus rendered HTML under `.studio-runs/`. Run it again to resume. A rate limit stops the batch. An error or incomplete draft produces a nonzero exit status. Short drafts and editorial notes are printed for review.

For a separate trial set `$env:EVAL_RUN = "trial2"` in PowerShell before running the command. Use the same name to resume or a new one when comparing prompts or models. `EVAL_MODEL` overrides the configured model for new requests. A completed checkpoint skips the model call. The original edited collection is in [studio-review](studio-review/index.html) with its [review report](studio-review/REPORT.md).

## Production Build & Scripts

```bash
npm run lint     # TypeScript check
npm test         # Run full automated test suite
npm run build    # Build production frontend bundle to dist/
npm run test:browser  # Uses installed Chrome and mocked AI, after build
npm run start:prod    # Serve dist/ and the API on loopback
```

## Research, media and multi-site workflow (December 2026)

1. In **AI & Research → AI Engine**, click **Discover models**, then select the model you intend to use from the catalogue. Discovery is a read-only request. The studio does not know whether your provider will bill a model; confirm your quota before testing a completion or writing.
2. In **Write**, enter an idea. The existing planner creates search queries and an editorial angle, infers article format, and writes using the readable source evidence. **Options** controls target length, web research, recent discovery and store research. You can paste starting URLs. A generated article is still an editable draft, not verified publication-ready content.
3. **Last 30 days** uses documented public [Hacker News](https://hn.algolia.com/api) and [GDELT DOC](https://blog.gdeltproject.org/gdelt-doc-2-0-api-debuts/) discovery, without new API keys. Dates distinguish posted dates from indexing dates; coverage failures are shown. Recent results are leads only, and the writer relies on the separately crawled relevant source excerpts. This is a native date-filtered research layer, not execution of the separate Last30Days skill or a guaranteed global popularity measure.
4. Merchant search accepts recognizable product pages from supported stores, preserves basic editable merchant links, and leaves unverified search-result prices and ratings empty. If a site blocks direct reading, paste the actual public product URL as a manual reference, verify details yourself, and replace the links with your own affiliate links. The tool does not bypass retailer access restrictions or invent affiliate IDs.
5. In **Editor → More tools → Media → Reusable images**, search Wikimedia Commons for candidate images marked CC BY, CC0 or public domain. Check the file's actual rights and attribution requirements, then select it. Its credit and license links are kept in the generated article. Product photographs should come from an authorized source; generic visuals are not inserted as product photos. Image hotlinks are external and may change. In **Advanced**, add related YouTube URLs as external references; this does not copy, download or automatically play video.
6. **SEO review → Apply safe SEO fixes** fills only missing metadata from the draft, calculates reading time when absent, and enables disclosure for recognized affiliate links. It does not rewrite or stuff keywords, alter existing slugs or guarantee indexing/ranking. Use the review checklist and check facts/source evidence before publishing.
7. **Advanced → Reserve future advertisement spaces** inserts optional labeled layout placeholders into sufficiently structured articles. No Google account, ad code or paid ad service is connected. Review [Google Publisher policies](https://support.google.com/adsense/answer/10502938) and [AdSense program policies](https://support.google.com/adsense/answer/48182) before inserting approved ads.
8. **SEO & Themes → Article Themes** lets you create and save a reusable profile with site name, HTTPS URL, byline, HTML/CSS and typography. The editor's Site button or theme chooser applies the selected profile to the current draft; other saved drafts retain their assigned themes. Use the `{{SITE_NAME}}` template connector when you want the current draft's site name in a reusable template. Legacy drafts retain the previous selected-theme default until opened and assigned; do not delete profiles used by saved drafts.
9. Download the draft backup and use the offline publication bundle review. No files are uploaded to a live site until you intentionally enable and confirm that separate publishing action.

Real gateway catalogue tests verify access, not billing or text generation. The automated browser suite uses mock research, mock model responses and mock media, avoiding paid calls and production publishing.

## Automatic editorial planning, length and recovery

- **Write** starts with Automatic article format and voice. Buying guides, product comparisons and reviews are prioritized when the idea implies a purchase decision; general questions can remain informational. Preview the working title, or edit it in **Options**. The original idea is retained and the plan distinguishes model choices, manual choices and local fallback. Future-year product topics are forecasts, not confirmed releases; do not treat a product lead as a verified price or availability.
- Choose Short, Standard, Long or In-depth. The custom target is under Options. Targets are approximate, not an SEO requirement. Long articles start with a coherent draft, then expand in bounded stages; if a later model attempt fails, the completed draft is retained with a warning. Research synthesis may use the already collected evidence if the model times out. Retry does not require discarding a usable research dossier.
- **Editor → More tools → Expand article** adds relevant missing sections using the existing research evidence. The original draft is preserved as a recoverable copy, and publication fields, product URLs and existing sections are preserved. Review additions before publishing.
- Media searches use the topic or selected section/product context. Choose an exact relevant image, review the original file page and its terms, then confirm its attribution. Paste a rights-authorized image link or upload a file when no suitable licensed result is available. The text gateway is not assumed to generate images; avoid substituting unrelated stock images for actual product photographs.
- For an actual provider test, first confirm model billing/quota. The cloud browser checks use a clean profile and mocked model/media endpoints; they do not establish that a live completion on your PC will succeed. The browser runner accepts `BROWSER_EXECUTABLE` for a compatible installed Chromium binary.


## Brief to Page: one-field workflow and static export

Enter your idea and click **Research & Write**. The default plan selects title, format, voice and approximate length from a bounded range. Advanced settings are optional; web search, recent discovery and relevant store research are enabled by default. Search providers may return no usable results. The source review shows individual read, HTTP failure, access challenge and timeout states. A blocked or image-rights page is not article evidence. If no usable evidence or enough product links are available, explicitly save an **unverified research draft** to preserve the leads; it is not a finished article. No fabricated content is used to mask search failures.

New drafts use a neutral editorial profile without a default live-site identity. Existing local draft and theme IDs/backup formats remain compatible; choose or create a site profile and configure its HTTPS base and articles directory (for example `articles`). **Download HTML** is the primary export. It includes uploaded image data and styles, keeps authorized external images as external references, retains article TOC and verified product/source links, and has no fake site header or navigation. Website URLs, canonical and structured metadata are derived from your configured profile; when no site is supplied the canonical is omitted. **Export kit** optionally includes listing JSON, card snippet and HTML for later index integration. The listing manifest is a preview/integration file, not a search-result guarantee. Website deployment/index integration remains deferred; no actual website upload is needed.

### Search coverage and topic-only recovery

The general search adapter is not a guaranteed free search API. DuckDuckGo HTML may decline automated requests; an HTTP 202/challenge, 403 or 429 stops that provider for the whole research run, including its merchant stage. No CAPTCHA solving, evasion or alternative endpoint is attempted. If general search cannot find enough candidates, independent documented [GDELT DOC](https://blog.gdeltproject.org/gdelt-doc-2-0-api-debuts/) news discovery and [MediaWiki Action Search](https://www.mediawiki.org/wiki/API:Search) look for shorter subject terms. GDELT recent-discovery failures stop later retries within the same run. Coverage explicitly separates empty, blocked and unavailable search providers and distinguishes results found from pages actually read and retained as evidence.

A small extensible primary-source registry currently covers India's adventure-motorcycle category only. It provides independently verified current manufacturer product-page URLs for Royal Enfield, KTM, BMW Motorrad and Triumph when ordinary search did not find enough relevant candidates. The scraper still must retrieve relevant readable text from every page; registry URLs are leads, never hardcoded factual claims or paid affiliate links. Current model pages are not proof of any future model year, availability or price; future-year topics carry a review warning in the research and draft. This fallback does not activate for motorcycle gear or unrelated categories. For other topics, the available public providers may still fail. An optional self-hosted [SearXNG JSON search service](https://docs.searxng.org/dev/search_api.html) can be configured with `SEARXNG_URL`; it does not require a separate API key, but its upstream engines and administrator-enabled JSON format must work. No public instance is automatically used.

Verified no-key source-only reproduction: a misspelled adventure-motorcycle India 2027 topic with no provided URLs returned four readable primary manufacturer pages while general search providers were unavailable. This proves source discovery, not AI gateway completion, 2027 releases, or SEO ranking. Real gateway generation remains a separate on-device acceptance check.

### Future roadmap (not implemented)

Optional licensed/public RSS feed ingestion can later provide recurring topic leads: deduplicate entries, review feed/source rights and freshness, conduct independent original research, draft a new article with citations and rights-reviewed media, then require editorial approval before publishing. This is not article copying or automatic live website publishing. It is intentionally deferred until topic-only research and writing are dependable; there is no background feed ingestion or auto-publish service today.

### Quality workflow: recovery, evidence, visual review

After successful evidence gathering, the studio stores one small, tab-local research checkpoint for up to 45 minutes. A failed/canceled writing call can be retried after navigating back or refreshing the same tab: the original topic is restored and **Resume writing** appears only for the matching topic, site profile, model and research settings. The checkpoint stores no AI key or raw connector configuration; success and Start fresh clear it. Closing the tab discards the checkpoint. Advanced-setting changes invalidate the match. Actual drafts remain in the existing saved library independently.

Automatic product cards retain their captured exact source URL and date separate from the editable destination link. A merchant lead that could not be read does not receive invented test results, price, specifications or pros/cons. Review or replace real product destination links as needed. Changing a photo URL clears the previous image credit; a different file needs its own rights review. No generic stock photo, award, price or store homepage is automatically inserted into a new product card.

Once an article is saved, the studio may search the open Wikimedia Commons image catalogue for bounded, relevant visual candidates using only the title, headings and named products. It does not wait for image search to save your draft, and high-confidence candidates can appear automatically in the pending-only editor preview. Open the Visual suggestions card in the editor to view possible matches, inspect the exact file and permission, then explicitly choose a reviewed image. No match, blocked service or existing media leaves the image slot unchanged. Product photos require exact model inspection before reuse; the tool does not claim that images are rights-cleared by itself.

The publication readiness checklist now flags missing/generic/changed product links, captured source/date or unread merchant leads, image source and permission records, alt text, relative image paths, canonical configuration, factual/editorial warnings and manual mobile inspection. Downloading unfinished standalone HTML remains possible for editing. These checks do not guarantee ranking, approval, product availability or publication readiness without review.

**Next priorities:** validate real topic-only writing with the user's actual Windows gateway, then confirm media rights and review usefulness on a genuine generated draft; refine recovery and source quality based on observed errors. Later, an optional site listing/internal-link integration can turn the existing listing manifest into links to related articles when the user provides site access. RSS feed automation and approved publication remain deferred.

### Draft visuals and reusable ad positions
Automatic Commons discovery can place high-confidence candidates in the draft preview with a pending visual/rights label. Nothing from the pending list enters the actual exported images until you approve the exact source and license; rejection and approval persist with the draft. If a suitable image cannot be found, the slot remains empty.

In a saved website profile, opt in to conservative advertisement positions. Articles inherit the setting; an individual article can override it. Only eligible prose boundaries are used and the preview shows a neutral reserved rectangle. The HTML exports hidden, unconfigured hooks using the contract `brief-static-ad-v1` and `data-ad-slot` for a future once-per-site integration. No ad script, tracking, or actual advertisement is included. No approval is guaranteed; see [Google AdSense placement policies](https://support.google.com/adsense/answer/1346295) and [Google publisher ad placement policy](https://support.google.com/publisherpolicies/answer/11169917).

When writing times out after successful research, choose **Retry compact draft** to reuse the saved evidence with the same configured AI endpoint and a base of up to 800 words. A coherent shorter draft is retained if later expansion times out. Search provider coverage and individual fetched/evidence status are shown separately from AI writing errors. A future shopping topic with only current-market source material may be written as an explicitly limited outlook rather than an unsupported ranking.

### Content-aware article layouts
Automatic layout uses the validated article type and the actual blocks available. Comparisons gain a wider accessible table, buying guides use structured decision cards, reviews emphasize the existing trade-offs, how-to articles use ordered steps, explainers optimize reading width, and trend editorials emphasize chronology and current evidence. A sourced summary or comparison is highlighted in its original position; no new claims, product links, or facts are generated to fill a layout. The optional editor override falls back to a compatible structure if the requested content is absent. All site branding, existing ad preference and content order remain intact.

### Optional niche discovery
Choose Find ideas beside the composer and enter a broad niche. Existing public search/recent-source adapters look for relevant readable context and dated leads. A deterministic shortlist distinguishes buying decisions, comparisons, practical how-tos, explainers and recent developments only where source topics support the angle. No separate AI usage, invented popularity, guaranteed revenue or sponsor claims. If sources are unavailable, the one explicitly labeled brainstorm is only a research starting point. Choosing an idea fills the composer and carries its source URLs into the next independent research run. Future internal linking may use a user-supplied site listing manifest to suggest genuinely related pages; no site crawl, upload, RSS or publishing automation has been enabled.

### Automatic source-image previews and rights review
The image search now uses the captured **readable manufacturer source titles and URLs** along with the article topic. For a future model outlook it looks for existing named model families, not invented future photographs, and labels an illustration accordingly. If compatible Commons photos are unavailable, image metadata captured during the already-readable page fetch is carried through research and writing without re-fetching; if this is unavailable for an older draft, a bounded metadata-only lookup may find the actual source-page image URL. The first relevant public HTTPS image can appear as a labeled draft-only source preview (rights and exact visual identity not verified); no external image file is downloaded or copied by the lookup. Remove unwanted previews with ×, choose another source-page alternative, or approve exact usage rights, credited owner and reviewed image description before HTML export. Pending images remain excluded from standalone downloads and listing metadata. Remote image links may be blocked or expire; manual authorized file upload remains the portable embedding option. Status and retry are visible in Write and Editor, including older generated drafts.

### RSS and research without an AI model
Open **RSS research** to locally save up to eight user-supplied public HTTPS RSS/Atom feed subscriptions. Refresh any feed or all; the server fetches at most two concurrently, respects the publisher access/robots rules and size/redirect limits, and deduplicates repeated article URLs. Queue entries retain source link, feed label, publisher-supplied date and unverified/unknown-rights status. Select an entry to prefill an original research question and its source reference; no writing or publishing happens merely by reading a feed. **Research only · no AI** retrieves no-key public source coverage, short attributed excerpts, recent leads and captured image URL leads, and saves the brief locally; no LLM call or article draft is invented. Select a source-backed idea to continue the separate Research & Write workflow later.

### Update without deleting your installation
Use **Check for Updates** in the header. This checks the official public repository, [goodbyte-studio/brief-to-page-app](https://github.com/goodbyte-studio/brief-to-page-app), and performs no installation until you explicitly approve the exact commit. The update is downloaded to a separate sibling directory, checked against GitHub's exact source tree, then tested and built. After it is verified, download your editable draft backup, close the running studio launcher and double-click **apply-staged-update.bat**. The helper refuses to continue while the previous port is occupied, copies local .env/data/logs without replacing existing staged files, and starts the verified version on the same localhost port. The old folder remains intact for recovery, and browser-origin drafts stay with that port. Use the new folder's start-studio.bat thereafter. Failed or conflicting updates do not delete the original. No automatic background updates.
