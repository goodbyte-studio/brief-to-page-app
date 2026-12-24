/**
 * AI Safety, Model Cascades & Error Sanitization Helpers
 * Centralized logic for Google GenAI resilience and secret protection.
 */

// Model cascade for automatic 503 / 429 high demand fallback
// Verified against official @google/genai SDK guidelines
export const CASCADE_MODELS = [
  'gemini-4-hydrogen',
  'gemini-3.5-flash-lite',
];

/**
 * Sanitizes error messages by redacting API keys and sensitive tokens
 * before they can be logged or returned in error payloads.
 */
export function sanitizeError(err: any): string {
  if (!err) return 'Unknown error';
  let message = typeof err === 'string' ? err : err.message || JSON.stringify(err);
  
  for (const key of [process.env.GEMINI_API_KEY, process.env.LOCAL_AI_API_KEY, process.env.LM_STUDIO_API_KEY, process.env.TAVILY_API_KEY]) {
    if (key && key.length > 5) message = message.split(key).join('[REDACTED_API_KEY]');
  }
  message = message.replace(/Bearer\s+[^\s"',]+|freellmapi-[\w-]+/gi, '[REDACTED_API_KEY]');
  // Also redact any potential query-string key pattern
  message = message.replace(/key=[a-zA-Z0-9_\-]+/gi, 'key=[REDACTED]');
  return message;
}

/**
 * Bounded classification of transient errors vs fatal non-retryable errors.
 * Prevents useless retry loops on 400, 401, 403, 404, or unauthenticated requests.
 */
export function isTransientAiError(err: any): boolean {
  if (!err) return false;
  const status = Number(err?.status || err?.code || 0);
  const msg = String(err?.message || err || '').toLowerCase();

  // Fatal non-transient errors: Bad Request, Unauthorized, Forbidden, Not Found, Invalid Arguments
  // Must NOT trigger cascade or retries
  if (
    status === 400 || 
    status === 401 || 
    status === 403 || 
    status === 404 ||
    msg.includes('api_key') ||
    msg.includes('api key not valid') ||
    msg.includes('permission_denied') ||
    msg.includes('invalid_argument') ||
    msg.includes('unauthenticated') ||
    msg.includes('not found')
  ) {
    return false;
  }

  // Transient errors: Rate limit (429), Server load/unavailable (500, 502, 503, 504), Timeouts
  if (
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    msg.includes('429') ||
    msg.includes('500') ||
    msg.includes('502') ||
    msg.includes('503') ||
    msg.includes('504') ||
    msg.includes('resource_exhausted') ||
    msg.includes('high demand') ||
    msg.includes('unavailable') ||
    msg.includes('timeout')
  ) {
    return true;
  }

  return false;
}
