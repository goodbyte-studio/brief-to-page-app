import { articlePermalink, foundForwardNavigation, usesFoundForwardLayout } from './siteProfile';
import { buildAndValidateArticleSchema, publicationDate, publicationImageUrl, safePublicationLink } from './seoSuite';
import { featuredImageFigure, renderMediaCredit, safeEditorialImageUrl } from './mediaRights';
import { renderRelatedVideos } from './publicationExtras';
import {planArticleLayout,type PlannedSection} from './articleLayoutPlan';
import {resolveArticleAds,planAdPlacements,renderReservedAdSlot} from './adLayout';
import {assertNoPendingProjection,projectPendingMediaForPreview} from './pendingArticleMedia';
import { ArticleData, ArticleTheme, Section } from '../types';
import { escapeHtml, formatRichText, slugify } from './markdown';
import { BUILTIN_FOUND_FORWARD_ID, renderArticleWithThemeTemplate } from './themeEngine';

/**
 * Returns the exact Editorial blog.css styles matching the live website at
 * https://example.com/blog/blog.css plus enhancements for TOC and comparison.
 */
export function generateFoundForwardCss(): string {
  return `:root {
  --ink: #173a36;
  --cream: #f8f4ec;
  --paper: #fffdf8;
  --coral: #ed765c;
  --yellow: #f7c95c;
  --sage: #c9d8c7;
  --line: rgba(23, 58, 54, .18);
  --serif: "Playfair Display", Georgia, serif;
  --sans: "DM Sans", Arial, sans-serif;
}

* { box-sizing: border-box; }
html { scroll-behavior: smooth; }
a:focus-visible, button:focus-visible { outline:2px solid currentColor; outline-offset:3px; }
article, .article-header, .article-content { min-width:0; overflow-wrap:anywhere; }
article img { max-width:100%; height:auto; }
.article-content pre { max-width:100%; overflow-x:auto; white-space:pre; }
body {
  margin: 0;
  color: var(--ink);
  background: var(--cream);
  font-family: var(--sans);
  -webkit-font-smoothing: antialiased;
}

a { color: inherit; }

/* Journal Header */
.journal-header, .journal-footer {
  max-width: 1180px;
  margin: auto;
  padding: 26px 34px;
  display: flex;
  align-items: center;
  gap: 28px;
}

.journal-header {
  border-bottom: 1px solid var(--line);
  justify-content: space-between;
}

.brand {
  display: inline-flex;
  align-items: center;
  gap: 11px;
  font-size: 12px;
  letter-spacing: .08em;
  text-transform: uppercase;
  font-weight: 700;
  text-decoration: none;
}

.brand i {
  font-family: var(--serif);
  font-size: 17px;
  text-transform: lowercase;
}

.brand-mark {
  width: 32px;
  height: 32px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: var(--coral);
  color: var(--cream);
  font-family: var(--serif);
  font-size: 17px;
}

.brand-mark span { color: var(--yellow); }

.journal-nav {
  display: flex;
  gap: 24px;
  font-size: 13px;
}

.journal-nav a, .journal-footer a {
  text-decoration: none;
  transition: color 0.15s ease;
}

.journal-nav a:hover, .journal-footer a:hover {
  color: var(--coral);
}

/* Main Container */
.journal-main {
  max-width: 1080px;
  margin: auto;
  padding: 76px 34px 100px;
}

.journal-hero {
  max-width: 700px;
  margin-bottom: 58px;
}

.eyebrow {
  color: #5d7772;
  text-transform: uppercase;
  font-size: 11px;
  letter-spacing: .14em;
  font-weight: 700;
  margin-bottom: 14px;
}

h1, h2, h3 {
  font-family: var(--serif);
  font-weight: 600;
  letter-spacing: -.045em;
  line-height: 1.05;
}

h1 {
  font-size: clamp(44px, 7vw, 76px);
  margin: 18px 0 22px;
}

h1 em, h2 em {
  color: var(--coral);
  font-style: italic;
  font-weight: 500;
}

h2 {
  font-size: clamp(30px, 4.5vw, 48px);
  margin: 0 0 18px;
  scroll-margin-top: 40px;
}

h3 {
  font-size: 24px;
  margin: 12px 0;
}

.lede {
  color: #58716c;
  font-size: 17px;
  line-height: 1.75;
  max-width: 630px;
}

/* Clickable Numbered Table of Contents / Index Widget */
.article-toc {
  background: var(--paper);
  border: 1px solid var(--line);
  padding: 24px 28px;
  margin: 36px 0 48px;
  border-radius: 4px;
  box-shadow: 0 4px 18px rgba(23, 58, 54, 0.04);
}

.toc-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;
  border-bottom: 1px solid var(--line);
  padding-bottom: 10px;
}

.toc-title {
  font-family: var(--serif);
  font-size: 18px;
  font-weight: 600;
  color: var(--ink);
}

.toc-count {
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: #5d7772;
}

.toc-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 20px;
  list-style: none;
  padding: 0;
  margin: 0;
}

.toc-item {
  display: flex;
  align-items: baseline;
  gap: 10px;
  text-decoration: none;
  padding: 6px 8px;
  border-radius: 3px;
  transition: background 0.15s ease;
  font-size: 14px;
  color: var(--ink);
}

.toc-item:hover {
  background: var(--cream);
  color: var(--coral);
}

.toc-num {
  font-family: var(--serif);
  font-weight: 700;
  font-size: 13px;
  color: var(--coral);
  width: 22px;
  flex-shrink: 0;
}

.toc-label {
  font-weight: 500;
  line-height: 1.4;
}

/* Post Cards */
.post-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 18px;
}

.post-card {
  background: var(--paper);
  padding: 28px;
  display: flex;
  flex-direction: column;
  min-height: 330px;
  text-decoration: none;
  transition: transform .2s ease, box-shadow .2s ease;
  border-radius: 2px;
}

.post-card:hover {
  transform: translateY(-5px);
  box-shadow: 0 12px 28px rgba(23,58,54,.08);
}

.post-card .post-tag {
  color: var(--coral);
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: .12em;
  font-weight: 700;
  margin-bottom: 8px;
}

.post-card h2 {
  font-size: 24px;
  margin: 0 0 10px;
  line-height: 1.25;
}

.post-card p {
  color: #68817b;
  font-size: 14px;
  line-height: 1.65;
  margin: 0 0 16px;
}

.post-card .read-more {
  margin-top: auto;
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: .1em;
  font-weight: 700;
  color: var(--ink);
}

/* Article Page */
.article {
  max-width: 780px;
  margin: auto;
}

.article-header {
  border-bottom: 1px solid var(--line);
  padding-bottom: 34px;
  margin-bottom: 40px;
}

.article-header h1 {
  font-size: clamp(38px, 6vw, 64px);
  margin: 16px 0 20px;
  line-height: 1.1;
}

.article-meta {
  color: #68817b;
  font-size: 17px;
  line-height: 1.65;
}

.article-byline {
  color: #526d68;
  flex-wrap: wrap;
  font-size: 13px;
  margin-top: 14px;
  display: flex;
  gap: 12px;
  align-items: center;
}

.article-back {
  display: inline-block;
  margin-bottom: 35px;
  color: var(--coral);
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: .1em;
  font-weight: 700;
  text-decoration: none;
}

.article-back:hover {
  text-decoration: underline;
}

.article-content {
  font-family: Georgia, serif;
  font-size: 18px;
  line-height: 1.8;
  color: var(--ink);
}

.article-content h2 {
  font-size: 32px;
  margin: 52px 0 18px;
  line-height: 1.25;
}

.article-content h3 {
  font-size: 24px;
  margin: 32px 0 12px;
}

.article-content p, .article-content ul {
  margin: 0 0 24px;
}

.article-content ul {
  padding-left: 24px;
}

.article-content li {
  margin-bottom: 8px;
}

.article-content a {
  color: var(--coral);
  text-decoration: underline;
}

.jump-top {
  display: inline-block;
  font-family: var(--sans);
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: #79958e;
  text-decoration: none;
  margin-top: 14px;
}

.jump-top:hover {
  color: var(--coral);
}

/* Curated Affiliate Product Pick Box */
.product-card {
  font-family: var(--sans);
  background: var(--paper);
  border: 1px solid var(--line);
  padding: 30px;
  margin: 48px 0;
  border-radius: 4px;
  box-shadow: 0 4px 24px rgba(23, 58, 54, 0.05);
  scroll-margin-top: 50px;
}

.product-card-top {
  display: flex;
  gap: 24px;
  margin-bottom: 20px;
}

.product-card-media {
  width: 180px;
  height: 180px;
  flex-shrink: 0;
  border-radius: 4px;
  overflow: hidden;
  background: white;
  border: 1px solid var(--line);
}

.product-card-media img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.product-card-info {
  flex: 1;
}

.product-card-badge {
  display: inline-block;
  background: var(--sage);
  color: var(--ink);
  font-size: 10px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: .12em;
  padding: 4px 10px;
  border-radius: 2px;
  margin-bottom: 10px;
}

.product-card-title {
  font-family: var(--serif);
  font-size: 26px;
  font-weight: 600;
  letter-spacing: -.03em;
  margin: 0 0 8px;
  color: var(--ink);
}

.product-card-price {
  font-size: 18px;
  font-weight: 700;
  color: var(--coral);
  margin-bottom: 14px;
}

.product-card-verdict {
  font-family: Georgia, serif;
  font-size: 16px;
  line-height: 1.75;
  color: #4b6660;
  margin-bottom: 20px;
}

.product-pros-cons {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
  background: #fdfbf7;
  border: 1px dashed var(--line);
  padding: 16px;
  border-radius: 3px;
  margin-bottom: 24px;
}

.product-pros-cons h4 {
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: .08em;
  margin: 0 0 8px;
  font-family: var(--sans);
}

.product-pros h4 { color: #2e6a4f; }
.product-cons h4 { color: #a63d2e; }

.product-pros-cons ul {
  margin: 0;
  padding-left: 18px;
  font-size: 13px;
  line-height: 1.55;
  color: #55706a;
}

.product-card-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  border-top: 1px solid var(--line);
  padding-top: 18px;
  margin-top: 8px;
}

.product-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  background: var(--coral);
  color: var(--cream) !important;
  text-decoration: none !important;
  font-weight: 700;
  font-size: 13px;
  text-transform: uppercase;
  letter-spacing: .08em;
  padding: 12px 24px;
  border-radius: 3px;
  transition: transform 0.15s ease, background 0.15s ease;
}

.product-btn:hover {
  background: #e26247;
  transform: translateY(-1px);
}

/* Article Note */
.article-note {
  font-family: var(--sans);
  background: var(--sage);
  padding: 22px 26px;
  margin: 36px 0;
  font-size: 15px;
  line-height: 1.65;
  border-radius: 3px;
}

.article-note strong {
  display: block;
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: .1em;
  margin-bottom: 6px;
  color: var(--ink);
}

/* Key Takeaways Box */
.takeaways-box {
  font-family: var(--sans);
  background: var(--paper);
  border: 1px solid var(--line);
  border-top: 3px solid var(--coral);
  padding: 24px 28px;
  margin: 36px 0;
  border-radius: 3px;
  scroll-margin-top: 40px;
}

.takeaways-box h2, .takeaways-box h3 {
  font-family: var(--serif);
  margin: 0 0 14px;
  font-size: 20px;
}

.takeaways-box ul {
  margin: 0;
  padding-left: 20px;
  font-size: 15px;
  line-height: 1.7;
  color: #55706a;
}

/* Comparison Table */
.comparison-wrap {
  overflow-x: auto;
  margin: 40px 0;
  border: 1px solid var(--line);
  background: var(--paper);
  border-radius: 3px;
  scroll-margin-top: 40px;
}

.comparison-table {
  width: 100%;
  border-collapse: collapse;
  font-family: var(--sans);
  font-size: 14px;
  text-align: left;
}

.comparison-table th {
  background: #ede6da;
  padding: 14px 16px;
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: .08em;
  border-bottom: 1px solid var(--line);
}

.comparison-table td {
  padding: 14px 16px;
  border-bottom: 1px solid var(--line);
  vertical-align: middle;
  color: #4b6660;
}

.comparison-thumb {
  width: 44px;
  height: 44px;
  object-fit: cover;
  border-radius: 3px;
  border: 1px solid var(--line);
  margin-right: 10px;
  vertical-align: middle;
}

.table-buy-btn {
  display: inline-block;
  background: var(--ink);
  color: var(--cream) !important;
  text-decoration: none !important;
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  padding: 6px 12px;
  border-radius: 2px;
  white-space: nowrap;
}

.table-buy-btn:hover {
  background: var(--coral);
}

/* FAQ Accordion */
.faq-wrap {
  margin: 44px 0;
  scroll-margin-top: 40px;
}

.faq-item {
  font-family: var(--sans);
  border: 1px solid var(--line);
  background: var(--paper);
  margin-bottom: 12px;
  border-radius: 3px;
  overflow: hidden;
}

.faq-question {
  padding: 16px 20px;
  font-family: var(--serif);
  font-size: 18px;
  font-weight: 600;
  cursor: pointer;
}

.faq-answer {
  padding: 0 20px 18px;
  font-size: 15px;
  line-height: 1.65;
  color: #55706a;
}

/* Image & Caption */
.article-figure {
  margin: 38px 0;
}

.article-figure img {
  width: 100%;
  height: auto;
  border-radius: 2px;
  border: 1px solid var(--line);
  display: block;
}

.article-figure figcaption {
  font-family: var(--sans);
  font-size: 12px;
  color: #79958e;
  text-align: center;
  margin-top: 10px;
}

/* Disclosure */
.disclosure {
  margin-top: 48px;
  padding: 18px 20px;
  border-left: 3px solid var(--coral);
  background: rgba(237,118,92,.08);
  color: #58716c;
  font-size: 13px;
  line-height: 1.65;
}

/* Tutorial / How-To Steps */
.tutorial-wrap {
  margin: 40px 0;
  scroll-margin-top: 40px;
}
.tutorial-steps-list {
  display: flex;
  flex-direction: column;
  gap: 18px;
  margin-top: 20px;
}
.tutorial-step-card {
  display: flex;
  gap: 18px;
  background: var(--paper);
  border: 1px solid var(--line);
  padding: 22px;
  border-radius: 4px;
}
.step-badge {
  flex-shrink: 0;
  width: 72px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--ink);
  color: var(--cream);
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: .08em;
  border-radius: 2px;
}
.step-content {
  flex: 1;
}
.step-title {
  margin: 0 0 8px;
  font-family: var(--serif);
  font-size: 19px;
  font-weight: 600;
}
.step-instruction {
  margin: 0;
  font-size: 15px;
  line-height: 1.65;
  color: #4b6660;
}
.step-tip {
  margin-top: 12px;
  padding: 10px 14px;
  background: #f0f7ee;
  border-left: 3px solid #2e6a4f;
  font-size: 13px;
  color: #2e6a4f;
  border-radius: 2px;
}
.pros-cons-matrix {
  margin: 40px 0;
  scroll-margin-top: 40px;
}

.section-refs { font: 13px/1.6 var(--sans); margin: -16px 0 28px; }
.article-sources { border-top: 1px solid var(--line); margin-top: 40px; font: 15px/1.8 var(--sans); overflow-wrap: anywhere; }
.article-sources li { scroll-margin-top: 40px; margin-bottom: 8px; }
.article-sources li:target { background: #f4ecda; }
.comparison-wrap h2 { padding: 0 16px; }
.article-content { overflow-wrap: anywhere; }
.comparison-table { min-width: 640px; }

/* Editorial layout presets from actual authored blocks; no generated claims or reordered content. */
[data-brief-layout="comparison"] { max-width: 1040px; }
[data-brief-layout="comparison"] .content-block, [data-brief-layout="comparison"] .article-header, [data-brief-layout="comparison"] .faq-wrap { max-width: 780px; margin-left:auto; margin-right:auto; }
[data-brief-layout="comparison"] .comparison-wrap { margin-top:2rem; border-radius:10px; max-width:100%; }
[data-brief-layout="comparison"] .comparison-table { min-width:720px; }
[data-at-a-glance="true"] { box-shadow:0 0 0 2px var(--line); border-radius:8px; }
[data-brief-layout="buying-guide"] .product-card { border-radius:12px; padding:clamp(18px,4vw,32px); }
[data-brief-layout="buying-guide"] .product-card-actions { display:flex; flex-wrap:wrap; gap:12px; align-items:center; }
[data-brief-layout="buying-guide"] .product-btn, [data-brief-layout="product-review"] .product-btn, [data-brief-layout="comparison"] .table-buy-btn { min-height:44px; display:inline-flex; align-items:center; justify-content:center; }
[data-brief-layout="product-review"] .product-card { display:grid; gap:16px; border-radius:12px; }
[data-brief-layout="product-review"] .product-pros-cons { grid-template-columns:repeat(2,minmax(0,1fr)); }
[data-brief-layout="how-to"] .tutorial-steps-list { padding:0; list-style:none; }
[data-brief-layout="how-to"] .tutorial-step-card { position:relative; border-left:3px solid var(--coral); padding:1.25rem; }
[data-brief-layout="deep-explainer"] .content-block { max-width:70ch; margin-inline:auto; }
[data-brief-layout="trend-editorial"] .article-byline { border-inline-start:3px solid var(--coral); padding-inline-start:1rem; }
[data-brief-layout="trend-editorial"] .content-block { border-inline-start:1px solid var(--line); padding-inline-start:1.25rem; }
[data-brief-layout] .comparison-wrap { overflow-x:auto; }
[data-brief-layout] .comparison-wrap:focus-visible { outline:2px solid currentColor;outline-offset:4px; }
[data-brief-layout] .product-card-title { margin:0 0 12px; }
[data-brief-layout] .takeaways-box h2 { font-size:22px; margin:0 0 14px; }
[data-brief-layout] .faq-item summary { min-height:44px; }
@media(max-width:760px){
 [data-brief-layout] .product-card-top { flex-direction:column; }
 [data-brief-layout] .product-pros-cons, [data-brief-layout="product-review"] .product-pros-cons { grid-template-columns:1fr; }
 [data-brief-layout="buying-guide"] .product-card-actions { flex-direction:column;align-items:stretch; }
 [data-brief-layout] .tutorial-step-card { gap:12px; }
 [data-brief-layout="trend-editorial"] .content-block { padding-inline-start:.7rem; }
}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto} [data-brief-layout] *{scroll-behavior:auto!important;transition:none!important;animation:none!important}}
/* Journal Footer */
.journal-footer {
  border-top: 1px solid var(--line);
  justify-content: space-between;
  color: #68817b;
  font-size: 12px;
}

@media (max-width: 760px) {
  .journal-header, .journal-footer {
    padding: 20px;
    flex-wrap: wrap;
  }
  .journal-nav {
    order: 3;
    width: 100%;
    justify-content: space-between;
    gap: 10px;
  }
  .journal-main {
    padding: 52px 20px 70px;
  }
  .post-grid {
    grid-template-columns: 1fr;
  }
  .post-card {
    min-height: 0;
  }
  .toc-grid {
    grid-template-columns: 1fr;
  }
  .product-card-top {
    flex-direction: column;
  }
  .product-card-media {
    width: 100%;
    height: 200px;
  }
  .product-pros-cons {
    grid-template-columns: 1fr;
  }
  .tutorial-step-card {
    flex-direction: column;
    gap: 12px;
  }
}
`;
}

/** The approved native v5 palette; does not load remote fonts or custom CSS. */
export function generateFoundForwardV5Css():string {
  const colors=[["#5d7772","var(--muted)"],["#58716c","var(--muted)"],["#68817b","var(--muted)"],["#526d68","var(--muted)"],["#79958e","var(--muted)"],["#4b6660","var(--muted)"],["#55706a","var(--muted)"],["#e26247","#8b3d31"],["#fdfbf7","var(--surface)"],["#ede6da","var(--line)"],["var(--paper)","var(--surface)"],["#f0f7ee","var(--accent-soft)"],["#f4ecda","var(--accent-soft)"]];
  let css=generateFoundForwardCss();
  for(const [from,to] of colors)css=css.split(from).join(to);
  return css+`
/* Found & Forward v5: effective compact-catalog palette and article chrome. */
:root{--paper:#f8f6f0;--surface:#fffdfa;--ink:#242321;--muted:#67625a;--line:#dedbd2;--accent:#984b40;--accent-soft:#eee6df;--button:#262521;--button-text:#fffdfa;--focus:#185abd;--cream:var(--paper);--coral:var(--accent);--serif:"Baskerville","Palatino Linotype",Palatino,Georgia,serif;--sans:Inter,"Segoe UI",system-ui,sans-serif;color-scheme:light}
@media(prefers-color-scheme:dark){:root{--paper:#211f1d;--surface:#2a2725;--ink:#f8f6f0;--muted:#c7beb0;--line:#4d4843;--accent:#edac98;--accent-soft:#44342f;--button:#f5eee4;--button-text:#242321;color-scheme:dark}.product-pros h4{color:#9bc6a8}.product-cons h4{color:#edac98}}
html{scroll-padding-top:110px}
body{background:var(--paper);color:var(--ink);font-family:var(--sans)}
a:focus-visible,button:focus-visible{outline:3px solid var(--focus);outline-offset:3px}
.journal-header{position:sticky;top:0;z-index:20;background:var(--paper);border-bottom:1px solid var(--line);max-width:none;padding:0;display:block}
.journal-header-inner{display:flex;align-items:center;justify-content:space-between;max-width:1320px;padding:14px 28px;margin:auto;gap:24px}
.journal-header .brand{display:inline-flex;align-items:center;gap:10px;font-family:var(--serif);font-size:25px;font-weight:700;letter-spacing:-.035em;text-transform:none;min-width:0;max-width:100%;overflow-wrap:anywhere}
.journal-header .brand-mark{display:grid;place-items:center;position:relative;flex:none;width:34px;height:34px;border-radius:50%;background:var(--ink);color:var(--paper);font:800 18px/1 var(--sans);letter-spacing:-2px}
.journal-header .brand-mark span{position:absolute;top:4px;right:5px;font-size:12px;color:var(--accent-soft)}
.journal-header .journal-nav{display:flex;align-items:center;gap:26px;font-size:14px;font-weight:600;flex-wrap:wrap;min-width:0}
.journal-nav a,.journal-footer a{text-decoration:none}
.journal-nav a:hover,.journal-footer a:hover{color:var(--accent);text-decoration:underline;text-underline-offset:3px}
.journal-main{max-width:1320px;padding:20px 28px 50px}
.article{max-width:760px;margin:20px auto 0;background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:35px}
.article-header .journal-nav{display:flex;align-items:center;flex-wrap:wrap;font-size:12px;gap:8px;margin-bottom:22px;color:var(--muted);min-width:0}
.article-header .journal-nav span[aria-current]{overflow-wrap:anywhere;min-width:0}
.article-header h1{font-family:var(--serif);font-size:clamp(36px,4vw,56px);letter-spacing:-.04em;line-height:1.08}
.article-content h2,.article-content h3,.product-card-verdict{font-family:var(--serif)}
.product-cta,.ff-floating-cta{background:var(--button);color:var(--button-text)!important;border-radius:8px}
.product-cta:hover,.ff-floating-cta:hover{background:var(--button);opacity:.89}
.ff-floating-bar{background:var(--surface)!important;border-top-color:var(--accent)!important}.ff-floating-badge{background:var(--accent)!important;color:var(--surface)!important}.ff-floating-price{color:var(--accent)!important}.ff-floating-name{color:var(--ink)!important}.ff-floating-close{color:var(--muted)!important}
.journal-footer{display:grid;grid-template-columns:1fr 1fr;max-width:none;padding:30px max(38px,calc((100% - 1364px)/2));gap:15px;background:var(--surface);color:var(--muted);border-top:1px solid var(--line)}
.journal-footer nav{display:flex;align-items:center;justify-content:flex-end;gap:17px;flex-wrap:wrap;font-size:13px;min-width:0}
@media(max-width:1024px){.journal-header-inner,.journal-main{padding-left:20px;padding-right:20px}}
@media(max-width:760px){.journal-header-inner{display:grid;grid-template-columns:1fr auto;padding:10px 14px;gap:10px}.journal-header .brand{font-size:22px;grid-column:1/-1}.journal-header .journal-nav{grid-column:1/-1;grid-row:2;justify-content:space-between;border-top:1px solid var(--line);padding-top:9px;font-size:13px;gap:10px}.journal-main{padding:8px 14px 32px}.article{padding:20px;margin:8px auto}.article-header .journal-nav{gap:6px;justify-content:flex-start}.journal-footer{padding:22px 15px;grid-template-columns:1fr}.journal-footer nav{justify-content:flex-start;gap:14px}}
@media(max-width:350px){.journal-header .brand{font-size:19px}}
`;
}

/**
 * Builds the Clickable Numbered Table of Contents / Index navigation.
 * Clicking each numbered item redirects / smoothly scrolls to that section!
 */
export function generateTableOfContents(sections: Section[]): string {
  const eligible = sections.map((sec, idx) => {
    let label = '';
    if (sec.type === 'key_takeaways') label = sec.heading || 'At a Glance & Summary';
    else if (sec.type === 'comparison_table') label = sec.heading || 'Side-by-Side Comparison Matrix';
    else if (sec.type === 'product_pick') label = sec.productName ? `${sec.productName} Review` : (sec.heading || `Product Pick #${idx + 1}`);
    else if (sec.type === 'heading_text') label = sec.heading || `Section #${idx + 1}`;
    else if (sec.type === 'how_to_steps') label = sec.heading || 'Step-by-Step Instructions';
    else if (sec.type === 'pros_cons') label = sec.heading || 'Pros & Cons Breakdown';
    else if (sec.type === 'faq') label = sec.heading || 'Frequently Asked Questions';
    else if (sec.type === 'callout') label = sec.calloutTitle || 'Editorial Perspective';
    return {
      id: `section-${idx + 1}`,
      num: String(idx + 1).padStart(2, '0'),
      label
    };
  }).filter(item => Boolean(item.label));

  if (eligible.length <= 1) return '';

  const itemsHtml = eligible.map(item => `
        <li>
          <a class="toc-item" href="#${escapeHtml(item.id)}">
            <span class="toc-num">${item.num}</span>
            <span class="toc-label">${escapeHtml(item.label)}</span>
          </a>
        </li>`).join('');

  return `
    <nav class="article-toc" aria-label="Table of Contents">
      <div class="toc-header">
        <span class="toc-title">In this guide</span>
        <span class="toc-count">${eligible.length} sections</span>
      </div>
      <ol class="toc-grid">
${itemsHtml}
      </ol>
    </nav>`;
}

/**
 * Builds HTML for individual content blocks with anchor ID tags for jumping.
 */
function renderSection(section: Section, index: number, hint?:PlannedSection, atAGlance=false): string {
  const sectionAnchorId = `section-${index + 1}`;
  const dataSecAttr = `data-section-id="${escapeHtml(section.id)}"${hint?` data-block-role="${hint.role}" data-block-presentation="${hint.presentation}"`:""}${atAGlance?' data-at-a-glance="true"':''}`;

  switch (section.type) {
    case 'heading_text': {
      const heading = section.heading ? `<h2>${escapeHtml(section.heading)}</h2>` : '';
      const body = formatRichText(section.body);
      return `<section class="content-block" id="${sectionAnchorId}" ${dataSecAttr}>\n      ${heading}\n      ${body}\n    </section>`;
    }

    case 'product_pick': {
      const tag = section.productTag ? `<span class="product-card-badge">${escapeHtml(section.productTag)}</span>` : '';
      const name = section.productName ? `<h2 class="product-card-title">${escapeHtml(section.productName)}</h2>` : (section.heading ? `<h2 class="product-card-title">${escapeHtml(section.heading)}</h2>` : '');
      const price = section.productPrice ? `<div class="product-card-price">${escapeHtml(section.productPrice)}</div>` : '';
      const verdict = section.productVerdict ? `<div class="product-card-verdict">${formatRichText(section.productVerdict)}</div>` : (section.body ? `<div class="product-card-verdict">${formatRichText(section.body)}</div>` : '');
      
      let prosConsHtml = '';
      const hasPros = section.productPros && section.productPros.length > 0;
      const hasCons = section.productCons && section.productCons.length > 0;

      if (hasPros || hasCons) {
        prosConsHtml = `
      <div class="product-pros-cons">
        ${hasPros ? `<div class="product-pros"><h4>What We Like</h4><ul>${section.productPros!.map(p => `<li>${escapeHtml(p)}</li>`).join('')}</ul></div>` : ''}
        ${hasCons ? `<div class="product-cons"><h4>Good to Know</h4><ul>${section.productCons!.map(c => `<li>${escapeHtml(c)}</li>`).join('')}</ul></div>` : ''}
      </div>`;
      }

      const buttonText = section.productButtonText || 'Check Current Price ↗';
      const button = safePublicationLink(section.productUrl) ? `
        <a href="${escapeHtml(safePublicationLink(section.productUrl))}" target="_blank" rel="sponsored noopener noreferrer nofollow" class="product-btn">${escapeHtml(buttonText)}</a>` : '';

      const mediaHtml = safeEditorialImageUrl(section.productImageUrl) ? `
        <div class="product-card-media">
          <img src="${escapeHtml(safeEditorialImageUrl(section.productImageUrl))}" alt="${escapeHtml(section.productName || 'Product')}" loading="lazy" referrerpolicy="no-referrer" />
          ${section.productImageCredit?'<div style="font-size:11px;line-height:1.4">'+renderMediaCredit(section.productImageCredit)+'</div>':''}
        </div>` : '';

      return `
    <div class="product-card" id="${sectionAnchorId}" ${dataSecAttr} data-product-source-url="${escapeHtml(section.productSourceUrl||'')}" data-product-source-date="${escapeHtml(section.productSourceDate||'')}" data-product-source-type="${escapeHtml(section.productSourceType||'')}" data-product-link-review="${section.productLinkReview?'true':'false'}">
      <div class="product-card-top">
        ${mediaHtml}
        <div class="product-card-info">
          ${tag}
          ${name}
          ${price}
          ${section.productSourceDate||section.productLinkReview ? `<p class="product-source-note" style="font-size:12px;opacity:.78">${section.productSourceType==='merchant-lead'?'Listing lead; page facts not verified':section.productSourceType==='merchant-link'?'Merchant source':'Reference source'}${section.productSourceDate?' captured '+escapeHtml(section.productSourceDate):''}. ${safePublicationLink(section.productSourceUrl)?`<a href="${escapeHtml(safePublicationLink(section.productSourceUrl))}" target="_blank" rel="noopener noreferrer">Source ↗</a>. `:''}Check exact product, price and availability.${section.productLinkReview?' Replacement link needs review.':''}</p>` : ''}
        </div>
      </div>
      ${verdict}
      ${prosConsHtml}
      <div class="product-card-actions">
        ${button}
        <a href="#article-top" class="jump-top">↑ Back to top</a>
      </div>
    </div>`;
    }

    case 'callout': {
      const label = section.calloutTitle || 'Editorial note';
      return `
    <div class="article-note" id="${sectionAnchorId}" ${dataSecAttr}>
      <strong>${escapeHtml(label)}</strong>
      ${formatRichText(section.body)}
    </div>`;
    }

    case 'key_takeaways': {
      const heading = section.heading || 'At a Glance';
      const items = (section.takeaways || []).map(t => `<li>${escapeHtml(t)}</li>`).join('\n        ');
      return `
    <div class="takeaways-box" id="${sectionAnchorId}" ${dataSecAttr}>
      <h2>${escapeHtml(heading)}</h2>
      <ul>
        ${items}
      </ul>
    </div>`;
    }

    case 'comparison_table': {
      const heading = section.heading ? `<h2>${escapeHtml(section.heading)}</h2>` : `<h2>Curated Comparison Matrix</h2>`;
      const showPrice = section.comparisonRows?.some(r => r.price);
      const showLink = section.comparisonRows?.some(r => r.url);
      const rows = (section.comparisonRows || []).map((r, rIdx) => {
        const thumb = safeEditorialImageUrl(r.imageUrl) ? `<img src="${escapeHtml(safeEditorialImageUrl(r.imageUrl))}" alt="${escapeHtml(r.item)}" class="comparison-thumb" loading="lazy" referrerpolicy="no-referrer" />` : '';
        const buyBtn = safePublicationLink(r.url) ? `<a href="${escapeHtml(safePublicationLink(r.url))}" target="_blank" rel="sponsored noopener noreferrer nofollow" class="table-buy-btn">View details ↗</a>` : '';
        const awardTag = r.award ? `<span style="font-size:10px;text-transform:uppercase;color:var(--coral);font-weight:700;display:block;letter-spacing:0.06em">${escapeHtml(r.award)}</span>` : '';
        const strengthSnippet = `<span style="color:#2e6a4f;font-weight:600;font-size:12px">✓ ${escapeHtml(r.strength || r.specs || '—')}</span>`;
        const weaknessSnippet = `<span style="color:#b23b2b;font-size:12px">✕ ${escapeHtml(r.weakness || '—')}</span>`;
        const rationaleSnippet = r.awardRationale ? `<div style="font-size:10px;color:#55706a;margin-top:3px;font-style:italic"><strong>Evidence:</strong> ${escapeHtml(r.awardRationale)}</div>` : '';

        return `
          <tr data-product-source-url="${escapeHtml(r.sourceUrl||'')}" data-product-source-date="${escapeHtml(r.sourceDate||'')}" data-product-source-type="${escapeHtml(r.sourceType||'')}" data-product-link-review="${r.linkReview?'true':'false'}">
            <td>
              <div style="display:flex;align-items:flex-start;gap:10px">
                ${thumb}
                <div>
                  ${awardTag}
                  <strong style="font-size:14px;color:var(--ink)">${escapeHtml(r.item)}</strong>
                  ${rationaleSnippet}
                  ${r.sourceDate?`<small style="display:block">${r.sourceType==='merchant-lead'?'Listing lead; verify':'Captured'} ${escapeHtml(r.sourceDate)}</small>`:''}
                </div>
              </div>
            </td>
            <td style="font-size:13px">${escapeHtml(r.bestFor)}</td>
            <td>${strengthSnippet}</td>
            <td>${weaknessSnippet}</td>
            <td data-field="verdict">${escapeHtml(r.verdict)}</td>
            ${showPrice ? `<td data-field="price">${escapeHtml(r.price)}</td>` : ''}
            ${showLink ? `<td>${buyBtn}</td>` : ''}
          </tr>`;
      }).join('');

      return `
    <div class="comparison-wrap" id="${sectionAnchorId}" ${dataSecAttr} role="region" tabindex="0" aria-label="Scrollable comparison table">
      ${heading}
      <table class="comparison-table">
        <thead>
          <tr>
            <th scope="col">Option</th>
            <th scope="col">Best For (Use Case)</th>
            <th scope="col">Key Strength</th>
            <th scope="col">Key Limitation</th>
            <th scope="col">Verdict</th>
            ${showPrice ? '<th scope="col">Price</th>' : ''}
            ${showLink ? '<th scope="col">Details</th>' : ''}
          </tr>
        </thead>
        <tbody>
          ${rows}
        </tbody>
      </table>
    </div>`;
    }

    case 'faq': {
      const heading = section.heading || 'Frequently Asked Questions';
      const items = (section.faqItems || []).map(item => `
      <details class="faq-item">
        <summary class="faq-question">${escapeHtml(item.question)}</summary>
        <div class="faq-answer">${formatRichText(item.answer)}</div>
      </details>`).join('\n      ');
      return `
    <div class="faq-wrap" id="${sectionAnchorId}" ${dataSecAttr}>
      <h2>${escapeHtml(heading)}</h2>
      ${items}
    </div>`;
    }

    case 'image_caption': {
      return `
    <figure class="article-figure" id="${sectionAnchorId}" ${dataSecAttr}>
      ${safeEditorialImageUrl(section.imageUrl)?`<img src="${escapeHtml(safeEditorialImageUrl(section.imageUrl))}" alt="${escapeHtml(section.imageAlt || section.heading || 'Article illustration')}" loading="lazy" referrerpolicy="no-referrer" />`:''}
      ${section.imageCaption || section.imageCredit ? `<figcaption>${escapeHtml(section.imageCaption || '')} ${renderMediaCredit(section.imageCredit)}</figcaption>` : ''}
    </figure>`;
    }

    case 'how_to_steps': {
      const heading = section.heading ? `<h2>${escapeHtml(section.heading)}</h2>` : `<h2>Step-by-Step Instructions</h2>`;
      const stepsHtml = (section.tutorialSteps || []).map((step, sIdx) => `
      <li class="tutorial-step-card">
        <div class="step-badge">Step ${step.stepNumber || (sIdx + 1)}</div>
        <div class="step-content">
          <h3 class="step-title">${escapeHtml(step.title)}</h3>
          <div class="step-instruction">${formatRichText(step.instruction)}</div>
          ${step.tip ? `<div class="step-tip"><strong>💡 Pro Tip:</strong> ${escapeHtml(step.tip)}</div>` : ''}
        </div>
      </li>`).join('\n      ');
      return `
    <div class="tutorial-wrap" id="${sectionAnchorId}" ${dataSecAttr}>
      ${heading}
      ${section.body ? `<div class="tutorial-intro">${formatRichText(section.body)}</div>` : ''}
      <ol class="tutorial-steps-list">
        ${stepsHtml}
      </ol>
    </div>`;
    }

    case 'pros_cons': {
      const heading = section.heading ? `<h2>${escapeHtml(section.heading)}</h2>` : `<h2>The Good & The Bad</h2>`;
      const pros = (section.prosList || []).map(p => `<li>${escapeHtml(p)}</li>`).join('');
      const cons = (section.consList || []).map(c => `<li>${escapeHtml(c)}</li>`).join('');
      return `
    <div class="pros-cons-matrix" id="${sectionAnchorId}" ${dataSecAttr}>
      ${heading}
      <div class="product-pros-cons">
        <div class="product-pros">
          <h4>The Advantages</h4>
          <ul>${pros}</ul>
        </div>
        <div class="product-cons">
          <h4>The Drawbacks</h4>
          <ul>${cons}</ul>
        </div>
      </div>
    </div>`;
    }

    default:
      return '';
  }
}

/**
 * Builds the structured JSON-LD schema for Article, FAQPage, and Product ItemList.
 */
export function generateSchemaJson(data: ArticleData, nativeFoundForwardBreadcrumb?:boolean): string {
  return JSON.stringify(buildAndValidateArticleSchema(data,nativeFoundForwardBreadcrumb).jsonLdObject, null, 2).replace(/</g, '\\u003c');
}

/**
 * Generates the full HTML file using the active ArticleTheme (defaults to Editorial live site).
 */
export function generateArticleHtml(data: ArticleData, theme?: ArticleTheme | null, options:{draftPreview?:boolean}={}): string {
  assertNoPendingProjection(data);
  const adSource=data;
  const layout=planArticleLayout(data,data.layoutOverride);
  const adPositions=resolveArticleAds(data,theme??undefined)?planAdPlacements(adSource):new Map();
  if(options.draftPreview) data=projectPendingMediaForPreview(data,data.pendingArticleMedia);
  const slug = slugify(data.slug || data.title);
  const base = (data.canonicalBase || '').replace(/\/$/, '');
  const url = articlePermalink(data);

  const tocHtml = data.showTableOfContents !== false ? generateTableOfContents(data.sections) : '';
  const sources = data.sources || [];
  const links = sources.map((source, i) => safePublicationLink(source.uri)
    ? `<li id="source-${i+1}"><a href="${escapeHtml(safePublicationLink(source.uri))}" target="_blank" rel="noopener noreferrer">${escapeHtml(source.title || source.uri)}</a></li>` : '');
  const sectionsHtml = data.sections.map((s, idx) => {
    const ids = s.sourceIds?.filter(i => Number.isInteger(i) && links[i-1]) || [];
    const refs = ids.map(i => `<a href="#source-${i}" title="${escapeHtml(sources[i-1].title)}">[${i}]</a>`).join(' ');
    return renderSection(s, idx,layout.sections.find(h=>h.sectionId===s.id),layout.atAGlance?.sectionId===s.id) + (refs ? `<div class="section-refs" data-source-ids="${ids.join(',')}">Sources ${refs}</div>` : '') + (adPositions.has(adSource.sections.findIndex(original=>original.id===s.id)) ? renderReservedAdSlot(adPositions.get(adSource.sections.findIndex(original=>original.id===s.id))!,Boolean(options.draftPreview)) : '');
  }).join('\n') + (links.some(Boolean) ? `<aside class="article-sources"><h2>Sources</h2><ol>${links.join('')}</ol></aside>` : '') + renderRelatedVideos(data.videoReferences);
  const siteBrand=usesFoundForwardLayout(theme);
  const nav=siteBrand?foundForwardNavigation(data):null;
  const siteLabel=escapeHtml(data.heroLabel?.trim()||theme?.siteName?.trim()||'Found & Forward');
  const siteLink=(href:string,label:string)=>`<a href="${escapeHtml(href)}">${label}</a>`;
  const schemaMarkup = generateSchemaJson(adSource,Boolean(nav));
  const socialImage=publicationImageUrl(adSource.featuredImageUrl);
  const published=publicationDate(data.date);

  const previewSyncBridge = `  <script>
    // Interactive Split-Editor Synchronization Bridge
    (function() {
      if (window.parent && window.parent !== window) {
        document.addEventListener('click', function(e) {
          var link = e.target.closest('a[href]');
          if (link) {
            var href = link.getAttribute('href') || '';
            // srcdoc resolves fragment links against the embedding app URL.
            // Scroll inside the article instead of navigating the preview.
            if (href.startsWith('#')) {
              e.preventDefault();
              var anchor = document.getElementById(href.slice(1));
              if (anchor) anchor.scrollIntoView({ block: 'start' });
            }
            return;
          }
          if (e.target.closest('button')) return;
          var block = e.target.closest('[data-section-id]');
          if (block) {
            var sId = block.getAttribute('data-section-id');
            window.parent.postMessage({ type: 'SECTION_CLICKED_IN_PREVIEW', sectionId: sId }, '*');
          }
        });
        window.addEventListener('message', function(ev) {
          if (!ev.data) return;
          if (ev.data.type === 'SCROLL_TO_SECTION' && ev.data.sectionId) {
            var target = document.querySelector('[data-section-id="' + ev.data.sectionId + '"]');
            if (target) {
              target.scrollIntoView({ behavior: 'smooth', block: 'center' });
              target.style.transition = 'outline 0.3s ease, box-shadow 0.3s ease';
              target.style.outline = '2px solid #1a73e8';
              target.style.outlineOffset = '6px';
              setTimeout(function() {
                target.style.outline = '';
                target.style.outlineOffset = '';
              }, 2000);
            }
          }
        });
      }
    })();
  </script>`;

  if (theme && theme.id !== BUILTIN_FOUND_FORWARD_ID && theme.htmlTemplate && theme.htmlTemplate.trim()) {
    return renderArticleWithThemeTemplate({
      theme,
      article: data,
      baseComponentCss: generateFoundForwardCss(),
      tocHtml,
      sectionsHtml,
      schemaMarkup,
      bridgeScript: options.draftPreview ? previewSyncBridge : '',
      layoutPreset:layout.preset,
    });
  }

  const siteCss = siteBrand?generateFoundForwardV5Css():generateFoundForwardCss();
  const styleTag = data.standaloneCss || siteBrand
    ? `<style>\n${siteCss}\n</style>`
    : `<link rel="stylesheet" href="blog.css">`;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="ff-intent" content="${escapeHtml(data.searchIntent)}">
  <meta name="ff-framework" content="${escapeHtml(data.frameworkType)}">
  <title>${escapeHtml(data.title)}${data.heroLabel?.trim()?` | ${escapeHtml(data.heroLabel)}`:''}</title>
  <meta name="description" content="${escapeHtml(data.description)}">
  ${url?`<link rel="canonical" href="${escapeHtml(url)}">`:''}
  
  <!-- Open Graph -->
  <meta property="og:type" content="article">
  <meta property="og:title" content="${escapeHtml(data.title)}">
  <meta property="og:description" content="${escapeHtml(data.description)}">
  ${url?`<meta property="og:url" content="${escapeHtml(url)}">`:''}
  ${data.heroLabel?.trim()?`<meta property="og:site_name" content="${escapeHtml(data.heroLabel)}">`:''}
  ${published?`<meta property="article:published_time" content="${escapeHtml(published)}">`:''}
  ${socialImage ? `<meta property="og:image" content="${escapeHtml(socialImage)}">` : ''}

  <!-- Twitter Card -->
  <meta name="twitter:card" content="${socialImage ? 'summary_large_image' : 'summary'}">
  <meta name="twitter:title" content="${escapeHtml(data.title)}">
  <meta name="twitter:description" content="${escapeHtml(data.description)}">
  ${socialImage?`<meta name="twitter:image" content="${escapeHtml(socialImage)}">`:''}

  <!-- Schema.org JSON-LD -->
  <script type="application/ld+json">
${schemaMarkup}
  </script>

  <!-- Typography & Stylesheet -->
  ${siteBrand?'':`<link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Playfair+Display:wght@500;600;700&display=swap" rel="stylesheet">`}
  ${styleTag}
</head>
<body id="article-top">
  ${nav?`<header class="journal-header"><div class="journal-header-inner"><a class="brand" href="${escapeHtml(nav.home)}"><span class="brand-mark" aria-hidden="true">F<span>+</span></span><span>${siteLabel}</span></a><nav class="journal-nav" aria-label="Primary">${siteLink(nav.collection,'Collection')}${siteLink(nav.journal,'Journal')}${siteLink(nav.categories,'Categories')}</nav></div></header>`:''}
  <main class="journal-main">
    <article class="article" data-brief-layout="${layout.preset}">

      <header class="article-header">
        ${nav?`<nav aria-label="Breadcrumb" class="journal-nav">${siteLink(nav.home,'Home')}<span aria-hidden="true">›</span>${siteLink(nav.journal,'Journal')}<span aria-hidden="true">›</span><span aria-current="page">${escapeHtml(data.title)}</span></nav>`:''}
        <p class="eyebrow">${escapeHtml(data.category)} · ${escapeHtml(data.readTime)}</p>
        <h1>${escapeHtml(data.title)}</h1>
        <p class="article-meta">${escapeHtml(data.description)}</p>
        <div class="article-byline">
          ${data.author?.trim()?`<span>By ${escapeHtml(data.author)}</span>`:''}
          ${data.author?.trim()&&published?'<span aria-hidden="true">•</span>':''}
          ${published?`<time datetime="${escapeHtml(published)}">${escapeHtml(data.date)}</time>`:''}
        </div>
      </header>

      ${featuredImageFigure(data)}
      ${tocHtml}

      <div class="article-content">
${sectionsHtml}
      </div>

      ${data.affiliateDisclosure ? `
      <aside class="disclosure">
        <strong>Affiliate disclosure:</strong> Some links in this article may be affiliate links. If you choose to buy, we may earn a small commission at no extra cost to you. Our recommendations remain editorial and independent.
      </aside>` : ''}
    </article>
  </main>
  ${nav?`<footer class="journal-footer"><span>${siteLabel}</span><nav aria-label="Footer">${siteLink(nav.about,'About')}${siteLink(nav.disclosure,'Affiliate disclosure')}${siteLink(nav.privacy,'Privacy')}${siteLink(nav.journal,'Journal')}</nav></footer>`:''}

  ${(() => {
    const topProduct = data.sections.find(s => s.type === 'product_pick' && safePublicationLink(s.productUrl));
    if (data.floatingAffiliateBar !== true || !topProduct) return '';
    return `
  <!-- Floating Sticky Affiliate Conversion Bar -->
  <aside id="ff-floating-bar" class="ff-floating-bar" aria-label="Editor recommendation">
    <div class="ff-floating-bar-inner">
      <div class="ff-floating-info">
        <span class="ff-floating-badge">${escapeHtml(topProduct.productTag || "Top Pick")}</span>
        <span class="ff-floating-name">${escapeHtml(topProduct.productName || topProduct.heading || 'Featured Product')}</span>
        ${topProduct.productPrice ? `<span class="ff-floating-price">${escapeHtml(topProduct.productPrice)}</span>` : ''}
      </div>
      <div class="ff-floating-actions">
        <a href="${escapeHtml(safePublicationLink(topProduct.productUrl))}" target="_blank" rel="sponsored noopener nofollow" class="ff-floating-cta">
          ${escapeHtml(topProduct.productButtonText || 'Check Best Price ↗')}
        </a>
        <button type="button" class="ff-floating-close" onclick="var b=document.getElementById('ff-floating-bar');if(b)b.style.display='none'" aria-label="Dismiss">×</button>
      </div>
    </div>
  </aside>
  <style>
    .ff-floating-bar {
      position: fixed;
      bottom: -90px;
      left: 0;
      right: 0;
      z-index: 999;
      background: #fffdf8;
      border-top: 2px solid #ed765c;
      box-shadow: 0 -4px 20px rgba(23, 58, 54, 0.15);
      transition: bottom 0.3s cubic-bezier(0.16, 1, 0.3, 1);
      padding: 10px 20px;
    }
    .ff-floating-bar.visible {
      bottom: 0;
    }
    .ff-floating-bar-inner {
      max-width: 980px;
      margin: 0 auto;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
    }
    .ff-floating-info {
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 0;
    }
    .ff-floating-badge {
      background: #ed765c;
      color: #fff;
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      padding: 3px 8px;
      border-radius: 2px;
      white-space: nowrap;
    }
    .ff-floating-name {
      font-weight: 600;
      font-size: 13px;
      color: #173a36;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .ff-floating-price {
      font-family: var(--serif);
      font-size: 13px;
      font-weight: 700;
      color: #ed765c;
      white-space: nowrap;
    }
    .ff-floating-actions {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-shrink: 0;
    }
    .ff-floating-cta {
      background: #173a36;
      color: #fffdf8 !important;
      font-size: 12px;
      font-weight: 600;
      padding: 7px 14px;
      border-radius: 2px;
      text-decoration: none !important;
      display: inline-flex;
      align-items: center;
      transition: background 0.2s;
      white-space: nowrap;
    }
    .ff-floating-cta:hover {
      background: #ed765c;
    }
    .ff-floating-close {
      background: none;
      border: none;
      font-size: 20px;
      line-height: 1;
      color: #527069;
      cursor: pointer;
      padding: 2px 6px;
    }
    @media (max-width: 640px) {
      .ff-floating-bar { padding: 8px 12px; }
      .ff-floating-info { flex-direction: column; align-items: flex-start; gap: 2px; }
      .ff-floating-name { font-size: 12px; max-width: 170px; }
      .ff-floating-price { display: none; }
    }
  </style>
  <script>
    (function() {
      var bar = document.getElementById('ff-floating-bar');
      if (!bar) return;
      var shown = false;
      window.addEventListener('scroll', function() {
        if (window.scrollY > 400) {
          if (!shown) {
            bar.classList.add('visible');
            shown = true;
          }
        } else {
          if (shown) {
            bar.classList.remove('visible');
            shown = false;
          }
        }
      }, { passive: true });
    })();
  </script>`;
  })()}

  ${options.draftPreview ? previewSyncBridge : ''}
</body>
</html>`;
}

/**
 * Generates the post card snippet matching the live blog/index.html grid.
 */
export function generateIndexCardHtml(data: ArticleData): string {
  const slug = slugify(data.slug || data.title);
  return `<a class="post-card" href="${escapeHtml(slug)}.html"><span class="post-tag">${escapeHtml(data.category)} · ${escapeHtml(data.readTime)}</span><h2>${escapeHtml(data.title)}</h2><p>${escapeHtml(data.description)}</p><span class="read-more">Read guide ↗</span></a>`;
}

/**
 * Generates the sitemap entry.
 */
export function generateSitemapEntryXml(data: ArticleData): string {
  const slug = slugify(data.slug || data.title);
  const base = data.canonicalBase.replace(/\/$/, '');
  const url = articlePermalink(data);
  if(!url)return '';
  return `  <url>
    <loc>${escapeHtml(url)}</loc>
    ${publicationDate(data.updatedAt)||publicationDate(data.date)?`<lastmod>${escapeHtml(publicationDate(data.updatedAt)||publicationDate(data.date))}</lastmod>`:''}
    <changefreq>monthly</changefreq>
    <priority>0.8</priority>
  </url>`;
}

/**
 * Generates the upload guide.
 */
export function generateUploadGuide(data: ArticleData): string {
  const slug = slugify(data.slug || data.title);
  const base = data.canonicalBase.replace(/\/$/, '');
  const url = articlePermalink(data);

  return `================================================================================
BRIEF TO PAGE — STATIC ARTICLE EXPORT
Article: "${data.title}"
Target Live URL: ${url}
================================================================================

1. Download the standalone HTML file and place it in your configured articles directory.
2. Check the canonical URL, image rights, and all merchant links. Embedded uploads remain in the HTML; external image URLs still need network access.
3. Optionally use the listing-card JSON and snippet to integrate the article into your website index.
4. Review facts and SEO metadata. Publish manually on your own site; this tool does not upload anything automatically.
5. Test desktop/mobile display and request indexing when appropriate.
================================================================================`;
}


/**
 * Generates an optimized Apache .htaccess configuration file for InfinityFree hosting (42web.io)
 * Enables clean blog URLs without .html, HTTPS redirect, Gzip compression, and browser caching.
 */
export function generateHtaccess(data?: ArticleData): string {
  const customSlug = data ? slugify(data.slug || data.title) : '';
  return `# ==============================================================================
# BRIEF TO PAGE — APACHE .HTACCESS
# Optimized for https://example.com/
# Place this file in your root htdocs/ or htdocs/blog/ directory.
# ==============================================================================

# 1. Enable Rewrite Engine
<IfModule mod_rewrite.c>
  RewriteEngine On
  RewriteBase /

  # Force HTTPS connection
  RewriteCond %{HTTPS} off
  RewriteRule ^(.*)$ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]

  # Clean URLs: Allow accessing /blog/slug without requiring .html
  # e.g., https://example.com/blog/${customSlug || 'article-slug'}
  RewriteCond %{REQUEST_FILENAME} !-d
  RewriteCond %{DOCUMENT_ROOT}/blog/$1.html -f
  RewriteRule ^blog/([a-zA-Z0-9_-]+)/?$ blog/$1.html [L]

  # Standard extensionless HTML rewrite
  RewriteCond %{REQUEST_FILENAME} !-d
  RewriteCond %{REQUEST_FILENAME}.html -f
  RewriteRule ^(.*)$ $1.html [L]
</IfModule>

# 2. Performance: GZIP & Deflate Compression
<IfModule mod_deflate.c>
  AddOutputFilterByType DEFLATE text/html
  AddOutputFilterByType DEFLATE text/css
  AddOutputFilterByType DEFLATE text/plain
  AddOutputFilterByType DEFLATE text/xml
  AddOutputFilterByType DEFLATE application/javascript
  AddOutputFilterByType DEFLATE application/json
  AddOutputFilterByType DEFLATE application/xml
  AddOutputFilterByType DEFLATE image/svg+xml
</IfModule>

# 3. Browser Caching: Boost Google PageSpeed & Core Web Vitals
<IfModule mod_expires.c>
  ExpiresActive On
  ExpiresDefault "access plus 2 days"
  
  # Images & Media
  ExpiresByType image/jpeg "access plus 1 month"
  ExpiresByType image/jpg "access plus 1 month"
  ExpiresByType image/png "access plus 1 month"
  ExpiresByType image/webp "access plus 1 month"
  ExpiresByType image/svg+xml "access plus 1 month"
  ExpiresByType image/gif "access plus 1 month"

  # CSS & JavaScript
  ExpiresByType text/css "access plus 1 week"
  ExpiresByType application/javascript "access plus 1 week"

  # Web Fonts
  ExpiresByType font/woff2 "access plus 1 year"
  ExpiresByType font/woff "access plus 1 year"
</IfModule>

# 4. Security & Affiliate Protection Headers
<IfModule mod_headers.c>
  # Prevent MIME sniffing
  Header set X-Content-Type-Options "nosniff"
  # Referrer policy that protects affiliate tracking while preserving secure origins
  Header set Referrer-Policy "strict-origin-when-cross-origin"
  # Anti-clickjacking
  Header set X-Frame-Options "SAMEORIGIN"
  # Cache control for HTML
  <FilesMatch "\\.(html|htm)$">
    Header set Cache-Control "max-age=600, must-revalidate"
  </FilesMatch>
</IfModule>

# 5. Friendly Fallback & UTF-8 Charset
AddDefaultCharset UTF-8
ErrorDocument 404 /blog/index.html
`;
}
