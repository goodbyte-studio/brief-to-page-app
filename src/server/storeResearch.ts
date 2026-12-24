/**
 * Online Store & Product Research Engine
 * Connects the studio to live listings across Amazon (amazon.in / amazon.com), Flipkart,
 * Best Buy, Walmart, Target, Croma, Reliance Digital, Myntra, Nykaa, B&H, and REI.
 * Supports live store search, direct product URL metadata extraction, and affiliate tag injection.
 */

import { validatePublicHttpUrl } from './urlSafety';
import { surfWebMultiQuery, type DiscoverySession } from './webSurfer';

export type StoreRegion = 'in' | 'us' | 'all';

export interface StoreDefinition {
  id: string;
  name: string;
  domain: string;
  region: 'in' | 'us';
  currency: '₹' | '$';
  badgeColor: string;
}

export interface AffiliateStoreTags {
  amazonInTag?: string;
  amazonComTag?: string;
  flipkartAffId?: string;
}

export interface StoreProductListing {
  id: string;
  title: string;
  storeId: string;
  storeName: string;
  domain: string;
  url: string;
  price: string;
  rating?: string;
  reviewCount?: string;
  imageUrl?: string;
  snippet: string;
  brand?: string;
  keySpecs?: string;
  fetchedDirect?: boolean;
}

export const SUPPORTED_STORES: StoreDefinition[] = [
  { id: 'amazon_in', name: 'Amazon.in', domain: 'amazon.in', region: 'in', currency: '₹', badgeColor: '#ff9900' },
  { id: 'flipkart', name: 'Flipkart', domain: 'flipkart.com', region: 'in', currency: '₹', badgeColor: '#2874f0' },
  { id: 'croma', name: 'Croma', domain: 'croma.com', region: 'in', currency: '₹', badgeColor: '#00a88f' },
  { id: 'reliancedigital', name: 'Reliance Digital', domain: 'reliancedigital.in', region: 'in', currency: '₹', badgeColor: '#e42529' },
  { id: 'nykaa', name: 'Nykaa', domain: 'nykaa.com', region: 'in', currency: '₹', badgeColor: '#fc2779' },
  { id: 'myntra', name: 'Myntra', domain: 'myntra.com', region: 'in', currency: '₹', badgeColor: '#ff3f6c' },
  { id: 'amazon_com', name: 'Amazon.com', domain: 'amazon.com', region: 'us', currency: '$', badgeColor: '#ff9900' },
  { id: 'bestbuy', name: 'Best Buy', domain: 'bestbuy.com', region: 'us', currency: '$', badgeColor: '#0046be' },
  { id: 'walmart', name: 'Walmart', domain: 'walmart.com', region: 'us', currency: '$', badgeColor: '#0071dc' },
  { id: 'target', name: 'Target', domain: 'target.com', region: 'us', currency: '$', badgeColor: '#cc0000' },
  { id: 'bhphoto', name: 'B&H Photo', domain: 'bhphotovideo.com', region: 'us', currency: '$', badgeColor: '#222222' },
  { id: 'rei', name: 'REI', domain: 'rei.com', region: 'us', currency: '$', badgeColor: '#1f5132' },
];

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

export function identifyStoreFromUrl(rawUrl: string): StoreDefinition {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, '');
    const match = SUPPORTED_STORES.find(
      (s) => host === s.domain || host.endsWith(`.${s.domain}`)
    );
    if (match) return match;
    return {
      id: 'retail_web',
      name: host,
      domain: host,
      region: host.endsWith('.in') ? 'in' : 'us',
      currency: host.endsWith('.in') ? '₹' : '$',
      badgeColor: '#5f6368',
    };
  } catch (error) { console.error('Error in src.server.storeResearch.ts:', error);
    return {
      id: 'retail_web',
      name: 'Online Store',
      domain: 'store',
      region: 'us',
      currency: '$',
      badgeColor: '#5f6368',
    };
  }
}

/**
 * Cleanly appends user's affiliate parameters (Amazon Associate tag / Flipkart affid) to a store URL.
 */
export function applyAffiliateTag(rawUrl: string, tags?: AffiliateStoreTags): string {
  if (!rawUrl) return rawUrl;
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.toLowerCase();
    if (host.includes('amazon.in') && tags?.amazonInTag?.trim()) {
      u.searchParams.set('tag', tags.amazonInTag.trim());
    } else if (host.includes('amazon.com') && tags?.amazonComTag?.trim()) {
      u.searchParams.set('tag', tags.amazonComTag.trim());
    } else if (host.includes('flipkart.com') && tags?.flipkartAffId?.trim()) {
      u.searchParams.set('affid', tags.flipkartAffId.trim());
    }
    return u.href;
  } catch (error) { console.error('Error in src.server.storeResearch.ts:', error);
    return rawUrl;
  }
}

function extractPriceFromText(text: string, preferredCurrency: '₹' | '$'): string {
  if (!text) return '';
  const inrMatch = text.match(/(?:₹|Rs\.?\s?|INR\s?)([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i);
  if (inrMatch && inrMatch[1]) {
    return `₹${inrMatch[1]}`;
  }
  const usdMatch = text.match(/\$\s?([0-9][0-9,]*(?:\.[0-9]{2})?)/);
  if (usdMatch && usdMatch[1]) {
    return `$${usdMatch[1]}`;
  }
  return preferredCurrency === '₹' ? 'Check price on store' : 'Check price';
}

function extractRatingFromText(text: string): string | undefined {
  if (!text) return undefined;
  const match = text.match(/([345]\.[0-9])\s*(?:out of 5|\/\s*5|stars?|★)/i);
  return match ? `${match[1]}/5` : undefined;
}

function cleanStoreProductTitle(rawTitle: string, storeName: string): string {
  let t = String(rawTitle || '').trim();
  // Remove common store suffixes like " - Amazon.in", " : Amazon.com", " | Flipkart.com"
  t = t
    .replace(/\s*[-|:]\s*(Amazon\.in|Amazon\.com|Flipkart\.com|Flipkart|Best Buy|Walmart\.com|Target|Croma|Reliance Digital|Myntra|Nykaa).*$/i, '')
    .replace(/^Buy\s+/i, '')
    .replace(/\s+Online at Best Price.*$/i, '')
    .replace(/\s+Online in India.*$/i, '')
    .trim();
  if (!t) return `${storeName} Product`;
  return t.slice(0, 140);
}

/**
 * Searches major online stores (Amazon.in, Flipkart, Amazon.com, Best Buy, Walmart, Croma, etc.)
 * via live web search and returns structured store product listings ready to pin or insert.
 */
export function isMerchantProductPage(rawUrl:string):boolean {
  let u:URL;try{u=validatePublicHttpUrl(rawUrl)}catch{return false;}
  const store=identifyStoreFromUrl(u.href), p=u.pathname;
  switch(store.id){
    case 'amazon_in':case 'amazon_com':return /\/(?:dp|gp\/product)\/[A-Z0-9]{10}(?:\/|$)/i.test(p);
    case 'flipkart':return /\/p\/itm[a-z0-9]+/i.test(p);
    case 'walmart':return /\/ip\/[^/]+\/\d+/i.test(p)||/\/ip\/\d+$/i.test(p);
    case 'target':return /\/p\/.*\/-\/A-\d+/i.test(p);
    case 'bestbuy':return /\/site\/.*\.p$/i.test(p);
    case 'croma':return /\/p\/\d+/i.test(p);
    case 'rei':return /\/product\/\d+/i.test(p);
    case 'nykaa':return /\/p\/\d+/i.test(p);
    case 'myntra':return /\/\d+\/buy\/?$/i.test(p);
    case 'bhphoto':return /\/c\/product\/\d+/i.test(p);
    case 'reliancedigital':return /\/p\/\d+/i.test(p);
    default:return false;
  }
}
export async function searchOnlineStores(params: {
  query: string;
  region?: StoreRegion;
  stores?: string[];
  affiliateTags?: AffiliateStoreTags;
  maxResults?: number;
  discoverySession?:DiscoverySession;
}): Promise<{
  query: string;
  region: StoreRegion;
  storesSearched: string[];
  listings: StoreProductListing[];
  browseLog: string[];
}> {
  const cleanQuery = String(params.query || '').trim();
  const region: StoreRegion = params.region === 'in' || params.region === 'us' ? params.region : 'all';
  const maxResults = Math.max(3, Math.min(Number(params.maxResults) || 8, 12));

  let selectedStores = SUPPORTED_STORES.filter((s) =>
    Array.isArray(params.stores) && params.stores.length > 0
      ? params.stores.includes(s.id)
      : region === 'all'
      ? ['amazon_in', 'flipkart', 'amazon_com', 'bestbuy'].includes(s.id)
      : s.region === region
  );
  if (selectedStores.length === 0) {
    selectedStores = SUPPORTED_STORES.slice(0, 4);
  }

  // Build focused store queries (max 3 parallel queries for fast response)
  const queries: string[] = [];
  if (selectedStores.length <= 2) {
    for (const st of selectedStores) {
      queries.push(`${cleanQuery} site:${st.domain}`);
    }
  } else {
    const groupA = selectedStores.slice(0, 2).map((s) => `site:${s.domain}`).join(' OR ');
    const groupB = selectedStores.slice(2, 4).map((s) => `site:${s.domain}`).join(' OR ');
    queries.push(`${cleanQuery} (${groupA})`);
    if (groupB) queries.push(`${cleanQuery} (${groupB})`);
  }
  // Third query for reviews/price context across retail
  queries.push(`${cleanQuery} price review specs ${region === 'in' ? 'India' : ''}`.trim());

  const report = await surfWebMultiQuery(queries, { maxPages: 3,topic:cleanQuery,session:params.discoverySession,skipOpenFallback:true });

  const listings: StoreProductListing[] = [];
  const seenUrls = new Set<string>();

  for (const hit of report.results) {
    if (!hit.url || seenUrls.has(hit.url) || !isMerchantProductPage(hit.url)) continue;
    const store = identifyStoreFromUrl(hit.url);

    // Prioritize matching online retail domains first
    const isStoreDomain = SUPPORTED_STORES.some(
      (s) => store.domain === s.domain || store.domain.endsWith(`.${s.domain}`)
    );

    const combinedText = `${hit.title} ${hit.snippet}`;
    // Search-result snippets may be stale or refer to variants. Do not publish them as product prices or ratings.
    const price = '';
    const rating = undefined;
    const cleanedTitle = cleanStoreProductTitle(hit.title, store.name);

    seenUrls.add(hit.url);
    listings.push({
      id: `store_${Date.now()}_${listings.length}`,
      title: cleanedTitle,
      storeId: store.id,
      storeName: store.name,
      domain: store.domain,
      url: applyAffiliateTag(hit.url, params.affiliateTags),
      price,
      rating,
      snippet: hit.snippet || `${store.name} listing`,
      fetchedDirect: false,
    });
  }

  // Sort official store listings (Amazon, Flipkart, Best Buy, etc.) ahead of general review pages
  listings.sort((a, b) => Number(Boolean(b.fetchedDirect)) - Number(Boolean(a.fetchedDirect)));

  return {
    query: cleanQuery,
    region,
    storesSearched: selectedStores.map((s) => s.name),
    listings: listings.slice(0, maxResults),
    browseLog: report.browseLog,
  };
}

/**
 * Fetches and extracts structured product metadata directly from any Amazon, Flipkart, or retail product URL.
 */
export async function extractStoreProductFromUrl(
  rawUrl: string,
  affiliateTags?: AffiliateStoreTags
): Promise<StoreProductListing & { bodySnippet: string; description: string }> {
  let candidate = String(rawUrl || '').trim();
  if (!candidate) {
    throw new Error('Please paste an Amazon, Flipkart, or retail product URL.');
  }
  if (!/^https?:\/\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  const parsedUrl = validatePublicHttpUrl(candidate);
  const store = identifyStoreFromUrl(parsedUrl.href);

  let html = '';
  let fetchedDirect = false;
  try {
    const res = await fetch(parsedUrl.href, {
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': store.region === 'in' ? 'en-IN,en;q=0.9' : 'en-US,en;q=0.9',
      },
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    });
    if (res.url) validatePublicHttpUrl(res.url);
    if (res.ok) {
      html = (await res.text()).slice(0, 450_000);
      const pageTitle=html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]||'';
      fetchedDirect = html.length > 500 && !/robot check|captcha|access denied|attention required|verify you are human/i.test(pageTitle);
      if(!fetchedDirect)html='';
    }
  } catch (error) { console.error('Error in src.server.storeResearch.ts:', error);
    // Some retailers throttle datacenter IPs; gracefully extract from URL slug + store metadata
  }

  const getMeta = (prop: string): string => {
    if (!html) return '';
    const r1 = new RegExp(`<meta\\s+[^>]*(?:property|name)=["'](?:og:)?${prop}["'][^>]*content=["']([^"']+)["']`, 'i');
    const m1 = html.match(r1);
    if (m1?.[1]) return m1[1].replace(/&amp;/g, '&').trim();
    const r2 = new RegExp(`<meta\\s+[^>]*content=["']([^"']+)["'][^>]*(?:property|name)=["'](?:og:)?${prop}["']`, 'i');
    const m2 = html.match(r2);
    return m2?.[1] ? m2[1].replace(/&amp;/g, '&').trim() : '';
  };

  let title = '';
  let description = '';
  let imageUrl = '';
  let price = '';
  let brand = '';
  let rating = '';
  let reviewCount = '';

  // 1. JSON-LD Product extraction (works great on Flipkart, Best Buy, Target, Shopify, Croma)
  if (html) {
    const ldMatches = html.match(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi) || [];
    for (const tag of ldMatches) {
      const jsonText = tag.replace(/<\/?script[^>]*>/gi, '').trim();
      try {
        const parsed = JSON.parse(jsonText);
        const items = Array.isArray(parsed) ? parsed : parsed['@graph'] || [parsed];
        for (const item of items) {
          if (item && (item['@type'] === 'Product' || item['@type'] === 'IndividualProduct')) {
            if (item.name && !title) title = String(item.name).trim();
            if (item.description && !description) description = String(item.description).trim();
            if (item.image && !imageUrl) {
              const img = Array.isArray(item.image) ? item.image[0] : item.image.url || item.image;
              if (typeof img === 'string') imageUrl = img;
            }
            const offer = Array.isArray(item.offers) ? item.offers[0] : item.offers;
            if (offer?.price && !price) {
              const cur = offer.priceCurrency === 'INR' ? '₹' : offer.priceCurrency === 'USD' ? '$' : store.currency;
              price = `${cur}${offer.price}`;
            }
            if (item.brand && !brand) {
              brand = typeof item.brand === 'object' ? String(item.brand.name || '') : String(item.brand);
            }
            if (item.aggregateRating && !rating) {
              if (item.aggregateRating.ratingValue) rating = `${item.aggregateRating.ratingValue}/5`;
              if (item.aggregateRating.reviewCount || item.aggregateRating.ratingCount) {
                reviewCount = String(item.aggregateRating.reviewCount || item.aggregateRating.ratingCount);
              }
            }
          }
        }
      } catch (error) { console.error('Error in src.server.storeResearch.ts:', error);
        // skip malformed ld+json
      }
    }
  }

  // 2. Meta & HTML title fallbacks
  const titleTagMatch = html ? html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) : null;
  if (!title) title = getMeta('title') || (titleTagMatch ? titleTagMatch[1].replace(/\s+/g, ' ').trim() : '');
  if (!description) description = getMeta('description');
  if (!imageUrl) imageUrl = getMeta('image');
  if (!price) {
    const rawMetaPrice = getMeta('price:amount') || getMeta('price');
    if (rawMetaPrice) {
      price = rawMetaPrice.startsWith('₹') || rawMetaPrice.startsWith('$') ? rawMetaPrice : `${store.currency}${rawMetaPrice}`;
    }
  }

  // Filter bot-check titles
  if (/robot check|captcha|access denied|attention required|^amazon\.(in|com)$|^flipkart\.com$/i.test(title.trim())) {
    title = '';
  }

  // Fallback title from Amazon/Flipkart URL slug (e.g. /Sony-WH-1000XM5-Headphones/dp/B09XS7JWHH or /apple-iphone-15/p/itm...)
  if (!title) {
    const parts = parsedUrl.pathname.split('/').filter(Boolean);
    const dpIdx = parts.indexOf('dp');
    const pIdx = parts.indexOf('p');
    const slugPart =
      dpIdx > 0
        ? parts[dpIdx - 1]
        : pIdx > 0
        ? parts[pIdx - 1]
        : parts.find((p) => p.length > 4 && !/^(gp|product|item|shop)$/i.test(p)) || parts[0] || '';
    if (slugPart) {
      title = decodeURIComponent(slugPart).replace(/[-_]+/g, ' ').replace(/\.(html?|php)$/i, '').trim();
    }
  }

  title = cleanStoreProductTitle(title, store.name);

  // Normalize image URL
  if (imageUrl) {
    if (imageUrl.startsWith('//')) imageUrl = `https:${imageUrl}`;
    else if (imageUrl.startsWith('/')) imageUrl = `${parsedUrl.origin}${imageUrl}`;
  }

  const bodySnippet = html
    ? html
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 2600)
    : '';

  // Only structured offer metadata can support a price. Body text and snippet numbers may belong to another product.
  if (!fetchedDirect) {price='';rating='';reviewCount='';imageUrl='';brand='';}

  return {
    id: `ext_${Date.now()}`,
    title,
    storeId: store.id,
    storeName: store.name,
    domain: store.domain,
    url: applyAffiliateTag(parsedUrl.href, affiliateTags),
    price,
    rating: rating || undefined,
    reviewCount: reviewCount || undefined,
    imageUrl: imageUrl || undefined,
    brand: brand || title.split(' ')[0] || store.name,
    snippet: fetchedDirect ? description || bodySnippet.slice(0, 260) || 'Public listing reached; confirm product details.' : 'Public page could not be read. URL saved as a manual reference; verify product details before publishing.',
    description,
    bodySnippet,
    fetchedDirect,
  };
}
