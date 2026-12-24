/**
 * Strict URL validation helpers separating public web surfing from local AI runtimes (LM Studio, Ollama, llama.cpp).
 */

const PRIVATE_IPV4_PATTERNS = [
  /^127\./,
  /^10\./,
  /^0\./,
  /^169\.254\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^100\.(6[4-9]|[7-9]\d|1[0-1]\d|12[0-7])\./,
];

/**
 * Private LAN IPv4 ranges allowed for Local & LAN AI servers (e.g. 127.0.0.1, 10.105.195.89, 192.168.1.5, 172.16.x.x).
 * Explicitly excludes 169.254.x.x (cloud metadata / link-local) and 0.x.x.x.
 */
const LOCAL_LAN_IPV4_PATTERNS = [
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
];

const LOCAL_HOSTNAMES = new Set([
  'localhost',
  '127.0.0.1',
  '::1',
  '[::1]',
  '0.0.0.0',
  'host.docker.internal',
]);

/**
 * Validates that a URL points to a public http(s) host.
 * Rejects loopback, private LAN ranges, cloud metadata endpoints, and non-http schemes.
 */
export function validatePublicHttpUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch {
    throw new Error('Please enter a valid http:// or https:// URL.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// and https:// URLs are allowed.');
  }

  if (parsed.username || parsed.password) {
    throw new Error('URLs with embedded credentials are not allowed.');
  }

  const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
  const ipv6 = host.startsWith('[') ? host.slice(1,-1) : '';
  if (
    !host ||
    LOCAL_HOSTNAMES.has(host) ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost') ||
    (ipv6 && /^(?:f[cd]|fe[89ab]|::(?:$|1$|ffff:))/i.test(ipv6)) ||
    PRIVATE_IPV4_PATTERNS.some((re) => re.test(host))
  ) {
    throw new Error('Private, loopback, and local network URLs cannot be fetched by the web surfer.');
  }

  return parsed;
}

/**
 * Validates a local or private-LAN OpenAI-compatible AI endpoint URL (LM Studio, Ollama, llama.cpp, Jan, vLLM)
 * supplied from the browser UI. Allows loopback, Docker host, .local/.lan hostnames, and RFC1918 private LAN IPs
 * (10.x.x.x, 192.168.x.x, 172.16-31.x.x), while strictly blocking cloud metadata (169.254.x.x) and public internet hosts.
 */
export function validateLocalAiEndpointUrl(rawUrl: string, ensureV1Suffix = true): string {
  let trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    throw new Error(
      'Invalid local AI URL. Expected something like http://127.0.0.1:1234/v1 or http://10.105.195.89:8080'
    );
  }
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed)) {
    trimmed = `http://${trimmed}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(
      'Invalid local AI URL. Expected something like http://127.0.0.1:1234/v1 or http://10.105.195.89:8080'
    );
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Local AI URL must start with http:// or https://');
  }

  if (parsed.username || parsed.password) {
    throw new Error('Credentials in URL are not allowed.');
  }

  const host = parsed.hostname.toLowerCase();

  // Strictly block cloud metadata / link-local / unspecified addresses
  if (host.startsWith('169.254.') || host.startsWith('0.') || host === '0.0.0.0' || host.startsWith('fe80')) {
    throw new Error('Link-local and cloud metadata addresses (e.g. 169.254.x.x) are not allowed.');
  }

  const isAllowedLocal =
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host === '[::1]' ||
    host === 'host.docker.internal' ||
    host.endsWith('.local') ||
    host.endsWith('.lan') ||
    host.endsWith('.localhost') ||
    LOCAL_LAN_IPV4_PATTERNS.some((re) => re.test(host));

  if (!isAllowedLocal) {
    throw new Error(
      'Local AI URL must be a loopback address (localhost, 127.0.0.1) or a private LAN IP address (10.x.x.x, 192.168.x.x, 172.16-31.x.x).'
    );
  }

  const cleanPath = parsed.pathname.replace(/\/+$/, '');
  if (!ensureV1Suffix) {
    return `${parsed.origin}${cleanPath}`;
  }
  const normalizedPath = cleanPath === '' || cleanPath === '/' ? '/v1' : cleanPath;
  return `${parsed.origin}${normalizedPath}`;
}

/** Backwards-compatible alias for LM Studio validation */
export function validateLocalLmStudioUrl(rawUrl: string): string {
  return validateLocalAiEndpointUrl(rawUrl, true);
}

/**
 * Validates a Custom OpenAI-compatible AI endpoint URL (local loopback, private LAN IP like 10.105.195.89:8080,
 * OR public HTTPS API providers such as OpenAI, OpenRouter, Groq, DeepSeek, Together, or self-hosted HTTPS vLLM).
 * Strictly blocks cloud metadata (169.254.x.x), link-local (fe80:), 0.0.0.0, credentials, and non-http(s) schemes.
 */
export function validateCustomAiEndpointUrl(rawUrl: string, ensureV1Suffix = true): string {
  let trimmed = String(rawUrl || '').trim();
  if (/freellmapi-|\bsk-[\w-]{15,}/i.test(trimmed)) throw new Error('Enter the server URL here, not an API key.');
  if (!trimmed) {
    throw new Error(
      'Enter an AI Server URL (e.g. http://10.105.195.89:8080, http://127.0.0.1:11434, or https://openrouter.ai/api/v1).'
    );
  }
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed)) {
    // Default bare private IPs / localhost to http:// and public domains to https://
    const looksLocal =
      /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.|\[::1\])/i.test(trimmed);
    trimmed = `${looksLocal ? 'http' : 'https'}://${trimmed}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Invalid AI Server URL format.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('AI Server URL must start with http:// or https://');
  }

  if (parsed.username || parsed.password) {
    throw new Error('Embedded credentials in URL are not allowed.');
  }

  const host = parsed.hostname.toLowerCase();

  // Strictly block cloud metadata / link-local / unspecified addresses
  if (
    !host ||
    host.startsWith('169.254.') ||
    host.startsWith('0.') ||
    host === '0.0.0.0' ||
    host.startsWith('fe80') ||
    host.startsWith('[fe80')
  ) {
    throw new Error('Link-local and cloud metadata addresses (169.254.x.x) are strictly blocked.');
  }

  const isLocalOrLan =
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host === '[::1]' ||
    host === 'host.docker.internal' ||
    host.endsWith('.local') ||
    host.endsWith('.lan') ||
    host.endsWith('.localhost') ||
    LOCAL_LAN_IPV4_PATTERNS.some((re) => re.test(host));

  // Public endpoints must use HTTPS to protect API keys in transit
  if (!isLocalOrLan && parsed.protocol !== 'https:') {
    throw new Error('Public Custom AI endpoints must use https:// (http:// is allowed for localhost and private LAN IPs).');
  }

  const cleanPath = parsed.pathname.replace(/\/+$/, '');
  if (!ensureV1Suffix) {
    return `${parsed.origin}${cleanPath}`;
  }
  const normalizedPath = cleanPath === '' || cleanPath === '/' ? '/v1' : cleanPath;
  return `${parsed.origin}${normalizedPath}`;
}

/**
 * Sanitizes external links embedded in generated articles so javascript: or data: can never slip through.
 */
export function sanitizeExternalHttpUrl(rawUrl: unknown, fallbackUrl = ''): string {
  const s = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  if (s && /^https?:\/\//i.test(s)) {
    try {
      const u = new URL(s);
      if (u.protocol === 'http:' || u.protocol === 'https:') {
        return u.href;
      }
    } catch {
      // fall through
    }
  }
  return fallbackUrl;
}
