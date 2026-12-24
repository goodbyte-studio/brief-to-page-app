import React, { useId } from 'react';
import { CheckCircle2, AlertTriangle, Eye } from 'lucide-react';
import type { ArticleData } from '../types';
import { buildSeoReadiness, type ReadinessStatus, type ReviewControl } from '../utils/seoReviewUi';

interface ArticleAuditPanelProps {
  article: ArticleData;
  onApplyFix: (updates: Partial<ArticleData>) => void;
  onOpenReviewControl?: (target: ReviewControl) => void;
  compact?: boolean;
}
const styles:Record<ReadinessStatus,{label:string;className:string}> = {
  present:{label:'Present',className:'bg-emerald-50 text-emerald-800'},
  fix:{label:'Safe fix available',className:'bg-blue-50 text-blue-800'},
  review:{label:'Needs attention',className:'bg-amber-50 text-amber-900'},
  manual:{label:'Manual verification',className:'bg-slate-100 text-slate-700'},
  'not-applicable':{label:'Not applicable',className:'bg-slate-100 text-slate-700'}
};

export const ArticleAuditPanel: React.FC<ArticleAuditPanelProps> = ({
  article,onApplyFix,onOpenReviewControl,compact=true
}) => {
  const reasonId=useId();
  const review=buildSeoReadiness(article);
  const attention=review.checks.filter(c=>c.status==='fix'||c.status==='review').length;
  const manual=review.checks.filter(c=>c.status==='manual').length;
  return (
    <section aria-label="Local publication readiness" className="bg-white border border-[#dfe4df] rounded-xl overflow-hidden">
      <div className="px-4 sm:px-5 py-4 border-b border-[#e5e7eb] flex flex-wrap justify-between gap-3">
        <div className="max-w-xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#53645c]">Draft review · local checks</p>
          <h2 className="text-lg font-bold text-[#21332d] mt-1">Publication readiness</h2>
          <p className="text-xs text-[#55645e] mt-1">Editorial and technical checks for the current draft, not a search ranking or evidence of actual indexing.</p>
        </div>
        <div className="flex flex-col items-start gap-2">
          <button type="button" disabled={!review.fixCount}
            aria-describedby={reasonId}
            onClick={()=>{if(review.fixCount)onApplyFix(review.updates)}}
            className="h-10 rounded-md px-3 text-sm font-semibold bg-[#285e4a] text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:bg-slate-100 disabled:text-slate-600 disabled:cursor-not-allowed">
            Apply safe SEO fixes ({review.fixCount})
          </button>
          <p id={reasonId} role="status" className="max-w-xs text-xs leading-relaxed text-[#55645e]">{review.reason}</p>
        </div>
      </div>
      {!review.hasDraft ? (
        <div className="p-5 text-sm text-[#55645e]">
          No article content to review.
          {onOpenReviewControl && <button type="button" onClick={()=>onOpenReviewControl('editor')} className="ml-2 underline text-[#285e4a] font-semibold">Open editor</button>}
        </div>
      ) : (
        <>
          <div className="px-4 sm:px-5 py-3 bg-[#f6f8f4] flex flex-wrap gap-x-5 gap-y-2 text-xs text-[#374b41]">
            <span><strong className="tabular-nums">{review.words}</strong> words</span>
            <span><strong className="tabular-nums">{attention}</strong> items needing attention</span>
            <span><strong className="tabular-nums">{manual}</strong> manual checks</span>
          </div>
          <div className={compact?'divide-y divide-[#edf0eb]':'grid sm:grid-cols-2 gap-3 p-4 sm:p-5'}>
            {review.checks.map(check=>{
              const status=styles[check.status];
              const Icon=check.status==='present'?CheckCircle2:check.status==='review'||check.status==='fix'?AlertTriangle:Eye;
              return (
                <article key={check.label} className={compact?'p-3':'border border-[#dfe4df] rounded-lg p-3'}>
                  <div className="flex flex-wrap gap-2 items-center justify-between">
                    <h3 className="text-sm font-semibold text-[#21332d]">{check.label}</h3>
                    <span className={'inline-flex items-center gap-1 text-[11px] rounded px-2 py-1 font-medium '+status.className}><Icon aria-hidden className="w-3.5 h-3.5"/>{status.label}</span>
                  </div>
                  <p className="mt-2 text-xs text-[#55645e] leading-relaxed">{check.detail}</p>
                  {(check.update || check.action && onOpenReviewControl) && <div className="flex flex-wrap gap-2 mt-3">
                    {check.update && <button type="button" onClick={()=>onApplyFix(check.update!)} className="border border-[#285e4a] rounded-md text-xs px-2.5 py-1.5 text-[#285e4a] font-semibold hover:bg-[#eff5ef]">Apply {check.label.toLowerCase()} fix</button>}
                    {check.action && onOpenReviewControl && <button type="button" onClick={()=>onOpenReviewControl(check.action!)} className="text-xs underline font-semibold text-[#285e4a] px-1 py-1.5">{check.actionLabel}</button>}
                  </div>}
                </article>
              );
            })}
          </div>
          <p className="border-t px-4 sm:px-5 py-3 text-xs text-[#55645e]">Safe fixes fill missing metadata from existing article text, add disclosure only when affiliate links are detected, or calculate reading time. Published URLs, existing titles and article text are not rewritten. Manual checks remain your responsibility.</p>
        </>
      )}
    </section>
  );
};
