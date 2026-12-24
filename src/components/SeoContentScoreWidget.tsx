import React, { useMemo, useState } from 'react';
import { 
  Sparkles, 
  CheckCircle2, 
  AlertTriangle, 
  XCircle, 
  ChevronDown, 
  ChevronUp, 
  Target, 
  FileText, 
  Search, 
  TrendingUp, 
  Wand2, 
  HelpCircle,
  ExternalLink,
  Layers,
  ArrowRight,
  Info
} from 'lucide-react';
import { ArticleData } from '../types';
import { slugify } from '../utils/markdown';
import { countArticleWords } from '../utils/articleQuality';

export interface SeoScoreDetails {
  totalScore: number;
  grade: 'A+' | 'A' | 'B' | 'C' | 'D';
  gradeColor: string;
  gradeBg: string;
  
  // Meta Description
  metaLength: number;
  metaScore: number;
  metaStatus: 'optimal' | 'acceptable' | 'short' | 'long' | 'missing';
  metaHasKeyword: boolean;
  metaMessage: string;
  
  // Primary Keyword
  keyword: string;
  keywordInTitle: boolean;
  keywordInDescription: boolean;
  keywordInSlug: boolean;
  keywordInFirstPara: boolean;
  keywordInHeadings: boolean;
  keywordOccurrences: number;
  keywordDensity: number;
  keywordDensityStatus: 'healthy' | 'low' | 'stuffed' | 'none';
  
  // Title
  titleLength: number;
  titleScore: number;
  titleStatus: 'optimal' | 'acceptable' | 'short' | 'long';
  
  // Architecture
  wordCount: number;
  hasFaqs: boolean;
  hasComparisonOrProduct: boolean;
  hasTakeaways: boolean;
}

export function evaluateSeoContentScore(article: ArticleData): SeoScoreDetails {
  const keyword = (article.primaryKeyword || '').trim().toLowerCase();
  const title = (article.title || '').trim();
  const titleLower = title.toLowerCase();
  const desc = (article.description || '').trim();
  const descLower = desc.toLowerCase();
  const slug = (article.slug || slugify(title)).toLowerCase();

  // Calculate full text and word count
  let fullBodyText = '';
  let firstParagraphText = '';
  let allHeadingsText = '';
  let faqCount = 0;
  let hasComparisonOrProduct = false;
  let hasTakeaways = false;

  article.sections.forEach((sec, idx) => {
    const heading = (sec.heading || sec.productName || sec.calloutTitle || '').toLowerCase();
    const body = (sec.body || sec.productVerdict || '').toLowerCase();
    
    allHeadingsText += ' ' + heading;
    fullBodyText += ' ' + heading + ' ' + body;

    if (idx === 0 || (firstParagraphText === '' && body.length > 30)) {
      firstParagraphText += ' ' + heading + ' ' + body;
    }

    if (sec.type === 'faq' && sec.faqItems && sec.faqItems.length > 0) {
      faqCount += sec.faqItems.length;
      sec.faqItems.forEach(f => {
        fullBodyText += ' ' + f.question.toLowerCase() + ' ' + f.answer.toLowerCase();
      });
    }

    if (sec.type === 'key_takeaways' && sec.takeaways && sec.takeaways.length > 0) {
      hasTakeaways = true;
      sec.takeaways.forEach(t => fullBodyText += ' ' + t.toLowerCase());
    }

    if (sec.type === 'product_pick' || sec.type === 'comparison_table') {
      hasComparisonOrProduct = true;
      sec.comparisonRows?.forEach(r => {
        fullBodyText += ' ' + r.item.toLowerCase() + ' ' + r.verdict.toLowerCase();
      });
    }
  });

  const totalWords = (title + ' ' + desc + ' ' + fullBodyText).trim().split(/\s+/).filter(Boolean).length;

  // 1. Meta Description Evaluation (25 pts max)
  const metaLength = desc.length;
  let metaScore = 0;
  let metaStatus: 'optimal' | 'acceptable' | 'short' | 'long' | 'missing' = 'missing';
  let metaMessage = '';

  if (metaLength === 0) {
    metaStatus = 'missing';
    metaScore = 0;
    metaMessage = 'Missing meta description. Search engines may choose relevant text from the page.';
  } else if (metaLength >= 140 && metaLength <= 165) {
    metaStatus = 'optimal';
    metaScore = 15;
    metaMessage = `${metaLength}/160 chars — Typical preview length. Actual snippets vary by search and device.`;
  } else if ((metaLength >= 120 && metaLength < 140) || (metaLength > 165 && metaLength <= 175)) {
    metaStatus = 'acceptable';
    metaScore = 15;
    metaMessage = metaLength < 140
      ? `${metaLength}/160 chars — Concise description. Make sure it accurately summarizes the article.`
      : `${metaLength}/160 chars — Acceptable, though slight risk of mobile snippet truncation.`;
  } else if (metaLength < 120) {
    metaStatus = 'short';
    metaScore = 15;
    metaMessage = `${metaLength}/160 chars — Short description. Add detail only when useful to the reader.`;
  } else {
    metaStatus = 'long';
    metaScore = 15;
    metaMessage = `${metaLength}/160 chars — Long description. Search engines may show only part of it.`;
  }

  const metaHasKeyword = keyword ? descLower.includes(keyword) : false;
  const keywordInDescription = metaHasKeyword;
  if (desc && desc.toLowerCase() !== titleLower) metaScore += 10;

  // 2. Keyword Coverage Evaluation (35 pts max)
  let keywordScore = 0;
  let keywordInTitle = false;
  let keywordInSlug = false;
  let keywordInFirstPara = false;
  let keywordInHeadings = false;
  let keywordOccurrences = 0;
  let keywordDensity = 0;
  let keywordDensityStatus: 'healthy' | 'low' | 'stuffed' | 'none' = 'none';

  if (keyword) {
    keywordInTitle = titleLower.includes(keyword);
    if (keywordInTitle) keywordScore += 10;

    const slugifiedKeyword = slugify(keyword);
    keywordInSlug = slug.includes(slugifiedKeyword) || keyword.split(' ').some(w => w.length > 3 && slug.includes(w));
    if (keywordInSlug) keywordScore += 6;

    keywordInFirstPara = firstParagraphText.includes(keyword);
    if (keywordInFirstPara) keywordScore += 6;

    keywordInHeadings = allHeadingsText.includes(keyword);
    if (keywordInHeadings) keywordScore += 7;

    // Keyword density
    const escapedKeyword = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`\\b${escapedKeyword}\\b`, 'gi');
    const matches = (titleLower + ' ' + descLower + ' ' + fullBodyText).match(regex);
    keywordOccurrences = matches ? matches.length : 0;

    const keywordWordLen = keyword.split(/\s+/).filter(Boolean).length;
    keywordDensity = totalWords > 0 ? Number(((keywordOccurrences * keywordWordLen / totalWords) * 100).toFixed(2)) : 0;

    if (keywordOccurrences === 0) {
      keywordDensityStatus = 'none';
    } else if (keywordDensity > 3.0) {
      keywordDensityStatus = 'stuffed';
      keywordScore += 3; // review repetition, not a Google density threshold
    } else if (keywordOccurrences >= 2) {
      keywordDensityStatus = 'healthy';
      keywordScore += 6;
    } else {
      keywordDensityStatus = 'low';
      keywordScore += 6;
    }
  }

  // 3. Title Length Evaluation (15 pts max)
  const titleLength = title.length;
  let titleScore = 0;
  let titleStatus: 'optimal' | 'acceptable' | 'short' | 'long' = 'acceptable';

  if (titleLength >= 40 && titleLength <= 65) {
    titleStatus = 'optimal';
    titleScore = 15;
  } else if ((titleLength >= 30 && titleLength < 40) || (titleLength > 65 && titleLength <= 75)) {
    titleStatus = 'acceptable';
    titleScore = 15;
  } else if (titleLength < 30) {
    titleStatus = 'short';
    titleScore = titleLength ? 15 : 0;
  } else {
    titleStatus = 'long';
    titleScore = 15;
  }

  // 4. Content Architecture & Quality Depth (25 pts max)
  let architectureScore = 0;
  if (fullBodyText.trim()) architectureScore += 8;
  if (article.author?.trim()) architectureScore += 4;
  if (article.sources?.some(source => /^https?:\/\//i.test(source.uri))) architectureScore += 8;
  if (!hasComparisonOrProduct || article.affiliateDisclosure) architectureScore += 5;

  const totalScore = Math.min(100, Math.round(metaScore + keywordScore + titleScore + architectureScore));

  let grade: 'A+' | 'A' | 'B' | 'C' | 'D' = 'C';
  let gradeColor = 'text-amber-700';
  let gradeBg = 'bg-amber-50 border-amber-300';

  if (totalScore >= 92) {
    grade = 'A+';
    gradeColor = 'text-[#137333]';
    gradeBg = 'bg-[#e6f4ea] border-[#ceead6]';
  } else if (totalScore >= 80) {
    grade = 'A';
    gradeColor = 'text-[#137333]';
    gradeBg = 'bg-[#e6f4ea] border-[#ceead6]';
  } else if (totalScore >= 68) {
    grade = 'B';
    gradeColor = 'text-[#1a73e8]';
    gradeBg = 'bg-[#e8f0fe] border-[#d2e3fc]';
  } else if (totalScore >= 50) {
    grade = 'C';
    gradeColor = 'text-[#b06000]';
    gradeBg = 'bg-[#fef7e0] border-[#fde293]';
  } else {
    grade = 'D';
    gradeColor = 'text-[#c5221f]';
    gradeBg = 'bg-[#fce8e6] border-[#f5c2c0]';
  }

  return {
    totalScore,
    grade,
    gradeColor,
    gradeBg,
    metaLength,
    metaScore,
    metaStatus,
    metaHasKeyword,
    metaMessage,
    keyword: article.primaryKeyword || '',
    keywordInTitle,
    keywordInDescription,
    keywordInSlug,
    keywordInFirstPara,
    keywordInHeadings,
    keywordOccurrences,
    keywordDensity,
    keywordDensityStatus,
    titleLength,
    titleScore,
    titleStatus,
    wordCount: totalWords,
    hasFaqs: faqCount > 0,
    hasComparisonOrProduct,
    hasTakeaways,
  };
}

interface SeoContentScoreWidgetProps {
  article: ArticleData;
  onApplyFix?: (updates: Partial<ArticleData>) => void;
  defaultExpanded?: boolean;
}

export const SeoContentScoreWidget: React.FC<SeoContentScoreWidgetProps> = ({
  article,
  onApplyFix,
  defaultExpanded = false,
}) => {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const [editingKeyword, setEditingKeyword] = useState(false);
  const [keywordInput, setKeywordInput] = useState(article.primaryKeyword || '');

  const data = useMemo(() => evaluateSeoContentScore(article), [article]);
  const hasDraft = countArticleWords(article)>0;

  const handleSaveKeyword = (e: React.FormEvent) => {
    e.preventDefault();
    if (onApplyFix) {
      onApplyFix({ primaryKeyword: keywordInput.trim() });
    }
    setEditingKeyword(false);
  };


  return (
    <div className="w-full bg-white border-b border-[#e5e7eb] text-xs">
      {/* Top Real-Time Score Bar */}
      <div className="px-3.5 h-10 flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsExpanded(!isExpanded)}
            className="flex items-center gap-1.5 h-7 px-2.5 bg-[#f8fafc] hover:bg-[#f1f3f4] border border-[#dadce0] rounded-lg transition-colors cursor-pointer"
            title="Toggle local editorial SEO rubric (not search rank)" aria-expanded={isExpanded}
          >
            <span className="font-semibold text-[#202124]">SEO rubric</span>
            <span
              className={`font-mono font-semibold px-1.5 py-0.5 rounded text-[11px] tabular-nums border ${data.gradeBg} ${data.gradeColor}`}
            >
              {hasDraft ? `${data.totalScore}/100 (${data.grade})` : 'Not assessed'}
            </span>
            {isExpanded ? (
              <ChevronUp className="w-3.5 h-3.5 text-[#5f6368]" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-[#5f6368]" />
            )}
          </button>

          <div className="flex items-center gap-1.5 h-7 bg-[#f8fafc] px-2.5 rounded-lg border border-[#e5e7eb]">
            <Target className="w-3 h-3 text-[#1a73e8]" />
            <span className="text-[#5f6368]">Keyword:</span>
            {data.keyword ? (
              <span className="font-semibold text-[#202124] font-mono truncate max-w-[130px] sm:max-w-[180px]">
                {data.keyword}
              </span>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setIsExpanded(true);
                  setEditingKeyword(true);
                }}
                className="text-[#1a73e8] font-medium hover:underline text-[11px] cursor-pointer"
              >
                + Set Keyword
              </button>
            )}
          </div>

          <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-[#5f6368]">
            <span aria-hidden="true" className="text-[#dadce0]">·</span>
            <span>
              Meta: <strong className="font-mono tabular-nums text-[#202124]">{data.metaLength}</strong>/160c
            </span>
            <span aria-hidden="true" className="text-[#dadce0]">·</span>
            <span
              className={
                data.metaStatus === 'optimal'
                  ? 'text-[#137333] font-medium'
                  : 'text-[#b06000] font-medium'
              }
            >
              {data.metaStatus === 'optimal'
                ? 'Optimal'
                : data.metaStatus === 'short'
                ? 'Short'
                : data.metaStatus === 'long'
                ? 'Long'
                : data.metaStatus === 'acceptable'
                ? 'Good'
                : 'Missing'}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsExpanded(!isExpanded)}
          className="text-[11px] font-medium text-[#1a73e8] hover:underline shrink-0 cursor-pointer"
        >
          {isExpanded ? 'Hide Checklist' : 'Inspect SEO'}
        </button>
      </div>

      {/* Expandable Live SEO Inspector Drawer */}
      {isExpanded && (
        <div className="p-4 bg-[#f8fafc] border-t border-[#e5e7eb] space-y-4">
          {/* Row 1: Target Keyword Editor & Score */}
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3 bg-white p-3.5 rounded-xl border border-[#e5e7eb]">
            <div className="flex-1 min-w-0 w-full">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-semibold text-[#5f6368] flex items-center gap-1.5">
                  <Target className="w-3.5 h-3.5 text-[#1a73e8]" />
                  <span>Target Primary Keyword</span>
                </span>
                <span className="text-[11px] text-[#5f6368] font-mono tabular-nums">
                  {data.keywordOccurrences} mentions ({data.keywordDensity}%)
                </span>
              </div>

              {editingKeyword ? (
                <form onSubmit={handleSaveKeyword} className="flex gap-2 mt-1">
                  <input
                    type="text"
                    value={keywordInput}
                    onChange={(e) => setKeywordInput(e.target.value)}
                    placeholder="e.g. pour over coffee maker"
                    className="flex-1 h-8 px-2.5 text-xs bg-white border border-[#dadce0] rounded-lg text-[#202124] focus:outline-none focus:border-[#1a73e8]"
                    autoFocus
                  />
                  <button
                    type="submit"
                    className="h-8 px-3 bg-[#1a73e8] hover:bg-[#1557b0] text-white text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingKeyword(false)}
                    className="h-8 px-2.5 text-xs text-[#5f6368] hover:text-[#202124] cursor-pointer"
                  >
                    Cancel
                  </button>
                </form>
              ) : (
                <div className="flex items-center justify-between gap-2 mt-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-[#202124]">
                      {data.keyword ? `"${data.keyword}"` : 'No primary keyword set'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setKeywordInput(article.primaryKeyword || '');
                        setEditingKeyword(true);
                      }}
                      className="text-[11px] text-[#1a73e8] hover:underline font-medium cursor-pointer"
                    >
                      Edit
                    </button>
                  </div>
                  {data.keywordDensityStatus === 'stuffed' && (
                    <span className="text-[11px] text-[#c5221f] font-medium">
                      Check repeated wording
                    </span>
                  )}
                  {data.keywordDensityStatus === 'healthy' && (
                    <span className="text-[11px] text-[#137333] font-medium">
                      Phrase appears
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center gap-3 shrink-0 self-end md:self-auto bg-[#f8fafc] px-3 py-2 rounded-lg border border-[#e5e7eb]">
              <div className="text-right">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#5f6368] block">
                  Draft readiness
                </span>
                <span className="text-base font-bold font-mono text-[#202124] tabular-nums">
                  {data.totalScore}/100
                </span>
              </div>
              <div
                className={`w-9 h-9 rounded-full border flex items-center justify-center font-bold text-xs ${data.gradeBg} ${data.gradeColor}`}
              >
                {data.grade}
              </div>
            </div>
          </div>

          <p className="text-[11px] text-[#5f6368]">This local editorial checklist is not a Google ranking, keyword-density requirement, or traffic forecast. Focus on useful answers, verified evidence and natural wording.</p>
          {/* Row 2: Two Columns */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Keyword Placement */}
            <div className="bg-white p-3.5 rounded-xl border border-[#e5e7eb] space-y-2">
              <div className="flex items-center justify-between pb-1.5 border-b border-[#e5e7eb]">
                <span className="font-semibold text-xs text-[#202124] flex items-center gap-1.5">
                  <Search className="w-3.5 h-3.5 text-[#1a73e8]" />
                  <span>Keyword Placement</span>
                </span>
                <span className="text-[11px] text-[#5f6368]">
                  {data.keyword ? 'Active' : 'Unset'}
                </span>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[#f8fafc]">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {data.keywordInTitle ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#137333] shrink-0" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5 text-[#c5221f] shrink-0" />
                    )}
                    <span className="text-[11px] text-[#202124]">Included in Title</span>
                  </div>
                  
                </div>

                <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[#f8fafc]">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {data.metaHasKeyword ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#137333] shrink-0" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5 text-[#c5221f] shrink-0" />
                    )}
                    <span className="text-[11px] text-[#202124]">Included in Meta Description</span>
                  </div>
                  
                </div>

                <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[#f8fafc]">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {data.keywordInSlug ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#137333] shrink-0" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5 text-[#c5221f] shrink-0" />
                    )}
                    <span className="text-[11px] text-[#202124]">Included in URL Slug</span>
                  </div>
                  <span className="font-mono text-[10px] text-[#5f6368] truncate max-w-[120px]">
                    /{article.slug}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[#f8fafc]">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {data.keywordInFirstPara ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#137333] shrink-0" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5 text-[#80868b] shrink-0" />
                    )}
                    <span className="text-[11px] text-[#202124]">Opening Paragraph</span>
                  </div>
                  <span className="text-[10px] text-[#5f6368]">
                    {data.keywordInFirstPara ? 'Found' : 'Recommended'}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[#f8fafc]">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {data.keywordInHeadings ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#137333] shrink-0" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5 text-[#80868b] shrink-0" />
                    )}
                    <span className="text-[11px] text-[#202124]">Section Heading</span>
                  </div>
                  <span className="text-[10px] text-[#5f6368]">
                    {data.keywordInHeadings ? 'Found' : 'Recommended'}
                  </span>
                </div>
              </div>
            </div>

            {/* Meta Description & Title Length */}
            <div className="bg-white p-3.5 rounded-xl border border-[#e5e7eb] space-y-3">
              <div className="flex items-center justify-between pb-1.5 border-b border-[#e5e7eb]">
                <span className="font-semibold text-xs text-[#202124] flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-[#1a73e8]" />
                  <span>SERP Length Check</span>
                </span>
                <span
                  className={`text-[11px] font-medium ${
                    data.metaStatus === 'optimal' ? 'text-[#137333]' : 'text-[#b06000]'
                  }`}
                >
                  {data.metaStatus === 'optimal' ? 'SERP Ready' : 'Needs Tuning'}
                </span>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-[#202124]">Meta Description</span>
                  <span
                    className={`font-mono font-semibold tabular-nums ${
                      data.metaStatus === 'optimal'
                        ? 'text-[#137333]'
                        : data.metaStatus === 'acceptable'
                        ? 'text-[#1a73e8]'
                        : 'text-[#c5221f]'
                    }`}
                  >
                    {data.metaLength} chars
                  </span>
                </div>

                <div className="relative w-full h-2 bg-[#e5e7eb] rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      data.metaStatus === 'optimal'
                        ? 'bg-[#137333]'
                        : data.metaStatus === 'acceptable'
                        ? 'bg-[#1a73e8]'
                        : 'bg-[#f9ab00]'
                    }`}
                    style={{ width: `${Math.min(100, (data.metaLength / 180) * 100)}%` }}
                  />
                </div>

                <p className="text-[11px] text-[#5f6368] leading-relaxed">{data.metaMessage}</p>

                
              </div>

              <div className="pt-2 border-t border-[#e5e7eb] space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-[#202124]">Title Length</span>
                  <span
                    className={`font-mono font-semibold tabular-nums ${
                      data.titleStatus === 'optimal' ? 'text-[#137333]' : 'text-[#b06000]'
                    }`}
                  >
                    {data.titleLength} chars
                  </span>
                </div>
                <div className="w-full h-1.5 bg-[#e5e7eb] rounded-full overflow-hidden">
                  <div
                    className={`h-full ${
                      data.titleStatus === 'optimal' ? 'bg-[#137333]' : 'bg-[#f9ab00]'
                    }`}
                    style={{ width: `${Math.min(100, (data.titleLength / 70) * 100)}%` }}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-1 text-[11px] text-[#5f6368]">
                <span>
                  Words: <strong className="font-mono text-[#202124]">{data.wordCount.toLocaleString()}</strong>
                </span>
                <span>·</span>
                <span>
                  FAQs: <strong className="text-[#202124]">{data.hasFaqs ? 'Yes' : 'None'}</strong>
                </span>
                <span>·</span>
                <span>
                  Blocks: <strong className="font-mono text-[#202124]">{article.sections.length}</strong>
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

