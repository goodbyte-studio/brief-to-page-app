import type { ArticleData } from '../types';
import type { SeoActionItem } from './seoSuite';
import { countArticleWords } from './articleQuality';
import { localPublicationReview } from './publicationExtras';

export type ReviewControl = 'editor' | 'mobile' | 'themes' | 'media';
export type ReadinessStatus = 'present' | 'fix' | 'review' | 'manual' | 'not-applicable';
export type ReadinessIssue = {
  label: string;
  detail: string;
  status: ReadinessStatus;
  action?: ReviewControl;
  actionLabel?: string;
  update?: Partial<ArticleData>;
};

const targets: Record<string, {action:ReviewControl;actionLabel:string}> = {
  'Descriptive title':{action:'editor',actionLabel:'Edit article title'},
  'Search description':{action:'editor',actionLabel:'Edit search description'},
  'Stable URL':{action:'editor',actionLabel:'Review article slug'},
  'Source evidence':{action:'editor',actionLabel:'Review article sources'},
  'Text content':{action:'editor',actionLabel:'Write article content'},
  'Product links':{action:'editor',actionLabel:'Review product cards & links'},
  'Product evidence':{action:'editor',actionLabel:'Review product evidence'},
  'Pending visual review':{action:'media',actionLabel:'Review image candidates'},
  'Image reuse records':{action:'media',actionLabel:'Review image permission'},
  'Image alt text':{action:'media',actionLabel:'Edit image alt text'},
  'Standalone media paths':{action:'media',actionLabel:'Review export image paths'},
  'Canonical site URL':{action:'themes',actionLabel:'Configure website profile'},
  'Claims and editorial review':{action:'editor',actionLabel:'Review claims in editor'},
  'Mobile preview':{action:'mobile',actionLabel:'Open mobile preview'},
  'Affiliate disclosure':{action:'editor',actionLabel:'Review affiliate disclosure'},
  'Ad spacing (optional)':{action:'themes',actionLabel:'Review website ad settings'},
};

export function buildSeoReadiness(article: ArticleData) {
  const words = countArticleWords(article);
  const hasDraft = words > 0;
  const local = localPublicationReview(article);
  const updates = hasDraft ? local.updates : {};
  const checks: ReadinessIssue[] = hasDraft ? local.checks.map(check => {
    const target = targets[check.label];
    const safeUpdate =
      check.label === 'Search description' && updates.description ? {description:updates.description} :
      check.label === 'Stable URL' && updates.slug ? {slug:updates.slug} :
      check.label === 'Affiliate disclosure' && updates.affiliateDisclosure ? {affiliateDisclosure:true} : undefined;
    let status: ReadinessStatus = check.ok ? 'present' : 'review';
    if (safeUpdate) status='fix';
    else if (check.label === 'Mobile preview' ||
      (check.ok && ['Source evidence','Product evidence','Product links','Image reuse records','Claims and editorial review','Standalone media paths'].includes(check.label))) status='manual';
    // A present source link is not proof that the claim is true.
    if(check.ok && /^No (shopping links|commercial product claims)/.test(check.detail)) status='not-applicable';
    return {label:check.label,detail:check.detail,status,update:safeUpdate,
      ...(status==='present'||status==='not-applicable'?{}:target||{})};
  }) : [];
  if(hasDraft && updates.readTime) checks.push({
    label:'Estimated reading time',detail:'Calculate from the existing draft word count. This is an estimate.',
    status:'fix',update:{readTime:updates.readTime},
  });
  const fixCount=Object.keys(updates).length;
  return {hasDraft,words,updates,checks,fixCount,reason:!hasDraft
    ? 'Write or open a draft with article content first. Empty drafts cannot receive safe SEO fixes.'
    : fixCount ? 'Only the listed deterministic changes will be applied.'
    : 'No automatic changes available. Existing metadata is preserved; remaining items need editorial or site review.'};
}

/** Never apply model-authored metadata or claims as an automatic safe fix.
 * Only structural TOC and genuinely detected disclosure qualify.
 */
export function safeAuditAction(item: SeoActionItem,article:ArticleData): Partial<ArticleData> | undefined {
  const readiness=buildSeoReadiness(article);
  if(!readiness.hasDraft)return undefined;
  if(item.fixType==='enable_toc' && !article.showTableOfContents && article.sections.length>=3) return {showTableOfContents:true};
  if(item.fixType==='enable_disclosure' && readiness.updates.affiliateDisclosure)return {affiliateDisclosure:true};
  // Metadata suggestions are user-edited. Never trust a model-generated slug, title, description or keyword.
  return undefined;
}
