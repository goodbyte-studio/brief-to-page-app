import os from 'node:os';
import { endpointApiKey, requestCompletion } from './aiTransport';
import { jsonrepair } from 'jsonrepair';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { validateCustomAiEndpointUrl } from './urlSafety';
import { isTransientAiError, sanitizeError } from '../utils/aiSafety';

export type AiProviderKind = 'gemini' | 'custom_local';
export type AiProviderMode = 'custom' | 'gemini';
export type LocalServerPreset = 'custom';

export interface AiRequestOverrides {
  signal?: AbortSignal;
  retryTransient?:boolean;
  provider?: AiProviderKind;
  providerMode?: AiProviderMode;
  baseUrl?: string;
  model?: string;
  apiKey?: string;
  temperature?: number;
  maxTokens?: number;
  customSystemPrompt?: string;
}

export interface AiGenerationResult {
  truncated?: boolean;
  text: string;
  providerUsed: 'gemini' | 'custom_local';
  modelUsed: string;
  sources: Array<{ title: string; uri: string }>;
}

export interface LocalRuntimeModelInfo {
  id: string;
  sizeLabel?: string;
  family?: string;
}

export interface LocalRuntimeStatus {
  reachable: boolean;
  baseUrl: string;
  models: string[];
  modelDetails: LocalRuntimeModelInfo[];
  activeModel: string;
  error?: string;
  latencyMs?: number;
}

export interface DiscoveredLocalServer {
  preset: LocalServerPreset;
  provider: 'custom_local';
  label: string;
  baseUrl: string;
  apiBaseUrl: string;
  models: string[];
  activeModel: string;
  via: 'proxy';
  latencyMs: number;
}

export type LmStudioStatus = LocalRuntimeStatus;

const DEFAULT_CUSTOM_AI_URL = 'http://127.0.0.1:8000/v1';

function stripLeadingReasoning(text: string): string {
  // Some endpoints HTML-escape the tags. Leave quoted examples inside the answer alone.
  return text.trim().replace(/^(?:(?:<think>|&lt;think&gt;)[\s\S]*?(?:<\/think>|&lt;\/think&gt;)\s*)+/i, '');
}

/**
 * Cleans LLM JSON outputs, including stripping DeepSeek/Qwen `<think>...</think>` blocks,
 * markdown fences, and minor trailing commas common in local 7B/8B models.
 */
export function cleanLlmJsonText(rawText: string): string {
  if (!rawText) return '{}';
  let cleaned = stripLeadingReasoning(String(rawText));

  cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();

  // Find a complete root without cutting a truncated object at its last nested brace.
  const start = cleaned.search(/[\[{]/);
  if (start < 0) return cleaned;
  cleaned = cleaned.slice(start);
  let depth = 0;
  let quoted = false;
  for (let i = 0; i < cleaned.length; i++) {
    const c = cleaned[i];
    if (quoted && c === '\\') { i++; continue; }
    if (c === '"') quoted = !quoted;
    if (quoted) continue;
    if (c === '{' || c === '[') depth++;
    if ((c === '}' || c === ']') && --depth === 0) {
      cleaned = cleaned.slice(0, i + 1);
      break;
    }
  }
  // Repair syntactic glitches only on closed outputs. Never invent missing sections.
  if (!depth && !quoted) {
    try { JSON.parse(cleaned); }
    catch {
      try { return jsonrepair(cleaned); } catch { /* caller validates the shape */ }
    }
  }
  return cleaned;
}

export function resolveActiveProvider(
  overrideProvider?: AiProviderKind,
  overrides?: AiRequestOverrides
): 'gemini' | 'custom_local' {
  if (overrideProvider === 'gemini' || overrides?.providerMode === 'gemini') return 'gemini';

  if (overrideProvider === 'custom_local') return 'custom_local';

  if (overrides?.baseUrl || overrides?.providerMode === 'custom') {
    return 'custom_local';
  }

  if (process.env.LOCAL_AI_BASE_URL) return 'custom_local';
  if (process.env.GEMINI_API_KEY) return 'gemini';

  return 'custom_local';
}

export function isLocalProvider(provider: string): boolean {
  // Older configurations used a separate name for each OpenAI-compatible runtime.
  return ['custom_local', 'lmstudio', 'ollama', 'llamacpp'].includes(provider);
}

function formatByteSize(bytes?: number): string | undefined {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return undefined;
  const gb = bytes / (1024 * 1024 * 1024);
  return `${gb.toFixed(1)} GB`;
}

export function getMachineLanIpv4Addresses(): string[] {
  const result = new Set<string>();
  try {
    const nets = os.networkInterfaces();
    for (const entries of Object.values(nets)) {
      if (!Array.isArray(entries)) continue;
      for (const entry of entries) {
        if (!entry || entry.internal) continue;
        const isV4 = entry.family === 'IPv4' || (entry.family as unknown) === 4;
        if (!isV4 || !entry.address) continue;
        const ip = entry.address;
        if (
          ip.startsWith('10.') ||
          ip.startsWith('192.168.') ||
          /^172\.(1[6-9]|2\d|3[0-1])\./.test(ip)
        ) {
          result.add(ip);
        }
      }
    }
  } catch (error) { console.error('Error in src.server.aiProvider.ts:', error);
    // Ignore restricted OS network query
  }
  return Array.from(result);
}

/**
 * Probes any local, private-LAN, or custom HTTPS OpenAI-compatible AI server URL
 * (supports /v1/models endpoint).
 */
export async function probeLocalAiEndpoint(
  rawUrl: string,
  preferredPreset?: LocalServerPreset,
  apiKey?: string,
  timeoutMs = 2600
): Promise<DiscoveredLocalServer | null> {
  let apiBaseUrl = '';
  let origin = '';
  let isPublicHttps = false;
  try {
    apiBaseUrl = validateCustomAiEndpointUrl(rawUrl, true);
    const parsed = new URL(apiBaseUrl);
    origin = parsed.origin;
    isPublicHttps = parsed.protocol === 'https:' && !/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.)/i.test(parsed.hostname);
  } catch (error) { console.error('Error in src.server.aiProvider.ts:', error);
    return null;
  }

  const started = Date.now();
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (apiKey && apiKey.trim() && apiKey.trim() !== 'local') {
    headers.Authorization = `Bearer ${apiKey.trim()}`;
  }

  // Try OpenAI-compatible /models (works for llama.cpp, LM Studio, Ollama, OpenRouter, Groq, OpenAI, DeepSeek, vLLM)
  try {
    const res = await fetch(`${apiBaseUrl}/models`, {
      headers,
      redirect: 'error',
      signal: AbortSignal.timeout(isPublicHttps ? Math.max(timeoutMs, 4500) : timeoutMs),
    });
    if (res.ok) {
      const data: any = await res.json().catch(() => ({}));
      const list = Array.isArray(data?.data) ? data.data : Array.isArray(data?.models) ? data.models : [];
      const models: string[] = list
        .map((m: any) => String(m?.id || m?.name || m?.model || '').trim())
        .filter(Boolean)
        .slice(0, 60);
      return {
        preset: 'custom',
        provider: 'custom_local',
        label: isPublicHttps ? 'Custom Cloud AI' : 'Local OpenAI Server',
        baseUrl: isPublicHttps ? apiBaseUrl : origin,
        apiBaseUrl,
        models,
        activeModel: models[0] || (isPublicHttps ? '' : 'local-model'),
        via: 'proxy',
        latencyMs: Date.now() - started,
      };
    }
    // For public cloud APIs (e.g. OpenAI/DeepSeek) a 401 still proves the server endpoint is live & reachable
    if (isPublicHttps && (res.status === 401 || res.status === 403)) {
      return {
        preset: 'custom',
        provider: 'custom_local',
        label: 'Custom Cloud AI',
        baseUrl: apiBaseUrl,
        apiBaseUrl,
        models: [],
        activeModel: '',
        via: 'proxy',
        latencyMs: Date.now() - started,
      };
    }
  } catch (error) { console.error('Error in src.server.aiProvider.ts:', error);
    // try next endpoint
  }

  // Do not run local-only probes against public HTTPS APIs
  if (isPublicHttps) {
    return null;
  }

  // Try Ollama native /api/tags (for local Ollama instances)
  try {
    const res = await fetch(`${origin}/api/tags`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.ok) {
      const data: any = await res.json().catch(() => ({}));
      const list = Array.isArray(data?.models) ? data.models : [];
      const models: string[] = list
        .map((m: any) => String(m?.name || m?.model || '').trim())
        .filter(Boolean);
      return {
        preset: 'custom',
        provider: 'custom_local',
        label: 'Ollama',
        baseUrl: origin,
        apiBaseUrl: `${origin}/v1`,
        models,
        activeModel: models[0] || '',
        via: 'proxy',
        latencyMs: Date.now() - started,
      };
    }
  } catch (error) { console.error('Error in src.server.aiProvider.ts:', error);
    // try next endpoint
  }

  // Try llama.cpp /props or /health
  try {
    const res = await fetch(`${origin}/props`, {
      headers,
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.ok) {
      const data: any = await res.json().catch(() => ({}));
      const rawModel = String(
        data?.model_alias || data?.default_generation_settings?.model || data?.model_path || ''
      ).trim();
      const modelId = rawModel ? rawModel.split(/[\\/]/).pop() || rawModel : 'local-model';
      return {
        preset: 'custom',
        provider: 'custom_local',
        label: 'Local OpenAI Server',
        baseUrl: origin,
        apiBaseUrl,
        models: [modelId],
        activeModel: modelId,
        via: 'proxy',
        latencyMs: Date.now() - started,
      };
    }
  } catch (error) { console.error('Error in src.server.aiProvider.ts:', error);
    // ignore
  }

  try {
    const res = await fetch(`${origin}/health`, {
      headers,
      redirect: 'error',
      signal: AbortSignal.timeout(Math.min(timeoutMs, 1500)),
    });
    if (res.ok) {
      return {
        preset: 'custom',
        provider: 'custom_local',
        label: 'Local OpenAI Server',
        baseUrl: origin,
        apiBaseUrl,
        models: ['local-model'],
        activeModel: 'local-model',
        via: 'proxy',
        latencyMs: Date.now() - started,
      };
    }
  } catch (error) { console.error('Error in src.server.aiProvider.ts:', error);
    // unreachable
  }

  return null;
}

/**
 * Scans 127.0.0.1, all local PC LAN IPv4 addresses, and any user-provided/saved extra URLs
 * across common local AI ports (8000 vLLM/LocalAI, 11434 Ollama, 8080 llama.cpp, 1234 LM Studio).
 */
export async function autoDetectLocalAiEndpoints(
  extraUrls: string[] = [],
  timeoutMs = 1400
): Promise<{
  servers: DiscoveredLocalServer[];
  machineLanIps: string[];
}> {
  const machineLanIps = getMachineLanIpv4Addresses();
  const candidates: Array<{ url: string; preset?: LocalServerPreset }> = [];
  const seenCandidates = new Set<string>();

  const addCandidate = (rawUrl: string, preset?: LocalServerPreset) => {
    try {
      const valid = validateCustomAiEndpointUrl(rawUrl, true).replace(/\/v1$/i, '');
      if (!seenCandidates.has(valid)) {
        seenCandidates.add(valid);
        candidates.push({ url: valid, preset });
      }
    } catch (error) { console.error('Error in src.server.aiProvider.ts:', error);
      // skip invalid
    }
  };

  for (const u of extraUrls) {
    if (u && u.trim()) addCandidate(u);
  }

  const hosts = ['127.0.0.1', ...machineLanIps.slice(0, 4)];
  const ports: Array<{ port: number; preset: LocalServerPreset }> = [
    { port: 8000, preset: 'custom' },
    { port: 11434, preset: 'custom' },
    { port: 8080, preset: 'custom' },
    { port: 1234, preset: 'custom' },
  ];

  for (const host of hosts) {
    for (const p of ports) {
      addCandidate(`http://${host}:${p.port}`, p.preset);
    }
  }

  const probed = await Promise.all(
    candidates.map((c) => probeLocalAiEndpoint(c.url, c.preset, undefined, timeoutMs))
  );

  const servers: DiscoveredLocalServer[] = [];
  const seenOrigins = new Set<string>();
  for (const s of probed) {
    if (s && !seenOrigins.has(s.baseUrl)) {
      seenOrigins.add(s.baseUrl);
      servers.push(s);
    }
  }

  return { servers, machineLanIps };
}

/**
 * Calls any local or private-LAN OpenAI-compatible runtime (llama.cpp, LM Studio, Ollama /v1, vLLM, Jan, etc.).
 */
async function generateWithOpenAiCompatibleLocal(params: {
  provider: 'custom_local';
  prompt: string;
  systemInstruction: string;
  expectJson: boolean;
  baseUrl: string;
  model?: string;
  apiKey?: string;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
  retryTransient?:boolean;
}): Promise<AiGenerationResult> {
  const key = endpointApiKey(params.baseUrl, params.apiKey);
  let model = (params.model || '').trim();

  if (!model || model === 'local-model') {
    const probed = await probeLocalAiEndpoint(
      params.baseUrl,
      'custom',
      key,
      2500
    );
    if (!probed) {
      throw new Error(
        `Could not connect to Custom AI server at ${params.baseUrl}. Verify the server is running and reachable on your PC or LAN.`
      );
    }
    if (probed.activeModel) {
      model = probed.activeModel;
    } else if (!model) {
      model = 'local-model';
    }
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (key) headers.Authorization = `Bearer ${key}`;
  if (params.baseUrl.toLowerCase().includes('openrouter.ai')) {
    headers['HTTP-Referer'] = 'https://example.com';
    headers['X-Title'] = 'Editorial Studio';
  }

  const temp =
    typeof params.temperature === 'number' && Number.isFinite(params.temperature)
      ? params.temperature
      : params.expectJson
      ? 0.25
      : 0.7;
  const maxTokens =
    typeof params.maxTokens === 'number' && Number.isFinite(params.maxTokens)
      ? Math.max(512, Math.min(16384, params.maxTokens))
      : 4096;

  const body: Record<string, unknown> = {
    model,
    messages: [
      { role: 'system', content: params.systemInstruction },
      { role: 'user', content: params.prompt },
    ],
    temperature: temp,
    max_tokens: maxTokens,
    stream: false,
  };

  const data = await requestCompletion({
    retryTransient:params.retryTransient,
    baseUrl: params.baseUrl, headers, body, signal: params.signal,
    timeoutMs: params.timeoutMs ?? 150000,
  });
  const rawContent = data?.choices?.[0]?.message?.content;
  if (!rawContent || typeof rawContent !== 'string') {
    throw new Error('Local AI returned an empty response. Make sure a chat model is loaded.');
  }

  return {
    truncated: data.choices[0].finish_reason === 'length',
    text: params.expectJson
      ? cleanLlmJsonText(rawContent)
      : stripLeadingReasoning(rawContent),
    providerUsed: 'custom_local',
    modelUsed: data?.model || model,
    sources: [],
  };
}

/**
 * Calls Google Gemini (gemini-4-hydrogen -> gemini-3.5-flash-lite fallback) with optional Google Search grounding.
 */
async function generateWithGemini(params: {
  prompt: string;
  systemInstruction: string;
  expectJson: boolean;
  useGoogleSearch?: boolean;
  timeoutMs?: number;
}): Promise<AiGenerationResult> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not set. Connect a Local/LAN AI server in AI & Research or add GEMINI_API_KEY in .env.'
    );
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const timeoutMs = params.timeoutMs ?? 55000;
  const sources: Array<{ title: string; uri: string }> = [];

  if (params.useGoogleSearch) {
    let timerId: ReturnType<typeof setTimeout> | undefined;
    try {
      const searchPromise = ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: params.prompt,
        config: {
          systemInstruction: params.systemInstruction,
          tools: [{ googleSearch: {} }],
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });
      const timeoutPromise = new Promise<never>((_, reject) => {
        timerId = setTimeout(() => reject(new Error('Gemini search-grounded call timed out')), timeoutMs);
      });
      const response = await Promise.race([searchPromise, timeoutPromise]);
      const chunks = (response as any)?.candidates?.[0]?.groundingMetadata?.groundingChunks;
      if (Array.isArray(chunks)) {
        const seen = new Set<string>();
        for (const ch of chunks) {
          const uri = ch?.web?.uri;
          const title = ch?.web?.title || uri;
          if (uri && /^https?:\/\//i.test(uri) && !seen.has(uri)) {
            seen.add(uri);
            sources.push({ title: String(title), uri: String(uri) });
          }
        }
      }
      if (response?.text) {
        return {
          text: params.expectJson ? cleanLlmJsonText(response.text) : response.text.trim(),
          providerUsed: 'gemini',
          modelUsed: 'gemini-4-hydrogen',
          sources,
        };
      }
    } catch (error) { console.error('Error in src.server.aiProvider.ts:', error);
      // Fall through cleanly to structured JSON cascade
    } finally {
      if (timerId) clearTimeout(timerId);
    }
  }

  const models: Array<{ id: string; thinking: ThinkingLevel }> = [
    { id: 'gemini-4-hydrogen', thinking: ThinkingLevel.LOW },
    { id: 'gemini-3.5-flash-lite', thinking: ThinkingLevel.MINIMAL },
  ];

  let lastError: any = null;
  for (let i = 0; i < models.length; i++) {
    const m = models[i];
    let timerId: ReturnType<typeof setTimeout> | undefined;
    try {
      const config: Record<string, unknown> = {
        systemInstruction: params.systemInstruction,
        thinkingConfig: { thinkingLevel: m.thinking },
      };
      if (params.expectJson) {
        config.responseMimeType = 'application/json';
      }

      const callPromise = ai.models.generateContent({
        model: m.id,
        contents: params.prompt,
        config,
      });
      const timeoutPromise = new Promise<never>((_, reject) => {
        timerId = setTimeout(() => reject(new Error(`Timeout on model ${m.id}`)), timeoutMs);
      });
      const response = await Promise.race([callPromise, timeoutPromise]);
      if (response?.text) {
        return {
          text: params.expectJson ? cleanLlmJsonText(response.text) : response.text.trim(),
          providerUsed: 'gemini',
          modelUsed: m.id,
          sources,
        };
      }
    } catch (err: any) {
      lastError = err;
      // Do not waste fallback calls on fatal auth/permission errors
      if (!isTransientAiError(err)) {
        const cleanMsg = sanitizeError(err);
        throw new Error(`Gemini request failed (${cleanMsg})`);
      }
      if (i < models.length - 1) {
        await new Promise((resolve) => setTimeout(resolve, 600));
      }
    } finally {
      if (timerId) clearTimeout(timerId);
    }
  }

  throw new Error(sanitizeError(lastError) || 'Gemini generation failed.');
}

/**
 * Unified AI router supporting Custom OpenAI-compatible servers and Cloud Gemini.
 */
export async function generateTextWithActiveProvider(params: {
  prompt: string;
  systemInstruction: string;
  expectJson?: boolean;
  useGoogleSearch?: boolean;
  timeoutMs?: number;
  overrides?: AiRequestOverrides;
}): Promise<AiGenerationResult> {
  const overrides = params.overrides;
  const customSys = typeof overrides?.customSystemPrompt === 'string' ? overrides.customSystemPrompt.trim() : '';
  const effectiveSystemInstruction = customSys
    ? `${customSys}\n\n---\n\n${params.systemInstruction}`
    : params.systemInstruction;

  const isExplicitAuto =
    !overrides?.provider && !overrides?.providerMode && !process.env.LOCAL_AI_BASE_URL &&
    !overrides?.baseUrl &&
    !(process.env.AI_PROVIDER || '').trim();

  // Smart Auto Mode: check reachable Custom Local AI first (fast 1s probe) so offline PCs connect instantly;
  // if no local server is running, seamlessly use Cloud Gemini.
  if (isExplicitAuto) {
    const extraUrls = [
      overrides?.baseUrl,
    ].filter(Boolean) as string[];

    const detected = await autoDetectLocalAiEndpoints(extraUrls, 1000);
    if (detected.servers.length > 0) {
      const first = detected.servers[0];
      return generateWithOpenAiCompatibleLocal({
        provider: 'custom_local',
        prompt: params.prompt,
        systemInstruction: effectiveSystemInstruction,
        expectJson: params.expectJson ?? true,
        baseUrl: first.apiBaseUrl,
        model: first.activeModel || 'local-model',
        signal: overrides?.signal,
        temperature: overrides?.temperature,
        maxTokens: overrides?.maxTokens,
        timeoutMs: params.timeoutMs ?? 150000,
      });
    }

    if (process.env.GEMINI_API_KEY) {
      return generateWithGemini({
        prompt: params.prompt,
        systemInstruction: effectiveSystemInstruction,
        expectJson: params.expectJson ?? true,
        useGoogleSearch: params.useGoogleSearch,
        timeoutMs: params.timeoutMs ?? 55000,
      });
    }

    throw new Error(
      'No Custom AI server responded and GEMINI_API_KEY is not set. Connect a Custom AI API in AI & Research or add GEMINI_API_KEY in .env.'
    );
  }

  const provider = resolveActiveProvider(overrides?.provider, overrides);

  if (provider === 'custom_local') {
    const rawUrl = overrides?.baseUrl || process.env.LOCAL_AI_BASE_URL || DEFAULT_CUSTOM_AI_URL;
    const baseUrl = validateCustomAiEndpointUrl(rawUrl, true);
    return generateWithOpenAiCompatibleLocal({
      provider: 'custom_local',
      prompt: params.prompt,
      systemInstruction: effectiveSystemInstruction,
      expectJson: params.expectJson ?? true,
      baseUrl,
      model: overrides?.model || process.env.LOCAL_AI_MODEL,
      apiKey: overrides?.apiKey,
      signal: overrides?.signal,
      retryTransient:overrides?.retryTransient,
      temperature: overrides?.temperature,
      maxTokens: overrides?.maxTokens,
      timeoutMs: params.timeoutMs ?? 150000,
    });
  }

  return generateWithGemini({
    prompt: params.prompt,
    systemInstruction: effectiveSystemInstruction,
    expectJson: params.expectJson ?? true,
    useGoogleSearch: params.useGoogleSearch,
    timeoutMs: params.timeoutMs ?? 55000,
  });
}

/**
 * Runs a fast round-trip connection test against the currently selected AI engine.
 */
export async function testActiveProviderConnection(overrides?: AiRequestOverrides): Promise<{
  ok: boolean;
  provider: string;
  model: string;
  reply: string;
  latencyMs: number;
}> {
  const started = Date.now();
  const res = await generateTextWithActiveProvider({
    prompt: 'Respond with a single short sentence confirming you are online and ready to write.',
    systemInstruction: 'Reply concisely in plain text (under 15 words).',
    expectJson: false,
    useGoogleSearch: false,
    timeoutMs: 25000,
    overrides,
  });
  return {
    ok: true,
    provider: res.providerUsed,
    model: res.modelUsed,
    reply: stripLeadingReasoning(res.text).slice(0, 180),
    latencyMs: Date.now() - started,
  };
}
