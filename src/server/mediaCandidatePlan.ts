import type { ArticleData } from '../types';
import type { ArticleMediaPlan, MediaSlot } from '../utils/articleMediaPlan';
import {validMediaCandidate} from '../utils/articleMediaPlan';
import { searchCommonsImages, rankProductCommonsImages, rankCommonsImages, rankIllustrativeCommonsImages, type ReusableImage, type CommonsMatchMode } from './reusableImages';
import { visualIllustrativeSubjects } from '../utils/visualSubjects';

type Search=(topic:string,signal?:AbortSignal,context?:string,mode?:CommonsMatchMode)=>Promise<ReusableImage[]>;
interface PlanOptions{search?:Search;signal?:AbortSignal;maxSlots?:number}
const text=(value:unknown,max=120)=>typeof value==='string'?value.trim().slice(0,max):'';
const blank=(value:unknown)=>!text(value);
const skipped=/^(?:introduction|overview|why trust us|methodology|conclusion|final (?:thoughts|verdict)|summary|sources|further reading|affiliate disclosure|faq|frequently asked questions|key takeaways)$/i;
function unfilled(id:string,kind:MediaSlot['kind'],subject:string,sectionId?:string):MediaSlot{
 return {id,kind,subject,sectionId,status:'unfilled',candidates:[]};
}
function queryText(value:string){
 // Search using headlines / named products only, never article body,
 // full research notes, URLs, API keys or personal data.
 return value.replace(/https?:\/\/\S+/gi,'').trim().slice(0,120);
}
export async function planArticleMedia(article:Pick<ArticleData,'id'|'title'|'sections'|'featuredImageUrl'>&Partial<Pick<ArticleData,'researchEvidence'>>,options:PlanOptions={}):Promise<ArticleMediaPlan>{
 const articleId=text(article?.id,200),title=text(article?.title);
 if(!articleId||!title||!Array.isArray(article?.sections))throw Error('Choose a draft with a title and sections.');
 const max=Number.isFinite(options.maxSlots)?Math.max(1,Math.min(8,Math.floor(options.maxSlots!))):6;
 const all=article.sections.slice(0,100), products=all.filter(s=>s&&s.type==='product_pick'&&text(s.id,200)&&text(s.productName));
 const slots:MediaSlot[]=[];
 if(blank(article.featuredImageUrl)){
   const product=products[0];
   // A buying guide hero may depict a named option, not falsely imply
   // a photograph shows the whole comparison.
   slots.push(unfilled('featured','featured',product?text(product.productName):title,product?text(product.id,200):undefined));
 }
 for(const product of products){
   if(slots.length>=max)break;
   if(blank(product.productImageUrl))slots.push(unfilled('product:'+text(product.id,200),'product',text(product.productName),text(product.id,200)));
 }
 for(const s of all){
   if(slots.length>=max)break;
   if(!s||!['image_caption','heading_text'].includes(s.type)||!text(s.id,200))continue;
   const subject=text(s.heading);
   if(!subject||skipped.test(subject)||!blank(s.imageUrl))continue;
   if(s.type==='heading_text'&&all.some(x=>x?.id===s.id+'-reviewed-media'||x?.id?.startsWith(s.id+'-reviewed-media-')))continue;
   slots.push(unfilled('section:'+text(s.id,200),'section',subject,text(s.id,200)));
 }
 const search=options.search||searchCommonsImages, deadline=AbortSignal.timeout(22000),
       signal=options.signal?AbortSignal.any([options.signal,deadline]):deadline;
 const cached=new Map<string,Promise<ReusableImage[]>>();
 const evidence=Array.isArray(article.researchEvidence?.sources)?article.researchEvidence!.sources.slice(0,12):[];
 const lookup=async(subject:string,mode:CommonsMatchMode,related:string)=>{
   const key=mode+'\0'+subject+'\0'+related;
   if(!cached.has(key))cached.set(key,Promise.resolve().then(async()=>{
     try{return await search(subject,signal,related,mode);}
     catch(error){
       if(options.search||signal.aborted)throw error;
       await new Promise(resolve=>setTimeout(resolve,400));
       if(signal.aborted)throw error;
       return search(subject,signal,related,mode);
     }
   }));
   return cached.get(key)!;
 };
 const run=async(slot:MediaSlot)=>{
   const context=queryText(title),exact=slot.kind==='product'||(slot.kind==='featured'&&Boolean(slot.sectionId));
   const illustrations=exact?[]:visualIllustrativeSubjects(slot.subject,title,evidence);
   const eligibleCategory=exact?[]:visualIllustrativeSubjects(slot.subject,title);
   if(!exact&&eligibleCategory.length&&!illustrations.length){
     slot.reason='No named model from readable manufacturer evidence for an illustrative image. Keep empty or upload an authorized exact example.';return;
   }
   const mode:CommonsMatchMode=exact?'product':illustrations.length?'illustrative':'editorial';
   const related=mode==='editorial'?context:'';
   const subjects=illustrations.length?illustrations.slice(0,4):[queryText(slot.subject)];
   if(!subjects[0]||signal.aborted){slot.reason='No suitable search subject or search canceled.';return;}
   if(mode==='illustrative')Object.assign(slot,{querySubject:subjects[0],illustrative:true});
   let unavailable=false;
   for(const subject of subjects){
     if(signal.aborted)break;
     try{
       const raw=await lookup(subject,mode,related);
       const vetted=(Array.isArray(raw)?raw:[]).filter(validMediaCandidate);
       const ranked=mode==='product'?rankProductCommonsImages(vetted,subject):mode==='illustrative'?rankIllustrativeCommonsImages(vetted,subject):rankCommonsImages(vetted,subject,related);
       const candidates=ranked.filter(x=>slot.kind!=='featured'||(x.width??1200)>=640).slice(0,3);
       if(signal.aborted)break;
       if(!candidates.length)continue;
       if(mode==='illustrative')Object.assign(slot,{querySubject:subject,illustrative:true});
       slot.status='review';slot.candidates=candidates;
       slot.reason=mode==='product'?'Possible product matches only; inspect exact model and rights before use.':mode==='illustrative'?'Existing-world illustrative '+subject+' model/category example only, not an upcoming model; review actual photo and rights.':'Possible relevant visuals; inspect the file and its rights before use.';
       return;
     }catch{unavailable=true;}
   }
   slot.reason=signal.aborted?'Search canceled or timed out.':unavailable?'Reusable-image search unavailable or no suitable result; slot left empty.':mode==='product'?'No rights-compatible possible exact product match. Keep empty or supply an authorized image.':mode==='illustrative'?'No suitable rights-compatible illustrative photograph of the source-named model or category. Keep empty or upload an authorized example.':'No suitable rights-compatible image. Keep empty or supply an authorized image.';
 };
 // Two independent public catalogue lookups at a time; cache duplicate hero/product queries.
 let cursor=0;const worker=async()=>{while(cursor<slots.length){const slot=slots[cursor++];await run(slot);}};
 await Promise.all([worker(),worker()]);
 return {articleId,title,slots};
}
