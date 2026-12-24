# Brief to Page editorial workbench

Use `README.md` for startup and workflow instructions. `npm run lint`, `npm test`, `npm run build` and `npm run test:browser` are the acceptance checks. Browser tests mock completions and media; never silently spend model quota or use real user drafts for testing.

- `src/components/AutoBlogStudio.tsx`: natural-language Create workflow, planning, research, writing and recovery. `src/App.tsx`: persistent drafts, editor, media, expansion and publication.
- `server.ts`: local API, web/source research, model discovery and gateway routes. `src/server/editorialIntent.ts`, `articleWriter.ts`, `aiTransport.ts`: constrained intent, evidence-led writing and staged completion.
- `src/server/reusableImages.ts`, `src/utils/mediaRights.ts`, `src/components/MediaStudioModal.tsx`: relevant media candidates and explicit rights review. No unrelated product-photo placeholders.
- `src/utils/generators.ts`, `themeEngine.ts`, `draftsStorage.ts`: export, per-site profiles and non-destructive draft recovery.
- `tests/` and `scripts/test-browser.ts`: deterministic regression coverage.

Keep original intent, source URLs, editable merchant links, author/rights metadata and user edits intact. Never fabricate testing, prices, reviews, availability or affiliate IDs. SEO checks are editorial guidance, not ranking or ad-approval promises. No publishes, live ad scripts or paid API calls without authorization. Keep `.env`, real drafts, backups, runtime data and generated dependencies out of shared source packages. Cloud copies do not automatically reach the user's localhost gateway. Confirm the existing repository destination before GitHub synchronization.

Discovery: `src/server/discoveryQueries.ts` normalizes search variants and scopes the narrow primary-source catalogue. `webSurfer.ts` shares provider-stop diagnostics across store/news/web stages; challenge means stop, not bypass. Keep the original topic/time/geography for writing, and treat all catalogue URLs as evidence candidates only.

Workflow recovery and evidence: `src/utils/researchCheckpoint.ts` owns tab-local expiring credential-free checkpoints. Writer preserves product provenance; unread merchant leads are not verified factual cards. `src/server/mediaCandidatePlan.ts` and `src/utils/articleMediaPlan.ts` are review-only suggestions, asynchronously requested after a saved draft. `src/utils/publicationExtras.ts` exposes local editorial readiness checks, not ranking or publishing guarantees.

Image review: `src/utils/visualSubjects.ts` deterministically derives contextual named model candidates from captured public evidence source titles/URLs; `src/server/sourceImageLeads.ts` retrieves bounded HTML metadata only, no media bytes; `src/utils/pendingArticleMedia.ts` keeps licensed and rights-unknown draft previews separate from approved image fields. Never export an unknown-rights preview.


## Efficient design and editorial work
Use the code map and targeted tests before reading broad modules; preserve reusable research checkpoints, source links, and short handoff notes. Prefer clear interaction hierarchy, deliberate typography, accessible motion and plain copy rather than generic gradients, ornamental cards or fake metrics. Keep changes small, verify the actual workflow, and do not add tools or model calls without a clear benefit. Reference upstream guidance: [Impeccable](https://github.com/pbakaus/impeccable), [Hallmark](https://github.com/Nutlope/hallmark), [Anthropic frontend-design](https://github.com/anthropics/skills/tree/main/skills/frontend-design), [Ponytail](https://github.com/DietrichGebert/ponytail). These are references, not bundled executable dependencies; do not install unreviewed engines, hooks or scripts. The built-in editorial prompt library governs writing; Research only and RSS use public sources without an AI call.
