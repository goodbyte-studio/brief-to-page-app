import React, { useState, useEffect } from 'react';
import {
  X,
  Plus,
  FilePlus,
  Sparkles,
  BookOpen,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react';
import { BLOG_FRAMEWORKS, STARTER_TEMPLATES } from '../constants/templates';
import { slugify } from '../utils/markdown';

interface CreateNewPostModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreateBlank: (customMeta: {
    title: string;
    slug: string;
    category: string;
    primaryKeyword: string;
    author: string;
    description: string;
  }) => void;
  onCreateFromFramework: (templateId: string, customTitle?: string) => void;
  onLaunchSeoWizard: () => void;
}

const CATEGORIES = [
  'Buying guide',
  'Product Review',
  'Head-to-Head Comparison',
  'How-To Tutorial',
  'Curated Listicle',
  'Pillar Deep-Dive',
  'Workspace Edit',
  'Kitchen & Table',
  'Living & Routine',
];

export const CreateNewPostModal: React.FC<CreateNewPostModalProps> = ({
  isOpen,
  onClose,
  onCreateBlank,
  onCreateFromFramework,
  onLaunchSeoWizard,
}) => {
  const [tab, setTab] = useState<'frameworks' | 'blank' | 'wizard'>('frameworks');

  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [category, setCategory] = useState('Buying guide');
  const [primaryKeyword, setPrimaryKeyword] = useState('');
  const [author, setAuthor] = useState('Editorial team');
  const [description, setDescription] = useState('');
  const [autoSlug, setAutoSlug] = useState(true);

  const [selectedFrameworkId, setSelectedFrameworkId] = useState<string>('buyer-guide-roundup');
  const [frameworkCustomTitle, setFrameworkCustomTitle] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleTitleChange = (val: string) => {
    setTitle(val);
    if (autoSlug) {
      setSlug(slugify(val));
    }
  };

  const handleCreateBlankSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const finalTitle = title.trim() || 'Untitled Journal Article';
    const finalSlug = slug.trim() || slugify(finalTitle);
    const finalDesc = description.trim() || 'A thoughtful curation, practical advice, and in-depth reviews.';

    onCreateBlank({
      title: finalTitle,
      slug: finalSlug,
      category,
      primaryKeyword: primaryKeyword.trim(),
      author: author.trim() || 'Editorial team',
      description: finalDesc,
    });
    setTitle('');
    setSlug('');
    setPrimaryKeyword('');
    setDescription('');
    onClose();
  };

  const handleCreateFrameworkSubmit = () => {
    onCreateFromFramework(selectedFrameworkId, frameworkCustomTitle.trim() || undefined);
    setFrameworkCustomTitle('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px] flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-post-title"
    >
      <div
        className="bg-white border border-[#dadce0] rounded-2xl shadow-xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden my-auto text-[#202124]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-[#f8fafc] border-b border-[#e5e7eb] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#e8f0fe] text-[#1a73e8] flex items-center justify-center shrink-0">
              <Plus className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 id="create-post-title" className="font-semibold text-base text-[#202124]">
                Start a New Article
              </h2>
              <p className="text-xs text-[#5f6368] truncate">
                Choose a structured blueprint, start from a blank canvas, or launch Auto-Blog Writer
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-[#5f6368] hover:text-[#202124] hover:bg-[#e5e7eb]/60 rounded-lg transition-colors shrink-0"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Starting Mode Tabs */}
        <div className="flex border-b border-[#e5e7eb] bg-white px-6 gap-1 shrink-0 overflow-x-auto">
          <button
            type="button"
            onClick={() => setTab('frameworks')}
            className={`flex items-center gap-2 px-3.5 py-3 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
              tab === 'frameworks'
                ? 'border-[#1a73e8] text-[#1a73e8] font-semibold'
                : 'border-transparent text-[#5f6368] hover:text-[#202124]'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>Blueprints ({BLOG_FRAMEWORKS.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setTab('blank')}
            className={`flex items-center gap-2 px-3.5 py-3 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
              tab === 'blank'
                ? 'border-[#1a73e8] text-[#1a73e8] font-semibold'
                : 'border-transparent text-[#5f6368] hover:text-[#202124]'
            }`}
          >
            <FilePlus className="w-4 h-4" />
            <span>Blank Canvas</span>
          </button>

          <button
            type="button"
            onClick={() => setTab('wizard')}
            className={`flex items-center gap-2 px-3.5 py-3 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
              tab === 'wizard'
                ? 'border-[#1a73e8] text-[#1a73e8] font-semibold'
                : 'border-transparent text-[#5f6368] hover:text-[#202124]'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>Auto-Research &amp; Write</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto flex-1 bg-white">
          {/* TAB 1: FRAMEWORKS */}
          {tab === 'frameworks' && (
            <div className="space-y-5">
              <div>
                <h3 className="text-sm font-semibold text-[#202124] mb-1">
                  Select a Content Blueprint
                </h3>
                <p className="text-xs text-[#5f6368]">
                  Pre-structured layouts for buying guides, product reviews, tutorials, comparisons, and deep-dives.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {BLOG_FRAMEWORKS.map((fw) => {
                  const isSelected = selectedFrameworkId === fw.id;
                  const matchingTemplate = STARTER_TEMPLATES.find((t) => t.id === fw.id);

                  return (
                    <button
                      type="button"
                      key={fw.id}
                      onClick={() => setSelectedFrameworkId(fw.id)}
                      className={`text-left cursor-pointer rounded-xl border p-4 transition-all relative ${
                        isSelected
                          ? 'border-[#1a73e8] bg-[#e8f0fe]/40 ring-1 ring-[#1a73e8]/30'
                          : 'border-[#e5e7eb] bg-white hover:border-[#dadce0] hover:bg-[#f8fafc]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 mb-1.5 pr-6">
                        <span className="font-semibold text-sm text-[#202124]">{fw.name}</span>
                        <span
                          className={`text-[11px] font-medium px-2 py-0.5 rounded-md shrink-0 ${
                            fw.intent === 'commercial'
                              ? 'bg-[#e8f0fe] text-[#1a73e8]'
                              : 'bg-[#e6f4ea] text-[#137333]'
                          }`}
                        >
                          {fw.badge}
                        </span>
                      </div>

                      <p className="text-xs text-[#5f6368] line-clamp-2 mb-3 leading-relaxed">
                        {fw.description}
                      </p>

                      <div className="flex items-center justify-between text-[11px] pt-2 border-t border-[#e5e7eb] text-[#5f6368]">
                        <span className="font-medium text-[#202124]">
                          {matchingTemplate ? `${matchingTemplate.sections.length} pre-built sections` : fw.estimatedWords}
                        </span>
                        <span>{fw.estimatedWords}</span>
                      </div>

                      {isSelected && (
                        <CheckCircle2 className="w-4 h-4 text-[#1a73e8] absolute top-4 right-3.5" />
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="bg-[#f8fafc] p-4 rounded-xl border border-[#e5e7eb] space-y-1.5">
                <label className="block text-xs font-medium text-[#202124]">
                  Optional working title (editable anytime)
                </label>
                <input
                  type="text"
                  value={frameworkCustomTitle}
                  onChange={(e) => setFrameworkCustomTitle(e.target.value)}
                  placeholder="e.g. Best Mechanical Keyboards for Writers & Developers (2026)"
                  className="w-full px-3 py-2 text-xs bg-white border border-[#dadce0] rounded-lg focus:outline-none focus:border-[#1a73e8] text-[#202124]"
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-medium text-[#5f6368] hover:text-[#202124] rounded-lg hover:bg-[#f8fafc] transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleCreateFrameworkSubmit}
                  className="flex items-center gap-2 px-5 py-2.5 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-lg font-medium text-xs transition-colors"
                >
                  <span>Create from Blueprint</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* TAB 2: BLANK CANVAS */}
          {tab === 'blank' && (
            <form onSubmit={handleCreateBlankSubmit} className="space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-[#202124] mb-1">
                  Start with a Blank Canvas
                </h3>
                <p className="text-xs text-[#5f6368]">
                  Set your title, slug, and SEO keyword upfront, then build with modular content blocks.
                </p>
              </div>

              <div className="space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-[#202124] mb-1">
                    Article Title <span className="text-[#c5221f]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => handleTitleChange(e.target.value)}
                    placeholder="e.g. The Minimalist Desk Setup: 7 Tools for Deep Focus"
                    className="w-full px-3 py-2 text-xs bg-white border border-[#dadce0] rounded-lg focus:outline-none focus:border-[#1a73e8] text-[#202124]"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-medium text-[#202124]">URL Slug</label>
                      <button
                        type="button"
                        onClick={() => setAutoSlug(!autoSlug)}
                        className="text-[11px] text-[#1a73e8] hover:underline"
                      >
                        {autoSlug ? 'Auto-sync ON' : 'Manual Edit'}
                      </button>
                    </div>
                    <div className="flex items-center bg-[#f8fafc] border border-[#dadce0] rounded-lg px-3 py-2 text-xs text-[#5f6368] font-mono">
                      <span>/</span>
                      <input
                        type="text"
                        value={slug}
                        readOnly={autoSlug}
                        onChange={(e) => setSlug(e.target.value)}
                        placeholder="my-new-article"
                        className="w-full bg-transparent border-none focus:outline-none text-[#202124] ml-0.5"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#202124] mb-1">
                      Primary Target Keyword
                    </label>
                    <input
                      type="text"
                      value={primaryKeyword}
                      onChange={(e) => setPrimaryKeyword(e.target.value)}
                      placeholder="e.g. minimalist desk setup"
                      className="w-full px-3 py-2 text-xs bg-white border border-[#dadce0] rounded-lg focus:outline-none focus:border-[#1a73e8] text-[#202124]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#202124] mb-1.5">
                    Category
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {CATEGORIES.map((cat) => (
                      <button
                        type="button"
                        key={cat}
                        onClick={() => setCategory(cat)}
                        className={`px-2.5 py-1 text-xs rounded-lg border transition-colors ${
                          category === cat
                            ? 'bg-[#e8f0fe] text-[#1a73e8] border-[#1a73e8]/30 font-medium'
                            : 'bg-white text-[#5f6368] border-[#dadce0] hover:bg-[#f8fafc]'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#202124] mb-1">
                      Author Byline
                    </label>
                    <input
                      type="text"
                      value={author}
                      onChange={(e) => setAuthor(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-white border border-[#dadce0] rounded-lg focus:outline-none focus:border-[#1a73e8] text-[#202124]"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-xs font-medium text-[#202124] mb-1">
                      Meta Description
                    </label>
                    <input
                      type="text"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Concise 150-character summary for search snippets..."
                      className="w-full px-3 py-2 text-xs bg-white border border-[#dadce0] rounded-lg focus:outline-none focus:border-[#1a73e8] text-[#202124]"
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-4 border-t border-[#e5e7eb]">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-medium text-[#5f6368] hover:text-[#202124] rounded-lg hover:bg-[#f8fafc] transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex items-center gap-2 px-5 py-2.5 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-lg font-medium text-xs transition-colors"
                >
                  <FilePlus className="w-4 h-4" />
                  <span>Create Blank Article</span>
                </button>
              </div>
            </form>
          )}

          {/* TAB 3: AUTO-BLOG STUDIO LAUNCH */}
          {tab === 'wizard' && (
            <div className="py-2">
              <div className="bg-[#f8fafc] border border-[#e5e7eb] rounded-2xl p-6 text-center space-y-4">
                <div className="w-12 h-12 rounded-xl bg-[#e8f0fe] text-[#1a73e8] flex items-center justify-center mx-auto">
                  <Sparkles className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-semibold text-base text-[#202124]">
                    Auto-Research &amp; Write Studio
                  </h3>
                  <p className="text-xs text-[#5f6368] max-w-md mx-auto mt-1.5 leading-relaxed">
                    Enter any topic and let the studio auto-detect the best article format, surf live web sources, and draft a complete SEO-ready post ready for your active theme.
                  </p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-left max-w-xl mx-auto pt-2">
                  {[
                    { step: '1', label: 'Auto-Detect Format' },
                    { step: '2', label: 'Live Web Research' },
                    { step: '3', label: 'Human-Style Draft' },
                    { step: '4', label: 'Theme & Export' },
                  ].map((item) => (
                    <div key={item.step} className="p-3 bg-white rounded-xl border border-[#e5e7eb] text-center">
                      <span className="block text-[11px] font-semibold text-[#1a73e8]">Step {item.step}</span>
                      <span className="text-xs font-medium text-[#202124]">{item.label}</span>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onLaunchSeoWizard();
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-lg font-medium text-xs transition-colors"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Open Auto-Blog Studio</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
