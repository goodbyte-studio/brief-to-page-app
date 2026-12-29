import React,{useMemo,useState} from 'react';
import { FileText, ImagePlus, Link2, ArrowRight, Check, X, Upload, Lock, ListChecks } from 'lucide-react';
import type {ArticleData} from '../types';
import {safePublicationLink} from '../utils/seoSuite';
import {affectedLiteralCitationNumbers} from '../utils/literalCitations';
import {preparePublishingReview} from '../utils/publishingReview';
import {composeSuppliedArticle, EMPTY_PUBLISHING_INPUT, MAX_ARTICLE_CHARS, MAX_NOTES_CHARS, MAX_IMAGE_ENCODED_BYTES, parsePublishingReferences, type PublicationImageInput, type PublishingInput} from '../utils/publishingInput';

interface Props {
 onCreate:(article:ArticleData)=>boolean;
 onWrite:()=>void;
}
const fresh=():PublishingInput=>({...EMPTY_PUBLISHING_INPUT,images:[]});
async function readLocalImage(file:File):Promise<string>{
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>12*1024*1024)
  throw Error('Choose a JPEG, PNG, or WebP up to 12 MB.');
 const bitmap=await createImageBitmap(file);
 try{
   if(!bitmap.width||!bitmap.height)throw Error('Invalid image.');
   const canvas=document.createElement('canvas');
   const ratio=Math.min(1,1600/Math.max(bitmap.width,bitmap.height));
   canvas.width=Math.max(1,Math.round(bitmap.width*ratio));canvas.height=Math.max(1,Math.round(bitmap.height*ratio));
   const ctx=canvas.getContext('2d');if(!ctx)throw Error('Image processing is unavailable.');
   ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
   for(const quality of [.85,.73,.6,.47]){
     const data=canvas.toDataURL('image/webp',quality);
     if(data.startsWith('data:image/webp;')&&data.length<=MAX_IMAGE_ENCODED_BYTES)return data;
   }
   throw Error('Image is too detailed for browser draft storage; resize it before uploading.');
 }finally{bitmap.close()}
}
export const PublishingStudio:React.FC<Props>=({onCreate,onWrite})=>{
 const [input,setInput]=useState<PublishingInput>(fresh);
 const [error,setError]=useState(''),[loading,setLoading]=useState(false);
 const [metaOpen,setMetaOpen]=useState(false);
 const [created,setCreated]=useState(false);
 const [punctuation,setPunctuation]=useState(false),[boilerplate,setBoilerplate]=useState(false);
 const [proposal,setProposal]=useState<{original:ArticleData;article:ArticleData;changes:string[]}|null>(null);
 const update=<K extends keyof PublishingInput,>(key:K,value:PublishingInput[K])=>{setInput(prev=>({...prev,[key]:value}));setError('');setCreated(false);setProposal(null)};
 const words=input.article.trim().split(/\s+/).filter(Boolean).length;
 const slots=input.images.length;
 const readText=async(file:File|undefined,field:'article'|'researchNotes')=>{
   if(!file)return;
   try{const limit=field==='article'?MAX_ARTICLE_CHARS:MAX_NOTES_CHARS;if(file.size>limit*4||!(/\.(?:md|markdown|txt)$/i.test(file.name)))throw Error('Choose a plain-text or Markdown file within the size limit.');
     const text=await file.text();if(text.length>limit||text.includes('\0'))throw Error('The selected text file is invalid or too large.');
     update(field,text);
   }catch(e){setError(e instanceof Error?e.message:'Could not read file.')}
 };
 const upload=async(file:File|undefined)=>{
   if(!file)return;
   if(slots>=5){setError('Use at most five uploaded images.');return;}
   setLoading(true);setError('');
   try{
     const dataUrl=await readLocalImage(file);
     setInput(prev=>({...prev,images:[...prev.images,{id:crypto.randomUUID(),dataUrl,alt:'',caption:'',creator:'',permission:'',sourceUrl:'',licenseUrl:'',reviewed:false,position:prev.images.some(i=>i.position==='hero')?'after-article':'hero'}]}));
   }catch(e){setError(e instanceof Error?e.message:'Could not load image.')}
   finally{setLoading(false)}
 };
 const editImage=(id:string,patch:Partial<PublicationImageInput>)=>update('images',input.images.map(image=>image.id===id?{...image,...patch}:image));
 const save=(article:ArticleData)=>{const ok=onCreate(article);if(ok){setCreated(true);setProposal(null);}else setError('The draft could not be saved. Your inputs remain here; back up existing drafts and try again.');};
 const review=()=>{try{
   const original=composeSuppliedArticle(input,'publication-'+crypto.randomUUID(),new Date().toISOString());
   const prepared=preparePublishingReview(original,{punctuation:punctuation?'replace-em-dash':'preserve',removeBoilerplate:boilerplate});
   if(punctuation||boilerplate)setProposal({original,article:prepared.article,changes:prepared.changes});
   else save(prepared.article);
 }catch(e){setError(e instanceof Error?e.message:'Could not create the draft.')}};
 const refCount=useMemo(()=>input.references.trim().split(/\r?\n/).filter(s=>s.trim()).length,[input.references]);
 return <section className="publishing-workspace" aria-label="Publishing Studio">
   <div className="publishing-intro"><div><p className="publishing-kicker">PUBLISHING WORKSPACE</p><h1>Bring your article.<br/><span>Make it a page.</span></h1><p>Paste your finished writing, add research and the images you have permission to publish. Prepare an editable, SEO-reviewed page without calling an AI model.</p></div><button className="compose-secondary" onClick={onWrite}>Use original research &amp; writing mode <ArrowRight size={16}/></button></div>
   <div className="publishing-grid">
     <div className="publishing-inputs">
      <section className="publishing-card"><div className="publishing-card-heading"><FileText size={20}/><div><h2>01 · Article</h2><p>Markdown or plain text. Your writing stays yours.</p></div></div>
       <label className="publishing-field"><span>Article title (optional if Markdown starts with # Title)</span><input value={input.title} onChange={e=>update('title',e.target.value)} maxLength={220} placeholder="The title of your finished article"/></label>
       <label className="publishing-field"><span>Finished article</span><textarea aria-label="Finished article" className="publishing-article" value={input.article} onChange={e=>update('article',e.target.value)} maxLength={MAX_ARTICLE_CHARS} placeholder={'# Your title\n\nYour opening paragraph.\n\n## Section heading\nYour article text...'}/></label>
       <div className="publishing-row"><label className="publishing-upload"><Upload size={16}/> Import .txt or .md<input type="file" aria-label="Import finished article" accept=".txt,.md,.markdown,text/plain,text/markdown" onChange={e=>{void readText(e.target.files?.[0],'article');e.target.value=''}}/></label><span className="publishing-muted">{words.toLocaleString()} words</span></div>
      </section>
      <section className="publishing-card"><div className="publishing-card-heading"><Link2 size={20}/><div><h2>02 · Research &amp; references</h2><p>Separate source notes and links from the page itself.</p></div></div>
       <label className="publishing-field"><span>Research notes (private to this draft)</span><textarea aria-label="Research notes" rows={5} value={input.researchNotes} onChange={e=>update('researchNotes',e.target.value)} maxLength={MAX_NOTES_CHARS} placeholder="Paste your research notes, fact-check reminders and context. This field is not exported."/></label>
       <label className="publishing-upload"><Upload size={16}/> Import research notes<input type="file" aria-label="Import research notes" accept=".txt,.md,.markdown,text/plain,text/markdown" onChange={e=>{void readText(e.target.files?.[0],'researchNotes');e.target.value=''}}/></label>
       <label className="publishing-field"><span>References to show on the article</span><textarea aria-label="References" rows={4} placeholder={'Source title | https://publisher.org/source\nhttps://publisher.org/another-source'} value={input.references} onChange={e=>update('references',e.target.value)}/><small>One source per line, up to 12. Links are supplied by you, not verified automatically. ({refCount}/12)</small></label>
      </section>
      <section className="publishing-card"><div className="publishing-card-heading"><ImagePlus size={20}/><div><h2>03 · Images &amp; media</h2><p>Upload your own or authorized pictures, with alt text and credit.</p></div></div>
       {!slots&&<div className="publishing-empty"><ImagePlus size={26}/><p>No image supplied yet. Optional: use a lead image or add illustrations after the article introduction or ending.</p></div>}
       {input.images.map((image,i)=><div key={image.id} className="publishing-media"><div className="publishing-media-preview"><img src={image.dataUrl} alt={image.alt||'Selected local image preview'}/><button className="compose-secondary" onClick={()=>update('images',input.images.filter(x=>x.id!==image.id))} aria-label={'Remove image '+(i+1)}><X size={16}/> Remove</button></div>
         <div className="publishing-media-fields"><label className="publishing-field"><span>Placement</span><select value={image.position} onChange={e=>editImage(image.id,{position:e.target.value as PublicationImageInput['position']})}><option value="hero">Lead image</option><option value="after-intro">After introduction</option><option value="after-article">After article</option></select></label>
         <label className="publishing-field"><span>Alt text *</span><input value={image.alt} onChange={e=>editImage(image.id,{alt:e.target.value})} placeholder="Describe what the image shows"/></label>
         <label className="publishing-field"><span>Caption</span><input value={image.caption} onChange={e=>editImage(image.id,{caption:e.target.value})}/></label>
         <label className="publishing-field"><span>Creator / credit *</span><input value={image.creator} onChange={e=>editImage(image.id,{creator:e.target.value,reviewed:false})}/></label>
         <label className="publishing-field"><span>License or permission *</span><input value={image.permission} onChange={e=>editImage(image.id,{permission:e.target.value,reviewed:false})} placeholder="My photo, CC BY 4.0, written permission…"/></label>
         <label className="publishing-field"><span>Source URL (optional)</span><input value={image.sourceUrl} onChange={e=>editImage(image.id,{sourceUrl:e.target.value,reviewed:false})} placeholder="https://…"/></label>
         <label className="publishing-field"><span>License URL (optional)</span><input value={image.licenseUrl} onChange={e=>editImage(image.id,{licenseUrl:e.target.value,reviewed:false})} placeholder="https://…"/></label>
         <label className="publishing-check"><input type="checkbox" checked={image.reviewed} onChange={e=>editImage(image.id,{reviewed:e.target.checked})}/> I reviewed the rights and can use this image.</label></div></div>)}
       {slots<5&&<label className="publishing-upload"><ImagePlus size={16}/>{loading?'Preparing image…':'Upload image'}<input type="file" disabled={loading} aria-label="Upload local image" accept="image/jpeg,image/png,image/webp" onChange={e=>{void upload(e.target.files?.[0]);e.target.value=''}}/></label>}
       <p className="publishing-muted">Images are resized locally for manageable drafts; no image is sent to an AI or fetched from the web.</p>
      </section>
      <section className="publishing-card"><button className="publishing-disclosure" aria-expanded={metaOpen} onClick={()=>setMetaOpen(x=>!x)}><div><h2>04 · Page settings</h2><p>Search metadata, URL and optional ad positions.</p></div><span>{metaOpen?'Hide':'Edit settings'}</span></button>
      {metaOpen&&<div className="publishing-settings">
       {([{key:'description',label:'Search description',placeholder:'A short accurate summary of your article'},{key:'slug',label:'URL slug',placeholder:'auto from title'},{key:'author',label:'Author',placeholder:'Your author name'},{key:'category',label:'Category',placeholder:'Guide, technology, travel…'},{key:'primaryKeyword',label:'Primary keyword',placeholder:'Main search term'},{key:'secondaryKeywords',label:'Secondary keywords',placeholder:'Comma-separated'},{key:'siteBase',label:'Website base (HTTPS)',placeholder:'https://yourwebsite.com'}] as const).map(f=><label key={f.key} className="publishing-field"><span>{f.label}</span><input value={input[f.key]} onChange={e=>update(f.key,e.target.value)} placeholder={f.placeholder}/></label>)}
       <label className="publishing-field"><span>Ad positions</span><select value={input.adMode} onChange={e=>update('adMode',e.target.value as PublishingInput['adMode'])}><option value="off">No ad positions</option><option value="on">Reserve responsive positions</option><option value="inherit">Use theme default</option></select><small>No ad network code is injected.</small></label>
       <label className="publishing-check"><input type="checkbox" checked={punctuation} onChange={e=>{setPunctuation(e.target.checked);setProposal(null)}}/> Optional: replace prose em dashes with commas (review changes first).</label>
       <label className="publishing-check"><input type="checkbox" checked={boilerplate} onChange={e=>{setBoilerplate(e.target.checked);setProposal(null)}}/> Optional: remove exact introductory or trailing assistant boilerplate (review changes first).</label>
       <label className="publishing-check"><input type="checkbox" checked={input.affiliateDisclosure} onChange={e=>update('affiliateDisclosure',e.target.checked)}/> This article includes affiliate links; show disclosure.</label>
      </div>}
      </section>
     </div>
     <aside className="publishing-aside"><div className="publishing-card publishing-summary"><div className="publishing-card-heading"><ListChecks size={20}/><div><h2>Prepare your page</h2><p>Local and review-first.</p></div></div>
       <ul><li><Check size={16}/> Keep authored content and source order</li><li><Check size={16}/> Build layout, anchors and article metadata</li><li><Check size={16}/> Include only reviewed uploaded images</li><li><Check size={16}/> Open editor, preview and SEO review</li></ul>
       <dl><div><dt>Article words</dt><dd>{words}</dd></div><div><dt>Reference lines</dt><dd>{refCount}</dd></div><div><dt>Images</dt><dd>{slots}</dd></div></dl>
       {error&&<p role="alert" className="publishing-error">{error}</p>}
       {proposal&&<div className="publishing-proposal"><h3 className="font-semibold">Review optional cleanup</h3><ul>{proposal.changes.map((change,i)=><li key={i}>{change}</li>)}</ul>
         <details><summary>Compare text before and after</summary>{proposal.original.sections.map((s,i)=>{const edited=proposal.article.sections[i];return s.body!==edited?.body||s.heading!==edited?.heading?<div className="publishing-diff" key={s.id}><strong>Before</strong><pre>{s.heading}{'\n'}{s.body}</pre><strong>After</strong><pre>{edited?.heading}{'\n'}{edited?.body}</pre></div>:null;})}</details>
         <button type="button" className="publishing-create" onClick={()=>save(proposal.article)}>Accept changes &amp; create draft</button><button type="button" className="compose-secondary" onClick={()=>setProposal(null)}>Cancel cleanup</button></div>}
       {created&&<p role="status" className="publishing-success">Draft created. Open the editor to review.</p>}
       {!proposal&&<button type="button" className="publishing-create" disabled={loading||!input.article.trim()} onClick={review}>Create page draft <ArrowRight size={18}/></button>}
       <p className="publishing-private"><Lock size={15}/> No AI call. Nothing goes live until you export and publish.</p>
     </div></aside>
   </div>
 </section>;
};

/** Author-owned local notes and reference links remain editable after composition. */
export const SuppliedNotesPanel:React.FC<{article:ArticleData;onChange:(fields:Partial<ArticleData>)=>void}>=({article,onChange})=>{
 const [refs,setRefs]=useState((article.sources||[]).map(s=>s.title===s.uri?s.uri:s.title+' | '+s.uri).join('\n'));
 const [error,setError]=useState('');
 const [warning,setWarning]=useState<{token:string;markers:number[]}|null>(null);
 const apply=(reviewed=false)=>{try{const sources=parsePublishingReferences(refs);
   const markers=affectedLiteralCitationNumbers(article,sources);
   const token=JSON.stringify([article.id,article.updatedAt,refs,article.sources||[],markers]);
   if(markers.length&&(!reviewed||warning?.token!==token)){setError('');setWarning({token,markers});return;}
   // Source indexes are positional. Do not silently reassign an existing
   // citation to a different source after the author edits this list.
   const old=article.sources||[];
   const sections=article.sections.map(section=>({...section,sourceIds:section.sourceIds?.flatMap(id=>{const uri=safePublicationLink(old[id-1]?.uri);const next=uri?sources.findIndex(s=>safePublicationLink(s.uri)===uri):-1;return next<0?[]:[next+1]})}));
   onChange({sources,sections,researchReview:{warning:'References are supplied by the author and have not been fetched or verified.',references:sources.map(s=>({url:s.uri,status:'Author supplied — unverified'}))}});
   setError('');setWarning(null);
 }catch(e){setWarning(null);setError(e instanceof Error?e.message:'Invalid references.');}};
 return <details className="bg-white border border-[#d5ddd5] rounded-lg p-4"><summary className="font-semibold cursor-pointer">Private research notes &amp; references</summary>
 <label className="publishing-field mt-3"><span>Notes remain in the local draft; not included in HTML export.</span><textarea aria-label="Private research notes" rows={4} maxLength={MAX_NOTES_CHARS} value={article.publicationNotes||''} onChange={e=>onChange({publicationNotes:e.target.value})}/></label>
 <label className="publishing-field"><span>Article reference links</span><textarea rows={4} aria-label="Edit article references" value={refs} onChange={e=>{setRefs(e.target.value);setWarning(null);setError('')}} placeholder="Title | https://publisher.org/source"/></label>
 {error&&<p role="alert" className="publishing-error">{error}</p>}
 {warning&&<div role="alert" className="publishing-error"><p>Possible inline citation numbers {warning.markers.map(n=>'['+n+']').join(', ')} would refer to different or removed references. Your written text will not be changed. Keep the original order or review these numbers before continuing.</p><button type="button" className="compose-secondary" onClick={()=>setWarning(null)}>Cancel review</button> <button type="button" className="compose-secondary" onClick={()=>apply(true)}>Save anyway after reviewing inline markers</button></div>}
 <button type="button" className="compose-secondary" onClick={()=>apply()}>Save reference list</button>
 </details>;
};
