import { articlePermalink, normalizedArticleDirectory, normalizedLayoutVariant, normalizedSiteBase } from './siteProfile';
import { ArticleData, ArticleTheme } from '../types';
import { escapeHtml, slugify } from './markdown';
import { featuredImageFigure, safeEditorialImageUrl } from './mediaRights';

export interface ThemeConnectorInfo {
  token: string;
  label: string;
  required?: boolean;
  description: string;
}

/**
 * Complete list of connector tokens supported inside custom Article Themes.
 */
export const THEME_CONNECTORS: ThemeConnectorInfo[] = [
  { token: '{{TITLE}}', label: 'Article Title', required: true, description: 'Main H1 headline & <title> tag' },
  { token: '{{CONTENT}}', label: 'Article Body Sections', required: true, description: 'All rendered sections (headings, prose, products, tables, FAQs, steps)' },
  { token: '{{DESCRIPTION}}', label: 'Meta / Intro Summary', description: 'Article lede / meta description text' },
  { token: '{{CATEGORY}}', label: 'Category', description: 'Article category label (e.g. Buying Guide, How-To)' },
  { token: '{{READ_TIME}}', label: 'Read Time', description: 'Estimated read time (e.g. 6 min read)' },
  { token: '{{SITE_NAME}}', label:'Site name', description:'Selected draft site name' },
  { token: '{{AUTHOR}}', label: 'Author Name', description: 'Byline author or publication name' },
  { token: '{{DATE}}', label: 'Publish Date', description: 'Formatted publication date (YYYY-MM-DD)' },
  { token: '{{TOC}}', label: 'Table of Contents', description: 'Auto-generated clickable numbered index widget' },
  { token: '{{FEATURED_IMAGE}}', label: 'Featured Image HTML', description: 'Hero <figure> image block (empty if none set)' },
  { token: '{{FEATURED_IMAGE_URL}}', label: 'Featured Image URL', description: 'Raw image URL for meta og:image or custom <img>' },
  { token: '{{DISCLOSURE}}', label: 'Affiliate Disclosure', description: 'Optional editorial/affiliate disclosure notice' },
  { token: '{{CANONICAL_URL}}', label: 'Canonical URL', description: 'Full live permalink URL for <link rel="canonical">' },
  { token: '{{SLUG}}', label: 'URL Slug', description: 'Clean lowercase filename slug' },
  { token: '{{JSON_LD}}', label: 'Schema.org JSON-LD', description: 'Article + FAQ + Product structured data <script>' },
  { token: '{{SITE_CSS}}', label: 'Theme & Component CSS', description: 'Injects base component CSS + your theme custom CSS' },
];

export const BUILTIN_FOUND_FORWARD_ID = 'found-forward-classic';
export const DEFAULT_THEME_ID = 'neutral-editorial';

/**
 * Generates a ready-to-copy master prompt containing all article connectors & CSS hooks
 * so the user can paste it into any AI (Qwen, ChatGPT, Claude, Gemini) or designer to create a theme.
 */
export function buildThemeDesignerPrompt(siteName = 'My Blog', vibe = 'clean editorial magazine'): string {
  return `Create a complete, responsive, single-file HTML + CSS blog article theme for "${siteName}" with a ${vibe} aesthetic.

CRITICAL REQUIREMENT — USE THESE EXACT CONNECTOR PLACEHOLDERS:
Place these exact tokens inside the HTML where each piece of article data should render:
- {{TITLE}} — Article headline (use in <title> and <h1>)
- {{DESCRIPTION}} — Short article summary / subtitle (use in <meta name="description"> and intro lede)
- {{CATEGORY}} — Category name (e.g. "How-To Guide")
- {{READ_TIME}} — Estimated read time (e.g. "6 min read")
- {{AUTHOR}} — Author or publication name
- {{DATE}} — Publish date (YYYY-MM-DD)
- {{CANONICAL_URL}} — Full article URL for <link rel="canonical">
- {{FEATURED_IMAGE}} — Optional hero image block (already wrapped in <figure>)
- {{TOC}} — Auto-generated Table of Contents widget
- {{CONTENT}} — Main article body sections (REQUIRED)
- {{DISCLOSURE}} — Optional affiliate/editorial disclosure box
- {{JSON_LD}} — Place inside <head> for Schema.org structured data
- {{SITE_CSS}} — Place inside <head> so all built-in article blocks stay styled

STYLING HOOKS TO DESIGN IN YOUR <style> TAG:
Your CSS should style both the page shell (header, main article container, footer, typography, colors) AND these inner article components rendered inside {{CONTENT}}:
- .article-content h2, .article-content h3, .article-content p, .article-content ul, .article-content blockquote
- .article-toc, .toc-header, .toc-grid, .toc-item (Table of Contents)
- .takeaways-box (Key Takeaways callout)
- .callout-box (Tip / Note / Caution callouts)
- .product-card, .product-badge, .product-price, .product-cta (Product pick cards)
- .comparison-wrap, .comparison-table (Responsive comparison tables)
- .howto-steps, .howto-step (Numbered how-to tutorial steps)
- .pros-cons-grid, .pros-col, .cons-col (Pros & Cons blocks)
- .faq-section, .faq-item (FAQ accordion / Q&A list)
- .disclosure (Affiliate disclosure footer note)

RULES:
1. Return ONLY a complete HTML5 document (<!doctype html> ... </html>) with embedded <style> CSS and Google Fonts if desired.
2. Do NOT include any <script> tags or external JavaScript frameworks.
3. Make the layout mobile-responsive (360px to 1440px) with comfortable reading width (680px–780px) and WCAG AA contrast.`;
}

/**
 * Built-in starter themes (including the user's exact Editorial live website theme as default).
 */
export const BUILTIN_THEMES: ArticleTheme[] = [
  {id:DEFAULT_THEME_ID,name:'Neutral Editorial',description:'Standalone editorial article; no site navigation or default website identity.',isBuiltIn:true,htmlTemplate:'',customCss:'',fontSummary:'Playfair Display + DM Sans',swatches:{bg:'#f8f4ec',surface:'#fffdf8',ink:'#173a36',accent:'#ed765c'},createdAt:'2026-01-01',updatedAt:'2026-01-01'},
  {id:'found-forward-live',layoutVariant:'found-forward-v5',name:'Found & Forward',siteName:'Found & Forward',siteBaseUrl:'https://foundnforward.42web.io',siteArticleDirectory:'blog',siteAdSlotsDefault:false,description:'Warm editorial paper and serif headings matched to the Found & Forward Journal profile. Ads off by default.',isBuiltIn:true,htmlTemplate:'',customCss:'',fontSummary:'Baskerville / Palatino + system sans',swatches:{bg:'#f8f6f0',surface:'#fffdfa',ink:'#242321',accent:'#984b40'},createdAt:'2026-12-25',updatedAt:'2026-12-25'},
  {
    id: BUILTIN_FOUND_FORWARD_ID,
    name: 'Classic Editorial (legacy profile)',
    siteName:'',siteAuthor:'Editorial team',
    description: 'Classic editorial theme — warm alabaster paper, forest green ink, Playfair Display + DM Sans.',
    isBuiltIn: true,
    htmlTemplate: '', // Uses native Editorial generator shell 100% identically
    customCss: '',
    fontSummary: 'Playfair Display + DM Sans',
    swatches: {
      bg: '#f8f4ec',
      surface: '#fffdf8',
      ink: '#173a36',
      accent: '#ed765c',
    },
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
  },
  {
    id: 'minimal-google-editorial',
    name: 'Crisp Minimal Editorial',
    description: 'Clean white paper, sharp typography, Google-style reading measure, and subtle slate hairline dividers.',
    isBuiltIn: true,
    fontSummary: 'Plus Jakarta Sans + DM Sans',
    swatches: {
      bg: '#f8fafc',
      surface: '#ffffff',
      ink: '#202124',
      accent: '#1a73e8',
    },
    htmlTemplate: `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{{TITLE}}</title>
  <meta name="description" content="{{DESCRIPTION}}">
  <link rel="canonical" href="{{CANONICAL_URL}}">
  {{JSON_LD}}
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap" rel="stylesheet">
  {{SITE_CSS}}
</head>
<body class="theme-minimal">
  <header class="min-header">
    <div class="min-wrap min-header-inner">
      <a class="min-brand" href="../index.html">{{AUTHOR}}</a>
      <nav class="min-nav" aria-label="Primary">
        <a href="index.html">Articles</a>
        <a href="../index.html">Home</a>
      </nav>
    </div>
  </header>
  <main class="min-wrap min-main">
    <article class="min-article">
      <header class="min-hero">
        <p class="min-kicker">{{CATEGORY}} · {{READ_TIME}}</p>
        <h1 class="min-title">{{TITLE}}</h1>
        <p class="min-lede">{{DESCRIPTION}}</p>
        <div class="min-byline">By {{AUTHOR}} · <time datetime="{{DATE}}">{{DATE}}</time></div>
      </header>
      {{FEATURED_IMAGE}}
      {{TOC}}
      <div class="article-content">
        {{CONTENT}}
      </div>
      {{DISCLOSURE}}
    </article>
  </main>
  <footer class="min-footer">
    <div class="min-wrap min-footer-inner">
      <span>© {{AUTHOR}}</span>
      <a href="#top">Back to top ↑</a>
    </div>
  </footer>
</body>
</html>`,
    customCss: `:root {
  --ink: #202124;
  --cream: #ffffff;
  --paper: #f8fafc;
  --coral: #1a73e8;
  --yellow: #fbbc04;
  --sage: #e8f0fe;
  --line: #e5e7eb;
  --serif: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif;
  --sans: "DM Sans", -apple-system, BlinkMacSystemFont, sans-serif;
}
body.theme-minimal { background: #ffffff; color: #202124; font-family: var(--sans); }
.min-wrap { max-width: 780px; margin: 0 auto; padding: 0 24px; }
.min-header { border-bottom: 1px solid #e5e7eb; background: #ffffff; }
.min-header-inner { height: 64px; display: flex; align-items: center; justify-content: space-between; }
.min-brand { font-family: var(--serif); font-weight: 800; font-size: 16px; text-decoration: none; color: #202124; }
.min-nav { display: flex; gap: 20px; font-size: 14px; color: #5f6368; }
.min-nav a { text-decoration: none; color: inherit; }
.min-nav a:hover { color: #1a73e8; }
.min-main { padding: 56px 24px 88px; }
.min-hero { margin-bottom: 36px; border-bottom: 1px solid #e5e7eb; padding-bottom: 28px; }
.min-kicker { font-size: 13px; font-weight: 600; color: #1a73e8; margin: 0 0 12px; }
.min-title { font-family: var(--serif); font-size: clamp(32px, 5vw, 48px); line-height: 1.12; letter-spacing: -0.025em; margin: 0 0 16px; color: #202124; }
.min-lede { font-size: 18px; line-height: 1.65; color: #5f6368; margin: 0 0 18px; }
.min-byline { font-size: 13px; color: #5f6368; }
.article-content h2 { font-family: var(--serif); font-size: clamp(24px, 3.2vw, 32px); letter-spacing: -0.02em; margin-top: 44px; color: #202124; }
.article-content p { font-size: 16.5px; line-height: 1.78; color: #3c4043; }
.min-footer { border-top: 1px solid #e5e7eb; padding: 28px 0; font-size: 13px; color: #5f6368; }
.min-footer-inner { display: flex; justify-content: space-between; align-items: center; }
.min-footer a { color: #1a73e8; text-decoration: none; }`,
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
  },
  {
    id: 'midnight-tech-journal',
    name: 'Slate Tech Journal (Dark)',
    description: 'High-contrast dark slate magazine design for developer blogs, AI guides, and hardware reviews.',
    isBuiltIn: true,
    fontSummary: 'Plus Jakarta Sans + JetBrains Mono',
    swatches: {
      bg: '#0f172a',
      surface: '#1e293b',
      ink: '#f1f5f9',
      accent: '#38bdf8',
    },
    htmlTemplate: `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{{TITLE}}</title>
  <meta name="description" content="{{DESCRIPTION}}">
  <link rel="canonical" href="{{CANONICAL_URL}}">
  {{JSON_LD}}
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;600&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap" rel="stylesheet">
  {{SITE_CSS}}
</head>
<body class="theme-slate-dark">
  <header class="dk-header">
    <div class="dk-wrap dk-header-inner">
      <a class="dk-brand" href="../index.html">{{AUTHOR}}</a>
      <span class="dk-meta">{{CATEGORY}}</span>
    </div>
  </header>
  <main class="dk-wrap dk-main">
    <article>
      <header class="dk-hero">
        <p class="dk-kicker">{{CATEGORY}} · {{READ_TIME}} · {{DATE}}</p>
        <h1 class="dk-title">{{TITLE}}</h1>
        <p class="dk-lede">{{DESCRIPTION}}</p>
      </header>
      {{FEATURED_IMAGE}}
      {{TOC}}
      <div class="article-content">
        {{CONTENT}}
      </div>
      {{DISCLOSURE}}
    </article>
  </main>
  <footer class="dk-footer">
    <div class="dk-wrap">Published by {{AUTHOR}}</div>
  </footer>
</body>
</html>`,
    customCss: `:root {
  --ink: #f1f5f9;
  --cream: #0f172a;
  --paper: #1e293b;
  --coral: #38bdf8;
  --yellow: #fbbf24;
  --sage: #334155;
  --line: rgba(148, 163, 184, 0.22);
  --serif: "Plus Jakarta Sans", -apple-system, sans-serif;
  --sans: "DM Sans", -apple-system, sans-serif;
}
body.theme-slate-dark { background: #0f172a; color: #e2e8f0; font-family: var(--sans); }
.dk-wrap { max-width: 820px; margin: 0 auto; padding: 0 24px; }
.dk-header { border-bottom: 1px solid rgba(148,163,184,0.18); background: #0b1120; }
.dk-header-inner { height: 64px; display: flex; align-items: center; justify-content: space-between; }
.dk-brand { font-family: var(--serif); font-weight: 700; font-size: 16px; color: #f8fafc; text-decoration: none; }
.dk-meta { font-family: "JetBrains Mono", monospace; font-size: 12px; color: #94a3b8; }
.dk-main { padding: 52px 24px 88px; }
.dk-hero { margin-bottom: 36px; }
.dk-kicker { font-family: "JetBrains Mono", monospace; font-size: 12px; color: #38bdf8; margin: 0 0 14px; }
.dk-title { font-family: var(--serif); font-size: clamp(32px, 5vw, 50px); line-height: 1.1; letter-spacing: -0.025em; margin: 0 0 18px; color: #f8fafc; }
.dk-lede { font-size: 18px; line-height: 1.65; color: #cbd5e1; margin: 0; }
.article-content h2 { font-family: var(--serif); color: #f8fafc; font-size: clamp(24px, 3vw, 32px); margin-top: 44px; }
.article-content p, .article-content li { color: #cbd5e1; font-size: 16px; line-height: 1.78; }
.article-toc, .product-card, .callout-box, .takeaways-box, .disclosure { background: #1e293b !important; border-color: rgba(148,163,184,0.25) !important; color: #e2e8f0 !important; }
.comparison-table th { background: #1e293b !important; color: #f8fafc !important; }
.comparison-table td { background: #0f172a !important; color: #cbd5e1 !important; border-color: rgba(148,163,184,0.2) !important; }
.dk-footer { border-top: 1px solid rgba(148,163,184,0.18); padding: 28px 0; font-size: 13px; color: #94a3b8; }`,
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
  },
];

/**
 * Strips executable scripts, dangerous embeds, and inline event handlers from untrusted custom theme HTML
 * while preserving full layout markup, semantic tags, Google Font links, and CSS styles.
 */
export function sanitizeThemeHtml(rawHtml: string): string {
  if (!rawHtml || typeof rawHtml !== 'string') return '';
  let clean = rawHtml;
  // Remove <script> blocks (we inject JSON-LD and preview bridge safely afterwards)
  clean = clean.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
  // Remove dangerous embedded object/iframe/base tags
  clean = clean.replace(/<(iframe|object|embed|applet|base)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
  clean = clean.replace(/<(iframe|object|embed|applet|base)\b[^>]*\/?>/gi, '');
  // Remove meta refresh redirects
  clean = clean.replace(/<meta\b[^>]*http-equiv\s*=\s*["']?refresh["']?[^>]*>/gi, '');
  // Strip inline on* event handlers (onclick=, onerror=, onload=, etc.)
  clean = clean.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  // Neutralize javascript:, vbscript:, data:text/html URLs in href/src/action
  clean = clean.replace(
    /\b(href|src|action)\s*=\s*(["'])\s*(?:javascript|vbscript|data\s*:\s*text\/html)[^"']*\2/gi,
    '$1=$2#$2'
  );
  return clean;
}

/**
 * Sanitizes custom theme CSS so it cannot break out of a <style> block or run legacy CSS script expressions.
 */
export function sanitizeThemeCss(rawCss: string): string {
  if (!rawCss || typeof rawCss !== 'string') return '';
  return rawCss
    .replace(/<\/style/gi, '/* blocked */')
    .replace(/expression\s*\(/gi, '/* blocked */(')
    .replace(/url\s*\(\s*["']?\s*javascript:/gi, 'url(/* blocked */');
}

/**
 * Inspects which connector tokens are present inside a theme's HTML template.
 */
export function inspectThemeConnectors(htmlTemplate: string): {
  present: string[];
  missingRequired: string[];
  score: number;
} {
  const src = String(htmlTemplate || '');
  const present = THEME_CONNECTORS.filter((c) => src.includes(c.token)).map((c) => c.token);
  const missingRequired = THEME_CONNECTORS.filter((c) => c.required && !src.includes(c.token)).map(
    (c) => c.token
  );
  const score = Math.round((present.length / THEME_CONNECTORS.length) * 100);
  return { present, missingRequired, score };
}

/**
 * Deterministic converter: takes ANY pasted website HTML page (even without {{...}} placeholders)
 * and automatically wires up article connectors ({{TITLE}}, {{DESCRIPTION}}, {{CONTENT}}, {{TOC}}, {{SITE_CSS}}, etc.)
 * plus extracts color swatches!
 */
export function convertRawHtmlToTheme(
  rawHtml: string,
  themeName = 'Custom Website Theme'
): {
  htmlTemplate: string;
  customCss: string;
  swatches: ArticleTheme['swatches'];
  mappedConnectors: string[];
} {
  let html = sanitizeThemeHtml(rawHtml.trim());
  const mappedConnectors: string[] = [];

  // Extract inline <style> blocks into customCss if desired (keep them in head too via {{SITE_CSS}})
  const styleBlocks: string[] = [];
  const styleRegex = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
  let match: RegExpExecArray | null;
  while ((match = styleRegex.exec(html)) !== null) {
    if (match[1]?.trim()) styleBlocks.push(match[1].trim());
  }
  const combinedCss = sanitizeThemeCss(styleBlocks.join('\n\n'));

  // Detect rough swatches from CSS hex colors
  const hexes = (combinedCss.match(/#[0-9a-fA-F]{6}\b/g) || []).map((h) => h.toLowerCase());
  const uniqueHexes = Array.from(new Set(hexes));
  const swatches: ArticleTheme['swatches'] = {
    bg: uniqueHexes[0] || '#ffffff',
    surface: uniqueHexes[1] || '#f8fafc',
    ink: uniqueHexes[2] || '#202124',
    accent: uniqueHexes[3] || '#1a73e8',
  };

  // If user pasted a fragment (no <html> / <body>), wrap it in a clean document shell
  if (!/<html\b/i.test(html)) {
    const wrappedContent = html.includes('{{CONTENT}}')
      ? html
      : `${html}\n<main style="max-width:780px;margin:40px auto;padding:0 24px;">\n  <h1>{{TITLE}}</h1>\n  <p>{{DESCRIPTION}}</p>\n  {{TOC}}\n  <div class="article-content">{{CONTENT}}</div>\n  {{DISCLOSURE}}\n</main>`;
    html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{{TITLE}}</title>
  <meta name="description" content="{{DESCRIPTION}}">
  <link rel="canonical" href="{{CANONICAL_URL}}">
  {{JSON_LD}}
  {{SITE_CSS}}
</head>
<body>
${wrappedContent}
</body>
</html>`;
  } else {
    // 1. Replace <title>...</title> with {{TITLE}} if not already connected
    if (!html.includes('{{TITLE}}') && /<title\b[^>]*>[\s\S]*?<\/title>/i.test(html)) {
      html = html.replace(/<title\b[^>]*>[\s\S]*?<\/title>/i, '<title>{{TITLE}}</title>');
      mappedConnectors.push('{{TITLE}}');
    }

    // 2. Replace <meta name="description"> content
    if (!html.includes('{{DESCRIPTION}}')) {
      if (/<meta\b[^>]*name=["']description["'][^>]*>/i.test(html)) {
        html = html.replace(
          /<meta\b[^>]*name=["']description["'][^>]*>/i,
          '<meta name="description" content="{{DESCRIPTION}}">'
        );
        mappedConnectors.push('{{DESCRIPTION}}');
      } else if (/<\/head>/i.test(html)) {
        html = html.replace(/<\/head>/i, '  <meta name="description" content="{{DESCRIPTION}}">\n</head>');
        mappedConnectors.push('{{DESCRIPTION}}');
      }
    }

    // 3. Inject {{JSON_LD}} and {{SITE_CSS}} into <head> if missing
    if (!html.includes('{{JSON_LD}}') && /<\/head>/i.test(html)) {
      html = html.replace(/<\/head>/i, '  {{JSON_LD}}\n</head>');
      mappedConnectors.push('{{JSON_LD}}');
    }
    if (!html.includes('{{SITE_CSS}}') && /<\/head>/i.test(html)) {
      html = html.replace(/<\/head>/i, '  {{SITE_CSS}}\n</head>');
      mappedConnectors.push('{{SITE_CSS}}');
    }

    // 4. Replace first <h1>...</h1> inside body with {{TITLE}}
    if (/<h1\b[^>]*>[\s\S]*?<\/h1>/i.test(html)) {
      html = html.replace(/<h1(\b[^>]*)>[\s\S]*?<\/h1>/i, '<h1$1>{{TITLE}}</h1>');
      if (!mappedConnectors.includes('{{TITLE}}')) mappedConnectors.push('{{TITLE}}');
    }

    // 5. Replace <time>...</time> with {{DATE}}
    if (!html.includes('{{DATE}}') && /<time\b[^>]*>[\s\S]*?<\/time>/i.test(html)) {
      html = html.replace(/<time(\b[^>]*)>[\s\S]*?<\/time>/i, '<time$1>{{DATE}}</time>');
      mappedConnectors.push('{{DATE}}');
    }

    // 6. Wire {{CONTENT}} into <article>, <main>, or .article-content/.post-content if missing
    if (!html.includes('{{CONTENT}}')) {
      const contentContainerPatterns = [
        /(<div\b[^>]*class=["'][^"']*(?:article-content|post-content|entry-content|post-body|article-body)[^"']*["'][^>]*>)[\s\S]*?(<\/div>)/i,
        /(<article\b[^>]*>)[\s\S]*?(<\/article>)/i,
        /(<main\b[^>]*>)[\s\S]*?(<\/main>)/i,
      ];

      let inserted = false;
      for (const rx of contentContainerPatterns) {
        if (rx.test(html)) {
          html = html.replace(
            rx,
            `$1\n      <p style="opacity:0.75;font-size:0.875rem;margin-bottom:0.5rem;">{{CATEGORY}} · {{READ_TIME}} · {{DATE}}</p>\n      <h1>{{TITLE}}</h1>\n      <p>{{DESCRIPTION}}</p>\n      {{FEATURED_IMAGE}}\n      {{TOC}}\n      <div class="article-content">\n        {{CONTENT}}\n      </div>\n      {{DISCLOSURE}}\n    $2`
          );
          inserted = true;
          break;
        }
      }

      if (!inserted && /<\/body>/i.test(html)) {
        html = html.replace(
          /<\/body>/i,
          `<main style="max-width:780px;margin:40px auto;padding:0 24px;">\n  <p>{{CATEGORY}} · {{READ_TIME}} · {{DATE}}</p>\n  <h1>{{TITLE}}</h1>\n  <p>{{DESCRIPTION}}</p>\n  {{FEATURED_IMAGE}}\n  {{TOC}}\n  <div class="article-content">{{CONTENT}}</div>\n  {{DISCLOSURE}}\n</main>\n</body>`
        );
      }
      mappedConnectors.push('{{CONTENT}}', '{{TOC}}', '{{DISCLOSURE}}');
    }
  }

  const finalCheck = inspectThemeConnectors(html);
  return {
    htmlTemplate: html,
    customCss: '',
    swatches,
    mappedConnectors: Array.from(new Set([...mappedConnectors, ...finalCheck.present])),
  };
}

/**
 * Renders an article inside a custom ArticleTheme by safely replacing all {{CONNECTOR}} placeholders.
 */
export function renderArticleWithThemeTemplate(params: {
  theme: ArticleTheme;
  article: ArticleData;
  baseComponentCss: string;
  tocHtml: string;
  sectionsHtml: string;
  schemaMarkup: string;
  bridgeScript: string;
  layoutPreset?: import("./articleLayoutPlan").ArticleLayoutPreset;
}): string {
  const { theme, article, baseComponentCss, tocHtml, sectionsHtml, schemaMarkup, bridgeScript } = params;
  const slug = slugify(article.slug || article.title);
  const base = (article.canonicalBase || '').replace(/\/$/, '');
  const canonicalUrl = articlePermalink(article);

  const safeCustomCss = sanitizeThemeCss(theme.customCss || '');
  const combinedCssTag = `<style>\n${baseComponentCss}\n${safeCustomCss ? `\n/* Custom Theme Styles: ${theme.name.replace(/\*\//g, '')} */\n${safeCustomCss}` : ''}\n</style>`;

  const safeFeaturedUrl = safeEditorialImageUrl(article.featuredImageUrl);
  const featuredImageHtml = featuredImageFigure(article);

  const disclosureHtml = article.affiliateDisclosure
    ? `<aside class="disclosure"><strong>Disclosure:</strong> Some links in this article may be affiliate links. If you choose to buy through them, we may earn a small commission at no extra cost to you.</aside>`
    : '';

  const jsonLdTag = `<script type="application/ld+json">\n${schemaMarkup}\n</script>`;

  let output = sanitizeThemeHtml(theme.htmlTemplate || '');
  if(params.layoutPreset)output=output.replace(/<article\b([^>]*)>/i,(_m,attrs)=>'<article'+attrs.replace(/\sdata-brief-layout=["'][^"']*["']/gi,'')+' data-brief-layout="'+params.layoutPreset+'">');

  // Safe token map (text fields escaped, trusted generated HTML blocks injected cleanly)
  const replacements: Record<string, string> = {
    '{{TITLE}}': escapeHtml(article.title || 'Untitled Article'),
    '{{DESCRIPTION}}': escapeHtml(article.description || ''),
    '{{CATEGORY}}': escapeHtml(article.category || 'Editorial'),
    '{{READ_TIME}}': escapeHtml(article.readTime || '5 min read'),
    '{{AUTHOR}}': escapeHtml(article.author || 'Editorial team'),
    '{{SITE_NAME}}': escapeHtml(article.heroLabel || theme.siteName || ''),
    '{{DATE}}': escapeHtml(article.date || new Date().toISOString().slice(0, 10)),
    '{{CANONICAL_URL}}': escapeHtml(canonicalUrl),
    '{{SLUG}}': escapeHtml(slug),
    '{{FEATURED_IMAGE_URL}}': escapeHtml(safeFeaturedUrl),
    '{{FEATURED_IMAGE}}': featuredImageHtml,
    '{{TOC}}': tocHtml,
    '{{CONTENT}}': sectionsHtml,
    '{{DISCLOSURE}}': disclosureHtml,
    '{{JSON_LD}}': jsonLdTag,
    '{{SITE_CSS}}': combinedCssTag,
  };

  for (const [token, value] of Object.entries(replacements)) {
    output = output.split(token).join(value);
  }

  output = output.replace(/<a\b([^>]*?)\bhref=(['"])([^'"]*)\2([^>]*)>/gi,(match,before,quote,href,after)=>/^(?:https?:\/\/|#|mailto:)/i.test(href)?match:`<a${before}${after}>`);
  if(!canonicalUrl)output=output.replace(/<link\b[^>]*rel=["']canonical["'][^>]*>/gi,'');
  // Ensure CSS is injected even if the user forgot {{SITE_CSS}}
  if (!theme.htmlTemplate.includes('{{SITE_CSS}}')) {
    if (/<\/head>/i.test(output)) {
      output = output.replace(/<\/head>/i, `${combinedCssTag}\n</head>`);
    } else {
      output = `${combinedCssTag}\n${output}`;
    }
  }

  // Inject our trusted split-editor preview sync bridge before </body>
  if (bridgeScript) {
    if (/<\/body>/i.test(output)) {
      output = output.replace(/<\/body>/i, `${bridgeScript}\n</body>`);
    } else {
      output = `${output}\n${bridgeScript}`;
    }
  }

  return output;
}

const THEMES_STORAGE_KEY = 'ff_saved_article_themes_v1';
const ACTIVE_THEME_STORAGE_KEY = 'ff_active_article_theme_id_v1';

export function loadLocalCustomThemes(): ArticleTheme[] {
  try {
    const raw = localStorage.getItem(THEMES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (t) => t && typeof t.id === 'string' && typeof t.name === 'string' && !t.isBuiltIn
    );
  } catch (error) { console.error('Error in src.utils.themeEngine.ts:', error);
    return [];
  }
}

export function saveLocalCustomThemes(customThemes: ArticleTheme[]): void {
  try {
    const onlyCustom = customThemes.filter((t) => !t.isBuiltIn);
    localStorage.setItem(THEMES_STORAGE_KEY, JSON.stringify(onlyCustom));
  } catch (error) { console.error('Error in src.utils.themeEngine.ts:', error);
    // Storage full or restricted
  }
}

export function loadActiveThemeId(): string {
  try {
    return localStorage.getItem(ACTIVE_THEME_STORAGE_KEY) || DEFAULT_THEME_ID;
  } catch (error) { console.error('Error in src.utils.themeEngine.ts:', error);
    return DEFAULT_THEME_ID;
  }
}

export function saveActiveThemeId(themeId: string): void {
  try {
    localStorage.setItem(ACTIVE_THEME_STORAGE_KEY, themeId);
  } catch (error) { console.error('Error in src.utils.themeEngine.ts:', error);
    // Ignore
  }
}

/** Import the portable theme's reviewed fields rather than trusting arbitrary JSON. */
export function importThemeProfile(value:unknown,id:string,now:string):ArticleTheme {
 if(!value||typeof value!=='object')throw new Error('Invalid theme JSON file.');
 const p=value as Record<string,unknown>;
 if(typeof p.name!=='string'||p.name.trim().length<2||typeof p.htmlTemplate!=='string'||p.htmlTemplate.length>500000||(typeof p.customCss==='string'&&p.customCss.length>150000))throw new Error('Invalid theme JSON file.');
 const clean=(v:unknown,max:number)=>typeof v==='string'?v.trim().slice(0,max):'';
 const variant=normalizedLayoutVariant(p.layoutVariant,p.id);
 const palette=variant?{bg:'#f8f6f0',surface:'#fffdfa',ink:'#242321',accent:'#984b40'}:{bg:'#ffffff',surface:'#f8fafc',ink:'#202124',accent:'#1a73e8'};
 const swatches={...palette};
 if((!variant||p.htmlTemplate.trim())&&p.swatches&&typeof p.swatches==='object'){
   for(const k of Object.keys(swatches) as (keyof typeof swatches)[]){
     const v=(p.swatches as Record<string,unknown>)[k];
     if(typeof v==='string'&&/^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(v))swatches[k]=v;
   }
 }
 const base=normalizedSiteBase(clean(p.siteBaseUrl,2048));
 return {id,name:clean(p.name,80),description:clean(p.description,220)||'Imported custom theme',isBuiltIn:false,
   layoutVariant:variant,siteName:clean(p.siteName,100)||undefined,siteBaseUrl:base||undefined,siteAuthor:clean(p.siteAuthor,100)||undefined,
   siteArticleDirectory:typeof p.siteArticleDirectory==='string'?normalizedArticleDirectory(p.siteArticleDirectory.slice(0,100)):undefined,
   siteAdSlotsDefault:typeof p.siteAdSlotsDefault==='boolean'?p.siteAdSlotsDefault:undefined,
   htmlTemplate:sanitizeThemeHtml(p.htmlTemplate),customCss:sanitizeThemeCss(clean(p.customCss,150000)),
   fontSummary:variant&&!p.htmlTemplate.trim()?'Baskerville / Palatino + system sans':clean(p.fontSummary,80)||'Custom Typography',swatches,createdAt:now,updatedAt:now};
}
