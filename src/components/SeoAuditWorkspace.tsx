import React, { useState, useMemo, useEffect } from 'react';
import {
  ShieldCheck,
  GitBranch,
  Bot,
  Code2,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Copy,
  Check,
  Download,
  Sparkles,
  ExternalLink,
  ArrowRight,
  Globe,
  FileText,
} from 'lucide-react';
import { ArticleData } from '../types';
import {
  SeoAuditReport,
  SeoActionItem,
  TopicClusterPlan,
  GeoOptimizationResult,
  buildAndValidateArticleSchema,
  buildLlmsTxt,
  extractArticleMetrics,
} from '../utils/seoSuite';
import { triggerFileDownload } from '../utils/htmlImporter';
import { slugify } from '../utils/markdown';
import { localPublicationReview } from '../utils/publicationExtras';
import { type ClientAiConfig, toServerAiPayload } from '../utils/localAiConfig';

interface SeoAuditWorkspaceProps {
  article: ArticleData;
  aiConfig?: ClientAiConfig;
  onUpdateArticle: (updates: Partial<ArticleData>, toastMsg?: string) => void;
  onAutoWriteTopic: (topic: string) => void;
}

type AuditSubTab = 'audit' | 'clusters' | 'geo' | 'schema';

const isSafeHttpUrl = (url?: string): boolean => Boolean(url && /^https?:\/\//i.test(url.trim()));

const escapeHtml = (str: unknown): string =>
  String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export const SeoAuditWorkspace: React.FC<SeoAuditWorkspaceProps> = ({
  article,
  aiConfig,
  onUpdateArticle,
  onAutoWriteTopic,
}) => {
  const [subTab, setSubTab] = useState<AuditSubTab>('audit');

  // Audit state
  const [auditMode, setAuditMode] = useState<'draft' | 'url'>('draft');
  const [auditUrl, setAuditUrl] = useState('');
  const [auditKeyword, setAuditKeyword] = useState(article.primaryKeyword || '');
  const [isAuditing, setIsAuditing] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [auditReport, setAuditReport] = useState<SeoAuditReport | null>(null);
  const [appliedFixes, setAppliedFixes] = useState<Record<string, boolean>>({});

  // Topic clusters state
  const [clusterNiche, setClusterNiche] = useState(article.primaryKeyword || article.category || '');
  const [isPlanning, setIsPlanning] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  const [clusterPlan, setClusterPlan] = useState<TopicClusterPlan | null>(null);

  // GEO state
  const [isOptimizingGeo, setIsOptimizingGeo] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [geoResult, setGeoResult] = useState<GeoOptimizationResult | null>(null);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Sync keyword & niche fields when switching or generating a new draft
  useEffect(() => {
    setAuditKeyword(article.primaryKeyword || '');
    setClusterNiche(article.primaryKeyword || article.category || '');
    setAuditReport(null);
    setAppliedFixes({});
    setGeoResult(null);
  }, [article.id]);

  const draftMetrics = useMemo(() => extractArticleMetrics(article), [article]);
  const schemaReport = useMemo(() => buildAndValidateArticleSchema(article), [article]);
  const defaultLlmsTxt = useMemo(() => buildLlmsTxt(article), [article]);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleRunAudit = async () => {
    if (auditMode === 'url' && !auditUrl.trim()) {
      setAuditError('Enter a public webpage URL starting with https://');
      return;
    }
    setIsAuditing(true);
    setAuditError(null);
    setAppliedFixes({});
    try {
      const res = await fetch('/api/seo-suite/audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: auditMode,
          article: auditMode === 'draft' ? article : undefined,
          url: auditMode === 'url' ? auditUrl.trim() : undefined,
          targetKeyword: auditKeyword.trim() || article.primaryKeyword || '',
          useSearchGrounding: false,
          aiConfig: aiConfig ? toServerAiPayload(aiConfig) : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'SEO audit failed.');
      setAuditReport(data.report);
    } catch (err: any) {
      setAuditError(err.message || 'SEO audit failed.');
    } finally {
      setIsAuditing(false);
    }
  };

  const handleApplyFix = (item: SeoActionItem) => {
    const payload = item.fixPayload || {};
    if (item.fixType === 'optimize_meta') {
      onUpdateArticle(
        {
          ...(payload.title ? { title: payload.title } : {}),
          ...(payload.description ? { description: payload.description } : {}),
          ...(payload.slug ? { slug: slugify(payload.slug) } : {}),
          ...(payload.primaryKeyword ? { primaryKeyword: payload.primaryKeyword } : {}),
        },
        `Applied fix: ${item.title}`
      );
    } else if (item.fixType === 'enable_toc') {
      onUpdateArticle({ showTableOfContents: true }, 'Enabled Table of Contents');
    } else if (item.fixType === 'enable_disclosure') {
      onUpdateArticle({ affiliateDisclosure: true }, 'Enabled affiliate disclosure');
    } else if (item.fixType === 'insert_keywords') {
      const merged = Array.from(
        new Set([...(article.secondaryKeywords || []), ...(payload.secondaryKeywords || auditReport?.missingSemanticTerms || [])])
      );
      onUpdateArticle({ secondaryKeywords: merged }, 'Added missing semantic keywords');
    } else if (item.fixType === 'add_geo_summary') {
      const sec = payload.section || {
        id: `geo_sum_${Date.now()}`,
        type: 'key_takeaways' as const,
        heading: 'Quick Answer & Key Takeaways',
        takeaways: [
          article.description || `Core guidance for ${article.primaryKeyword || article.title}.`,
          'Compare real specs, durability, and price-to-value before deciding.',
          'Review the FAQ section below for quick answers to common buyer questions.',
        ],
      };
      onUpdateArticle({ sections: [sec, ...article.sections] }, 'Added Direct Answer block');
    } else if (item.fixType === 'add_faq') {
      const sec = payload.section || {
        id: `seo_faq_${Date.now()}`,
        type: 'faq' as const,
        heading: 'Frequently Asked Questions',
        faqItems: [
          {
            id: `faq_${Date.now()}_1`,
            question: `What matters most when choosing ${article.primaryKeyword || article.title}?`,
            answer: 'Focus on build quality, daily ergonomics, verified specs, and honest trade-offs rather than headline marketing claims.',
          },
        ],
      };
      onUpdateArticle({ sections: [...article.sections, sec] }, 'Added FAQ section');
    }
    setAppliedFixes((prev) => ({ ...prev, [item.id]: true }));
  };

  const handleExportAuditReport = () => {
    if (!auditReport) return;
    const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>SEO Audit - ${escapeHtml(auditReport.targetLabel)}</title>
<style>body{font-family:system-ui,-apple-system,sans-serif;max-width:860px;margin:40px auto;padding:0 24px;color:#202124;line-height:1.6}h1{font-size:28px}.card{border:1px solid #e5e7eb;border-radius:10px;padding:16px;margin:14px 0}.score{font-size:38px;font-weight:700;color:#1a73e8}</style>
</head>
<body>
<h1>SEO &amp; GEO Audit Report</h1>
<p><strong>Target:</strong> ${escapeHtml(auditReport.targetLabel)} · <strong>Words:</strong> ${escapeHtml(auditReport.wordCount)}</p>
<div class="card"><div class="score">${escapeHtml(auditReport.overallScore)}/100 (${escapeHtml(auditReport.grade)})</div></div>
<h2>5-Pillar Breakdown</h2>
${auditReport.pillars
  .map(
    (p) =>
      `<div class="card"><h3>${escapeHtml(p.label)} — ${escapeHtml(p.score)}/100</h3><p>${escapeHtml(p.summary)}</p><ul>${p.findings
        .map((f) => `<li>${escapeHtml(f)}</li>`)
        .join('')}</ul></div>`
  )
  .join('')}
<h2>Action Plan</h2>
${auditReport.actionPlan
  .map(
    (a) =>
      `<div class="card"><strong>[${escapeHtml(a.priority.toUpperCase())}] ${escapeHtml(a.title)}</strong><p>${escapeHtml(a.explanation)}</p></div>`
  )
  .join('')}
</body></html>`;
    triggerFileDownload(html, `seo-audit-${slugify(auditReport.targetLabel)}.html`, 'text/html;charset=utf-8');
  };

  const handleRunClusterPlan = async () => {
    if (!clusterNiche.trim()) {
      setPlanError('Enter a niche or seed topic first.');
      return;
    }
    setIsPlanning(true);
    setPlanError(null);
    try {
      const res = await fetch('/api/seo-suite/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          niche: clusterNiche.trim(),
          useSearchGrounding: true,
          aiConfig: aiConfig ? toServerAiPayload(aiConfig) : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not build topic cluster.');
      setClusterPlan(data.plan);
    } catch (err: any) {
      setPlanError(err.message || 'Could not build topic cluster.');
    } finally {
      setIsPlanning(false);
    }
  };

  const handleRunGeo = async () => {
    setIsOptimizingGeo(true);
    setGeoError(null);
    try {
      const res = await fetch('/api/seo-suite/geo-optimize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          article,
          aiConfig: aiConfig ? toServerAiPayload(aiConfig) : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'GEO analysis failed.');
      setGeoResult(data.result);
    } catch (err: any) {
      setGeoError(err.message || 'GEO analysis failed.');
    } finally {
      setIsOptimizingGeo(false);
    }
  };

  const localReview=localPublicationReview(article);
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <section className="bg-white border rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap gap-3 items-center justify-between"><div><h2 className="font-semibold text-base">Local publication readiness</h2><p className="text-xs text-gray-600 mt-1">Checks the current draft without calling AI. This is not a ranking, traffic forecast, or advertising approval.</p></div><button type="button" onClick={()=>{if(Object.keys(localReview.updates).length)onUpdateArticle(localReview.updates,'Applied safe local SEO fixes');}} disabled={!Object.keys(localReview.updates).length} className="px-4 h-9 bg-blue-600 text-white rounded-lg text-xs font-semibold disabled:opacity-40">Apply safe SEO fixes ({Object.keys(localReview.updates).length})</button></div>
        <div className="grid sm:grid-cols-2 gap-2">{localReview.checks.map(check=><div key={check.label} className="border rounded-lg p-2 text-xs"><span className={check.ok?'font-medium text-green-700':'font-medium text-amber-700'}>{check.ok?'Ready: ':'Review: '}{check.label}</span><p className="text-gray-600 mt-1">{check.detail}</p></div>)}</div>
        <p className="text-xs text-gray-500">Safe fixes only fill missing metadata, add a disclosure when actual affiliate links are detected, or calculate reading time. Existing titles, slugs and article text remain unchanged.</p>
      </section>
      {/* Page Title & Clean Sub-Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#e5e7eb] pb-4">
        <div>
          <h1 className="text-2xl font-bold text-[#202124]">SEO &amp; AI Search Audit</h1>
          <p className="text-sm text-[#5f6368] mt-1">
            Audit your active draft or any live URL, plan topic clusters, and inspect Schema &amp; AI Overview readiness.
          </p>
        </div>
        <div className="flex items-center gap-1 overflow-x-auto">
          {[
            { id: 'audit' as AuditSubTab, label: 'SEO Audit', icon: ShieldCheck },
            { id: 'clusters' as AuditSubTab, label: 'Topic Clusters', icon: GitBranch },
            { id: 'geo' as AuditSubTab, label: 'AI Search (GEO)', icon: Bot },
            { id: 'schema' as AuditSubTab, label: 'Schema JSON-LD', icon: Code2 },
          ].map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`h-9 px-3.5 rounded-lg text-sm font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#e8f0fe] text-[#1a73e8] font-semibold'
                    : 'text-[#5f6368] hover:text-[#202124] hover:bg-[#f1f3f4]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* SUB-TAB 1: SEO & GEO AUDIT */}
      {subTab === 'audit' && (
        <div className="space-y-6">
          <div className="bg-white border border-[#e5e7eb] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex bg-[#f1f3f4] p-1 rounded-lg">
                <button
                  type="button"
                  onClick={() => setAuditMode('draft')}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                    auditMode === 'draft' ? 'bg-white text-[#202124] shadow-2xs' : 'text-[#5f6368]'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Active Draft</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAuditMode('url')}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                    auditMode === 'url' ? 'bg-white text-[#202124] shadow-2xs' : 'text-[#5f6368]'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>Live Website URL</span>
                </button>
              </div>

              {auditMode === 'draft' && (
                <div className="text-xs text-[#5f6368] font-mono tabular-nums">
                  {draftMetrics.wordCount} words · {draftMetrics.headingsCount} headings · {draftMetrics.faqCount} FAQs
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              {auditMode === 'url' ? (
                <div className="md:col-span-6">
                  <label className="block text-xs font-semibold text-[#5f6368] mb-1">Public Webpage URL</label>
                  <input
                    type="url"
                    value={auditUrl}
                    onChange={(e) => setAuditUrl(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !isAuditing) {
                        e.preventDefault();
                        handleRunAudit();
                      }
                    }}
                    placeholder="https://example.com/blog/guide"
                    className="w-full h-10 px-3 bg-white border border-[#dadce0] rounded-lg text-sm text-[#202124]"
                  />
                </div>
              ) : (
                <div className="md:col-span-6">
                  <label className="block text-xs font-semibold text-[#5f6368] mb-1">Auditing Current Article</label>
                  <div className="h-10 px-3 bg-[#f8fafc] border border-[#e5e7eb] rounded-lg flex items-center text-sm font-medium text-[#202124] truncate">
                    {article.title || 'Untitled Draft'}
                  </div>
                </div>
              )}

              <div className="md:col-span-4">
                <label className="block text-xs font-semibold text-[#5f6368] mb-1">Target Keyword</label>
                <input
                  type="text"
                  value={auditKeyword}
                  onChange={(e) => setAuditKeyword(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !isAuditing) {
                      e.preventDefault();
                      handleRunAudit();
                    }
                  }}
                  placeholder="Optional target keyword"
                  className="w-full h-10 px-3 bg-white border border-[#dadce0] rounded-lg text-sm text-[#202124]"
                />
              </div>

              <div className="md:col-span-2 flex items-end">
                <button
                  type="button"
                  onClick={handleRunAudit}
                  disabled={isAuditing}
                  className="w-full h-10 px-4 bg-[#1a73e8] hover:bg-[#1557b0] disabled:bg-[#dadce0] text-white rounded-lg text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  {isAuditing ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                  <span>{isAuditing ? 'Auditing...' : 'Run Audit'}</span>
                </button>
              </div>
            </div>

            {auditError && (
              <p className="text-sm text-[#c5221f] bg-[#fce8e6] border border-[#f6aea9] px-3.5 py-2.5 rounded-lg">
                {auditError}
              </p>
            )}
          </div>

          {auditReport && (
            <div className="space-y-5">
              {/* Score Overview */}
              <div className="bg-white border border-[#e5e7eb] rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-5">
                  <div className="w-20 h-20 rounded-2xl bg-[#e8f0fe] flex flex-col items-center justify-center shrink-0">
                    <span className="text-3xl font-bold font-mono tabular-nums text-[#1a73e8]">
                      {auditReport.overallScore}
                    </span>
                    <span className="text-[11px] font-semibold text-[#174ea6]">Grade {auditReport.grade}</span>
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-[#202124]">{auditReport.targetLabel}</h2>
                    <p className="text-xs text-[#5f6368] mt-1 font-mono tabular-nums">
                      {auditReport.wordCount} words · Citability {auditReport.geoReadiness?.citabilityScore ?? 0}/100 · {auditReport.actionPlan.length} recommendations
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleExportAuditReport}
                  className="h-9 px-3.5 bg-white hover:bg-[#f8fafc] border border-[#dadce0] rounded-lg text-sm font-medium text-[#202124] flex items-center gap-1.5 self-start sm:self-center cursor-pointer"
                >
                  <Download className="w-4 h-4 text-[#5f6368]" />
                  <span>Export Report</span>
                </button>
              </div>

              {/* 5 Pillars */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {auditReport.pillars.map((pillar) => (
                  <div key={pillar.id} className="bg-white border border-[#e5e7eb] rounded-xl p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-[#202124]">{pillar.label}</span>
                      <span
                        className={`text-sm font-bold font-mono tabular-nums ${
                          pillar.score >= 80
                            ? 'text-[#137333]'
                            : pillar.score >= 60
                            ? 'text-[#b06000]'
                            : 'text-[#c5221f]'
                        }`}
                      >
                        {pillar.score}/100
                      </span>
                    </div>
                    <div className="h-1.5 bg-[#f1f3f4] rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          pillar.score >= 80
                            ? 'bg-[#137333]'
                            : pillar.score >= 60
                            ? 'bg-[#f9ab00]'
                            : 'bg-[#d93025]'
                        }`}
                        style={{ width: `${Math.max(4, Math.min(100, pillar.score))}%` }}
                      />
                    </div>
                    <p className="text-xs text-[#5f6368] leading-relaxed">{pillar.summary}</p>
                    <ul className="space-y-1 pt-1">
                      {pillar.findings.slice(0, 3).map((f, idx) => (
                        <li key={idx} className="text-xs text-[#3c4043] leading-snug flex items-start gap-1.5">
                          <span className="text-[#80868b] mt-0.5">•</span>
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>

              {/* Actionable 1-Click Fixes */}
              {auditReport.actionPlan.length > 0 && (
                <div className="bg-white border border-[#e5e7eb] rounded-xl p-5 space-y-3">
                  <h3 className="text-base font-semibold text-[#202124]">Recommended Improvements</h3>
                  <div className="divide-y divide-[#f1f3f4]">
                    {auditReport.actionPlan.map((item) => {
                      const canApply = auditMode === 'draft' && item.fixType && item.fixType !== 'manual';
                      const isApplied = appliedFixes[item.id];
                      return (
                        <div key={item.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2 text-xs">
                              <span
                                className={`font-semibold uppercase tracking-wide ${
                                  item.priority === 'critical'
                                    ? 'text-[#c5221f]'
                                    : item.priority === 'high'
                                    ? 'text-[#b06000]'
                                    : 'text-[#137333]'
                                }`}
                              >
                                {item.priority.replace('_', ' ')}
                              </span>
                              <span className="text-[#dadce0]">·</span>
                              <span className="text-[#5f6368]">{item.category}</span>
                            </div>
                            <p className="text-sm font-semibold text-[#202124]">{item.title}</p>
                            <p className="text-xs text-[#5f6368] leading-relaxed">{item.explanation}</p>
                          </div>

                          {canApply && (
                            <button
                              type="button"
                              disabled={isApplied}
                              onClick={() => handleApplyFix(item)}
                              className={`h-9 px-3.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer ${
                                isApplied
                                  ? 'bg-[#e6f4ea] text-[#137333]'
                                  : 'bg-[#1a73e8] hover:bg-[#1557b0] text-white'
                              }`}
                            >
                              {isApplied ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Sparkles className="w-3.5 h-3.5" />}
                              <span>{isApplied ? 'Applied' : 'Auto-Fix'}</span>
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 2: TOPIC CLUSTERS */}
      {subTab === 'clusters' && (
        <div className="space-y-6">
          <div className="bg-white border border-[#e5e7eb] rounded-xl p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-9">
                <label className="block text-xs font-semibold text-[#5f6368] mb-1">
                  Niche or Seed Topic
                </label>
                <input
                  type="text"
                  value={clusterNiche}
                  onChange={(e) => setClusterNiche(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !isPlanning) {
                      e.preventDefault();
                      handleRunClusterPlan();
                    }
                  }}
                  placeholder="e.g. Home espresso gear, Ergonomic home office, Ultralight hiking"
                  className="w-full h-10 px-3 bg-white border border-[#dadce0] rounded-lg text-sm text-[#202124]"
                />
              </div>
              <div className="sm:col-span-3 flex items-end">
                <button
                  type="button"
                  onClick={handleRunClusterPlan}
                  disabled={isPlanning}
                  className="w-full h-10 px-4 bg-[#1a73e8] hover:bg-[#1557b0] disabled:bg-[#dadce0] text-white rounded-lg text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isPlanning ? <Loader2 className="w-4 h-4 animate-spin" /> : <GitBranch className="w-4 h-4" />}
                  <span>{isPlanning ? 'Planning...' : 'Build Cluster'}</span>
                </button>
              </div>
            </div>
            {planError && (
              <p className="text-sm text-[#c5221f] bg-[#fce8e6] border border-[#f6aea9] px-3.5 py-2.5 rounded-lg">
                {planError}
              </p>
            )}
          </div>

          {clusterPlan && (
            <div className="space-y-5">
              <div className="bg-white border border-[#1a73e8]/30 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <span className="text-xs font-semibold text-[#1a73e8] uppercase tracking-wide">
                    Pillar Page
                  </span>
                  <h3 className="text-lg font-bold text-[#202124]">{clusterPlan.pillarPage.title}</h3>
                  <p className="text-sm text-[#5f6368]">{clusterPlan.pillarPage.summary}</p>
                  <p className="text-xs font-mono text-[#5f6368]">
                    Keyword: {clusterPlan.pillarPage.primaryKeyword} · ~{clusterPlan.pillarPage.targetWordCount} words
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onAutoWriteTopic(clusterPlan.pillarPage.title)}
                  className="h-9 px-4 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <span>Auto-Write Pillar</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {clusterPlan.clusters.map((spoke) => (
                  <div
                    key={spoke.id}
                    className="bg-white border border-[#e5e7eb] rounded-xl p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="text-xs text-[#5f6368] font-mono">
                        {spoke.searchIntent} · {spoke.frameworkType} · ~{spoke.targetWordCount} words
                      </div>
                      <h4 className="text-sm font-bold text-[#202124] leading-snug">{spoke.title}</h4>
                      <p className="text-xs text-[#5f6368] leading-relaxed">{spoke.angle}</p>
                      <p className="text-xs text-[#3c4043]">
                        <strong>Keyword:</strong> {spoke.primaryKeyword}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onAutoWriteTopic(spoke.title)}
                      className="h-9 px-3 bg-[#f8fafc] hover:bg-[#e8f0fe] text-[#1a73e8] border border-[#dadce0] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Auto-Write This Post</span>
                    </button>
                  </div>
                ))}
              </div>

              {clusterPlan.sources && clusterPlan.sources.filter((s) => isSafeHttpUrl(s.uri)).length > 0 && (
                <div className="bg-white border border-[#e5e7eb] rounded-xl p-4">
                  <p className="text-xs font-semibold text-[#5f6368] mb-2">Web Sources Consulted</p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                    {clusterPlan.sources
                      .filter((s) => isSafeHttpUrl(s.uri))
                      .slice(0, 6)
                      .map((src, idx) => (
                        <a
                          key={idx}
                          href={src.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-[#1a73e8] hover:underline inline-flex items-center gap-1 max-w-[260px] truncate"
                        >
                          <span className="truncate">{src.title || src.uri}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                      ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 3: GEO & llms.txt */}
      {subTab === 'geo' && (
        <div className="space-y-6">
          <div className="bg-white border border-[#e5e7eb] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold text-[#202124]">
                AI Overview &amp; Perplexity Citability (GEO)
              </h3>
              <p className="text-sm text-[#5f6368] mt-0.5">
                Analyze how well Google AI Overviews and AI assistants can extract and cite your draft.
              </p>
            </div>
            <button
              type="button"
              onClick={handleRunGeo}
              disabled={isOptimizingGeo}
              className="h-10 px-4 bg-[#1a73e8] hover:bg-[#1557b0] disabled:bg-[#dadce0] text-white rounded-lg text-sm font-semibold flex items-center gap-2 shrink-0 cursor-pointer"
            >
              {isOptimizingGeo ? <Loader2 className="w-4 h-4 animate-spin" /> : <Bot className="w-4 h-4" />}
              <span>{isOptimizingGeo ? 'Analyzing...' : 'Analyze AI Citability'}</span>
            </button>
          </div>

          {geoError && (
            <p className="text-sm text-[#c5221f] bg-[#fce8e6] border border-[#f6aea9] px-4 py-3 rounded-xl">
              {geoError}
            </p>
          )}

          {geoResult && (
            <div className="space-y-5">
              <div className="bg-white border border-[#e5e7eb] rounded-xl p-5 flex items-center gap-5">
                <div className="w-16 h-16 rounded-xl bg-[#e8f0fe] flex items-center justify-center shrink-0">
                  <span className="text-2xl font-bold font-mono tabular-nums text-[#1a73e8]">
                    {geoResult.citabilityScore}
                  </span>
                </div>
                <div>
                  <h4 className="text-sm font-bold text-[#202124]">AI Citability Score</h4>
                  <p className="text-sm text-[#5f6368] mt-0.5">{geoResult.summaryAssessment}</p>
                </div>
              </div>

              {geoResult.directAnswerBlock && (
                <div className="bg-white border border-[#e5e7eb] rounded-xl p-5 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <h4 className="text-sm font-bold text-[#202124]">
                      Suggested Direct Answer Block
                    </h4>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateArticle(
                          {
                            sections: [
                              {
                                id: `geo_ans_${Date.now()}`,
                                type: 'key_takeaways',
                                heading: geoResult.directAnswerBlock.heading,
                                body: geoResult.directAnswerBlock.body,
                                takeaways: geoResult.directAnswerBlock.takeaways,
                              },
                              ...article.sections,
                            ],
                          },
                          'Inserted Direct Answer block at top of draft'
                        )
                      }
                      className="h-8 px-3 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      Insert at Top of Article
                    </button>
                  </div>
                  <p className="text-sm text-[#202124] leading-relaxed bg-[#f8fafc] p-3.5 rounded-lg border border-[#e5e7eb]">
                    {geoResult.directAnswerBlock.body}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Always-available llms.txt card */}
          <div className="bg-white border border-[#e5e7eb] rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-[#202124]">llms.txt for AI Crawlers</h4>
                <p className="text-xs text-[#5f6368]">Upload to your site root so AI search engines index your article accurately.</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => copyText('llms', geoResult?.llmsTxt || defaultLlmsTxt)}
                  className="h-8 px-3 bg-white hover:bg-[#f8fafc] border border-[#dadce0] rounded-lg text-xs font-medium text-[#202124] flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedKey === 'llms' ? <Check className="w-3.5 h-3.5 text-[#137333]" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedKey === 'llms' ? 'Copied' : 'Copy'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerFileDownload(geoResult?.llmsTxt || defaultLlmsTxt, 'llms.txt', 'text/plain;charset=utf-8')
                  }
                  className="h-8 px-3 bg-white hover:bg-[#f8fafc] border border-[#dadce0] rounded-lg text-xs font-medium text-[#202124] flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </button>
              </div>
            </div>
            <pre className="p-4 bg-[#f8fafc] border border-[#e5e7eb] rounded-lg text-xs font-mono text-[#3c4043] overflow-x-auto whitespace-pre-wrap max-h-64">
              {geoResult?.llmsTxt || defaultLlmsTxt}
            </pre>
          </div>
        </div>
      )}

      {/* SUB-TAB 4: SCHEMA JSON-LD */}
      {subTab === 'schema' && (
        <div className="space-y-5">
          <div className="bg-white border border-[#e5e7eb] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-[#202124]">Structured Data (Schema.org JSON-LD)</h3>
                <p className="text-xs text-[#5f6368] mt-0.5 font-mono">
                  Active types: {schemaReport.detectedTypes.join(' · ')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => copyText('schema', schemaReport.jsonLdScript)}
                className="h-9 px-3.5 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                {copiedKey === 'schema' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedKey === 'schema' ? 'Copied JSON-LD' : 'Copy Script'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 bg-[#f8fafc] border border-[#e5e7eb] rounded-lg space-y-2">
                <p className="text-xs font-semibold text-[#137333] uppercase tracking-wider">Passed Checks</p>
                {schemaReport.passedChecks.map((c, idx) => (
                  <div key={idx} className="flex items-start gap-2 text-xs text-[#202124]">
                    <CheckCircle2 className="w-4 h-4 text-[#137333] shrink-0 mt-0.5" />
                    <span>{c}</span>
                  </div>
                ))}
              </div>
              <div className="p-4 bg-[#f8fafc] border border-[#e5e7eb] rounded-lg space-y-2">
                <p className="text-xs font-semibold text-[#b06000] uppercase tracking-wider">
                  {schemaReport.warnings.length > 0 ? 'Suggestions' : 'All Clear'}
                </p>
                {schemaReport.warnings.length === 0 ? (
                  <p className="text-xs text-[#137333]">All Schema.org checks passed with zero warnings.</p>
                ) : (
                  schemaReport.warnings.map((w, idx) => (
                    <div key={idx} className="flex items-start gap-2 text-xs text-[#3c4043]">
                      <AlertTriangle className="w-4 h-4 text-[#f9ab00] shrink-0 mt-0.5" />
                      <span>{w}</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <pre className="p-4 bg-[#202124] text-[#e8eaed] rounded-lg text-xs font-mono overflow-x-auto max-h-96">
              {schemaReport.jsonLdScript}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
};
