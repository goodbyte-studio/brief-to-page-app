import {Lightbulb,ChevronDown} from 'lucide-react';
import React,{useRef,useState,useEffect} from 'react';
import type {NicheIdeasReport,NicheIdea} from '../server/nicheIdeas';
export function NicheIdeasDrawer({initialTopic,onChoose,disabled,openSignal=0}:{initialTopic:string;onChoose:(idea:NicheIdea)=>void;disabled:boolean;openSignal?:number}){
 const [open,setOpen]=useState(false),[niche,setNiche]=useState(''),[busy,setBusy]=useState(false),[report,setReport]=useState<NicheIdeasReport|null>(null),[message,setMessage]=useState('');
 const request=useRef<AbortController|null>(null);
 useEffect(()=>{if(openSignal>0){setOpen(true);if(initialTopic)setNiche(initialTopic.slice(0,140));}},[openSignal]);
 useEffect(()=>()=>request.current?.abort(),[]);
 const search=async()=>{
   if(request.current||niche.trim().length<3)return;
   const controller=new AbortController();request.current=controller;setBusy(true);setMessage('');setReport(null);
   try{const res=await fetch('/api/auto-blog/ideas',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({niche:niche.trim()}),signal:controller.signal});
    const data=await res.json();if(!res.ok||!Array.isArray(data.ideas))throw Error(data.error||'Idea search unavailable');
    setReport(data);
   }catch(err:any){if(!controller.signal.aborted)setMessage(err.message||'Idea discovery unavailable. Enter your own article topic.');}
   finally{if(request.current===controller){request.current=null;setBusy(false);}}
 };
 return <div className="research-tool" data-open={open}>
 <button type="button" aria-expanded={open} disabled={disabled} className="research-tool-trigger" aria-label="Find ideas" onClick={()=>{if(!open&&!niche)setNiche(initialTopic.slice(0,140));setOpen(!open);}}><span className="research-tool-icon"><Lightbulb aria-hidden="true"/></span><span className="research-tool-copy"><strong>Find ideas</strong><small>Explore angles for a niche</small></span><ChevronDown className="research-tool-arrow" aria-hidden="true"/></button>
 {open&&<section className="research-tool-panel mt-3 border rounded-xl p-4 bg-white text-sm" aria-label="Niche idea discovery">
 <p className="font-semibold">Find a useful angle in a niche</p><p className="text-xs text-gray-600 mt-1">Search public recent leads and readable sources. No claims about traffic or earnings, and no AI call.</p>
 <div className="flex flex-wrap gap-2 mt-3"><input className="border rounded px-3 py-2 flex-1 min-w-0" aria-label="Niche to research" maxLength={140} placeholder="e.g. motorcycle riding gear" value={niche} disabled={busy} onChange={e=>{setNiche(e.target.value);setReport(null);}} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();void search()}}}/><button type="button" className="compose-options border" disabled={busy||niche.trim().length<3||disabled} onClick={()=>void search()}> {busy?'Finding ideas…':'Search for ideas'}</button>{busy&&<button type="button" className="compose-options" onClick={()=>request.current?.abort()}>Stop</button>}</div>
 {message&&<p role="status" className="text-xs mt-3 text-amber-800">{message}</p>}
 {report&&<div className="mt-3"><p role="status" className="text-xs text-gray-600">{report.readableCount} relevant readable sources · {report.recentCount} dated recent leads. {report.note}</p>
 <details className="text-xs mt-2"><summary>Source coverage</summary><ul>{report.coverage.map((x,i)=><li key={i}>{x.provider}: {x.status} ({x.count}) — {x.detail}</li>)}</ul></details>
 {report.ideas.map((idea,i)=><div key={i} className="mt-3 pt-3 border-t"><div className="text-xs font-medium text-gray-600">{idea.format} · {idea.status==='sourced-context'?'Source-backed context':idea.status==='recent-lead'?'Recent lead — not verified':'Brainstorm — no verified evidence'}</div><p className="font-medium mt-1">{idea.topic}</p><p className="text-xs text-gray-600 mt-1">{idea.reason}</p>
 {idea.references.map(ref=><p key={ref.url} className="text-xs mt-1"><a href={ref.url} target="_blank" rel="noopener noreferrer" className="underline">{ref.title} ↗</a> · {ref.kind==='readable-source'?'Readable source':'Dated lead'}{ref.date?' · '+ref.date.slice(0,10)+' ('+ref.dateBasis+')':''}</p>)}
 <button type="button" className="compose-options border mt-2" disabled={disabled} onClick={()=>{onChoose(idea);setOpen(false)}}>Use this idea</button></div>)}
 </div>}
 </section>}
 </div>
}
