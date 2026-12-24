import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  Link2,
  Check,
  Copy,
  Sparkles,
  AlertCircle,
  CheckCircle2,
  ShieldCheck,
  Tag,
  RefreshCw,
} from 'lucide-react';
import { ArticleData } from '../types';

interface AffiliateLinkManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  article: ArticleData;
  onUpdateArticle: (updates: Partial<ArticleData>) => void;
}

interface DetectedLink {
  sectionId: string;
  sectionIndex: number;
  rowId?: string;
  sourceType: 'product_pick' | 'comparison_row';
  title: string;
  price?: string;
  currentUrl: string;
  isAmazon: boolean;
  hasTag: boolean;
  detectedTag?: string;
}

export const AffiliateLinkManagerModal: React.FC<AffiliateLinkManagerModalProps> = ({
  isOpen,
  onClose,
  article,
  onUpdateArticle,
}) => {
  const [associateTag, setAssociateTag] = useState(article.affiliateTag || '');
  const [utmSource] = useState('foundforward');
  const [utmMedium] = useState('journal-blog');
  const [customParamKey, setCustomParamKey] = useState('ref');
  const [customParamValue, setCustomParamValue] = useState('foundforward');
  const [includeUtm, setIncludeUtm] = useState(false);
  const [copiedManifest, setCopiedManifest] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && article.affiliateTag) {
      setAssociateTag(article.affiliateTag);
    }
  }, [isOpen, article.affiliateTag]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const detectedLinks: DetectedLink[] = useMemo(() => {
    const list: DetectedLink[] = [];

    article.sections.forEach((sec, idx) => {
      if (sec.type === 'product_pick' && sec.productUrl) {
        const url = sec.productUrl;
        const isAmazon = /amazon\.|amzn\.to/i.test(url);
        const tagMatch = url.match(/[?&]tag=([^&#]+)/i);
        list.push({
          sectionId: sec.id,
          sectionIndex: idx,
          sourceType: 'product_pick',
          title: sec.productName || sec.heading || `Product Pick #${idx + 1}`,
          price: sec.productPrice,
          currentUrl: url,
          isAmazon,
          hasTag: !!tagMatch,
          detectedTag: tagMatch ? tagMatch[1] : undefined,
        });
      }

      if (sec.type === 'comparison_table' && sec.comparisonRows) {
        sec.comparisonRows.forEach((row) => {
          if (row.url) {
            const url = row.url;
            const isAmazon = /amazon\.|amzn\.to/i.test(url);
            const tagMatch = url.match(/[?&]tag=([^&#]+)/i);
            list.push({
              sectionId: sec.id,
              sectionIndex: idx,
              rowId: row.id,
              sourceType: 'comparison_row',
              title: row.item || 'Comparison Item',
              price: row.price,
              currentUrl: url,
              isAmazon,
              hasTag: !!tagMatch,
              detectedTag: tagMatch ? tagMatch[1] : undefined,
            });
          }
        });
      }
    });

    return list;
  }, [article.sections]);

  if (!isOpen) return null;

  const updateUrlWithParams = (originalUrl: string, tagToUse: string): string => {
    if (!originalUrl || originalUrl === '#') return originalUrl;
    try {
      let fullUrl = originalUrl;
      if (!/^https?:\/\//i.test(fullUrl)) {
        fullUrl = 'https://' + fullUrl;
      }

      const urlObj = new URL(fullUrl);
      if (tagToUse && tagToUse.trim()) {
        urlObj.searchParams.set('tag', tagToUse.trim());
      }

      if (includeUtm) {
        if (utmSource.trim()) urlObj.searchParams.set('utm_source', utmSource.trim());
        if (utmMedium.trim()) urlObj.searchParams.set('utm_medium', utmMedium.trim());
        if (article.slug) urlObj.searchParams.set('utm_campaign', article.slug);
      }

      if (customParamKey.trim() && customParamValue.trim()) {
        urlObj.searchParams.set(customParamKey.trim(), customParamValue.trim());
      }

      return urlObj.toString();
    } catch {
      let modified = originalUrl;
      if (tagToUse && tagToUse.trim()) {
        if (/[?&]tag=/i.test(modified)) {
          modified = modified.replace(/([?&]tag=)[^&#]+/i, `$1${encodeURIComponent(tagToUse.trim())}`);
        } else {
          modified += (modified.includes('?') ? '&' : '?') + `tag=${encodeURIComponent(tagToUse.trim())}`;
        }
      }
      return modified;
    }
  };

  const handleApplyToAll = () => {
    const cleanTag = associateTag.trim();
    if (!cleanTag) {
      setFeedbackMessage('Please enter an affiliate tag first.');
      return;
    }

    let modifiedCount = 0;
    const newSections = article.sections.map((sec) => {
      const secCopy = { ...sec };

      if (secCopy.type === 'product_pick' && secCopy.productUrl) {
        secCopy.productUrl = updateUrlWithParams(secCopy.productUrl, cleanTag);
        modifiedCount++;
      }

      if (secCopy.type === 'comparison_table' && secCopy.comparisonRows) {
        secCopy.comparisonRows = secCopy.comparisonRows.map((row) => {
          if (row.url) {
            modifiedCount++;
            return {
              ...row,
              url: updateUrlWithParams(row.url, cleanTag),
            };
          }
          return row;
        });
      }

      return secCopy;
    });

    onUpdateArticle({
      sections: newSections,
      affiliateTag: cleanTag,
    });

    setFeedbackMessage(`Updated ${modifiedCount} affiliate link${modifiedCount === 1 ? '' : 's'} with tag "${cleanTag}".`);
    setTimeout(() => setFeedbackMessage(null), 3500);
  };

  const handleSingleUrlChange = (link: DetectedLink, newUrl: string) => {
    const newSections = article.sections.map((sec, idx) => {
      if (idx !== link.sectionIndex) return sec;

      if (link.sourceType === 'product_pick') {
        return { ...sec, productUrl: newUrl };
      }

      if (link.sourceType === 'comparison_row' && sec.comparisonRows) {
        return {
          ...sec,
          comparisonRows: sec.comparisonRows.map((r) => (r.id === link.rowId ? { ...r, url: newUrl } : r)),
        };
      }

      return sec;
    });

    onUpdateArticle({ sections: newSections });
  };

  const handleCopyManifest = async () => {
    let tsv = 'Product / Title\tPrice\tSource\tHas Tag\tAffiliate URL\n';
    detectedLinks.forEach((l) => {
      tsv += `${l.title}\t${l.price || 'N/A'}\t${l.isAmazon ? 'Amazon' : 'Merchant'}\t${l.hasTag ? 'Yes (' + l.detectedTag + ')' : 'No'}\t${l.currentUrl}\n`;
    });
    try {
      await navigator.clipboard.writeText(tsv);
      setCopiedManifest(true);
      setTimeout(() => setCopiedManifest(false), 2500);
    } catch {
      setFeedbackMessage('Could not access clipboard. Check browser permissions.');
    }
  };

  const amazonLinksCount = detectedLinks.filter((l) => l.isAmazon).length;
  const taggedLinksCount = detectedLinks.filter((l) => l.hasTag).length;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px] flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="affiliate-manager-title"
    >
      <div
        className="bg-white border border-[#dadce0] rounded-2xl shadow-xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden text-[#202124]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-[#f8fafc] border-b border-[#e5e7eb] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#e8f0fe] text-[#1a73e8] flex items-center justify-center shrink-0">
              <Tag className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 id="affiliate-manager-title" className="text-base font-semibold text-[#202124] leading-tight">
                Affiliate Link &amp; Tag Manager
              </h2>
              <p className="text-xs text-[#5f6368] truncate">
                Bulk-inject Amazon Associate store tags, UTM tracking, and verify compliance
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-[#5f6368] hover:text-[#202124] hover:bg-[#e5e7eb]/60 rounded-lg transition-colors shrink-0"
            aria-label="Close Affiliate Manager"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {feedbackMessage && (
            <div className="p-3 bg-[#e6f4ea] border border-[#ceead6] rounded-xl text-xs text-[#137333] flex items-center gap-2 font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{feedbackMessage}</span>
            </div>
          )}

          {/* Quick Metrics Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 bg-[#f8fafc] border border-[#e5e7eb] rounded-xl">
              <span className="text-[11px] font-medium text-[#5f6368] block">Total Links</span>
              <span className="text-xl font-semibold text-[#202124] tabular-nums">{detectedLinks.length}</span>
            </div>
            <div className="p-3.5 bg-[#f8fafc] border border-[#e5e7eb] rounded-xl">
              <span className="text-[11px] font-medium text-[#5f6368] block">Amazon Links</span>
              <span className="text-xl font-semibold text-[#202124] tabular-nums">{amazonLinksCount}</span>
            </div>
            <div className="p-3.5 bg-[#f8fafc] border border-[#e5e7eb] rounded-xl">
              <span className="text-[11px] font-medium text-[#5f6368] block">Tagged Links</span>
              <span
                className={`text-xl font-semibold tabular-nums ${
                  taggedLinksCount === detectedLinks.length && detectedLinks.length > 0
                    ? 'text-[#137333]'
                    : 'text-[#1a73e8]'
                }`}
              >
                {taggedLinksCount} / {detectedLinks.length}
              </span>
            </div>
            <div className="p-3.5 bg-[#f8fafc] border border-[#e5e7eb] rounded-xl">
              <span className="text-[11px] font-medium text-[#5f6368] block">Rel Attributes</span>
              <span className="text-xs font-medium text-[#137333] mt-1.5 block">
                sponsored nofollow
              </span>
            </div>
          </div>

          {/* Global Parameter Injector Box */}
          <div className="bg-[#f8fafc] border border-[#e5e7eb] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#1a73e8]" />
                <h3 className="text-sm font-semibold text-[#202124]">Global Affiliate Tag Injector</h3>
              </div>
              <span className="text-[11px] font-mono text-[#5f6368]">
                Updates all {detectedLinks.length} link{detectedLinks.length === 1 ? '' : 's'} at once
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#202124] mb-1">
                  Amazon Associates Tag
                </label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-xs text-[#5f6368] font-mono">
                    tag=
                  </span>
                  <input
                    type="text"
                    value={associateTag}
                    onChange={(e) => setAssociateTag(e.target.value)}
                    placeholder="yourstore-20"
                    className="w-full pl-11 pr-3 py-2 text-xs bg-white border border-[#dadce0] rounded-lg font-mono text-[#202124] focus:border-[#1a73e8] focus:outline-none"
                  />
                </div>
                <p className="text-[11px] text-[#5f6368] mt-1">Your Amazon Associates store ID</p>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#202124] mb-1">
                  Custom Referral Parameter
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={customParamKey}
                    onChange={(e) => setCustomParamKey(e.target.value)}
                    placeholder="ref"
                    className="w-1/3 px-2.5 py-2 text-xs bg-white border border-[#dadce0] rounded-lg font-mono text-[#202124] focus:border-[#1a73e8] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={customParamValue}
                    onChange={(e) => setCustomParamValue(e.target.value)}
                    placeholder="foundforward"
                    className="w-2/3 px-2.5 py-2 text-xs bg-white border border-[#dadce0] rounded-lg font-mono text-[#202124] focus:border-[#1a73e8] focus:outline-none"
                  />
                </div>
                <p className="text-[11px] text-[#5f6368] mt-1">e.g. ref=yourbrand for direct merchants</p>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#202124] mb-1">
                  UTM Analytics Tracking
                </label>
                <label className="flex items-center gap-2 mt-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeUtm}
                    onChange={(e) => setIncludeUtm(e.target.checked)}
                    className="accent-[#1a73e8] rounded"
                  />
                  <span className="text-xs text-[#202124]">Append utm_source &amp; utm_medium</span>
                </label>
                <p className="text-[11px] text-[#5f6368] mt-1">Track which posts drive clicks</p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-[#e5e7eb]">
              <span className="text-xs text-[#5f6368] truncate">
                Preview:{' '}
                <code className="bg-white border border-[#e5e7eb] px-1.5 py-0.5 rounded text-[11px] font-mono text-[#202124]">
                  {updateUrlWithParams('https://www.amazon.com/dp/B08PZHYWJS', associateTag)}
                </code>
              </span>
              <button
                type="button"
                onClick={handleApplyToAll}
                className="px-4 py-2 bg-[#1a73e8] hover:bg-[#1557b0] text-white text-xs font-medium rounded-lg transition-colors flex items-center justify-center gap-1.5 shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Apply to All ({detectedLinks.length})</span>
              </button>
            </div>
          </div>

          {/* Links Manifest Table */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#202124] flex items-center gap-2">
                <Link2 className="w-4 h-4 text-[#5f6368]" />
                <span>Detected Outbound Links ({detectedLinks.length})</span>
              </h3>
              <button
                type="button"
                onClick={handleCopyManifest}
                disabled={detectedLinks.length === 0}
                className="px-3 py-1.5 bg-white hover:bg-[#f8fafc] disabled:opacity-50 border border-[#dadce0] text-[#202124] text-xs font-medium rounded-lg flex items-center gap-1.5 transition-colors"
              >
                {copiedManifest ? <Check className="w-3.5 h-3.5 text-[#137333]" /> : <Copy className="w-3.5 h-3.5 text-[#5f6368]" />}
                <span>{copiedManifest ? 'Copied TSV' : 'Copy Manifest (TSV)'}</span>
              </button>
            </div>

            {detectedLinks.length === 0 ? (
              <div className="p-8 text-center bg-[#f8fafc] border border-dashed border-[#dadce0] rounded-xl text-xs text-[#5f6368]">
                <AlertCircle className="w-7 h-7 text-[#5f6368]/60 mx-auto mb-2" />
                <p className="font-semibold text-[#202124]">No affiliate links detected in this draft yet</p>
                <p className="mt-1">Add product picks or comparison tables in the editor to manage outbound links here.</p>
              </div>
            ) : (
              <div className="border border-[#e5e7eb] rounded-xl overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#f8fafc] border-b border-[#e5e7eb] text-[11px] font-semibold text-[#5f6368]">
                    <tr>
                      <th className="py-2.5 px-3">Item / Target</th>
                      <th className="py-2.5 px-3">Merchant</th>
                      <th className="py-2.5 px-3">Tag Status</th>
                      <th className="py-2.5 px-3">Target URL</th>
                      <th className="py-2.5 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e5e7eb] bg-white">
                    {detectedLinks.map((link, idx) => (
                      <tr key={`${link.sectionId}_${link.rowId || idx}`} className="hover:bg-[#f8fafc] transition-colors">
                        <td className="py-2.5 px-3">
                          <span className="font-medium text-[#202124] block truncate max-w-[180px]">
                            {link.title}
                          </span>
                          {link.price && (
                            <span className="text-[11px] font-mono text-[#5f6368] tabular-nums">{link.price}</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          {link.isAmazon ? (
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-[#fef7e0] text-[#b06000]">
                              Amazon
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-[#e6f4ea] text-[#137333]">
                              Merchant
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          {link.hasTag ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#137333]">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span className="font-mono">{link.detectedTag}</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#b06000]">
                              <AlertCircle className="w-3.5 h-3.5" />
                              <span>Untagged</span>
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px] min-w-[200px]">
                          <input
                            type="text"
                            value={link.currentUrl}
                            onChange={(e) => handleSingleUrlChange(link, e.target.value)}
                            className="w-full px-2.5 py-1.5 bg-white border border-[#dadce0] rounded-lg text-[#202124] text-[11px] font-mono focus:border-[#1a73e8] focus:outline-none"
                          />
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              const updated = updateUrlWithParams(link.currentUrl, associateTag);
                              handleSingleUrlChange(link, updated);
                            }}
                            className="px-2.5 py-1.5 text-[11px] font-medium bg-[#f8fafc] hover:bg-[#e8f0fe] text-[#1a73e8] border border-[#dadce0] rounded-lg transition-colors"
                          >
                            Tag Link
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Compliance Note */}
          <div className="bg-[#f8fafc] border border-[#e5e7eb] rounded-xl p-4 text-xs space-y-2 text-[#5f6368]">
            <div className="flex items-center gap-2 text-[#202124] font-semibold">
              <ShieldCheck className="w-4 h-4 text-[#137333]" />
              <span>Affiliate Compliance &amp; SEO Safeguards</span>
            </div>
            <ul className="list-disc pl-5 space-y-1 text-[11px] leading-relaxed">
              <li>
                <strong className="text-[#202124]">rel=&quot;sponsored nofollow noopener&quot;</strong> is automatically applied to generated product cards and comparison links.
              </li>
              <li>
                <strong className="text-[#202124]">FTC Disclosure</strong> remains configurable inside Article Details for transparent affiliate publishing.
              </li>
            </ul>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-[#f8fafc] border-t border-[#e5e7eb] flex items-center justify-between gap-3 shrink-0">
          <span className="text-xs text-[#5f6368]">
            Store Tag: <strong className="font-mono text-[#202124]">{associateTag || 'none'}</strong>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-white hover:bg-[#f1f5f9] border border-[#dadce0] text-[#202124] text-xs font-medium rounded-lg transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
