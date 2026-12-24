import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Cpu,
  Globe,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Loader2,
  Search,
  ExternalLink,
  Pin,
  PinOff,
  Sparkles,
  Trash2,
  KeyRound,
  Feather,
  Plus,
  ShoppingBag,
  Link2,
  Star,
  Edit3,
  Copy,
  Check,
  AlertCircle,
  Zap,
  Tag,
} from 'lucide-react';
import {
  type ClientAiConfig,
  type PinnedStoreProduct,
  type StoreRegion,
  type StoreResearchSettings,
  normalizeClientAiConfig, normalizeServerBaseUrl, sameRememberedGateway, waitForAiSettingsWrites,
} from '../utils/localAiConfig';
import {
  type WritingSkill,
  BUILTIN_WRITING_SKILLS,
} from '../utils/writingSkills';
import { handleImageFallbackError } from '../utils/imageDatabase';

export type { ClientAiConfig, PinnedStoreProduct };

export interface PinnedWebPage {
  title: string;
  url: string;
  domain: string;
  snippet: string;
  content: string;
  wordCount: number;
}

export type HubSubTab = 'engine' | 'skills' | 'stores' | 'browser';

interface LocalAiWebHubProps {
  initialSubTab?: HubSubTab;
  onSubTabChange?: (tab:HubSubTab)=>void;
  config: ClientAiConfig;
  onChangeConfig: (next: ClientAiConfig, silent?: boolean) => void;
  // Writing Skills
  writingSkills: WritingSkill[];
  activeSkillId: string;
  onSelectSkill: (id: string) => void;
  onSaveSkill: (skill: WritingSkill) => Promise<void>;
  onDeleteSkill: (id: string) => Promise<void>;
  // Online Stores & Pinned Products
  storeSettings: StoreResearchSettings;
  onUpdateStoreSettings: (next: StoreResearchSettings) => void;
  pinnedProducts: PinnedStoreProduct[];
  onTogglePinProduct: (product: PinnedStoreProduct) => void;
  onRemovePinnedProduct: (url: string) => void;
  onInsertProductToEditor: (product: PinnedStoreProduct) => void;
  // Web Research Browser
  pinnedPages: PinnedWebPage[];
  onTogglePinPage: (page: PinnedWebPage) => void;
  onRemovePinnedPage: (url: string) => void;
  onClearPinnedPages: () => void;
  onSendToAutoWrite: (topicSuggestion?: string) => void;
}

interface StoreMeta {
  id: string;
  name: string;
  domain: string;
  region: 'in' | 'us';
}

const DEFAULT_STORES: StoreMeta[] = [
  { id: 'amazon_in', name: 'Amazon.in', domain: 'amazon.in', region: 'in' },
  { id: 'flipkart', name: 'Flipkart', domain: 'flipkart.com', region: 'in' },
  { id: 'croma', name: 'Croma', domain: 'croma.com', region: 'in' },
  { id: 'reliancedigital', name: 'Reliance Digital', domain: 'reliancedigital.in', region: 'in' },
  { id: 'myntra', name: 'Myntra', domain: 'myntra.com', region: 'in' },
  { id: 'nykaa', name: 'Nykaa', domain: 'nykaa.com', region: 'in' },
  { id: 'amazon_com', name: 'Amazon.com', domain: 'amazon.com', region: 'us' },
  { id: 'bestbuy', name: 'Best Buy', domain: 'bestbuy.com', region: 'us' },
  { id: 'walmart', name: 'Walmart', domain: 'walmart.com', region: 'us' },
  { id: 'target', name: 'Target', domain: 'target.com', region: 'us' },
  { id: 'bhphoto', name: 'B&H Photo', domain: 'bhphotovideo.com', region: 'us' },
  { id: 'rei', name: 'REI', domain: 'rei.com', region: 'us' },
];

const isSafeHttpUrl = (url?: string): boolean => Boolean(url && /^https?:\/\//i.test(url.trim()));

export const LocalAiWebHub: React.FC<LocalAiWebHubProps> = ({
  initialSubTab = 'engine',
  onSubTabChange,
  config,
  onChangeConfig,
  writingSkills,
  activeSkillId,
  onSelectSkill,
  onSaveSkill,
  onDeleteSkill,
  storeSettings,
  onUpdateStoreSettings,
  pinnedProducts,
  onTogglePinProduct,
  onRemovePinnedProduct,
  onInsertProductToEditor,
  pinnedPages,
  onTogglePinPage,
  onRemovePinnedPage,
  onClearPinnedPages,
  onSendToAutoWrite,
}) => {
  const [subTab, setSubTab] = useState<HubSubTab>(initialSubTab);

  // Sync subTab when parent directs user to a specific sub-tab
  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  // =========================================================================
  // 2. WRITING SKILLS STATE
  // =========================================================================
  const [editingSkill, setEditingSkill] = useState<WritingSkill | null>(null);
  const [bannedInput, setBannedInput] = useState('');
  const [savingSkill, setSavingSkill] = useState(false);

  const activeSkill = useMemo(
    () => writingSkills.find((s) => s.id === activeSkillId) || BUILTIN_WRITING_SKILLS[0],
    [writingSkills, activeSkillId]
  );

  // AI Engine state - Custom AI connection test
  const [testingAi, setTestingAi] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; latencyMs: number; message: string } | null>(null);

  const configRef=useRef(config);configRef.current=config;
  const [credentialStatus,setCredentialStatus]=useState<{supported:boolean;hasSaved:boolean;endpoint?:string;model?:string;unreadable?:boolean}|null>(null);
  const [rememberKey,setRememberKey]=useState(false),[savingConnection,setSavingConnection]=useState(false),[connectionMessage,setConnectionMessage]=useState('');
  useEffect(()=>setRememberKey(false),[config.baseUrl,config.model]);
  useEffect(()=>{let alive=true;fetch('/api/ai/connection/status',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(data=>{if(alive&&data)setCredentialStatus(data)}).catch(()=>{});return()=>{alive=false;};},[]);
  const localScope=(()=>{try{return ['localhost','127.0.0.1','[::1]'].includes(new URL(config.baseUrl).hostname);}catch{return false;}})();
  const rememberedHere=sameRememberedGateway(config,credentialStatus);
  const rememberAllowed=!!credentialStatus?.supported&&localScope&&!!config.model.trim()&&config.apiKey!=='local'&&!!config.apiKey.trim();
  const saveConnection=async()=>{
    setSavingConnection(true);setConnectionMessage('');
    try{
      const {apiKey,...settings}=config;const saveKey=rememberKey&&rememberAllowed;
      await waitForAiSettingsWrites();
      if(configRef.current!==config)throw Error('Connection changed while saving. Save the current settings again.');
      const response=await fetch('/api/ai/connection/save',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({config:settings,remember:saveKey,...(saveKey?{apiKey}:{})})});
      const data=await response.json();if(data.status)setCredentialStatus(data.status);
      if(!response.ok||!data.success)throw Error(data.error||'Connection could not be saved.');
      if(data.remembered){if(configRef.current===config){onChangeConfig({...config,apiKey:'local'},true);setRememberKey(false);}setConnectionMessage(configRef.current===config?'Connection saved. The key is securely remembered for this exact endpoint and model.':'Previous connection saved; current edits were retained. Save again to remember the new connection.');}
      else setConnectionMessage('Connection settings saved. The session key is not written to browser storage or disk.');
    }catch(err:any){setConnectionMessage(err.message||'Could not save the connection.');}
    finally{setSavingConnection(false);}
  };
  const forgetConnection=async()=>{
    setSavingConnection(true);setConnectionMessage('');
    try{const response=await fetch('/api/ai/connection/forget',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({approve:true})});const data=await response.json();if(!response.ok)throw Error(data.error||'Could not remove key.');setCredentialStatus(data.status);if(configRef.current===config){onChangeConfig({...config,apiKey:'local'},true);setRememberKey(false);}setConnectionMessage('Remembered key removed; session key cleared. Any separately configured .env key remains available only for its endpoint.');}
    catch(err:any){setConnectionMessage(err.message||'Could not remove key.');}finally{setSavingConnection(false);}
  };
  const [discovering, setDiscovering] = useState(false);
  const [catalogue, setCatalogue] = useState<{ endpoint: string; models: string[]; message: string; ok: boolean } | null>(null);
  const handleDiscoverModels = async () => {
    const endpoint = config.baseUrl.trim();
    setDiscovering(true);
    setCatalogue(null);
    try {
      const res = await fetch('/api/ai/probe', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ baseUrl: endpoint,model:config.model, apiKey: config.apiKey === 'local' ? '' : config.apiKey }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok || !Array.isArray(data.models)) throw new Error(data?.error || 'Model discovery failed. Check that the studio and gateway are running.');
      setCatalogue({ endpoint, models: data.models, message: data.message, ok: true });
    } catch (err: any) {
      setCatalogue({ endpoint, models: [], message: err?.message || 'Unable to reach gateway.', ok: false });
    } finally { setDiscovering(false); }
  };
  const activeCatalogue = catalogue?.endpoint === config.baseUrl.trim() ? catalogue : null;

  const handleTestRoundTrip = async () => {
    const baseUrl = config.baseUrl?.trim();
    const model = config.model?.trim();
    const apiKey = config.apiKey === 'local' ? '' : config.apiKey;

    if (!baseUrl || !model) {
      setTestResult({ ok: false, latencyMs: 0, message: 'Please enter both Base URL and Model ID.' });
      return;
    }

    setTestingAi(true);
    setTestResult(null);
    const start = Date.now();

    try {
      const res = await fetch('/api/ai/test-connection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ baseUrl, model, apiKey }),
      });
      const data = await res.json();
      const latencyMs = Date.now() - start;

      if (!res.ok) {
        throw new Error(data?.error || `HTTP ${res.status}`);
      }

      setTestResult({ ok: true, latencyMs, message: data.message || data.reply || 'Connection successful!' });
    } catch (err: any) {
      setTestResult({ ok: false, latencyMs: Date.now() - start, message: err?.message || 'Connection failed' });
    } finally {
      setTestingAi(false);
    }
  };

  const openNewSkillEditor = (template?: WritingSkill) => {
    const draft: WritingSkill = template
      ? {
          ...template,
          id: `custom_${Date.now()}`,
          name: `${template.name} (Custom)`,
          badge: 'Custom',
          isBuiltIn: false,
        }
      : {
          id: `custom_${Date.now()}`,
          name: '',
          tagline: '',
          badge: 'Custom',
          isBuiltIn: false,
          targetAudience: '',
          voiceAndCadence: '',
          structuralPlaybook: '',
          evidenceRules: '',
          bannedPhrases: [],
          styleSample: '',
        };
    setEditingSkill(draft);
    setBannedInput((draft.bannedPhrases || []).join(', '));
  };

  const openEditExistingSkill = (skill: WritingSkill) => {
    setEditingSkill({ ...skill });
    setBannedInput((skill.bannedPhrases || []).join(', '));
  };

  const handleSaveEditingSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSkill || !editingSkill.name.trim()) return;
    setSavingSkill(true);
    try {
      const cleanBanned = bannedInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const saved: WritingSkill = {
        ...editingSkill,
        name: editingSkill.name.trim(),
        tagline: editingSkill.tagline.trim() || 'Custom editorial writing skill',
        badge: editingSkill.badge.trim() || 'Custom',
        bannedPhrases: cleanBanned,
        isBuiltIn: false,
      };
      await onSaveSkill(saved);
      setEditingSkill(null);
    } finally {
      setSavingSkill(false);
    }
  };

  // =========================================================================
  // 3. ONLINE STORES STATE (Amazon.in, Flipkart, Amazon.com, Best Buy, Walmart...)
  // =========================================================================
  const [storeQuery, setStoreQuery] = useState('');
  const [selectedStoreIds, setSelectedStoreIds] = useState<string[]>([]);
  const [storeSearching, setStoreSearching] = useState(false);
  const [storeError, setStoreError] = useState<string | null>(null);
  const [storeResults, setStoreResults] = useState<PinnedStoreProduct[]>([]);
  const [storesSearchedLabels, setStoresSearchedLabels] = useState<string[]>([]);

  const [directProductUrl, setDirectProductUrl] = useState('');
  const [extractingProduct, setExtractingProduct] = useState(false);
  const [showAffiliateSettings, setShowAffiliateSettings] = useState(false);

  const visibleStores = useMemo(() => {
    if (storeSettings.region === 'in') return DEFAULT_STORES.filter((s) => s.region === 'in');
    if (storeSettings.region === 'us') return DEFAULT_STORES.filter((s) => s.region === 'us');
    return DEFAULT_STORES;
  }, [storeSettings.region]);

  const toggleStoreFilter = (id: string) => {
    setSelectedStoreIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSearchStores = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const q = storeQuery.trim();
    if (!q || storeSearching) return;
    setStoreSearching(true);
    setStoreError(null);
    try {
      const res = await fetch('/api/stores/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: q,
          storeIds: selectedStoreIds,
          region: storeSettings.region,
          maxResults: 12,
          affiliateTags: storeSettings.affiliateTags,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Store search failed.');
      setStoreResults(Array.isArray(data?.report?.products) ? data.report.products : []);
      setStoresSearchedLabels(Array.isArray(data?.report?.storesSearched) ? data.report.storesSearched : []);
    } catch (err: any) {
      setStoreError(err?.message || 'Store search failed.');
    } finally {
      setStoreSearching(false);
    }
  };

  const handleExtractStoreUrl = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const u = directProductUrl.trim();
    if (!u || extractingProduct) return;
    setExtractingProduct(true);
    setStoreError(null);
    try {
      const res = await fetch('/api/stores/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: u,
          affiliateTags: storeSettings.affiliateTags,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Could not read product page.');
      if (data?.product) {
        const extracted: PinnedStoreProduct = data.product;
        setStoreResults((prev) => [extracted, ...prev.filter((p) => p.url !== extracted.url)]);
        setDirectProductUrl('');
      }
    } catch (err: any) {
      setStoreError(err?.message || 'Failed to extract product URL.');
    } finally {
      setExtractingProduct(false);
    }
  };

  const isProductPinned = (url: string) => pinnedProducts.some((p) => p.url === url);

  // =========================================================================
  // 4. WEB RESEARCH BROWSER STATE
  // =========================================================================
  const [browserMode, setBrowserMode] = useState<'agent' | 'search' | 'url'>('agent');
  const [browserInput, setBrowserInput] = useState('');
  const [isBrowsing, setIsBrowsing] = useState(false);
  const [browseError, setBrowseError] = useState<string | null>(null);
  const [browseLog, setBrowseLog] = useState<string[]>([]);
  const [browsedPages, setBrowsedPages] = useState<PinnedWebPage[]>([]);
  const [expandedPageUrl, setExpandedPageUrl] = useState<string | null>(null);

  const handleRunBrowser = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const input = browserInput.trim();
    if (!input || isBrowsing) return;
    setIsBrowsing(true);
    setBrowseError(null);
    try {
      if (browserMode === 'url') {
        const res = await fetch('/api/web/read-page', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: input }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not open that URL.');
        const page: PinnedWebPage = {
          title: data.page.title,
          url: data.page.url,
          domain: data.page.domain,
          snippet: data.page.snippet,
          content: data.page.content,
          wordCount: data.page.wordCount,
        };
        setBrowsedPages([page]);
        setBrowseLog([`Opened ${page.url} (${page.wordCount.toLocaleString()} words extracted)`]);
        setExpandedPageUrl(page.url);
      } else {
        const endpoint = browserMode === 'agent' ? '/api/web/agent-surf' : '/api/web/surf';
        const body =
          browserMode === 'agent'
            ? { topic: input, aiConfig: config }
            : { query: input, maxPages: 5 };
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Web research failed.');
        const report = data.report;
        setBrowseLog(Array.isArray(report?.browseLog) ? report.browseLog : []);
        const pages: PinnedWebPage[] = (report?.pages || []).map((p: any) => ({
          title: p.title,
          url: p.url,
          domain: p.domain,
          snippet: p.snippet,
          content: p.content,
          wordCount: p.wordCount,
        }));
        setBrowsedPages(pages);
        setExpandedPageUrl(pages[0]?.url || null);
      }
    } catch (err: any) {
      setBrowseError(err?.message || 'Web research failed.');
    } finally {
      setIsBrowsing(false);
    }
  };

  const isPagePinned = (url: string) => pinnedPages.some((p) => p.url === url);

  // =========================================================================
  // RENDER
  // =========================================================================
  const subTabs: Array<{
    id: HubSubTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string;
  }> = [
    { id: 'engine', label: 'AI Engine', icon: Cpu },
    { id: 'skills', label: 'Writing Skills', icon: Feather, badge: activeSkill.badge },
    {
      id: 'stores',
      label: 'Online Stores',
      icon: ShoppingBag,
      badge: pinnedProducts.length > 0 ? String(pinnedProducts.length) : undefined,
    },
    {
      id: 'browser',
      label: 'Web Research',
      icon: Globe,
      badge: pinnedPages.length > 0 ? String(pinnedPages.length) : undefined,
    },
  ];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Clean Page Header + 4-Tab Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#202124] tracking-tight">AI, Writing Skills &amp; Research</h1>
          <p className="text-sm text-[#5f6368] mt-0.5">
            Connect any Custom or Local AI, customize writing skills, and pull real products from Amazon, Flipkart &amp; the web.
          </p>
        </div>

        <div className="inline-flex bg-[#f1f3f4] p-1 rounded-xl self-start sm:self-auto overflow-x-auto max-w-full">
          {subTabs.map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {setSubTab(t.id);onSubTabChange?.(t.id)}}
                className={`h-9 px-3.5 rounded-lg text-xs sm:text-sm font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? 'bg-white text-[#1a73e8] shadow-2xs font-semibold' : 'text-[#5f6368] hover:text-[#202124]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{t.label}</span>
                {t.badge && (
                  <span className="text-[11px] font-mono text-[#174ea6] bg-[#e8f0fe] px-1.5 py-0.5 rounded">
                    {t.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* ================================================================= */}
      {/* TAB 1: AI ENGINE (Custom OpenAI-Compatible API Only)           */}
      {/* ================================================================= */}
      {subTab === 'engine' && (
        <div className="space-y-5">
          <div className="bg-white border border-[#e5e7eb] rounded-xl p-5 space-y-5">
            <div>
              <h2 className="text-base font-semibold text-[#202124]">Custom AI API</h2>
              <p className="text-xs text-[#5f6368] mt-0.5">
                Connect any OpenAI-compatible API (OpenRouter, Groq, OpenAI, local servers like Ollama/LM Studio via their OpenAI endpoints, etc.).
                The studio saves your endpoint and model. Leave the key blank to use a matching server key from .env.
              </p>
            </div>

            {/* Base URL */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#3c4043]">
                API Base URL
              </label>
              <input
                type="text" aria-label="API Base URL" disabled={savingConnection}
                key={config.baseUrl}
                defaultValue={config.baseUrl}
                onBlur={(e) => {
                  if (/freellmapi-|\bsk-[\w-]{15,}/i.test(e.target.value)) {
                    e.target.value = config.baseUrl;
                    setTestResult({ ok: false, latencyMs: 0, message: 'Put the key in the API Key field. The endpoint was left unchanged.' });
                    return;
                  }
                  if(!normalizeServerBaseUrl(e.target.value)){e.target.value=config.baseUrl;setTestResult({ok:false,latencyMs:0,message:'Use a valid HTTP(S) server URL without credentials, query or fragment. Existing connection retained.'});return;}
                  const next = normalizeClientAiConfig({ ...config, baseUrl: e.target.value });
                  e.target.value = next.baseUrl;
                  if (next.baseUrl !== config.baseUrl) {
                    onChangeConfig({ ...next, apiKey: 'local' }, true);
                    setTestResult(null);
                  }
                }}
                placeholder="https://openrouter.ai/api/v1 or http://localhost:11434/v1"
                className="w-full h-10 px-3 bg-white border border-[#dadce0] focus:border-[#1a73e8] rounded-lg text-sm font-mono text-[#202124] focus:outline-none"
              />
              <p className="text-[11px] text-[#5f6368]">
                OpenAI-compatible endpoint. Examples: OpenRouter: <code className="font-mono bg-[#f1f3f4] px-1 rounded">https://openrouter.ai/api/v1</code>,
                Ollama (OpenAI): <code className="font-mono bg-[#f1f3f4] px-1 rounded">http://localhost:11434/v1</code>,
                LM Studio: <code className="font-mono bg-[#f1f3f4] px-1 rounded">http://localhost:1234/v1</code>
              </p>
            </div>

            {/* Model ID */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#3c4043]">Model ID</label>
              <input
                type="text" disabled={savingConnection}
                key={config.model}
                defaultValue={config.model}
                aria-label="Model ID"
                list={activeCatalogue?.ok ? 'gateway-models' : undefined}
                onBlur={(e) => {
                  if (e.target.value.trim() === config.model) return;
                  onChangeConfig(normalizeClientAiConfig({ ...config, model: e.target.value }), true);
                  setTestResult(null);
                }}
                placeholder="e.g. google/gemini-2.5-flash, llama3.1:8b, gpt-4o-mini"
                className="w-full h-10 px-3 bg-white border border-[#dadce0] focus:border-[#1a73e8] rounded-lg text-sm font-mono text-[#202124] focus:outline-none"
              />
              {activeCatalogue?.ok && <><datalist id="gateway-models">{activeCatalogue.models.map(model => <option key={model} value={model} />)}</datalist><select disabled={savingConnection} aria-label="Choose discovered model" value={activeCatalogue.models.includes(config.model)?config.model:''} onChange={e=>{if(e.target.value)onChangeConfig(normalizeClientAiConfig({...config,model:e.target.value}),true);}} className="w-full h-9 px-3 rounded-lg border border-[#dadce0] text-sm bg-white"><option value="">Choose from discovered models…</option>{activeCatalogue.models.map(model=><option key={model} value={model}>{model}</option>)}</select></>}
              <p className="text-[11px] text-[#5f6368]">Catalogue availability does not establish whether a model is free. Choose your intended model.</p>
              {activeCatalogue?.ok && !activeCatalogue.models.includes(config.model) && <p className="text-xs text-amber-700">Configured model not listed. Verify the identifier.</p>}
            </div>

            {/* API Key */}
            <div className="space-y-1.5">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-[#3c4043]">
                <KeyRound className="w-3.5 h-3.5 text-[#5f6368]" />
                <span>
                  API Key{' '}
                  <span className="font-normal text-[#5f6368]">
                    (optional session override)
                  </span>
                </span>
              </label>
              <input
                type="password" aria-label="API Key" disabled={savingConnection}
                value={config.apiKey === 'local' ? '' : config.apiKey}
                onChange={(e) =>
                  onChangeConfig(
                    normalizeClientAiConfig({ ...config, apiKey: e.target.value.trim() || 'local' }),
                    true
                  )
                }
                placeholder="sk-... or your provider’s API key (leave blank for local servers without auth)"
                className="w-full h-10 px-3 bg-white border border-[#dadce0] focus:border-[#1a73e8] rounded-lg text-sm font-mono text-[#202124] focus:outline-none"
              />
              <p className="text-[11px] text-[#5f6368]">Leave blank to use a matching remembered key or the server’s scoped .env key. Session overrides clear on reload or when you change endpoints.</p>
            </div>

            <div className="rounded-lg border border-[#cdd4ca] bg-[#f8faf6] p-3 space-y-2">
              <p className="text-sm font-semibold text-[#183b37]">Save your connection</p>
              <p className="text-xs text-[#5f6368]">{rememberedHere?'A securely remembered key is available for this exact endpoint and model.':credentialStatus?.hasSaved?'A key is remembered for a different endpoint or model; it will not follow this connection.':credentialStatus?.supported?'Windows private key storage is available for a local loopback gateway.':'Secure key persistence is unavailable on this computer; use a session key.'}</p>
              {credentialStatus?.unreadable&&<p className="text-xs text-amber-800">The stored key could not be reopened. Enter the key again to remember it.</p>}
              <label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={rememberKey&&rememberAllowed} disabled={!rememberAllowed||savingConnection} onChange={e=>setRememberKey(e.target.checked)}/><span>Remember key securely on this Windows account (exact local endpoint and model only)</span></label>
              <div className="flex flex-wrap gap-2"><button type="button" disabled={savingConnection||testingAi||discovering} onClick={()=>void saveConnection()} className="h-10 px-4 rounded-lg text-sm bg-[#20534a] text-white font-semibold disabled:opacity-60">{savingConnection?'Saving…':'Save connection'}</button>{credentialStatus?.hasSaved&&<button type="button" disabled={savingConnection} onClick={()=>void forgetConnection()} className="h-10 px-3 border border-[#cdd4ca] rounded-lg text-xs text-[#7b302d]">Forget remembered key</button>}</div>
              <p className="text-xs text-[#5f6368]">Save does not send any model completion. Public or LAN gateways keep keys in session memory only.</p>
              {connectionMessage&&<p role="status" className="text-xs text-[#30473d]">{connectionMessage}</p>}
            </div>

            {/* Test Connection */}
            <div className="pt-2 border-t border-[#f1f3f4] flex flex-wrap items-center gap-2">
              <button type="button" onClick={handleDiscoverModels} disabled={discovering || testingAi || savingConnection} className="h-9 px-4 border border-[#dadce0] rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60">
                {discovering ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />} Discover models
              </button>
              <button
                type="button"
                onClick={handleTestRoundTrip}
                disabled={testingAi || discovering || savingConnection}
                className="h-9 px-4 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {testingAi ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
                <span>Test completion</span>
              </button>
            </div>

            <p className="text-[11px] text-[#5f6368]">Discover models checks the catalogue without generating text. Test completion sends a short request to the selected model using your API quota.</p>
            {activeCatalogue && <p role="status" className={activeCatalogue.ok ? 'text-xs text-[#137333]' : 'text-xs text-[#c5221f]'}>{activeCatalogue.message}</p>}
            {testResult && (
              <div
                className={`px-4 py-3 rounded-xl text-xs border flex items-start gap-2.5 ${
                  testResult.ok
                    ? 'bg-[#e6f4ea] border-[#a8dab5] text-[#137333]'
                    : 'bg-[#fce8e6] border-[#f6aea9] text-[#c5221f]'
                }`}
              >
                {testResult.ok ? <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" /> : <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />}
                <div className="min-w-0">
                  <p className="font-semibold">
                    {testResult.ok
                      ? `Connected successfully (${testResult.latencyMs}ms)`
                      : 'Connection Test Failed'}
                  </p>
                  <p className="mt-0.5 break-words">{testResult.message}</p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: WRITING SKILLS ENGINE                                      */}
      {/* ================================================================= */}
      {subTab === 'skills' && (
        <div className="space-y-5">
          <div className="bg-white border border-[#e5e7eb] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <Feather className="w-4 h-4 text-[#1a73e8]" />
                <h2 className="text-base font-semibold text-[#202124]">Writing Skills Library</h2>
              </div>
              <p className="text-xs text-[#5f6368] mt-0.5">
                Active skill (<strong className="text-[#202124]">{activeSkill.name}</strong>) shapes Auto-Write, Section Edits, and 1-Click Polish with human cadence and strict anti-cliché rules.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openNewSkillEditor()}
              className="h-9 px-4 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Create Custom Skill</span>
            </button>
          </div>

          {/* Skill Editor Drawer/Card */}
          {editingSkill && (
            <form
              onSubmit={handleSaveEditingSkill}
              className="bg-white border-2 border-[#1a73e8] rounded-xl p-5 space-y-4 shadow-xs"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#202124]">
                  {editingSkill.name ? `Edit Skill: ${editingSkill.name}` : 'Create Custom Writing Skill'}
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingSkill(null)}
                  className="text-xs font-medium text-[#5f6368] hover:text-[#202124] cursor-pointer"
                >
                  Cancel
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#3c4043] mb-1">Skill Name *</label>
                  <input
                    type="text"
                    required
                    value={editingSkill.name}
                    onChange={(e) => setEditingSkill({ ...editingSkill, name: e.target.value })}
                    placeholder="e.g. Indian Tech Reviewer"
                    className="w-full h-9 px-3 border border-[#dadce0] focus:border-[#1a73e8] focus:outline-none rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#3c4043] mb-1">Short Badge</label>
                  <input
                    type="text"
                    value={editingSkill.badge}
                    onChange={(e) => setEditingSkill({ ...editingSkill, badge: e.target.value })}
                    placeholder="e.g. Tech / India"
                    className="w-full h-9 px-3 border border-[#dadce0] focus:border-[#1a73e8] focus:outline-none rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#3c4043] mb-1">Tagline</label>
                  <input
                    type="text"
                    value={editingSkill.tagline}
                    onChange={(e) => setEditingSkill({ ...editingSkill, tagline: e.target.value })}
                    placeholder="Punchy, price-conscious hardware reviews"
                    className="w-full h-9 px-3 border border-[#dadce0] focus:border-[#1a73e8] focus:outline-none rounded-lg text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#3c4043] mb-1">Target Audience</label>
                <input
                  type="text"
                  value={editingSkill.targetAudience}
                  onChange={(e) => setEditingSkill({ ...editingSkill, targetAudience: e.target.value })}
                  placeholder="Who is reading and what do they care about?"
                  className="w-full h-9 px-3 border border-[#dadce0] focus:border-[#1a73e8] focus:outline-none rounded-lg text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#3c4043] mb-1">Voice &amp; Sentence Cadence</label>
                  <textarea
                    rows={3}
                    value={editingSkill.voiceAndCadence}
                    onChange={(e) => setEditingSkill({ ...editingSkill, voiceAndCadence: e.target.value })}
                    placeholder="Describe tone, rhythm, sentence length, and personality..."
                    className="w-full p-2.5 border border-[#dadce0] focus:border-[#1a73e8] focus:outline-none rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#3c4043] mb-1">Structural Playbook</label>
                  <textarea
                    rows={3}
                    value={editingSkill.structuralPlaybook}
                    onChange={(e) => setEditingSkill({ ...editingSkill, structuralPlaybook: e.target.value })}
                    placeholder="How openings, headings, comparisons, and verdicts should be structured..."
                    className="w-full p-2.5 border border-[#dadce0] focus:border-[#1a73e8] focus:outline-none rounded-lg text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#3c4043] mb-1">Evidence &amp; Honesty Rules</label>
                  <textarea
                    rows={2}
                    value={editingSkill.evidenceRules}
                    onChange={(e) => setEditingSkill({ ...editingSkill, evidenceRules: e.target.value })}
                    placeholder="Factuality rules, price accuracy, honest drawbacks..."
                    className="w-full p-2.5 border border-[#dadce0] focus:border-[#1a73e8] focus:outline-none rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#3c4043] mb-1">
                    Extra Banned Phrases (comma-separated)
                  </label>
                  <textarea
                    rows={2}
                    value={bannedInput}
                    onChange={(e) => setBannedInput(e.target.value)}
                    placeholder="bang for the buck, must-have, best-in-class"
                    className="w-full p-2.5 border border-[#dadce0] focus:border-[#1a73e8] focus:outline-none rounded-lg text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#3c4043] mb-1">
                  Sample Paragraph (Optional — shows the AI your exact prose style)
                </label>
                <textarea
                  rows={2}
                  value={editingSkill.styleSample || ''}
                  onChange={(e) => setEditingSkill({ ...editingSkill, styleSample: e.target.value })}
                  placeholder="Paste 2-3 sentences written in your ideal voice..."
                  className="w-full p-2.5 border border-[#dadce0] focus:border-[#1a73e8] focus:outline-none rounded-lg text-xs"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingSkill(null)}
                  className="h-9 px-3.5 bg-white border border-[#dadce0] rounded-lg text-xs font-medium text-[#3c4043] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingSkill || !editingSkill.name.trim()}
                  className="h-9 px-4 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {savingSkill ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  <span>Save &amp; Activate Skill</span>
                </button>
              </div>
            </form>
          )}

          {/* Skills Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {writingSkills.map((skill) => {
              const isActive = skill.id === activeSkill.id;
              return (
                <div
                  key={skill.id}
                  className={`bg-white rounded-xl p-5 border flex flex-col justify-between gap-4 transition-colors ${
                    isActive ? 'border-[#1a73e8] ring-1 ring-[#1a73e8]/20' : 'border-[#e5e7eb]'
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#1a73e8]">
                          {skill.badge}
                        </span>
                        <h3 className="text-base font-bold text-[#202124] mt-0.5">{skill.name}</h3>
                      </div>
                      {isActive && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#e6f4ea] text-[#137333] text-[11px] font-semibold shrink-0">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Active</span>
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#5f6368] leading-relaxed">{skill.tagline}</p>
                    <div className="text-xs text-[#3c4043] bg-[#f8fafc] border border-[#f1f3f4] rounded-lg p-3 space-y-1.5">
                      <p>
                        <strong className="text-[#202124]">Voice:</strong> {skill.voiceAndCadence.slice(0, 145)}
                        {skill.voiceAndCadence.length > 145 ? '…' : ''}
                      </p>
                      <p>
                        <strong className="text-[#202124]">Audience:</strong> {skill.targetAudience.slice(0, 110)}
                        {skill.targetAudience.length > 110 ? '…' : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#f1f3f4]">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openNewSkillEditor(skill)}
                        className="h-8 px-2.5 text-xs font-medium text-[#5f6368] hover:text-[#202124] hover:bg-[#f1f3f4] rounded-lg flex items-center gap-1 cursor-pointer"
                        title="Duplicate & customize this skill"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>Customize</span>
                      </button>
                      {!skill.isBuiltIn && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditExistingSkill(skill)}
                            className="h-8 px-2.5 text-xs font-medium text-[#5f6368] hover:text-[#202124] hover:bg-[#f1f3f4] rounded-lg flex items-center gap-1 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteSkill(skill.id)}
                            className="h-8 px-2 text-xs text-[#c5221f] hover:bg-[#fce8e6] rounded-lg cursor-pointer"
                            title="Delete custom skill"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectSkill(skill.id)}
                      className={`h-8 px-3.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                        isActive
                          ? 'bg-[#e8f0fe] text-[#174ea6]'
                          : 'bg-[#1a73e8] hover:bg-[#1557b0] text-white'
                      }`}
                    >
                      {isActive ? 'Using Skill' : 'Use Skill'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: ONLINE STORES (AMAZON, FLIPKART, BEST BUY, CROMA, WALMART) */}
      {/* ================================================================= */}
      {subTab === 'stores' && (
        <div className="space-y-5">
          {/* Store Search + Direct URL Extractor Card */}
          <div className="bg-white border border-[#e5e7eb] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[#202124]">Online Store Product Search &amp; Import</h2>
                <p className="text-xs text-[#5f6368] mt-0.5">
                  Search live listings across Amazon, Flipkart, Croma, Best Buy &amp; Walmart — or paste any product URL to pull price, rating &amp; link.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <div className="inline-flex bg-[#f1f3f4] p-0.5 rounded-lg">
                  {(
                    [
                      { id: 'all', label: 'All Stores' },
                      { id: 'in', label: 'India (Amazon.in & Flipkart)' },
                      { id: 'us', label: 'US / Global' },
                    ] as Array<{ id: StoreRegion; label: string }>
                  ).map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        onUpdateStoreSettings({ ...storeSettings, region: r.id });
                        setSelectedStoreIds([]);
                      }}
                      className={`h-8 px-2.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        storeSettings.region === r.id
                          ? 'bg-white text-[#1a73e8] shadow-2xs font-semibold'
                          : 'text-[#5f6368] hover:text-[#202124]'
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setShowAffiliateSettings((v) => !v)}
                  className="h-9 px-3 bg-white hover:bg-[#f8fafc] border border-[#dadce0] rounded-lg text-xs font-medium text-[#3c4043] flex items-center gap-1.5 cursor-pointer"
                >
                  <Tag className="w-3.5 h-3.5 text-[#1a73e8]" />
                  <span>Affiliate Tags</span>
                </button>
              </div>
            </div>

            {/* Store Filter Chips */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-[#5f6368] mr-1">Stores:</span>
              {visibleStores.map((st) => {
                const active = selectedStoreIds.includes(st.id);
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => toggleStoreFilter(st.id)}
                    className={`h-7 px-2.5 rounded-md text-xs font-medium border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#e8f0fe] border-[#1a73e8] text-[#174ea6] font-semibold'
                        : 'bg-[#f8fafc] border-[#e5e7eb] text-[#3c4043] hover:bg-[#f1f3f4]'
                    }`}
                  >
                    {st.name}
                  </button>
                );
              })}
              {selectedStoreIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedStoreIds([])}
                  className="text-xs text-[#1a73e8] hover:underline ml-1 cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>

            {/* Collapsible Affiliate Tags */}
            {showAffiliateSettings && (
              <div className="p-4 bg-[#f8fafc] border border-[#e5e7eb] rounded-xl grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#3c4043] mb-1">Amazon.in Associate Tag</label>
                  <input
                    type="text"
                    value={storeSettings.affiliateTags.amazonInTag || ''}
                    onChange={(e) =>
                      onUpdateStoreSettings({
                        ...storeSettings,
                        affiliateTags: { ...storeSettings.affiliateTags, amazonInTag: e.target.value },
                      })
                    }
                    placeholder="yourtag-21"
                    className="w-full h-9 px-3 bg-white border border-[#dadce0] rounded-lg text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#3c4043] mb-1">Amazon.com Associate Tag</label>
                  <input
                    type="text"
                    value={storeSettings.affiliateTags.amazonComTag || ''}
                    onChange={(e) =>
                      onUpdateStoreSettings({
                        ...storeSettings,
                        affiliateTags: { ...storeSettings.affiliateTags, amazonComTag: e.target.value },
                      })
                    }
                    placeholder="yourtag-20"
                    className="w-full h-9 px-3 bg-white border border-[#dadce0] rounded-lg text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#3c4043] mb-1">Flipkart Affiliate ID</label>
                  <input
                    type="text"
                    value={storeSettings.affiliateTags.flipkartAffId || ''}
                    onChange={(e) =>
                      onUpdateStoreSettings({
                        ...storeSettings,
                        affiliateTags: { ...storeSettings.affiliateTags, flipkartAffId: e.target.value },
                      })
                    }
                    placeholder="yourflipkartid"
                    className="w-full h-9 px-3 bg-white border border-[#dadce0] rounded-lg text-xs font-mono"
                  />
                </div>
              </div>
            )}

            {/* Search Bar + Direct Product URL Import */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <form onSubmit={handleSearchStores} className="md:col-span-7 flex gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#80868b] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={storeQuery}
                    onChange={(e) => setStoreQuery(e.target.value)}
                    placeholder="Search Amazon & Flipkart (e.g. Sony WH-1000XM5, mechanical keyboard)"
                    className="w-full h-10 pl-9 pr-3 bg-white border border-[#dadce0] focus:border-[#1a73e8] rounded-lg text-sm text-[#202124] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={!storeQuery.trim() || storeSearching}
                  className="h-10 px-4 bg-[#1a73e8] hover:bg-[#1557b0] disabled:bg-[#dadce0] text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  {storeSearching ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShoppingBag className="w-4 h-4" />}
                  <span>Search Stores</span>
                </button>
              </form>

              <form onSubmit={handleExtractStoreUrl} className="md:col-span-5 flex gap-2">
                <div className="relative flex-1">
                  <Link2 className="w-4 h-4 text-[#80868b] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="url"
                    value={directProductUrl}
                    onChange={(e) => setDirectProductUrl(e.target.value)}
                    placeholder="Paste Amazon / Flipkart URL..."
                    className="w-full h-10 pl-9 pr-3 bg-white border border-[#dadce0] focus:border-[#1a73e8] rounded-lg text-xs font-mono text-[#202124] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={!directProductUrl.trim() || extractingProduct}
                  className="h-10 px-3.5 bg-[#f8fafc] hover:bg-[#f1f3f4] border border-[#dadce0] rounded-lg text-xs font-semibold text-[#202124] flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
                >
                  {extractingProduct ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                  <span>Import URL</span>
                </button>
              </form>
            </div>

            {storeError && (
              <div className="px-3.5 py-2.5 bg-[#fce8e6] border border-[#f6aea9] rounded-lg text-xs text-[#c5221f] flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{storeError}</span>
              </div>
            )}
          </div>

          {/* Pinned Products Strip */}
          {pinnedProducts.length > 0 && (
            <div className="bg-[#e8f0fe]/60 border border-[#1a73e8]/30 rounded-xl p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#174ea6]">
                  <Pin className="w-3.5 h-3.5" />
                  <span>Pinned Store Products for Auto-Write ({pinnedProducts.length}/6)</span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onSendToAutoWrite(
                      pinnedProducts.length === 1
                        ? `${pinnedProducts[0].title} Review`
                        : `Best ${storeQuery || pinnedProducts[0].title.split(' ').slice(0, 3).join(' ')} Buying Guide`
                    )
                  }
                  className="h-8 px-3 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Write Article with Pinned Products</span>
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {pinnedProducts.map((p) => (
                  <span
                    key={p.url}
                    className="inline-flex items-center gap-2 px-2.5 py-1 bg-white border border-[#dadce0] rounded-lg text-xs text-[#202124] max-w-[280px]"
                  >
                    <span className="text-[10px] font-bold uppercase text-[#1a73e8] shrink-0">{p.storeName}</span>
                    <span className="truncate">{p.title}</span>
                    {p.price && <span className="font-mono font-semibold shrink-0">{p.price}</span>}
                    <button
                      type="button"
                      onClick={() => onRemovePinnedProduct(p.url)}
                      className="text-[#5f6368] hover:text-[#c5221f] cursor-pointer"
                      aria-label={`Unpin ${p.title}`}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Store Results Grid */}
          {storeResults.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-[#5f6368]">
                <span>
                  Found <strong className="text-[#202124]">{storeResults.length}</strong> live product listings
                  {storesSearchedLabels.length > 0 ? ` across ${storesSearchedLabels.join(', ')}` : ''}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {storeResults.map((prod) => {
                  const pinned = isProductPinned(prod.url);
                  return (
                    <div
                      key={prod.url}
                      className={`bg-white rounded-xl p-4 border flex flex-col justify-between gap-3 ${
                        pinned ? 'border-[#1a73e8] bg-[#e8f0fe]/15' : 'border-[#e5e7eb]'
                      }`}
                    >
                      <div className="flex gap-3">
                        {isSafeHttpUrl(prod.imageUrl) && (
                          <img
                            src={prod.imageUrl}
                            alt={prod.title}
                            referrerPolicy="no-referrer"
                            onError={handleImageFallbackError}
                            className="w-16 h-16 rounded-lg object-contain bg-[#f8fafc] border border-[#f1f3f4] shrink-0 p-1"
                          />
                        )}
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-[#1a73e8] uppercase tracking-wider">
                              {prod.storeName}
                            </span>
                            <div className="flex items-center gap-2 shrink-0">
                              {prod.rating && (
                                <span className="inline-flex items-center gap-0.5 text-xs font-mono text-[#b06000]">
                                  <Star className="w-3 h-3 fill-current" />
                                  {prod.rating}
                                </span>
                              )}
                              {prod.price && (
                                <span className="text-sm font-bold font-mono tabular-nums text-[#202124]">
                                  {prod.price}
                                </span>
                              )}
                            </div>
                          </div>
                          <h4 className="text-sm font-semibold text-[#202124] leading-snug line-clamp-2">
                            {prod.title}
                          </h4>
                          {prod.snippet && (
                            <p className="text-xs text-[#5f6368] line-clamp-2 leading-relaxed">{prod.snippet}</p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#f1f3f4]">
                        {isSafeHttpUrl(prod.affiliateUrl || prod.url) && (
                          <a
                            href={prod.affiliateUrl || prod.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#1a73e8] hover:underline"
                          >
                            <span>View on {prod.storeName}</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onInsertProductToEditor(prod)}
                            className="h-8 px-2.5 bg-white hover:bg-[#f8fafc] border border-[#dadce0] rounded-lg text-xs font-medium text-[#3c4043] cursor-pointer"
                          >
                            + Editor
                          </button>
                          <button
                            type="button"
                            onClick={() => onTogglePinProduct(prod)}
                            className={`h-8 px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                              pinned
                                ? 'bg-[#1a73e8] text-white'
                                : 'bg-[#f8fafc] hover:bg-[#e8f0fe] text-[#174ea6] border border-[#dadce0]'
                            }`}
                          >
                            {pinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                            <span>{pinned ? 'Pinned' : 'Pin'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 4: WEB RESEARCH BROWSER                                       */}
      {/* ================================================================= */}
      {subTab === 'browser' && (
        <div className="space-y-5">
          <div className="bg-white border border-[#e5e7eb] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[#202124]">Live Web Research Browser</h2>
                <p className="text-xs text-[#5f6368] mt-0.5">
                  Search the live web or read any public webpage, then pin verified pages straight into your AI’s Auto-Write context.
                </p>
              </div>
              <div className="inline-flex bg-[#f1f3f4] p-0.5 rounded-lg">
                {(
                  [
                    { id: 'agent', label: 'AI Research' },
                    { id: 'search', label: 'Web Search' },
                    { id: 'url', label: 'Read URL' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setBrowserMode(m.id)}
                    className={`h-8 px-3 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      browserMode === m.id
                        ? 'bg-white text-[#1a73e8] shadow-2xs font-semibold'
                        : 'text-[#5f6368] hover:text-[#202124]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={handleRunBrowser} className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#80868b] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={browserInput}
                  onChange={(e) => setBrowserInput(e.target.value)}
                  placeholder={
                    browserMode === 'url'
                      ? 'https://example.com/article-to-read'
                      : 'Enter any topic or question to research on the live web...'
                  }
                  className="w-full h-10 pl-9 pr-3 bg-white border border-[#dadce0] focus:border-[#1a73e8] rounded-lg text-sm text-[#202124] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={!browserInput.trim() || isBrowsing}
                className="h-10 px-4 bg-[#1a73e8] hover:bg-[#1557b0] disabled:bg-[#dadce0] text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                {isBrowsing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Globe className="w-4 h-4" />}
                <span>{browserMode === 'url' ? 'Read Page' : 'Surf Web'}</span>
              </button>
            </form>

            {browseError && (
              <div className="px-3.5 py-2.5 bg-[#fce8e6] border border-[#f6aea9] rounded-lg text-xs text-[#c5221f] flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{browseError}</span>
              </div>
            )}

            {browseLog.length > 0 && (
              <ul className="text-xs text-[#5f6368] bg-[#f8fafc] border border-[#e5e7eb] rounded-lg px-3.5 py-2.5 space-y-1">
                {browseLog.slice(0, 6).map((line, idx) => (
                  <li key={idx} className="truncate">
                    • {line}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Pinned Web Pages Bar */}
          {pinnedPages.length > 0 && (
            <div className="bg-[#e8f0fe]/60 border border-[#1a73e8]/30 rounded-xl p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#174ea6]">
                  <Pin className="w-3.5 h-3.5" />
                  <span>Pinned Research Pages ({pinnedPages.length}/5)</span>
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClearPinnedPages}
                    className="text-xs text-[#5f6368] hover:text-[#202124] cursor-pointer"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => onSendToAutoWrite(browserInput || pinnedPages[0]?.title)}
                    className="h-8 px-3 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Write Article from Pinned</span>
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {pinnedPages.map((p) => (
                  <span
                    key={p.url}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-[#dadce0] rounded-lg text-xs text-[#202124] max-w-[260px]"
                  >
                    <span className="truncate">{p.title || p.domain}</span>
                    <button
                      type="button"
                      onClick={() => onRemovePinnedPage(p.url)}
                      className="text-[#5f6368] hover:text-[#c5221f] cursor-pointer"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Browsed Pages List */}
          {browsedPages.length > 0 && (
            <div className="space-y-3">
              {browsedPages.map((page) => {
                const pinned = isPagePinned(page.url);
                const expanded = expandedPageUrl === page.url;
                return (
                  <div
                    key={page.url}
                    className={`bg-white border rounded-xl p-4 space-y-2.5 ${
                      pinned ? 'border-[#1a73e8]' : 'border-[#e5e7eb]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs text-[#5f6368]">
                          <span className="font-mono">{page.domain}</span>
                          <span>·</span>
                          <span className="font-mono tabular-nums">{page.wordCount.toLocaleString()} words</span>
                        </div>
                        <h4 className="text-sm font-semibold text-[#202124] mt-0.5">{page.title}</h4>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {isSafeHttpUrl(page.url) && (
                          <a
                            href={page.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="h-8 px-2.5 bg-white hover:bg-[#f8fafc] border border-[#dadce0] rounded-lg text-xs font-medium text-[#3c4043] flex items-center gap-1"
                          >
                            <span>Open</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => onTogglePinPage(page)}
                          className={`h-8 px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                            pinned
                              ? 'bg-[#1a73e8] text-white'
                              : 'bg-[#f8fafc] hover:bg-[#e8f0fe] text-[#174ea6] border border-[#dadce0]'
                          }`}
                        >
                          {pinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                          <span>{pinned ? 'Pinned' : 'Pin'}</span>
                        </button>
                      </div>
                    </div>

                    {page.snippet && <p className="text-xs text-[#5f6368] leading-relaxed">{page.snippet}</p>}

                    {page.content && (
                      <div>
                        <button
                          type="button"
                          onClick={() => setExpandedPageUrl(expanded ? null : page.url)}
                          className="text-xs font-medium text-[#1a73e8] hover:underline cursor-pointer"
                        >
                          {expanded ? 'Hide extracted text' : 'Preview extracted text'}
                        </button>
                        {expanded && (
                          <div className="mt-2 p-3 bg-[#f8fafc] border border-[#e5e7eb] rounded-lg text-xs text-[#3c4043] leading-relaxed max-h-52 overflow-y-auto whitespace-pre-wrap">
                            {page.content.slice(0, 2600)}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
