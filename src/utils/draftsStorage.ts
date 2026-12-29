import {ARTICLE_LAYOUT_PRESETS} from './articleLayoutPlan';
import {assertNoPendingProjection,isValidPendingArticleMedia,validSourceImageLead} from './pendingArticleMedia';
import { ArticleData } from '../types';
import { STARTER_TEMPLATES } from '../constants/templates';
import { slugify } from './markdown';
import { countArticleWords } from './articleQuality';

const neutralStarter=():ArticleData=>({id:'blank-editorial-draft',themeId:'neutral-editorial',title:'Untitled draft',slug:'untitled-draft',category:'',readTime:'',date:'',updatedAt:'',author:'Editorial team',description:'',heroLabel:'',canonicalBase:'',standaloneCss:true,affiliateDisclosure:false,showTableOfContents:true,sections:[]});

export const SAVED_DRAFTS_STORAGE_KEY = 'found_forward_saved_drafts_v1';
export const ACTIVE_DRAFT_ID_STORAGE_KEY = 'found_forward_active_draft_id_v1';
export const DRAFT_BACKUP_FORMAT = 'found-forward-drafts-v1';
const SECTION_TYPES = new Set(['heading_text','product_pick','callout','faq','key_takeaways','image_caption','comparison_table','how_to_steps','pros_cons']);

function isStoredArticle(value: unknown): value is ArticleData {
  if (!value || typeof value !== 'object') return false;
  const a = value as ArticleData;
  return typeof a.id === 'string' && !!a.id && typeof a.title === 'string' &&
    Array.isArray(a.sections) && a.sections.every(x => x && typeof x.type === 'string');
}

function isStoredEntry(value: unknown): value is SavedDraftEntry {
  return !!value && typeof value === 'object' && isStoredArticle((value as SavedDraftEntry).article);
}

export interface SavedDraftEntry {
  id: string;
  article: ArticleData;
  savedAt: string;
  wordCount: number;
  blockCount: number;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function resolveStorage(customStorage?: StorageLike): StorageLike | null {
  if (customStorage) return customStorage;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch (error) { console.error('Error in src.utils.draftsStorage.ts:', error);
    return null;
  }
  return null;
}

export function cloneArticleData(article: ArticleData): ArticleData {
  return JSON.parse(JSON.stringify(article)) as ArticleData;
}

export const computeArticleWordCount = countArticleWords;

function makeDraftEntry(article: ArticleData, savedAt?: string): SavedDraftEntry {
  assertNoPendingProjection(article);
  const cloned = cloneArticleData(article);
  const id = cloned.id || `art_${Date.now()}`;
  return {
    id,
    article: {
      ...cloned,
      id,
    },
    savedAt: savedAt || new Date().toISOString(),
    wordCount: computeArticleWordCount(cloned),
    blockCount: (cloned.sections || []).length,
  };
}

function writeDrafts(entries: SavedDraftEntry[], storage: StorageLike | null): boolean {
  if (!storage) return false;
  try {
    // Do not overwrite an unreadable library or silently evict older articles.
    const previous = storage.getItem(SAVED_DRAFTS_STORAGE_KEY);
    if (previous !== null) {
      const parsed = JSON.parse(previous);
      if (!Array.isArray(parsed) || !parsed.every(isStoredEntry)) return false;
    }
    storage.setItem(SAVED_DRAFTS_STORAGE_KEY, JSON.stringify(entries));
    return true;
  } catch {
    return false;
  }
}

export function loadSavedDrafts(customStorage?: StorageLike): SavedDraftEntry[] {
  const storage = resolveStorage(customStorage);
  if (!storage) {
    return [makeDraftEntry(neutralStarter())];
  }

  try {
    const raw = storage.getItem(SAVED_DRAFTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const valid: SavedDraftEntry[] = parsed
          .filter(isStoredEntry)
          .map((item: any) => makeDraftEntry(item.article, typeof item.savedAt === 'string' ? item.savedAt : undefined));
        if (valid.length > 0) {
          valid.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
          return valid;
        }
      }
    }
  } catch (error) { console.error('Error in src.utils.draftsStorage.ts:', error);
    // Fall back to seeding starter draft
  }

  const seeded = [makeDraftEntry(neutralStarter())];
  // If the existing library was damaged, retain the original bytes.
  if (writeDrafts(seeded, storage)) setActiveDraftId(seeded[0].id, storage);
  return seeded;
}

export function setActiveDraftId(articleId: string, customStorage?: StorageLike): void {
  const storage = resolveStorage(customStorage);
  if (!storage || !articleId) return;
  try {
    storage.setItem(ACTIVE_DRAFT_ID_STORAGE_KEY, articleId);
  } catch (error) { console.error('Error in src.utils.draftsStorage.ts:', error);
    // Ignore storage error
  }
}

export function loadActiveDraft(customStorage?: StorageLike): ArticleData {
  const storage = resolveStorage(customStorage);
  const drafts = loadSavedDrafts(storage || undefined);
  if (storage) {
    try {
      const activeId = storage.getItem(ACTIVE_DRAFT_ID_STORAGE_KEY);
      if (activeId) {
        const match = drafts.find((d) => d.id === activeId);
        if (match) return cloneArticleData(match.article);
      }
    } catch (error) { console.error('Error in src.utils.draftsStorage.ts:', error);
      // Ignore storage error
    }
  }
  return cloneArticleData(drafts[0]?.article || neutralStarter());
}

export function upsertSavedDraft(article: ArticleData, customStorage?: StorageLike, onSaved?: (ok: boolean) => void, activate = true): SavedDraftEntry[] {
  const storage = resolveStorage(customStorage);
  const existing = loadSavedDrafts(storage || undefined);
  const entry = makeDraftEntry(article, new Date().toISOString());

  const filtered = existing.filter((d) => d.id !== entry.id);
  const next = [entry, ...filtered];

  const saved = writeDrafts(next, storage);
  onSaved?.(saved);
  if (saved && activate) setActiveDraftId(entry.id, storage || undefined);
  return next;
}

export function deleteSavedDraft(
  articleId: string,
  customStorage?: StorageLike
): { drafts: SavedDraftEntry[]; nextActive: ArticleData; saved: boolean } {
  const storage = resolveStorage(customStorage);
  const existing = loadSavedDrafts(storage || undefined);
  const remaining = existing.filter((d) => d.id !== articleId);
  const current = loadActiveDraft(storage || undefined);

  if (remaining.length === 0) {
    const freshStarter = cloneArticleData(neutralStarter());
    const seeded = [makeDraftEntry(freshStarter)];
    if (!writeDrafts(seeded, storage)) return { drafts: existing, nextActive: current, saved: false };
    setActiveDraftId(seeded[0].id, storage || undefined);
    return { drafts: seeded, nextActive: freshStarter, saved: true };
  }

  if (!writeDrafts(remaining, storage)) return { drafts: existing, nextActive: current, saved: false };
  const activeId = storage?.getItem(ACTIVE_DRAFT_ID_STORAGE_KEY);
  const activeEntry = remaining.find((d) => d.id === activeId) || remaining[0];
  setActiveDraftId(activeEntry.id, storage || undefined);
  return {
    drafts: remaining,
    nextActive: cloneArticleData(activeEntry.article),
    saved: true,
  };
}

export function duplicateSavedDraft(
  articleId: string,
  customStorage?: StorageLike
): { drafts: SavedDraftEntry[]; duplicated?: ArticleData; saved: boolean } {
  const storage = resolveStorage(customStorage);
  const existing = loadSavedDrafts(storage || undefined);
  const source = existing.find((d) => d.id === articleId);
  if (!source) {
    return { drafts: existing, saved: false };
  }

  const stamp = Date.now();
  const today = new Date().toISOString().slice(0, 10);
  const baseTitle = source.article.title || 'Untitled Draft';
  const copyTitle = baseTitle.endsWith('(Copy)') ? baseTitle : `${baseTitle} (Copy)`;
  const duplicated: ArticleData = {
    ...cloneArticleData(source.article),
    id: uniqueDraftId(existing, stamp),
    title: copyTitle,
    slug: `${slugify(source.article.slug || baseTitle)}-copy`,
    date: today,
    updatedAt: today,
    sections: (source.article.sections || []).map((s, idx) => ({
      ...cloneArticleData({ ...source.article, sections: [s] }).sections[0],
      id: `sec_${stamp}_${idx}`,
    })),
  };

  let saved = false;
  const drafts = upsertSavedDraft(duplicated, storage || undefined, ok => { saved = ok; });
  return saved ? { drafts, duplicated, saved } : { drafts: existing, saved };
}

export function searchSavedDrafts(drafts: SavedDraftEntry[], query: string): SavedDraftEntry[] {
  const clean = query.trim().toLowerCase();
  if (!clean) return drafts;
  return drafts.filter((d) => {
    const haystack = [
      d.article.title,
      d.article.category,
      d.article.primaryKeyword || '',
      d.article.description || '',
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(clean);
  });
}

function uniqueDraftId(entries: SavedDraftEntry[], stamp = Date.now()): string {
  const used = new Set(entries.map(entry => entry.id));
  let suffix = 0;
  let candidate = "art_" + stamp;
  while (used.has(candidate)) candidate = "art_" + stamp + "_" + (++suffix);
  return candidate;
}

/** Portable article documents only; no AI config or browser settings. */
export function createDraftBackup(drafts: SavedDraftEntry[], current?: ArticleData): string {
  const entries = current ? [makeDraftEntry(current), ...drafts.filter(d => d.id !== current.id)] : drafts;
  entries.forEach(entry=>assertNoPendingProjection(entry.article));
  return JSON.stringify({ format: DRAFT_BACKUP_FORMAT, exportedAt: new Date().toISOString(), drafts: entries }, null, 2);
}

function optionalStrings(record: Record<string, unknown>, fields: string[]): boolean {
  return fields.every(k => record[k] === undefined || typeof record[k] === 'string');
}

function optionalStringLists(record: Record<string, unknown>, fields: string[]): boolean {
  return fields.every(k => record[k] === undefined || (Array.isArray(record[k]) && (record[k] as unknown[]).every(v => typeof v === 'string')));
}

function safeUrl(value: unknown): boolean {
  if (value === undefined || value === '') return true;
  if (typeof value !== 'string') return false;
  const compact = value.replace(/[\u0000-\u0020]/g, '');
  // Prevent active URL schemes when restoring HTML-export fields.
  return !/^(?:javascript|vbscript|data:(?!image\/))/i.test(compact);
}

function validMediaCredit(credit: any): boolean {
  return credit === undefined || (credit && ['author','license','licenseUrl','sourceUrl'].every(k=>typeof credit[k]==='string') && safeUrl(credit.licenseUrl) && safeUrl(credit.sourceUrl));
}
function validStructuredSection(section: any): boolean {
  if (!section || typeof section.id !== 'string' || !SECTION_TYPES.has(section.type)) return false;
  if (!optionalStrings(section, ['heading','body','productName','productTag','productPrice','productUrl','productButtonText','productImageUrl','productVerdict','productRating','productSourceDate','productSourceType','productSourceUrl','calloutType','calloutTitle','imageUrl','imageAlt','imageCaption'])) return false;
  if (!optionalStringLists(section, ['productPros','productCons','prosList','consList','takeaways'])) return false;
  if (![section.productUrl,section.productSourceUrl,section.productImageUrl,section.imageUrl].every(safeUrl) || !validMediaCredit(section.imageCredit) || !validMediaCredit(section.productImageCredit)) return false;
  if (section.sourceIds !== undefined && (!Array.isArray(section.sourceIds) || !section.sourceIds.every((v: unknown) => typeof v === 'number' && Number.isInteger(v) && v > 0))) return false;
  if (section.faqItems !== undefined && (!Array.isArray(section.faqItems) || !section.faqItems.every((x: any) => x && ['id','question','answer'].every(k => typeof x[k] === 'string')))) return false;
  if (section.tutorialSteps !== undefined && (!Array.isArray(section.tutorialSteps) || !section.tutorialSteps.every((x: any) => x && ['id','title','instruction'].every(k => typeof x[k] === 'string') && typeof x.stepNumber === 'number' && optionalStrings(x,['tip'])))) return false;
  if (section.comparisonRows !== undefined && (!Array.isArray(section.comparisonRows) || !section.comparisonRows.every((x: any) => x && ['id','item','bestFor','price','verdict'].every(k => typeof x[k] === 'string') && optionalStrings(x, ['url','imageUrl','award','awardRationale','specs','rating','strength','weakness','sourceUrl','sourceDate','sourceType']) && safeUrl(x.url) && safeUrl(x.imageUrl) && safeUrl(x.sourceUrl)))) return false;
  return true;
}

/** Validate the entire backup before any persistence. */
export function parseDraftBackup(text: string): SavedDraftEntry[] {
  if (text.length > 20 * 1024 * 1024) throw new Error('Backup is too large (20 MB limit).');
  let parsed: any;
  try { parsed = JSON.parse(text); }
  catch { throw new Error('This is not a valid JSON backup.'); }
  if (!parsed || parsed.format !== DRAFT_BACKUP_FORMAT || !Array.isArray(parsed.drafts)) {
    throw new Error('Choose a Editorial draft backup (.json).');
  }
  const seen = new Set<string>();
  const requiredStrings = ['id','title','slug','category','readTime','date','author','description','heroLabel','canonicalBase','updatedAt'];
  return parsed.drafts.map((item: unknown) => {
    if (!isStoredEntry(item)) throw new Error('Backup contains an invalid article. Nothing was imported.');
    const article = item.article;
    if (seen.has(article.id) || !requiredStrings.every(k => typeof (article as any)[k] === 'string') ||
      !['affiliateDisclosure','standaloneCss','showTableOfContents'].every(k => typeof (article as any)[k] === 'boolean') ||
      !optionalStrings(article as unknown as Record<string, unknown>, ['publicationNotes','themeId','featuredImageUrl','featuredImageAlt','featuredImageCaption','tableOfContentsTitle','affiliateTag','primaryKeyword','targetAudience','toneOfVoice','frameworkType','searchIntent','estimatedCpc','keywordDataSource','keywordDifficultyTier','cpcTier']) ||
      !optionalStringLists(article as unknown as Record<string, unknown>, ['tags','secondaryKeywords']) ||
      ![article.canonicalBase, article.featuredImageUrl].every(safeUrl) || !validMediaCredit(article.featuredImageCredit) ||
      (article.publicationOrigin!==undefined&&article.publicationOrigin!=='supplied') ||
      (article.publicationNotes!==undefined&&article.publicationNotes.length>40000) ||
      (article.reserveAdSlots !== undefined && typeof article.reserveAdSlots !== 'boolean') ||
      (article.layoutOverride!==undefined&&!ARTICLE_LAYOUT_PRESETS.includes(article.layoutOverride)) ||
      (article.adSlotsOverride!==undefined&&!['inherit','on','off'].includes(article.adSlotsOverride)) ||
      (article.pendingArticleMedia!==undefined&&!isValidPendingArticleMedia(article.pendingArticleMedia)) ||
      (article.pendingSourceImage!==undefined&&!validSourceImageLead(article.pendingSourceImage)) ||
      (article.rejectedSourceImageUrls!==undefined&&(!Array.isArray(article.rejectedSourceImageUrls)||article.rejectedSourceImageUrls.length>24||!article.rejectedSourceImageUrls.every(x=>typeof x==="string"&&x.length<=2000&&safeUrl(x)))) ||
      (article.mediaSearchSummary!==undefined&&(!['ready','unavailable'].includes(article.mediaSearchSummary.status)||typeof article.mediaSearchSummary.searchedAt!=='string'||!['reviewable','pending','unfilled'].every(k=>Number.isInteger((article.mediaSearchSummary as any)[k])&&(article.mediaSearchSummary as any)[k]>=0&&(article.mediaSearchSummary as any)[k]<=8))) ||
      (article.researchReview!==undefined && (!article.researchReview || !Array.isArray(article.researchReview.references) || article.researchReview.references.length>12 || !article.researchReview.references.every(x=>x&&typeof x.url==='string'&&safeUrl(x.url)&&typeof x.status==='string') || (article.researchReview.warning!==undefined&&typeof article.researchReview.warning!=='string'))) ||
      (article.researchEvidence!==undefined && (!article.researchEvidence || (article.researchEvidence.sourceImageLeads!==undefined&&(!Array.isArray(article.researchEvidence.sourceImageLeads)||article.researchEvidence.sourceImageLeads.length>6||!article.researchEvidence.sourceImageLeads.every(validSourceImageLead))) || typeof article.researchEvidence.topic!=='string' || !Array.isArray(article.researchEvidence.sources) || article.researchEvidence.sources.length>6 || !article.researchEvidence.sources.every(x=>x&&typeof x.title==='string'&&typeof x.uri==='string'&&safeUrl(x.uri)&&typeof x.excerpt==='string'&&x.excerpt.length<=2000))) ||
      (article.videoReferences !== undefined && (!Array.isArray(article.videoReferences) || !article.videoReferences.every(x=>x && typeof x.title==='string' && typeof x.url==='string' && safeUrl(x.url)))) ||
      (article.sources !== undefined && (!Array.isArray(article.sources) || !article.sources.every(x => x && typeof x.title === 'string' && typeof x.uri === 'string' && safeUrl(x.uri)))) ||
      !article.sections.every(validStructuredSection)) {
      throw new Error('Backup contains an unsupported or duplicate article. Nothing was imported.');
    }
    seen.add(article.id);
    return makeDraftEntry(article, typeof item.savedAt === 'string' ? item.savedAt : undefined);
  });
}

/** Merge without replacing local work. Identical IDs/content are skipped; conflicting versions become copies. */
export function restoreDraftBackup(text: string, customStorage?: StorageLike): {
  drafts: SavedDraftEntry[]; imported: number; skipped: number; conflicts: number; saved: boolean;
} {
  const incoming = parseDraftBackup(text);
  const storage = resolveStorage(customStorage);
  const existing = loadSavedDrafts(storage || undefined);
  const drafts = [...existing];
  const usedSlugs = new Set(drafts.map(d => d.article.slug));
  let imported = 0, skipped = 0, conflicts = 0;
  for (const entry of incoming) {
    const match = drafts.find(d => d.id === entry.id);
    if (match && JSON.stringify(match.article) === JSON.stringify(entry.article)) {
      skipped++; continue;
    }
    if (match) {
      conflicts++;
      const article = cloneArticleData(entry.article);
      article.id = uniqueDraftId(drafts);
      article.title = article.title + ' (Restored)';
      const base = slugify(article.slug || article.title) + '-restored';
      let slug = base, suffix = 2;
      while (usedSlugs.has(slug)) slug = base + '-' + suffix++;
      article.slug = slug;
      usedSlugs.add(slug);
      drafts.push(makeDraftEntry(article, entry.savedAt));
    } else {
      usedSlugs.add(entry.article.slug);
      drafts.push(entry);
    }
    imported++;
  }
  if (!imported) return { drafts: existing, imported, skipped, conflicts, saved: true };
  drafts.sort((a,b) => b.savedAt.localeCompare(a.savedAt));
  if (!writeDrafts(drafts, storage)) return { drafts: existing, imported: 0, skipped, conflicts: 0, saved: false };
  return { drafts, imported, skipped, conflicts, saved: true };
}

/** All-or-nothing batch addition: no existing id or slug is replaced.
 * Preserve the active editor's unsaved content in the same storage write.
 */
export function appendBatchDrafts(articles:ArticleData[], current:ArticleData, customStorage?:StorageLike):SavedDraftEntry[] {
 const storage=resolveStorage(customStorage);
 if(!storage)throw Error('Browser storage unavailable.');
 const raw=storage.getItem(SAVED_DRAFTS_STORAGE_KEY);
 const prior=raw===null?[]:JSON.parse(raw);
 if(!Array.isArray(prior)||!prior.every(isStoredEntry))throw Error('Existing draft library is unreadable. Back up your drafts first.');
 if(!articles.length)throw Error('Select reviewed articles.');
 const existing=[makeDraftEntry(current),...prior.filter((d:SavedDraftEntry)=>d.id!==current.id)];
 const ids=new Set(existing.map(d=>d.id));
 const slugs=new Set(existing.map(d=>slugify(d.article.slug||d.article.title)));
 const additions:SavedDraftEntry[]=[];
 for(const a of articles){
  const slug=slugify(a.slug||a.title);
  if(!slug||ids.has(a.id)||slugs.has(slug))throw Error('A saved page already uses slug "'+slug+'". Nothing was saved; use a unique slug.');
  ids.add(a.id);slugs.add(slug);additions.push(makeDraftEntry(a));
 }
 const next=[...additions,...existing];
 if(storage.getItem(SAVED_DRAFTS_STORAGE_KEY)!==raw||!writeDrafts(next,storage))throw Error('Could not save the batch. Existing drafts were not replaced.');
 return next;
}
