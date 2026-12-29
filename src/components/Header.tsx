import {UpdateControl} from './UpdateControl';
import React,{useState} from 'react';
import {Sparkles,FileEdit,BookMarked,ShieldCheck,Download,UploadCloud,Cpu,Palette,Globe,ShoppingBag,Feather,PanelLeftClose,PanelLeftOpen,Menu,X,ChevronRight,Rss,Lightbulb,BookOpen} from 'lucide-react';
import type {HubSubTab} from './LocalAiWebHub';

export type MainWorkspaceTab = 'quick' | 'publish' | 'auto' | 'editor' | 'studio' | 'ai';
interface HeaderProps {
  activeTab: MainWorkspaceTab;
  studioSubTab: 'seo' | 'themes';
  hubSubTab: HubSubTab;
  onOpenStudio: (view: 'seo' | 'themes') => void;
  onOpenResearch: (view:HubSubTab)=>void;
  onOpenComposerTool:(tool:'rss'|'ideas'|'brief')=>void;
  onChangeTab: (tab: MainWorkspaceTab) => void;
  onDownloadHtml: () => void;
  onOpenDrafts: () => void;
  draftCount: number;
  onOpenPublishModal: () => void;
}
type NavItem={label:string;icon:React.ComponentType<{className?:string}>;action:()=>void;active?:boolean;primary?:boolean;count?:number;accessible?:string;emphasis?:boolean};
const COLLAPSED_KEY='brief_to_page_sidebar_collapsed_v1';
function initialCollapsed(){try{return localStorage.getItem(COLLAPSED_KEY)==='true'}catch{return false}}
export const Header: React.FC<HeaderProps> = ({activeTab,studioSubTab,hubSubTab,onOpenStudio,onOpenResearch,onOpenComposerTool,onChangeTab,onDownloadHtml,onOpenDrafts,draftCount,onOpenPublishModal}) => {
 const [collapsed,setCollapsed]=useState(initialCollapsed),[mobileOpen,setMobileOpen]=useState(false),[toolsOpen,setToolsOpen]=useState(false);
 const toggleCollapsed=()=>setCollapsed(value=>{const next=!value;try{localStorage.setItem(COLLAPSED_KEY,String(next))}catch{}return next;});
 const isHub=(id:HubSubTab)=>activeTab==='ai'&&hubSubTab===id;
 const groups:Array<{title:string;items:NavItem[]}>= [
   {title:'Create',items:[
    {label:'Create page',icon:Sparkles,action:()=>onChangeTab('quick'),active:activeTab==='quick',primary:true,emphasis:true},
    {label:'Publishing Studio',icon:FileEdit,action:()=>onChangeTab('publish'),active:activeTab==='publish',primary:true,emphasis:true},
    {label:'Write',icon:Sparkles,action:()=>onChangeTab('auto'),active:activeTab==='auto',primary:true},
    {label:'Editor',icon:FileEdit,action:()=>onChangeTab('editor'),active:activeTab==='editor',primary:true}
   ]},
   {title:'Research',items:[
    {label:'Web sources',icon:Globe,action:()=>onOpenResearch('browser'),active:isHub('browser')},
    {label:'Store products',icon:ShoppingBag,action:()=>onOpenResearch('stores'),active:isHub('stores')},
    {label:'RSS feeds',icon:Rss,action:()=>onOpenComposerTool('rss')},
    {label:'Find ideas',accessible:'Find article ideas',icon:Lightbulb,action:()=>onOpenComposerTool('ideas')},
    {label:'Source brief',icon:BookOpen,action:()=>onOpenComposerTool('brief')}
   ]},
   {title:'Library',items:[
    {label:'Saved drafts',accessible:'Open saved drafts ('+draftCount+')',icon:BookMarked,action:onOpenDrafts,count:draftCount}
   ]},
   {title:'Optimize',items:[
    {label:'SEO & GEO',icon:ShieldCheck,action:()=>onOpenStudio('seo'),active:activeTab==='studio'&&studioSubTab==='seo',primary:true}
   ]},
   {title:'Style',items:[
    {label:'Themes',icon:Palette,action:()=>onOpenStudio('themes'),active:activeTab==='studio'&&studioSubTab==='themes',primary:true}
   ]},
   {title:'Publishing',items:[
    {label:'Download HTML',icon:Download,action:onDownloadHtml},
    {label:'Export kit',icon:UploadCloud,action:onOpenPublishModal}
   ]},
   {title:'Settings',items:[
    {label:'AI & Research',icon:Cpu,action:()=>onOpenResearch('engine'),active:activeTab==='ai'&&hubSubTab==='engine',primary:true},
    {label:'Writing skills',icon:Feather,action:()=>onOpenResearch('skills'),active:isHub('skills')}
   ]}
 ];
 return <header className="studio-header workbench-sidebar" data-collapsed={collapsed} data-mobile-open={mobileOpen} onKeyDown={event=>{if(event.key==="Escape"&&mobileOpen)setMobileOpen(false)}}>
   <a href="#studio-workspace" className="workbench-skip">Skip to workspace</a>
   <div className="workbench-brand-row">
    <button type="button" className="workbench-brand" aria-label="Brief to Page home" onClick={()=>{onChangeTab('quick');setMobileOpen(false)}}>
     <span className="studio-brand-mark">B→P</span>
     <span className="workbench-brand-title">Brief to Page<small>Editorial workspace</small></span>
    </button>
    <button type="button" className="workbench-collapse" aria-expanded={!collapsed} aria-label={collapsed?'Expand sidebar':'Collapse sidebar'} title={collapsed?'Expand sidebar':'Collapse sidebar'} onClick={toggleCollapsed}>{collapsed?<PanelLeftOpen aria-hidden="true"/>:<PanelLeftClose aria-hidden="true"/>}</button>
    <button type="button" className="workbench-mobile-menu" aria-expanded={mobileOpen} aria-controls="workbench-navigation" aria-label={mobileOpen?'Close workspace menu':'Open workspace menu'} onClick={()=>setMobileOpen(v=>!v)}>{mobileOpen?<X aria-hidden="true"/>:<Menu aria-hidden="true"/>}<span>Menu</span></button>
   </div>
   <nav id="workbench-navigation" aria-label="Main workspace views" className="workbench-navigation">
    {(activeTab==='quick'&&!toolsOpen?groups.map(g=>({...g,items:g.items.filter(i=>i.label==='Create page'||i.label==='Saved drafts')})).filter(g=>g.items.length):groups).map(group=><div className="workbench-group" key={group.title}>
     <div className="workbench-group-title">{group.title}</div>
     {group.items.map(item=>{const Icon=item.icon;return <button type="button" key={item.label} className="workbench-nav-item" data-primary={Boolean(item.primary)} data-emphasis={Boolean(item.emphasis)} aria-label={item.accessible||item.label} title={item.accessible||item.label} aria-current={item.active?'page':undefined} onClick={()=>{if(!['Saved drafts','Download HTML','Export kit'].includes(item.label))window.scrollTo({top:0,behavior:'instant'});item.action();setMobileOpen(false)}}>
       <Icon className="workbench-nav-icon" aria-hidden="true"/><span className="workbench-nav-label">{item.label}</span>{item.count!==undefined&&<span className="workbench-nav-count">{item.count}</span>}{item.active&&<ChevronRight className="workbench-nav-chevron" aria-hidden="true"/>}
     </button>})}
    </div>)}
    {activeTab==='quick'&&<button type="button" className="workbench-nav-item" aria-expanded={toolsOpen} onClick={()=>setToolsOpen(v=>!v)}><Cpu className="workbench-nav-icon"/><span className="workbench-nav-label">{toolsOpen?'Hide advanced tools':'Advanced tools'}</span></button>}
   </nav>
   <div className="workbench-sidebar-footer">
     <UpdateControl/>
     <span className="workbench-local-label"><span aria-hidden="true"/> Local installation</span>
   </div>
 </header>;
};
