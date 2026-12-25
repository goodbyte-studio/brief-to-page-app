import type { ArticleData, MediaCredit, Section } from '../types';
import { calculateReadTime, slugify } from './markdown';
import { createManualMediaCredit, safeEditorialImageUrl } from './mediaRights';
import { normalizedSiteBase } from './siteProfile';

export interface PublicationImageInput {
  id: string;
  dataUrl: string;
  alt: string;
  caption: string;
  creator: string;
  permission: string;
  sourceUrl: string;
  licenseUrl: string;
  reviewed: boolean;
  position: 'hero' | 'after-intro' | 'after-article';
}
export interface PublishingInput {
  article: string;
  researchNotes: string;
  references: string;
  title: string;
  description: string;
  slug: string;
  author: string;
  category: string;
  primaryKeyword: string;
  secondaryKeywords: string;
  siteBase: string;
  adMode: 'inherit'|'on'|'off';
  affiliateDisclosure: boolean;
  images: PublicationImageInput[];
}
export const EMPTY_PUBLISHING_INPUT: PublishingInput = {
  article:'',researchNotes:'',references:'',title:'',description:'',slug:'',author:'',
  category:'',primaryKeyword:'',secondaryKeywords:'',siteBase:'',adMode:'off',
  affiliateDisclosure:false,images:[],
};
export const MAX_IMAGE_ENCODED_BYTES=400_000;
export const MAX_TOTAL_IMAGE_ENCODED_BYTES=1_200_000;
export const MAX_ARTICLE_CHARS=160_000;
export const MAX_NOTES_CHARS=40_000;

function safeRef(raw:string):string {
  try { const url=new URL(raw); return ['https:','http:'].includes(url.protocol)&&!url.username&&!url.password?url.href:''; }
  catch {return '';}
}

/** Author-supplied references only. No fetching, no verification claim. */
export function parsePublishingReferences(input:string):NonNullable<ArticleData['sources']> {
 const lines=input.trim().split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 if(lines.length>12)throw new Error('Use up to 12 references per article.');
 const seen=new Set<string>();
 const result:NonNullable<ArticleData['sources']>=[];
 for(const [index,line] of lines.entries()){
   const match=line.match(/^(.+?)\s*\|\s*(https?:\/\/\S+)$/i);
   const md=line.match(/^\[([^\]]+)\]\((https?:\/\/\S+)\)$/i);
   const url=safeRef(match?.[2]||md?.[2]||line);
   if(!url)throw new Error('Reference '+(index+1)+' must be a web URL, Title | URL, or Markdown link.');
   if(seen.has(url))continue;
   seen.add(url);result.push({title:(match?.[1]||md?.[1]||url).trim(),uri:url});
 }
 return result;
}

/** Preserve body, source order, and explicit subheadings. Fences are not headings. */
export function parseSuppliedArticle(text:string, explicitTitle:string):{title:string;sections:Section[]}{
 if(text.length>MAX_ARTICLE_CHARS)throw new Error('Article is too long for one local draft.');
 const lines=text.replace(/\r\n?/g,'\n').split('\n');
 let title=explicitTitle.trim(),first=lines.findIndex(x=>x.trim());
 if(first<0)throw new Error('Paste or upload a finished article.');
 const firstTitle=/^#\s+(.+?)\s*#*\s*$/.exec(lines[first]);
 if(firstTitle){if(!title)title=firstTitle[1];lines.splice(first,1);}
 if(!title)throw new Error('Enter an article title or start the Markdown with # Title.');
 if(title.length>220)throw new Error('Use a title of 220 characters or fewer.');
 const sections:Section[]=[];let heading='',body:string[]=[],fence='';
 const flush=()=>{const content=body.join('\n').trim();if(content||heading){sections.push({id:'supplied-'+(sections.length+1),type:'heading_text',...(heading?{heading}:{}),body:content});}body=[];heading='';};
 for(const line of lines){
   const marker=/^\s{0,3}(`{3,}|~{3,})/.exec(line);
   if(marker){
     if(!fence)fence=marker[1];
     else if(marker[1][0]===fence[0]&&marker[1].length>=fence.length)fence='';
     body.push(line);continue;
   }
   const sectionHeading=!fence?/^#{1,2}\s+(.+?)\s*#*\s*$/.exec(line):null;
   if(sectionHeading){flush();heading=sectionHeading[1];}
   else body.push(line);
 }
 flush();
 if(!sections.some(s=>s.body?.trim()))throw new Error('Add article text below the title.');
 return {title,sections};
}

function validateImage(image:PublicationImageInput):MediaCredit{
 if(!image.reviewed)throw new Error('Review the permission for every image before creating the draft.');
 if(!image.alt.trim())throw new Error('Enter meaningful alt text for every image.');
 if(!/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(image.dataUrl)||!safeEditorialImageUrl(image.dataUrl))throw new Error('Only locally supplied JPEG, PNG, or WebP images are accepted.');
 if(image.dataUrl.length>MAX_IMAGE_ENCODED_BYTES)throw new Error('An image is too large for local draft storage.');
 return createManualMediaCredit(image.creator,image.permission,image.sourceUrl,image.licenseUrl);
}
export function composeSuppliedArticle(input:PublishingInput,id:string,now:string):ArticleData{
 const {title,sections}=parseSuppliedArticle(input.article,input.title);
 if(input.researchNotes.length>MAX_NOTES_CHARS)throw new Error('Research notes are too long.');
 const sources=parsePublishingReferences(input.references);
 if(input.siteBase.trim()&&!normalizedSiteBase(input.siteBase))throw new Error('Enter a valid HTTPS website base, or leave it blank.');
 const slug=slugify(input.slug||title);
 if(!slug||slug.length>150)throw new Error('Enter a valid short page slug.');
 if(input.images.length>5||input.images.reduce((sum,img)=>sum+img.dataUrl.length,0)>MAX_TOTAL_IMAGE_ENCODED_BYTES)throw new Error('Use up to five images, totaling 1.2 MB encoded.');
 if(input.images.filter(i=>i.position==='hero').length>1)throw new Error('Choose only one lead image.');
 const imageSections:Section[]=[];
 let hero: Partial<ArticleData>={};
 for(const image of input.images){
   const credit=validateImage(image);
   if(image.position==='hero') hero={featuredImageUrl:image.dataUrl,featuredImageAlt:image.alt.trim(),featuredImageCaption:image.caption.trim(),featuredImageCredit:credit};
   else imageSections.push({id:'supplied-image-'+image.id,type:'image_caption',imageUrl:image.dataUrl,imageAlt:image.alt.trim(),imageCaption:image.caption.trim(),imageCredit:credit,...(image.position==='after-article'?{heading:''}:{})});
 }
 const introImages=imageSections.filter(s=>input.images.find(i=>'supplied-image-'+i.id===s.id)?.position==='after-intro');
 const endImages=imageSections.filter(s=>!introImages.includes(s));
 const resultSections=[sections[0],...introImages,...sections.slice(1),...endImages];
 return {id,title,slug,category:input.category.trim(),readTime:calculateReadTime(input.article),date:'',author:input.author.trim(),
  description:input.description.trim(),heroLabel:'',canonicalBase:normalizedSiteBase(input.siteBase),updatedAt:now,
  publicationOrigin:'supplied',publicationNotes:input.researchNotes.trim(),sources,
  researchReview:{warning:'References are supplied by the author and have not been fetched or verified. Review factual claims before publishing.',
    references:sources.map(s=>({url:s.uri,status:'Author supplied — unverified'}))},
  sections:resultSections,showTableOfContents:sections.filter(s=>s.heading).length>=2,standaloneCss:true,
  affiliateDisclosure:input.affiliateDisclosure,adSlotsOverride:input.adMode,reserveAdSlots:input.adMode==='on',
  primaryKeyword:input.primaryKeyword.trim(),secondaryKeywords:input.secondaryKeywords.split(',').map(x=>x.trim()).filter(Boolean).slice(0,20),
  ...hero};
}
