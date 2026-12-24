/**
 * Simplified AI connector configuration for Custom OpenAI-compatible APIs only.
 * Stored settings exclude API keys. Only active AI requests use the session key.
 */

export type AiProviderMode = 'custom';
export type LocalServerPreset = 'custom';

export interface ClientAiConfig {
  providerMode: AiProviderMode;
  preset: LocalServerPreset;
  baseUrl: string;
  model: string;
  apiKey: string;
  temperature: number;
  maxTokens: number;
  customSystemPrompt?: string;
}

export interface DetectedPcServer {
  preset: LocalServerPreset;
  provider: 'custom_local';
  label: string;
  baseUrl: string;
  apiBaseUrl: string;
  models: string[];
  activeModel: string;
  via: 'proxy' | 'direct';
}

export interface PresetDescriptor {
  label: string;
  category: 'cloud';
  defaultUrl: string;
  defaultModel: string;
  needsApiKey: boolean;
  hint: string;
}

export const LOCAL_AI_PRESETS: Record<LocalServerPreset, PresetDescriptor> = {
  custom: {
    label: 'Custom AI',
    category: 'cloud',
    defaultUrl: 'http://127.0.0.1:8000/v1',
    defaultModel: '',
    needsApiKey: false,
    hint: 'Any LAN IP or HTTPS OpenAI-compatible endpoint. Enter URL (e.g. http://10.x.x.x:8080/v1 or https://api.example.com/v1).',
  },
};

export function isCloudPreset(preset: LocalServerPreset): boolean {
  return LOCAL_AI_PRESETS[preset]?.category === 'cloud';
}

const STORAGE_KEY = 'ff_studio_local_ai_v2';
const STORE_SETTINGS_KEY = 'ff_studio_store_settings_v1';

type Listener = (cfg: ClientAiConfig) => void;
const listeners = new Set<Listener>();

export function normalizeServerBaseUrl(rawUrl: string): string {
  let clean = String(rawUrl || '').trim();
  if (!clean || /freellmapi-|\bsk-[\w-]{15,}/i.test(clean)) return '';
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(clean)) {
    const looksLocal = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.|\[::1\])/i.test(clean);
    clean = `${looksLocal ? 'http' : 'https'}://${clean}`;
  }
  // Settings are persisted; never store embedded credentials, tokens, fragments or unsupported schemes.
  try {
    const parsed=new URL(clean);
    if(!['http:','https:'].includes(parsed.protocol)||parsed.username||parsed.password||parsed.search||parsed.hash)return '';
    clean=parsed.origin+parsed.pathname.replace(/\/+$/,'');
  } catch {return '';}

  // For standard local servers strip trailing /v1 for clean display; keep full path for cloud APIs
  if (/^http:\/\/(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.)/i.test(clean)) {
    return clean.replace(/\/v1$/i, '');
  }
  return clean;
}

export function ensureV1Endpoint(rawUrl: string): string {
  const clean = normalizeServerBaseUrl(rawUrl);
  if (!clean) return '';
  try {
    const u = new URL(clean);
    const p = u.pathname.replace(/\/+$/, '');
    if (!p || p === '/') return `${u.origin}/v1`;
    // Already has a path, keep it (for /api/v1 or custom paths)
    return `${u.origin}${p}`;
  } catch (error) {
    console.error('Error in normalizeServerBaseUrl:', error);
    return clean.endsWith('/v1') ? clean : `${clean}/v1`;
  }
}

const VALID_PRESETS: LocalServerPreset[] = ['custom'];

export function normalizeClientAiConfig(raw?: Partial<ClientAiConfig> | null): ClientAiConfig {
  const preset: LocalServerPreset = 'custom';

  const baseUrl = normalizeServerBaseUrl(raw?.baseUrl || LOCAL_AI_PRESETS.custom.defaultUrl) || LOCAL_AI_PRESETS.custom.defaultUrl;
  const model = String(raw?.model ?? '').trim();

  const providerMode: AiProviderMode = 'custom';

  const temperature =
    typeof raw?.temperature === 'number' && Number.isFinite(raw.temperature)
      ? Math.max(0, Math.min(1.5, raw.temperature))
      : 0.35;

  const maxTokens =
    typeof raw?.maxTokens === 'number' && Number.isFinite(raw.maxTokens)
      ? Math.max(512, Math.min(16384, raw.maxTokens))
      : 4096;

  return {
    providerMode,
    preset,
    baseUrl,
    model,
    apiKey: typeof raw?.apiKey === 'string' && raw.apiKey.trim() ? raw.apiKey.trim() : 'local',
    temperature,
    maxTokens,
    customSystemPrompt: typeof raw?.customSystemPrompt === 'string' ? raw.customSystemPrompt : '',
  };
}

export const DEFAULT_LOCAL_AI_CONFIG: ClientAiConfig = normalizeClientAiConfig({
  providerMode: 'custom',
  preset: 'custom',
  baseUrl: 'http://127.0.0.1:8000',
  model: '',
  apiKey: 'local',
  temperature: 0.35,
  maxTokens: 4096,
  customSystemPrompt: '',
});

export function hasSavedLocalAiConfig(): boolean {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return typeof parsed?.baseUrl === 'string' && Boolean(normalizeServerBaseUrl(parsed.baseUrl)) && typeof parsed?.model === 'string';
  } catch { return false; }
}

export function loadLocalAiConfig(): ClientAiConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_LOCAL_AI_CONFIG };
    const parsed = JSON.parse(raw) as Partial<ClientAiConfig>;
    if (parsed.baseUrl && !normalizeServerBaseUrl(parsed.baseUrl)) {
      localStorage.removeItem(STORAGE_KEY);
      return { ...DEFAULT_LOCAL_AI_CONFIG };
    }
    const clean = normalizeClientAiConfig({ ...parsed, apiKey: 'local' });
    if (parsed.apiKey) {
      const { apiKey, ...settings } = clean;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    }
    return clean;
  } catch (error) {
    console.error('Error loading local AI config:', error);
    return { ...DEFAULT_LOCAL_AI_CONFIG };
  }
}

let pendingSettingsWrite: Promise<void> | null = null;
/** Explicit Save waits for earlier automatic nonsecret writes so stale settings cannot win. */
export async function waitForAiSettingsWrites():Promise<void>{
  while(pendingSettingsWrite) await pendingSettingsWrite;
}
export function sameRememberedGateway(config:Pick<ClientAiConfig,'baseUrl'|'model'>,status?:{hasSaved:boolean;endpoint?:string;model?:string}|null):boolean{
 return Boolean(status?.hasSaved&&ensureV1Endpoint(config.baseUrl)===status.endpoint&&config.model.trim()===status.model);
}
export function saveLocalAiConfig(next: Partial<ClientAiConfig>, syncDisk = true): ClientAiConfig {
  const normalized = normalizeClientAiConfig(next);
  const { apiKey, ...settings } = normalized;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch (error) {
    console.error('Error saving local AI config:', error);
  }
  listeners.forEach((fn) => fn(normalized));

  if (syncDisk && typeof fetch === 'function') {
    const send=()=>fetch('/api/ai/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ config: settings }),
      signal:AbortSignal.timeout(10000),
    }).then(()=>{},()=>{});
    const queued=pendingSettingsWrite?pendingSettingsWrite.then(send):send();
    pendingSettingsWrite=queued;
    void queued.finally(()=>{if(pendingSettingsWrite===queued)pendingSettingsWrite=null;});
  }

  return normalized;
}

export async function loadDiskAiConfigIfAvailable(): Promise<{
  config: ClientAiConfig | null;
  machineLanIps: string[];
}> {
  try {
    const res = await fetch('/api/ai/config');
    if (!res.ok) return { config: null, machineLanIps: [] };
    const data = await res.json();
    const machineLanIps: string[] = Array.isArray(data?.machineLanIps) ? data.machineLanIps : [];
    if (data?.config && typeof data.config === 'object') {
      return { config: normalizeClientAiConfig({ ...data.config, apiKey: 'local' }), machineLanIps };
    }
    return { config: null, machineLanIps: [] };
  } catch (error) {
    console.error('Error loading disk AI config:', error);
    return { config: null, machineLanIps: [] };
  }
}

export function subscribeLocalAiConfig(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function formatActiveAiLabel(cfg: ClientAiConfig): string {
  const presetLabel = LOCAL_AI_PRESETS[cfg.preset]?.label ?? 'Custom AI';
  const cleanModel = cfg.model ? cfg.model.split(/[\/]/).pop()?.slice(0, 22) : '';
  return `Custom AI · ${cleanModel || 'Chat'}`;
}

/**
 * Converts ClientAiConfig into the exact payload accepted by all /api/* routes.
 */
export function toServerAiPayload(cfg: ClientAiConfig) {
  const normalized = normalizeClientAiConfig(cfg);
  return {
    providerMode: normalized.providerMode,
    preset: normalized.preset,
    baseUrl: normalized.baseUrl,
    model: normalized.model,
    apiKey: normalized.apiKey,
    temperature: normalized.temperature,
    maxTokens: normalized.maxTokens,
    customSystemPrompt: normalized.customSystemPrompt || '',
  };
}

// =========================================================================
// ONLINE STORE RESEARCH & AFFILIATE TAG PREFERENCES (Amazon, Flipkart, etc.)
// =========================================================================

export type StoreRegion = 'all' | 'in' | 'us';

export interface AffiliateStoreTags {
  amazonInTag?: string;
  amazonComTag?: string;
  flipkartAffId?: string;
}

export interface PinnedStoreProduct {
  id: string;
  storeId: string;
  storeName: string;
  storeDomain: string;
  title: string;
  url: string;
  affiliateUrl: string;
  price?: string;
  currency?: string;
  rating?: string;
  reviewCount?: string;
  brand?: string;
  imageUrl?: string;
  snippet: string;
  availability?: string;
}

export interface StoreResearchSettings {
  region: StoreRegion;
  enableAutoStoreResearch: boolean;
  affiliateTags: AffiliateStoreTags;
}

export const DEFAULT_STORE_SETTINGS: StoreResearchSettings = {
  region: 'all',
  enableAutoStoreResearch: true,
  affiliateTags: {
    amazonInTag: '',
    amazonComTag: '',
    flipkartAffId: '',
  },
};

export function loadStoreSettings(): StoreResearchSettings {
  try {
    const raw = localStorage.getItem(STORE_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_STORE_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<StoreResearchSettings>;
    return {
      region: parsed.region === 'in' || parsed.region === 'us' || parsed.region === 'all' ? parsed.region : 'all',
      enableAutoStoreResearch: parsed.enableAutoStoreResearch !== false,
      affiliateTags: {
        amazonInTag: String(parsed.affiliateTags?.amazonInTag || '').trim(),
        amazonComTag: String(parsed.affiliateTags?.amazonComTag || '').trim(),
        flipkartAffId: String(parsed.affiliateTags?.flipkartAffId || '').trim(),
      },
    };
  } catch (error) {
    console.error('Error loading store settings:', error);
    return { ...DEFAULT_STORE_SETTINGS };
  }
}

export function saveStoreSettings(next: StoreResearchSettings): StoreResearchSettings {
  const clean: StoreResearchSettings = {
    region: next.region === 'in' || next.region === 'us' ? next.region : 'all',
    enableAutoStoreResearch: Boolean(next.enableAutoStoreResearch),
    affiliateTags: {
      amazonInTag: String(next.affiliateTags?.amazonInTag || '').trim(),
      amazonComTag: String(next.affiliateTags?.amazonComTag || '').trim(),
      flipkartAffId: String(next.affiliateTags?.flipkartAffId || '').trim(),
    },
  };
  try {
    localStorage.setItem(STORE_SETTINGS_KEY, JSON.stringify(clean));
  } catch (error) {
    console.error('Error saving store settings:', error);
  }
  return clean;
}
