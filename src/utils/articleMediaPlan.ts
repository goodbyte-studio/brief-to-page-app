import type { ArticleData, Section } from '../types';
import type { ReusableImage } from '../server/reusableImages';
import { safeMediaSource } from './mediaRights';

export interface MediaSlot {
  id:string;
  kind:'featured'|'product'|'section';
  sectionId?:string;
  subject:string;
  querySubject?:string;
  illustrative?:boolean;
  status:'review'|'unfilled';
  candidates:ReusableImage[];
  reason?:string;
}
export interface ArticleMediaPlan {
  articleId:string;
  title:string;
  slots:MediaSlot[];
  sourceLeads?:import("../server/sourceImageLeads").SourceImageLead[];
}

function trusted(value:string,hosts:string[]):boolean{
  const url=safeMediaSource(value);
  if(!url)return false;
  const u=new URL(url);
  return hosts.includes(u.hostname)&&!u.port;
}
function rightsMatch(name:string,url:string):boolean{
 const safe=safeMediaSource(url);
 if(/^public domain$/i.test(name))return !url||Boolean(safe&&(/https:\/\/(?:www\.)?creativecommons\.org\/publicdomain\/(?:mark|zero)\/1\.0(?:\/deed\.[a-z-]+)?\/?$/i.test(safe)||trusted(safe,['commons.wikimedia.org'])));
 if(/^CC0(?: 1\.0)?$/i.test(name))return Boolean(safe&&/^https:\/\/(?:www\.)?creativecommons\.org\/publicdomain\/zero\/1\.0(?:\/deed\.[a-z-]+)?\/?$/i.test(safe));
 const by=name.match(/^CC BY(?: (2\.0|2\.5|3\.0|4\.0))?$/i);
 const license=safe.match(/^https:\/\/(?:www\.)?creativecommons\.org\/licenses\/by\/(2\.0|2\.5|3\.0|4\.0)(?:\/(?:[a-z-]{2,10}\/?)?(?:deed\.[a-z-]+)?)?$/i);
 return Boolean(by&&license&&(!by[1]||by[1]===license[1]));
}
export function validMediaCandidate(candidate:ReusableImage):boolean{
  const c=candidate?.credit;
  return Boolean(candidate&&typeof candidate.title==='string'&&candidate.title.trim()&&c&&typeof c.author==='string'&&c.author.trim()&&typeof c.license==='string'&&c.license.trim()&&typeof c.licenseUrl==='string'&&
    trusted(candidate.url,['upload.wikimedia.org'])&&trusted(candidate.thumbnail,['upload.wikimedia.org','thumb.wikimedia.org'])&&
    trusted(c.sourceUrl,['commons.wikimedia.org'])&&rightsMatch(c.license,c.licenseUrl));
}
function sameSubject(a:string|undefined,b:string){return (a||'').trim().slice(0,120)===b;}
function ensureReviewed(plan:ArticleMediaPlan,slotId:string,url:string,approved:boolean){
  if(approved!==true)throw Error('Review the exact image and its source/license before inserting.');
  const slot=plan.slots.find(x=>x.id===slotId);
  if(!slot||slot.status!=='review')throw Error('No reviewable media candidate for this slot.');
  const image=slot.candidates.find(x=>x.url===url);
  if(!image||!validMediaCandidate(image))throw Error('Choose a valid candidate from this slot.');
  if(image.illustrative&&(slot.kind==='product'||slot.kind==='featured'&&Boolean(slot.sectionId)||!slot.illustrative||image.illustrationContext!==slot.querySubject))throw Error('Illustrative images cannot represent exact product photos.');
  return {slot,image};
}
function mediaFields(image:ReusableImage){return {imageUrl:image.url,imageAlt:image.title,imageCaption:image.illustrative?"Illustrative example — "+image.title+" (not a claim about the exact product or future model)":image.title,imageCredit:{...image.credit}};}
function uniqueId(base:string,sections:Section[]):string{
 let id=base+'-reviewed-media',suffix=2;
 while(sections.some(s=>s.id===id))id=base+'-reviewed-media-'+(suffix++);
 return id;
}
/** Explicit, candidate-specific confirmation. Never overwrites media or changes the source article. */
export function applyReviewedMedia(article:ArticleData,plan:ArticleMediaPlan,slotId:string,candidateUrl:string,approved:boolean):ArticleData{
  if(article.id!==plan.articleId||article.title.trim().slice(0,120)!==plan.title)throw Error('The draft changed. Refresh its media suggestions.');
  const {slot,image}=ensureReviewed(plan,slotId,candidateUrl,approved);
  if(slot.kind==='featured'){
    if(article.featuredImageUrl?.trim())throw Error('The featured image is already set. Replace it through Media Studio.');
    // Affiliate hero may be the first product rather than the full comparison.
    if(slot.sectionId){
      const product=article.sections.find(s=>s.id===slot.sectionId&&s.type==='product_pick');
      if(!product||!sameSubject(product.productName,slot.subject))throw Error('The hero subject changed. Refresh suggestions.');
    }else if(!sameSubject(article.title,slot.subject))throw Error('The hero subject changed. Refresh suggestions.');
    return {...article,featuredImageUrl:image.url,featuredImageAlt:image.title,featuredImageCaption:image.illustrative?"Illustrative example — "+image.title+" (not a claim about the exact product or future model)":undefined,featuredImageCredit:{...image.credit},pendingSourceImage:undefined,updatedAt:new Date().toISOString()};
  }
  const index=article.sections.findIndex(s=>s.id===slot.sectionId);
  if(index<0)throw Error('The target section no longer exists. Refresh suggestions.');
  const target=article.sections[index], sections=[...article.sections];
  if(slot.kind==='product'){
    if(target.type!=='product_pick'||!sameSubject(target.productName,slot.subject))throw Error('The product changed. Refresh suggestions.');
    if(target.productImageUrl?.trim())throw Error('A product image is already set. Replace it through Media Studio.');
    sections[index]={...target,productImageUrl:image.url,productImageCredit:{...image.credit}};
  }else{
    if(!['heading_text','image_caption'].includes(target.type)||!sameSubject(target.heading,slot.subject))throw Error('The section changed. Refresh suggestions.');
    if(target.type==='image_caption'){
       if(target.imageUrl?.trim())throw Error('This section already has an image. Replace it through Media Studio.');
       sections[index]={...target,...mediaFields(image)};
    }else{
       const base=target.id+'-reviewed-media';
       if(sections.some(x=>x.id===base||x.id.startsWith(base+'-')))throw Error('This section already has reviewed media.');
       sections.splice(index+1,0,{id:uniqueId(target.id,sections),type:'image_caption',...mediaFields(image)});
    }
  }
  return {...article,sections,updatedAt:new Date().toISOString()};
}
