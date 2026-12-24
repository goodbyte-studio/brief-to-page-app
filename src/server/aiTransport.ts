import { setTimeout as delay } from 'node:timers/promises';
import { validateCustomAiEndpointUrl } from './urlSafety';

// A browser can select another server. A saved secret must never follow it there.
export function endpointApiKey(url: string, sessionKey?: string, env = process.env): string {
  const supplied = sessionKey?.trim();
  if (supplied && supplied !== 'local') return supplied;
  const target = validateCustomAiEndpointUrl(url);
  for (const [base, key] of [
    [env.LOCAL_AI_BASE_URL, env.LOCAL_AI_API_KEY],
    [env.LM_STUDIO_BASE_URL, env.LM_STUDIO_API_KEY],
  ]) {
    if (!base || !key?.trim()) continue;
    try {
      if (validateCustomAiEndpointUrl(base) === target) return key.trim();
    } catch {
      // A malformed environment entry must not affect a different provider.
    }
  }
  return '';
}

export class ProviderError extends Error {
  constructor(message: string, readonly status: number, readonly retryAfter?: number, readonly retryable=false) {
    super(message);
  }
}

export function retrySeconds(value: string | null, now = Date.now()): number | undefined {
  if (!value) return undefined;
  const seconds = /^\d+$/.test(value) ? Number(value) : (Date.parse(value) - now) / 1000;
  return Number.isFinite(seconds) ? Math.max(0, Math.ceil(seconds)) : undefined;
}

function providerError(status: number, seconds?: number): ProviderError {
  if (status === 429) {
    const wait = seconds ? ' in ' + seconds + ' seconds' : ' after the provider limit resets';
    return new ProviderError('The AI router is rate limited. Retry' + wait + '.', 429, seconds);
  }
  if (status === 401 || status === 403) {
    return new ProviderError('The AI endpoint rejected the key. Check the key and base URL in AI & Research.', 502);
  }
  if (status === 408 || status === 504) return new ProviderError('The AI router timed out before returning an answer.', 504,seconds,true);
  if (status === 413) return new ProviderError('The request exceeds this model’s context limit. Use a larger context or fewer sources.', 413);
  if ([400, 404, 422].includes(status)) {
    return new ProviderError('The AI endpoint rejected the request (HTTP ' + status + '). Check the base URL, model ID and context limit.', 502);
  }
  return new ProviderError('The AI router could not complete the request (HTTP ' + status + '). Try again or choose another available model.', 502, seconds, [500,502,503,504].includes(status));
}

export async function requestCompletion(options: {
  baseUrl: string;
  headers: Record<string, string>;
  body: Record<string, unknown>;
  timeoutMs: number;
  signal?: AbortSignal;
  fetchFn?: typeof fetch;
  wait?: (ms: number, signal: AbortSignal) => Promise<void>;
  retryTransient?:boolean;
}) {
  const { baseUrl, headers, timeoutMs, fetchFn = fetch } = options;
  const deadline = Date.now() + timeoutMs;
  const signal = AbortSignal.any([AbortSignal.timeout(timeoutMs), ...(options.signal ? [options.signal] : [])]);
  const body = JSON.stringify(options.body);
  const wait = options.wait ?? ((ms, signal) => delay(ms, undefined, { signal }));
  // At most one retry, sharing the original deadline with the first attempt.
  try {
    for (let attempt = 0; ; attempt++) {
      signal.throwIfAborted();
      let response: Response;
      try {
        response = await fetchFn(baseUrl + '/chat/completions', {
          method: 'POST', headers, body, signal, redirect: 'error',
        });
      } catch (error) {
        signal.throwIfAborted();
        const code = (error as any)?.cause?.code;
        if (options.retryTransient!==false&&!attempt && ['ECONNRESET', 'ETIMEDOUT', 'UND_ERR_SOCKET'].includes(code)) {
          await wait(1000, signal);
          continue;
        }
        throw new ProviderError('Cannot reach the AI server. Check that the router is running and test the connection in AI & Research.', 502,undefined,['ECONNRESET','ETIMEDOUT','UND_ERR_SOCKET'].includes(code));
      }
      if (response.ok) {
        const data: any = await response.json().catch(() => null);
        if (data?.choices?.[0]?.message?.content?.trim?.()) return data;
        if (data?.choices?.[0]?.finish_reason === 'length') {
          throw new ProviderError('The model ran out of output tokens. Increase its output limit or use a shorter draft.', 502);
        }
        if (options.retryTransient===false||attempt || data?.error || data?.choices?.[0]?.finish_reason === 'content_filter') {
          throw new ProviderError('The AI router returned no usable answer. Check the selected model and try again.', 502);
        }
        await wait(1200, signal);
        continue;
      }
      // Upstream bodies can contain credentials or the original prompt. Do not echo them.
      await response.body?.cancel().catch(() => {});
      const status = response.status;
      const seconds = retrySeconds(response.headers.get('retry-after')) ?? (status === 429 ? 60 : undefined);
      const pause = seconds === undefined ? 1800 : Math.max(1, seconds) * 1000;
      if (options.retryTransient===false||attempt || ![408, 500, 502, 503, 504].includes(status) ||
          pause > 60000 || deadline - Date.now() <= pause + 5000) {
        throw providerError(status, seconds);
      }
      await wait(pause, signal);
    }
  } catch (error) {
    if (options.signal?.aborted) throw options.signal.reason;
    if (signal.aborted) throw new ProviderError('The AI response timed out. Retry with a faster model or shorter article.', 504,undefined,true);
    throw error;
  }
}
