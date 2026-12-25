import { reconcilePendingArticleMedia } from './pendingArticleMedia';
import { resolveArticleAds,planAdPlacements } from './adLayout';
import { escapeHtml, slugify } from './markdown';
import type { ArticleData } from '../types';
import { countArticleWords,reviewDraft } from './articleQuality';
import { articlePermalink } from './siteProfile';
import { safeEditorialImageUrl } from './mediaRights';

export type VideoReference={title:string;url:string};
export function youtubeReference(raw:string,title='YouTube video reference'):VideoReference|null{
 try {
  const u=new URL(raw.trim()), host=u.hostname.toLowerCase();
  if(u.protocol!=='https:'||u.username||u.password||!['youtube.com','www.youtube.com','m.youtube.com','youtu.be'].includes(host))return null;
  const parts=u.pathname.split('/').filter(Boolean);
  const id=host==='youtu.be'?parts[0]:u.pathname==='/watch'?u.searchParams.get('v'):['shorts','live','embed'].includes(parts[0])?parts[1]:null;
  if(!id||!/^[-_A-Za-z0-9]{11}$/.test(id))return null;
  return {title:title.trim().slice(0,160)||'YouTube video reference',url:'https://www.youtube.com/watch?v='+id};
 }catch{return null}
}
export function renderRelatedVideos(refs:VideoReference[]=[]):string{
 const links=refs.flatMap(v=>{const ref=youtubeReference(v.url,v.title);return ref?['<li><a href="'+escapeHtml(ref.url)+'" target="_blank" rel="noopener noreferrer">'+escapeHtml(ref.title)+' (YouTube)</a></li>']:[]});
 return links.length?'<aside class="article-sources"><h2>Video references</h2><ul>'+links.join('')+'</ul></aside>':'';
}
export function renderAdSlot(position:'mid-article'|'article-end'):string{
 return '<aside data-ad-slot="'+position+'" aria-label="Reserved future advertisement space" style="min-height:112px;max-width:100%;margin:24px auto;display:flex;align-items:center;justify-content:center;border:1px solid rgba(120,120,120,.25);font-size:12px;color:inherit;text-align:center;">Future advertisement space</aside>';
}
export function exactProductLink(value?:string):boolean{
 try{const u=new URL(value||'');return ['https:','http:'].includes(u.protocol)&&!u.username&&!u.password&&u.pathname.replace(/\/+$/,'')!==''&&!/^(?:\/s|\/search|\/search-results|\/searchresults)(?:\/|$)/i.test(u.pathname)}catch{return false}
}
export function localPublicationReview(article:ArticleData):{updates:Partial<ArticleData>;checks:Array<{label:string;ok:boolean;detail:string}>}{
 const updates:Partial<ArticleData>={};
 const words=countArticleWords(article);
 const title=article.title.trim(),desc=article.description.trim();
 const firstText=article.sections.find(s=>s.type==='heading_text'&&s.body?.trim())?.body?.replace(/[#*_`]/g,'').replace(/\s+/g,' ').trim()||'';
 const firstSentence=firstText.match(/^.{20,200}?[.!?](?:\s|$)/)?.[0].trim();
 if(!desc&&firstSentence)updates.description=firstSentence;
 if(!article.slug?.trim()&&title)updates.slug=slugify(title);
 if(words>0&&!article.readTime?.trim())updates.readTime=Math.max(1,Math.ceil(words/220))+' min read';
 const sourced=article.sources?.some(s=>{try{const u=new URL(s.uri);return ['https:','http:'].includes(u.protocol)&&!u.username&&!u.password}catch{return false}})||false;
 const supplied=article.publicationOrigin==='supplied';
 const productCards=article.sections.filter(s=>s.type==='product_pick');
 const commercial=(!supplied&&['roundup','review','versus'].includes(article.frameworkType||''))||productCards.length>0||article.sections.some(s=>s.comparisonRows?.some(row=>row.url));
 const productRows=article.sections.flatMap(s=>s.comparisonRows||[]).filter(r=>commercial||Boolean(r.url));
 const products=[...productCards.map(s=>({name:s.productName||'Unnamed product',url:s.productUrl,source:s.productSourceUrl,date:s.productSourceDate,type:s.productSourceType,review:s.productLinkReview})),...productRows.map(r=>({name:r.item,url:r.url,source:r.sourceUrl,date:r.sourceDate,type:r.sourceType,review:r.linkReview}))];
 const missingLinks=products.filter(p=>!exactProductLink(p.url)||p.review);
 const missingSource=products.filter(p=>!exactProductLink(p.source)||!p.date||p.type==='merchant-lead');
 const media=[...(article.featuredImageUrl?[{url:article.featuredImageUrl,credit:article.featuredImageCredit,alt:article.featuredImageAlt}]:[]),...article.sections.flatMap(s=>[...(s.imageUrl?[{url:s.imageUrl,credit:s.imageCredit,alt:s.imageAlt}]:[]),...(s.productImageUrl?[{url:s.productImageUrl,credit:s.productImageCredit,alt:s.productName}]:[]),...(s.comparisonRows||[]).filter(r=>r.imageUrl).map(r=>({url:r.imageUrl,credit:undefined,alt:r.item}))])];
 const uncheckedMedia=media.filter(m=>!safeEditorialImageUrl(m.url)||!m.credit?.author?.trim()||!m.credit?.license?.trim());
 const relativeMedia=media.filter(m=>typeof m.url==='string'&&m.url.startsWith('/'));
 const draftReview=reviewDraft(article);
 const claimWarnings=[...draftReview.issues,...draftReview.notes];
 const affiliate=Boolean(article.affiliateTag||article.sections.some(s=>/[?&](?:tag|affid)=/i.test(s.productUrl||'')||s.comparisonRows?.some(r=>/[?&](?:tag|affid)=/i.test(r.url||''))||(supplied&&/\]\(https?:\/\/[^\s)]+[?&](?:tag|affid)=/i.test(s.body||''))));
 if(affiliate&&!article.affiliateDisclosure)updates.affiliateDisclosure=true;
 return {updates,checks:[
  {label:'Descriptive title',ok:Boolean(title),detail:'Use a useful unique title that matches the actual answer.'},
  {label:'Search description',ok:Boolean(desc),detail:'A clear summary helps readers; search engines may choose a different snippet.'},
  {label:'Stable URL',ok:Boolean(article.slug?.trim()),detail:'Keep existing published slugs stable; avoid changing URLs automatically.'},
  {label:'Source evidence',ok:sourced,detail:'Verify factual claims against relevant sources and link claims to supporting pages.'},
  {label:'Text content',ok:words>0,detail:'Cover reader questions without padding to a fixed word count.'},
  {label:'Product links',ok:!commercial||products.length>0&&missingLinks.length===0,detail:commercial?missingLinks.length?`${missingLinks.length} product links are missing, generic or awaiting exact-product review.`:products.length?'Exact destination links present; check each destination before publication.':'No product cards or comparison listings present.':'No shopping links required for this article.'},
  {label:'Product evidence',ok:!commercial||products.length>0&&missingSource.length===0,detail:commercial?missingSource.length?`${missingSource.length} product entries lack captured readable source/date evidence or are merchant leads only.`:'Check the captured source against model and current facts.':'No commercial product claims required.'},
  {label:'Pending visual review',ok:!reconcilePendingArticleMedia(article,article.pendingArticleMedia)?.items.length&&!article.pendingSourceImage,detail:'Automatically previewed suggestions are omitted from exported HTML until exact subject and license are approved.'},
  {label:'Image reuse records',ok:uncheckedMedia.length===0,detail:uncheckedMedia.length?`${uncheckedMedia.length} image(s) need a creator/source and permission or license review.`:'Rights records are present for selected images, or no image is embedded; verify the actual permission.'},
  {label:'Image alt text',ok:media.every(m=>Boolean(m.alt?.trim())),detail:'Add descriptive alt text rather than placeholder copy.'},
  {label:'Standalone media paths',ok:relativeMedia.length===0,detail:relativeMedia.length?`${relativeMedia.length} app-relative image(s) may break outside the studio; replace with a reviewed embedded file or authorized external URL.`:'Embedded files travel with HTML. External URLs still require access and permission.'},
  {label:'Canonical site URL',ok:Boolean(articlePermalink(article)),detail:'Set the correct website profile and article directory before publishing; omit canonical metadata until configured.'},
  {label:'Claims and editorial review',ok:supplied?draftReview.issues.length===0:claimWarnings.length===0,detail:supplied?(!draftReview.issues.length?'Manual verification: check factual claims against your sources. '+draftReview.notes.slice(0,3).join(' '):draftReview.issues.slice(0,3).join(' ')):claimWarnings.length?claimWarnings.slice(0,3).join(' '):'No automated prose warnings; manually check factual claims, original wording, pricing and cited evidence.'},
  {label:'Mobile preview',ok:false,detail:'Manual review: open mobile preview and inspect tables, images, links and paragraph wrapping. Automated checks cannot prove every article fits.'},
  {label:'Affiliate disclosure',ok:!affiliate||article.affiliateDisclosure,detail:'Commercially compensated links require appropriate disclosure.'},
  {label:'Ad spacing (optional)',ok:!resolveArticleAds(article)||planAdPlacements(article).size>0,detail:'Eligible prose boundaries only. Exported hooks stay hidden until configured at site level. Not advertising approval.'}
 ]};
}
