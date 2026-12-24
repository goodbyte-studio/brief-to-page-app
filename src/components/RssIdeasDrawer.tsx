import React,{useEffect,useRef,useState} from 'react';
import type {RssLead} from '../server/rssFeed';
import {loadRssWorkspace,mergeWorkspaceLeads,normalizeSavedFeed,RSS_WORKSPACE_KEY,type SavedFeed} from '../utils/rssWorkspace';
import type {NicheIdea} from '../server/nicheIdeas';
export function RssIdeasDrawer({onChoose,disabled}:{onChoose:(idea:NicheIdea)=>void;disabled:boolean}){
 const [open,setOpen]=useState(false),[workspace,setWorkspace]=useState(()=>loadRssWorkspace(localStorage)),[name,setName]=useState(''),[url,setUrl]=useState(''),[status,setStatus]=useState<Record<string,string>>({}),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const request=useRef<AbortController|null>(null);
 useEffect(()=>{try{localStorage.setItem(RSS_WORKSPACE_KEY,JSON.stringify(workspace))}catch{setNotice('Feed settings could not be saved in browser storage.');}},[workspace]);
 useEffect(()=>()=>request.current?.abort(),[]);
 function add(){const feed=normalizeSavedFeed(name,url);if(!feed){setNotice('Enter a feed name and a public HTTPS RSS/Atom URL.');return;}if(workspace.feeds.some(f=>f.id===feed.id)){setNotice('This feed is already saved.');return;}if(workspace.feeds.length>=8){setNotice('Remove an unused feed before adding more (8 saved feeds maximum).');return;}setWorkspace(prev=>({...prev,feeds:[...prev.feeds,feed]}));setName('');setUrl('');setNotice('Feed saved. Refresh to fetch new topic leads.');}
 async function refresh(feeds:SavedFeed[]){
   if(!feeds.length||request.current||disabled)return;
   const controller=new AbortController();request.current=controller;setBusy(true);setNotice('');
   try{
     // Up to four feeds per request; server reads no more than two simultaneously.
     for(let offset=0;offset<feeds.length;offset+=4){
       const batch=feeds.slice(offset,offset+4);
       setStatus(prev=>({...prev,...Object.fromEntries(batch.map(f=>[f.id,'Refreshing…']))}));
       const r=await fetch('/api/rss/refresh',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({feeds:batch.map(({id,url})=>({id,url}))}),signal:controller.signal});
       const data=await r.json();if(!r.ok||!Array.isArray(data.reports))throw Error(data.error||'Feed refresh unavailable.');
       const incoming:RssLead[]=data.reports.flatMap((report:any)=>Array.isArray(report.items)?report.items.map((lead:RssLead)=>({...lead,feedUrl:batch.find(feed=>feed.id===report.id)?.url||lead.feedUrl})):[]);
       setWorkspace(prev=>({...prev,leads:mergeWorkspaceLeads(prev.leads,incoming,prev.feeds)}));
       setStatus(prev=>({...prev,...Object.fromEntries(data.reports.map((rep:any)=>[rep.id,rep.status==='ok'?rep.items.length+' topic leads read'+(rep.rightsNotice?' · Publisher rights notice: '+rep.rightsNotice.slice(0,160):''):rep.error||'Unavailable']))}));
     }
     setNotice('Refresh complete. Repeated source article URLs are shown once; leads are not verified facts.');
   }catch(e:any){if(!controller.signal.aborted)setNotice(e.message||'Refresh failed. Saved feeds and existing leads are intact.');}
   finally{if(request.current===controller){request.current=null;setBusy(false);}}
 }
 return <div className="mt-3"><button type="button" className="compose-options text-xs" disabled={disabled} aria-expanded={open} onClick={()=>setOpen(!open)}>RSS research</button>
 {open&&<section aria-label="RSS research workspace" className="border rounded-xl p-4 bg-white mt-3 text-sm"><p className="font-semibold">Subscribe to source feeds</p><p className="text-xs text-gray-600 mt-1">Save public RSS/Atom feeds in this browser, refresh them when ready, and choose fresh article ideas. Feed metadata is a research lead, not verification or reuse permission. No automatic writing or publishing.</p>
 <div className="grid sm:grid-cols-2 gap-2 mt-3"><label className="text-xs">Feed name<input value={name} disabled={busy} onChange={e=>setName(e.target.value)} placeholder="e.g. Publisher newsroom" className="w-full border rounded p-2 block" maxLength={100}/></label><label className="text-xs">RSS / Atom URL<input type="url" value={url} disabled={busy} onChange={e=>setUrl(e.target.value)} placeholder="https://publisher.example/feed.xml" className="w-full border rounded p-2 block"/></label></div><button type="button" onClick={add} disabled={busy||disabled} className="compose-options border mt-2">Save feed</button>
 {workspace.feeds.length>0&&<div className="mt-4"><button type="button" className="compose-options border" onClick={()=>void refresh(workspace.feeds)} disabled={busy||disabled}>Refresh all feeds</button>{busy&&<button type="button" className="compose-options" onClick={()=>request.current?.abort()}>Stop refresh</button>}
 {workspace.feeds.map(feed=><div key={feed.id} className="flex flex-wrap gap-2 mt-2 border-t pt-2 items-center"><div className="min-w-0 flex-1"><p className="font-medium">{feed.name}</p><a className="text-xs underline break-all" href={feed.url} target="_blank" rel="noopener noreferrer">{feed.url}</a><p className="text-xs text-gray-600">{status[feed.id]||'Saved, ready to refresh'}</p></div><button type="button" disabled={busy||disabled} className="compose-options" aria-label={'Refresh '+feed.name} onClick={()=>void refresh([feed])}>Refresh</button><button type="button" disabled={busy||disabled} className="compose-options" aria-label={'Remove '+feed.name} onClick={()=>setWorkspace(prev=>{const feeds=prev.feeds.filter(f=>f.id!==feed.id);return {feeds,leads:mergeWorkspaceLeads(prev.leads,[],feeds)}})}>×</button></div>)}</div>}
 {notice&&<p className="text-xs mt-3 text-gray-700" role="status">{notice}</p>}
 {workspace.leads.length>0&&<div className="mt-5"><h3 className="font-semibold">Topic queue · {workspace.leads.length} distinct source articles</h3>{workspace.leads.map(lead=><div className="border-t pt-3 mt-3" key={lead.id}><p className="text-xs text-gray-600">{lead.feedTitle} · {lead.publishedAt?lead.publishedAt.slice(0,10)+' (publisher date)':'Undated'} · Research lead, unverified</p><a href={lead.url} className="font-medium underline" target="_blank" rel="noopener noreferrer">{lead.title} ↗</a><p className="text-xs mt-1 text-gray-700">Verify this topic independently and write an original article; do not copy the source.</p><button type="button" className="compose-options border mt-2" disabled={disabled} onClick={()=>{onChoose({topic:('Independently research and explain: '+lead.topic).slice(0,270),format:'explainer',status:'recent-lead',reason:'Publisher feed lead; verify facts and write original content.',references:[{title:lead.title,url:lead.url,kind:'recent-lead',date:lead.publishedAt,dateBasis:lead.publishedAt?'posted':undefined}]});setOpen(false)}}>Research this topic</button></div>)}</div>}
 </section>}
 </div>
}
