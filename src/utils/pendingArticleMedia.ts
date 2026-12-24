import {visualIllustrativeSubjects,isNamedVisualIllustration} from "./visualSubjects";
import {safeMediaSource} from "./mediaRights";
import type {SourceImageLead} from "../server/sourceImageLeads";
import type { ArticleData, MediaCredit } from '../types';
import type { ReusableImage } from '../server/reusableImages';
import { applyReviewedMedia, validMediaCandidate, type ArticleMediaPlan, type MediaSlot } from './articleMediaPlan';

export interface PendingMediaItem {
  id:string;
  slotId:string;
  kind:MediaSlot['kind'];
  sectionId?:string;
  subject:string;
  querySubject?:string;
  illustrative?:boolean;
  candidate:ReusableImage;
  status:'pending';
}
export interface PendingMediaRejection {slotId:string;candidateUrl:string}
export interface PendingArticleMedia {
  articleId:string;
  title:string;
  items:PendingMediaItem[];
  rejected:PendingMediaRejection[];
}
const MAX_ITEMS=8, MAX_REJECTIONS=48;
const str=(x:unknown,max=120)=>typeof x==='string'?x.trim().slice(0,max):'';
const blank=(v:unknown)=>!str(v);
const photoOnly=/\b(?:placeholder|no image|default image|stock placeholder|watermark|logo|wordmark|icon|flag|coat of arms|template|collage|montage|diagram|chart|drawing|illustration|schematic|comparison|versus|vs)\b/i;
const component=/\b(?:gpio|memory chip|heatsink|heat sink|cooler|adapter|connector|cable|accessories|accessory|packaging|teardown)\b/i;
const stop=new Set('a an and as at be best by can could did do does for from good guide had has have how i if in is it its latest may most new of on one or our per review reviewed should so than that the their this to top ultimate up us use very vs want was we what when where which who why will with would you your year years article blog everything tips things need know image images photo photos picture pictures editorial visual visuals section overview introduction conclusion summary buyer buying choosing comparison compare pros cons product products benefits features explained explanation complete details options'.split(' '));
const filler=new Set('wired wireless gaming mouse computer board coffee maker coffeemaker keyboard headphones headphone speaker laptop monitor camera smartphone phone product photo picture image review buy color colour edition version system kit'.split(' '));
function terms(text:string,product=false):string[]{
 const normalized=text.toLowerCase().normalize('NFKD').replace(/\p{Diacritic}/gu,'').replace(/\b(?:top|best)\s+\d+\b/g,'').replace(/(\d+)\s+(gb|tb|mah|oz|ml)\b/g,'$1$2');
 return [...new Set((normalized.match(/[\p{L}\p{N}]+/gu)||[])
  .filter(x=>!stop.has(x)&&(product||!/^20\d{2}$/.test(x))&&(product?!filler.has(x):x.length>=2))
  .map(x=>!product&&x.length>4&&/ies$/.test(x)?x.slice(0,-3)+'y':!product&&x.length>4&&/[^s]s$/.test(x)?x.slice(0,-1):x))];
}
function validSubjectSlot(article:ArticleData,item:Pick<PendingMediaItem,'kind'|'sectionId'|'subject'|'illustrative'|'querySubject'>):boolean{
 if(!item.subject||!Array.isArray(article.sections))return false;
 if(item.illustrative&&(item.kind==="product"||item.kind==="featured"&&Boolean(item.sectionId)||!item.querySubject||!visualIllustrativeSubjects(item.subject,article.title,article.researchEvidence?.sources).includes(item.querySubject)))return false;
 if(item.kind==='featured'){
  if(!blank(article.featuredImageUrl))return false;
  if(!item.sectionId)return str(article.title)===item.subject;
  return article.sections.some(s=>s.id===item.sectionId&&s.type==='product_pick'&&str(s.productName)===item.subject);
 }
 const target=article.sections.find(s=>s.id===item.sectionId);
 if(!target)return false;
 if(item.kind==='product')return target.type==='product_pick'&&str(target.productName)===item.subject&&blank(target.productImageUrl);
 if(item.kind!=='section'||!['heading_text','image_caption'].includes(target.type)||str(target.heading)!==item.subject||!blank(target.imageUrl))return false;
 return target.type==='image_caption'||!article.sections.some(s=>s.id===target.id+'-reviewed-media'||s.id.startsWith(target.id+'-reviewed-media-'));
}
export function highConfidencePendingCandidate(slot:Pick<MediaSlot,'kind'|'sectionId'|'subject'|'querySubject'|'illustrative'>,image:ReusableImage):boolean{
 if(!validMediaCandidate(image)||photoOnly.test(image.title)||image.title.length>500||image.url.length>2000||image.thumbnail.length>2000||
    image.credit.author.length>500||image.credit.license.length>100||image.credit.sourceUrl.length>2000||image.credit.licenseUrl.length>2000||
    (image.description!==undefined&&(typeof image.description!=='string'||image.description.length>500))||
    (image.relevance!==undefined&&(typeof image.relevance!=='string'||image.relevance.length>500)))return false;
 if(component.test(image.title)&&!component.test(slot.subject))return false;
 if(!Number.isFinite(image.width)||!Number.isFinite(image.height)||image.width!>50000||image.height!>50000)return false;
 const product=slot.kind==='product'||(slot.kind==='featured'&&Boolean(slot.sectionId));
 if(image.width!<(slot.kind==='featured'?640:product?280:480)||image.height!<(slot.kind==='featured'?360:product?180:280))return false;
 const illustrative=slot.illustrative===true;
 if(illustrative&&(product||!slot.querySubject||image.illustrative!==true||image.illustrationContext!==slot.querySubject))return false;
 if(image.illustrative&&!illustrative)return false;
 const exact=product||Boolean(illustrative&&isNamedVisualIllustration(slot.querySubject!));
 if(illustrative&&/\b(?:concept art|concept bike|prototype|rendering|mockup|unreleased|upcoming|rumou?r)\b/i.test(image.title+' '+(image.description||'')))return false;
 const needed=terms(illustrative?slot.querySubject!:slot.subject,exact), title=new Set(terms(image.title,exact)), desc=new Set(terms(image.description||'',exact));
 if(needed.length<2)return false;
 if(exact){
   const hit=needed.filter(x=>title.has(x)).length;
   return hit>=Math.min(2,needed.length)&&needed.every(x=>title.has(x)||desc.has(x))&&needed.slice(1).every(x=>title.has(x));
 }
 return illustrative?needed.some(x=>title.has(x))&&needed.every(x=>title.has(x)||desc.has(x)):needed.every(x=>title.has(x));
}
function copyImage(image:ReusableImage):ReusableImage{return {title:image.title,url:image.url,thumbnail:image.thumbnail,description:image.description,relevance:image.relevance,width:image.width,height:image.height,illustrative:image.illustrative,illustrationContext:image.illustrationContext,credit:{author:image.credit.author,license:image.credit.license,licenseUrl:image.credit.licenseUrl,sourceUrl:image.credit.sourceUrl}};}
function itemId(slotId:string,url:string){return slotId+'|'+url;}
const kinds=new Set(['featured','product','section']);
function validSlotIdentity(slot:Pick<PendingMediaItem,'slotId'|'kind'|'sectionId'>):boolean{return slot.kind==='featured'?slot.slotId==='featured':Boolean(slot.sectionId&&slot.slotId===slot.kind+':'+slot.sectionId);}
export function validPendingArticleMedia(value:unknown):value is PendingArticleMedia{
 if(!value||typeof value!=='object')return false;
 const p=value as PendingArticleMedia;
 return typeof p.articleId==='string'&&p.articleId.length>0&&p.articleId.length<=200&&typeof p.title==='string'&&p.title.length>0&&p.title.length<=120&&
 Array.isArray(p.items)&&p.items.length<=MAX_ITEMS&&new Set(p.items.map(x=>x?.id)).size===p.items.length&&new Set(p.items.map(x=>x?.slotId)).size===p.items.length&&p.items.every(x=>x&&typeof x.id==='string'&&x.id.length<=2221&&typeof x.slotId==='string'&&x.slotId.length<=220&&kinds.has(x.kind)&&validSlotIdentity(x)&&
   (x.sectionId===undefined||(typeof x.sectionId==='string'&&x.sectionId.length<=200))&&typeof x.subject==='string'&&Boolean(x.subject.trim())&&x.subject.length<=120&&(x.illustrative===undefined||typeof x.illustrative==='boolean')&&(x.querySubject===undefined||typeof x.querySubject==='string'&&x.querySubject.length<=120)&&x.status==='pending'&&
   x.candidate&&typeof x.candidate.url==='string'&&x.candidate.url.length<=2000&&x.id===itemId(x.slotId,x.candidate.url)&&highConfidencePendingCandidate(x,x.candidate))&&
 Array.isArray(p.rejected)&&p.rejected.length<=MAX_REJECTIONS&&p.rejected.every(r=>r&&typeof r.slotId==='string'&&r.slotId.length<=220&&typeof r.candidateUrl==='string'&&r.candidateUrl.length<=2000);
}
export const isValidPendingArticleMedia=validPendingArticleMedia;
function currentMeta(article:ArticleData,pending?:PendingArticleMedia):PendingArticleMedia{
 const articleId=str(article.id,200),title=str(article.title);
 if(pending&&validPendingArticleMedia(pending)&&pending.articleId===articleId&&pending.title===title)return {articleId,title,items:pending.items.filter(item=>validSubjectSlot(article,item)).map(item=>({...item,candidate:copyImage(item.candidate)})),rejected:pending.rejected.map(x=>({...x}))};
 return {articleId,title,items:[],rejected:[]};
}
export function reconcilePendingArticleMedia(article:ArticleData,pending?:PendingArticleMedia):PendingArticleMedia{return currentMeta(article,pending);}
/** Stage only high-confidence candidates as metadata; publication fields stay unchanged. */
export function stagePendingArticleMedia(article:ArticleData,plan:ArticleMediaPlan,previous?:PendingArticleMedia):PendingArticleMedia{
 if(isPendingMediaProjection(article))throw Error('Stage media on the actual draft, not its preview.');
 assertNoPendingProjection(article);
 if(plan.articleId!==article.id||plan.title!==str(article.title))throw Error('Draft changed; refresh media suggestions.');
 const next=currentMeta(article,previous);
 const used=new Map(next.items.map(item=>[item.candidate.url,item.subject]));
 for(const slot of plan.slots.slice(0,MAX_ITEMS)){
   if(next.items.length>=MAX_ITEMS)break;
   if(slot.status!=='review'||!validSlotIdentity({slotId:slot.id,kind:slot.kind,sectionId:slot.sectionId})||next.items.some(x=>x.slotId===slot.id)||!validSubjectSlot(article,slot))continue;
   const matches=slot.candidates.filter(candidate=>highConfidencePendingCandidate(slot,candidate)&&!next.rejected.some(x=>x.slotId===slot.id&&x.candidateUrl===candidate.url));
   const candidate=matches.find(x=>!used.has(x.url))||matches.find(x=>used.get(x.url)===slot.subject);
   if(!candidate)continue;
   next.items.push({id:itemId(slot.id,candidate.url),slotId:slot.id,kind:slot.kind,sectionId:slot.sectionId,subject:slot.subject,querySubject:slot.querySubject,illustrative:slot.illustrative,candidate:copyImage(candidate),status:'pending'});
   used.set(candidate.url,slot.subject);
 }
 return next;
}
export function validSourceImageLead(lead:unknown):lead is SourceImageLead{
 if(!lead||typeof lead!=='object')return false;
 const v=lead as SourceImageLead;
 const safe=(raw:unknown)=>{if(typeof raw!=='string'||raw.length>2000||!safeMediaSource(raw))return false;try{const u=new URL(raw);return u.port===''&&u.hostname.includes('.')&&!/^[\d.]+$|[\[\]]|^(?:localhost\.)/i.test(u.hostname)&&!/(?:\.local|\.internal|\.localhost|\.home)$/i.test(u.hostname);}catch{return false;}};
 return v.rights==='unknown'&&typeof v.title==='string'&&v.title.length>0&&v.title.length<=300&&typeof v.reason==='string'&&v.reason.length<=600&&safe(v.sourceUrl)&&safe(v.imageUrl)&&(v.alt===undefined||typeof v.alt==='string'&&v.alt.length<=300);
}
export function sourcePreviewAllowed(article:ArticleData,lead:unknown):lead is SourceImageLead{
 return !article.featuredImageUrl&&validSourceImageLead(lead)&&!article.rejectedSourceImageUrls?.includes(lead.imageUrl)&&Boolean(article.researchEvidence?.sources?.some(src=>safeMediaSource(src.uri)===safeMediaSource(lead.sourceUrl)));
}
const projected=new WeakSet<object>();
export function isPendingMediaProjection(value:unknown):boolean{return typeof value==='object'&&value!==null&&projected.has(value);}
const PENDING_LICENSE='PENDING VISUAL & RIGHTS REVIEW — ';
const PENDING_CAPTION='Pending visual and rights review — ';
function markedCredit(c:MediaCredit):MediaCredit{return {...c,license:PENDING_LICENSE+c.license};}
export function assertNoPendingProjection(article:ArticleData):void{
 const pendingCredit=(credit?:MediaCredit)=>typeof credit?.license==='string'&&credit.license.startsWith(PENDING_LICENSE);
 if(isPendingMediaProjection(article)||pendingCredit(article.featuredImageCredit)||article.sections.some(s=>pendingCredit(s.productImageCredit)||pendingCredit(s.imageCredit)||s.imageCaption?.startsWith(PENDING_CAPTION)))throw Error('Pending media previews cannot be exported or saved as approved images. Export the original draft or review the image first.');
}
/** Discardable editor/preview projection only. Never store or publish this object. */
export function projectPendingMediaForPreview(article:ArticleData,pending?:PendingArticleMedia):ArticleData{
 assertNoPendingProjection(article);
 const meta=currentMeta(article,pending);
 const result:ArticleData={...article,sections:article.sections.map(x=>({...x}))};
 for(const item of meta.items){
  if(!validSubjectSlot(article,item)||!highConfidencePendingCandidate(item,item.candidate))continue;
  const img=item.candidate,credit=markedCredit(img.credit);
  if(item.kind==='featured'){
   result.featuredImageUrl=img.url;result.featuredImageAlt=img.title;result.featuredImageCaption=item.illustrative?'Illustrative example — '+img.title+' (not a claimed future product)':undefined;result.featuredImageCredit=credit;continue;
  }
  const index=result.sections.findIndex(x=>x.id===item.sectionId);
  if(index<0)continue;
  if(item.kind==='product'){
   result.sections[index]={...result.sections[index],productImageUrl:img.url,productImageCredit:credit};
  }else{
   const fields={imageUrl:img.url,imageAlt:img.title,imageCaption:PENDING_CAPTION+(item.illustrative?'Illustrative example — ':'')+img.title,imageCredit:credit};
   if(result.sections[index].type==='image_caption')result.sections[index]={...result.sections[index],...fields};
   else {let id=item.sectionId+'-pending-preview-media',n=2;while(result.sections.some(s=>s.id===id))id=item.sectionId+'-pending-preview-media-'+n++;result.sections.splice(index+1,0,{id,type:'image_caption',...fields});}
  }
 }
 if(!result.featuredImageUrl&&sourcePreviewAllowed(article,article.pendingSourceImage)){
  const lead=article.pendingSourceImage;
  result.featuredImageUrl=lead.imageUrl;
  result.featuredImageAlt=lead.alt?.trim()||'Image from source page: '+lead.title;
  result.featuredImageCaption='Source image — rights not verified. Visual identity not confirmed; source page: '+lead.title;
  result.featuredImageCredit={author:lead.title,license:PENDING_LICENSE+'Source image; rights unknown. Not included in export.',sourceUrl:lead.sourceUrl,licenseUrl:''};
 }
 projected.add(result);
 return result;
}
export function approvePendingMedia(article:ArticleData,pending:PendingArticleMedia,itemIdValue:string,reviewed:boolean):{article:ArticleData;pending:PendingArticleMedia}{
 if(reviewed!==true)throw Error('Confirm visual match and source/license review for this exact image.');
 if(isPendingMediaProjection(article))throw Error('Approve against the actual draft, not its pending preview.');
 assertNoPendingProjection(article);
 const meta=currentMeta(article,pending),item=meta.items.find(x=>x.id===itemIdValue);
 if(!item)throw Error('This pending suggestion changed or is no longer available.');
 const plan:ArticleMediaPlan={articleId:meta.articleId,title:meta.title,slots:[{id:item.slotId,kind:item.kind,sectionId:item.sectionId,subject:item.subject,querySubject:item.querySubject,illustrative:item.illustrative,status:'review',candidates:[item.candidate]}]};
 const updated=applyReviewedMedia(article,plan,item.slotId,item.candidate.url,true);
 return {article:updated,pending:{...meta,items:meta.items.filter(x=>x.id!==itemIdValue)}};
}
export function rejectPendingMedia(pending:PendingArticleMedia,itemIdValue:string):PendingArticleMedia{
 if(!validPendingArticleMedia(pending))throw Error('Invalid pending media record.');
 const selected=pending.items.find(x=>x.id===itemIdValue);
 if(!selected)return pending;
 return {...pending,items:pending.items.filter(x=>x.id!==itemIdValue),rejected:[...pending.rejected.filter(x=>!(x.slotId===selected.slotId&&x.candidateUrl===selected.candidate.url)),{slotId:selected.slotId,candidateUrl:selected.candidate.url}].slice(-MAX_REJECTIONS)};
}
