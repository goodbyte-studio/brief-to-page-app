import React, { useState } from 'react';
import {
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Copy,
  Sparkles,
  Type,
  ShoppingBag,
  MessageSquare,
  HelpCircle,
  ListChecks,
  Table,
  Image as ImageIcon,
  Bold,
  Italic,
  Link as LinkIcon,
  List,
  Quote,
  ChevronDown,
  ChevronUp,
  LayoutList,
  Edit3,
} from 'lucide-react';
import { Section, SectionType, FaqItem, ComparisonRow, ArticleData } from '../types';
import { safePublicationLink } from '../utils/seoSuite';
import { handleImageFallbackError } from '../utils/imageDatabase';
import { SpecComparisonTable } from './SpecComparisonTable';

interface SectionEditorProps {
  sections: Section[];
  sources?: ArticleData['sources'];
  onChange: (sections: Section[]) => void;
  onAiPolishSection: (section: Section, index: number) => void;
  onOpenMediaForSection?: (
    sectionIndex: number,
    targetField: 'productImageUrl' | 'imageUrl',
    targetLabel?: string
  ) => void;
  activeSectionId?: string | null;
  onSelectSection?: (sectionId: string) => void;
}

const INPUT_CLASS =
  'w-full text-xs px-3 py-2 bg-white border border-[#dadce0] rounded-lg text-[#202124] focus:outline-none focus:border-[#1a73e8]';

const LABEL_CLASS = 'block text-[11px] font-medium text-[#5f6368] mb-1';

export const SectionEditor: React.FC<SectionEditorProps> = ({
  sections,
  sources = [],
  onChange,
  onAiPolishSection,
  onOpenMediaForSection,
  activeSectionId,
  onSelectSection,
}) => {
  const selectableSources = sources.map((source, index) => ({ ...source, id: index + 1, url: safePublicationLink(source.uri) })).filter(source => source.url);
  const [collapsed, setCollapsed] = useState<{ [id: string]: boolean }>({});
  const [isOutlineMode, setIsOutlineMode] = useState(false);
  const [deletingSectionId, setDeletingSectionId] = useState<string | null>(null);

  React.useEffect(() => {
    if (!activeSectionId) return;
    const el = document.getElementById(`sec_block_${activeSectionId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      setCollapsed((prev) => ({ ...prev, [activeSectionId]: false }));
    }
  }, [activeSectionId]);

  const toggleCollapse = (id: string) => {
    setCollapsed((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleAddSection = (type: SectionType) => {
    const id = 'sec_' + Date.now();
    const newSec: Section = { id, type };

    if (type === 'heading_text') {
      newSec.heading = 'New Section Headline';
      newSec.body = 'Add clear observations, examples, and practical context here.';
    } else if (type === 'product_pick') {
      newSec.heading = 'Featured Recommendation';
      newSec.productName = '';
      newSec.productTag = '';
      newSec.productPrice = '';
      newSec.productUrl = '';
      newSec.productButtonText = 'View Details ↗';
      newSec.productImageUrl = '';
      newSec.productVerdict = '';
      newSec.productPros = [];
      newSec.productCons = [];
    } else if (type === 'callout') {
      newSec.calloutType = 'note';
      newSec.calloutTitle = 'Editorial Note';
      newSec.body = 'A concise takeaway or practical tip for readers.';
    } else if (type === 'key_takeaways') {
      newSec.heading = 'Key Takeaways';
      newSec.takeaways = [
        'Prioritize practical longevity over short-lived trends.',
        'Focus on measurable value and everyday usability.',
      ];
    } else if (type === 'comparison_table') {
      newSec.heading = 'Comparison Table';
      newSec.comparisonRows = [
        {
          id: '1',
          item: '', bestFor: '', price: '', verdict: '', strength: '', weakness: '',
        },
        {
          id: '2',
          item:'', bestFor:'', price:'', verdict:'', strength:'', weakness:'',
        },
      ];
    } else if (type === 'faq') {
      newSec.heading = 'Frequently Asked Questions';
      newSec.faqItems = [
        {
          id: 'f_' + Date.now(),
          question: 'What should you look for when choosing this option?',
          answer: 'Look for honest specs, reliable support, and clear long-term maintenance.',
        },
      ];
    } else if (type === 'image_caption') {
      newSec.imageUrl = '';newSec.imageAlt = '';newSec.imageCaption = '';
    } else if (type === 'how_to_steps') {
      newSec.heading = 'Step-by-Step Guide';
      newSec.body = 'Follow these clear steps for consistent results.';
      newSec.tutorialSteps = [
        {
          id: 'step_' + Date.now() + '_1',
          stepNumber: 1,
          title: 'Prepare Your Tools',
          instruction: 'Inspect components and clear a flat surface before beginning.',
          tip: 'Keep small parts grouped together so nothing gets misplaced.',
        },
        {
          id: 'step_' + Date.now() + '_2',
          stepNumber: 2,
          title: 'Verify Baseline Alignment',
          instruction: 'Check alignment carefully before tightening or finalizing.',
          tip: 'Hand-tighten first before applying full force.',
        },
      ];
    } else if (type === 'pros_cons') {
      newSec.heading = 'Pros & Cons Breakdown';
      newSec.prosList = ['Reliable day-to-day performance', 'Straightforward setup and upkeep'];
      newSec.consList = ['Higher upfront cost than budget alternatives'];
    }

    onChange([...sections, newSec]);
    onSelectSection?.(id);
  };

  const handleUpdate = (index: number, updated: Partial<Section>) => {
    const next = [...sections];
    next[index] = { ...next[index], ...updated };
    onChange(next);
  };

  const handleDelete = (index: number) => {
    onChange(sections.filter((_, i) => i !== index));
  };

  const handleDuplicate = (index: number) => {
    const target = sections[index];
    const newSecId = 'sec_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7);
    const clone: Section = {
      ...target,
      id: newSecId,
      comparisonRows: target.comparisonRows?.map((row, rIdx) => ({
        ...row,
        id: 'row_' + Date.now() + '_' + rIdx + '_' + Math.random().toString(36).substring(2, 6),
      })),
      faqItems: target.faqItems?.map((faq, fIdx) => ({
        ...faq,
        id: 'faq_' + Date.now() + '_' + fIdx + '_' + Math.random().toString(36).substring(2, 6),
      })),
      tutorialSteps: target.tutorialSteps?.map((step, sIdx) => ({
        ...step,
        id: 'step_' + Date.now() + '_' + sIdx + '_' + Math.random().toString(36).substring(2, 6),
      })),
    };
    const next = [...sections];
    next.splice(index + 1, 0, clone);
    onChange(next);
  };

  const handleMove = (index: number, direction: 'up' | 'down') => {
    if (direction === 'up' && index === 0) return;
    if (direction === 'down' && index === sections.length - 1) return;
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    const next = [...sections];
    const [moved] = next.splice(index, 1);
    next.splice(targetIdx, 0, moved);
    onChange(next);
  };

  const insertMarkdown = (index: number, prefix: string, suffix: string = '') => {
    const target = sections[index];
    const textarea = document.getElementById(`body-${target.id}`) as HTMLTextAreaElement;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const text = target.body || '';
    const selected = text.substring(start, end);

    const replacement = prefix + (selected || 'text') + suffix;
    const newText = text.substring(0, start) + replacement + text.substring(end);
    handleUpdate(index, { body: newText });

    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start + prefix.length, start + prefix.length + (selected ? selected.length : 4));
    }, 50);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-[#202124]">Article Content Blocks</h2>
          <p className="text-xs text-[#5f6368]">
            Structure your post with editorial prose, product picks, tables, steps, and FAQs
          </p>
        </div>

        <div className="flex items-center bg-[#f1f5f9] p-0.5 rounded-lg border border-[#e5e7eb]">
          <button
            type="button"
            onClick={() => setIsOutlineMode(false)}
            className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
              !isOutlineMode ? 'bg-white text-[#202124] shadow-2xs' : 'text-[#5f6368] hover:text-[#202124]'
            }`}
          >
            Blocks
          </button>
          <button
            type="button"
            onClick={() => setIsOutlineMode(true)}
            className={`px-3 py-1 text-xs font-medium rounded-md transition-colors flex items-center gap-1.5 ${
              isOutlineMode ? 'bg-white text-[#202124] shadow-2xs' : 'text-[#5f6368] hover:text-[#202124]'
            }`}
          >
            <LayoutList className="w-3.5 h-3.5" />
            <span>Outline ({sections.length})</span>
          </button>
        </div>
      </div>

      {isOutlineMode ? (
        <div className="bg-white border border-[#e5e7eb] rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#e5e7eb]">
            <div>
              <h3 className="text-sm font-semibold text-[#202124]">Outline &amp; Section Hierarchy</h3>
              <p className="text-xs text-[#5f6368]">
                Reorder headings, rename blocks inline, or jump straight to edit
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsOutlineMode(false)}
              className="text-xs font-medium px-3 py-1.5 bg-[#1a73e8] text-white rounded-lg hover:bg-[#1557b0] transition-colors"
            >
              Back to Blocks
            </button>
          </div>

          <div className="space-y-2">
            {sections.map((sec, idx) => (
              <div
                key={`outline_${sec.id || idx}_${idx}`}
                className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 p-2.5 bg-[#f8fafc] hover:bg-[#f1f5f9] border border-[#e5e7eb] rounded-xl transition-colors"
              >
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  <span className="font-mono text-xs font-semibold text-[#5f6368] tabular-nums shrink-0">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span className="text-[10px] uppercase font-semibold tracking-wider text-[#5f6368] bg-white border border-[#e5e7eb] px-1.5 py-0.5 rounded shrink-0">
                    {sec.type.replace(/_/g, ' ')}
                  </span>
                  <input
                    type="text"
                    value={sec.heading || sec.productName || sec.calloutTitle || ''}
                    onChange={(e) => {
                      if (sec.type === 'product_pick') handleUpdate(idx, { productName: e.target.value });
                      else if (sec.type === 'callout') handleUpdate(idx, { calloutTitle: e.target.value });
                      else handleUpdate(idx, { heading: e.target.value });
                    }}
                    placeholder="Enter section headline..."
                    className="flex-1 min-w-[140px] text-xs font-medium px-2.5 py-1.5 bg-white border border-[#dadce0] rounded-lg focus:outline-none focus:border-[#1a73e8] text-[#202124]"
                  />
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleMove(idx, 'up')}
                    disabled={idx === 0}
                    className="p-1.5 text-[#5f6368] hover:text-[#202124] disabled:opacity-30 rounded-lg hover:bg-white transition-colors"
                    title="Move Up"
                    aria-label={`Move section ${idx + 1} up`}
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMove(idx, 'down')}
                    disabled={idx === sections.length - 1}
                    className="p-1.5 text-[#5f6368] hover:text-[#202124] disabled:opacity-30 rounded-lg hover:bg-white transition-colors"
                    title="Move Down"
                    aria-label={`Move section ${idx + 1} down`}
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onAiPolishSection(sec, idx)}
                    className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#1a73e8] bg-white border border-[#dadce0] hover:bg-[#e8f0fe] rounded-lg transition-colors"
                    title="Smart AI Section Editor"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>AI Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsOutlineMode(false);
                      setCollapsed((prev) => ({ ...prev, [sec.id]: false }));
                      onSelectSection?.(sec.id);
                    }}
                    className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#202124] bg-white border border-[#dadce0] hover:bg-[#f1f5f9] rounded-lg transition-colors"
                    title="Jump to edit block"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>Edit</span>
                  </button>
                  {deletingSectionId === sec.id ? (
                    <div className="flex items-center gap-1 bg-[#fce8e6] border border-[#f5c2c0] px-1.5 py-0.5 rounded-lg text-xs text-[#c5221f] shrink-0">
                      <span className="text-[11px] font-medium">Delete?</span>
                      <button
                        type="button"
                        onClick={() => {
                          handleDelete(idx);
                          setDeletingSectionId(null);
                        }}
                        className="px-1.5 py-0.5 bg-[#c5221f] text-white rounded text-[11px] font-medium hover:bg-[#a50e0e]"
                      >
                        Yes
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingSectionId(null)}
                        className="px-1.5 py-0.5 bg-white text-[#5f6368] rounded text-[11px] hover:text-[#202124]"
                      >
                        No
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setDeletingSectionId(sec.id)}
                      className="p-1.5 text-[#5f6368] hover:text-[#c5221f] hover:bg-white rounded-lg transition-colors"
                      title="Delete section"
                      aria-label={`Delete section ${idx + 1}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <>
          {sections.map((sec, idx) => {
            const isCollapsed = collapsed[sec.id];
            const isActive = activeSectionId === sec.id;
            return (
              <div
                key={`sec_block_${sec.id || idx}_${idx}`}
                id={`sec_block_${sec.id}`}
                className={`bg-white border rounded-2xl transition-all overflow-hidden ${
                  isActive
                    ? 'border-[#1a73e8] ring-2 ring-[#1a73e8]/15'
                    : 'border-[#e5e7eb] hover:border-[#dadce0]'
                }`}
              >
                {/* Header / Toolbar */}
                <div
                  className={`flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b transition-colors cursor-pointer ${
                    isActive ? 'bg-[#e8f0fe]/50 border-[#1a73e8]/20' : 'bg-[#f8fafc] border-[#e5e7eb]'
                  }`}
                  onClick={() => onSelectSection?.(sec.id)}
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleCollapse(sec.id);
                      }}
                      className="text-[#5f6368] hover:text-[#202124] p-1 rounded-lg hover:bg-white transition-colors shrink-0"
                      aria-label={isCollapsed ? 'Expand section' : 'Collapse section'}
                    >
                      {isCollapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                    </button>
                    <span className="text-xs font-semibold font-mono tabular-nums text-[#5f6368] shrink-0">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[#5f6368] bg-white border border-[#e5e7eb] px-1.5 py-0.5 rounded shrink-0">
                      {sec.type.replace(/_/g, ' ')}
                    </span>
                    <span className="text-sm font-semibold text-[#202124] truncate">
                      {sec.heading || sec.productName || sec.calloutTitle || 'Untitled Block'}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => onAiPolishSection(sec, idx)}
                      className="px-2.5 py-1 text-xs font-medium text-[#1a73e8] bg-white border border-[#dadce0] hover:bg-[#e8f0fe] rounded-lg transition-colors flex items-center gap-1 mr-1"
                      title="Smart Section Editor (AI)"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>AI Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMove(idx, 'up')}
                      disabled={idx === 0}
                      className="p-1.5 text-[#5f6368] hover:text-[#202124] hover:bg-white rounded-lg disabled:opacity-30 transition-colors"
                      title="Move Up"
                      aria-label={`Move block ${idx + 1} up`}
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMove(idx, 'down')}
                      disabled={idx === sections.length - 1}
                      className="p-1.5 text-[#5f6368] hover:text-[#202124] hover:bg-white rounded-lg disabled:opacity-30 transition-colors"
                      title="Move Down"
                      aria-label={`Move block ${idx + 1} down`}
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicate(idx)}
                      className="p-1.5 text-[#5f6368] hover:text-[#202124] hover:bg-white rounded-lg transition-colors"
                      title="Duplicate Block"
                      aria-label={`Duplicate block ${idx + 1}`}
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    {deletingSectionId === sec.id ? (
                      <div className="flex items-center gap-1.5 bg-[#fce8e6] border border-[#f5c2c0] px-2 py-0.5 rounded-lg text-xs text-[#c5221f] shrink-0">
                        <span className="font-medium text-[11px]">Delete?</span>
                        <button
                          type="button"
                          onClick={() => {
                            handleDelete(idx);
                            setDeletingSectionId(null);
                          }}
                          className="px-2 py-0.5 bg-[#c5221f] text-white rounded text-[11px] font-medium hover:bg-[#a50e0e]"
                        >
                          Yes
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingSectionId(null)}
                          className="px-1.5 py-0.5 bg-white border border-[#dadce0] text-[#202124] rounded text-[11px] hover:bg-[#f8fafc]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setDeletingSectionId(sec.id)}
                        className="p-1.5 text-[#5f6368] hover:text-[#c5221f] hover:bg-white rounded-lg transition-colors"
                        title="Remove Block"
                        aria-label={`Remove block ${idx + 1}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Block Content */}
                {!isCollapsed && (
                  <div className="p-4 space-y-3.5">
                    <details className="rounded-lg border border-[#e5e7eb] p-3">
                      <summary className="cursor-pointer min-h-11 flex items-center gap-2 text-xs font-semibold text-[#202124] focus-visible:outline focus-visible:outline-[#1a73e8]">
                        Section sources ({selectableSources.filter(source => sec.sourceIds?.includes(source.id)).length})
                      </summary>
                      <p className="text-xs text-[#5f6368] mb-2">Choose only references that support this block. These links are not automatically verified.</p>
                      {selectableSources.length === 0 ? (
                        <p className="text-xs text-[#5f6368]">No usable article references. For a supplied draft, add links in Private research notes &amp; references above.</p>
                      ) : (
                        <fieldset className="min-w-0 space-y-1">
                          <legend className="sr-only">References for {sec.heading || sec.productName || sec.calloutTitle || 'block ' + (idx + 1)}</legend>
                          {selectableSources.map(source => (
                            <label key={source.id} className="flex min-h-11 items-center gap-3 rounded-md p-2 text-xs text-[#202124] hover:bg-[#f8fafc]">
                              <input type="checkbox" className="shrink-0 size-4 accent-[#1a73e8]" checked={Boolean(sec.sourceIds?.includes(source.id))}
                                onChange={event => {
                                  const selected = new Set(sec.sourceIds || []);
                                  if (event.target.checked) selected.add(source.id);
                                  else selected.delete(source.id);
                                  handleUpdate(idx, { sourceIds: selectableSources.filter(item => selected.has(item.id)).map(item => item.id) });
                                }} />
                              <span className="min-w-0 break-all">[{source.id}] {source.title || source.url}<span className="block text-[11px] text-[#5f6368]">{source.url}</span></span>
                            </label>
                          ))}
                        </fieldset>
                      )}
                    </details>
                    {/* 1. Heading & Text */}
                    {sec.type === 'heading_text' && (
                      <>
                        <div>
                          <label className={LABEL_CLASS}>Heading (H2)</label>
                          <input
                            type="text"
                            value={sec.heading || ''}
                            onChange={(e) => handleUpdate(idx, { heading: e.target.value })}
                            placeholder="e.g. Choose fewer, better solutions"
                            className="w-full text-sm font-semibold px-3 py-2 bg-white border border-[#dadce0] rounded-lg text-[#202124] focus:outline-none focus:border-[#1a73e8]"
                          />
                        </div>

                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="text-[11px] font-medium text-[#5f6368]">
                              Body Paragraphs (Markdown supported)
                            </label>
                            <div className="flex items-center gap-0.5 bg-[#f8fafc] p-0.5 rounded-lg border border-[#e5e7eb]">
                              <button
                                type="button"
                                onClick={() => insertMarkdown(idx, '**', '**')}
                                className="p-1 hover:bg-white rounded text-[#5f6368] hover:text-[#202124]"
                                title="Bold (**text**)"
                                aria-label="Insert bold"
                              >
                                <Bold className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => insertMarkdown(idx, '*', '*')}
                                className="p-1 hover:bg-white rounded text-[#5f6368] hover:text-[#202124]"
                                title="Italic (*text*)"
                                aria-label="Insert italic"
                              >
                                <Italic className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => insertMarkdown(idx, '[', '](https://...)')}
                                className="p-1 hover:bg-white rounded text-[#5f6368] hover:text-[#202124]"
                                title="Link ([text](url))"
                                aria-label="Insert link"
                              >
                                <LinkIcon className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => insertMarkdown(idx, '- ')}
                                className="p-1 hover:bg-white rounded text-[#5f6368] hover:text-[#202124]"
                                title="Bullet List (- item)"
                                aria-label="Insert bullet list"
                              >
                                <List className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => insertMarkdown(idx, '> ')}
                                className="p-1 hover:bg-white rounded text-[#5f6368] hover:text-[#202124]"
                                title="Quote (> quote)"
                                aria-label="Insert quote"
                              >
                                <Quote className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                          <textarea
                            id={`body-${sec.id}`}
                            value={sec.body || ''}
                            onChange={(e) => handleUpdate(idx, { body: e.target.value })}
                            rows={4}
                            placeholder="Write clear, helpful paragraphs..."
                            className="w-full text-xs leading-relaxed px-3 py-2 bg-white border border-[#dadce0] rounded-lg text-[#202124] focus:outline-none focus:border-[#1a73e8]"
                          />
                        </div>
                      </>
                    )}

                    {/* 2. Product Pick */}
                    {sec.type === 'product_pick' && (
                      <div className="space-y-3">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          <div className="md:col-span-2">
                            <label className={LABEL_CLASS}>Product Name</label>
                            <input
                              type="text"
                              value={sec.productName || ''}
                              onChange={(e) => handleUpdate(idx, { productName: e.target.value })}
                              placeholder="e.g. Hasami Porcelain Mug"
                              className="w-full text-sm font-semibold px-3 py-2 bg-white border border-[#dadce0] rounded-lg text-[#202124] focus:outline-none focus:border-[#1a73e8]"
                            />
                          </div>
                          <div>
                            <label className={LABEL_CLASS}>Badge / Tag</label>
                            <input
                              type="text"
                              value={sec.productTag || ''}
                              onChange={(e) => handleUpdate(idx, { productTag: e.target.value })}
                              placeholder="e.g. Best Overall"
                              className={INPUT_CLASS}
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          <div>
                            <label className={LABEL_CLASS}>Price</label>
                            <input
                              type="text"
                              value={sec.productPrice || ''}
                              onChange={(e) => handleUpdate(idx, { productPrice: e.target.value })}
                              placeholder="e.g. $42.00"
                              className={INPUT_CLASS}
                            />
                          </div>
                          <div className="md:col-span-2">
                            <label className={LABEL_CLASS}>Affiliate / Store URL</label>
                            <input
                              type="text"
                              value={sec.productUrl || ''}
                              onChange={(e) => handleUpdate(idx, { productUrl: e.target.value,productLinkReview:true })}
                              placeholder="Exact product or affiliate URL"
                              className={`${INPUT_CLASS} font-mono`}
                            />
                          </div>
                        </div>

                        {(sec.productSourceUrl||sec.productLinkReview||sec.productSourceType==='merchant-lead')&&<div className="text-xs border rounded-lg p-2 text-[#5f6368]">{sec.productSourceUrl&&/^https?:\/\//i.test(sec.productSourceUrl)&&<a href={sec.productSourceUrl} target="_blank" rel="noopener noreferrer" className="underline text-[#1a73e8]">Review captured source ↗</a>} <span>{sec.productSourceDate||''} {sec.productSourceType==='merchant-lead'?'Listing lead only; check facts before recommending.':'Compare exact product and source.'}</span>{sec.productLinkReview&&<label className="block mt-2"><input type="checkbox" checked={false} onChange={e=>{if(e.target.checked)handleUpdate(idx,{productLinkReview:false});}}/> I verified the replacement link points to this exact product.</label>}</div>}
                        <div>
                          <div className="flex items-center justify-between mb-1 gap-2">
                            <label className="text-[11px] font-medium text-[#5f6368]">Product Image URL</label>
                            <div className="flex items-center gap-3">
                              {onOpenMediaForSection && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenMediaForSection(
                                      idx,
                                      'productImageUrl',
                                      sec.productName || sec.heading || 'Product Pick'
                                    )
                                  }
                                  className="text-[11px] text-[#1a73e8] hover:underline font-medium flex items-center gap-1 cursor-pointer"
                                >
                                  <ImageIcon className="w-3 h-3" /> Pick Image
                                </button>
                              )}
                              
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            {sec.productImageUrl && (
                              <img
                                src={sec.productImageUrl}
                                alt={sec.productName || 'Product thumbnail'}
                                referrerPolicy="no-referrer"
                                onError={handleImageFallbackError}
                                className="w-10 h-10 object-cover rounded-lg border border-[#e5e7eb] shrink-0 bg-white"
                              />
                            )}
                            <input
                              type="text"
                              value={sec.productImageUrl || ''}
                              onChange={(e) => handleUpdate(idx, { productImageUrl: e.target.value,productImageCredit:undefined })}
                              placeholder="https://..."
                              className={`${INPUT_CLASS} font-mono`}
                            />
                          </div>
                        </div>

                        <div>
                          <label className={LABEL_CLASS}>Editorial Verdict</label>
                          <textarea
                            value={sec.productVerdict || ''}
                            onChange={(e) => handleUpdate(idx, { productVerdict: e.target.value })}
                            rows={3}
                            placeholder="Honest assessment of ergonomics, durability, and value..."
                            className={INPUT_CLASS}
                          />
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                          <div className="bg-[#f8fafc] p-3 rounded-xl border border-[#e5e7eb]">
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-[11px] font-semibold text-[#137333]">Pros</span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdate(idx, { productPros: [...(sec.productPros || []), 'New advantage'] })
                                }
                                className="text-[11px] text-[#137333] hover:underline font-medium flex items-center gap-0.5"
                              >
                                <Plus className="w-3 h-3" /> Add
                              </button>
                            </div>
                            {(sec.productPros || []).map((pro, pIdx) => (
                              <div key={`sec_${sec.id || idx}_pro_${pIdx}`} className="flex items-center gap-1.5 mb-1.5">
                                <input
                                  type="text"
                                  value={pro}
                                  onChange={(e) => {
                                    const newPros = [...(sec.productPros || [])];
                                    newPros[pIdx] = e.target.value;
                                    handleUpdate(idx, { productPros: newPros });
                                  }}
                                  className="w-full text-xs px-2.5 py-1.5 bg-white border border-[#dadce0] rounded-lg focus:outline-none focus:border-[#1a73e8]"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    const newPros = (sec.productPros || []).filter((_, i) => i !== pIdx);
                                    handleUpdate(idx, { productPros: newPros });
                                  }}
                                  className="text-[#5f6368] hover:text-[#c5221f] p-1 rounded-lg transition-colors"
                                  aria-label="Remove pro"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>

                          <div className="bg-[#f8fafc] p-3 rounded-xl border border-[#e5e7eb]">
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-[11px] font-semibold text-[#c5221f]">Cons</span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdate(idx, { productCons: [...(sec.productCons || []), 'Minor trade-off'] })
                                }
                                className="text-[11px] text-[#c5221f] hover:underline font-medium flex items-center gap-0.5"
                              >
                                <Plus className="w-3 h-3" /> Add
                              </button>
                            </div>
                            {(sec.productCons || []).map((con, cIdx) => (
                              <div key={`sec_${sec.id || idx}_con_${cIdx}`} className="flex items-center gap-1.5 mb-1.5">
                                <input
                                  type="text"
                                  value={con}
                                  onChange={(e) => {
                                    const newCons = [...(sec.productCons || [])];
                                    newCons[cIdx] = e.target.value;
                                    handleUpdate(idx, { productCons: newCons });
                                  }}
                                  className="w-full text-xs px-2.5 py-1.5 bg-white border border-[#dadce0] rounded-lg focus:outline-none focus:border-[#1a73e8]"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    const newCons = (sec.productCons || []).filter((_, i) => i !== cIdx);
                                    handleUpdate(idx, { productCons: newCons });
                                  }}
                                  className="text-[#5f6368] hover:text-[#c5221f] p-1 rounded-lg transition-colors"
                                  aria-label="Remove con"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* 3. Callout / Editorial Note */}
                    {sec.type === 'callout' && (
                      <div className="space-y-3">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          <div>
                            <label className={LABEL_CLASS}>Callout Type</label>
                            <select
                              value={sec.calloutType || 'note'}
                              onChange={(e) => handleUpdate(idx, { calloutType: e.target.value as any })}
                              className={INPUT_CLASS}
                            >
                              <option value="note">Editorial Note</option>
                              <option value="tip">Pro Tip</option>
                            </select>
                          </div>
                          <div className="md:col-span-2">
                            <label className={LABEL_CLASS}>Callout Title</label>
                            <input
                              type="text"
                              value={sec.calloutTitle || ''}
                              onChange={(e) => handleUpdate(idx, { calloutTitle: e.target.value })}
                              placeholder="Editorial Note"
                              className={`${INPUT_CLASS} font-medium`}
                            />
                          </div>
                        </div>
                        <div>
                          <label className={LABEL_CLASS}>Message</label>
                          <textarea
                            value={sec.body || ''}
                            onChange={(e) => handleUpdate(idx, { body: e.target.value })}
                            rows={2}
                            placeholder="Enter the highlighted takeaway..."
                            className={INPUT_CLASS}
                          />
                        </div>
                      </div>
                    )}

                    {/* 4. Key Takeaways */}
                    {sec.type === 'key_takeaways' && (
                      <div className="space-y-2">
                        <label className={LABEL_CLASS}>Takeaway Bullets</label>
                        {(sec.takeaways || []).map((t, tIdx) => (
                          <div key={`sec_${sec.id || idx}_takeaway_${tIdx}`} className="flex items-center gap-2">
                            <span className="text-xs text-[#5f6368]">•</span>
                            <input
                              type="text"
                              value={t}
                              onChange={(e) => {
                                const next = [...(sec.takeaways || [])];
                                next[tIdx] = e.target.value;
                                handleUpdate(idx, { takeaways: next });
                              }}
                              className={INPUT_CLASS}
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const next = (sec.takeaways || []).filter((_, i) => i !== tIdx);
                                handleUpdate(idx, { takeaways: next });
                              }}
                              className="text-[#5f6368] hover:text-[#c5221f] p-1 rounded-lg transition-colors"
                              aria-label="Remove takeaway"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdate(idx, { takeaways: [...(sec.takeaways || []), 'New summary insight'] })
                          }
                          className="text-xs font-medium text-[#1a73e8] hover:underline flex items-center gap-1 pt-1"
                        >
                          <Plus className="w-3.5 h-3.5" /> Add Takeaway Bullet
                        </button>
                      </div>
                    )}

                    {/* 5. Comparison Table */}
                    {sec.type === 'comparison_table' && (
                      <div className="space-y-4">
                        <input
                          type="text"
                          value={sec.heading || ''}
                          onChange={(e) => handleUpdate(idx, { heading: e.target.value })}
                          placeholder="Comparison Table Heading"
                          className="w-full text-sm font-semibold px-3 py-2 bg-white border border-[#dadce0] rounded-lg text-[#202124] focus:outline-none focus:border-[#1a73e8]"
                        />

                        <SpecComparisonTable
                          rows={sec.comparisonRows || []}
                          heading={sec.heading || 'Side-by-Side Spec & Award Matrix'}
                          editable
                          onUpdateRows={(updated) => handleUpdate(idx, { comparisonRows: updated.map(r=>{const prev=sec.comparisonRows?.find(p=>p.id===r.id);return prev&&prev.url!==r.url?{...r,linkReview:true}:r;}) })}
                        />

                        <div className="space-y-2.5 pt-2 border-t border-[#e5e7eb]">
                          <div className="text-xs font-semibold text-[#202124] flex items-center justify-between">
                            <span>Edit Comparison Rows</span>
                            <span className="text-[11px] font-normal text-[#5f6368]">
                              {(sec.comparisonRows || []).length} items
                            </span>
                          </div>

                          {(sec.comparisonRows || []).map((row, rIdx) => (
                            <div
                              key={
                                row.id
                                  ? `sec_${sec.id || idx}_comp_${row.id}_${rIdx}`
                                  : `sec_${sec.id || idx}_comp_${rIdx}`
                              }
                              className="bg-[#f8fafc] p-3 rounded-xl border border-[#e5e7eb] space-y-2.5"
                            >
                              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                                <div className="sm:col-span-2">
                                  <label className="block text-[11px] font-medium text-[#5f6368] mb-0.5">
                                    Item Name
                                  </label>
                                  <input
                                    type="text"
                                    value={row.item}
                                    onChange={(e) => {
                                      const next = [...(sec.comparisonRows || [])];
                                      next[rIdx] = { ...next[rIdx], item: e.target.value };
                                      handleUpdate(idx, { comparisonRows: next });
                                    }}
                                    placeholder="Item name"
                                    className="w-full text-xs font-medium px-2.5 py-1.5 bg-white border border-[#dadce0] rounded-lg focus:outline-none focus:border-[#1a73e8]"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-medium text-[#5f6368] mb-0.5">
                                    Award Badge
                                  </label>
                                  <input
                                    type="text"
                                    value={row.award || ''}
                                    onChange={(e) => {
                                      const next = [...(sec.comparisonRows || [])];
                                      next[rIdx] = { ...next[rIdx], award: e.target.value };
                                      handleUpdate(idx, { comparisonRows: next });
                                    }}
                                    placeholder="Best Overall"
                                    className="w-full text-xs font-medium px-2.5 py-1.5 bg-white border border-[#dadce0] rounded-lg text-[#1a73e8] focus:outline-none focus:border-[#1a73e8]"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-medium text-[#5f6368] mb-0.5">
                                    Price
                                  </label>
                                  <input
                                    type="text"
                                    value={row.price}
                                    onChange={(e) => {
                                      const next = [...(sec.comparisonRows || [])];
                                      next[rIdx] = { ...next[rIdx], price: e.target.value };
                                      handleUpdate(idx, { comparisonRows: next });
                                    }}
                                    placeholder="$49.99"
                                    className="w-full text-xs font-mono font-medium px-2.5 py-1.5 bg-white border border-[#dadce0] rounded-lg focus:outline-none focus:border-[#1a73e8]"
                                  />
                                </div>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                <div>
                                  <label className="block text-[11px] font-medium text-[#5f6368] mb-0.5">
                                    Best For
                                  </label>
                                  <input
                                    type="text"
                                    value={row.bestFor}
                                    onChange={(e) => {
                                      const next = [...(sec.comparisonRows || [])];
                                      next[rIdx] = { ...next[rIdx], bestFor: e.target.value };
                                      handleUpdate(idx, { comparisonRows: next });
                                    }}
                                    placeholder="Daily carry / Ergonomics"
                                    className="w-full text-xs px-2.5 py-1.5 bg-white border border-[#dadce0] rounded-lg focus:outline-none focus:border-[#1a73e8]"
                                  />
                                </div>
                                <div className="sm:col-span-2">
                                  <label className="block text-[11px] font-medium text-[#5f6368] mb-0.5">
                                    Key Specifications
                                  </label>
                                  <input
                                    type="text"
                                    value={row.specs || ''}
                                    onChange={(e) => {
                                      const next = [...(sec.comparisonRows || [])];
                                      next[rIdx] = { ...next[rIdx], specs: e.target.value };
                                      handleUpdate(idx, { comparisonRows: next });
                                    }}
                                    placeholder="e.g. Solid walnut · 450g · 5.5 x 4 in"
                                    className="w-full text-xs font-mono px-2.5 py-1.5 bg-white border border-[#dadce0] rounded-lg focus:outline-none focus:border-[#1a73e8]"
                                  />
                                </div>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                                <div className="sm:col-span-2">
                                  <label className="block text-[11px] font-medium text-[#5f6368] mb-0.5">
                                    Verdict Summary
                                  </label>
                                  <input
                                    type="text"
                                    value={row.verdict}
                                    onChange={(e) => {
                                      const next = [...(sec.comparisonRows || [])];
                                      next[rIdx] = { ...next[rIdx], verdict: e.target.value };
                                      handleUpdate(idx, { comparisonRows: next });
                                    }}
                                    placeholder="Concise evaluation..."
                                    className="w-full text-xs px-2.5 py-1.5 bg-white border border-[#dadce0] rounded-lg focus:outline-none focus:border-[#1a73e8]"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-medium text-[#5f6368] mb-0.5">
                                    Affiliate / Store URL
                                  </label>
                                  <input
                                    type="text"
                                    value={row.url || ''}
                                    onChange={(e) => {
                                      const next = [...(sec.comparisonRows || [])];
                                      next[rIdx] = { ...next[rIdx], url: e.target.value,linkReview:true };
                                      handleUpdate(idx, { comparisonRows: next });
                                    }}
                                    placeholder="https://..."
                                    className="w-full text-xs font-mono px-2.5 py-1.5 bg-white border border-[#dadce0] rounded-lg focus:outline-none focus:border-[#1a73e8]"
                                  />
                                </div>
                                <div className="flex items-end justify-between gap-1.5">
                                  <div className="flex-1 min-w-0">
                                    <label className="block text-[11px] font-medium text-[#5f6368] mb-0.5">
                                      Photo URL
                                    </label>
                                    <input
                                      type="text"
                                      value={row.imageUrl || ''}
                                      onChange={(e) => {
                                        const next = [...(sec.comparisonRows || [])];
                                        next[rIdx] = { ...next[rIdx], imageUrl: e.target.value };
                                        handleUpdate(idx, { comparisonRows: next });
                                      }}
                                      placeholder="https://..."
                                      className="w-full text-xs font-mono px-2.5 py-1.5 bg-white border border-[#dadce0] rounded-lg focus:outline-none focus:border-[#1a73e8]"
                                    />
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = (sec.comparisonRows || []).filter((_, i) => i !== rIdx);
                                      handleUpdate(idx, { comparisonRows: next });
                                    }}
                                    className="text-[#5f6368] hover:text-[#c5221f] hover:bg-white p-1.5 rounded-lg transition-colors mb-0.5 shrink-0"
                                    title="Remove row"
                                    aria-label="Remove comparison row"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>

                              {(row.sourceUrl||row.linkReview)&&<div className="text-xs text-gray-600 mt-2">{row.sourceUrl&&/^https?:\/\//i.test(row.sourceUrl)&&<a href={row.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline">Captured source ↗</a>} {row.sourceDate||''}{row.linkReview&&<label className="block"><input type="checkbox" checked={false} onChange={e=>{if(e.target.checked){const next=[...(sec.comparisonRows||[])];next[rIdx]={...next[rIdx],linkReview:false};handleUpdate(idx,{comparisonRows:next});}}}/> Replacement is the exact product.</label>}</div>}
                              {row.awardRationale && (
                                <div className="text-[11px] text-[#5f6368] bg-white px-2.5 py-1.5 rounded-lg border border-[#e5e7eb]">
                                  <strong className="text-[#202124]">Award Evidence: </strong>
                                  {row.awardRationale}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            const newRow: ComparisonRow = {
                              id: 'row_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
                              item: '', bestFor: '', price: '', verdict: '',
                            };
                            handleUpdate(idx, { comparisonRows: [...(sec.comparisonRows || []), newRow] });
                          }}
                          className="text-xs font-medium text-[#1a73e8] hover:underline flex items-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" /> Add Table Row
                        </button>
                      </div>
                    )}

                    {/* 6. FAQ Section */}
                    {sec.type === 'faq' && (
                      <div className="space-y-3">
                        <input
                          type="text"
                          value={sec.heading || ''}
                          onChange={(e) => handleUpdate(idx, { heading: e.target.value })}
                          placeholder="Frequently Asked Questions"
                          className="w-full text-sm font-semibold px-3 py-2 bg-white border border-[#dadce0] rounded-lg text-[#202124] focus:outline-none focus:border-[#1a73e8]"
                        />
                        <div className="space-y-2.5">
                          {(sec.faqItems || []).map((faq, fIdx) => (
                            <div
                              key={
                                faq.id
                                  ? `sec_${sec.id || idx}_faq_${faq.id}_${fIdx}`
                                  : `sec_${sec.id || idx}_faq_${fIdx}`
                              }
                              className="p-3 bg-[#f8fafc] rounded-xl border border-[#e5e7eb] space-y-2"
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] font-semibold text-[#5f6368]">
                                  Question {fIdx + 1}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const next = (sec.faqItems || []).filter((_, i) => i !== fIdx);
                                    handleUpdate(idx, { faqItems: next });
                                  }}
                                  className="text-[#5f6368] hover:text-[#c5221f] p-1 rounded-lg transition-colors"
                                  aria-label={`Remove question ${fIdx + 1}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <input
                                type="text"
                                value={faq.question}
                                onChange={(e) => {
                                  const next = [...(sec.faqItems || [])];
                                  next[fIdx] = { ...next[fIdx], question: e.target.value };
                                  handleUpdate(idx, { faqItems: next });
                                }}
                                placeholder="e.g. How does this compare to standard alternatives?"
                                className={`${INPUT_CLASS} font-medium`}
                              />
                              <textarea
                                value={faq.answer}
                                onChange={(e) => {
                                  const next = [...(sec.faqItems || [])];
                                  next[fIdx] = { ...next[fIdx], answer: e.target.value };
                                  handleUpdate(idx, { faqItems: next });
                                }}
                                rows={2}
                                placeholder="Clear, direct answer..."
                                className={INPUT_CLASS}
                              />
                            </div>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const newFaq: FaqItem = {
                              id: 'f_' + Date.now(),
                              question: 'New Question?',
                              answer: 'Clear, helpful response...',
                            };
                            handleUpdate(idx, { faqItems: [...(sec.faqItems || []), newFaq] });
                          }}
                          className="text-xs font-medium text-[#1a73e8] hover:underline flex items-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" /> Add FAQ Question &amp; Answer
                        </button>
                      </div>
                    )}

                    {/* 7. Image & Caption */}
                    {sec.type === 'image_caption' && (
                      <div className="space-y-3">
                        <div>
                          <div className="flex items-center justify-between mb-1 gap-2">
                            <label className="text-[11px] font-medium text-[#5f6368]">Image URL</label>
                            <div className="flex items-center gap-3">
                              {onOpenMediaForSection && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenMediaForSection(
                                      idx,
                                      'imageUrl',
                                      sec.imageAlt || sec.heading || 'Article Photo'
                                    )
                                  }
                                  className="text-[11px] text-[#1a73e8] hover:underline font-medium flex items-center gap-1 cursor-pointer"
                                >
                                  <ImageIcon className="w-3 h-3" /> Pick Image
                                </button>
                              )}
                              
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            {sec.imageUrl && (
                              <img
                                src={sec.imageUrl}
                                alt={sec.imageAlt || 'Section thumbnail'}
                                referrerPolicy="no-referrer"
                                onError={handleImageFallbackError}
                                className="w-10 h-10 object-cover rounded-lg border border-[#e5e7eb] shrink-0 bg-white"
                              />
                            )}
                            <input
                              type="text"
                              value={sec.imageUrl || ''}
                              onChange={(e) => handleUpdate(idx, { imageUrl: e.target.value,imageCredit:undefined })}
                              placeholder="https://..."
                              className={`${INPUT_CLASS} font-mono`}
                            />
                          </div>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div>
                            <label className={LABEL_CLASS}>Alt Text (SEO &amp; Accessibility)</label>
                            <input
                              type="text"
                              value={sec.imageAlt || ''}
                              onChange={(e) => handleUpdate(idx, { imageAlt: e.target.value })}
                              placeholder="Description of image..."
                              className={INPUT_CLASS}
                            />
                          </div>
                          <div>
                            <label className={LABEL_CLASS}>Caption</label>
                            <input
                              type="text"
                              value={sec.imageCaption || ''}
                              onChange={(e) => handleUpdate(idx, { imageCaption: e.target.value })}
                              placeholder="Optional image caption..."
                              className={INPUT_CLASS}
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    {/* 8. How-To / Tutorial Steps */}
                    {sec.type === 'how_to_steps' && (
                      <div className="space-y-3.5">
                        <div>
                          <label className={LABEL_CLASS}>Guide Heading</label>
                          <input
                            type="text"
                            value={sec.heading || ''}
                            onChange={(e) => handleUpdate(idx, { heading: e.target.value })}
                            placeholder="Step-by-Step Instructions"
                            className="w-full text-sm font-semibold px-3 py-2 bg-white border border-[#dadce0] rounded-lg text-[#202124] focus:outline-none focus:border-[#1a73e8]"
                          />
                        </div>

                        <div>
                          <label className={LABEL_CLASS}>Overview (Optional)</label>
                          <textarea
                            value={sec.body || ''}
                            onChange={(e) => handleUpdate(idx, { body: e.target.value })}
                            rows={2}
                            placeholder="Explain prerequisites and expected outcome..."
                            className={INPUT_CLASS}
                          />
                        </div>

                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-[#202124]">
                              Numbered Steps ({(sec.tutorialSteps || []).length})
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                const steps = [...(sec.tutorialSteps || [])];
                                steps.push({
                                  id: 'step_' + Date.now(),
                                  stepNumber: steps.length + 1,
                                  title: `Step ${steps.length + 1} Title`,
                                  instruction: 'Describe the exact action to take in this step.',
                                  tip: 'Optional pro tip.',
                                });
                                handleUpdate(idx, { tutorialSteps: steps });
                              }}
                              className="flex items-center gap-1 text-xs text-[#1a73e8] hover:underline font-medium"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Add Step</span>
                            </button>
                          </div>

                          {(sec.tutorialSteps || []).map((step, sIdx) => (
                            <div
                              key={
                                step.id
                                  ? `sec_${sec.id || idx}_step_${step.id}_${sIdx}`
                                  : `sec_${sec.id || idx}_step_${sIdx}`
                              }
                              className="bg-[#f8fafc] p-3.5 rounded-xl border border-[#e5e7eb] space-y-2"
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#e8f0fe] text-[#1a73e8]">
                                  Step {step.stepNumber || sIdx + 1}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const nextSteps = (sec.tutorialSteps || [])
                                      .filter((_, i) => i !== sIdx)
                                      .map((st, i) => ({ ...st, stepNumber: i + 1 }));
                                    handleUpdate(idx, { tutorialSteps: nextSteps });
                                  }}
                                  className="text-[#5f6368] hover:text-[#c5221f] p-1 rounded-lg transition-colors"
                                  title="Delete Step"
                                  aria-label={`Delete step ${sIdx + 1}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>

                              <input
                                type="text"
                                value={step.title}
                                onChange={(e) => {
                                  const nextSteps = [...(sec.tutorialSteps || [])];
                                  nextSteps[sIdx] = { ...nextSteps[sIdx], title: e.target.value };
                                  handleUpdate(idx, { tutorialSteps: nextSteps });
                                }}
                                placeholder="Step headline..."
                                className={`${INPUT_CLASS} font-medium`}
                              />

                              <textarea
                                value={step.instruction}
                                onChange={(e) => {
                                  const nextSteps = [...(sec.tutorialSteps || [])];
                                  nextSteps[sIdx] = { ...nextSteps[sIdx], instruction: e.target.value };
                                  handleUpdate(idx, { tutorialSteps: nextSteps });
                                }}
                                rows={2}
                                placeholder="Step instructions..."
                                className={INPUT_CLASS}
                              />

                              <input
                                type="text"
                                value={step.tip || ''}
                                onChange={(e) => {
                                  const nextSteps = [...(sec.tutorialSteps || [])];
                                  nextSteps[sIdx] = { ...nextSteps[sIdx], tip: e.target.value };
                                  handleUpdate(idx, { tutorialSteps: nextSteps });
                                }}
                                placeholder="Pro Tip: Common mistake to avoid..."
                                className="w-full text-[11px] px-3 py-1.5 bg-white border border-[#dadce0] rounded-lg text-[#137333] focus:outline-none focus:border-[#1a73e8]"
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* 9. Pros & Cons Standalone */}
                    {sec.type === 'pros_cons' && (
                      <div className="space-y-3.5">
                        <div>
                          <label className={LABEL_CLASS}>Section Heading</label>
                          <input
                            type="text"
                            value={sec.heading || ''}
                            onChange={(e) => handleUpdate(idx, { heading: e.target.value })}
                            placeholder="Pros & Cons Breakdown"
                            className="w-full text-sm font-semibold px-3 py-2 bg-white border border-[#dadce0] rounded-lg text-[#202124] focus:outline-none focus:border-[#1a73e8]"
                          />
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                          <div className="bg-[#f8fafc] p-3.5 rounded-xl border border-[#e5e7eb] space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-semibold text-[#137333]">Pros &amp; Strengths</span>
                              <button
                                type="button"
                                onClick={() => {
                                  const pros = [...(sec.prosList || []), 'New advantage'];
                                  handleUpdate(idx, { prosList: pros });
                                }}
                                className="text-[11px] font-medium text-[#137333] hover:underline flex items-center gap-0.5"
                              >
                                <Plus className="w-3 h-3" /> Add Pro
                              </button>
                            </div>
                            {(sec.prosList || []).map((pro, pIdx) => (
                              <div key={`sec_${sec.id || idx}_prolist_${pIdx}`} className="flex items-center gap-2">
                                <span className="text-[#137333] text-xs font-bold">+</span>
                                <input
                                  type="text"
                                  value={pro}
                                  onChange={(e) => {
                                    const nextPros = [...(sec.prosList || [])];
                                    nextPros[pIdx] = e.target.value;
                                    handleUpdate(idx, { prosList: nextPros });
                                  }}
                                  className="flex-1 text-xs px-2.5 py-1.5 bg-white border border-[#dadce0] rounded-lg focus:outline-none focus:border-[#1a73e8]"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    handleUpdate(idx, {
                                      prosList: (sec.prosList || []).filter((_, i) => i !== pIdx),
                                    });
                                  }}
                                  className="text-[#5f6368] hover:text-[#c5221f] p-1 rounded-lg transition-colors"
                                  aria-label="Remove pro"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>

                          <div className="bg-[#f8fafc] p-3.5 rounded-xl border border-[#e5e7eb] space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-semibold text-[#c5221f]">Cons &amp; Trade-offs</span>
                              <button
                                type="button"
                                onClick={() => {
                                  const cons = [...(sec.consList || []), 'New trade-off'];
                                  handleUpdate(idx, { consList: cons });
                                }}
                                className="text-[11px] font-medium text-[#c5221f] hover:underline flex items-center gap-0.5"
                              >
                                <Plus className="w-3 h-3" /> Add Con
                              </button>
                            </div>
                            {(sec.consList || []).map((con, cIdx) => (
                              <div key={`sec_${sec.id || idx}_conlist_${cIdx}`} className="flex items-center gap-2">
                                <span className="text-[#c5221f] text-xs font-bold">−</span>
                                <input
                                  type="text"
                                  value={con}
                                  onChange={(e) => {
                                    const nextCons = [...(sec.consList || [])];
                                    nextCons[cIdx] = e.target.value;
                                    handleUpdate(idx, { consList: nextCons });
                                  }}
                                  className="flex-1 text-xs px-2.5 py-1.5 bg-white border border-[#dadce0] rounded-lg focus:outline-none focus:border-[#1a73e8]"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    handleUpdate(idx, {
                                      consList: (sec.consList || []).filter((_, i) => i !== cIdx),
                                    });
                                  }}
                                  className="text-[#5f6368] hover:text-[#c5221f] p-1 rounded-lg transition-colors"
                                  aria-label="Remove con"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Inline Smart Section AI Action */}
                    <div className="pt-2.5 mt-2 border-t border-[#e5e7eb] flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-[#5f6368] text-[11px] flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-[#1a73e8]" />
                        <span>Selective AI revision keeps specs &amp; links intact</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => onAiPolishSection(sec, idx)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#f8fafc] hover:bg-[#e8f0fe] border border-[#dadce0] hover:border-[#1a73e8]/40 text-[#1a73e8] rounded-lg text-xs font-medium transition-colors"
                        title="Open Smart Section Editor"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Improve Section with AI</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          {/* Add New Section Tray */}
          <div className="bg-white border border-[#e5e7eb] p-4 rounded-2xl">
            <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-[#e5e7eb]">
              <span className="text-xs font-semibold text-[#202124] flex items-center gap-1.5">
                <Plus className="w-3.5 h-3.5 text-[#1a73e8]" />
                <span>Add Content Block</span>
              </span>
              <span className="text-[11px] font-mono tabular-nums text-[#5f6368]">
                {sections.length} block{sections.length === 1 ? '' : 's'}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {[
                { type: 'heading_text' as SectionType, label: 'Story Paragraph', icon: Type },
                { type: 'product_pick' as SectionType, label: 'Product Pick', icon: ShoppingBag },
                { type: 'comparison_table' as SectionType, label: 'Comparison Table', icon: Table },
                { type: 'how_to_steps' as SectionType, label: 'How-To Steps', icon: List },
                { type: 'pros_cons' as SectionType, label: 'Pros & Cons', icon: ListChecks },
                { type: 'callout' as SectionType, label: 'Editorial Note', icon: MessageSquare },
                { type: 'key_takeaways' as SectionType, label: 'Key Takeaways', icon: ListChecks },
                { type: 'faq' as SectionType, label: 'FAQ Accordion', icon: HelpCircle },
                { type: 'image_caption' as SectionType, label: 'Photo & Caption', icon: ImageIcon },
              ].map(({ type, label, icon: Icon }) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => handleAddSection(type)}
                  className="flex items-center gap-2 h-9 px-3 bg-[#f8fafc] hover:bg-[#e8f0fe] text-[#202124] hover:text-[#1a73e8] text-xs font-medium rounded-lg border border-[#e5e7eb] hover:border-[#1a73e8]/30 transition-colors text-left"
                >
                  <Icon className="w-3.5 h-3.5 text-[#5f6368] shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
