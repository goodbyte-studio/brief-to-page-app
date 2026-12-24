import {ResearchOnlyDrawer} from './ResearchOnlyDrawer';
import {RssIdeasDrawer} from './RssIdeasDrawer';
import {NicheIdeasDrawer} from './NicheIdeasDrawer';
import type {NicheIdea} from '../server/nicheIdeas';
import {checkpointScope,readCheckpoint,saveCheckpoint,clearCheckpoint} from '../utils/researchCheckpoint';
import { youtubeReference } from '../utils/publicationExtras';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Search,
  Sparkles,
  CheckCircle2,
  Loader2,
  ArrowRight,
  ExternalLink,
  Download,
  FileEdit,
  ShieldCheck,
  SlidersHorizontal,
  RotateCcw,
  AlertCircle,
  Globe,
  ShoppingBag,
  BookOpen,
  Cpu,
  Pin,
  Feather,
  FolderOpen,
} from 'lucide-react';
import type { ArticleData, SearchIntent } from '../types';
import { reviewDraft, countArticleWords } from '../utils/articleQuality';
import {
  type ClientAiConfig,
  type PinnedStoreProduct,
  type StoreResearchSettings,
  formatActiveAiLabel,
  toServerAiPayload,
} from '../utils/localAiConfig';
import type { PinnedWebPage } from './LocalAiWebHub';
import type { WritingSkill } from '../utils/writingSkills';

export interface DiscoveredProduct {
  id: string;
  name: string;
  brand: string;
  award: string;
  price: string;
  bestFor: string;
  keySpecs: string;
  pros: string[];
  cons: string[];
  verdict: string;
  productUrl: string;
  sourceDate?: string;
  sourceType?: string;
  sourceUrl?:string;
}

export interface AutoBlogResearchDossier {
  topic: string;
  detectedType: string;
  detectedLabel: string;
  editorialIntent?: ArticleData['editorialIntent'];
  referenceReview?: Array<{url:string;status:string}>;
  evidenceCoverage?: ReturnType<typeof import("../server/researchQuality").describeEvidenceCoverage>;
  detectionReason: string;
  includesProducts: boolean;
  primaryKeyword: string;
  secondaryKeywords: string[];
  searchIntent: SearchIntent;
  category: string;
  targetAudience: string;
  editorialAngle: string;
  keyFindings: string[];
  buyingCriteria: string[];
  peopleAlsoAsk: string[];
  products: DiscoveredProduct[];
}

interface CrawledPageSummary {
  title: string;
  url: string;
  domain: string;
  wordCount: number;
  fetchedOk: boolean;
  diagnostic?:string;
}

interface AutoBlogStudioProps {
  activeArticleId: string;
  currentDraft?: ArticleData;
  composerTool?:{kind:'rss'|'ideas'|'brief';sequence:number};
  prefillTopic?: string;
  onConsumePrefill?: () => void;
  aiConfig: ClientAiConfig;
  writingSkills: WritingSkill[];
  activeSkillId: string;
  onSelectSkill: (id: string) => void;
  storeSettings: StoreResearchSettings;
  pinnedProducts: PinnedStoreProduct[];
  onRemovePinnedProduct: (url: string) => void;
  onClearPinnedProducts: () => void;
  pinnedPages: PinnedWebPage[];
  onRemovePinnedPage: (url: string) => void;
  onClearPinnedPages: () => void;
  onOpenEngineSettings: () => void;
  onOpenSkills: () => void;
  onOpenStores: () => void;
  onOpenWebBrowser: () => void;
  onArticleGenerated: (article: ArticleData, summaryMessage: string, openEditor?:boolean) => void;
  mediaSearchState?: "searching"|"ready"|"unavailable";
  onSearchVisuals?:()=>void;
  onOpenEditor: () => void;
  onOpenSeoAudit: () => void;
  onDownloadHtml: () => void;
  savedDraftsCount?: number;
  onOpenDrafts?: () => void;
}

const EXAMPLE_TOPICS = [
  'Best noise-canceling headphones under ₹20,000 in India',
  'Best adventure riding helmets under ₹10,000 in India',
  'Sony WH-1000XM5 vs Bose QuietComfort Ultra: honest comparison',
  'How to choose a portable tire inflator for touring motorcycles',
  'Best ergonomic office chairs under $500 for long workdays',
];

type FormatChoice =
  | 'auto'
  | 'product_roundup'
  | 'single_review'
  | 'comparison'
  | 'howto_tutorial'
  | 'explainer_guide'
  | 'listicle_ideas'
  | 'news_analysis';

type PipelineStage = 'idle' | 'researching' | 'writing' | 'complete' | 'error';

const isSafeHttpUrl = (url?: string): boolean => Boolean(url && /^https?:\/\//i.test(url.trim()));

export const AutoBlogStudio: React.FC<AutoBlogStudioProps> = ({
  activeArticleId,
  currentDraft,
  composerTool,
  prefillTopic,
  onConsumePrefill,
  aiConfig,
  writingSkills,
  activeSkillId,
  onSelectSkill,
  storeSettings,
  pinnedProducts,
  onRemovePinnedProduct,
  onClearPinnedProducts,
  pinnedPages,
  onRemovePinnedPage,
  onClearPinnedPages,
  onOpenEngineSettings,
  onOpenSkills,
  onOpenStores,
  onOpenWebBrowser,
  onArticleGenerated,
  mediaSearchState,onSearchVisuals,
  onOpenEditor,
  onOpenSeoAudit,
  onDownloadHtml,
  savedDraftsCount = 0,
  onOpenDrafts,
}) => {
  const [topic, setTopic] = useState(()=>{try{return readCheckpoint()?.topic||JSON.parse(sessionStorage.getItem('brief_to_page_selected_idea_v1')||'null')?.topic||'';}catch{return '';}});
  const [workingTitle,setWorkingTitle]=useState('');
  const [selectedIdea,setSelectedIdea]=useState<NicheIdea|null>(()=>{try{const raw=JSON.parse(sessionStorage.getItem('brief_to_page_selected_idea_v1')||'null');return raw&&typeof raw.topic==='string'&&Array.isArray(raw.references)&&raw.references.length<=2&&raw.references.every((r:any)=>typeof r.url==='string'&&/^https?:\/\//i.test(r.url))?raw:null;}catch{return null;}});
  useEffect(()=>{try{if(selectedIdea?.topic===topic)sessionStorage.setItem('brief_to_page_selected_idea_v1',JSON.stringify(selectedIdea));else sessionStorage.removeItem('brief_to_page_selected_idea_v1');}catch{}},[selectedIdea,topic]);
  const [preplan,setPreplan]=useState<{topic:string;requestedFormat:string;requestedStyle:string;manualTitle:string;intent:NonNullable<ArticleData['editorialIntent']>;queries:string[]}|null>(null);
  const [isRefining,setIsRefining]=useState(false);
  const [refineError,setRefineError]=useState('');
  const [contentStyle, setContentStyle] = useState<FormatChoice>('auto');
  const [skillChoice,setSkillChoice]=useState('auto');
  const [productCount, setProductCount] = useState<number>(4);
  const [enableWebSurf, setEnableWebSurf] = useState<boolean>(true);
  const [enableRecentTrends, setEnableRecentTrends] = useState(true);
  const [recentDiscovery, setRecentDiscovery] = useState<{hits: Array<{title:string;url:string;date:string;dateBasis:string;source:string;points?:number;comments?:number}>; coverage:Array<{source:string;status:string;count:number}>} | null>(null);
  const [enableStoreSearch, setEnableStoreSearch] = useState<boolean>(true);
  const [referenceUrlsText, setReferenceUrlsText] = useState('');
  const [customNotes, setCustomNotes] = useState('');
  const [showOptions, setShowOptions] = useState(false);
  const [autoOpenEditor,setAutoOpenEditor]=useState(()=>{try{return localStorage.getItem("brief-open-editor")!=="off"}catch{return true}});
  const [retriedWriting,setRetriedWriting]=useState(false);
  const [length, setLength] = useState(0);
  const [researchFallback,setResearchFallback]=useState(false);
  const [referenceReview,setReferenceReview]=useState<Array<{url:string;status:string}>>([]);
  const [canSaveResearchDraft,setCanSaveResearchDraft]=useState(false);
  const [partialWarning,setPartialWarning]=useState<string|null>(null);
  const request = useRef<AbortController | null>(null);
  const cachedResearch = useRef<{ key: string; result: any;createdAt:number } | null>(null);
  const inputKey = checkpointScope(topic,currentDraft||{},aiConfig,[workingTitle.trim(),contentStyle,productCount,customNotes,referenceUrlsText,pinnedPages,pinnedProducts,selectedIdea?.topic===topic?selectedIdea.references:[],enableWebSurf,enableRecentTrends,enableStoreSearch,storeSettings.region,storeSettings.affiliateTags,skillChoice]);
  const [checkpointReady,setCheckpointReady]=useState(false);
  useEffect(()=>{setCheckpointReady(Boolean(readCheckpoint(inputKey)));},[inputKey]);
  useEffect(() => () => request.current?.abort(), []);

  const [stage, setStage] = useState<PipelineStage>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [research, setResearch] = useState<AutoBlogResearchDossier | null>(null);
  const [sources, setSources] = useState<Array<{ title: string; uri: string }>>([]);
  const [pagesRead, setPagesRead] = useState<CrawledPageSummary[]>([]);
  const [browseLog, setBrowseLog] = useState<string[]>([]);
  const [searchDiagnostics,setSearchDiagnostics]=useState<Array<{provider:string;query:string;status:string;count:number;detail:string}>>([]);
  const [engineInfo, setEngineInfo] = useState<{ provider?: string; model?: string; searchBackend?: string } | null>(null);
  const [generatedArticle, setGeneratedArticle] = useState<ArticleData | null>(null);
  const [generatedWordCount, setGeneratedWordCount] = useState<number>(0);
  const reviewNotes = useMemo(() => {
    if (!generatedArticle) return [];
    const { issues, notes } = reviewDraft(generatedArticle);
    return [...issues, ...notes];
  }, [generatedArticle]);

  const activeSkill = useMemo(
    () => skillChoice==='auto' ? undefined : writingSkills.find((s) => s.id === skillChoice),
    [writingSkills, skillChoice]
  );

  useEffect(() => {
    if (prefillTopic && prefillTopic.trim()) {
      request.current?.abort();
      request.current = null;
      cachedResearch.current = null;clearCheckpoint();setCheckpointReady(false);
      setTopic(prefillTopic.trim());
      setStage('idle');
      setErrorMessage(null);
      onConsumePrefill?.();
    }
  }, [prefillTopic, onConsumePrefill]);

  const handleRefineIdea=async()=>{
    if(!topic.trim()||isRefining||request.current)return;
    setRefineError('');setPreplan(null);setIsRefining(true);
    try{
      const res=await fetch('/api/auto-blog/plan',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({topic:topic.trim(),contentStyle,editorialStyle:skillChoice,workingTitleOverride:workingTitle.trim(),writingSkill:activeSkill||null,aiConfig:toServerAiPayload(aiConfig)})});
      const result=await res.json().catch(()=>null);if(!res.ok||!result?.intent)throw Error(result?.error||'Idea refinement did not finish.');
      setPreplan(result);
    }catch(error:any){setRefineError(error?.message||'Could not refine the idea.');}
    finally{setIsRefining(false);}
  };
  const saveResearchReviewDraft=()=>{
    const raw=topic.trim();if(!raw||!canSaveResearchDraft)return;
    const now=new Date().toISOString();
    const refs=Array.from(new Map([...referenceReview,...pagesRead.filter(p=>isSafeHttpUrl(p.url)).map(p=>({url:p.url,status:p.diagnostic||(p.fetchedOk?'Read; verify relevance':'Not read')}))].map(r=>[r.url,r])).values()).slice(0,12);
    const article:ArticleData={id:'research_'+crypto.randomUUID(),title:'Research draft: '+raw.slice(0,160),slug:('research-'+raw.toLowerCase().replace(/[^a-z0-9]+/g,'-')).slice(0,78),category:'Research',date:now.slice(0,10),updatedAt:now,author:'Editorial team',description:'Unpublished research notes. Source and product verification is incomplete.',heroLabel:'Research draft — not ready to publish',canonicalBase:currentDraft?.canonicalBase||'',readTime:'1 min read',sections:[{id:'review_status',type:'callout',calloutType:'caution',calloutTitle:'Research incomplete',body:'The available sources did not establish enough verified information for this topic. This is a source-review draft, not a recommendation or a finished article.'},{id:'verify_sources',type:'heading_text',heading:'Sources and next checks',body:refs.length?refs.map(r=>`[Open reference](${r.url}) — ${r.status}`).join('\n\n'):'Locate and read authoritative sources before making claims.'}],affiliateDisclosure:false,showTableOfContents:false,standaloneCss:true,researchReview:{warning:'Research incomplete. Do not publish as an article until facts and product links have been verified.',references:refs},sources:[]};
    onArticleGenerated(article,'Saved incomplete research draft for review',true);setCanSaveResearchDraft(false);
  };
  const activePreplan=preplan?.topic===topic.trim()&&preplan.requestedFormat===contentStyle&&preplan.requestedStyle===skillChoice&&preplan.manualTitle===workingTitle.trim()?preplan:null;

  const runAutonomousPipeline = async (e?: React.FormEvent, resume = false, compactRetry=false) => {
    if (e) e.preventDefault();
    const cleanTopic = topic.trim();
    if (!cleanTopic || request.current || isRefining) return;
    const controller = new AbortController();
    request.current = controller;
    const reused = (resume||checkpointReady) ? (cachedResearch.current?.key === inputKey&&Date.now()-cachedResearch.current.createdAt<45*60_000 ? cachedResearch.current.result : readCheckpoint(inputKey)?.result) : null;
    if (!reused) {cachedResearch.current = null;clearCheckpoint();setCheckpointReady(false);}

    const ideaRefs=selectedIdea?.topic===cleanTopic?selectedIdea.references.map(ref=>ref.url):[];
    const referenceUrls = [...new Set([...ideaRefs,...referenceUrlsText
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter((s) => /^https?:\/\//i.test(s))])].slice(0, 6);

    setStage(reused ? 'writing' : 'researching');
    setErrorMessage(null);
    setResearchFallback(false);setPartialWarning(null);setReferenceReview([]);setCanSaveResearchDraft(false);
    setResearch(null);
    setSources([]);
    setPagesRead([]);
    setBrowseLog([]);setSearchDiagnostics([]);
    setRecentDiscovery(null);
    setEngineInfo(null);
    setGeneratedArticle(null);

    const serverAiConfig = toServerAiPayload(aiConfig);

    try {
      // Stage 1: Live Web Surfing + Online Store Listings + Auto Format Detection
      let researchData = reused;
      if (!researchData) {
      const researchRes = await fetch('/api/auto-blog/research', {
        signal: controller.signal,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: cleanTopic,
          productCount,
          contentStyle,
          editorialStyle:skillChoice,
          workingTitleOverride:workingTitle.trim(),
          editorialPlan:activePreplan,
          customNotes,
          referenceUrls,
          pinnedPages,
          pinnedProducts,
          enableWebSurf,
          enableRecentTrends,
          enableStoreSearch,
          storeRegion: storeSettings.region,
          affiliateTags: storeSettings.affiliateTags,
          writingSkill: activeSkill || null,
          aiConfig: serverAiConfig,
        }),
      });
      researchData = await researchRes.json().catch(() => null);
      if (!researchData) throw new Error(`Research returned an unreadable response (HTTP ${researchRes.status}). Check that the studio server is running and retry.`);
      if (!researchRes.ok) {
        if(Array.isArray(researchData.browseLog))setBrowseLog(researchData.browseLog);
        setSearchDiagnostics(Array.isArray(researchData.searchDiagnostics)?researchData.searchDiagnostics:[]);
        setReferenceReview(Array.isArray(researchData.referenceReview)?researchData.referenceReview:[]);setPagesRead(Array.isArray(researchData.pagesRead)?researchData.pagesRead:[]);setCanSaveResearchDraft(researchData.canSaveResearchDraft===true);
        throw new Error(researchData.error || 'Research failed. Try specific references, a faster model or fewer optional sources.');
      }

      if (!researchData.research || typeof researchData.research !== 'object') throw new Error('Research did not return a usable dossier. Retry research.');
      controller.signal.throwIfAborted();
      cachedResearch.current = { key: inputKey, result: researchData, createdAt:Date.now() };
      setCheckpointReady(saveCheckpoint(inputKey,cleanTopic,researchData));
      }

      const dossier: AutoBlogResearchDossier = researchData.research;
      const webSources: Array<{ title: string; uri: string }> = Array.isArray(researchData.sources)
        ? researchData.sources
        : [];
      const crawledPages: CrawledPageSummary[] = Array.isArray(researchData.pagesRead)
        ? researchData.pagesRead
        : [];
      const liveLog: string[] = Array.isArray(researchData.browseLog) ? researchData.browseLog : [];

      setResearch(dossier);setReferenceReview(dossier.referenceReview||[]);
      setSources(webSources);
      setPagesRead(crawledPages);
      setBrowseLog(liveLog);setSearchDiagnostics(Array.isArray(researchData.searchDiagnostics)?researchData.searchDiagnostics:[]);
      setRecentDiscovery(researchData.recentDiscovery || null);
      setResearchFallback(Boolean(researchData.researchFallback));
      setEngineInfo(researchData.engine || null);
      setStage('writing');
      const resolvedSkill = writingSkills.find(s=>s.id===dossier.editorialIntent?.styleId)||activeSkill;

      // Stage 2: Human-Voice Editorial Writing shaped by the Active Writing Skill
      setRetriedWriting(false);
      const writeStarted=Date.now();
      const requestWrite=(compact:boolean,signal:AbortSignal)=>fetch('/api/auto-blog/write', {
        signal,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: cleanTopic,
          research: dossier,
          tone: 'conversational_expert',
          targetWordCount: length || dossier.editorialIntent?.targetWords || 1200,
          compactRetry:compact,
          writingSkill: resolvedSkill || null,
          aiConfig: serverAiConfig,
        }),
      });
      let writeRes=await requestWrite(compactRetry,controller.signal);
      let writeData=await writeRes.json().catch(()=>null);
      let usedCompact=compactRetry;
      if(!compactRetry && !writeRes.ok && [502,503,504].includes(writeRes.status) && writeData?.retryable===true && (!writeData.retryAfter || writeData.retryAfter<=3) && Date.now()-writeStarted<180000 && !controller.signal.aborted) {
        setRetriedWriting(true);
        setBrowseLog(prev=>[...prev,'Temporary writing failure. Retrying once with a compact draft using cached research.']);
        usedCompact=true;
        const retrySignal=AbortSignal.any([controller.signal,AbortSignal.timeout(Math.min(120000,240000-(Date.now()-writeStarted)))]);
        if(writeData.retryAfter)await new Promise<void>((resolve,reject)=>{const timer=setTimeout(resolve,Math.min(3000,writeData.retryAfter*1000));retrySignal.addEventListener('abort',()=>{clearTimeout(timer);reject(retrySignal.reason)},{once:true})});
        retrySignal.throwIfAborted();
        writeRes=await requestWrite(true,retrySignal);
        writeData=await writeRes.json().catch(()=>null);
      }
      if (!writeData) throw new Error(`Writing returned an unreadable response (HTTP ${writeRes.status}). Your research is cached; retry writing.`);
      if (!writeRes.ok) {
        throw new Error(writeRes.status===504?'Writing timed out. Research is saved; try a compact draft or retry with the same model. Search provider warnings are separate from the writing timeout.':writeData.error || 'Article writing failed. Please try again.');
      }

      controller.signal.throwIfAborted();
      const enrichedArticle: ArticleData = writeData.article;
      if(dossier.editorialIntent && enrichedArticle) enrichedArticle.editorialIntent={...dossier.editorialIntent,targetWords:enrichedArticle.targetWordCount||length||dossier.editorialIntent.targetWords||1200,lengthSource:usedCompact?"manual":length?'manual':dossier.editorialIntent.lengthSource||'fallback'};
      if (!enrichedArticle?.sections?.length) throw new Error('No usable sections returned.');
      const videoLinks=referenceUrls.map(url=>youtubeReference(url)).filter((x):x is NonNullable<typeof x>=>x!==null);
      if(videoLinks.length)enrichedArticle.videoReferences=Array.from(new Map(videoLinks.map(v=>[v.url,v])).values());
      // A merchant search result is a lead, not an image reuse license. Media is selected separately.
      setGeneratedArticle(enrichedArticle);
      setPartialWarning(writeData.partial ? writeData.warning || 'A useful shorter draft was saved. Expand it later instead of losing this work.' : null);
      setGeneratedWordCount(Number(writeData.wordCount) || 0);
      if (writeData.engine) {
        setEngineInfo((prev) => ({ ...prev, ...writeData.engine }));
      }
      setStage('complete');
      clearCheckpoint(inputKey);setCheckpointReady(false);cachedResearch.current=null;

      onArticleGenerated(
        enrichedArticle,
        `Drafted "${enrichedArticle.title}" using ${dossier.editorialIntent?.styleLabel || resolvedSkill?.name || 'Editorial skill'}`, autoOpenEditor
      );
    } catch (err: any) {
      if (controller !== request.current) return;
      setErrorMessage(controller.signal.aborted ? 'Generation stopped.' : err?.message || 'Could not generate the article.');
      setStage('error');
    } finally {
      if (controller === request.current) request.current = null;
    }
  };

  const handleReset = () => {
    cachedResearch.current = null;clearCheckpoint();setCheckpointReady(false);
    setStage('idle');
    setErrorMessage(null);
    setResearchFallback(false);setPartialWarning(null);setReferenceReview([]);setCanSaveResearchDraft(false);
    setResearch(null);
    setSources([]);
    setPagesRead([]);
    setBrowseLog([]);
    setRecentDiscovery(null);
    setEngineInfo(null);
    setGeneratedArticle(null);
  };

  useEffect(()=>{if(!composerTool)return;const timer=setTimeout(()=>{
    const target=document.querySelector<HTMLElement>('#research-desk');target?.scrollIntoView({block:'start'});
    if(composerTool.kind==='brief'){document.querySelector<HTMLElement>('button[aria-label="Research only · no AI"]')?.focus();}
  },60);return()=>clearTimeout(timer);},[composerTool?.sequence]);
  const isRunning = stage === 'researching' || stage === 'writing';
  const activeEngineLabel = formatActiveAiLabel(aiConfig);
  const currentWords = useMemo(() => currentDraft ? countArticleWords(currentDraft) : 0, [currentDraft]);

  return (
    <div className="ff-compose">
      <header className="compose-mast">
        <div><h1>Start with an idea.</h1><p>Research buying guides, comparisons and reviews with real product links, or turn any idea into a sourced article.</p></div>
        <button type="button" className="compose-engine" onClick={onOpenEngineSettings}><span>Writing engine</span><strong>{activeEngineLabel}</strong><span className="compose-engine-action">Connection settings <ArrowRight className="w-3 h-3" aria-hidden="true" /></span></button>
      </header>

      {/* Pinned Online Store Products Strip */}
      {pinnedProducts.length > 0 && (
        <div className="max-w-3xl mx-auto mb-3 bg-[#e6f4ea]/70 border border-[#a8dab5] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <span className="inline-flex items-center gap-1 text-xs font-bold text-[#137333] mr-1">
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>Pinned Store Products ({pinnedProducts.length}):</span>
            </span>
            {pinnedProducts.map((p) => (
              <span
                key={p.url}
                className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-white border border-[#ceead6] rounded-md text-xs text-[#202124] max-w-[230px]"
              >
                <span className="text-[10px] font-bold text-[#137333] uppercase shrink-0">{p.storeName}</span>
                <span className="truncate">{p.title}</span>
                <button
                  type="button"
                  onClick={() => onRemovePinnedProduct(p.url)}
                  className="text-[#5f6368] hover:text-[#c5221f] cursor-pointer"
                  aria-label={`Remove ${p.title}`}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
          <div className="flex items-center gap-2 shrink-0 text-xs">
            <button
              type="button"
              onClick={onOpenStores}
              className="font-semibold text-[#137333] hover:underline cursor-pointer"
            >
              Add more
            </button>
            <span className="text-[#bdc1c6]">·</span>
            <button
              type="button"
              onClick={onClearPinnedProducts}
              className="text-[#5f6368] hover:text-[#202124] cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Pinned Web Browser Pages Strip */}
      {pinnedPages.length > 0 && (
        <div className="max-w-3xl mx-auto mb-4 bg-[#e8f0fe]/60 border border-[#1a73e8]/30 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <span className="inline-flex items-center gap-1 text-xs font-bold text-[#174ea6] mr-1">
              <Pin className="w-3.5 h-3.5" />
              <span>Pinned Web Pages ({pinnedPages.length}):</span>
            </span>
            {pinnedPages.map((p) => (
              <span
                key={p.url}
                className="inline-flex items-center gap-1 px-2 py-0.5 bg-white border border-[#dadce0] rounded-md text-xs text-[#202124] max-w-[200px]"
              >
                <span className="truncate">{p.title || p.domain}</span>
                <button
                  type="button"
                  onClick={() => onRemovePinnedPage(p.url)}
                  className="text-[#5f6368] hover:text-[#c5221f] cursor-pointer"
                  aria-label={`Remove ${p.title}`}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
          <div className="flex items-center gap-2 shrink-0 text-xs">
            <button
              type="button"
              onClick={onOpenWebBrowser}
              className="font-semibold text-[#1a73e8] hover:underline cursor-pointer"
            >
              Browse more
            </button>
            <span className="text-[#bdc1c6]">·</span>
            <button
              type="button"
              onClick={onClearPinnedPages}
              className="text-[#5f6368] hover:text-[#202124] cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Main Clean Prompt Surface */}
      <form
        onSubmit={runAutonomousPipeline}
        className="compose-sheet"
      >
        <div className="compose-paper">
          <label htmlFor="article-topic" className="compose-label">What are we writing?</label>
          <div className="compose-idea">
            <textarea
              id="article-topic"
              rows={3}
              maxLength={300}
              aria-label="Article topic"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              disabled={isRunning}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  runAutonomousPipeline();
                }
              }}
              placeholder="A buying guide, a question worth answering, or an idea to explore…"
              className="compose-topic"
            />
          </div><div className="flex flex-wrap items-center justify-between gap-2"><p className="compose-hint">{topic.length}/300 characters. The studio chooses research, format, voice and length automatically.</p></div>
          {selectedIdea?.topic===topic&&selectedIdea.references.length>0&&<p className="compose-hint">Selected idea has {selectedIdea.references.length} reviewable source lead(s) carried into the next research run.</p>}
          {checkpointReady&&<p className="compose-hint mt-2" role="status">Research checkpoint is ready for this topic, site and model. Resume writing without repeating the source search. <button type="button" className="underline" onClick={()=>{clearCheckpoint(inputKey);cachedResearch.current=null;setCheckpointReady(false)}}>Start fresh</button></p>}
          {activePreplan&&<div className="compose-intent mt-3" role="status"><p>Original: {activePreplan.intent.originalTopic||topic}</p><p><strong>{activePreplan.intent.workingTitle||topic}</strong><span>{activePreplan.intent.titleSource==='ai'?'AI refined':activePreplan.intent.titleSource==='manual'?'Manual override':'Original retained'}</span></p><p>{activePreplan.intent.format} / {activePreplan.intent.styleLabel}</p><button type="button" className="compose-options w-fit" onClick={()=>{setWorkingTitle(activePreplan.intent.workingTitle||topic);setShowOptions(true)}}>Edit working title</button></div>}
          {refineError&&<p role="status" className="compose-hint">{refineError}</p>}
        </div>

        {/* Main publishing brief */}
        <div className="compose-actions">
          <div className="compose-settings">
            <button
              type="button"
              onClick={() => setShowOptions((v) => !v)}
              aria-expanded={showOptions}
              aria-controls="write-options"
              disabled={isRunning}
              className="compose-options"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Advanced settings</span>
            </button>
          </div>

          {isRunning && <button type="button" className="text-sm font-semibold text-red-700 cursor-pointer" onClick={() => request.current?.abort()}>Stop</button>}
          <button
            type="submit"
            disabled={!topic.trim() || isRunning || isRefining}
            className="compose-primary"
          >
            {isRunning ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{stage === 'researching' ? 'Researching...' : retriedWriting?'Retrying compact draft...':'Writing...'}</span>
              </>
            ) : (
              <>
                <span>{checkpointReady?'Resume writing':'Research & Write'}</span><ArrowRight className="w-4 h-4" aria-hidden="true" />
              </>
            )}
          </button>
        </div>

        <label className="flex items-center gap-2 px-4 pb-3 text-xs text-[#5f6368]"><input type="checkbox" checked={autoOpenEditor} onChange={e=>{setAutoOpenEditor(e.target.checked);try{localStorage.setItem("brief-open-editor",e.target.checked?"on":"off")}catch{}}}/>Open Editor after writing</label>

        {/* Expandable Clean Options Drawer */}
        {showOptions && (
          <div id="write-options" className="px-4 sm:px-5 py-4 border-t border-[#e5e7eb] bg-white rounded-b-2xl space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">            {/* Inline Writing Skill Picker */}
            <label className="compose-field"><span>Editorial voice</span>
              <select
                aria-label="Writing skill"
                value={skillChoice}
                onChange={(e) => {
                  if (e.target.value === '__manage__') {
                    onOpenSkills();
                  } else {
                    setSkillChoice(e.target.value);
                    if(e.target.value!=='auto')onSelectSkill(e.target.value);
                  }
                }}
                disabled={isRunning}
                className="compose-select"
              >
                <option value="auto">Automatic</option>
                {writingSkills.map((sk) => (
                  <option key={sk.id} value={sk.id}>
                    {sk.name}
                  </option>
                ))}
                <option value="__manage__">+ Customize Writing Skills…</option>
              </select>
            </label>

            <label className="compose-field"><span>Article format</span><select
              aria-label="Article format"
              value={contentStyle}
              onChange={(e) => setContentStyle(e.target.value as FormatChoice)}
              disabled={isRunning}
              className="compose-select"
            >
              <option value="auto">Automatic</option>
              <option value="product_roundup">Buying Guide</option>
              <option value="single_review">Product Review</option>
              <option value="comparison">Comparison (X vs Y)</option>
              <option value="howto_tutorial">How-To Guide</option>
              <option value="explainer_guide">Deep Explainer</option>
              <option value="listicle_ideas">Listicle &amp; Ideas</option>
              <option value="news_analysis">Trends &amp; Analysis</option>
            </select></label>
            <label className="compose-field compose-length"><span>Length</span><select aria-label="Target length" className="compose-select" disabled={isRunning} value={length} onChange={e=>setLength(Number(e.target.value))}><option value={0}>Automatic</option>{[{n:700,label:'Short'},{n:1200,label:'Standard'},{n:2200,label:'Long'},{n:3200,label:'In-depth'}].map(p=><option key={p.n} value={p.n}>{p.label}</option>)}{![0,700,1200,2200,3200].includes(length)&&<option value={length}>Custom</option>}</select></label>

</div>
            <button type="button" onClick={handleRefineIdea} disabled={!topic.trim()||isRunning||isRefining} className="compose-options border" aria-label="Refine idea">{isRefining?'Refining…':'Preview working title'}</button>
            <div><label htmlFor="working-title" className="compose-label">Working title (optional override)</label><input id="working-title" maxLength={180} value={workingTitle} onChange={e=>setWorkingTitle(e.target.value)} disabled={isRunning} placeholder="Automatic: refine the idea without changing its intent" className="w-full h-9 px-3 bg-white border rounded-lg text-sm"/><p className="compose-hint">Leave blank for a refined title. A rejected or failed AI proposal keeps your original idea.</p></div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="write-angle" className="block text-xs font-semibold text-[#5f6368] mb-1.5">
                  Optional Angle or Notes
                </label>
                <input
                  type="text"
                  id="write-angle"
                  value={customNotes}
                  onChange={(e) => setCustomNotes(e.target.value)}
                  disabled={isRunning}
                  placeholder="e.g. Focus on India pricing (₹), write for remote workers"
                  className="w-full h-9 px-3 bg-white border border-[#dadce0] rounded-lg text-sm text-[#202124] placeholder:text-[#80868b]"
                />
              </div>
              <div>
                <label htmlFor="write-references" className="block text-xs font-semibold text-[#5f6368] mb-1.5">
                  Specific Web / Store URLs to Read (Optional)
                </label>
                <input
                  type="text"
                  id="write-references"
                  value={referenceUrlsText}
                  onChange={(e) => setReferenceUrlsText(e.target.value)}
                  disabled={isRunning}
                  placeholder="https://amazon.in/dp/..., https://example.com/guide"
                  className="w-full h-9 px-3 bg-white border border-[#dadce0] rounded-lg text-xs font-mono text-[#202124] placeholder:text-[#80868b]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
              <div className="flex flex-wrap items-center gap-5">
                <label className="flex items-center gap-2 text-xs font-medium text-[#3c4043] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={enableWebSurf}
                    onChange={(e) => setEnableWebSurf(e.target.checked)}
                    disabled={isRunning}
                    className="w-4 h-4 accent-[#1a73e8] rounded"
                  />
                  <span>Live Web Research</span>
                </label>
                <label className="flex items-center gap-2 text-xs font-medium text-[#3c4043]">
                  <input type="checkbox" checked={enableRecentTrends} disabled={isRunning || !enableWebSurf} onChange={e=>setEnableRecentTrends(e.target.checked)} className="w-4 h-4 accent-[#1a73e8] rounded" />
                  Last 30 days (news & discussions)
                </label>
                <label className="flex items-center gap-2 text-xs font-medium text-[#3c4043] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={enableStoreSearch}
                    onChange={(e) => setEnableStoreSearch(e.target.checked)}
                    disabled={isRunning}
                    className="w-4 h-4 accent-[#1a73e8] rounded"
                  />
                  <span>Search online stores</span>
                </label>
              </div>


              <label className="compose-field">Optional target words (approximate)<input aria-label="Custom target word count" type="number" min={600} max={4000} value={length||''} placeholder="Automatic" onChange={e=>setLength(e.target.value?Math.max(600,Math.min(4000,Number(e.target.value)||1200)):0)} className="compose-select" disabled={isRunning}/></label>
              <p className="text-[11px] text-[#5f6368] basis-full">Recent discovery checks dated public news and Hacker News discussions. It cannot establish viral reach or search volume; only crawled relevant sources become article evidence.</p>
              {contentStyle === 'product_roundup' && (
                <select
                  aria-label="Number of products"
                  value={productCount}
                  onChange={(e) => setProductCount(Number(e.target.value))}
                  disabled={isRunning}
                  className="h-8 px-2.5 bg-white border border-[#dadce0] rounded-lg text-xs text-[#3c4043] font-medium"
                >
                  <option value={3}>3 products</option>
                  <option value={4}>4 products</option>
                  <option value={5}>5 products</option>
                  <option value={6}>6 products</option>
                </select>
              )}
            </div>
          </div>
        )}
      </form>

      <section id="research-desk" className="research-shelf" aria-label="Research tools">
        <div className="research-shelf-heading"><div><p className="compose-label">Research desk</p><h2>Find your next angle.</h2></div><p>Explore public sources before you write. No AI model request is needed for these tools.</p></div>
        <div className="research-tools-grid">
          <ResearchOnlyDrawer topic={topic} references={[...new Set([...(selectedIdea?.topic===topic?selectedIdea.references.map(r=>r.url):[]),...referenceUrlsText.split(/[\n,]+/).map(x=>x.trim()).filter(x=>/^https?:\/\//i.test(x))])].slice(0,4)} disabled={isRunning||isRefining} onChoose={idea=>{setTopic(idea.topic);setSelectedIdea(idea);setWorkingTitle('');setPreplan(null);}}/>
          <RssIdeasDrawer openSignal={composerTool?.kind==='rss'?composerTool.sequence:0} disabled={isRunning||isRefining} onChoose={idea=>{setTopic(idea.topic);setSelectedIdea(idea);setWorkingTitle('');setPreplan(null);}}/>
          <NicheIdeasDrawer openSignal={composerTool?.kind==='ideas'?composerTool.sequence:0} initialTopic={topic} disabled={isRunning||isRefining} onChoose={idea=>{setTopic(idea.topic);setSelectedIdea(idea);setWorkingTitle('');setPreplan(null);}}/>
        </div>
      </section>

      {/* Quick Connection Strip under Prompt Box */}
      <div className="compose-quicklinks" aria-label="More research tools">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onOpenStores}
            className="inline-flex items-center gap-1.5 hover:text-[#1a73e8] cursor-pointer"
          >
            <ShoppingBag className="w-3.5 h-3.5 text-[#137333]" />
            <span>Search Amazon &amp; Flipkart</span>
          </button>
          <button
            type="button"
            onClick={onOpenWebBrowser}
            className="inline-flex items-center gap-1.5 hover:text-[#1a73e8] cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 text-[#1a73e8]" />
            <span>Web Browser</span>
          </button>
          {onOpenDrafts && savedDraftsCount > 0 && (
            <>
                  <button
                type="button"
                onClick={onOpenDrafts}
                className="inline-flex items-center gap-1.5 hover:text-[#1a73e8] cursor-pointer"
              >
                <FolderOpen className="w-3.5 h-3.5 text-[#5f6368]" />
                <span>Drafts ({savedDraftsCount})</span>
              </button>
            </>
          )}
        </div>

      </div>

      {stage === 'idle' && (<div className="compose-shelf">
      {currentDraft && currentDraft.sections.length>0 ? (
        <section className="compose-draft">
          <div className="compose-draft-inner">
            <div className="min-w-0">
              <p className="compose-label">Current draft</p>
              <h2 className="compose-draft-title" title={currentDraft.title}>{currentDraft.title || 'Untitled draft'}</h2>
              <p className="compose-meta">{currentWords.toLocaleString()} words; {currentDraft.sections.length} blocks{currentDraft.category ? ' / ' + currentDraft.category : ''}</p>
              {currentDraft.editorialIntent && <p className="compose-meta">{currentDraft.editorialIntent.styleLabel} / {currentDraft.editorialIntent.styleSource==='fallback'?'Local fallback':currentDraft.editorialIntent.styleSource==='ai'?'AI-selected':'Selected manually'}</p>}
            </div>
            <div className="compose-draft-links">
              <button type="button" onClick={onOpenSeoAudit} className="h-9 px-3 bg-white hover:bg-[#f8fafc] border border-[#dadce0] text-[#3c4043] rounded-lg text-xs font-medium inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" /> SEO review
              </button>
              <button type="button" onClick={onOpenEditor} className="h-9 px-3 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5">
                <FileEdit className="w-3.5 h-3.5" /> Continue editing <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </section>
      ) : <section className="compose-draft"><p className="compose-label">Your first article</p><h2 className="compose-draft-title">Nothing drafted yet.</h2><p className="compose-meta">Enter an idea and start research. The resulting article will appear here after generation; no sample article or image is inserted.</p></section>}


      {/* Diverse Example Topics (only shown when idle) */}
      <section className="compose-examples">
          <p className="compose-label">
            Ideas to work from
          </p>
          <div className="compose-example-list">
            {EXAMPLE_TOPICS.map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => setTopic(sample)}
                className="compose-example"
              >
                {sample}
              </button>
            ))}
          </div>
        </section>
      </div>)}

      {/* Error State */}
      {stage === 'error' && errorMessage && (
        <div className="max-w-3xl mx-auto mt-6 bg-[#fce8e6] border border-[#f6aea9] rounded-xl p-4 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-[#c5221f] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-[#a50e0e]">Couldn’t finish generating the article</p>
              <p className="text-sm text-[#c5221f] mt-0.5">{errorMessage}</p>{searchDiagnostics.length>0&&<details open className="mt-3 text-xs"><summary>Search provider coverage</summary><ul className="space-y-1 mt-2">{searchDiagnostics.map((d,i)=><li key={i}><strong>{d.provider}</strong>: {d.status} ({d.count}) — {d.detail}; <span>{d.query}</span></li>)}</ul></details>}{(referenceReview.length>0||pagesRead.length>0)&&<details className="mt-3 text-xs"><summary>Source-by-source review</summary><ul className="space-y-1 mt-2">{[...referenceReview,...pagesRead.map(p=>({url:p.url,status:p.diagnostic||(p.fetchedOk?'Readable':'Unavailable')}))].map((r,i)=><li key={i}><a href={isSafeHttpUrl(r.url)?r.url:undefined} target="_blank" rel="noopener noreferrer" className="underline break-all">{r.url}</a> — {r.status}</li>)}</ul></details>}{canSaveResearchDraft&&<button type="button" className="compose-options mt-3 border" onClick={saveResearchReviewDraft}>Save unverified research draft</button>}
            </div>
          </div>
          <div className="grid gap-2 shrink-0">{(cachedResearch.current?.key===inputKey||checkpointReady)&&/timed out|timeout|token|context/i.test(errorMessage)&&<button type="button" onClick={()=>runAutonomousPipeline(undefined,true,true)} className="h-9 px-3 bg-white border rounded-lg text-xs font-medium">Retry compact draft</button>}<button
            type="button"
            onClick={() => runAutonomousPipeline(undefined, true)}
            className="h-9 px-3.5 bg-white hover:bg-[#f8fafc] border border-[#f6aea9] text-[#a50e0e] rounded-lg text-sm font-semibold shrink-0 cursor-pointer"
          >
            {cachedResearch.current?.key === inputKey || checkpointReady ? 'Retry writing' : 'Try again'}
          </button></div>
        </div>
      )}

      {/* Live Progress Tracker */}
      {(stage === 'researching' || stage === 'writing' || stage === 'complete') && (
        <div className="mt-8 space-y-6">
          <div className="bg-white border border-[#e5e7eb] rounded-xl p-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="flex items-start gap-3">
                {stage === 'researching' ? (
                  <Loader2 className="w-5 h-5 text-[#1a73e8] animate-spin shrink-0 mt-0.5" />
                ) : (
                  <CheckCircle2 className="w-5 h-5 text-[#137333] shrink-0 mt-0.5" />
                )}
                <div>
                  <p className="text-sm font-semibold text-[#202124]">1. Web &amp; Store Research</p>
                  <p className="text-xs text-[#5f6368] mt-0.5">
                    {stage === 'researching'
                      ? 'Surfing live web pages & checking online stores...'
                      : `${research?.detectedLabel || 'Guide'} · ${sources.length} sources`}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                {stage === 'writing' ? (
                  <Loader2 className="w-5 h-5 text-[#1a73e8] animate-spin shrink-0 mt-0.5" />
                ) : stage === 'complete' ? (
                  <CheckCircle2 className="w-5 h-5 text-[#137333] shrink-0 mt-0.5" />
                ) : (
                  <div className="w-5 h-5 rounded-full border-2 border-[#dadce0] shrink-0 mt-0.5" />
                )}
                <div>
                  <p className={`text-sm font-semibold ${stage === 'researching' ? 'text-[#80868b]' : 'text-[#202124]'}`}>
                    2. Writing with {research?.editorialIntent?.styleLabel || activeSkill?.name || 'automatic voice'}
                  </p>
                  <p className="text-xs text-[#5f6368] mt-0.5">
                    {stage === 'writing'
                      ? 'Applying human cadence, SEO & GEO structure...'
                      : stage === 'complete'
                      ? `${generatedWordCount.toLocaleString()} words · ${generatedArticle?.sections.length || 0} sections`
                      : 'Waiting for research dossier'}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                {stage === 'complete' ? (
                  <CheckCircle2 className="w-5 h-5 text-[#137333] shrink-0 mt-0.5" />
                ) : (
                  <div className="w-5 h-5 rounded-full border-2 border-[#dadce0] shrink-0 mt-0.5" />
                )}
                <div>
                  <p className={`text-sm font-semibold ${stage === 'complete' ? 'text-[#202124]' : 'text-[#80868b]'}`}>
                    3. Draft ready
                  </p>
                  <p className="text-xs text-[#5f6368] mt-0.5">
                    {stage === 'complete'
                      ? `Generated via ${engineInfo?.model || engineInfo?.provider || activeEngineLabel}`
                      : 'Finalizing draft & metadata'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {research?.evidenceCoverage&&<section className="rounded-xl border border-[#cdd4ca] bg-[#fffdf7] p-4 text-sm"><h3 className="font-semibold">Evidence coverage</h3><p className="compose-hint">{research.evidenceCoverage.summary}</p>{research.evidenceCoverage.cautions.map((note,i)=><p key={i} className="compose-hint">• {note}</p>)}{research.evidenceCoverage.differingValues.length>0&&<details className="mt-2 text-xs"><summary>Review differing measurements</summary>{research.evidenceCoverage.differingValues.map(flag=><p key={flag.measure}>{flag.measure}: {flag.values.map(v=>"Source "+v.sourceId+" reports "+v.value).join("; ")}. Verify exact variant and conditions.</p>)}</details>}</section>}
          {researchFallback&&<p className="compose-hint" role="status">AI research synthesis did not finish. The readable source evidence was retained as a fallback brief; conclusions still require review.</p>}
          {partialWarning&&<p className="compose-hint" role="status">{partialWarning}</p>}
          {research?.editorialIntent && <section className="compose-intent"><h3>Editorial plan</h3><p>Original idea: {research.editorialIntent.originalTopic || research.topic}</p><p><strong>{research.editorialIntent.workingTitle || research.topic}</strong> <span>{research.editorialIntent.titleSource==='ai'?'AI refined title':research.editorialIntent.titleSource==='manual'?'Manual title':'Original title retained'}</span></p><p><strong>{research.detectedLabel}</strong> <span>{research.editorialIntent.formatSource==='fallback'?'Local fallback':research.editorialIntent.formatSource==='ai'?'AI-selected':'Manual override'}</span></p><p><strong>{research.editorialIntent.styleLabel}</strong> <span>{research.editorialIntent.styleSource==='fallback'?'Local fallback':research.editorialIntent.styleSource==='ai'?'AI-selected':'Manual override'}</span></p><p className="compose-hint">The plan determines the structure and voice, not factual claims.</p></section>}
          {recentDiscovery && <section className="rounded-xl border border-[#e5e7eb] bg-white p-4 space-y-2">
            <h3 className="font-semibold text-sm">Last 30 days: recent discovery</h3>
            <p className="text-xs text-[#5f6368]">{recentDiscovery.coverage.map(item=>item.source + ': ' + (item.status==='ok'?item.count+' dated matches':'unavailable')).join(' · ')}. These are research leads, not verified facts or measured virality.</p>
            {recentDiscovery.hits.slice(0,6).map(hit=>isSafeHttpUrl(hit.url)&&<div key={hit.url} className="text-xs"><a className="text-blue-700 hover:underline" href={hit.url} target="_blank" rel="noopener noreferrer">{hit.title}</a><p className="text-[#5f6368]">{hit.source} · {hit.dateBasis} {hit.date.slice(0,10)}{hit.points!==undefined?' · '+hit.points+' points':''}{hit.comments!==undefined?' · '+hit.comments+' comments':''}</p></div>)}
            {!recentDiscovery.hits.length&&<p className="text-xs text-[#5f6368]">No current matches returned. Normal source research can still continue.</p>}
          </section>}
          {stage === 'complete' && generatedArticle && generatedArticle.id !== activeArticleId && (
            <div className="rounded-lg border p-4">
              <p>{generatedArticle.title}</p>
              <button type="button" onClick={onOpenDrafts} className="mt-2 text-blue-700">Open draft library</button>
            </div>
          )}
          {stage === 'complete' && generatedArticle && generatedArticle.id === activeArticleId && (
            <div className="bg-white border border-[#1a73e8]/30 rounded-xl p-6 shadow-xs">
              <div className="space-y-1.5 pb-5 border-b border-[#f1f3f4]">
                <div className="text-xs font-semibold text-[#137333] flex flex-wrap items-center gap-2">
                  <span className="uppercase tracking-wider">Draft Ready</span>
                  {research?.detectedLabel && (
                    <>
                      <span className="text-[#dadce0]">·</span>
                      <span className="text-[#1a73e8]">{research.detectedLabel}</span>
                    </>
                  )}
                  {(research?.editorialIntent || activeSkill) && (
                    <>
                      <span className="text-[#dadce0]">·</span>
                      <span className="text-[#5f6368]">Voice: {research?.editorialIntent?.styleLabel || activeSkill?.name}</span>
                    </>
                  )}
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-[#202124] leading-snug">
                  {generatedArticle.title}
                </h2>
                <p className="text-sm text-[#5f6368] leading-relaxed">
                  {generatedArticle.description}
                </p>
                <div className="pt-1 text-xs text-[#5f6368] font-mono tabular-nums flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span>{generatedWordCount.toLocaleString()} words</span>
                  <span aria-hidden="true">·</span>
                  <span>{generatedArticle.readTime}</span>
                  <span aria-hidden="true">·</span>
                  <span>Keyword: {generatedArticle.primaryKeyword}</span>
                </div>
              </div>

              <div className="mt-3 bg-[#f8fafc] border rounded-lg p-3 text-sm" role="status"><p className="font-semibold">Article images</p><p className="text-xs text-gray-600 mt-1">{mediaSearchState==='searching'?'Searching relevant reusable images automatically…':currentDraft?.mediaSearchSummary?.status==='unavailable'?'Image search unavailable; the article is already saved.':currentDraft?.mediaSearchSummary?(((currentDraft.pendingArticleMedia?.items.length||0)+(currentDraft.pendingSourceImage?1:0))+' ready for preview/approval · '+currentDraft.mediaSearchSummary.reviewable+' reviewable slots · '+currentDraft.mediaSearchSummary.unfilled+' no match'):'Image search starts after saving.'}</p>{currentDraft?.mediaSearchSummary?.detail&&<p className="text-xs text-gray-600 mt-1">{currentDraft.mediaSearchSummary.detail}</p>}<p className="text-xs mt-1">Approved images only are included in HTML; unapproved or unknown-rights images stay out of downloads.</p><div className="flex gap-3 mt-2"><button type="button" className="text-blue-700 text-xs underline" onClick={onOpenEditor}>Review article images in Editor</button><button type="button" className="text-blue-700 text-xs underline" disabled={mediaSearchState==='searching'} onClick={onSearchVisuals}>Retry image search</button></div></div>
              {reviewNotes.map(note => (
                <p key={note} className="mt-3 text-sm text-amber-800">{note}</p>
              ))}
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={onOpenEditor}
                    className="h-10 px-4 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-lg text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <FileEdit className="w-4 h-4" />
                    <span>Open in Editor</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={onOpenSeoAudit}
                    className="h-10 px-4 bg-white hover:bg-[#f8fafc] text-[#202124] border border-[#dadce0] rounded-lg text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4 text-[#137333]" />
                    <span>SEO Audit</span>
                  </button>
                  <button
                    type="button"
                    onClick={onDownloadHtml}
                    className="h-10 px-4 bg-white hover:bg-[#f8fafc] text-[#202124] border border-[#dadce0] rounded-lg text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <Download className="w-4 h-4 text-[#5f6368]" />
                    <span>Download HTML</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleReset}
                  className="h-9 px-3 text-sm text-[#5f6368] hover:text-[#202124] font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>New topic</span>
                </button>
              </div>
            </div>
          )}

          {/* Research Dossier Panel */}
          {research && (
            <div className="bg-white border border-[#e5e7eb] rounded-xl p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {research.includesProducts && research.products.length > 0 ? (
                    <ShoppingBag className="w-4 h-4 text-[#1a73e8]" />
                  ) : (
                    <BookOpen className="w-4 h-4 text-[#1a73e8]" />
                  )}
                  <h3 className="text-base font-semibold text-[#202124]">
                    {research.includesProducts && research.products.length > 0
                      ? 'Products Researched from Stores & Web'
                      : `Research · ${research.detectedLabel}`}
                  </h3>
                </div>
                <span className="text-xs text-[#5f6368] font-mono">
                  {research.primaryKeyword} · {research.searchIntent}
                </span>
              </div>

              {research.includesProducts && research.products.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {research.products.map((prod) => (
                    <div
                      key={prod.id}
                      className="p-4 bg-[#f8fafc] border border-[#e5e7eb] rounded-xl flex flex-col justify-between gap-2"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="text-xs font-semibold text-[#1a73e8]">{prod.award}</span>
                            <h4 className="text-sm font-bold text-[#202124] mt-0.5">{prod.name}</h4>
                          </div>
                          <span className="text-sm font-semibold font-mono tabular-nums text-[#202124] shrink-0">
                            {prod.price || 'Price unverified'}
                          </span>
                        </div>
                        <p className="text-xs text-[#5f6368] mt-1.5 leading-relaxed">
                          <strong className="text-[#3c4043]">Best for:</strong> {prod.bestFor}
                          {prod.keySpecs ? ` · ${prod.keySpecs}` : ''}
                        </p>
                        {prod.verdict && (
                          <p className="text-xs text-[#3c4043] mt-2 leading-relaxed">{prod.verdict}</p>
                        )}
                      </div>

                      {prod.sourceDate && <p className="text-[11px] text-gray-500">{prod.sourceType==='merchant-lead'?'Listing lead only — page facts not verified.':'Readable source captured'} {prod.sourceDate}. Verify price and availability before publishing; edit the store URL to your affiliate URL in the Editor.</p>}
                      {isSafeHttpUrl(prod.productUrl) && (
                        <a
                          href={prod.productUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#1a73e8] hover:underline mt-1 w-fit"
                        >
                          <span>{prod.sourceType==='merchant-lead'?'Review merchant lead':prod.sourceType==='merchant-link'?'View merchant listing':'View source reference'}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {(!research.includesProducts || research.products.length === 0) &&
                research.keyFindings &&
                research.keyFindings.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-[#5f6368] uppercase tracking-wider">
                      Key Findings Synthesized
                    </p>
                    <ul className="space-y-2">
                      {research.keyFindings.map((fact, idx) => (
                        <li
                          key={idx}
                          className="p-3 bg-[#f8fafc] border border-[#e5e7eb] rounded-lg text-sm text-[#202124] leading-relaxed flex items-start gap-2.5"
                        >
                          <span className="text-xs font-mono font-bold text-[#1a73e8] mt-0.5">
                            0{idx + 1}
                          </span>
                          <span>{fact}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

              {(pagesRead.length > 0 || sources.length > 0 || browseLog.length > 0) && (
                <div className="pt-4 border-t border-[#f1f3f4] space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#5f6368]">
                    <Globe className="w-3.5 h-3.5 text-[#137333]" />
                    <span>
                      Sources ({sources.length}) · {pagesRead.filter(p => p.fetchedOk).length} pages read
                    </span>
                  </div>
                  {browseLog.length > 0 && (
                    <ul className="space-y-1 text-xs text-[#5f6368] bg-[#f8fafc] border border-[#e5e7eb] rounded-lg px-3 py-2">
                      {browseLog.slice(0, 16).map((line, i) => (
                        <li key={i} className="break-words">
                          • {line}
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                    {sources
                      .filter((s) => isSafeHttpUrl(s.uri))
                      .slice(0, 8)
                      .map((src, i) => (
                        <a
                          key={i}
                          href={src.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-[#1a73e8] hover:underline inline-flex items-center gap-1 max-w-[280px] truncate"
                        >
                          <span className="truncate">{src.title || src.uri}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                      ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
