import React, { useState, useEffect } from 'react';
import {
  X,
  Sparkles,
  Loader2,
  Check,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { Section, ArticleData } from '../types';
import {
  SMART_EDIT_INSTRUCTIONS,
  SmartEditInstructionId,
  extractMarkdownLinks,
  sanitizeAndPreserveSection,
} from '../utils/sectionEditor';
import { type ClientAiConfig, toServerAiPayload } from '../utils/localAiConfig';
import type { WritingSkill } from '../utils/writingSkills';

interface SmartSectionEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  section: Section | null;
  sectionIndex: number;
  article: ArticleData;
  aiConfig?: ClientAiConfig;
  activeSkill?: WritingSkill;
  onApplySection: (index: number, updatedSection: Section) => void;
}

export const SmartSectionEditorModal: React.FC<SmartSectionEditorModalProps> = ({
  isOpen,
  onClose,
  section,
  sectionIndex,
  article,
  aiConfig,
  activeSkill,
  onApplySection,
}) => {
  const getDefaultInstruction = (sec: Section | null): SmartEditInstructionId => {
    if (!sec) return 'clarity';
    if (sec.type === 'product_pick') return 'evidence_verdict';
    if (sec.type === 'comparison_table') return 'comparisons';
    return 'clarity';
  };

  const [selectedInstruction, setSelectedInstruction] = useState<SmartEditInstructionId>('clarity');
  const [customPrompt, setCustomPrompt] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revisedSection, setRevisedSection] = useState<Section | null>(null);
  const [isFallback, setIsFallback] = useState(false);

  useEffect(() => {
    if (section) {
      setSelectedInstruction(getDefaultInstruction(section));
      setCustomPrompt('');
      setError(null);
      setRevisedSection(null);
      setIsFallback(false);
    }
  }, [section, sectionIndex]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isLoading) {
        setRevisedSection(null);
        setError(null);
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, isLoading, onClose]);

  if (!isOpen || !section) return null;

  const markdownLinks = section.body ? extractMarkdownLinks(section.body) : [];
  const hasPrice = Boolean(section.productPrice);
  const hasProductUrl = Boolean(section.productUrl);
  const hasImageUrl = Boolean(section.imageUrl || section.productImageUrl);

  const handleGenerateRevision = async () => {
    setIsLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/ai/edit-section', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          section,
          instruction: selectedInstruction === 'custom' ? customPrompt : selectedInstruction,
          instructionType: selectedInstruction,
          customPrompt: selectedInstruction === 'custom' ? customPrompt : undefined,
          articleContext: {
            articleTitle: article.title,
            category: article.category,
            primaryKeyword: article.primaryKeyword,
            secondaryKeywords: article.secondaryKeywords,
            researchBrief: article.researchBrief,
            allProducts: article.sections
              .filter((s) => s.type === 'product_pick')
              .map((s) => ({
                name: s.productName || '',
                price: s.productPrice,
                url: s.productUrl,
                imageUrl: s.productImageUrl,
              })),
          },
          writingSkill: activeSkill || undefined,
          aiConfig: aiConfig ? toServerAiPayload(aiConfig) : undefined,
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Failed to edit section. Please try again.');
      }

      if (json.data) {
        const safeData = sanitizeAndPreserveSection(section, json.data);
        setRevisedSection(safeData);
        setIsFallback(Boolean(json.isFallback));
      } else {
        throw new Error('Received empty response from editing service.');
      }
    } catch (err: any) {
      console.error('Smart section edit failed:', err);
      setError(err.message || 'An error occurred while generating the revision.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleApply = () => {
    if (!revisedSection) return;
    onApplySection(sectionIndex, revisedSection);
    onClose();
  };

  const handleCancel = () => {
    setRevisedSection(null);
    setError(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={() => {
        if (!isLoading) handleCancel();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="smart-section-editor-title"
    >
      <div
        className="bg-white border border-[#dadce0] rounded-2xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-xl my-auto overflow-hidden text-[#202124]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-6 py-4 bg-[#f8fafc] border-b border-[#e5e7eb] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#e8f0fe] text-[#1a73e8] flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 id="smart-section-editor-title" className="text-base font-semibold text-[#202124]">
                  Smart Section Editor
                </h3>
                <span className="text-[11px] font-mono font-medium px-2 py-0.5 bg-[#e8f0fe] text-[#1a73e8] rounded-md">
                  Section #{sectionIndex + 1}
                </span>
              </div>
              <p className="text-xs text-[#5f6368] truncate">
                Selective AI revision for <span className="font-medium text-[#202124]">{section.type.replace(/_/g, ' ')}</span> without modifying other blocks
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCancel}
            className="p-2 text-[#5f6368] hover:text-[#202124] hover:bg-[#e5e7eb]/60 rounded-lg transition-colors shrink-0"
            aria-label="Close Smart Section Editor"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Context & Preservation Ribbon */}
        <div className="px-6 py-2.5 bg-[#f8fafc] border-b border-[#e5e7eb] flex flex-wrap items-center justify-between gap-2 text-xs text-[#5f6368] shrink-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-medium text-[#202124] truncate max-w-xs">
              {article.title || 'Untitled Draft'}
            </span>
            {article.primaryKeyword && (
              <span className="bg-white px-2 py-0.5 rounded-md border border-[#e5e7eb] text-[11px] font-mono text-[#202124]">
                Keyword: <strong>{article.primaryKeyword}</strong>
              </span>
            )}
            {article.researchBrief && (
              <span className="text-[11px] font-medium text-[#137333] flex items-center gap-1 bg-[#e6f4ea] px-2 py-0.5 rounded-md">
                <CheckCircle2 className="w-3 h-3" />
                <span>Research Brief Linked</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 text-[11px] text-[#137333] font-medium">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>
              {hasProductUrl || hasPrice || markdownLinks.length > 0 ? (
                <>
                  Specs, {hasPrice ? 'price, ' : ''}
                  {markdownLinks.length > 0 ? `${markdownLinks.length} link(s), ` : ''}
                  and URLs locked
                </>
              ) : (
                <>Data &amp; links strictly preserved</>
              )}
            </span>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {/* Instruction Selection */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <label className="text-xs font-semibold text-[#202124]">
                Select Improvement Instruction
              </label>
              <span className="text-[11px] text-[#5f6368]">
                Choose how AI should refine this block
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {SMART_EDIT_INSTRUCTIONS.map((inst) => {
                const isSelected = selectedInstruction === inst.id;
                return (
                  <button
                    key={inst.id}
                    type="button"
                    onClick={() => {
                      setSelectedInstruction(inst.id);
                      setRevisedSection(null);
                    }}
                    className={`text-left p-3 rounded-xl border transition-all text-xs flex flex-col justify-between ${
                      isSelected
                        ? 'bg-[#e8f0fe] text-[#1a73e8] border-[#1a73e8]/40 ring-1 ring-[#1a73e8]/20'
                        : 'bg-white hover:bg-[#f8fafc] text-[#202124] border-[#e5e7eb]'
                    }`}
                  >
                    <div className="flex items-center justify-between font-semibold mb-1">
                      <span>{inst.label}</span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-[#1a73e8]" />}
                    </div>
                    <p className={`text-[11px] leading-relaxed ${isSelected ? 'text-[#174ea6]' : 'text-[#5f6368]'}`}>
                      {inst.description}
                    </p>
                  </button>
                );
              })}
            </div>

            {selectedInstruction === 'custom' && (
              <div className="mt-3 p-3.5 bg-[#f8fafc] border border-[#e5e7eb] rounded-xl">
                <label className="block text-xs font-medium text-[#202124] mb-1.5">
                  Custom Editorial Guidance
                </label>
                <textarea
                  value={customPrompt}
                  onChange={(e) => setCustomPrompt(e.target.value)}
                  placeholder="e.g. Tighten the opening sentence, add a concrete durability example, and keep tone grounded..."
                  rows={2}
                  className="w-full text-xs p-2.5 bg-white border border-[#dadce0] rounded-lg text-[#202124] focus:border-[#1a73e8] focus:outline-none"
                />
              </div>
            )}

            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleGenerateRevision}
                disabled={isLoading || (selectedInstruction === 'custom' && !customPrompt.trim())}
                className="px-4 py-2 bg-[#1a73e8] hover:bg-[#1557b0] text-white text-xs font-medium rounded-lg flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Analyzing &amp; Revising...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{revisedSection ? 'Re-generate Revision' : 'Generate Section Revision'}</span>
                  </>
                )}
              </button>

              {revisedSection && (
                <span className="text-xs text-[#137333] font-medium flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" />
                  <span>Revision ready for review below</span>
                </span>
              )}
            </div>
          </div>

          {/* Error Banner */}
          {error && (
            <div className="p-3 bg-[#fce8e6] border border-[#f5c2c0] rounded-xl text-xs text-[#c5221f] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={handleGenerateRevision}
                className="font-semibold underline hover:no-underline shrink-0"
              >
                Retry
              </button>
            </div>
          )}

          {/* Before & After Preview */}
          {revisedSection ? (
            <div className="space-y-3 pt-4 border-t border-[#e5e7eb]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-semibold text-[#202124]">
                    Before &amp; After Comparison
                  </h4>
                  <p className="text-xs text-[#5f6368]">
                    Your draft stays unchanged until you click &ldquo;Apply Revision&rdquo;.
                  </p>
                </div>
                {isFallback && (
                  <span className="text-[11px] font-mono text-[#5f6368] bg-[#f8fafc] px-2 py-0.5 rounded-md border border-[#e5e7eb]">
                    Local Fallback Revision
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* BEFORE */}
                <div className="bg-[#f8fafc] border border-[#e5e7eb] rounded-xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between pb-2 border-b border-[#e5e7eb]">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-[#5f6368]">
                      Original
                    </span>
                    <span className="text-[11px] text-[#5f6368]">Unchanged</span>
                  </div>

                  {section.heading && (
                    <div>
                      <span className="text-[11px] font-medium text-[#5f6368] block">Heading</span>
                      <h5 className="font-semibold text-sm text-[#202124]">{section.heading}</h5>
                    </div>
                  )}

                  {section.body && (
                    <div>
                      <span className="text-[11px] font-medium text-[#5f6368] block">Body Text</span>
                      <p className="text-xs text-[#202124] leading-relaxed whitespace-pre-wrap">{section.body}</p>
                    </div>
                  )}

                  {section.type === 'product_pick' && (
                    <div className="space-y-2 pt-2 border-t border-[#e5e7eb]">
                      <div className="flex items-center justify-between text-xs">
                        <strong className="text-[#202124]">{section.productName}</strong>
                        <span className="font-mono text-[#5f6368]">{section.productPrice || 'No price'}</span>
                      </div>
                      {section.productVerdict && (
                        <div>
                          <span className="text-[11px] font-medium text-[#5f6368] block">Verdict</span>
                          <p className="text-xs text-[#5f6368] italic">{section.productVerdict}</p>
                        </div>
                      )}
                      {section.productPros && section.productPros.length > 0 && (
                        <div>
                          <span className="text-[11px] font-medium text-[#137333] block">Pros</span>
                          <ul className="text-xs text-[#5f6368] list-disc list-inside space-y-0.5">
                            {section.productPros.map((p, i) => (
                              <li key={i}>{p}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {section.productCons && section.productCons.length > 0 && (
                        <div>
                          <span className="text-[11px] font-medium text-[#c5221f] block">Cons</span>
                          <ul className="text-xs text-[#5f6368] list-disc list-inside space-y-0.5">
                            {section.productCons.map((c, i) => (
                              <li key={i}>{c}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}

                  {section.type === 'key_takeaways' && section.takeaways && (
                    <ul className="text-xs text-[#5f6368] list-disc list-inside space-y-1">
                      {section.takeaways.map((t, i) => (
                        <li key={i}>{t}</li>
                      ))}
                    </ul>
                  )}

                  {section.type === 'faq' && section.faqItems && (
                    <div className="space-y-2">
                      {section.faqItems.map((f, i) => (
                        <div key={i} className="text-xs">
                          <strong className="text-[#202124]">{f.question}</strong>
                          <p className="text-[#5f6368]">{f.answer}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* AFTER */}
                <div className="bg-white border-2 border-[#1a73e8]/40 rounded-xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between pb-2 border-b border-[#e5e7eb]">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-[#1a73e8] flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Proposed Revision</span>
                    </span>
                    <span className="text-[11px] font-medium text-[#137333] bg-[#e6f4ea] px-2 py-0.5 rounded-md">
                      Preview
                    </span>
                  </div>

                  {revisedSection.heading && (
                    <div>
                      <span className="text-[11px] font-medium text-[#5f6368] block">Revised Heading</span>
                      <h5 className="font-semibold text-sm text-[#202124] bg-[#e8f0fe]/50 p-1.5 rounded-lg">
                        {revisedSection.heading}
                      </h5>
                    </div>
                  )}

                  {revisedSection.body && (
                    <div>
                      <span className="text-[11px] font-medium text-[#5f6368] block">Revised Body Text</span>
                      <p className="text-xs text-[#202124] leading-relaxed whitespace-pre-wrap bg-[#f8fafc] p-2.5 rounded-lg border border-[#e5e7eb]">
                        {revisedSection.body}
                      </p>
                    </div>
                  )}

                  {revisedSection.type === 'product_pick' && (
                    <div className="space-y-2 pt-2 border-t border-[#e5e7eb]">
                      <div className="flex items-center justify-between text-xs">
                        <strong className="text-[#202124]">{revisedSection.productName}</strong>
                        <span className="font-mono text-[#202124] font-semibold">{revisedSection.productPrice || 'No price'}</span>
                      </div>
                      {revisedSection.productTag && (
                        <span className="inline-block text-[11px] font-medium px-2 py-0.5 bg-[#e8f0fe] text-[#1a73e8] rounded-md">
                          {revisedSection.productTag}
                        </span>
                      )}
                      {revisedSection.productVerdict && (
                        <div>
                          <span className="text-[11px] font-medium text-[#5f6368] block">Refined Verdict</span>
                          <p className="text-xs text-[#202124] leading-relaxed bg-[#f8fafc] p-2 rounded-lg italic">
                            {revisedSection.productVerdict}
                          </p>
                        </div>
                      )}
                      {revisedSection.productPros && revisedSection.productPros.length > 0 && (
                        <div>
                          <span className="text-[11px] font-medium text-[#137333] block">Pros</span>
                          <ul className="text-xs text-[#202124] list-disc list-inside space-y-0.5">
                            {revisedSection.productPros.map((p, i) => (
                              <li key={i}>{p}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {revisedSection.productCons && revisedSection.productCons.length > 0 && (
                        <div>
                          <span className="text-[11px] font-medium text-[#c5221f] block">Cons</span>
                          <ul className="text-xs text-[#202124] list-disc list-inside space-y-0.5">
                            {revisedSection.productCons.map((c, i) => (
                              <li key={i}>{c}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}

                  {revisedSection.type === 'key_takeaways' && revisedSection.takeaways && (
                    <ul className="text-xs text-[#202124] list-disc list-inside space-y-1 bg-[#f8fafc] p-2.5 rounded-lg">
                      {revisedSection.takeaways.map((t, i) => (
                        <li key={i}>{t}</li>
                      ))}
                    </ul>
                  )}

                  {revisedSection.type === 'faq' && revisedSection.faqItems && (
                    <div className="space-y-2 bg-[#f8fafc] p-2.5 rounded-lg">
                      {revisedSection.faqItems.map((f, i) => (
                        <div key={i} className="text-xs">
                          <strong className="text-[#202124]">{f.question}</strong>
                          <p className="text-[#5f6368]">{f.answer}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="pt-2 border-t border-[#e5e7eb] flex flex-wrap items-center gap-1.5 text-[11px] text-[#137333]">
                    <span className="flex items-center gap-1 font-medium">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Preserved:</span>
                    </span>
                    {hasProductUrl && <span className="bg-[#e6f4ea] px-1.5 py-0.5 rounded">Product URL</span>}
                    {hasPrice && <span className="bg-[#e6f4ea] px-1.5 py-0.5 rounded">Price</span>}
                    {hasImageUrl && <span className="bg-[#e6f4ea] px-1.5 py-0.5 rounded">Image</span>}
                    {markdownLinks.length > 0 && (
                      <span className="bg-[#e6f4ea] px-1.5 py-0.5 rounded">{markdownLinks.length} Link(s)</span>
                    )}
                    <span className="bg-[#e6f4ea] px-1.5 py-0.5 rounded">Section ID</span>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-8 border border-dashed border-[#dadce0] rounded-xl bg-[#f8fafc] text-center space-y-2">
              <Sparkles className="w-6 h-6 text-[#1a73e8] mx-auto opacity-80" />
              <p className="text-xs font-semibold text-[#202124]">
                Choose an instruction above and click &ldquo;Generate Section Revision&rdquo;
              </p>
              <p className="text-[11px] text-[#5f6368] max-w-md mx-auto leading-relaxed">
                AI rewrites only this section while keeping verified product specs, prices, affiliate links, and all other blocks untouched.
              </p>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3.5 bg-[#f8fafc] border-t border-[#e5e7eb] flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={handleCancel}
            className="px-4 py-2 text-xs font-medium text-[#5f6368] hover:text-[#202124] bg-white border border-[#dadce0] hover:bg-[#f1f5f9] rounded-lg transition-colors"
          >
            Cancel &amp; Keep Original
          </button>

          <div>
            {revisedSection ? (
              <button
                type="button"
                onClick={handleApply}
                className="px-4 py-2 text-xs font-medium bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-lg flex items-center gap-1.5 transition-colors"
              >
                <Check className="w-4 h-4" />
                <span>Apply Revision to Section #{sectionIndex + 1}</span>
              </button>
            ) : (
              <span className="text-xs text-[#5f6368]">Generate a revision to apply</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
