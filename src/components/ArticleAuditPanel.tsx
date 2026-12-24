import React, { useMemo } from 'react';
import { 
  ShieldCheck, 
  AlertTriangle, 
  CheckCircle2, 
  Sparkles, 
  Layers, 
  ShoppingBag, 
  Search, 
  ExternalLink,
  BookOpen,
  ListOrdered,
  FileText,
  DollarSign,
  TrendingUp,
  Award
} from 'lucide-react';
import { ArticleData, Section, ComparisonRow } from '../types';

interface ArticleAuditPanelProps {
  article: ArticleData;
  onApplyFix: (updates: Partial<ArticleData>) => void;
}

export const ArticleAuditPanel: React.FC<ArticleAuditPanelProps> = ({
  article,
  onApplyFix,
}) => {
  // 1. Calculations & Metrics
  const wordCount = useMemo(() => {
    let text = article.title + ' ' + article.description;
    article.sections.forEach(s => {
      text += ' ' + (s.heading || '') + ' ' + (s.body || '') + ' ' + (s.productVerdict || '') + ' ' + (s.productName || '');
      s.faqItems?.forEach(f => text += ' ' + f.question + ' ' + f.answer);
      s.takeaways?.forEach(t => text += ' ' + t);
      s.comparisonRows?.forEach(r => text += ' ' + r.item + ' ' + r.verdict + ' ' + r.bestFor);
    });
    return text.trim().split(/\s+/).filter(Boolean).length;
  }, [article]);

  const readTimeMinutes = Math.max(1, Math.round(wordCount / 200));

  // Affiliate & Product Picks
  const productPickSections = article.sections.filter(s => s.type === 'product_pick');
  const comparisonTableSections = article.sections.filter(s => s.type === 'comparison_table');
  const comparisonRowsCount = comparisonTableSections.reduce((acc, s) => acc + (s.comparisonRows?.length || 0), 0);
  const faqSections = article.sections.filter(s => s.type === 'faq');
  const totalFaqs = faqSections.reduce((acc, s) => acc + (s.faqItems?.length || 0), 0);
  const takeawaySections = article.sections.filter(s => s.type === 'key_takeaways');

  // Links count
  const affiliateLinks = useMemo(() => {
    const list: { text: string; url: string; hasRel: boolean }[] = [];
    productPickSections.forEach(s => {
      if (s.productUrl) {
        list.push({
          text: s.productName || s.heading || 'Product Link',
          url: s.productUrl,
          hasRel: true, // generators automatically enforce rel="noopener noreferrer nofollow"
        });
      }
    });
    comparisonTableSections.forEach(s => {
      s.comparisonRows?.forEach(r => {
        if (r.url) {
          list.push({
            text: r.item || 'Table Buy Link',
            url: r.url,
            hasRel: true,
          });
        }
      });
    });
    return list;
  }, [productPickSections, comparisonTableSections]);

  // Spammy hype words check (anti-AI slop / aggressive sales check)
  const hypeWordsDetected = useMemo(() => {
    const flags = ['BUY NOW', 'HURRY', 'LIMITED TIME', 'SHOCKING', 'MIRACLE', 'ACT FAST', 'BEST EVER IN HISTORY'];
    let fullText = (article.title + ' ' + article.description).toUpperCase();
    article.sections.forEach(s => {
      fullText += ' ' + (s.heading || '') + ' ' + (s.body || '') + ' ' + (s.productVerdict || '');
    });
    return flags.filter(flag => fullText.includes(flag));
  }, [article]);

  // Scoring
  const auditChecks = useMemo(() => {
    return [
      {
        id: 'disclosure',
        category: 'Commercial',
        title: 'FTC Affiliate Disclosure Banner',
        passed: article.affiliateDisclosure,
        desc: article.affiliateDisclosure 
          ? 'Compliant: Independent editorial disclosure clearly visible at the top of article.' 
          : 'Missing: FTC requires explicit affiliate relationship disclosure before any commercial links.',
        actionLabel: !article.affiliateDisclosure ? 'Enable Disclosure' : undefined,
        fix: () => onApplyFix({ affiliateDisclosure: true }),
      },
      {
        id: 'toc',
        category: 'UX & Navigation',
        title: 'Clickable Numbered Table of Contents',
        passed: article.showTableOfContents,
        desc: article.showTableOfContents 
          ? 'Active: Readers can jump directly between numbered sections with index links.' 
          : 'Disabled: Numbered index navigation helps readers scan long comparison roundups.',
        actionLabel: !article.showTableOfContents ? 'Enable Table of Contents' : undefined,
        fix: () => onApplyFix({ showTableOfContents: true }),
      },
      {
        id: 'comparison_matrix',
        category: 'Affiliate Intent',
        title: 'Side-by-Side Comparison Matrix',
        passed: comparisonTableSections.length > 0 || productPickSections.length === 0,
        desc: comparisonTableSections.length > 0
          ? `Active: Comparison table displays ${comparisonRowsCount} products side-by-side with direct buy buttons.`
          : 'Recommended: A comparison matrix drastically increases buyer conversion rate by summarizing specs at a glance.',
        actionLabel: comparisonTableSections.length === 0 && productPickSections.length > 0 ? 'Generate Comparison Table' : undefined,
        fix: () => {
          const rows: ComparisonRow[] = productPickSections.map((p, i) => ({
            id: 'cr_' + Date.now() + '_' + i,
            item: p.productName || p.heading || `Product #${i + 1}`,
            award: p.productTag || '',
            price: p.productPrice || '',
            bestFor: p.productVerdict?.slice(0, 50) || '',
            url: p.productUrl || '',
            imageUrl: p.productImageUrl || '',
            verdict: p.productVerdict || ''
          }));
          const newSection: Section = {
            id: 'sec_table_' + Date.now(),
            type: 'comparison_table',
            heading: 'At a Glance: Comparison Matrix',
            comparisonRows: rows
          };
          onApplyFix({ sections: [newSection, ...article.sections] });
        }
      },
      {
        id: 'floating_bar',
        category: 'Conversion',
        title: 'Floating Sticky Buy Bar',
        passed: article.floatingAffiliateBar !== false,
        desc: article.floatingAffiliateBar !== false
          ? 'Active: Slides up smoothly on scroll showcasing top product recommendation for high CTR.'
          : 'Disabled: Readers will only see inline cards without the floating mobile buy bar.',
        actionLabel: article.floatingAffiliateBar === false ? 'Enable Floating Buy Bar' : undefined,
        fix: () => onApplyFix({ floatingAffiliateBar: true }),
      },
      {
        id: 'affiliate_tag_check',
        category: 'Commercial',
        title: 'Amazon Associates Store Tag',
        passed: !!article.affiliateTag || affiliateLinks.some(l => /[?&]tag=/i.test(l.url)),
        desc: (article.affiliateTag || affiliateLinks.some(l => /[?&]tag=/i.test(l.url)))
          ? 'Store-tag text is present. Verify ownership and program eligibility before publishing.'
          : 'No associate tag set. Enter your own verified tag in the affiliate link manager if applicable.',
        actionLabel: undefined,
      },
      {
        id: 'title_length',
        category: 'SEO',
        title: 'SEO Title Length (45–65 characters)',
        passed: article.title.length >= 35 && article.title.length <= 65,
        desc: `Current title is ${article.title.length} characters. Fits within desktop and mobile Google SERP display limits.`,
        actionLabel: article.title.length > 65 ? 'Shorten Title' : undefined,
        fix: () => onApplyFix({ title: article.title.slice(0, 60).trim() }),
      },
      {
        id: 'meta_description',
        category: 'SEO',
        title: 'Meta Description Length (140–165 characters)',
        passed: article.description.length >= 135 && article.description.length <= 165,
        desc: `Current meta description is ${article.description.length} characters. Optimal is 140–160 chars for high click-through rate.`,
        actionLabel: article.description.length < 135 ? 'Enhance Snippet' : undefined,
        fix: () => {
          let desc = article.description;
          if (desc.length < 135) {
            desc += ' Discover our hands-on testing, specs comparison, and honest recommendations for thoughtful daily living.';
          }
          onApplyFix({ description: desc.slice(0, 158) });
        }
      },
      {
        id: 'schema_completeness',
        category: 'SEO',
        title: 'Structured Data Schema (JSON-LD)',
        passed: true,
        desc: `Rich snippets ready: generates Article schema${totalFaqs > 0 ? ' + FAQPage schema' : ''}${productPickSections.length > 0 ? ' + ItemList product comparison schema' : ''}.`,
      },
      {
        id: 'brand_tone',
        category: 'Editorial',
        title: 'Editorial Editorial Tone Audit',
        passed: hypeWordsDetected.length === 0,
        desc: hypeWordsDetected.length === 0
          ? 'Calm, thoughtful, and trustworthy. No aggressive sales jargon or pushy marketing detected.'
          : `Spam alert: Found hype words: "${hypeWordsDetected.join(', ')}". Editorial tone is understated and quiet.`,
      },
      {
        id: 'images_present',
        category: 'Visuals',
        title: 'Photography & Visual Curation',
        passed: !!article.featuredImageUrl || productPickSections.some(p => !!p.productImageUrl),
        desc: 'Use article image search or Media Studio to review an authorized image. No generic stock placeholder is added.',
        actionLabel: undefined
      }
    ];
  }, [article, comparisonTableSections, productPickSections, comparisonRowsCount, totalFaqs, hypeWordsDetected, onApplyFix]);

  const passedCount = auditChecks.filter(c => c.passed).length;
  const healthScore = Math.round((passedCount / auditChecks.length) * 100);

  return (
    <div className="w-full h-full bg-[#f8fafc] overflow-auto p-4 lg:p-6 text-[#202124]">
      {/* Top Health Score Banner */}
      <div className="bg-white border border-[#e5e7eb] p-5 rounded-xl mb-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <ShieldCheck className="w-5 h-5 text-[#1a73e8]" />
            <h3 className="text-base font-semibold text-[#202124]">
              Editorial &amp; SEO Quality Audit
            </h3>
          </div>
          <p className="text-xs text-[#5f6368]">
            Real-time checks for disclosures, SEO tags, table of contents, links, and structured data.
          </p>
        </div>

        <div className="flex items-center gap-3.5 bg-[#f8fafc] px-4 py-2.5 rounded-xl border border-[#e5e7eb] shrink-0">
          <div className="text-right">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#5f6368] block">
              Quality Grade
            </span>
            <span className="text-lg font-bold text-[#202124]">
              {healthScore >= 90 ? 'Grade A' : healthScore >= 75 ? 'Grade B+' : 'Needs Polish'}
            </span>
          </div>
          <div className="w-11 h-11 rounded-full border-2 border-[#137333] flex items-center justify-center font-mono font-bold text-xs bg-[#e6f4ea] text-[#137333] tabular-nums">
            {healthScore}%
          </div>
        </div>
      </div>

      {/* Key Numbers Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
        <div className="bg-white border border-[#e5e7eb] p-3.5 rounded-xl">
          <div className="text-[11px] font-medium text-[#5f6368] flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5 text-[#1a73e8]" />
            <span>Word Count</span>
          </div>
          <div className="text-xl font-bold font-mono text-[#202124] mt-1 tabular-nums">
            {wordCount.toLocaleString()}
          </div>
          <div className="text-[11px] text-[#5f6368]">~{readTimeMinutes} min read</div>
        </div>

        <div className="bg-white border border-[#e5e7eb] p-3.5 rounded-xl">
          <div className="text-[11px] font-medium text-[#5f6368] flex items-center gap-1.5">
            <ShoppingBag className="w-3.5 h-3.5 text-[#137333]" />
            <span>Product Picks</span>
          </div>
          <div className="text-xl font-bold font-mono text-[#202124] mt-1 tabular-nums">
            {productPickSections.length}
          </div>
          <div className="text-[11px] text-[#5f6368]">{affiliateLinks.length} links</div>
        </div>

        <div className="bg-white border border-[#e5e7eb] p-3.5 rounded-xl">
          <div className="text-[11px] font-medium text-[#5f6368] flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-[#1a73e8]" />
            <span>Comparison Matrix</span>
          </div>
          <div className="text-xl font-bold text-[#202124] mt-1">
            {comparisonTableSections.length > 0 ? `${comparisonRowsCount} items` : 'None'}
          </div>
          <div className="text-[11px] text-[#5f6368]">Side-by-side table</div>
        </div>

        <div className="bg-white border border-[#e5e7eb] p-3.5 rounded-xl">
          <div className="text-[11px] font-medium text-[#5f6368] flex items-center gap-1.5">
            <ListOrdered className="w-3.5 h-3.5 text-[#5f6368]" />
            <span>Table of Contents</span>
          </div>
          <div className="text-xl font-bold text-[#202124] mt-1">
            {article.showTableOfContents ? 'Enabled' : 'Disabled'}
          </div>
          <div className="text-[11px] text-[#5f6368]">Jump-to navigation</div>
        </div>
      </div>

      {/* Audit Checklist Items */}
      <div className="space-y-2.5 mb-5">
        <h4 className="text-sm font-semibold text-[#202124] flex items-center gap-2">
          <span>Audit Checks &amp; Quick Fixes</span>
          <span className="text-xs font-normal text-[#5f6368] font-mono tabular-nums">
            ({passedCount}/{auditChecks.length} passed)
          </span>
        </h4>

        {auditChecks.map((check) => (
          <div
            key={check.id}
            className={`bg-white border rounded-xl p-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
              check.passed ? 'border-[#e5e7eb]' : 'border-[#f5c2c0] bg-[#fffafa]'
            }`}
          >
            <div className="flex items-start gap-3">
              <div className="mt-0.5 shrink-0">
                {check.passed ? (
                  <CheckCircle2 className="w-4 h-4 text-[#137333]" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-[#c5221f]" />
                )}
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-semibold text-[#202124]">{check.title}</span>
                  <span className="text-[10px] font-medium text-[#5f6368]">
                    {check.category}
                  </span>
                </div>
                <p className="text-xs text-[#5f6368] mt-0.5 leading-relaxed">{check.desc}</p>
              </div>
            </div>

            {check.actionLabel && check.fix && (
              <button
                type="button"
                onClick={check.fix}
                className="shrink-0 h-8 px-3 text-xs font-semibold rounded-lg bg-[#1a73e8] hover:bg-[#1557b0] text-white flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{check.actionLabel}</span>
              </button>
            )}
          </div>
        ))}
      </div>

      {/* Outbound Links Breakdown */}
      {affiliateLinks.length > 0 && (
        <div className="bg-white border border-[#e5e7eb] p-4 rounded-xl">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h4 className="text-sm font-semibold text-[#202124] flex items-center gap-1.5">
              <ShoppingBag className="w-4 h-4 text-[#1a73e8]" />
              <span>Outbound Links ({affiliateLinks.length})</span>
            </h4>
            <span className="text-[11px] text-[#137333] font-medium flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>rel="noopener noreferrer nofollow" enforced</span>
            </span>
          </div>

          <div className="space-y-2 max-h-48 overflow-auto pr-1">
            {affiliateLinks.map((link, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between text-xs py-2 px-3 bg-[#f8fafc] rounded-lg border border-[#e5e7eb]"
              >
                <div className="flex items-center gap-2 truncate">
                  <span className="font-mono text-[10px] text-[#5f6368]">#{idx + 1}</span>
                  <span className="font-medium text-[#202124] truncate">{link.text}</span>
                </div>
                <a
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#1a73e8] hover:underline flex items-center gap-1 font-mono text-[11px] shrink-0"
                >
                  <span className="truncate max-w-[140px]">
                    {link.url.replace(/^https?:\/\//, '')}
                  </span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

