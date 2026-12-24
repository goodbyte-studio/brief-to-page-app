import React, { useState, useEffect } from 'react';
import {
  X,
  Sparkles,
  Loader2,
  ArrowRight,
  AlertCircle,
} from 'lucide-react';
import { ArticleData, Section } from '../types';
import { type ClientAiConfig, toServerAiPayload } from '../utils/localAiConfig';

interface AiAssistantModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentArticle: ArticleData;
  aiConfig?: ClientAiConfig;
  onApplyArticle: (newArticle: Partial<ArticleData>) => void;
  onAddSection: (section: Section) => void;
  targetSection?: { section: Section; index: number } | null;
  onUpdateSection?: (index: number, updated: Partial<Section>) => void;
}

type Tab = 'full_article' | 'headlines' | 'product_pick' | 'faqs' | 'polish_section';

export const AiAssistantModal: React.FC<AiAssistantModalProps> = ({
  isOpen,
  onClose,
  currentArticle,
  aiConfig,
  onApplyArticle,
  onAddSection,
  targetSection,
  onUpdateSection,
}) => {
  const [activeTab, setActiveTab] = useState<Tab>(targetSection ? 'polish_section' : 'full_article');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [prompt, setPrompt] = useState(currentArticle.title || '');
  const [category, setCategory] = useState(currentArticle.category || 'Buying guide');
  const [numProducts, setNumProducts] = useState<number>(5);
  const [isRoundup, setIsRoundup] = useState<boolean>(true);
  const [productName, setProductName] = useState('');
  const [polishInput, setPolishInput] = useState(targetSection?.section?.body || '');
  const [polishHeading, setPolishHeading] = useState(targetSection?.section?.heading || '');

  const [titleSuggestions, setTitleSuggestions] = useState<Array<{ title: string; description: string; category?: string }>>([]);
  const [generatedProduct, setGeneratedProduct] = useState<any>(null);
  const [generatedFaqs, setGeneratedFaqs] = useState<any[]>([]);

  useEffect(() => {
    if (isOpen) {
      setError(null);
      setPrompt(currentArticle.title || '');
      setCategory(currentArticle.category || 'Buying guide');
      if (targetSection) {
        setActiveTab('polish_section');
        setPolishInput(targetSection.section.body || '');
        setPolishHeading(targetSection.section.heading || '');
      }
    }
  }, [isOpen, currentArticle.title, currentArticle.category, targetSection]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, loading, onClose]);

  if (!isOpen) return null;

  const handleGenerateFullArticle = async () => {
    if (!prompt.trim()) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'generate_article',
          prompt,
          context: {
            category,
            numProducts: isRoundup ? numProducts : 1,
            isRoundup,
          },
          aiConfig: aiConfig ? toServerAiPayload(aiConfig) : undefined,
        }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to generate article');

      const data = json.data;
      if (data && data.title) {
        onApplyArticle({
          title: data.title,
          slug: data.slug || currentArticle.slug,
          category: data.category || category,
          readTime: data.readTime || '6 min read',
          description: data.description || currentArticle.description,
          heroLabel: data.heroLabel || '',
          sections: (data.sections || []).map((s: any, idx: number) => ({
            ...s,
            id: 'ai_sec_' + Date.now() + '_' + idx,
          })),
        });
        onClose();
      } else {
        throw new Error('AI returned an unexpected format. Please try again.');
      }
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Generation failed. Check your AI connection in Local AI & Web.');
    } finally {
      setLoading(false);
    }
  };

  const handleSuggestHeadlines = async () => {
    if (!prompt.trim()) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'suggest_titles',
          prompt,
          aiConfig: aiConfig ? toServerAiPayload(aiConfig) : undefined,
        }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to suggest headlines');
      setTitleSuggestions(json.data?.suggestions || []);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateProductPick = async () => {
    if (!productName.trim()) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'generate_product_pick',
          prompt: productName,
          aiConfig: aiConfig ? toServerAiPayload(aiConfig) : undefined,
        }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to generate product pick');
      setGeneratedProduct(json.data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateFaqs = async () => {
    if (!prompt.trim()) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'generate_faqs',
          prompt,
          aiConfig: aiConfig ? toServerAiPayload(aiConfig) : undefined,
        }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to generate FAQs');
      setGeneratedFaqs(json.data?.faqItems || []);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handlePolishSection = async () => {
    if (!polishInput.trim() || !targetSection || !onUpdateSection) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'expand_section',
          prompt: polishInput,
          context: { heading: polishHeading },
          aiConfig: aiConfig ? toServerAiPayload(aiConfig) : undefined,
        }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to polish section');

      const { heading, body } = json.data || {};
      onUpdateSection(targetSection.index, {
        heading: heading || targetSection.section.heading,
        body: body || targetSection.section.body,
      });
      onClose();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px] flex items-center justify-center p-4"
      onClick={() => {
        if (!loading) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-assistant-title"
    >
      <div
        className="bg-white border border-[#dadce0] rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-xl overflow-hidden text-[#202124]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-[#f8fafc] border-b border-[#e5e7eb] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#e8f0fe] text-[#1a73e8] flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 id="ai-assistant-title" className="text-base font-semibold text-[#202124]">
                AI Writing Assistant
              </h3>
              <p className="text-xs text-[#5f6368] truncate">
                Generate full drafts, SEO headlines, product reviews, and FAQs
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-[#5f6368] hover:text-[#202124] hover:bg-[#e5e7eb]/60 rounded-lg transition-colors shrink-0"
            aria-label="Close AI Assistant"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab switcher */}
        <div className="px-6 border-b border-[#e5e7eb] flex gap-1 overflow-x-auto text-xs bg-white shrink-0">
          {[
            { id: 'full_article' as Tab, label: 'Full Draft' },
            { id: 'headlines' as Tab, label: 'Headlines & SEO' },
            { id: 'product_pick' as Tab, label: 'Product Review' },
            { id: 'faqs' as Tab, label: 'FAQ Generator' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`py-3 px-3 font-medium border-b-2 transition-colors whitespace-nowrap ${
                activeTab === item.id
                  ? 'border-[#1a73e8] text-[#1a73e8] font-semibold'
                  : 'border-transparent text-[#5f6368] hover:text-[#202124]'
              }`}
            >
              {item.label}
            </button>
          ))}
          {targetSection && (
            <button
              type="button"
              onClick={() => setActiveTab('polish_section')}
              className={`py-3 px-3 font-medium border-b-2 transition-colors whitespace-nowrap ${
                activeTab === 'polish_section'
                  ? 'border-[#1a73e8] text-[#1a73e8] font-semibold'
                  : 'border-transparent text-[#5f6368] hover:text-[#202124]'
              }`}
            >
              Polish Section
            </button>
          )}
        </div>

        {/* Content Body */}
        <div className="p-6 flex-1 overflow-y-auto space-y-4 text-xs">
          {error && (
            <div className="p-3 bg-[#fce8e6] border border-[#f5c2c0] text-[#c5221f] rounded-xl flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">AI Request Error</p>
                <p className="text-[11px] leading-relaxed">{error}</p>
              </div>
            </div>
          )}

          {/* TAB 1: FULL ARTICLE */}
          {activeTab === 'full_article' && (
            <div className="space-y-4">
              <div>
                <label className="block font-medium text-[#202124] mb-1">
                  Article Topic or Premise
                </label>
                <textarea
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  rows={3}
                  placeholder="e.g. 7 everyday objects that turn a chaotic desk into a calm, focused workspace..."
                  className="w-full p-2.5 bg-white border border-[#dadce0] rounded-lg text-sm text-[#202124] focus:outline-none focus:border-[#1a73e8]"
                />
              </div>

              <div className="bg-[#f8fafc] p-4 rounded-xl border border-[#e5e7eb] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-[#202124]">Article Format</label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setIsRoundup(true)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                        isRoundup
                          ? 'bg-[#1a73e8] text-white'
                          : 'bg-white text-[#5f6368] border border-[#dadce0] hover:bg-[#f1f5f9]'
                      }`}
                    >
                      Multi-Product Roundup
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsRoundup(false)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                        !isRoundup
                          ? 'bg-[#1a73e8] text-white'
                          : 'bg-white text-[#5f6368] border border-[#dadce0] hover:bg-[#f1f5f9]'
                      }`}
                    >
                      Single Product Review
                    </button>
                  </div>
                </div>

                {isRoundup && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs text-[#5f6368]">Products to Compare &amp; Review</label>
                      <span className="font-mono font-semibold text-xs text-[#202124] tabular-nums">
                        {numProducts} Products
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {[3, 5, 7, 10].map((count) => (
                        <button
                          key={count}
                          type="button"
                          onClick={() => setNumProducts(count)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                            numProducts === count
                              ? 'bg-[#e8f0fe] text-[#1a73e8] border-[#1a73e8]/30'
                              : 'bg-white text-[#5f6368] border-[#dadce0] hover:bg-[#f8fafc]'
                          }`}
                        >
                          {count} Products
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-[#202124] mb-1">Editorial Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-[#dadce0] rounded-lg text-xs text-[#202124] focus:outline-none focus:border-[#1a73e8]"
                  >
                    <option value="Buying guide">Buying guide</option>
                    <option value="Curated Edit">Curated Edit</option>
                    <option value="Living & Routine">Living &amp; Routine</option>
                    <option value="Workspace Edit">Workspace Edit</option>
                    <option value="Kitchen & Table">Kitchen &amp; Table</option>
                    <option value="Design Objects">Design Objects</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-[#202124] mb-1">Editorial Voice</label>
                  <div className="px-3 py-2 bg-[#f8fafc] border border-[#e5e7eb] rounded-lg text-[#5f6368]">
                    Grounded, specific, human-first editorial tone
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleGenerateFullArticle}
                disabled={loading || !prompt.trim()}
                className="w-full py-2.5 bg-[#1a73e8] hover:bg-[#1557b0] text-white font-medium rounded-lg flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                <span>
                  {loading
                    ? `Crafting ${isRoundup ? `${numProducts}-Product Roundup` : 'Full Article'}...`
                    : `Generate Complete ${isRoundup ? `${numProducts}-Product Roundup` : 'Article'}`}
                </span>
              </button>
            </div>
          )}

          {/* TAB 2: HEADLINES */}
          {activeTab === 'headlines' && (
            <div className="space-y-4">
              <div>
                <label className="block font-medium text-[#202124] mb-1">Topic for Headline Ideation</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !loading && prompt.trim()) {
                        e.preventDefault();
                        handleSuggestHeadlines();
                      }
                    }}
                    placeholder="e.g. Minimalist ceramics and morning coffee"
                    className="flex-1 px-3 py-2 bg-white border border-[#dadce0] rounded-lg text-xs text-[#202124] focus:outline-none focus:border-[#1a73e8]"
                  />
                  <button
                    type="button"
                    onClick={handleSuggestHeadlines}
                    disabled={loading || !prompt.trim()}
                    className="px-4 py-2 bg-[#1a73e8] hover:bg-[#1557b0] text-white font-medium rounded-lg flex items-center gap-1.5 disabled:opacity-50 transition-colors shrink-0"
                  >
                    {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    <span>Brainstorm</span>
                  </button>
                </div>
              </div>

              {titleSuggestions.length > 0 && (
                <div className="space-y-2.5">
                  <p className="font-semibold text-[#5f6368]">Suggested Headlines</p>
                  {titleSuggestions.map((item, idx) => (
                    <div
                      key={idx}
                      className="p-3.5 bg-[#f8fafc] border border-[#e5e7eb] rounded-xl hover:border-[#dadce0] transition-colors flex items-start justify-between gap-3"
                    >
                      <div>
                        <h4 className="font-semibold text-sm text-[#202124] mb-1">{item.title}</h4>
                        <p className="text-xs text-[#5f6368] leading-relaxed">{item.description}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onApplyArticle({
                            title: item.title,
                            description: item.description,
                            category: item.category || currentArticle.category,
                          });
                          onClose();
                        }}
                        className="shrink-0 px-3 py-1.5 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-lg font-medium text-xs transition-colors"
                      >
                        Apply
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: PRODUCT PICK */}
          {activeTab === 'product_pick' && (
            <div className="space-y-4">
              <div>
                <label className="block font-medium text-[#202124] mb-1">Product Name to Review</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={productName}
                    onChange={(e) => setProductName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !loading && productName.trim()) {
                        e.preventDefault();
                        handleGenerateProductPick();
                      }
                    }}
                    placeholder="e.g. Fellow Stagg EKG Electric Pour-Over Kettle"
                    className="flex-1 px-3 py-2 bg-white border border-[#dadce0] rounded-lg text-xs text-[#202124] focus:outline-none focus:border-[#1a73e8]"
                  />
                  <button
                    type="button"
                    onClick={handleGenerateProductPick}
                    disabled={loading || !productName.trim()}
                    className="px-4 py-2 bg-[#1a73e8] hover:bg-[#1557b0] text-white font-medium rounded-lg flex items-center gap-1.5 disabled:opacity-50 transition-colors shrink-0"
                  >
                    {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    <span>Generate</span>
                  </button>
                </div>
              </div>

              {generatedProduct && (
                <div className="p-4 bg-[#f8fafc] border border-[#e5e7eb] rounded-xl space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#202124]">{generatedProduct.productName}</span>
                    {generatedProduct.productTag && (
                      <span className="bg-[#e8f0fe] text-[#1a73e8] px-2 py-0.5 rounded-md font-medium text-[11px]">
                        {generatedProduct.productTag}
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-mono font-semibold text-[#137333]">{generatedProduct.productPrice}</p>
                  <p className="text-xs text-[#5f6368] leading-relaxed">{generatedProduct.productVerdict}</p>

                  <button
                    type="button"
                    onClick={() => {
                      onAddSection({
                        id: 'ai_prod_' + Date.now(),
                        type: 'product_pick',
                        productName: generatedProduct.productName,
                        productTag: generatedProduct.productTag,
                        productPrice: generatedProduct.productPrice,
                        productUrl: 'https://amazon.com',
                        productButtonText: 'Check Price ↗',
                        productVerdict: generatedProduct.productVerdict,
                        productPros: generatedProduct.productPros || [],
                        productCons: generatedProduct.productCons || [],
                      });
                      onClose();
                    }}
                    className="mt-2 w-full py-2 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-lg font-medium flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <span>Insert into Article</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: FAQS */}
          {activeTab === 'faqs' && (
            <div className="space-y-4">
              <div>
                <label className="block font-medium text-[#202124] mb-1">Topic for FAQ Generation</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !loading && prompt.trim()) {
                        e.preventDefault();
                        handleGenerateFaqs();
                      }
                    }}
                    placeholder="e.g. Caring for cast iron and carbon steel"
                    className="flex-1 px-3 py-2 bg-white border border-[#dadce0] rounded-lg text-xs text-[#202124] focus:outline-none focus:border-[#1a73e8]"
                  />
                  <button
                    type="button"
                    onClick={handleGenerateFaqs}
                    disabled={loading || !prompt.trim()}
                    className="px-4 py-2 bg-[#1a73e8] hover:bg-[#1557b0] text-white font-medium rounded-lg flex items-center gap-1.5 disabled:opacity-50 transition-colors shrink-0"
                  >
                    {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    <span>Generate FAQs</span>
                  </button>
                </div>
              </div>

              {generatedFaqs.length > 0 && (
                <div className="space-y-2.5">
                  <p className="font-semibold text-[#5f6368]">Generated FAQs</p>
                  {generatedFaqs.map((faq, idx) => (
                    <div key={idx} className="p-3 bg-[#f8fafc] border border-[#e5e7eb] rounded-xl">
                      <strong className="block text-[#202124] mb-1">{faq.question}</strong>
                      <p className="text-xs text-[#5f6368] leading-relaxed">{faq.answer}</p>
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={() => {
                      onAddSection({
                        id: 'ai_faq_' + Date.now(),
                        type: 'faq',
                        heading: 'Frequently Asked Questions',
                        faqItems: generatedFaqs.map((f, i) => ({
                          id: 'f_' + Date.now() + '_' + i,
                          question: f.question,
                          answer: f.answer,
                        })),
                      });
                      onClose();
                    }}
                    className="w-full py-2 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-lg font-medium flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <span>Insert FAQ Section into Article</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* TAB 5: POLISH SECTION */}
          {activeTab === 'polish_section' && targetSection && (
            <div className="space-y-4">
              <div>
                <label className="block font-medium text-[#202124] mb-1">Section Heading</label>
                <input
                  type="text"
                  value={polishHeading}
                  onChange={(e) => setPolishHeading(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-[#dadce0] rounded-lg text-xs text-[#202124] focus:outline-none focus:border-[#1a73e8]"
                />
              </div>

              <div>
                <label className="block font-medium text-[#202124] mb-1">Draft Content to Elevate</label>
                <textarea
                  value={polishInput}
                  onChange={(e) => setPolishInput(e.target.value)}
                  rows={4}
                  className="w-full p-2.5 bg-white border border-[#dadce0] rounded-lg text-xs text-[#202124] focus:outline-none focus:border-[#1a73e8]"
                />
              </div>

              <button
                type="button"
                onClick={handlePolishSection}
                disabled={loading || !polishInput.trim()}
                className="w-full py-2.5 bg-[#1a73e8] hover:bg-[#1557b0] text-white font-medium rounded-lg flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                <span>{loading ? 'Refining Prose...' : 'Elevate Tone with AI'}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
