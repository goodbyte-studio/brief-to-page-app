import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  Lock,
  Unlock,
  Clock,
  Tag,
  SlidersHorizontal,
  Image as ImageIcon,
} from 'lucide-react';
import { SEARCH_INTENTS, type ArticleData, type SearchIntent } from '../types';
import { slugify, calculateReadTime } from '../utils/markdown';
import { youtubeReference } from '../utils/publicationExtras';

interface ArticleDetailsProps {
  article: ArticleData;
  onChange: (updated: Partial<ArticleData>) => void;
  onSuggestTitles: () => void;
  onOpenFeaturedMedia?: () => void;
}

const INTENT_LABELS: Record<SearchIntent, string> = {
  commercial: 'Commercial (Roundups / Reviews)',
  informational: 'Informational (Guides / Tutorials)',
  transactional: 'Transactional (Direct Purchase)',
  navigational: 'Navigational (Brand / Landing)',
  local: 'Local (Nearby Services / Locations)',
};

const CATEGORY_SUGGESTIONS = [
  'Buying guide',
  'Curated Edit',
  'Living & Routine',
  'Workspace Edit',
  'Kitchen & Table',
  'Design Objects',
  'Minimalist Habits',
  'Travel & Carry',
  'How-To Guide',
  'Opinion & Essay',
  'News & Analysis',
];

export const ArticleDetails: React.FC<ArticleDetailsProps> = ({
  article,
  onChange,
  onSuggestTitles,
  onOpenFeaturedMedia,
}) => {
  const [autoSlug, setAutoSlug] = useState(true);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [videoInput,setVideoInput]=useState('');
  const [videoError,setVideoError]=useState('');
  const [secondaryText, setSecondaryText] = useState(() =>
    (article.secondaryKeywords || []).join(', ')
  );
  const [isEditingSecondary, setIsEditingSecondary] = useState(false);

  const externalSecondaryJoined = (article.secondaryKeywords || []).join(', ');
  useEffect(() => {
    if (!isEditingSecondary) {
      setSecondaryText(externalSecondaryJoined);
    }
  }, [article.id, externalSecondaryJoined, isEditingSecondary]);

  const titleLength = article.title.length;
  const descLength = article.description.length;

  const handleRecalculateReadTime = () => {
    let fullText = article.title + ' ' + article.description;
    article.sections.forEach((s) => {
      fullText +=
        ' ' +
        (s.heading || '') +
        ' ' +
        (s.body || '') +
        ' ' +
        (s.productVerdict || '') +
        ' ' +
        (s.productName || '');
      s.faqItems?.forEach((f) => (fullText += ' ' + f.question + ' ' + f.answer));
      s.takeaways?.forEach((t) => (fullText += ' ' + t));
    });
    onChange({ readTime: calculateReadTime(fullText) });
  };

  const handleTitleChange = (newTitle: string) => {
    if (autoSlug) {
      onChange({ title: newTitle, slug: slugify(newTitle) });
    } else {
      onChange({ title: newTitle });
    }
  };

  return (
    <div className="bg-white border border-[#e5e7eb] rounded-xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 mb-4 border-b border-[#e5e7eb]">
        <div>
          <h2 className="text-base font-semibold text-[#202124]">Article Details &amp; SEO</h2>
          <p className="text-xs text-[#5f6368] mt-0.5">
            Title, URL slug, search snippet, and editorial metadata
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onSuggestTitles}
            className="flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-[#1a73e8] bg-[#e8f0fe] hover:bg-[#d2e3fc] rounded-lg transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>AI Ideas</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAdvanced(!showAdvanced)}
            className={`flex items-center gap-1.5 h-8 px-3 text-xs font-medium border rounded-lg transition-colors cursor-pointer ${
              showAdvanced
                ? 'bg-[#f1f3f4] text-[#202124] border-[#dadce0]'
                : 'bg-white text-[#5f6368] hover:text-[#202124] border-[#dadce0] hover:bg-[#f8fafc]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{showAdvanced ? 'Hide Advanced' : 'Advanced'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Title */}
        <div className="md:col-span-2">
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-semibold text-[#3c4043]">
              Article Title <span className="text-[#c5221f]">*</span>
            </label>
            <span
              className={`text-[11px] font-mono tabular-nums ${
                titleLength >= 40 && titleLength <= 70
                  ? 'text-[#137333] font-semibold'
                  : titleLength > 70
                  ? 'text-[#c5221f]'
                  : 'text-[#5f6368]'
              }`}
            >
              {titleLength}/70 chars{' '}
              {titleLength >= 40 && titleLength <= 70
                ? '· Optimal'
                : titleLength > 70
                ? '· Truncated on Google'
                : ''}
            </span>
          </div>
          <input
            type="text"
            aria-label="Article title"
            value={article.title}
            onChange={(e) => handleTitleChange(e.target.value)}
            placeholder="e.g. A Practical Guide to Better Everyday Choices"
            className="w-full h-10 text-sm font-medium px-3.5 bg-white border border-[#dadce0] rounded-lg focus:outline-none focus:border-[#1a73e8] focus:ring-1 focus:ring-[#1a73e8] text-[#202124] transition-colors"
          />
        </div>

        {/* Slug / Filename */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-semibold text-[#3c4043] flex items-center gap-2">
              <span>URL Slug</span>
              <button
                type="button"
                onClick={() => setAutoSlug(!autoSlug)}
                className="text-[11px] text-[#5f6368] hover:text-[#1a73e8] flex items-center gap-1 font-normal cursor-pointer"
                title={
                  autoSlug
                    ? 'Auto-sync from title is ON. Click to edit manually.'
                    : 'Auto-sync is OFF. Click to re-sync.'
                }
              >
                {autoSlug ? (
                  <Lock className="w-3 h-3 text-[#137333]" />
                ) : (
                  <Unlock className="w-3 h-3 text-[#b06000]" />
                )}
                <span>{autoSlug ? 'Auto' : 'Manual'}</span>
              </button>
            </label>
            <span className="text-[11px] text-[#5f6368] font-mono truncate max-w-[150px]">
              blog/{article.slug}.html
            </span>
          </div>
          <input
            type="text"
            value={article.slug}
            onChange={(e) => {
              setAutoSlug(false);
              onChange({ slug: slugify(e.target.value) });
            }}
            placeholder="practical-guide"
            className="w-full h-9 font-mono text-xs px-3 bg-white border border-[#dadce0] rounded-lg focus:outline-none focus:border-[#1a73e8] text-[#202124] transition-colors"
          />
        </div>

        {/* Category */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-semibold text-[#3c4043]">Category</label>
            <span className="text-[11px] text-[#5f6368]">Section label</span>
          </div>
          <div className="relative">
            <input
              type="text"
              value={article.category}
              onChange={(e) => onChange({ category: e.target.value })}
              placeholder="Buying guide"
              list="category-suggestions"
              className="w-full h-9 text-xs px-3 bg-white border border-[#dadce0] rounded-lg focus:outline-none focus:border-[#1a73e8] text-[#202124] transition-colors"
            />
            <datalist id="category-suggestions">
              {CATEGORY_SUGGESTIONS.map((cat) => (
                <option key={cat} value={cat} />
              ))}
            </datalist>
          </div>
        </div>

        {/* Read Time */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-semibold text-[#3c4043]">Reading Time</label>
            <button
              type="button"
              onClick={handleRecalculateReadTime}
              className="text-[11px] text-[#1a73e8] hover:underline flex items-center gap-1 font-medium cursor-pointer"
            >
              <Clock className="w-3 h-3" /> Recalculate
            </button>
          </div>
          <input
            type="text"
            value={article.readTime}
            onChange={(e) => onChange({ readTime: e.target.value })}
            placeholder="6 min read"
            className="w-full h-9 text-xs px-3 bg-white border border-[#dadce0] rounded-lg focus:outline-none focus:border-[#1a73e8] text-[#202124] transition-colors"
          />
        </div>

        {/* Published Date */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-semibold text-[#3c4043]">Published Date</label>
            <span className="text-[11px] text-[#5f6368]">ISO-8601</span>
          </div>
          <input
            type="date"
            value={article.date}
            onChange={(e) => onChange({ date: e.target.value })}
            className="w-full h-9 text-xs px-3 bg-white border border-[#dadce0] rounded-lg focus:outline-none focus:border-[#1a73e8] text-[#202124] transition-colors"
          />
        </div>

        {/* SEO Description */}
        <div className="md:col-span-2">
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-semibold text-[#3c4043]">
              Meta Description (Google Search Snippet)
            </label>
            <span
              className={`text-[11px] font-mono tabular-nums ${
                descLength >= 140 && descLength <= 165
                  ? 'text-[#137333] font-semibold'
                  : descLength > 165
                  ? 'text-[#c5221f]'
                  : 'text-[#5f6368]'
              }`}
            >
              {descLength}/160 chars{' '}
              {descLength >= 140 && descLength <= 165
                ? '· Optimal'
                : descLength > 165
                ? '· Truncated'
                : '· Short'}
            </span>
          </div>
          <textarea
            value={article.description}
            onChange={(e) => onChange({ description: e.target.value })}
            rows={2}
            placeholder="Concise 140–160 character summary for search results..."
            className="w-full text-xs px-3.5 py-2.5 bg-white border border-[#dadce0] rounded-lg focus:outline-none focus:border-[#1a73e8] text-[#202124] resize-none leading-relaxed transition-colors"
          />
          <div className="w-full h-1 bg-[#e5e7eb] rounded-full overflow-hidden mt-1.5">
            <div
              className={`h-full transition-all duration-300 ${
                descLength < 100
                  ? 'bg-[#dadce0]'
                  : descLength < 140
                  ? 'bg-[#f9ab00]'
                  : descLength <= 165
                  ? 'bg-[#137333]'
                  : 'bg-[#c5221f]'
              }`}
              style={{ width: `${Math.min(100, (descLength / 160) * 100)}%` }}
            />
          </div>
        </div>

        {/* Keyword Strategy */}
        <div className="md:col-span-2 pt-3 border-t border-[#e5e7eb]">
          <div className="flex items-center justify-between mb-2.5">
            <div className="flex items-center gap-1.5">
              <Tag className="w-3.5 h-3.5 text-[#1a73e8]" />
              <span className="text-xs font-semibold text-[#202124]">
                Keyword Strategy &amp; Search Intent
              </span>
            </div>
            <div className="text-[11px] font-mono tabular-nums text-[#5f6368]">
              {(() => {
                let totalWords = (article.title + ' ' + article.description)
                  .trim()
                  .split(/\s+/)
                  .filter(Boolean).length;
                article.sections.forEach((s) => {
                  totalWords += (
                    (s.heading || '') +
                    ' ' +
                    (s.body || '') +
                    ' ' +
                    (s.productVerdict || '')
                  )
                    .trim()
                    .split(/\s+/)
                    .filter(Boolean).length;
                  s.takeaways?.forEach(
                    (t) => (totalWords += t.trim().split(/\s+/).filter(Boolean).length)
                  );
                  s.faqItems?.forEach(
                    (f) =>
                      (totalWords += (f.question + ' ' + f.answer)
                        .trim()
                        .split(/\s+/)
                        .filter(Boolean).length)
                  );
                  s.tutorialSteps?.forEach(
                    (st) =>
                      (totalWords += (st.title + ' ' + st.instruction + ' ' + (st.tip || ''))
                        .trim()
                        .split(/\s+/)
                        .filter(Boolean).length)
                  );
                });
                const target = article.targetWordCount || 1500;
                const pct = Math.min(100, Math.round((totalWords / target) * 100));
                return `${totalWords.toLocaleString()} / ${target.toLocaleString()} words (${pct}%)`;
              })()}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-[#f8fafc] p-4 rounded-xl border border-[#e5e7eb]">
            {/* Primary Keyword */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-semibold text-[#3c4043]">
                  Primary Keyword
                </label>
                {(() => {
                  if (!article.primaryKeyword) return null;
                  const kw = article.primaryKeyword.toLowerCase().trim();
                  let count = 0;
                  const fullText = (
                    article.title +
                    ' ' +
                    article.description +
                    ' ' +
                    article.sections
                      .map((s) => (s.heading || '') + ' ' + (s.body || '') + ' ' + (s.productVerdict || ''))
                      .join(' ')
                  ).toLowerCase();
                  let pos = 0;
                  while ((pos = fullText.indexOf(kw, pos)) !== -1) {
                    count++;
                    pos += kw.length;
                  }
                  return (
                    <span
                      className={`text-[10px] font-mono font-semibold tabular-nums ${
                        count >= 2 && count <= 8
                          ? 'text-[#137333]'
                          : count === 0
                          ? 'text-[#c5221f]'
                          : 'text-[#3c4043]'
                      }`}
                    >
                      {count} in post
                    </span>
                  );
                })()}
              </div>
              <input
                type="text"
                value={article.primaryKeyword || ''}
                onChange={(e) => onChange({ primaryKeyword: e.target.value })}
                placeholder="e.g. pour-over coffee drippers"
                className="w-full h-9 text-xs px-3 bg-white border border-[#dadce0] rounded-lg font-medium text-[#202124] focus:outline-none focus:border-[#1a73e8] transition-colors"
              />
            </div>

            {/* Search Intent */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-semibold text-[#3c4043]">Search Intent</label>
              </div>
              <select
                value={article.searchIntent || 'commercial'}
                onChange={(e) => onChange({ searchIntent: e.target.value as SearchIntent })}
                className="w-full h-9 text-xs px-3 bg-white border border-[#dadce0] rounded-lg text-[#202124] focus:outline-none focus:border-[#1a73e8] transition-colors"
              >
                {SEARCH_INTENTS.map((intent) => (
                  <option key={intent} value={intent}>{INTENT_LABELS[intent]}</option>
                ))}
              </select>
            </div>

            {/* Target Word Count */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-semibold text-[#3c4043]">
                  Target Word Count
                </label>
              </div>
              <input
                type="number"
                step="100"
                min="500"
                max="8000"
                value={article.targetWordCount || 1500}
                onChange={(e) => onChange({ targetWordCount: Number(e.target.value) })}
                className="w-full h-9 text-xs px-3 bg-white border border-[#dadce0] rounded-lg font-mono text-[#202124] focus:outline-none focus:border-[#1a73e8] transition-colors"
              />
            </div>

            {/* Secondary Keywords */}
            <div className="md:col-span-3 pt-1">
              <label className="block text-[11px] font-semibold text-[#3c4043] mb-1">
                Secondary &amp; LSI Keywords (comma separated)
              </label>
              <input
                type="text"
                value={secondaryText}
                onFocus={() => setIsEditingSecondary(true)}
                onChange={(e) => {
                  const val = e.target.value;
                  setSecondaryText(val);
                  const arr = val
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean);
                  onChange({ secondaryKeywords: arr });
                }}
                onBlur={() => {
                  setIsEditingSecondary(false);
                  const arr = secondaryText
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean);
                  setSecondaryText(arr.join(', '));
                }}
                placeholder="e.g. ceramic dripper, brew ratio, temperature stability"
                className="w-full h-9 text-xs px-3 bg-white border border-[#dadce0] rounded-lg text-[#202124] focus:outline-none focus:border-[#1a73e8] transition-colors"
              />
              {article.secondaryKeywords && article.secondaryKeywords.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {article.secondaryKeywords.map((kw, i) => {
                    const fullText = (
                      article.title +
                      ' ' +
                      article.description +
                      ' ' +
                      article.sections
                        .map((s) => (s.heading || '') + ' ' + (s.body || ''))
                        .join(' ')
                    ).toLowerCase();
                    const found = fullText.includes(kw.toLowerCase().trim());
                    return (
                      <span
                        key={i}
                        className={`text-[11px] px-2 py-0.5 rounded-md font-mono flex items-center gap-1 border ${
                          found
                            ? 'bg-[#e6f4ea] text-[#137333] border-[#ceead6] font-medium'
                            : 'bg-white text-[#5f6368] border-[#dadce0]'
                        }`}
                      >
                        <span>{found ? '✓' : '·'}</span>
                        <span>{kw}</span>
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Advanced Settings Drawer */}
        {showAdvanced && (
          <div className="md:col-span-2 p-4 bg-[#f8fafc] rounded-xl border border-[#e5e7eb] grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2 space-y-2">
              <label className="block text-[11px] font-semibold">Related YouTube videos</label>
              <p className="text-xs text-gray-600">Add relevant video URLs as external references; no automatic playback, downloading or copying.</p>
              <div className="flex gap-2"><input aria-label="YouTube video URL" value={videoInput} onChange={e=>setVideoInput(e.target.value)} className="border bg-white rounded-lg flex-1 min-w-0 px-3 py-2 text-xs" placeholder="https://www.youtube.com/watch?v=..." />
              <button type="button" className="bg-blue-600 rounded-lg px-3 text-xs text-white" onClick={()=>{const ref=youtubeReference(videoInput);if(!ref){setVideoError('Enter a valid YouTube video link.');return;} if((article.videoReferences||[]).some(x=>x.url===ref.url)){setVideoError('That video is already linked.');return;}onChange({videoReferences:[...(article.videoReferences||[]),ref]});setVideoInput('');setVideoError('');}}>Add video reference</button></div>
              {videoError&&<p role="status" className="text-xs text-red-700">{videoError}</p>}
              {(article.videoReferences||[]).map((ref,i)=><div key={ref.url} className="flex items-center gap-2 text-xs"><a className="truncate text-blue-700" href={ref.url} target="_blank" rel="noopener noreferrer">{ref.url}</a><button type="button" aria-label={'Remove video reference '+(i+1)} className="px-2 py-1 border rounded" onClick={()=>onChange({videoReferences:article.videoReferences?.filter((_,j)=>i!==j)})}>Remove</button></div>)}
            </div>
            <label className="md:col-span-2 flex flex-col gap-1 text-xs"><span>Article layout (automatic or override)</span><select aria-label="Article layout" value={article.layoutOverride||"auto"} onChange={e=>onChange({layoutOverride:e.target.value==="auto"?undefined:e.target.value as ArticleData["layoutOverride"]})} className="border rounded p-2"><option value="auto">Automatic (based on article)</option><option value="comparison">Comparison</option><option value="buying-guide">Buying guide</option><option value="product-review">Product review</option><option value="how-to">How-to</option><option value="deep-explainer">Deep explainer</option><option value="trend-editorial">Trend editorial</option><option value="standard">Standard</option></select><span className="text-gray-500">An incompatible choice falls back to the actual article blocks. Facts, links and site styling stay unchanged.</span></label><label className="md:col-span-2 flex gap-2 items-start text-xs text-gray-700">
              <select aria-label="Advertisement layout" value={article.adSlotsOverride??(article.reserveAdSlots===undefined?"inherit":article.reserveAdSlots?"on":"off")} onChange={e=>{const mode=e.target.value as "inherit"|"on"|"off";onChange({adSlotsOverride:mode,...(mode!=="inherit"?{reserveAdSlots:mode==="on"}:{})});}} className="border rounded p-1"><option value="inherit">Use website default</option><option value="on">Reserve positions</option><option value="off">No advertisement positions</option></select>
              <span>Reserve future advertisement spaces (optional)<br/><span className="text-gray-500">Preview labeled layout only. HTML contains hidden, unconfigured hooks when enough article text exists; no advertising scripts or approval guarantee.</span></span>
            </label>
            <div>
              <label className="block text-[11px] font-semibold text-[#3c4043] mb-1">
                Author
              </label>
              <input
                type="text"
                value={article.author}
                onChange={(e) => onChange({ author: e.target.value })}
                placeholder="Your name or editorial team"
                className="w-full h-9 text-xs px-3 bg-white border border-[#dadce0] rounded-lg focus:outline-none focus:border-[#1a73e8]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#3c4043] mb-1">
                Canonical Base URL
              </label>
              <input
                type="text"
                value={article.canonicalBase}
                onChange={(e) => onChange({ canonicalBase: e.target.value })}
                placeholder="Your website URL (optional)"
                className="w-full h-9 text-xs px-3 bg-white border border-[#dadce0] rounded-lg font-mono focus:outline-none focus:border-[#1a73e8]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[11px] font-semibold text-[#3c4043]">
                  Featured Social / OG Image URL
                </label>
                {onOpenFeaturedMedia && (
                  <button
                    type="button"
                    onClick={onOpenFeaturedMedia}
                    className="text-[11px] text-[#1a73e8] hover:underline font-medium flex items-center gap-1 cursor-pointer"
                  >
                    <ImageIcon className="w-3 h-3" />
                    <span>Pick Image</span>
                  </button>
                )}
              </div>
              <input
                type="text"
                value={article.featuredImageUrl || ''}
                onChange={(e) => onChange({ featuredImageUrl: e.target.value,featuredImageCredit:undefined })}
                placeholder="Approved image URL (optional)"
                className="w-full h-9 text-xs px-3 bg-white border border-[#dadce0] rounded-lg font-mono focus:outline-none focus:border-[#1a73e8]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#3c4043] mb-1">
                Tone of Voice
              </label>
              <select
                value={article.toneOfVoice || 'Authoritative & Discerning'}
                onChange={(e) => onChange({ toneOfVoice: e.target.value })}
                className="w-full h-9 text-xs px-3 bg-white border border-[#dadce0] rounded-lg text-[#202124] focus:outline-none focus:border-[#1a73e8]"
              >
                <option value="Authoritative & Discerning">
                  Authoritative, calm, objective
                </option>
                <option value="Conversational & Direct">Conversational, friendly &amp; direct</option>
                <option value="Technical & Analytical">Technical, data-driven &amp; analytical</option>
                <option value="Minimalist & Inspiring">Minimalist, editorial &amp; clear</option>
              </select>
            </div>

            <div className="flex flex-col justify-center space-y-2 pt-1 md:col-span-2">
              <label className="flex items-center gap-2 cursor-pointer text-xs text-[#202124]">
                <input
                  type="checkbox"
                  checked={article.showTableOfContents !== false}
                  onChange={(e) => onChange({ showTableOfContents: e.target.checked })}
                  className="rounded accent-[#1a73e8]"
                />
                <span>Include clickable numbered Table of Contents</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer text-xs text-[#202124]">
                <input
                  type="checkbox"
                  checked={article.affiliateDisclosure}
                  onChange={(e) => onChange({ affiliateDisclosure: e.target.checked })}
                  className="rounded accent-[#1a73e8]"
                />
                <span>Include affiliate disclosure notice</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer text-xs text-[#202124]">
                <input
                  type="checkbox"
                  checked={article.standaloneCss}
                  onChange={(e) => onChange({ standaloneCss: e.target.checked })}
                  className="rounded accent-[#1a73e8]"
                />
                <span>Inline all CSS (single standalone HTML file)</span>
              </label>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

