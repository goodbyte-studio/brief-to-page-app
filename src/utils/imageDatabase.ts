/** Empty bundled image catalogue. Add permission-reviewed media via Media Studio. */

export interface CuratedImage {
  url: string;
  alt: string;
  caption: string;
  keywords: string[];
}

export const CURATED_IMAGE_DATABASE: Record<string, CuratedImage[]> = {};

export interface FlatCuratedImage {
  id: string;
  category: string;
  label: string;
  url: string;
  caption: string;
  keywords: string[];
}

export const CURATED_IMAGES: FlatCuratedImage[] = Object.entries(CURATED_IMAGE_DATABASE).flatMap(([cat, items]) => 
  items.map((item, idx) => ({
    id: `${cat}_${idx}`,
    category: cat,
    label: item.alt,
    url: item.url,
    caption: item.caption,
    keywords: item.keywords
  }))
);

// Compatibility for legacy callers; no image may be inferred without actual source evidence.
export function getCuratedImage(_searchTerm: string = '', _categoryHint: string = ''): CuratedImage {
  return {url: '', alt: '', caption: '', keywords: []};
}

const EDITORIAL_PLACEHOLDER_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500" width="800" height="500"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f8f4ec"/><stop offset="100%" stop-color="#e8ece6"/></linearGradient></defs><rect width="800" height="500" fill="url(#bg)"/><rect x="36" y="36" width="728" height="428" rx="14" fill="none" stroke="#173a36" stroke-opacity="0.14" stroke-width="2"/><circle cx="400" cy="215" r="46" fill="#173a36" fill-opacity="0.08"/><path d="M362 246l24-28 19 20 15-16 18 24H362z" fill="#173a36" fill-opacity="0.35"/><circle cx="386" cy="202" r="7" fill="#ed765c" fill-opacity="0.8"/><text x="400" y="302" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="16" font-weight="600" fill="#173a36" fill-opacity="0.65">Image unavailable</text></svg>`;

export const FALLBACK_IMAGE_DATA_URI = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
  EDITORIAL_PLACEHOLDER_SVG
)}`;

export function handleImageFallbackError(
  e: { currentTarget: HTMLImageElement }
): void {
  const img = e.currentTarget;
  if (img.dataset.fallbackApplied === '1') return;
  img.dataset.fallbackApplied = '1';
  img.alt = 'Image unavailable';
  img.src = FALLBACK_IMAGE_DATA_URI;
}

