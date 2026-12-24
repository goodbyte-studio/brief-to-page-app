import React, { useState, useRef, useEffect } from 'react';
import { X, Upload, Image as ImageIcon, Search, Link as LinkIcon, Check, Trash2, LoaderCircle } from 'lucide-react';
import type { MediaCredit } from '../types';
import { createManualMediaCredit, safeEditorialImageUrl, safeMediaSource } from '../utils/mediaRights';

interface MediaStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectImage: (imageUrl: string, altText?: string, caption?: string, credit?: MediaCredit) => void;
  allowLicensedSearch?: boolean;
  currentArticleTitle?: string;
  currentSectionTitle?: string;
  targetProductName?: string;
}
interface Candidate {
  title:string; url:string; thumbnail:string; credit:MediaCredit; description?:string; relevance?:string;
}
const control='w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500';
const action='inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-40';
const subtle='inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100';
const supported=['image/jpeg','image/png','image/gif','image/webp'];

export const MediaStudioModal: React.FC<MediaStudioModalProps> = ({
  isOpen,onClose,onSelectImage,currentArticleTitle,currentSectionTitle,targetProductName,allowLicensedSearch=true,
}) => {
  const subject=(currentSectionTitle||targetProductName||currentArticleTitle||'').trim();
  const [tab,setTab]=useState<'commons'|'upload'|'custom'>(allowLicensedSearch?'commons':'upload');
  const [query,setQuery]=useState(subject);
  const [results,setResults]=useState<Candidate[]>([]);
  const [status,setStatus]=useState('');
  const [busy,setBusy]=useState(false);
  const [reviewed,setReviewed]=useState<Set<string>>(new Set());
  const [unavailable,setUnavailable]=useState<Set<string>>(new Set());
  const [alt,setAlt]=useState('');
  const [caption,setCaption]=useState('');
  const [upload,setUpload]=useState<{name:string;src:string}|null>(null);
  const [drag,setDrag]=useState(false);
  const [url,setUrl]=useState('');
  const [preview,setPreview]=useState<'idle'|'pending'|'ready'|'error'>('idle');
  const [author,setAuthor]=useState('');
  const [permission,setPermission]=useState('');
  const [source,setSource]=useState('');
  const [license,setLicense]=useState('');
  const [manualRights,setManualRights]=useState(false);
  const [error,setError]=useState('');
  const file=useRef<HTMLInputElement>(null);
  const controller=useRef<AbortController|null>(null);
  const seq=useRef(0);

  useEffect(()=>{
    if(!isOpen)return;
    setTab(allowLicensedSearch?'commons':'upload');setQuery(subject);setAlt('');setCaption('');
    setResults([]);setReviewed(new Set());setUnavailable(new Set());setBusy(false);setStatus('');
    setUpload(null);setUrl('');setPreview('idle');setAuthor('');setPermission('');setSource('');setLicense('');setManualRights(false);setError('');
    return ()=>{controller.current?.abort();seq.current++;};
  },[isOpen,subject,allowLicensedSearch]);
  useEffect(()=>{
    if(!isOpen)return;
    const key=(event:KeyboardEvent)=>{if(event.key==='Escape')onClose();};
    window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
  },[isOpen,onClose]);
  if(!isOpen)return null;

  const search=async()=>{
    controller.current?.abort();
    const requestId=++seq.current, next=new AbortController();
    controller.current=next;setBusy(true);setStatus('Looking for subject-matched reusable photographs…');setResults([]);setReviewed(new Set());setUnavailable(new Set());
    try {
      const parameters=new URLSearchParams({q:query.trim(),context:currentArticleTitle||''});
      const response=await fetch('/api/media/commons?'+parameters,{signal:next.signal});
      const data=await response.json().catch(()=>null);
      if(!response.ok||!Array.isArray(data?.images))throw Error(data?.error||'Could not search reusable images.');
      if(requestId!==seq.current)return;
      const candidates:Candidate[]=data.images.filter((x:any)=>x&&typeof x.title==='string'&&safeEditorialImageUrl(x.url)&&safeEditorialImageUrl(x.thumbnail)&&x.credit&&safeMediaSource(x.credit.sourceUrl)&&typeof x.credit.author==='string'&&typeof x.credit.license==='string').slice(0,8);
      setResults(candidates);
      setStatus(candidates.length?candidates.length+' relevant candidates. Review the actual file page and each license.':'No suitable reusable images found. Try a specific object, model, place or scene, or upload an authorized photo.');
    }catch(e:unknown){if(!next.signal.aborted&&seq.current===requestId)setStatus(e instanceof Error?e.message:'Image search failed.');}
    finally{if(seq.current===requestId)setBusy(false);}
  };
  const switchTab=(next:typeof tab)=>{
    if(next!==tab){setError('');setManualRights(false);setAuthor('');setPermission('');setSource('');setLicense('');setCaption('');setAlt('');}
    setTab(next);
  };
  const processFile=(selected:File)=>{
    setError('');setManualRights(false);setUpload(null);
    if(!supported.includes(selected.type)){setError('Choose a PNG, JPG, WebP or GIF image. SVG requires conversion to a safe raster image.');return;}
    if(selected.size>10*1024*1024){setError('Choose an image under 10 MB.');return;}
    const reader=new FileReader();
    reader.onload=()=>{
      const src=typeof reader.result==='string'?safeEditorialImageUrl(reader.result):'';
      if(!src){setError('Could not read the image.');return;}
      setUpload({name:selected.name,src});
      setAlt(selected.name.replace(/\.[a-z0-9]+$/i,'').replace(/[_-]/g,' '));
    };
    reader.onerror=()=>setError('Could not read the selected image.');
    reader.readAsDataURL(selected);
  };
  const applyManual=()=>{
    try{
      const src=tab==='upload'?upload?.src||'':safeMediaSource(url);
      if(!src||!manualRights||!alt.trim()||(tab==='custom'&&preview!=='ready'))throw Error('Preview the image, describe what it shows, and confirm permission before inserting.');
      const credit=createManualMediaCredit(author,permission,source||(tab==='custom'?src:''),license);
      onSelectImage(src,alt.trim(),caption.trim(),credit);onClose();
    }catch(e:unknown){setError(e instanceof Error?e.message:'Could not use the image.');}
  };
  const safePreview=safeMediaSource(url);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-3 sm:p-4" onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="media-studio-title">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-xl" onClick={e=>e.stopPropagation()}>
        <input ref={file} type="file" accept={supported.join(',')} className="hidden" onChange={e=>{if(e.target.files?.[0])processFile(e.target.files[0]);e.target.value='';}}/>
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-200 px-4 py-4 sm:px-6">
          <div className="flex min-w-0 items-start gap-3"><div className="mt-1 rounded-xl bg-blue-50 p-3 text-blue-700"><ImageIcon className="h-5 w-5"/></div>
            <div className="min-w-0"><h2 id="media-studio-title" className="text-lg font-semibold">Media Studio</h2>
              <p className="mt-1 text-xs text-slate-600 break-words">{subject?<>Find a visual for <strong>{subject}</strong></>:'Choose a specific photo or illustration for your article.'}</p></div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close Media Studio" className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"><X className="h-5 w-5"/></button>
        </header>
        <nav className="flex shrink-0 gap-2 overflow-x-auto border-b border-slate-200 px-4 text-sm sm:px-6" aria-label="Image source">
          {allowLicensedSearch&&<button type="button" aria-pressed={tab==='commons'} className={'whitespace-nowrap py-3 px-2 border-b-2 '+(tab==='commons'?'border-blue-700 text-blue-700 font-semibold':'border-transparent text-slate-600')} onClick={()=>switchTab('commons')}><Search className="mr-1 inline h-4 w-4"/>Reusable images</button>}
          <button type="button" aria-pressed={tab==='upload'} className={'whitespace-nowrap py-3 px-2 border-b-2 '+(tab==='upload'?'border-blue-700 text-blue-700 font-semibold':'border-transparent text-slate-600')} onClick={()=>switchTab('upload')}><Upload className="mr-1 inline h-4 w-4"/>Upload Photo</button>
          <button type="button" aria-pressed={tab==='custom'} className={'whitespace-nowrap py-3 px-2 border-b-2 '+(tab==='custom'?'border-blue-700 text-blue-700 font-semibold':'border-transparent text-slate-600')} onClick={()=>switchTab('custom')}><LinkIcon className="mr-1 inline h-4 w-4"/>External Image URL</button>
        </nav>
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {tab==='commons'&&allowLicensedSearch&&<>
            <p className="text-sm text-slate-600">Search Wikimedia Commons for photographs and relevant illustrations marked CC BY, CC0 or public domain. These are candidates, not a license guarantee. Nothing is inserted automatically.</p>
            <form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();if(query.trim())void search();}}>
              <input aria-label="Reusable image search" className={control+' flex-1'} value={query} onChange={e=>{controller.current?.abort();seq.current++;setBusy(false);setQuery(e.target.value);setResults([]);setReviewed(new Set());setUnavailable(new Set());setStatus("");}} placeholder="Exact object, place, product model or scene"/>
              <button type="submit" className={action} disabled={busy||!query.trim()}>{busy&&<LoaderCircle className="h-4 w-4 motion-safe:animate-spin"/>}{busy?'Searching…':'Search Commons'}</button>
            </form>
            <p className="min-h-5 text-sm text-slate-600" role="status" aria-live="polite">{status||'Search the prefilled topic, or make it more visually specific.'}</p>
            <div className="grid gap-3 sm:grid-cols-2">{results.map(img=>
              <article key={img.url} className="flex min-w-0 flex-col gap-3 rounded-xl border border-slate-200 p-3">
                {!unavailable.has(img.url)?<img src={img.thumbnail} alt={img.title} loading="lazy" referrerPolicy="no-referrer" onError={()=>setUnavailable(old=>new Set(old).add(img.url))} className="h-40 w-full rounded-lg bg-slate-50 object-contain"/>:<div className="flex h-40 items-center justify-center rounded-lg border border-dashed border-slate-300 p-3 text-center text-sm text-slate-600">Preview unavailable. Inspect the original file page before proceeding.</div>}
                <div><p className="break-words text-sm font-semibold">{img.title}</p>{img.relevance&&<p className="mt-1 break-words text-xs text-blue-700">{img.relevance}</p>}{img.description&&<p className="mt-1 line-clamp-3 text-xs text-slate-600">{img.description}</p>}
                  <p className="mt-2 break-words text-xs text-slate-700">{img.credit.author} · {img.credit.license}</p></div>
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-blue-700">
                  <a href={safeMediaSource(img.credit.sourceUrl)} target="_blank" rel="noopener noreferrer" className="underline">Check file &amp; rights</a>
                  {safeMediaSource(img.credit.licenseUrl)&&<a href={safeMediaSource(img.credit.licenseUrl)} target="_blank" rel="noopener noreferrer" className="underline">License terms</a>}
                </div>
                <label className="mt-auto flex items-start gap-2 text-xs text-slate-700"><input type="checkbox" checked={reviewed.has(img.url)} onChange={e=>{const checked=e.target.checked;setReviewed(previous=>{const next=new Set(previous);if(checked)next.add(img.url);else next.delete(img.url);return next;});}}/>I checked the selected file page and its license, and confirm this image matches the article and my intended use.</label>
                <button type="button" className={action} disabled={!reviewed.has(img.url)} onClick={()=>{onSelectImage(img.url,img.title,undefined,img.credit);onClose();}}>Use image</button>
              </article>)}</div>
            {!busy&&status&&results.length===0&&<button type="button" className={subtle} onClick={()=>switchTab('upload')}><Upload className="h-4 w-4"/>Upload an authorized image instead</button>}
          </>}
          {tab==='upload'&&<>
            {!upload?<div onDragOver={e=>{e.preventDefault();setDrag(true);}} onDragLeave={()=>setDrag(false)} onDrop={e=>{e.preventDefault();setDrag(false);if(e.dataTransfer.files[0])processFile(e.dataTransfer.files[0]);}} className={'rounded-xl border-2 border-dashed p-7 text-center '+(drag?'border-blue-700 bg-blue-50':'border-slate-300 bg-slate-50')}>
              <Upload className="mx-auto h-8 w-8 text-blue-700"/><p className="mt-3 font-semibold">Drop your authorized photo or illustration</p><p className="mt-1 text-sm text-slate-600">PNG, JPG, WebP or GIF · up to 10 MB · embedded in the standalone article.</p><button type="button" className={action+' mt-4'} onClick={()=>file.current?.click()}>Browse Local Files</button>
            </div>:<div className="flex flex-col gap-3 rounded-xl border border-slate-200 p-3 sm:flex-row"><img src={upload.src} alt={alt||'Uploaded image preview'} className="h-36 w-full rounded-lg bg-slate-50 object-contain sm:w-48"/><div className="min-w-0 flex-1"><p className="break-words font-medium">{upload.name}</p><button className={subtle+' mt-2'} type="button" onClick={()=>file.current?.click()}>Replace File</button><button type="button" className="ml-2 p-2 text-red-700" aria-label="Remove image" onClick={()=>{setUpload(null);setManualRights(false);}}><Trash2 className="h-4 w-4"/></button></div></div>}
          </>}
          {tab==='custom'&&<>
            <p className="text-sm text-slate-600">Provide a direct HTTPS image URL you are authorized to use. External images need internet access in the exported article; do not use merchant or copyrighted images without permission.</p>
            <label className="block text-sm font-medium">Direct Image URL<input className={control+' mt-1'} type="url" value={url} onChange={e=>{setUrl(e.target.value);setPreview('pending');setManualRights(false);}} placeholder="https://example.com/your-image.jpg"/></label>
            {safePreview&&<div className="rounded-xl border border-slate-200 p-3">
              <img src={safePreview} alt="External image preview" className="h-40 w-full rounded-lg object-contain bg-slate-50" onLoad={()=>setPreview('ready')} onError={()=>setPreview('error')} referrerPolicy="no-referrer"/>
              <p role="status" className="mt-2 text-sm text-slate-600">{preview==='ready'?'Image loaded. Verify the source and permission.':preview==='error'?'Image could not load. Check the URL or choose a local file.':'Loading preview…'}</p>
            </div>}
          </>}
          {(tab==='custom'||(tab==='upload'&&upload))&&<div className="space-y-3 rounded-xl border border-slate-200 p-4">
            <h3 className="font-semibold">Accessibility and rights</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-medium">Alt text (describe what is visible)<input className={control+' mt-1'} value={alt} onChange={e=>setAlt(e.target.value)} placeholder="What does the image depict?"/></label>
              <label className="text-xs font-medium">Caption (optional)<input className={control+' mt-1'} value={caption} onChange={e=>setCaption(e.target.value)}/></label>
              <label className="text-xs font-medium">Creator/source<input className={control+' mt-1'} value={author} onChange={e=>{setAuthor(e.target.value);setManualRights(false);}} placeholder="Photographer or rights holder"/></label>
              <label className="text-xs font-medium">Rights or reviewed permission<input className={control+' mt-1'} value={permission} onChange={e=>{setPermission(e.target.value);setManualRights(false);}} placeholder="e.g. My own photo, CC BY 4.0"/></label>
              <label className="text-xs font-medium">Original source page (HTTPS, if public)<input className={control+' mt-1'} type="url" value={source} onChange={e=>{setSource(e.target.value);setManualRights(false);}}/></label>
              <label className="text-xs font-medium">License URL (HTTPS, if applicable)<input className={control+' mt-1'} type="url" value={license} onChange={e=>{setLicense(e.target.value);setManualRights(false);}}/></label>
            </div>
            <label className="flex items-start gap-2 text-sm text-slate-700"><input type="checkbox" checked={manualRights} onChange={e=>setManualRights(e.target.checked)}/>I own this image or have checked the source and have permission for this article's intended use.</label>
            <button type="button" className={action} disabled={!manualRights||!author.trim()||!permission.trim()||!alt.trim()||(tab==='custom'&&preview!=='ready')} onClick={applyManual}><Check className="h-4 w-4"/>{tab==='custom'?'Apply URL':'Use uploaded image'}</button>
          </div>}
          {error&&<p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        </div>
        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:px-6">
          <span className="text-xs text-slate-600">Only insert media after relevance and rights review. Missing images remain empty, not placeholders.</span>
          <button type="button" onClick={onClose} className={subtle}>Close</button>
        </footer>
      </div>
    </div>
  );
};
