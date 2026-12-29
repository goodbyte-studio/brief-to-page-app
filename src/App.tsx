import {QuickPage} from './components/QuickPage';
import {createManualMediaCredit} from './utils/mediaRights';
import {stagePendingArticleMedia,approvePendingMedia,rejectPendingMedia,sourcePreviewAllowed} from './utils/pendingArticleMedia';
import {resolveArticleAds} from './utils/adLayout';
import {MediaCandidateReview,PendingMediaReview,PendingSourceImageReview} from './components/MediaCandidateReview';
import {applyReviewedMedia, type ArticleMediaPlan} from './utils/articleMediaPlan';
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Header, MainWorkspaceTab } from './components/Header';
import { AutoBlogStudio } from './components/AutoBlogStudio';
import {readCheckpoint} from './utils/researchCheckpoint';
import { PublishingStudio, SuppliedNotesPanel } from './components/PublishingStudio';
import { BatchPublishing } from './components/BatchPublishing';
import {
  type HubSubTab,
  type PinnedWebPage,
} from './components/LocalAiWebHub';
import { AffiliateLinkManagerModal } from './components/AffiliateLinkManagerModal';
import { CreateNewPostModal } from './components/CreateNewPostModal';
import { DraftsLibraryModal } from './components/DraftsLibraryModal';
import { ArticleData, ArticleTheme, Section, PreviewMode } from './types';
import { STARTER_TEMPLATES } from './constants/templates';
import { generateArticleHtml } from './utils/generators';
import {
  type SavedDraftEntry,
  cloneArticleData,
  createDraftBackup,
  restoreDraftBackup,
  deleteSavedDraft,
  duplicateSavedDraft,
  loadActiveDraft,
  loadSavedDrafts,
  setActiveDraftId,
  upsertSavedDraft,
  appendBatchDrafts,
} from './utils/draftsStorage';
import {
  BUILTIN_THEMES,
  DEFAULT_THEME_ID,
  loadLocalCustomThemes,
  saveLocalCustomThemes,
  loadActiveThemeId,
  saveActiveThemeId,
} from './utils/themeEngine';
import {
  type ClientAiConfig,
  type PinnedStoreProduct,
  type StoreResearchSettings,
  formatActiveAiLabel,
  loadDiskAiConfigIfAvailable,
  hasSavedLocalAiConfig,
  loadLocalAiConfig,
  loadStoreSettings,
  saveLocalAiConfig,
  saveStoreSettings,
  toServerAiPayload,
} from './utils/localAiConfig';
import {
  BUILTIN_WRITING_SKILLS,
  type WritingSkill,
  loadActiveWritingSkillId,
  loadCustomWritingSkills,
  saveActiveWritingSkillId,
  saveCustomWritingSkills,
} from './utils/writingSkills';
import { importHtmlToArticle, triggerFileDownload } from './utils/htmlImporter';
import { generateStandaloneToolHtml } from './utils/standaloneTool';
import { slugify } from './utils/markdown';
import { applySiteProfile } from './utils/siteProfile';
import { countArticleWords } from './utils/articleQuality';
import {
  CheckCircle2,
  Columns,
  FileEdit,
  Eye,
  FolderOpen,
  Image as ImageIcon,
  Tag,
  Plus,
  Palette,
  ShieldCheck,
  Wand2,
  Loader2,
  ShoppingBag,
  Feather,
  Link2,
  X,
  Undo2,
  BookMarked,
} from 'lucide-react';

type EditorLayoutMode = 'split' | 'write' | 'preview';
type StudioSubTab = 'seo' | 'themes';
type MediaStudioTarget =
  | { type: 'featured' }
  | { type: 'section'; index: number; field: 'productImageUrl' | 'imageUrl'; label?: string };

const MAX_UNDO_STEPS = 15;

const LocalAiWebHub = React.lazy(() => import('./components/LocalAiWebHub').then(m => ({ default: m.LocalAiWebHub })));
const SeoAuditWorkspace = React.lazy(() => import('./components/SeoAuditWorkspace').then(m => ({ default: m.SeoAuditWorkspace })));
const ThemesStudio = React.lazy(() => import('./components/ThemesStudio').then(m => ({ default: m.ThemesStudio })));
const ArticleDetails = React.lazy(() => import('./components/ArticleDetails').then(m => ({ default: m.ArticleDetails })));
const SectionEditor = React.lazy(() => import('./components/SectionEditor').then(m => ({ default: m.SectionEditor })));
const PreviewPanel = React.lazy(() => import('./components/PreviewPanel').then(m => ({ default: m.PreviewPanel })));
const ExportModal = React.lazy(() => import('./components/ExportModal').then(m => ({ default: m.ExportModal })));
const MediaStudioModal = React.lazy(() => import('./components/MediaStudioModal').then(m => ({ default: m.MediaStudioModal })));
const SmartSectionEditorModal = React.lazy(() => import('./components/SmartSectionEditorModal').then(m => ({ default: m.SmartSectionEditorModal })));
const AiAssistantModal = React.lazy(() => import('./components/AiAssistantModal').then(m => ({ default: m.AiAssistantModal })));

export default function App() {
  const legacyThemeId = useRef(loadActiveThemeId());
  const [currentArticle, setCurrentArticle] = useState<ArticleData>(() => {const draft=loadActiveDraft();return {...draft,themeId:draft.themeId||legacyThemeId.current};});
  const mediaRequests=useRef(new Set<string>());
  const [candidatePlans,setCandidatePlans]=useState<Record<string,{status:'searching'|'ready'|'unavailable';plan?:ArticleMediaPlan}>>({});
  const [batchMode,setBatchMode]=useState(false);
  const currentArticleRef = useRef<ArticleData>(currentArticle);
  currentArticleRef.current = currentArticle;
  const [savedDrafts, setSavedDrafts] = useState<SavedDraftEntry[]>(() => loadSavedDrafts());
  const [undoStack, setUndoStack] = useState<ArticleData[]>([]);
  const [lastSavedTime, setLastSavedTime] = useState<string>('');
  const [saveFailed, setSaveFailed] = useState(false);
  const pendingBackgroundDrafts = useRef<SavedDraftEntry[]>([]);
  const quickSavedVersions=useRef(new Map<string,string>());
  const [activeTab, setActiveTab] = useState<MainWorkspaceTab>(()=>readCheckpoint()?'auto':'quick');
  const activeTabRef=useRef(activeTab); activeTabRef.current=activeTab;
  const [guideStage,setGuideStage]=useState<'edit'|'seo'|'media'|'export'>('edit');
  const [studioSubTab, setStudioSubTab] = useState<StudioSubTab>('seo');
  const [hubSubTab, setHubSubTab] = useState<HubSubTab>('engine');
  const [editorLayout, setEditorLayout] = useState<EditorLayoutMode>('split');
  const [showEditorTools, setShowEditorTools] = useState(false);
  const [activeSectionId, setActiveSectionId] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState<PreviewMode>('desktop');
  const [prefillTopic, setPrefillTopic] = useState<string>('');
  const [composerTool,setComposerTool]=useState<{kind:'rss'|'ideas'|'brief';sequence:number}|undefined>();

  // Persistent Custom & Local AI Config (localStorage + disk data/ai-config.json)
  const [aiConfig, setAiConfig] = useState<ClientAiConfig>(() => loadLocalAiConfig());

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { config: diskCfg } = await loadDiskAiConfigIfAvailable();
      if (!cancelled && diskCfg) {
        setAiConfig((prev) => prev.apiKey !== 'local' || hasSavedLocalAiConfig() ? prev : diskCfg);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Writing Skills (built-in + custom persisted in localStorage & data/writing-skills.json)
  const [customSkills, setCustomSkills] = useState<WritingSkill[]>(() => loadCustomWritingSkills());
  const [activeSkillId, setActiveSkillId] = useState<string>(() => loadActiveWritingSkillId());

  const allWritingSkills = useMemo<WritingSkill[]>(
    () => [...BUILTIN_WRITING_SKILLS, ...customSkills],
    [customSkills]
  );

  const activeSkill = useMemo<WritingSkill>(
    () => allWritingSkills.find((s) => s.id === activeSkillId) || BUILTIN_WRITING_SKILLS[0],
    [allWritingSkills, activeSkillId]
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/writing-skills');
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled || !Array.isArray(data?.skills) || data.skills.length === 0) return;
        const builtInIds = new Set(BUILTIN_WRITING_SKILLS.map((s) => s.id));
        const serverCustom = data.skills.filter(
          (s: any) => s && typeof s.id === 'string' && !builtInIds.has(s.id)
        );
        if (serverCustom.length === 0) return;
        setCustomSkills((prev) => {
          const map = new Map<string, WritingSkill>();
          prev.forEach((s) => map.set(s.id, s));
          serverCustom.forEach((s: WritingSkill) => map.set(s.id, { ...s, isBuiltIn: false }));
          const merged = Array.from(map.values());
          saveCustomWritingSkills(merged);
          return merged;
        });
      } catch {
        // Offline mode: localStorage skills already loaded
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Online Store Settings + Pinned Store Products + Pinned Web Pages
  const [storeSettings, setStoreSettings] = useState<StoreResearchSettings>(() => loadStoreSettings());
  const [pinnedProducts, setPinnedProducts] = useState<PinnedStoreProduct[]>([]);
  const [pinnedPages, setPinnedPages] = useState<PinnedWebPage[]>([]);

  // Article Themes state (built-in + browser localStorage + disk data/themes.json)
  const [customThemes, setCustomThemes] = useState<ArticleTheme[]>(() => loadLocalCustomThemes());
  const activeThemeId = currentArticle.themeId || legacyThemeId.current;

  const allThemes = useMemo<ArticleTheme[]>(
    () => [...BUILTIN_THEMES, ...customThemes],
    [customThemes]
  );

  const activeTheme = useMemo<ArticleTheme>(
    () => allThemes.find((t) => t.id === activeThemeId) || BUILTIN_THEMES[0],
    [allThemes, activeThemeId]
  );
  useEffect(()=>{if(currentArticle.adSlotsOverride==="inherit"){const enabled=resolveArticleAds(currentArticle,activeTheme);if(currentArticle.reserveAdSlots!==enabled)setCurrentArticle(prev=>({...prev,reserveAdSlots:enabled}));}},[currentArticle,activeTheme]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/themes');
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled || !Array.isArray(data?.themes)) return;

        const builtInIds = new Set(BUILTIN_THEMES.map((t) => t.id));
        const serverThemes: ArticleTheme[] = data.themes.filter(
          (t: any) => t && typeof t.id === 'string' && !builtInIds.has(t.id)
        );
        if (serverThemes.length === 0) return;

        setCustomThemes((localPrev) => {
          const merged = new Map<string, ArticleTheme>();
          localPrev.forEach((t) => merged.set(t.id, t));
          serverThemes.forEach((st) => {
            const existing = merged.get(st.id);
            if (!existing || (st.updatedAt || '') >= (existing.updatedAt || '')) {
              merged.set(st.id, { ...st, isBuiltIn: false });
            }
          });
          const next = Array.from(merged.values());
          saveLocalCustomThemes(next);
          return next;
        });
      } catch {
        // Offline / browser-only mode: localStorage themes already loaded
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Editor Quick Actions: 1-Click Polish with Writing Skill & Quick Store URL Insert
  const [isPolishingArticle, setIsPolishingArticle] = useState(false);
  const [isExpandingArticle,setIsExpandingArticle]=useState(false);
  const [expansionTarget,setExpansionTarget]=useState(700);
  const [showQuickStoreBar, setShowQuickStoreBar] = useState(false);
  const [quickStoreUrl, setQuickStoreUrl] = useState('');
  const [isExtractingQuickUrl, setIsExtractingQuickUrl] = useState(false);

  // Contextual Editor & Export modals
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [isMediaStudioOpen, setIsMediaStudioOpen] = useState(false);
  const [mediaTarget, setMediaTarget] = useState<MediaStudioTarget>({ type: 'featured' });
  const [isAffiliateModalOpen, setIsAffiliateModalOpen] = useState(false);
  const [isCreatePostModalOpen, setIsCreatePostModalOpen] = useState(false);
  const [isDraftsModalOpen, setIsDraftsModalOpen] = useState(false);
  const [isAiModalOpen, setIsAiModalOpen] = useState(false);
  const [smartSectionTarget, setSmartSectionTarget] = useState<{ section: Section; index: number } | null>(null);
  const [isSmartSectionModalOpen, setIsSmartSectionModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => setToastMessage((cur) => (cur === msg ? null : cur)), 3800);
  };

  // Writing Skill handlers
  const handleSelectSkill = (skillId: string) => {
    const found = allWritingSkills.find((s) => s.id === skillId);
    if (!found) return;
    setActiveSkillId(found.id);
    saveActiveWritingSkillId(found.id);
    showToast(`Active Writing Skill: ${found.name}`);
  };

  const handleSaveSkill = async (skill: WritingSkill) => {
    const clean: WritingSkill = { ...skill, isBuiltIn: false };
    setCustomSkills((prev) => {
      const idx = prev.findIndex((s) => s.id === clean.id);
      const next = idx >= 0 ? prev.map((s, i) => (i === idx ? clean : s)) : [clean, ...prev];
      saveCustomWritingSkills(next);
      return next;
    });
    setActiveSkillId(clean.id);
    saveActiveWritingSkillId(clean.id);

    try {
      await fetch('/api/writing-skills', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ skill: clean }),
      });
    } catch {
      // Already saved to localStorage
    }
    showToast(`Saved & activated skill "${clean.name}"`);
  };

  const handleDeleteSkill = async (skillId: string) => {
    const target = customSkills.find((s) => s.id === skillId);
    setCustomSkills((prev) => {
      const next = prev.filter((s) => s.id !== skillId);
      saveCustomWritingSkills(next);
      return next;
    });
    if (activeSkillId === skillId) {
      setActiveSkillId(BUILTIN_WRITING_SKILLS[0].id);
      saveActiveWritingSkillId(BUILTIN_WRITING_SKILLS[0].id);
    }
    try {
      await fetch(`/api/writing-skills/${encodeURIComponent(skillId)}`, { method: 'DELETE' });
    } catch {
      // Already deleted locally
    }
    showToast(`Deleted skill "${target?.name || skillId}"`);
  };

  // Online Store & Pinned Products handlers
  const handleUpdateStoreSettings = (next: StoreResearchSettings) => {
    const saved = saveStoreSettings(next);
    setStoreSettings(saved);
  };

  const handleTogglePinProduct = (product: PinnedStoreProduct) => {
    setPinnedProducts((prev) => {
      const exists = prev.some((p) => p.url === product.url);
      if (exists) {
        showToast(`Unpinned "${product.title.slice(0, 42)}"`);
        return prev.filter((p) => p.url !== product.url);
      }
      if (prev.length >= 6) {
        showToast('Maximum 6 store products can be pinned at once');
        return prev;
      }
      showToast(`Pinned "${product.title.slice(0, 42)}" (${product.storeName})`);
      return [...prev, product];
    });
  };

  const handleInsertProductToEditor = (product: PinnedStoreProduct) => {
    const newSection: Section = {
      id: `sec_store_${Date.now()}`,
      type: 'product_pick',
      productName: product.title,
      productTag: product.storeName,
      productPrice: product.price || 'Check price',
      productUrl: product.affiliateUrl || product.url,
      productImageUrl: undefined, // Add an authorized product image in Media Studio if needed.
      productButtonText: `Check Price on ${product.storeName} ↗`,
      productVerdict:
        product.snippet ||
        `${product.title} available on ${product.storeName}${product.rating ? ` (${product.rating}★)` : ''}.`,
      productPros: [
        product.brand ? `Brand: ${product.brand}` : `Available via ${product.storeName}`,
        product.rating ? `Customer rating: ${product.rating} / 5` : 'Direct store link verified',
      ],
      productCons: ['Check current stock and seller warranty before ordering'],
    };

    replaceCurrentArticle((prev) => ({
      ...prev,
      affiliateDisclosure: true,
      sections: [...prev.sections, newSection],
      updatedAt: new Date().toISOString().slice(0, 10),
    }));
    setActiveSectionId(newSection.id);
    setActiveTab('editor');
    showToast(`Inserted "${product.title.slice(0, 40)}" into Editor`);
  };

  const handleQuickExtractStoreUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = quickStoreUrl.trim();
    if (!raw || isExtractingQuickUrl) return;
    setIsExtractingQuickUrl(true);
    try {
      const res = await fetch('/api/stores/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: raw, affiliateTags: storeSettings.affiliateTags }),
      });
      const data = await res.json();
      if (!res.ok || !data?.product) {
        throw new Error(data?.error || 'Could not read product URL.');
      }
      handleInsertProductToEditor(data.product);
      setQuickStoreUrl('');
      setShowQuickStoreBar(false);
    } catch (err: any) {
      showToast(err?.message || 'Could not import that store URL.');
    } finally {
      setIsExtractingQuickUrl(false);
    }
  };

  // 1-Click Polish & Humanize Entire Draft with Active Writing Skill
  const handleExpandArticle = async () => {
    if(isExpandingArticle || isPolishingArticle)return;
    const original=currentArticleRef.current;
    const words=countArticleWords(original);
    if(words>=4000){showToast('This draft is already at the supported expansion limit.');return;}
    setIsExpandingArticle(true);
    try {
      const target=Math.min(4000,Math.max(original.targetWordCount||0,words+expansionTarget));
      const response=await fetch('/api/auto-blog/expand',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({article:original,targetWordCount:target,writingSkill:allWritingSkills.find(s=>s.id===original.editorialIntent?.styleId)||activeSkill,aiConfig:toServerAiPayload(aiConfig)})});
      const data=await response.json().catch(()=>null);
      if(!response.ok||!data?.article)throw Error(data?.error||'Could not expand the article. Existing draft is unchanged.');
      if(!data.added){showToast(data.warning||'No distinct new material. Existing draft unchanged.');return;}
      if(currentArticleRef.current!==original){saveBackgroundArticle({...data.article,id:'art_'+crypto.randomUUID(),title:data.article.title+' (Expanded copy)',slug:data.article.slug+'-expanded-'+Date.now()},'Expanded copy available in Drafts');return;}
      const snapshot={...original,id:'art_'+crypto.randomUUID(),title:original.title+' (Before expansion)',slug:original.slug+'-before-expansion-'+Date.now()};
      saveBackgroundArticle(snapshot,'Original draft preserved as a copy');
      if(pendingBackgroundDrafts.current.some(d=>d.id===snapshot.id)){saveBackgroundArticle({...data.article,id:'art_'+crypto.randomUUID(),title:data.article.title+' (Expanded copy)',slug:data.article.slug+'-expanded-'+Date.now()},'Expanded copy retained for backup');return;}
      replaceCurrentArticle(()=>data.article);
      showToast(data.warning||('Added '+data.added+' useful content block(s). Original copy available in Drafts; Undo is available.'));
    }catch(error:any){showToast(error?.message||'Expansion failed. The original draft remains unchanged.');}
    finally{setIsExpandingArticle(false);}
  };

  const handlePolishArticleWithSkill = async () => {
    if (isPolishingArticle || !currentArticle.sections?.length) return;
    const original = currentArticleRef.current;
    setIsPolishingArticle(true);
    try {
      const res = await fetch('/api/ai/polish-article', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          article: original,
          writingSkill: activeSkill,
          aiConfig: toServerAiPayload(aiConfig),
        }),
      });
      const data = await res.json();
      if (!res.ok || !Array.isArray(data?.article?.sections) || !data.article.sections.length) {
        throw new Error(data?.error || 'Could not polish article.');
      }
      if (currentArticleRef.current !== original) {
        const polished = { ...data.article, id: 'art_' + crypto.randomUUID(), title: data.article.title + ' (Polished copy)', slug: slugify(data.article.slug || data.article.title) + '-polished-' + Date.now() };
        saveBackgroundArticle(polished, 'Polished copy available in Drafts');
        return;
      }
      replaceCurrentArticle(() => ({ ...data.article, id: original.id }));
      showToast(`Polished article with "${activeSkill.name}"`);
    } catch (err: any) {
      showToast(err?.message || 'Polish failed — check your AI Engine.');
    } finally {
      setIsPolishingArticle(false);
    }
  };

  // Theme handlers
  const handleSelectTheme = (themeId: string) => {
    const found = allThemes.find((t) => t.id === themeId);
    if (!found) return;
    replaceCurrentArticle(prev=>applySiteProfile(prev,found));
    saveActiveThemeId(found.id);
    showToast(`Active theme: ${found.name}`);
  };

  const handleSaveTheme = async (theme: ArticleTheme, activate = true) => {
    const cleanTheme: ArticleTheme = {
      ...theme,
      isBuiltIn: false,
      updatedAt: new Date().toISOString(),
    };

    setCustomThemes((prev) => {
      const idx = prev.findIndex((t) => t.id === cleanTheme.id);
      const next = idx >= 0
        ? prev.map((t, i) => (i === idx ? cleanTheme : t))
        : [cleanTheme, ...prev];
      saveLocalCustomThemes(next);
      return next;
    });

    if (activate) {
      replaceCurrentArticle(prev=>applySiteProfile(prev,cleanTheme));
      saveActiveThemeId(cleanTheme.id);
    }

    try {
      await fetch('/api/themes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ theme: cleanTheme }),
      });
    } catch {
      // Saved locally in browser
    }

    showToast(
      activate
        ? `Saved & activated "${cleanTheme.name}"`
        : `Saved theme "${cleanTheme.name}"`
    );
  };

  const handleDeleteTheme = async (themeId: string) => {
    if(currentArticle.themeId===themeId || savedDrafts.some(d=>d.article.themeId===themeId)) { showToast('This theme is assigned to a draft. Switch its site profile before deleting.'); return; }
    const target = customThemes.find((t) => t.id === themeId);
    setCustomThemes((prev) => {
      const next = prev.filter((t) => t.id !== themeId);
      saveLocalCustomThemes(next);
      return next;
    });

    if (activeThemeId === themeId) saveActiveThemeId(DEFAULT_THEME_ID);

    try {
      await fetch(`/api/themes/${encodeURIComponent(themeId)}`, { method: 'DELETE' });
    } catch {
      // Local removal already applied
    }

    showToast(`Deleted theme "${target?.name || themeId}"`);
  };

  const handleImportTheme = async (theme: ArticleTheme) => {
    await handleSaveTheme(theme, true);
  };

  const saveBackgroundArticle = (article: ArticleData, message: string) => {
    let ok = false;
    const drafts = upsertSavedDraft(article, undefined, saved => { ok = saved; }, false);
    if (!ok) {
      pendingBackgroundDrafts.current = [...pendingBackgroundDrafts.current.filter(d => d.id !== article.id), ...drafts.filter(d => d.id === article.id)];
      setSaveFailed(true);
    }
    setSavedDrafts([...pendingBackgroundDrafts.current, ...drafts.filter(d => !pendingBackgroundDrafts.current.some(p => p.id === d.id))]);
    showToast(ok ? message : 'A generated draft is only in memory. Download a draft backup before reloading.');
  };

  const saveDraft = (article: ArticleData) => {
    let ok = false;
    let drafts = upsertSavedDraft(article, undefined, saved => { ok = saved; });
    if (ok && pendingBackgroundDrafts.current.length) {
      pendingBackgroundDrafts.current = pendingBackgroundDrafts.current.filter(pending => {
        if (pending.id === article.id) return false;
        let recovered = false;
        const next = upsertSavedDraft(pending.article, undefined, saved => { recovered = saved; }, false);
        if (recovered) drafts = next;
        return !recovered;
      });
    }
    setSaveFailed(!ok || pendingBackgroundDrafts.current.length > 0);
    setSavedDrafts([...pendingBackgroundDrafts.current, ...drafts.filter(d => !pendingBackgroundDrafts.current.some(p => p.id === d.id))]);
    setLastSavedTime(ok ? new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '');
    return ok && pendingBackgroundDrafts.current.length === 0;
  };

  // Persist before another draft can replace this one, even on a quick tab change.
  useEffect(() => { saveDraft(currentArticle); }, [currentArticle]);

  const requestMediaPlan=async(article:ArticleData)=>{
    if(!article.sections.length||article.researchReview?.warning?.startsWith('Research incomplete')||mediaRequests.current.has(article.id))return;
    mediaRequests.current.add(article.id);
    setCandidatePlans(prev=>({...prev,[article.id]:{status:'searching'}}));
    const title=article.title.trim().slice(0,120);
    const update=(apply:(latest:ArticleData)=>ArticleData)=>{
      if(currentArticleRef.current.id===article.id){
        setCurrentArticle(prev=>prev.id===article.id&&prev.title.trim().slice(0,120)===title?apply(prev):prev);
      }else{
        const saved=loadSavedDrafts().find(d=>d.id===article.id);
        if(saved&&saved.article.title.trim().slice(0,120)===title)saveBackgroundArticle(apply(saved.article),'Draft visual search complete; review in editor');
      }
    };
    try{
      // Only public source titles/URLs already retained as readable evidence; no excerpts, AI keys or private settings.
      const payload={id:article.id,title:article.title,featuredImageUrl:Boolean(article.featuredImageUrl),researchEvidence:{topic:article.researchEvidence?.topic||article.editorialIntent?.originalTopic||article.title,sources:(article.researchEvidence?.sources||[]).slice(0,6).map(({title,uri})=>({title,uri})),sourceImageLeads:(article.researchEvidence?.sourceImageLeads||[]).slice(0,6)},sections:article.sections.map(s=>({id:s.id,type:s.type,heading:s.heading,productName:s.productName,productImageUrl:Boolean(s.productImageUrl),imageUrl:Boolean(s.imageUrl)}))};
      const res=await fetch('/api/media/plan',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({article:payload}),signal:AbortSignal.timeout(35000)});
      const plan:ArticleMediaPlan=await res.json();if(!res.ok||plan.articleId!==article.id||plan.title!==title||!Array.isArray(plan.slots))throw Error('Search unavailable');
      setCandidatePlans(prev=>({...prev,[article.id]:{status:'ready',plan}}));
      update(latest=>{
        let pending=latest.pendingArticleMedia;
        try{pending=stagePendingArticleMedia(latest,plan,pending);}catch{}
        const pendingSourceImage=!latest.featuredImageUrl&&!pending?.items.some(x=>x.kind==='featured')?(sourcePreviewAllowed(latest,latest.pendingSourceImage)?latest.pendingSourceImage:plan.sourceLeads?.find(lead=>sourcePreviewAllowed(latest,lead))):undefined;
        return {...latest,pendingArticleMedia:pending,pendingSourceImage,mediaSearchSummary:{status:'ready',searchedAt:new Date().toISOString(),reviewable:plan.slots.filter(s=>s.status==='review'&&s.candidates?.length).length,pending:Math.min(8,(pending?.items.length||0)+(pendingSourceImage?1:0)),unfilled:plan.slots.filter(s=>s.status==='unfilled').length,detail:plan.slots.filter(s=>s.status==='unfilled').map(s=>s.reason).filter(Boolean).slice(0,2).join(' ').slice(0,500)}};
      });
    }catch{
      setCandidatePlans(prev=>({...prev,[article.id]:{status:'unavailable'}}));
      update(latest=>({...latest,mediaSearchSummary:{status:'unavailable',searchedAt:new Date().toISOString(),reviewable:0,pending:latest.pendingArticleMedia?.items.length||0,unfilled:0,detail:'Image catalogue could not complete. Existing article and images are unchanged.'}}));
    }finally{mediaRequests.current.delete(article.id);}
  };
  // Backfill older generated drafts once, including a reopened article from before visible media status.
  useEffect(()=>{
    if(currentArticle.sections.length&&currentArticle.researchEvidence?.sources?.length&&currentArticle.editorialIntent&&!currentArticle.featuredImageUrl&&!currentArticle.mediaSearchSummary&&!currentArticle.pendingArticleMedia&&!currentArticle.pendingSourceImage&&!mediaRequests.current.has(currentArticle.id)&&!candidatePlans[currentArticle.id]){
      void requestMediaPlan(currentArticle);
    }
  },[currentArticle.id,currentArticle.mediaSearchSummary,currentArticle.pendingArticleMedia,currentArticle.featuredImageUrl]);
  const replaceCurrentArticle = (updater: (prev: ArticleData) => ArticleData) => {
    const prevSnapshot = cloneArticleData(currentArticleRef.current);
    const next = updater(currentArticleRef.current);
    setUndoStack((stack) => [...stack.slice(-(MAX_UNDO_STEPS - 1)), prevSnapshot]);
    setCurrentArticle(next);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((stack) => stack.slice(0, -1));
    setCurrentArticle(previous);
    showToast('Reverted last edit');
  };

  const handleSelectSavedDraft = (entry: SavedDraftEntry) => {
    if (!saveDraft(currentArticleRef.current)) {
      showToast('Current draft could not be saved. Download your backup first.');
      return false;
    }
    setUndoStack([]);
    setActiveDraftId(entry.id);
    setCurrentArticle({...cloneArticleData(entry.article),themeId:entry.article.themeId||legacyThemeId.current});
    setActiveSectionId(null);
    setActiveTab('editor');
    showToast(`Opened "${entry.article.title || 'Untitled Draft'}"`);
    return true;
  };

  const handleDuplicateSavedDraft = (draftId: string) => {
    if (!saveDraft(currentArticleRef.current)) { showToast('Download your backup before switching drafts.'); return; }
    const { drafts, duplicated, saved } = duplicateSavedDraft(draftId);
    if (!saved) { setSaveFailed(true); showToast('Could not save draft copy. Original drafts are unchanged.'); return; }
    setSavedDrafts(drafts);
    if (duplicated) {
      setUndoStack([]);
      setCurrentArticle(duplicated);
      setActiveTab('editor');
      showToast(`Created copy "${duplicated.title}"`);
    }
  };

  const handleDeleteSavedDraft = (draftId: string) => {
    if (!saveDraft(currentArticleRef.current)) { showToast('Download your backup before deleting drafts.'); return; }
    const { drafts, nextActive, saved } = deleteSavedDraft(draftId);
    if (!saved) { setSaveFailed(true); showToast('Could not delete draft. Original drafts are unchanged.'); return; }
    setSavedDrafts(drafts);
    if (currentArticle.id === draftId) {
      setUndoStack([]);
      setCurrentArticle(nextActive);
      setActiveSectionId(null);
    }
    showToast('Deleted saved draft');
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      // Cmd/Ctrl + S: Save current draft immediately
      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (saveDraft(currentArticleRef.current)) showToast('Draft saved');
        return;
      }

      // Cmd/Ctrl + Z: Undo last block/article change when not inside a text field
      if (mod && !e.shiftKey && e.key.toLowerCase() === 'z' && !isEditable && activeTab === 'editor') {
        if (undoStack.length > 0) {
          e.preventDefault();
          const previous = undoStack[undoStack.length - 1];
          setUndoStack((stack) => stack.slice(0, -1));
          setCurrentArticle(previous);
          showToast('Reverted last edit');
        }
        return;
      }

      if (e.key !== 'Escape') return;
      if (isSmartSectionModalOpen) {
        setIsSmartSectionModalOpen(false);
        setSmartSectionTarget(null);
      } else if (isAiModalOpen) {
        setIsAiModalOpen(false);
      } else if (isMediaStudioOpen) {
        setIsMediaStudioOpen(false);
      } else if (isAffiliateModalOpen) {
        setIsAffiliateModalOpen(false);
      } else if (isExportModalOpen) {
        setIsExportModalOpen(false);
      } else if (isDraftsModalOpen) {
        setIsDraftsModalOpen(false);
      } else if (isCreatePostModalOpen) {
        setIsCreatePostModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    activeTab,
    undoStack,
    isSmartSectionModalOpen,
    isAiModalOpen,
    isMediaStudioOpen,
    isAffiliateModalOpen,
    isExportModalOpen,
    isDraftsModalOpen,
    isCreatePostModalOpen,
  ]);

  const handleUpdateArticle = (updatedFields: Partial<ArticleData>, toast?: string) => {
    replaceCurrentArticle((prev) => ({
      ...prev,
      ...updatedFields,
      updatedAt: new Date().toISOString().slice(0, 10),
    }));
    if (toast) showToast(toast);
  };

  const handleUpdateSections = (sections: Section[]) => {
    handleUpdateArticle({ sections });
  };

  const handleDownloadDraftBackup = () => {
    const date = new Date().toISOString().slice(0, 10);
    triggerFileDownload(createDraftBackup([...pendingBackgroundDrafts.current, ...savedDrafts.filter(d => !pendingBackgroundDrafts.current.some(p => p.id === d.id))], currentArticleRef.current), "found-forward-drafts-" + date + ".json", "application/json;charset=utf-8");
    showToast('Editable draft backup downloaded');
  };

  const handleRestoreDraftBackup = (text: string) => {
    if (!saveDraft(currentArticleRef.current)) throw Error('Current draft could not be saved. Download a backup before restoring.');
    const result = restoreDraftBackup(text);
    if (!result.saved) {
      setSaveFailed(true);
      throw Error('Browser storage could not save the merged backup. Existing drafts were not replaced.');
    }
    setSavedDrafts(result.drafts);
    return "Restored " + result.imported + " draft(s); skipped " + result.skipped + " identical draft(s); preserved " + result.conflicts + " conflicting version(s) as separate copies.";
  };

  const handleImportHtmlClick = () => {
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const htmlText = await file.text();
      if (!htmlText.trim()) {
        showToast('Selected file was empty');
        return;
      }
      const { article: importedArticle, warnings } = importHtmlToArticle(htmlText, file.name);
      setUndoStack([]);
      setCurrentArticle(importedArticle);
      setActiveTab('editor');
      showToast(
        warnings.length > 0
          ? `Imported "${importedArticle.title || file.name}" (${warnings[0]})`
          : `Imported "${importedArticle.title || file.name}"`
      );
    } catch {
      showToast('Could not parse HTML file. Ensure it is valid HTML.');
    }
  };

  const handleDownloadHtml = () => {
    if(!currentArticle.sections.length){showToast('Generate or write an article before downloading HTML.');return;}
    try {
      const slug = slugify(currentArticle.slug || currentArticle.title || 'blog-post');
      const html = generateArticleHtml(
        {
          ...currentArticle,
          standaloneCss: true,
        },
        activeTheme
      );
      triggerFileDownload(html, `${slug}.html`, 'text/html;charset=utf-8');
      showToast(`Downloaded "${slug}.html" (${activeTheme.name})${(currentArticle.pendingArticleMedia?.items.length||currentArticle.pendingSourceImage)?' · Unreviewed images omitted':''}`);
    } catch {
      showToast('Could not generate HTML download');
    }
  };

  const handleDownloadStandaloneTool = () => {
    const html = generateStandaloneToolHtml();
    triggerFileDownload(html, 'found-and-forward-publisher.html', 'text/html;charset=utf-8');
    showToast('Downloaded standalone offline HTML file');
  };

  const handleCreateBlankPost = (customMeta: {
    title: string;
    slug: string;
    category: string;
    primaryKeyword: string;
    author: string;
    description: string;
  }) => {
    const now = new Date().toISOString().slice(0, 10);
    const stamp = Date.now();
    const newArticle: ArticleData = {
      id: `art_${stamp}`,
      title: customMeta.title,
      slug: customMeta.slug,
      category: customMeta.category,
      readTime: '4 min read',
      date: now,
      updatedAt: now,
      author: customMeta.author || 'Editorial team',
      description: customMeta.description,
      heroLabel: '',
      canonicalBase: '',
      affiliateDisclosure: false,
      standaloneCss: false,
      showTableOfContents: true,
      primaryKeyword: customMeta.primaryKeyword,
      sections: [
        {
          id: `s_intro_${stamp}`,
          type: 'heading_text',
          heading: customMeta.title,
          body: 'Start writing here, or switch to Write to research the web & draft automatically.',
        },
      ],
    };
    setUndoStack([]);
    setCurrentArticle(applySiteProfile({...newArticle,canonicalBase:currentArticle.canonicalBase,heroLabel:currentArticle.heroLabel},activeTheme));
    setActiveTab('editor');
    showToast(`Created "${customMeta.title}"`);
  };

  const handleCreateFromFramework = (templateId: string, customTitle?: string) => {
    const template = STARTER_TEMPLATES.find((t) => t.id === templateId) || STARTER_TEMPLATES[0];
    const now = new Date().toISOString().slice(0, 10);
    const stamp = Date.now();
    const finalTitle = customTitle || template.title;
    setUndoStack([]);
    setCurrentArticle({
      ...template,
      researchReview:{warning:'Template example. Replace all sample content and claims with verified research before publication.',references:[]},
      themeId:activeTheme.id,adSlotsOverride:"inherit",reserveAdSlots:activeTheme.siteAdSlotsDefault===true,
      canonicalBase:currentArticle.canonicalBase,
      heroLabel:currentArticle.heroLabel,
      author:currentArticle.author,
      id: `art_${stamp}`,
      title: finalTitle,
      slug: customTitle ? slugify(customTitle) : template.slug,
      date: now,
      updatedAt: now,
      sections: template.sections.map((s, idx) => ({
        ...s,
        id: `s_${stamp}_${idx}`,
      })),
    });
    setActiveTab('editor');
    showToast(`Loaded "${template.category || template.title}" template`);
  };

  const handleAiPolishSection = (section: Section, index: number) => {
    setSmartSectionTarget({ section, index });
    setIsSmartSectionModalOpen(true);
  };

  const handleTogglePinPage = (page: PinnedWebPage) => {
    setPinnedPages((prev) => {
      const exists = prev.some((p) => p.url === page.url);
      if (exists) {
        showToast(`Unpinned "${page.title || page.domain}"`);
        return prev.filter((p) => p.url !== page.url);
      }
      if (prev.length >= 5) {
        showToast('Maximum 5 pages can be pinned at once');
        return prev;
      }
      showToast(`Pinned "${page.title || page.domain}" for research`);
      return [...prev, page];
    });
  };

  const handleChangeAiConfig = (next: ClientAiConfig, silent?: boolean) => {
    // Key edits stay in memory and never trigger a settings write.
    const saved = next.apiKey !== aiConfig.apiKey && next.baseUrl === aiConfig.baseUrl
      ? next
      : saveLocalAiConfig(next, true);
    const changed = saved.providerMode !== aiConfig.providerMode || saved.preset !== aiConfig.preset;
    setAiConfig(saved);
    if (!silent && changed) {
      showToast(`AI Engine: ${formatActiveAiLabel(saved)}`);
    }
  };

  const handleOpenMediaForSection = (
    index: number,
    field: 'productImageUrl' | 'imageUrl',
    label?: string
  ) => {
    setMediaTarget({ type: 'section', index, field, label });
    setIsMediaStudioOpen(true);
  };

  const syncedArticleForAffiliate = useMemo<ArticleData>(() => {
    if (currentArticle.affiliateTag) return currentArticle;
    const storeDefault =
      storeSettings.affiliateTags.amazonComTag ||
      storeSettings.affiliateTags.amazonInTag ||
      storeSettings.affiliateTags.flipkartAffId;
    return storeDefault ? { ...currentArticle, affiliateTag: storeDefault } : currentArticle;
  }, [currentArticle, storeSettings.affiliateTags]);

  return (
    <div className="studio-shell min-h-screen bg-[#f8fafc] text-[#202124] flex flex-col">
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        accept=".html,.htm"
        className="hidden"
      />

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-[70] bg-[#202124] text-white px-4 py-2.5 rounded-lg shadow-lg flex items-center gap-2 text-sm font-medium"
        >
          <CheckCircle2 className="w-4 h-4 text-[#81c995] shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      <Header
        activeTab={activeTab}
        studioSubTab={studioSubTab}
        hubSubTab={hubSubTab}
        onOpenResearch={view=>{setHubSubTab(view);setActiveTab('ai')}}
        onOpenComposerTool={kind=>{setActiveTab('auto');setComposerTool(prev=>({kind,sequence:(prev?.sequence||0)+1}))}}
        onOpenStudio={view=>{setStudioSubTab(view);setActiveTab('studio')}}
        onOpenDrafts={() => setIsDraftsModalOpen(true)}
        draftCount={savedDrafts.length}
        onChangeTab={setActiveTab}
        onDownloadHtml={handleDownloadHtml}
        onOpenPublishModal={() => setIsExportModalOpen(true)}
      />

      <main id="studio-workspace" className="studio-main flex-1 w-full" tabIndex={-1}>
        <div className="workbench-context" aria-label="Current workspace" hidden={activeTab==='quick'}>
          <div><span>Workspace</span><span aria-hidden="true">/</span><strong>{activeTab==='quick'?'Create page':activeTab==='publish'?'Publishing Studio':activeTab==='auto'?'Write':activeTab==='editor'?'Editor':activeTab==='studio'?(studioSubTab==='seo'?'SEO & GEO':'Themes'):hubSubTab==='browser'?'Web sources':hubSubTab==='stores'?'Store products':hubSubTab==='skills'?'Writing skills':'AI & Research'}</strong></div>
          <div className="workbench-context-status">{currentArticle.sections.length? <span title={currentArticle.title}>{currentArticle.title||'Untitled draft'}</span>:<span>No article open</span>}<span className="workbench-context-badge">{savedDrafts.length} saved</span></div>
        </div>
        {saveFailed && <div role="alert" className="bg-amber-50 px-4 py-3 text-sm text-amber-900 text-center">
          Browser storage is unavailable, full, or contains unreadable data. Existing drafts have not been replaced. Download a backup before switching or closing. <button type="button" onClick={handleDownloadDraftBackup} className="ml-2 underline font-semibold">Download draft backup</button>
        </div>}
        {currentArticle.sections.length>0 && (activeTab==='editor'||(activeTab==='studio'&&studioSubTab==='seo')) && <section aria-label="Article review path" className="mx-4 sm:mx-6 mt-4 flex flex-wrap items-center gap-3 text-sm border border-[#e5e7eb] rounded-lg bg-white px-4 py-3">
          <span className="font-semibold">Review path</span><span className="text-xs text-[#5f6368]">Editor → SEO &amp; GEO → Media &amp; links → Export</span>
          <div className="ml-auto flex flex-wrap gap-2">
            {activeTab==='studio'?<button className="compose-secondary" onClick={()=>{setGuideStage('media');setEditorLayout('write');setActiveTab('editor')}}>Continue to links &amp; media</button>:guideStage==='media'||guideStage==='export'?<><button className="compose-secondary" onClick={()=>setIsAffiliateModalOpen(true)}>Review affiliate links</button><button className="compose-secondary" onClick={()=>{setGuideStage('export');setIsExportModalOpen(true)}}>Review export</button></>:<button className="compose-secondary" onClick={()=>{setGuideStage('seo');setStudioSubTab('seo');setActiveTab('studio')}}>Continue to SEO &amp; GEO</button>}
          </div></section>}
        <div hidden={activeTab!=='quick'}><QuickPage theme={activeTheme} themes={allThemes} aiConfig={aiConfig}
          onSettings={()=>{setHubSubTab('engine');setActiveTab('ai')}}
          onAdvanced={()=>{setBatchMode(false);setActiveTab('publish')}}
          onBatch={()=>{setBatchMode(true);setActiveTab('publish')}}
          onDrafts={()=>setIsDraftsModalOpen(true)}
          onSave={(article,openEditor=false)=>{const old=loadSavedDrafts().find(d=>d.id===article.id);const expected=quickSavedVersions.current.get(article.id);if(old&&(!expected||JSON.stringify(old.article)!==expected)){showToast('This draft changed in another workspace. Open the saved draft instead of overwriting it.');return false;}if(!saveDraft(currentArticleRef.current)||!saveDraft(article))return false;const persisted=loadSavedDrafts().find(d=>d.id===article.id);if(!persisted)return false;quickSavedVersions.current.set(article.id,JSON.stringify(persisted.article));setUndoStack([]);setCurrentArticle(article);setGuideStage('edit');if(openEditor)setActiveTab('editor');showToast('Page draft saved locally.');return true;}}/>
        </div>
        <div hidden={activeTab !== 'publish'}>
          <div hidden={!batchMode}><BatchPublishing theme={activeTheme} onBack={()=>setBatchMode(false)} onSave={articles=>{
            if(pendingBackgroundDrafts.current.length)throw Error('Back up and save pending drafts before adding a batch.');
            setSavedDrafts(appendBatchDrafts(articles,currentArticleRef.current));setSaveFailed(false);
          }}/></div><div hidden={batchMode}><div className="mx-4 sm:mx-6 mt-4"><button type="button" className="compose-secondary" onClick={()=>setBatchMode(true)}>Batch spreadsheet import</button></div>
          <PublishingStudio onWrite={()=>setActiveTab('auto')} onCreate={supplied=>{
            const article=applySiteProfile(supplied,activeTheme);
            // Explicit article metadata takes precedence over a theme default.
            if(supplied.author)article.author=supplied.author;
            if(supplied.canonicalBase)article.canonicalBase=supplied.canonicalBase;
            if(!saveDraft(currentArticleRef.current)||!saveDraft(article))return false;
            setUndoStack([]);setCurrentArticle(article);setGuideStage('edit');setActiveTab('editor');
            showToast('Page draft prepared. Review the article and export when ready.');
            return true;
          }}/></div>
        </div>
        <div hidden={activeTab !== 'auto'}>
          <AutoBlogStudio
            activeArticleId={currentArticle.id}
            mediaSearchState={candidatePlans[currentArticle.id]?.status}
            onSearchVisuals={()=>void requestMediaPlan(currentArticle)}
            currentDraft={currentArticle}
            composerTool={composerTool}
            prefillTopic={prefillTopic}
            onConsumePrefill={() => setPrefillTopic('')}
            aiConfig={aiConfig}
            writingSkills={allWritingSkills}
            activeSkillId={activeSkill.id}
            onSelectSkill={handleSelectSkill}
            storeSettings={storeSettings}
            pinnedProducts={pinnedProducts}
            onRemovePinnedProduct={(url) =>
              setPinnedProducts((prev) => prev.filter((p) => p.url !== url))
            }
            onClearPinnedProducts={() => {
              setPinnedProducts([]);
              showToast('Cleared pinned store products');
            }}
            pinnedPages={pinnedPages}
            onRemovePinnedPage={(url) => setPinnedPages((prev) => prev.filter((p) => p.url !== url))}
            onClearPinnedPages={() => {
              setPinnedPages([]);
              showToast('Cleared pinned web pages');
            }}
            onOpenEngineSettings={() => {
              setHubSubTab('engine');
              setActiveTab('ai');
            }}
            onOpenSkills={() => {
              setHubSubTab('skills');
              setActiveTab('ai');
            }}
            onOpenStores={() => {
              setHubSubTab('stores');
              setActiveTab('ai');
            }}
            onOpenWebBrowser={() => {
              setHubSubTab('browser');
              setActiveTab('ai');
            }}
            onArticleGenerated={(article, msg, openEditor=true) => {
              article=applySiteProfile({...article,canonicalBase:currentArticle.canonicalBase,heroLabel:currentArticle.heroLabel},activeTheme);
              // The editor may have changed since generation started.
              if (currentArticle !== currentArticleRef.current || activeTabRef.current!=='auto') {
                saveBackgroundArticle(article, 'Generated article available in Drafts');
                void requestMediaPlan(article);
                return;
              }
              if(!saveDraft(currentArticleRef.current)||!saveDraft(article)){
                saveBackgroundArticle(article,'Generated draft retained for backup; storage unavailable');
                return;
              }
              setUndoStack([]);
              setCurrentArticle(article);
              setGuideStage('edit');
              if(openEditor)setActiveTab('editor');
              showToast(msg);
              void requestMediaPlan(article);
            }}
            onOpenEditor={() => setActiveTab('editor')}
            onOpenSeoAudit={() => {
              setStudioSubTab('seo');
              setActiveTab('studio');
            }}
            onDownloadHtml={handleDownloadHtml}
            savedDraftsCount={savedDrafts.length}
            onOpenDrafts={() => setIsDraftsModalOpen(true)}
          />
        </div>

        <React.Suspense fallback={<p role="status" className="p-6">Loading workspace…</p>}>
        {activeTab === 'editor' && (
          <div className="studio-editor max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-4">
            {currentArticle.publicationOrigin==='supplied'&&<SuppliedNotesPanel key={currentArticle.id} article={currentArticle} onChange={fields=>handleUpdateArticle(fields)}/>}
            {/* Clean Unified Editor Toolbar */}
            <div className="studio-editor-toolbar bg-white border border-[#e5e7eb] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex items-center gap-2 text-sm">
                <span className="studio-editor-title font-semibold text-[#202124] truncate max-w-[200px] sm:max-w-xs">
                  {currentArticle.title || 'Untitled Draft'}
                </span>
                <span className="text-[#dadce0] hidden sm:inline">·</span>
                <span className="text-xs text-[#5f6368] font-mono tabular-nums hidden sm:inline">
                  {currentArticle.sections?.length || 0} blocks · {currentArticle.readTime || '5 min read'}
                </span>
                {lastSavedTime && (
                  <>
                    <span className="text-[#dadce0] hidden md:inline">·</span>
                    <span className="text-[11px] text-[#137333] font-medium font-mono tabular-nums hidden md:inline">
                      Saved {lastSavedTime}
                    </span>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={()=>{setStudioSubTab('themes');setActiveTab('studio')}} className="max-w-[160px] truncate h-8 px-3 border border-[#dadce0] rounded-lg text-xs text-[#174ea6] font-medium" title={'Site theme: '+activeTheme.name}>Site: {activeTheme.name}</button>
                {/* Split / Write / Preview Toggle */}
                <div className="inline-flex bg-[#f1f3f4] p-0.5 rounded-lg">
                  <button
                    type="button"
                    aria-pressed={editorLayout === 'split'}
                    onClick={() => setEditorLayout('split')}
                    className={`h-7 px-2.5 rounded-md text-xs font-medium flex items-center gap-1 transition-colors cursor-pointer ${
                      editorLayout === 'split'
                        ? 'bg-white text-[#202124] shadow-2xs font-semibold'
                        : 'text-[#5f6368] hover:text-[#202124]'
                    }`}
                  >
                    <Columns className="w-3.5 h-3.5" />
                    <span>Split view</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={editorLayout === 'write'}
                    onClick={() => setEditorLayout('write')}
                    className={`h-7 px-2.5 rounded-md text-xs font-medium flex items-center gap-1 transition-colors cursor-pointer ${
                      editorLayout === 'write'
                        ? 'bg-white text-[#202124] shadow-2xs font-semibold'
                        : 'text-[#5f6368] hover:text-[#202124]'
                    }`}
                  >
                    <FileEdit className="w-3.5 h-3.5" />
                    <span>Edit only</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={editorLayout === 'preview'}
                    onClick={() => setEditorLayout('preview')}
                    className={`h-7 px-2.5 rounded-md text-xs font-medium flex items-center gap-1 transition-colors cursor-pointer ${
                      editorLayout === 'preview'
                        ? 'bg-white text-[#202124] shadow-2xs font-semibold'
                        : 'text-[#5f6368] hover:text-[#202124]'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Preview</span>
                  </button>
                </div>

                <div className="h-5 w-px bg-[#e5e7eb] hidden xl:block" />

                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={undoStack.length === 0}
                  className="h-8 px-2.5 bg-white hover:bg-[#f8fafc] disabled:opacity-40 border border-[#dadce0] rounded-lg text-xs font-medium text-[#3c4043] flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                  title={undoStack.length > 0 ? `Undo last change (${undoStack.length})` : 'Nothing to undo'}
                >
                  <Undo2 className="w-3.5 h-3.5 text-[#5f6368]" />
                  <span>Undo</span>
                </button>
                <button type="button" onClick={() => { setStudioSubTab('seo'); setActiveTab('studio'); }} className="h-8 px-3 bg-white border border-[#dadce0] rounded-lg text-xs font-semibold text-[#174ea6] hover:bg-[#e8f0fe] transition-colors cursor-pointer">SEO review</button>
                <button
                  type="button"
                  onClick={() => setIsCreatePostModalOpen(true)}
                  className="h-8 px-2.5 bg-white hover:bg-[#f8fafc] border border-[#dadce0] rounded-lg text-xs font-medium text-[#3c4043] flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-[#5f6368]" />
                  <span>New</span>
                </button>
                <button type="button" aria-expanded={showEditorTools} aria-controls="editor-more-tools" onClick={() => setShowEditorTools(v => !v)} className="h-8 px-3 border border-[#dadce0] rounded-lg text-xs font-medium text-[#3c4043] hover:bg-[#f8fafc] transition-colors cursor-pointer">
                  {showEditorTools ? 'Hide tools' : isPolishingArticle ? 'More tools (working)' : 'More tools'}
                </button>
              </div>
              {showEditorTools && (
                <div id="editor-more-tools" className="w-full flex flex-wrap items-center gap-2 border-t border-[#e5e7eb] pt-3">
                  <span className="text-[11px] font-semibold text-[#5f6368]">Article tools</span>
                {currentArticle.publicationOrigin!=='supplied'&&<>
                <label className="compose-field"><span>Expand by</span><select aria-label="Expansion amount" value={expansionTarget} onChange={e=>setExpansionTarget(Number(e.target.value))} disabled={isExpandingArticle} className="compose-select"><option value={450}>A short section</option><option value={700}>Useful detail</option><option value={1100}>Deeper coverage</option></select></label>
                <button type="button" disabled={isExpandingArticle||isPolishingArticle} onClick={handleExpandArticle} className="h-9 px-3 bg-[#20534a] text-white rounded-lg text-xs font-semibold disabled:opacity-60">{isExpandingArticle?'Expanding article…':'Expand article'}</button>
                {/* 1-Click Polish Article with Active Writing Skill */}
                <button
                  type="button"
                  onClick={handlePolishArticleWithSkill}
                  disabled={isPolishingArticle}
                  className="h-8 px-3 bg-[#e8f0fe] hover:bg-[#d2e3fc] text-[#174ea6] rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                  title={`Humanize & polish draft using "${activeSkill.name}"`}
                >
                  {isPolishingArticle ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Wand2 className="w-3.5 h-3.5" />
                  )}
                  <span>{isPolishingArticle ? 'Polishing...' : `Polish · ${activeSkill.badge}`}</span>
                </button>

                </>}
                {/* Quick Store Product Import Button */}
                <button
                  type="button"
                  onClick={() => setShowQuickStoreBar((v) => !v)}
                  className={`h-8 px-2.5 border rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors ${
                    showQuickStoreBar
                      ? 'bg-[#e6f4ea] border-[#a8dab5] text-[#137333]'
                      : 'bg-white hover:bg-[#f8fafc] border-[#dadce0] text-[#3c4043]'
                  }`}
                  aria-expanded={showQuickStoreBar}
                  title="Paste an Amazon, Flipkart, or store URL to insert a product card"
                >
                  <ShoppingBag className="w-3.5 h-3.5 text-[#137333]" />
                  <span>+ Store Product</span>
                </button>

                {/* Inline Article Theme Switcher */}
                <div className="flex items-center gap-1.5 bg-[#f8fafc] border border-[#dadce0] rounded-lg px-2.5 h-8">
                  <Palette className="w-3.5 h-3.5 text-[#1a73e8] shrink-0" />
                  <select
                    aria-label="Active article theme"
                    value={activeTheme.id}
                    onChange={(e) => {
                      if (e.target.value === '__manage__') {
                        setStudioSubTab('themes');
                        setActiveTab('studio');
                      } else {
                        handleSelectTheme(e.target.value);
                      }
                    }}
                    className="bg-transparent text-xs font-medium text-[#202124] focus:outline-none cursor-pointer max-w-[140px]"
                  >
                    {allThemes.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                    <option value="__manage__">+ Manage Themes…</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setMediaTarget({ type: 'featured' });
                    setIsMediaStudioOpen(true);
                  }}
                  className="h-8 px-2.5 bg-white hover:bg-[#f8fafc] border border-[#dadce0] rounded-lg text-xs font-medium text-[#3c4043] flex items-center gap-1.5 cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-[#5f6368]" />
                  <span>Media</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsAffiliateModalOpen(true)}
                  className="h-8 px-2.5 bg-white hover:bg-[#f8fafc] border border-[#dadce0] rounded-lg text-xs font-medium text-[#3c4043] flex items-center gap-1.5 cursor-pointer"
                >
                  <Tag className="w-3.5 h-3.5 text-[#5f6368]" />
                  <span>Links</span>
                </button>
                <button
                  type="button"
                  onClick={handleImportHtmlClick}
                  className="h-8 px-2.5 bg-white hover:bg-[#f8fafc] border border-[#dadce0] rounded-lg text-xs font-medium text-[#3c4043] flex items-center gap-1.5 cursor-pointer"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-[#5f6368]" />
                  <span>Import</span>
                </button>
                </div>
              )}
            </div>

            {/* Quick Inline Amazon / Flipkart Product Importer Bar */}
            {showQuickStoreBar && (
              <form
                onSubmit={handleQuickExtractStoreUrl}
                className="bg-[#e6f4ea]/60 border border-[#a8dab5] rounded-xl px-4 py-3 flex flex-wrap items-center gap-2.5"
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#137333] shrink-0">
                  <Link2 className="w-4 h-4" />
                  <span>Paste Amazon, Flipkart, Best Buy or Store URL:</span>
                </div>
                <input
                  type="url"
                  value={quickStoreUrl}
                  onChange={(e) => setQuickStoreUrl(e.target.value)}
                  placeholder="https://www.amazon.in/dp/... or https://www.flipkart.com/..."
                  className="flex-1 min-w-[220px] h-9 px-3 bg-white border border-[#ceead6] focus:border-[#137333] rounded-lg text-xs font-mono text-[#202124] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!quickStoreUrl.trim() || isExtractingQuickUrl}
                  className="h-9 px-3.5 bg-[#137333] hover:bg-[#0d652d] disabled:opacity-50 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  {isExtractingQuickUrl ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Plus className="w-3.5 h-3.5" />
                  )}
                  <span>Insert Product Card</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHubSubTab('stores');
                    setActiveTab('ai');
                  }}
                  className="text-xs font-semibold text-[#137333] hover:underline cursor-pointer"
                >
                  Browse Stores →
                </button>
                <button
                  type="button"
                  onClick={() => setShowQuickStoreBar(false)}
                  className="p-1 text-[#5f6368] hover:text-[#202124] cursor-pointer"
                  aria-label="Close store bar"
                >
                  <X className="w-4 h-4" />
                </button>
              </form>
            )}

            {currentArticle.sections.length>0&&<div id="article-image-review" className="rounded-xl border bg-white px-4 py-3 text-sm flex flex-wrap items-center justify-between gap-2"><div><p className="font-semibold">Article images</p><p className="text-xs text-gray-600">{candidatePlans[currentArticle.id]?.status==='searching'?'Searching reusable visual sources…':currentArticle.mediaSearchSummary?currentArticle.mediaSearchSummary.status==='unavailable'?'Image search unavailable — retry when ready.':((currentArticle.pendingArticleMedia?.items.length||0)+(currentArticle.pendingSourceImage?1:0))+' awaiting approval · '+currentArticle.mediaSearchSummary.reviewable+' reviewable slots · '+currentArticle.mediaSearchSummary.unfilled+' without matches.':'No recorded image search yet. Search automatically using this article.'}</p></div><button disabled={candidatePlans[currentArticle.id]?.status==='searching'} type="button" onClick={()=>void requestMediaPlan(currentArticle)} className="rounded border px-3 py-2 text-xs">Search article images</button></div>}
            {sourcePreviewAllowed(currentArticle,currentArticle.pendingSourceImage)&&<PendingSourceImageReview lead={currentArticle.pendingSourceImage} onRemove={()=>replaceCurrentArticle(prev=>({...prev,pendingSourceImage:undefined,rejectedSourceImageUrls:[...(prev.rejectedSourceImageUrls||[]),prev.pendingSourceImage!.imageUrl].slice(-24)}))} onApprove={(author,permission,alt)=>{try{const active=currentArticleRef.current,lead=active.pendingSourceImage;if(!sourcePreviewAllowed(active,lead))throw Error('Source image changed. Refresh suggestions.');const credit=createManualMediaCredit(author,permission,lead.sourceUrl);replaceCurrentArticle(prev=>({...prev,pendingSourceImage:undefined,featuredImageUrl:lead.imageUrl,featuredImageAlt:alt.trim(),featuredImageCaption:'Source illustration — '+lead.title+' (visual subject reviewed by editor)',featuredImageCredit:credit}));showToast('Authorized source illustration added to HTML export');}catch(e:any){showToast(e?.message||'Could not approve image');}}}/>}
            {currentArticle.pendingArticleMedia&&<PendingMediaReview article={currentArticle} onApprove={(itemId)=>{try{const article=currentArticleRef.current;const result=approvePendingMedia(article,article.pendingArticleMedia!,itemId,true);replaceCurrentArticle(()=>({...result.article,pendingArticleMedia:result.pending,...(result.article.featuredImageUrl?{pendingSourceImage:undefined}:{})}));showToast('Reviewed image added with credit');}catch(e:any){showToast(e?.message||'Image review could not be saved');}}} onReject={(itemId)=>replaceCurrentArticle(article=>({...article,pendingArticleMedia:rejectPendingMedia(article.pendingArticleMedia!,itemId)}))}/>}
            {candidatePlans[currentArticle.id]&&<MediaCandidateReview key={currentArticle.id} article={currentArticle} state={candidatePlans[currentArticle.id]} onRefresh={()=>void requestMediaPlan(currentArticle)} onPreviewSource={lead=>{try{const active=currentArticleRef.current;const plan=candidatePlans[active.id]?.plan;if(!plan?.sourceLeads?.some(item=>item.imageUrl===lead.imageUrl&&item.sourceUrl===lead.sourceUrl)||!sourcePreviewAllowed(active,lead))throw Error('Source or draft changed; refresh image suggestions.');replaceCurrentArticle(prev=>({...prev,pendingSourceImage:lead}));showToast('Source image shown in draft preview only');}catch(e:any){showToast(e?.message||'Image could not be previewed');}}} onApply={(slot,url,approved)=>{try{const plan=candidatePlans[currentArticle.id]?.plan;if(!plan)return;const next=applyReviewedMedia(currentArticleRef.current,plan,slot,url,approved);replaceCurrentArticle(()=>next);showToast('Reviewed image added with credit');}catch(e:any){showToast(e?.message||'Image could not be added');}}}/>}
            {editorLayout === 'split' ? (
              <div className="studio-editor-panes grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-6 space-y-5">
                  <ArticleDetails
                    article={currentArticle}
                    onChange={(fields) => handleUpdateArticle(fields)}
                    onSuggestTitles={() => setIsAiModalOpen(true)}
                    onOpenFeaturedMedia={() => {
                      setMediaTarget({ type: 'featured' });
                      setIsMediaStudioOpen(true);
                    }}
                  />
                  <SectionEditor
                    sections={currentArticle.sections}
                    sources={currentArticle.sources}
                    onChange={handleUpdateSections}
                    onAiPolishSection={handleAiPolishSection}
                    onOpenMediaForSection={handleOpenMediaForSection}
                    activeSectionId={activeSectionId}
                    onSelectSection={(id) => setActiveSectionId(id)}
                  />
                </div>
                <div className="lg:col-span-6 sticky top-20">
                  <PreviewPanel
                    article={currentArticle}
                    activeTheme={activeTheme}
                    onOpenThemesStudio={() => {
                      setStudioSubTab('themes');
                      setActiveTab('studio');
                    }}
                    previewMode={previewMode}
                    setPreviewMode={setPreviewMode}
                    onApplyFix={(fields) => handleUpdateArticle(fields)}
                    activeSectionId={activeSectionId}
                    onSelectSection={(id) => setActiveSectionId(id)}
                  />
                </div>
              </div>
            ) : editorLayout === 'write' ? (
              <div className="max-w-4xl mx-auto space-y-5">
                <ArticleDetails
                  article={currentArticle}
                  onChange={(fields) => handleUpdateArticle(fields)}
                  onSuggestTitles={() => setIsAiModalOpen(true)}
                  onOpenFeaturedMedia={() => {
                    setMediaTarget({ type: 'featured' });
                    setIsMediaStudioOpen(true);
                  }}
                />
                <SectionEditor
                  sections={currentArticle.sections}
                    sources={currentArticle.sources}
                  onChange={handleUpdateSections}
                  onAiPolishSection={handleAiPolishSection}
                  onOpenMediaForSection={handleOpenMediaForSection}
                  activeSectionId={activeSectionId}
                  onSelectSection={(id) => setActiveSectionId(id)}
                />
              </div>
            ) : (
              <div className="max-w-5xl mx-auto">
                <PreviewPanel
                  article={currentArticle}
                  activeTheme={activeTheme}
                  onOpenThemesStudio={() => {
                    setStudioSubTab('themes');
                    setActiveTab('studio');
                  }}
                  previewMode={previewMode}
                  setPreviewMode={setPreviewMode}
                  onApplyFix={(fields) => handleUpdateArticle(fields)}
                  activeSectionId={activeSectionId}
                  onSelectSection={(id) => setActiveSectionId(id)}
                />
              </div>
            )}
          </div>
        )}

        {activeTab === 'studio' && (
          <div className="w-full">
            {studioSubTab === 'seo' ? (
              <SeoAuditWorkspace
                article={currentArticle}
                articleTheme={activeTheme}
                aiConfig={aiConfig}
                onUpdateArticle={handleUpdateArticle}
                onOpenReviewControl={target=>{
                  if(target==='themes'){setStudioSubTab('themes');setActiveTab('studio');return;}
                  setEditorLayout(target==='mobile'?'preview':'write');if(target==='mobile')setPreviewMode('mobile');setActiveTab('editor');
                  if(target==='media')setTimeout(()=>document.getElementById('article-image-review')?.scrollIntoView({block:'start'}),150);
                }}
                onAutoWriteTopic={(topic) => {
                  setPrefillTopic(topic);
                  setActiveTab('auto');
                }}
              />
            ) : (
              <ThemesStudio
                themes={allThemes}
                activeThemeId={activeTheme.id}
                currentArticle={currentArticle}
                aiConfig={aiConfig}
                onSelectTheme={handleSelectTheme}
                onSaveTheme={handleSaveTheme}
                onDeleteTheme={handleDeleteTheme}
                onImportTheme={handleImportTheme}
              />
            )}
          </div>
        )}

        {activeTab === 'ai' && (
          <LocalAiWebHub
            initialSubTab={hubSubTab}
            onSubTabChange={setHubSubTab}
            config={aiConfig}
            onChangeConfig={handleChangeAiConfig}
            writingSkills={allWritingSkills}
            activeSkillId={activeSkill.id}
            onSelectSkill={handleSelectSkill}
            onSaveSkill={handleSaveSkill}
            onDeleteSkill={handleDeleteSkill}
            storeSettings={storeSettings}
            onUpdateStoreSettings={handleUpdateStoreSettings}
            pinnedProducts={pinnedProducts}
            onTogglePinProduct={handleTogglePinProduct}
            onRemovePinnedProduct={(url) =>
              setPinnedProducts((prev) => prev.filter((p) => p.url !== url))
            }
            onInsertProductToEditor={handleInsertProductToEditor}
            pinnedPages={pinnedPages}
            onTogglePinPage={handleTogglePinPage}
            onRemovePinnedPage={(url) => setPinnedPages((prev) => prev.filter((p) => p.url !== url))}
            onClearPinnedPages={() => {
              setPinnedPages([]);
              showToast('Cleared pinned web pages');
            }}
            onSendToAutoWrite={(topicSuggestion) => {
              if (topicSuggestion && topicSuggestion.trim()) {
                setPrefillTopic(topicSuggestion.trim());
              }
              setActiveTab('auto');
            }}
          />
        )}
        </React.Suspense>
      </main>
      <React.Suspense fallback={<p role="status" className="p-6">Opening…</p>}>

      {isSmartSectionModalOpen && <SmartSectionEditorModal
        isOpen
        onClose={() => {
          setIsSmartSectionModalOpen(false);
          setSmartSectionTarget(null);
        }}
        section={smartSectionTarget?.section || null}
        sectionIndex={smartSectionTarget?.index ?? 0}
        article={currentArticle}
        aiConfig={aiConfig}
        activeSkill={activeSkill}
        onApplySection={(idx, updatedSection) => {
          const next = [...currentArticle.sections];
          next[idx] = updatedSection;
          handleUpdateSections(next);
          showToast(`Updated Section #${idx + 1}`);
        }}
      />}

      {isAiModalOpen && <AiAssistantModal
        isOpen
        onClose={() => setIsAiModalOpen(false)}
        currentArticle={currentArticle}
        aiConfig={aiConfig}
        onApplyArticle={(fields) => {
          handleUpdateArticle(fields);
          showToast('Updated article with AI suggestions');
        }}
        onAddSection={(newSection) => {
          handleUpdateSections([...currentArticle.sections, newSection]);
          showToast('Added AI block');
        }}
        targetSection={null}
        onUpdateSection={(idx, updated) => {
          const next = [...currentArticle.sections];
          next[idx] = { ...next[idx], ...updated };
          handleUpdateSections(next);
          showToast('Updated section');
        }}
      />}

      {isExportModalOpen && <ExportModal
        isOpen
        onClose={() => setIsExportModalOpen(false)}
        article={currentArticle}
        activeTheme={activeTheme}
        onDownloadStandaloneTool={handleDownloadStandaloneTool}
      />}

      {isMediaStudioOpen && <MediaStudioModal
        isOpen
        onClose={() => {
          setIsMediaStudioOpen(false);
          setMediaTarget({ type: 'featured' });
        }}
        onSelectImage={(imageUrl, altText, caption, credit) => {
          if (mediaTarget.type === 'section') {
            const nextSections = [...currentArticle.sections];
            const sec = nextSections[mediaTarget.index];
            if (sec) {
              if (mediaTarget.field === 'productImageUrl') {
                nextSections[mediaTarget.index] = { ...sec, productImageUrl: imageUrl,productImageCredit:credit };
              } else {
                nextSections[mediaTarget.index] = {
                  ...sec,
                  imageUrl,
                  imageAlt: altText || sec.imageAlt,
                  imageCaption: caption || sec.imageCaption,
                  imageCredit: credit,
                };
              }
              handleUpdateArticle({ sections: nextSections }, 'Updated block image');
            }
          } else {
            handleUpdateArticle({ featuredImageUrl: imageUrl, featuredImageAlt: altText, featuredImageCaption:undefined,pendingSourceImage:undefined, featuredImageCredit: credit }, 'Updated featured image');
          }
        }}
        allowLicensedSearch={true}
        currentArticleTitle={currentArticle.title}
        currentSectionTitle={mediaTarget.type === 'section' ? currentArticle.sections[mediaTarget.index]?.heading || currentArticle.sections[mediaTarget.index]?.productName || mediaTarget.label : undefined}
        targetProductName={mediaTarget.type === 'section' ? mediaTarget.label : undefined}
      />}

      </React.Suspense>
      <AffiliateLinkManagerModal
        isOpen={isAffiliateModalOpen}
        onClose={() => setIsAffiliateModalOpen(false)}
        article={syncedArticleForAffiliate}
        onUpdateArticle={(updates) => {
          handleUpdateArticle(updates, 'Updated affiliate links');
        }}
      />

      <DraftsLibraryModal
        isOpen={isDraftsModalOpen}
        onClose={() => setIsDraftsModalOpen(false)}
        drafts={savedDrafts}
        activeDraftId={currentArticle.id}
        onSelectDraft={handleSelectSavedDraft}
        onDuplicateDraft={handleDuplicateSavedDraft}
        onDeleteDraft={handleDeleteSavedDraft}
        onCreateNewPost={() => setIsCreatePostModalOpen(true)}
        onDownloadBackup={handleDownloadDraftBackup}
        onRestoreBackup={handleRestoreDraftBackup}
      />

      <CreateNewPostModal
        isOpen={isCreatePostModalOpen}
        onClose={() => setIsCreatePostModalOpen(false)}
        onCreateBlank={handleCreateBlankPost}
        onCreateFromFramework={handleCreateFromFramework}
        onLaunchSeoWizard={() => {
          setIsCreatePostModalOpen(false);
          setActiveTab('auto');
        }}
      />
    </div>
  );
}
