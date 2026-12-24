import React, { useState } from 'react';
import { 
  Award, 
  ExternalLink, 
  Sparkles, 
  Check, 
  HelpCircle, 
  Info,
  DollarSign,
  ChevronDown,
  ChevronUp,
  Edit3,
  Plus,
  Trash2,
  Save
} from 'lucide-react';
import { ComparisonRow } from '../types';
import { computeDefensibleAwards, ProductForComparison } from '../utils/productAnalysis';
import { handleImageFallbackError } from '../utils/imageDatabase';

interface SpecComparisonTableProps {
  rows: ComparisonRow[];
  heading?: string;
  editable?: boolean;
  onUpdateRows?: (updated: ComparisonRow[]) => void;
  onSelectRow?: (rowId: string) => void;
}

export const SpecComparisonTable: React.FC<SpecComparisonTableProps> = ({
  rows,
  heading = 'Curated Specification & Value Matrix',
  editable = false,
  onUpdateRows,
  onSelectRow,
}) => {
  const [showRationales, setShowRationales] = useState(false);
  const [activeTooltip, setActiveTooltip] = useState<string | null>(null);
  const [isEditingTable, setIsEditingTable] = useState(false);

  const handleUpdateRowField = (idx: number, field: keyof ComparisonRow, val: string) => {
    if (!onUpdateRows) return;
    const next = [...rows];
    next[idx] = { ...next[idx], [field]: val };
    onUpdateRows(next);
  };

  const handleAddRow = () => {
    if (!onUpdateRows) return;
    const newRow: ComparisonRow = {
      id: 'row_' + Date.now(),
      item: 'New Product Selection',
      award: 'Curator Pick',
      bestFor: 'Target use-case',
      strength: 'Verified key advantage',
      weakness: 'Documented trade-off',
      price: '$49.00',
      verdict: 'Tested and evaluated for real-world daily utility.',
      url: 'https://amazon.com'
    };
    onUpdateRows([...rows, newRow]);
    setIsEditingTable(true);
  };

  const handleDeleteRow = (idx: number) => {
    if (!onUpdateRows) return;
    onUpdateRows(rows.filter((_, i) => i !== idx));
  };

  const handleAutoAssignAwards = () => {
    if (!onUpdateRows || rows.length === 0) return;

    const productsForComp: ProductForComparison[] = rows.map(r => ({
      id: r.id,
      name: r.item,
      price: r.price,
      specs: r.specs,
      verdict: r.verdict,
      bestFor: r.bestFor,
      url: r.url,
      imageUrl: r.imageUrl,
      rating: r.rating
    }));

    const awardsMap = computeDefensibleAwards(productsForComp);

    const updatedRows = rows.map(r => {
      const awardInfo = awardsMap.get(r.id);
      if (!awardInfo) return r;
      return {
        ...r,
        award: awardInfo.awardName,
        awardRationale: awardInfo.rationale
      };
    });

    onUpdateRows(updatedRows);
  };

  if (!rows || rows.length === 0) {
    return (
      <div className="bg-white border border-dashed border-[#dadce0] rounded-xl p-6 text-center text-xs text-[#5f6368] space-y-3">
        <p>No items in this comparison table yet.</p>
        {editable && onUpdateRows && (
          <button
            type="button"
            onClick={handleAddRow}
            className="h-8 px-3 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add First Row</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="bg-white border border-[#e5e7eb] rounded-xl overflow-hidden my-3">
      {/* Table Top Ribbon */}
      <div className="px-4 py-3 bg-[#f8fafc] border-b border-[#e5e7eb] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Award className="w-4 h-4 text-[#1a73e8]" />
          <h3 className="font-semibold text-sm text-[#202124]">{heading}</h3>
          <span className="text-[#dadce0]">·</span>
          <span className="text-xs font-mono text-[#5f6368] tabular-nums">
            {rows.length} {rows.length === 1 ? 'item' : 'items'}
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setShowRationales(!showRationales)}
            className="h-7 px-2.5 flex items-center gap-1 text-[11px] font-medium text-[#5f6368] hover:text-[#202124] rounded-lg bg-white border border-[#dadce0] transition-colors cursor-pointer"
          >
            <Info className="w-3 h-3 text-[#1a73e8]" />
            <span>{showRationales ? 'Hide Notes' : 'Award Notes'}</span>
          </button>

          {editable && onUpdateRows && (
            <>
              <button
                type="button"
                onClick={() => setIsEditingTable(!isEditingTable)}
                className={`h-7 px-2.5 flex items-center gap-1.5 text-[11px] font-semibold rounded-lg border transition-colors cursor-pointer ${
                  isEditingTable
                    ? 'bg-[#1a73e8] text-white border-[#1a73e8]'
                    : 'bg-white hover:bg-[#f1f3f4] text-[#3c4043] border-[#dadce0]'
                }`}
              >
                {isEditingTable ? (
                  <Save className="w-3 h-3" />
                ) : (
                  <Edit3 className="w-3 h-3 text-[#5f6368]" />
                )}
                <span>{isEditingTable ? 'Done Editing' : 'Edit Cells'}</span>
              </button>

              <button
                type="button"
                onClick={handleAddRow}
                className="h-7 px-2.5 flex items-center gap-1 text-[11px] font-medium bg-white hover:bg-[#f1f3f4] text-[#3c4043] border border-[#dadce0] rounded-lg transition-colors cursor-pointer"
              >
                <Plus className="w-3 h-3 text-[#137333]" />
                <span>Add Row</span>
              </button>

              <button
                type="button"
                onClick={handleAutoAssignAwards}
                className="h-7 px-2.5 flex items-center gap-1.5 text-[11px] font-medium text-[#1a73e8] bg-[#e8f0fe] hover:bg-[#d2e3fc] rounded-lg transition-colors cursor-pointer"
                title="Evaluate specs and pricing to compute awards"
              >
                <Sparkles className="w-3 h-3" />
                <span>Auto-Badges</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Responsive Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-[#f8fafc] text-[#5f6368] border-b border-[#e5e7eb]">
              <th className="py-2.5 px-3.5 font-semibold uppercase tracking-wider text-[10px] min-w-[190px]">
                Item &amp; Award
              </th>
              <th className="py-2.5 px-3.5 font-semibold uppercase tracking-wider text-[10px] min-w-[120px]">
                Best For
              </th>
              <th className="py-2.5 px-3.5 font-semibold uppercase tracking-wider text-[10px] min-w-[140px]">
                Key Strength
              </th>
              <th className="py-2.5 px-3.5 font-semibold uppercase tracking-wider text-[10px] min-w-[140px]">
                Limitation
              </th>
              <th className="py-2.5 px-3.5 font-semibold uppercase tracking-wider text-[10px] min-w-[85px]">
                Price
              </th>
              <th className="py-2.5 px-3.5 font-semibold uppercase tracking-wider text-[10px] text-right min-w-[95px]">
                Action
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e5e7eb]">
            {rows.map((row, idx) => {
              const isBestValue = /best\s+value/i.test(row.award || '');
              const isBestOverall = /best\s+overall/i.test(row.award || '');

              if (isEditingTable) {
                return (
                  <tr key={row.id || idx} className="bg-white hover:bg-[#f8fafc] transition-colors">
                    <td className="py-2.5 px-3 align-top space-y-1.5">
                      <div>
                        <label className="text-[10px] font-semibold text-[#5f6368] block">Name</label>
                        <input
                          type="text"
                          value={row.item}
                          onChange={(e) => handleUpdateRowField(idx, 'item', e.target.value)}
                          className="w-full px-2 py-1 bg-white border border-[#dadce0] rounded-md text-xs font-medium text-[#202124] focus:outline-none focus:border-[#1a73e8]"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-semibold text-[#5f6368] block">Award</label>
                        <input
                          type="text"
                          value={row.award || ''}
                          placeholder="Best Overall, Best Value..."
                          onChange={(e) => handleUpdateRowField(idx, 'award', e.target.value)}
                          className="w-full px-2 py-1 bg-white border border-[#dadce0] rounded-md text-[11px] text-[#1a73e8] font-medium focus:outline-none focus:border-[#1a73e8]"
                        />
                      </div>
                    </td>

                    <td className="py-2.5 px-3 align-top">
                      <label className="text-[10px] font-semibold text-[#5f6368] block">Best For</label>
                      <textarea
                        rows={2}
                        value={row.bestFor}
                        onChange={(e) => handleUpdateRowField(idx, 'bestFor', e.target.value)}
                        className="w-full px-2 py-1 bg-white border border-[#dadce0] rounded-md text-xs text-[#202124] resize-none focus:outline-none focus:border-[#1a73e8]"
                      />
                    </td>

                    <td className="py-2.5 px-3 align-top">
                      <label className="text-[10px] font-semibold text-[#137333] block">Strength</label>
                      <textarea
                        rows={2}
                        value={row.strength || ''}
                        onChange={(e) => handleUpdateRowField(idx, 'strength', e.target.value)}
                        className="w-full px-2 py-1 bg-white border border-[#dadce0] rounded-md text-xs text-[#202124] resize-none focus:outline-none focus:border-[#1a73e8]"
                      />
                    </td>

                    <td className="py-2.5 px-3 align-top">
                      <label className="text-[10px] font-semibold text-[#c5221f] block">Limitation</label>
                      <textarea
                        rows={2}
                        value={row.weakness || ''}
                        onChange={(e) => handleUpdateRowField(idx, 'weakness', e.target.value)}
                        className="w-full px-2 py-1 bg-white border border-[#dadce0] rounded-md text-xs text-[#202124] resize-none focus:outline-none focus:border-[#1a73e8]"
                      />
                    </td>

                    <td className="py-2.5 px-3 align-top">
                      <label className="text-[10px] font-semibold text-[#5f6368] block">Price</label>
                      <input
                        type="text"
                        value={row.price}
                        onChange={(e) => handleUpdateRowField(idx, 'price', e.target.value)}
                        className="w-full px-2 py-1 bg-white border border-[#dadce0] rounded-md font-mono text-xs font-semibold text-[#202124] focus:outline-none focus:border-[#1a73e8]"
                      />
                    </td>

                    <td className="py-2.5 px-3 align-top space-y-1 text-right">
                      <label className="text-[10px] font-semibold text-[#5f6368] block text-left">URL</label>
                      <input
                        type="text"
                        value={row.url || ''}
                        placeholder="https://..."
                        onChange={(e) => handleUpdateRowField(idx, 'url', e.target.value)}
                        className="w-full px-2 py-1 bg-white border border-[#dadce0] rounded-md font-mono text-[10px] text-[#5f6368] focus:outline-none focus:border-[#1a73e8]"
                      />
                      <button
                        type="button"
                        onClick={() => handleDeleteRow(idx)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#c5221f] hover:underline p-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    </td>
                  </tr>
                );
              }

              return (
                <tr
                  key={row.id || idx}
                  onClick={() => onSelectRow && onSelectRow(row.id)}
                  className={`hover:bg-[#f8fafc] transition-colors ${onSelectRow ? 'cursor-pointer' : ''}`}
                >
                  <td className="py-3 px-3.5 align-top">
                    <div className="flex items-start gap-2.5">
                      {row.imageUrl ? (
                        <img
                          src={row.imageUrl}
                          alt={row.item}
                          referrerPolicy="no-referrer"
                          onError={handleImageFallbackError}
                          className="w-10 h-10 object-cover rounded-lg border border-[#e5e7eb] bg-white shrink-0 mt-0.5"
                          loading="lazy"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-lg border border-dashed border-[#dadce0] bg-[#f8fafc] flex items-center justify-center shrink-0 text-[#80868b] font-mono text-[10px]">
                          Pick
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        {row.award && (
                          <div className="mb-0.5">
                            <span
                              className={`text-[10px] font-semibold uppercase tracking-wider ${
                                isBestValue
                                  ? 'text-[#137333]'
                                  : isBestOverall
                                  ? 'text-[#1a73e8]'
                                  : 'text-[#5f6368]'
                              }`}
                            >
                              {row.award}
                            </span>
                          </div>
                        )}
                        <h4 className="font-semibold text-xs text-[#202124] leading-snug">
                          {row.item}
                        </h4>
                        {row.rating && (
                          <div className="text-[11px] font-mono text-[#5f6368] mt-0.5">
                            ★ {row.rating}
                          </div>
                        )}
                        {(showRationales || activeTooltip === row.id) && row.awardRationale && (
                          <div className="mt-1.5 p-2 bg-[#f8fafc] rounded-lg border border-[#e5e7eb] text-[10px] text-[#5f6368] leading-snug">
                            <strong className="text-[#202124]">Note: </strong>
                            {row.awardRationale}
                          </div>
                        )}
                      </div>
                    </div>
                  </td>

                  <td className="py-3 px-3.5 align-top text-[#5f6368] leading-relaxed">
                    {row.bestFor}
                  </td>

                  <td className="py-3 px-3.5 align-top text-[#137333] leading-relaxed">
                    <span className="font-medium block">{row.strength || row.specs || '—'}</span>
                  </td>

                  <td className="py-3 px-3.5 align-top text-[#c5221f] leading-relaxed">
                    <span className="block">{row.weakness || '—'}</span>
                  </td>

                  <td className="py-3 px-3.5 align-top">
                    <span className="font-mono font-semibold text-xs text-[#202124] tabular-nums">
                      {row.price}
                    </span>
                  </td>

                  <td className="py-3 px-3.5 align-top text-right">
                    {row.url ? (
                      <a
                        href={row.url}
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 h-7 px-2.5 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap"
                      >
                        <span>View</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : (
                      <span className="text-[11px] text-[#80868b]">No link</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

