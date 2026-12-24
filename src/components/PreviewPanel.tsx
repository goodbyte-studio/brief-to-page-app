import { articlePermalink } from '../utils/siteProfile';
import React, { useMemo, useState } from 'react';
import {
  Monitor,
  Tablet,
  Smartphone,
  CreditCard,
  Search,
  Code2,
  Copy,
  Check,
  RefreshCw,
  Maximize2,
  Download,
  Eye,
  X,
  Palette,
} from 'lucide-react';
import { ArticleData, ArticleTheme, PreviewMode, PreviewDevice } from '../types';
import { generateArticleHtml } from '../utils/generators';
import { slugify } from '../utils/markdown';
import { ArticleAuditPanel } from './ArticleAuditPanel';
import { SeoContentScoreWidget, evaluateSeoContentScore } from './SeoContentScoreWidget';

interface PreviewPanelProps {
  article: ArticleData;
  activeTheme?: ArticleTheme;
  onOpenThemesStudio?: () => void;
  previewMode: PreviewMode;
  setPreviewMode: (mode: PreviewMode) => void;
  onApplyFix?: (updates: Partial<ArticleData>) => void;
  activeSectionId?: string | null;
  onSelectSection?: (sectionId: string) => void;
  isEmbedded?: boolean;
  className?: string;
}

export const PreviewPanel: React.FC<PreviewPanelProps> = ({
  article,
  activeTheme,
  onOpenThemesStudio,
  previewMode,
  setPreviewMode,
  onApplyFix,
  activeSectionId,
  onSelectSection,
  isEmbedded = false,
  className = '',
}) => {
  const [copiedCode, setCopiedCode] = useState(false);
  const [iframeKey, setIframeKey] = useState(0);
  const [device, setDevice] = useState<PreviewDevice>('desktop');
  const [isFullscreenModalOpen, setIsFullscreenModalOpen] = useState(false);

  const desktopIframeRef = React.useRef<HTMLIFrameElement>(null);
  const tabletIframeRef = React.useRef<HTMLIFrameElement>(null);
  const mobileIframeRef = React.useRef<HTMLIFrameElement>(null);

  // Bi-directional click listener from inside preview iframe
  React.useEffect(() => {
    const handleMsg = (ev: MessageEvent) => {
      if (ev.data && ev.data.type === 'SECTION_CLICKED_IN_PREVIEW' && ev.data.sectionId) {
        onSelectSection?.(ev.data.sectionId);
      }
    };
    window.addEventListener('message', handleMsg);
    return () => window.removeEventListener('message', handleMsg);
  }, [onSelectSection]);

  // Smooth scroll and outline target section when activeSectionId changes in Editor
  React.useEffect(() => {
    if (!activeSectionId) return;
    const msg = { type: 'SCROLL_TO_SECTION', sectionId: activeSectionId };
    desktopIframeRef.current?.contentWindow?.postMessage(msg, '*');
    tabletIframeRef.current?.contentWindow?.postMessage(msg, '*');
    mobileIframeRef.current?.contentWindow?.postMessage(msg, '*');
  }, [activeSectionId]);

  // Close fullscreen reader on Escape
  React.useEffect(() => {
    if (!isFullscreenModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreenModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isFullscreenModalOpen]);

  // Synchronize device with previewMode if user clicked mobile in header
  React.useEffect(() => {
    if (previewMode === 'mobile') {
      setDevice('mobile');
    } else if (previewMode === 'desktop') {
      setDevice('desktop');
    }
  }, [previewMode]);

  // Compute full standalone article HTML with bundled CSS and active theme
  const articleHtml = useMemo(() => {
    return generateArticleHtml(
      {
        ...article,
        standaloneCss: true,
      },
      activeTheme,{draftPreview:true}
    );
  }, [article, activeTheme]);

  // Code view HTML (external blog.css for default theme, or themed export)
  const exportCodeHtml = useMemo(() => {
    return generateArticleHtml(article, activeTheme);
  }, [article, activeTheme]);

  const slug = slugify(article.slug || article.title);
  const base = (article.canonicalBase || '').replace(/\/$/, '');
  const url = articlePermalink(article)||`${slug}.html (website not configured)`;

  const wordCount = useMemo(() => {
    let text = article.title + ' ' + article.description;
    article.sections.forEach((s) => {
      text +=
        ' ' +
        (s.heading || '') +
        ' ' +
        (s.body || '') +
        ' ' +
        (s.productVerdict || '') +
        ' ' +
        (s.productName || '');
      s.faqItems?.forEach((f) => (text += ' ' + f.question + ' ' + f.answer));
      s.takeaways?.forEach((t) => (text += ' ' + t));
      s.comparisonRows?.forEach((r) => (text += ' ' + r.item + ' ' + r.verdict + ' ' + r.bestFor));
    });
    return text.trim().split(/\s+/).filter(Boolean).length;
  }, [article]);

  const affiliateCount = useMemo(() => {
    let count = 0;
    article.sections.forEach((s) => {
      if (s.type === 'product_pick' && s.productUrl) count++;
      if (s.type === 'comparison_table') {
        s.comparisonRows?.forEach((r) => {
          if (r.url) count++;
        });
      }
    });
    return count;
  }, [article]);

  const seoDetails = useMemo(() => evaluateSeoContentScore(article), [article]);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(exportCodeHtml);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = exportCodeHtml;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 2000);
      } catch {
        // Ignore if browser blocks all clipboard access
      }
    }
  };

  const handleDownloadSingleHtml = () => {
    const blob = new Blob([articleHtml], { type: 'text/html;charset=utf-8' });
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = `${slug}.html`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(blobUrl);
  };

  const isArticleView = previewMode === 'desktop' || previewMode === 'mobile';

  return (
    <>
      <div
        className={`bg-white border border-[#e5e7eb] rounded-xl overflow-hidden flex flex-col ${
          isEmbedded
            ? 'relative h-[650px] max-h-[85vh] w-full'
            : 'h-[calc(100vh-108px)] sticky top-20'
        } ${className}`}
      >
        {/* Top Preview Bar */}
        <div className="px-3 h-12 bg-[#f8fafc] border-b border-[#e5e7eb] flex items-center justify-between gap-2 shrink-0">
          {/* Main View Tabs */}
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5">
            <button
              type="button"
              onClick={() => {
                setPreviewMode('desktop');
                setDevice('desktop');
              }}
              className={`h-8 px-2.5 text-xs font-medium rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                isArticleView
                  ? 'bg-[#e8f0fe] text-[#1a73e8] font-semibold'
                  : 'text-[#5f6368] hover:text-[#202124] hover:bg-[#f1f3f4]'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Article</span>
            </button>

            <button
              type="button"
              onClick={() => setPreviewMode('card')}
              className={`h-8 px-2.5 text-xs font-medium rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                previewMode === 'card'
                  ? 'bg-[#e8f0fe] text-[#1a73e8] font-semibold'
                  : 'text-[#5f6368] hover:text-[#202124] hover:bg-[#f1f3f4]'
              }`}
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>Index Card</span>
            </button>

            <button
              type="button"
              onClick={() => setPreviewMode('serp')}
              className={`h-8 px-2.5 text-xs font-medium rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                previewMode === 'serp'
                  ? 'bg-[#e8f0fe] text-[#1a73e8] font-semibold'
                  : 'text-[#5f6368] hover:text-[#202124] hover:bg-[#f1f3f4]'
              }`}
            >
              <Search className="w-3.5 h-3.5" />
              <span>SERP</span>
            </button>

            <button
              type="button"
              onClick={() => setPreviewMode('audit')}
              className={`h-8 px-2.5 text-xs font-medium rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                previewMode === 'audit'
                  ? 'bg-[#e8f0fe] text-[#1a73e8] font-semibold'
                  : 'text-[#5f6368] hover:text-[#202124] hover:bg-[#f1f3f4]'
              }`}
            >
              <span>SEO</span>
              <span className="font-mono text-[11px] font-semibold tabular-nums">
                {seoDetails.totalScore}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setPreviewMode('code')}
              className={`h-8 px-2.5 text-xs font-medium rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                previewMode === 'code'
                  ? 'bg-[#e8f0fe] text-[#1a73e8] font-semibold'
                  : 'text-[#5f6368] hover:text-[#202124] hover:bg-[#f1f3f4]'
              }`}
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>HTML</span>
            </button>
          </div>

          {/* Quick Action Tools */}
          <div className="flex items-center gap-1.5 shrink-0">
            {isArticleView && article.sections.length===0 && <div className="w-full h-full flex items-center justify-center p-8 text-center text-sm text-[#5f6368]"><div><p className="font-semibold text-[#202124]">No article yet</p><p className="mt-2">Write an idea or add a content block to see your article preview.</p></div></div>}
          {isArticleView && article.sections.length>0 && (
              <div className="flex items-center bg-[#f1f3f4] p-0.5 rounded-lg">
                <button
                  type="button"
                  onClick={() => setDevice('desktop')}
                  className={`h-7 w-7 flex items-center justify-center rounded-md transition-colors cursor-pointer ${
                    device === 'desktop'
                      ? 'bg-white text-[#202124] shadow-2xs'
                      : 'text-[#5f6368] hover:text-[#202124]'
                  }`}
                  title="Desktop View"
                  aria-label="Desktop preview"
                >
                  <Monitor className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setDevice('tablet')}
                  className={`h-7 w-7 flex items-center justify-center rounded-md transition-colors cursor-pointer ${
                    device === 'tablet'
                      ? 'bg-white text-[#202124] shadow-2xs'
                      : 'text-[#5f6368] hover:text-[#202124]'
                  }`}
                  title="Tablet View (768px)"
                  aria-label="Tablet preview"
                >
                  <Tablet className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setDevice('mobile')}
                  className={`h-7 w-7 flex items-center justify-center rounded-md transition-colors cursor-pointer ${
                    device === 'mobile'
                      ? 'bg-white text-[#202124] shadow-2xs'
                      : 'text-[#5f6368] hover:text-[#202124]'
                  }`}
                  title="Mobile View (375px)"
                  aria-label="Mobile preview"
                >
                  <Smartphone className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setIframeKey((k) => k + 1)}
              className="h-8 w-8 flex items-center justify-center text-[#5f6368] hover:text-[#202124] hover:bg-white border border-transparent hover:border-[#dadce0] rounded-lg transition-colors cursor-pointer"
              title="Reload Preview"
              aria-label="Reload preview"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>

            {isArticleView && (
              <button
                type="button"
                onClick={() => setIsFullscreenModalOpen(true)}
                className="h-8 w-8 flex items-center justify-center text-[#5f6368] hover:text-[#202124] hover:bg-white border border-transparent hover:border-[#dadce0] rounded-lg transition-colors cursor-pointer"
                title="Fullscreen Reader"
                aria-label="Fullscreen preview"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={handleDownloadSingleHtml}
              className="hidden sm:flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium bg-white hover:bg-[#f1f3f4] border border-[#dadce0] text-[#3c4043] rounded-lg transition-colors cursor-pointer"
              title="Download standalone .html file"
            >
              <Download className="w-3.5 h-3.5 text-[#1a73e8]" />
              <span>.html</span>
            </button>

            {previewMode === 'code' && (
              <button
                type="button"
                onClick={handleCopyCode}
                className="flex items-center gap-1.5 h-8 px-3 text-xs font-semibold bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-lg transition-colors cursor-pointer"
              >
                {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedCode ? 'Copied' : 'Copy HTML'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Real-Time SEO Content Score Bar */}
        <SeoContentScoreWidget
          article={article}
          onApplyFix={onApplyFix}
          defaultExpanded={false}
        />

        {/* Main Preview Frame Container */}
        <div className="flex-1 overflow-auto bg-[#f1f3f4] p-3 flex items-center justify-center relative">
          {/* 1. Article View Mode */}
          {isArticleView && (
            <div className="w-full h-full flex items-center justify-center overflow-auto">
              {device === 'desktop' && (
                <div className="w-full h-full bg-white border border-[#dadce0] rounded-xl overflow-hidden flex flex-col">
                  <div className="bg-[#f8fafc] px-3 py-1.5 border-b border-[#e5e7eb] flex items-center justify-between gap-2 text-xs text-[#5f6368]">
                    <span className="font-mono text-[11px] truncate flex-1">{url}</span>
                    {activeTheme && (
                      <button
                        type="button"
                        onClick={onOpenThemesStudio}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1a73e8] hover:underline shrink-0 cursor-pointer"
                        title="Change or edit article theme"
                      >
                        <Palette className="w-3 h-3" />
                        <span>{activeTheme.name}</span>
                      </button>
                    )}
                  </div>
                  <iframe
                    ref={desktopIframeRef}
                    key={`desk-${iframeKey}-${activeTheme?.id || 'default'}`}
                    srcDoc={articleHtml}
                    sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
                    title="Article Preview Desktop"
                    className="w-full flex-1 border-none bg-white"
                  />
                </div>
              )}

              {device === 'tablet' && (
                <div className="w-[768px] max-w-full h-[720px] max-h-full bg-[#202124] rounded-[24px] p-3 border-4 border-[#3c4043] flex flex-col my-auto shrink-0">
                  <div className="w-16 h-1.5 bg-[#5f6368] rounded-full mx-auto mb-2" />
                  <div className="w-full flex-1 rounded-[14px] overflow-hidden bg-white flex flex-col">
                    <iframe
                      ref={tabletIframeRef}
                      key={`tab-${iframeKey}-${activeTheme?.id || 'default'}`}
                      srcDoc={articleHtml}
                      sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
                      title="Article Preview Tablet"
                      className="w-full flex-1 border-none bg-white"
                    />
                  </div>
                </div>
              )}

              {device === 'mobile' && (
                <div className="w-[375px] max-w-full h-[680px] bg-[#202124] rounded-[36px] p-3 border-4 border-[#3c4043] flex flex-col my-auto shrink-0 relative">
                  <div className="w-20 h-1.5 bg-[#5f6368] rounded-full mx-auto mb-2" />
                  <div className="w-full h-full rounded-[24px] overflow-hidden bg-white flex flex-col">
                    <iframe
                      ref={mobileIframeRef}
                      key={`mob-${iframeKey}-${activeTheme?.id || 'default'}`}
                      srcDoc={articleHtml}
                      sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
                      title="Article Preview Mobile"
                      className="w-full flex-1 border-none bg-white"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 2. Journal Post Card Grid View */}
          {previewMode === 'card' && (
            <div className="w-full max-w-xl bg-white p-6 rounded-xl border border-[#e5e7eb] my-auto space-y-4">
              <div className="pb-3 border-b border-[#e5e7eb]">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#5f6368]">
                  Journal Index Card Preview (blog/index.html)
                </p>
                <h3 className="text-base font-semibold text-[#202124] mt-0.5">
                  How readers see your post in the blog grid
                </h3>
              </div>

              {/* Actual rendered site card preview */}
              <div className="bg-[#fffdf8] border border-[#c8d1c6] hover:border-[#ed765c] transition-all p-6 rounded-lg group">
                <span className="inline-block text-[11px] font-bold uppercase tracking-widest text-[#ed765c] mb-2">
                  {article.category || 'Buying guide'} · {article.readTime || '5 min read'}
                </span>
                <h2 className="font-serif text-2xl font-bold text-[#173a36] mb-2 leading-snug group-hover:text-[#ed765c] transition-colors">
                  {article.title || 'Your Article Title'}
                </h2>
                <p className="text-sm leading-relaxed text-[#527069] mb-4">
                  {article.description ||
                    'Your article summary will appear here for visitors browsing the journal index.'}
                </p>
                <span className="inline-flex items-center text-xs font-semibold text-[#173a36] group-hover:translate-x-1 transition-transform">
                  Read guide ↗
                </span>
              </div>

              <div className="p-3 bg-[#f8fafc] rounded-lg border border-[#e5e7eb] text-xs font-mono text-[#5f6368]">
                <code>&lt;a class="post-card" href="{slug}.html"&gt;...&lt;/a&gt;</code>
              </div>
            </div>
          )}

          {/* 3. Google SERP Snippet Preview */}
          {previewMode === 'serp' && (
            <div className="w-full max-w-2xl bg-white p-6 rounded-xl border border-[#e5e7eb] my-auto space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#5f6368]">
                    Google Search Appearance
                  </p>
                  <h3 className="text-base font-semibold text-[#202124]">
                    SERP Snippet &amp; Meta Length Check
                  </h3>
                </div>
                <div className="px-2.5 py-1 rounded-lg bg-[#f8fafc] border border-[#e5e7eb] font-mono font-semibold text-xs text-[#202124] tabular-nums">
                  SEO {seoDetails.totalScore}/100 ({seoDetails.grade})
                </div>
              </div>

              {/* Google Organic Result Card */}
              <div className="bg-[#f8fafc] p-4 rounded-xl border border-[#e5e7eb]">
                <div className="flex items-center gap-2 mb-1.5">
                  <div className="w-6 h-6 rounded-full bg-[#1a73e8] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                    F+
                  </div>
                  <div className="overflow-hidden">
                    <div className="text-xs text-[#202124] font-medium leading-tight">{article.heroLabel||'Site not configured'}</div>
                    <div className="text-[11px] text-[#5f6368] font-mono leading-tight truncate">
                      {base} &gt; blog &gt; {slug}
                    </div>
                  </div>
                </div>

                <h3 className="text-lg text-[#1a0dab] hover:underline font-normal leading-tight mb-1">
                  {article.title}{article.heroLabel?' | '+article.heroLabel:''}
                </h3>

                <p className="text-xs text-[#4d5156] leading-relaxed">
                  <span className="text-[#70757a]">{article.date} — </span>
                  {article.description ||
                    'Add a clear 140–160 character meta description to maximize search click-through rate.'}
                </p>
              </div>

              {/* Length & Keyword Placement Analysis */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 bg-[#f8fafc] rounded-xl border border-[#e5e7eb] flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-semibold text-[#202124]">Title Length</span>
                      <span
                        className={`font-mono font-semibold tabular-nums ${
                          seoDetails.titleStatus === 'optimal' ? 'text-[#137333]' : 'text-[#b06000]'
                        }`}
                      >
                        {article.title.length} / 60
                      </span>
                    </div>
                    <p className="text-[#5f6368] text-[11px] leading-relaxed">
                      {article.title.length <= 60
                        ? 'Optimal length — fits cleanly on desktop and mobile Google results.'
                        : 'Over 60 characters — Google may truncate the end with an ellipsis.'}
                    </p>
                  </div>
                  {article.primaryKeyword && (
                    <div className="mt-2.5 pt-2 border-t border-[#e5e7eb] flex items-center justify-between text-[11px]">
                      <span className="text-[#5f6368]">Keyword in Title</span>
                      <span
                        className={`font-semibold ${
                          seoDetails.keywordInTitle ? 'text-[#137333]' : 'text-[#c5221f]'
                        }`}
                      >
                        {seoDetails.keywordInTitle ? 'Included' : 'Missing'}
                      </span>
                    </div>
                  )}
                </div>

                <div className="p-3.5 bg-[#f8fafc] rounded-xl border border-[#e5e7eb] flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-semibold text-[#202124]">Meta Description</span>
                      <span
                        className={`font-mono font-semibold tabular-nums ${
                          seoDetails.metaStatus === 'optimal'
                            ? 'text-[#137333]'
                            : seoDetails.metaStatus === 'acceptable'
                            ? 'text-[#1a73e8]'
                            : 'text-[#b06000]'
                        }`}
                      >
                        {article.description.length} / 160
                      </span>
                    </div>
                    <div className="w-full bg-[#e5e7eb] h-1.5 rounded-full overflow-hidden my-1.5">
                      <div
                        className={`h-full transition-all ${
                          article.description.length >= 140 && article.description.length <= 165
                            ? 'bg-[#137333]'
                            : article.description.length > 165
                            ? 'bg-[#c5221f]'
                            : 'bg-[#f9ab00]'
                        }`}
                        style={{ width: `${Math.min(100, (article.description.length / 160) * 100)}%` }}
                      />
                    </div>
                    <p className="text-[#5f6368] text-[11px] leading-relaxed">{seoDetails.metaMessage}</p>
                  </div>

                  {article.primaryKeyword && (
                    <div className="mt-2.5 pt-2 border-t border-[#e5e7eb] flex items-center justify-between text-[11px]">
                      <span className="text-[#5f6368]">Keyword in Snippet</span>
                      <span
                        className={`font-semibold ${
                          seoDetails.keywordInDescription ? 'text-[#137333]' : 'text-[#c5221f]'
                        }`}
                      >
                        {seoDetails.keywordInDescription ? 'Included' : 'Missing'}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Quick Fix Suggestions */}
              {onApplyFix && (
                <div className="p-3 bg-[#f8fafc] rounded-xl border border-[#e5e7eb] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-[#202124]">Quick Snippet Fixes</span>
                  <div className="flex items-center gap-2 flex-wrap">
                    {article.primaryKeyword && !seoDetails.keywordInDescription && (
                      <button
                        type="button"
                        onClick={() => {
                          const kw = article.primaryKeyword?.trim() || '';
                          const curr = article.description || '';
                          const newDesc =
                            `Explore our complete guide to ${kw}. ${curr}`
                              .slice(0, 158)
                              .replace(/\s+\S*$/, '') + '.';
                          onApplyFix({ description: newDesc });
                        }}
                        className="h-7 px-2.5 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-lg text-[11px] font-semibold transition-colors cursor-pointer"
                      >
                        + Insert "{article.primaryKeyword}"
                      </button>
                    )}
                    {article.description.length > 165 && (
                      <button
                        type="button"
                        onClick={() => {
                          const trimmed =
                            article.description.slice(0, 155).replace(/\s+\S*$/, '') + '.';
                          onApplyFix({ description: trimmed });
                        }}
                        className="h-7 px-2.5 bg-white hover:bg-[#f1f3f4] border border-[#dadce0] text-[#3c4043] rounded-lg text-[11px] font-medium transition-colors cursor-pointer"
                      >
                        Trim to 155 chars
                      </button>
                    )}
                    {article.description.length < 135 && (
                      <button
                        type="button"
                        onClick={() => {
                          const ext =
                            article.description +
                            ' Read our in-depth analysis, key comparisons, and practical recommendations.';
                          onApplyFix({
                            description: ext.slice(0, 158).replace(/\s+\S*$/, '') + '.',
                          });
                        }}
                        className="h-7 px-2.5 bg-white hover:bg-[#f1f3f4] border border-[#dadce0] text-[#3c4043] rounded-lg text-[11px] font-medium transition-colors cursor-pointer"
                      >
                        Expand to ~155 chars
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 4. Article Audit Mode */}
          {previewMode === 'audit' && (
            <div className="w-full h-full bg-white rounded-xl border border-[#e5e7eb] overflow-hidden flex flex-col">
              <ArticleAuditPanel article={article} onApplyFix={onApplyFix || (() => {})} />
            </div>
          )}

          {/* 5. Raw Code Mode */}
          {previewMode === 'code' && (
            <div className="w-full h-full bg-[#1e293b] text-[#e2e8f0] rounded-xl overflow-hidden flex flex-col font-mono text-xs">
              <div className="bg-[#0f172a] px-4 py-2 border-b border-[#334155] flex items-center justify-between text-[#94a3b8]">
                <span>
                  blog/{slug}.html · {activeTheme?.name || 'Editorial'}
                </span>
                <span className="tabular-nums">{exportCodeHtml.length.toLocaleString()} chars</span>
              </div>
              <pre className="flex-1 p-4 overflow-auto leading-relaxed select-all">
                {exportCodeHtml}
              </pre>
            </div>
          )}
        </div>

        {/* Footer Status Bar */}
        <div className="px-4 h-10 bg-[#f8fafc] border-t border-[#e5e7eb] flex items-center justify-between text-xs text-[#5f6368] shrink-0 gap-2">
          <div className="flex items-center gap-2 min-w-0 truncate">
            <span className="font-mono text-[#202124] truncate">blog/{slug}.html</span>
            <span aria-hidden="true" className="text-[#dadce0]">·</span>
            <span className="font-mono tabular-nums shrink-0">{wordCount.toLocaleString()} words</span>
            {affiliateCount > 0 && (
              <>
                <span aria-hidden="true" className="text-[#dadce0] hidden sm:inline">·</span>
                <span className="font-mono tabular-nums hidden sm:inline shrink-0">
                  {affiliateCount} links
                </span>
              </>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPreviewMode('audit')}
              className="flex items-center gap-1.5 px-2 py-0.5 rounded-md hover:bg-white transition-colors border border-transparent hover:border-[#dadce0] cursor-pointer"
              title="Open SEO audit checklist"
            >
              <span>SEO:</span>
              <span className="font-mono font-semibold text-[#202124] tabular-nums">
                {seoDetails.totalScore}/100 ({seoDetails.grade})
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Fullscreen In-App Reader Modal */}
      {isFullscreenModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#202124]/70 backdrop-blur-xs flex flex-col p-3 sm:p-6"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsFullscreenModalOpen(false);
          }}
        >
          <div className="w-full max-w-5xl h-full mx-auto bg-white rounded-2xl shadow-xl flex flex-col overflow-hidden border border-[#e5e7eb]">
            <div className="bg-[#f8fafc] px-4 py-3 border-b border-[#e5e7eb] flex items-center justify-between gap-3">
              <div className="min-w-0 flex items-center gap-2">
                <div className="px-3 py-1 bg-white border border-[#dadce0] rounded-lg text-xs font-mono text-[#5f6368] truncate">
                  {url}
                </div>
                {activeTheme && (
                  <span className="hidden sm:inline text-xs text-[#5f6368] shrink-0">
                    Theme: <strong className="text-[#202124]">{activeTheme.name}</strong>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleDownloadSingleHtml}
                  className="h-8 px-3 bg-[#1a73e8] hover:bg-[#1557b0] text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download .html</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsFullscreenModalOpen(false)}
                  className="h-8 w-8 flex items-center justify-center text-[#5f6368] hover:text-[#202124] hover:bg-[#f1f3f4] rounded-lg transition-colors cursor-pointer"
                  title="Close Reader"
                  aria-label="Close fullscreen reader"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-white">
              <iframe
                srcDoc={articleHtml}
                sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
                title="Fullscreen Reader"
                className="w-full h-full border-none"
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
};

