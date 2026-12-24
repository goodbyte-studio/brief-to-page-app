import type { ArticleData, ArticleTheme, Section } from '../types';

/** Article-specific preference: explicit on/off wins, inherit follows site opt-in. */
export type ArticleAdOverride = 'inherit' | 'on' | 'off';
export type AdPlacement = 'mid-article' | 'later-article';

type AdArticle = Pick<ArticleData, 'reserveAdSlots'> & { adSlotsOverride?: ArticleAdOverride };
type AdTheme = Partial<ArticleTheme> & { siteAdSlotsDefault?: boolean };

export function resolveArticleAds(article: AdArticle, theme?: AdTheme | null): boolean {
  if (article.adSlotsOverride === 'on') return true;
  if (article.adSlotsOverride === 'off') return false;
  if (article.adSlotsOverride === 'inherit') return theme == null ? article.reserveAdSlots === true : theme.siteAdSlotsDefault === true;
  // Existing drafts used a Boolean as an explicit article-level setting.
  if (typeof article.reserveAdSlots === 'boolean') return article.reserveAdSlots;
  return theme?.siteAdSlotsDefault === true;
}

/** Count prose instead of headings, inline URL destinations, or formatting. */
function proseWords(section: Section | undefined): number {
  if (section?.type !== 'heading_text' || typeof section.body !== 'string') return 0;
  return section.body
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]*>/g, ' ')
    .replace(/(?:https?:\/\/|www\.)[^\s<>]+/gi, ' ')
    .split(/\s+/).filter(token => /[\p{L}\p{N}]/u.test(token)).length;
}

const SECTION_EXCLUDED = /^(?:introduction|intro|overview|the short answer|at a glance|table of contents|contents|conclusion|closing (?:thoughts|remarks)|final (?:thoughts|verdict)|bottom line|our verdict|references|sources|image credits|affiliate (?:disclosure|notice)|frequently asked questions|faq|key takeaways|next steps)\b/i;
const CTA = /\b(?:buy now|shop now|check (?:price|availability|stock)|view (?:deal|offer|product)|add to cart|click here|order now|limited[- ]time offer|affiliate disclosure|sponsored post)\b/i;

function hasManyLinks(body: string): boolean {
  const external = body.match(/(?:https?:\/\/|www\.)[^\s<>]+/gi)?.length || 0;
  const internal = body.match(/\[[^\]]+\]\((?:#|\/)[^)]*\)|<a\b[^>]*href\s*=\s*["'](?:#|\/)[^"']*["']/gi)?.length || 0;
  // One source link is fine; avoid a cluster of conversion links.
  return external + internal > 1;
}

function eligible(section: Section | undefined, words: number): boolean {
  if (!section || section.type !== 'heading_text' || words < 65) return false;
  const body = section.body || '';
  const heading = (section.heading || '').trim();
  return !SECTION_EXCLUDED.test(heading)
    && !CTA.test(heading + ' ' + body)
    && !hasManyLinks(body);
}

/** Keep reserved spaces away from neighboring conversion and navigation blocks. */
function protectedNeighbor(section: Section | undefined): boolean {
  if (!section) return true;
  if (['product_pick', 'comparison_table', 'faq', 'key_takeaways', 'how_to_steps', 'pros_cons'].includes(section.type)) return true;
  const text = [section.heading, section.body, section.calloutTitle].filter(Boolean).join(' ');
  return CTA.test(text) || SECTION_EXCLUDED.test((section.heading || '').trim());
}

/**
 * Prose-only layout. Keys are zero-based indices AFTER which a slot appears.
 * A slot goes between adjacent substantial, link-light paragraphs, never on
 * the first or last boundary. Avoid nearby CTA, tables, products and nav.
 * Long articles may get a second slot >=300 prose words from the first.
 */
export function planAdPlacements(article: Pick<ArticleData, 'sections'>): Map<number, AdPlacement> {
  const sections = Array.isArray(article.sections) ? article.sections : [];
  const words = sections.map(proseWords);
  const total = words.reduce((a,b) => a+b, 0);
  const placements = new Map<number, AdPlacement>();
  if (total < 350 || sections.length < 4) return placements;
  const candidates: Array<{ index: number; offset: number }> = [];
  let offset = 0;
  for (let index = 0; index < sections.length - 1; index++) {
    offset += words[index];
    if (index < 1 || index >= sections.length - 2 || offset < 140 || total - offset < 130) continue;
    if (!eligible(sections[index], words[index]) || !eligible(sections[index+1], words[index+1])) continue;
    if (protectedNeighbor(sections[index-1]) || protectedNeighbor(sections[index+2])) continue;
    candidates.push({index,offset});
  }
  if (!candidates.length) return placements;
  if (total >= 950) {
    // Choose a pair only when both are safely separated. Target roughly the
    // first/second thirds; never add one merely to reach a slot quota.
    let best: [typeof candidates[number], typeof candidates[number]] | undefined;
    let bestScore = Infinity;
    for (const first of candidates) for (const second of candidates) {
      if (second.offset - first.offset < 300) continue;
      const score = Math.abs(first.offset - total * 0.34) + Math.abs(second.offset - total * 0.67);
      if (score < bestScore) { best=[first,second]; bestScore=score; }
    }
    if (best) {
      placements.set(best[0].index, 'mid-article');
      placements.set(best[1].index, 'later-article');
      return placements;
    }
  }
  const first = candidates.reduce((best, next) => Math.abs(next.offset-total*0.5)<Math.abs(best.offset-total*0.5) ? next : best);
  placements.set(first.index, 'mid-article');
  return placements;
}

/** Fixed, non-interactive markup; no ad network, scripts, tracking or identity. */
export function renderReservedAdSlot(position: AdPlacement, draftPreview = false): string {
  if (position !== 'mid-article' && position !== 'later-article') return '';
  const id = 'brief-ad-' + position;
  if (draftPreview) return '<aside id="' + id + '" data-ad-slot="' + position + '" data-ad-contract="brief-static-ad-v1" data-ad-state="draft-preview" aria-label="Reserved advertising space — preview only" style="box-sizing:border-box;min-height:112px;padding:16px;margin:2rem 0;border:1px dashed #c9cdd1;background:#f5f5f5;color:#63676b;display:flex;align-items:center;justify-content:center;text-align:center;font:12px system-ui,sans-serif;pointer-events:none;user-select:none;">Reserved advertising space · preview only</aside>';
  // Hidden even without CSS. A site owner must explicitly configure an
  // integration later; an exported article never loads advertising itself.
  return '<aside id="' + id + '" data-ad-slot="' + position + '" data-ad-contract="brief-static-ad-v1" data-ad-state="unconfigured" hidden aria-hidden="true" style="display:none;height:0;min-height:0;margin:0;padding:0;border:0;"></aside>';
}
