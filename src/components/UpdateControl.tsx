import React,{useRef,useState} from 'react';
import {RefreshCw,Loader2} from 'lucide-react';
interface UpdateInfo {currentCommit:string|null;latestCommit:string;available:boolean;unknownVersion:boolean;canRestart?:boolean;reason?:string;transport?:'git'|'rest';lastCheckedAt?:string}
interface UpdateProblem {code?:string;retryAt?:string;lastKnownCommit?:string;lastCheckedAt?:string}
const pause=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
export function UpdateControl(){
 const [open,setOpen]=useState(false),[info,setInfo]=useState<UpdateInfo|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[ready,setReady]=useState(false),[confirmed,setConfirmed]=useState(false),[problem,setProblem]=useState<UpdateProblem|null>(null);
 const active=useRef(false);
 const check=async()=>{if(active.current)return;setOpen(true);setBusy(true);setInfo(null);setProblem(null);setConfirmed(false);setReady(false);setMessage('Checking the official public source repository…');try{const res=await fetch('/api/update/check',{cache:'no-store'});const data=await res.json();if(!res.ok||typeof data.latestCommit!=='string'){setProblem(data);throw Error(data.error||'Update check failed');}setInfo(data);setMessage(data.available?data.canRestart?'A newer release is available.':data.reason||'A verified staged installation is required.':'Already up to date.');}catch(e:any){setMessage(e.message||'Update check unavailable.');}finally{setBusy(false);}};
 const waitForRestart=async(commit:string)=>{
  const deadline=Date.now()+180000;setMessage('Update verified. Waiting for this installation to restart on the same address…');
  while(Date.now()<deadline){
   await pause(1200);
   try{const status=await fetch('/api/update/status',{cache:'no-store',signal:AbortSignal.timeout(2200)});if(status.ok){const state=await status.json();if(state.commit===commit&&state.status==='rolled-back'){setMessage('The update did not complete. Your previous installation was restored. Check the setup log before retrying.');return;}if(state.commit===commit&&state.status==='failed'){setMessage('The update could not be activated. Keep your original files and review the setup log before restarting.');return;}}}catch{/* expected while server restarts */}
   try{const res=await fetch('/api/health',{cache:'no-store',signal:AbortSignal.timeout(2200)});if(res.ok){const health=await res.json();if(health.status==='ok'&&health.commit===commit&&!health.updatePending){setMessage('Updated successfully. Reopening the studio…');setReady(true);window.location.reload();return;}}}catch{/* expected while server restarts */}
  }
  setMessage('Restart is taking longer than expected. Wait for the launcher’s readiness message or inspect logs/setup.log. Do not delete or reinstall the current folder.');
 };
 const stage=async()=>{if(active.current||!info?.available||!confirmed)return;active.current=true;setBusy(true);setProblem(null);setMessage('Downloading the approved release and verifying its source, dependencies and tests. Your current studio remains intact until verification succeeds.');
  try{
   const res=await fetch('/api/update/stage',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({commit:info.latestCommit,approve:true,...(info.canRestart?{restart:true}:{legacyFallback:true})})});const data=await res.json();if(!res.ok||!data.ready){setProblem(data);if(data.code==='rate-limited')setInfo(null);throw Error(data.error||'Update staging failed');}
   if(data.restart){await waitForRestart(info.latestCommit);}else{setReady(true);setMessage(data.message);}
  }catch(e:any){setMessage(e.message||'Update failed. Existing installation unchanged.');}
  finally{active.current=false;setBusy(false);}
 };
 return <div className="relative"><button type="button" onClick={()=>void check()} title="Check for Updates" aria-label="Check for Updates" className="studio-update-button h-9 px-2.5 flex items-center border rounded-lg gap-1 text-[#3c4043]"><RefreshCw className="w-4 h-4"/><span className="hidden lg:inline text-xs">Updates</span></button>
 {open&&<section role="dialog" aria-label="Studio updates" className="studio-update-dialog absolute z-50 right-0 top-11 w-[min(340px,85vw)] bg-white border rounded-xl shadow-lg p-4 text-sm"><div className="flex justify-between items-start gap-2"><h3 className="font-semibold">Studio updates</h3><button type="button" aria-label="Close updates" onClick={()=>setOpen(false)} disabled={busy}>×</button></div><p className="mt-2 text-xs text-gray-700 flex gap-2" role="status">{busy&&<Loader2 className="w-4 h-4 shrink-0 animate-spin" aria-hidden="true"/>}{message}</p>
 {info&&<p className="text-xs mt-2">Installed: {info.currentCommit?.slice(0,8)||'unknown'} · Latest: {info.latestCommit.slice(0,8)}{info.transport?' · '+(info.transport==='git'?'Public Git':'GitHub API'):''}</p>}
 {problem&&<div className="mt-2 text-xs border border-[#d9caa4] rounded p-2 bg-[#fff9eb]"><p>Update availability is not confirmed.</p>{problem.retryAt&&<p className="mt-1 font-medium">Retry after {new Date(problem.retryAt).toLocaleString()} (local time).</p>}{problem.lastKnownCommit&&<p className="mt-1">Last observed: {problem.lastKnownCommit.slice(0,8)}{problem.lastCheckedAt?' · '+new Date(problem.lastCheckedAt).toLocaleString():''}. This is cached, not a live check.</p>}<a className="underline inline-block mt-2" href="https://github.com/goodbyte-studio/brief-to-page-app" target="_blank" rel="noopener noreferrer">Official repository / manual download ↗</a></div>}
 {info?.available&&!ready&&<><label className="flex gap-2 mt-3 text-xs"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} disabled={busy}/> {info.canRestart?'Save your work, then install this exact verified release and restart this studio. Local data and the browser address are retained.':'Approve a one-time verified staged installation. Future managed updates can restart in place.'}</label><button type="button" className="border rounded mt-3 p-2 text-xs disabled:opacity-40 bg-[#20534a] text-white" disabled={!confirmed||busy} onClick={()=>void stage()}>{info.canRestart?'Update & restart':'Download and verify update'}</button></>}
 {ready&&!info?.canRestart&&<p className="text-xs mt-2 font-medium">One-time migration: close this launcher and run apply-staged-update.bat. Subsequent verified updates can use Update &amp; restart.</p>}
 </section>}
 </div>;
}
