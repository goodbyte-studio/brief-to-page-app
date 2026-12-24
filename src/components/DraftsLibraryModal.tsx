import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  FolderOpen,
  Search,
  Plus,
  Copy,
  Trash2,
  FileText,
  Clock,
  CheckCircle2,
  Download,
  Upload,
} from 'lucide-react';
import { SavedDraftEntry, searchSavedDrafts } from '../utils/draftsStorage';

interface DraftsLibraryModalProps {
  isOpen: boolean;
  onClose: () => void;
  drafts: SavedDraftEntry[];
  activeDraftId: string;
  onSelectDraft: (draft: SavedDraftEntry) => boolean;
  onDuplicateDraft: (draftId: string) => void;
  onDeleteDraft: (draftId: string) => void;
  onCreateNewPost: () => void;
  onDownloadBackup: () => void;
  onRestoreBackup: (text: string) => string;
}

function formatSavedTimestamp(iso: string): string {
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return 'Recently';
    return dt.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    }) +
      ' · ' +
      dt.toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      });
  } catch {
    return 'Recently';
  }
}

export const DraftsLibraryModal: React.FC<DraftsLibraryModalProps> = ({
  isOpen,
  onClose,
  drafts,
  activeDraftId,
  onSelectDraft,
  onDuplicateDraft,
  onDeleteDraft,
  onCreateNewPost,
  onDownloadBackup,
  onRestoreBackup,
}) => {
  const [query, setQuery] = useState('');
  const [backupStatus, setBackupStatus] = useState('');
  const [backupBusy, setBackupBusy] = useState(false);
  const backupInput = useRef<HTMLInputElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setConfirmDeleteId(null);
    setBackupStatus('');
    const previous = document.activeElement;
    searchInput.current?.focus();
    return () => { if (previous instanceof HTMLElement && previous.isConnected) previous.focus(); };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const filteredDrafts = useMemo(() => searchSavedDrafts(drafts, query), [drafts, query]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px] flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="drafts-library-title"
    >
      <div
        className="bg-white border border-[#dadce0] rounded-2xl shadow-xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden text-[#202124]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 bg-[#f8fafc] border-b border-[#e5e7eb] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#e8f0fe] text-[#1a73e8] flex items-center justify-center shrink-0">
              <FolderOpen className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 id="drafts-library-title" className="text-base font-semibold text-[#202124]">
                Saved Drafts Library
              </h2>
              <p className="text-xs text-[#5f6368] truncate">
                Your drafts autosave locally. Switch, duplicate, or manage articles anytime.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close drafts library"
            className="p-2 text-[#5f6368] hover:text-[#202124] hover:bg-[#e5e7eb]/60 rounded-lg transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search + New Post */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-[#e5e7eb] bg-white flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-[#80868b] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              ref={searchInput}
              aria-label="Search saved drafts"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search saved drafts by title, category, or keyword..."
              className="w-full h-9 pl-9 pr-3 bg-white border border-[#dadce0] rounded-lg text-xs text-[#202124] focus:outline-none focus:border-[#1a73e8]"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              onClose();
              onCreateNewPost();
            }}
            className="h-9 px-3.5 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Draft</span>
          </button>
        </div>

        <div className="px-4 sm:px-6 py-3 border-b border-[#e5e7eb] bg-[#f8fafc] shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#202124]">Portable draft backup</p>
              <p className="text-[11px] mt-1 text-[#5f6368]">Save all articles as editable JSON. Restore merges drafts without replacing existing work.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={onDownloadBackup} className="h-8 px-3 bg-white hover:bg-[#f1f3f4] border border-[#dadce0] text-[#3c4043] rounded-lg text-xs font-medium flex items-center gap-1.5">
                <Download className="w-3.5 h-3.5" /> Download backup
              </button>
              <button type="button" disabled={backupBusy} onClick={() => backupInput.current?.click()} className="h-8 px-3 bg-white hover:bg-[#f1f3f4] border border-[#dadce0] text-[#3c4043] rounded-lg text-xs font-medium flex items-center gap-1.5 disabled:opacity-50">
                <Upload className="w-3.5 h-3.5" /> Restore backup
              </button>
              <input ref={backupInput} type="file" accept=".json,application/json" aria-label="Choose draft backup" className="hidden" onChange={async e => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                setBackupBusy(true);
                try {
                  if (file.size > 20 * 1024 * 1024) throw Error('Backup is too large (20 MB limit).');
                  setBackupStatus(onRestoreBackup(await file.text()));
                } catch (error) {
                  setBackupStatus(error instanceof Error ? error.message : 'Could not restore backup.');
                } finally { setBackupBusy(false); }
              }} />
            </div>
          </div>
          {backupStatus && <p role="status" className="mt-2 text-xs font-medium text-[#174ea6]">{backupStatus}</p>}
        </div>
        {/* Drafts List */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-2.5 bg-[#f8fafc]/50">
          {filteredDrafts.length === 0 ? (
            <div className="p-8 text-center bg-white border border-dashed border-[#dadce0] rounded-xl text-xs text-[#5f6368]">
              No saved drafts matched &ldquo;{query}&rdquo;.
            </div>
          ) : (
            filteredDrafts.map((entry) => {
              const isActive = entry.id === activeDraftId;
              const isConfirming = confirmDeleteId === entry.id;
              return (
                <div
                  key={entry.id}
                  className={`bg-white border rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                    isActive
                      ? 'border-[#1a73e8] ring-1 ring-[#1a73e8]/15'
                      : 'border-[#e5e7eb] hover:border-[#dadce0]'
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      {isActive && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#e8f0fe] text-[#174ea6] font-semibold">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Active</span>
                        </span>
                      )}
                      {entry.article.category && (
                        <span className="font-semibold text-[#5f6368] uppercase tracking-wider">
                          {entry.article.category}
                        </span>
                      )}
                      <span className="text-[#dadce0]">·</span>
                      <span className="font-mono tabular-nums text-[#5f6368]">
                        {entry.wordCount.toLocaleString()} words · {entry.blockCount} blocks
                      </span>
                      <span className="text-[#dadce0]">·</span>
                      <span className="inline-flex items-center gap-1 text-[#80868b] font-mono tabular-nums">
                        <Clock className="w-3 h-3" />
                        {formatSavedTimestamp(entry.savedAt)}
                      </span>
                    </div>

                    <h3 className="text-sm font-semibold text-[#202124] truncate">
                      {entry.article.title || 'Untitled Draft'}
                    </h3>

                    {entry.article.primaryKeyword && (
                      <p className="text-xs text-[#5f6368] truncate">
                        Keyword: <span className="font-mono text-[#3c4043]">{entry.article.primaryKeyword}</span>
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {!isActive && (
                      <button
                        type="button"
                        onClick={() => {
                          if (onSelectDraft(entry)) onClose();
                        }}
                        className="h-8 px-3 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Open</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onDuplicateDraft(entry.id)}
                      className="h-8 px-2.5 bg-white hover:bg-[#f1f3f4] border border-[#dadce0] text-[#3c4043] rounded-lg text-xs font-medium flex items-center gap-1 transition-colors cursor-pointer"
                      title="Duplicate draft"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </button>

                    {isConfirming ? (
                      <div className="flex items-center gap-1 bg-[#fce8e6] border border-[#f5c2c0] px-2 py-1 rounded-lg text-xs text-[#c5221f]">
                        <span className="text-[11px] font-medium">Delete?</span>
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteDraft(entry.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2 py-0.5 bg-[#c5221f] text-white rounded text-[11px] font-medium hover:bg-[#a50e0e] cursor-pointer"
                        >
                          Yes
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-1.5 py-0.5 bg-white text-[#5f6368] rounded text-[11px] hover:text-[#202124] cursor-pointer"
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(entry.id)}
                        className="h-8 px-2 text-[#5f6368] hover:text-[#c5221f] hover:bg-[#fce8e6]/60 border border-transparent hover:border-[#f5c2c0] rounded-lg transition-colors cursor-pointer"
                        title="Delete draft"
                        aria-label={`Delete ${entry.article.title}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 bg-[#f8fafc] border-t border-[#e5e7eb] flex items-center justify-between text-xs text-[#5f6368] shrink-0">
          <span className="font-mono tabular-nums">
            {drafts.length} saved draft{drafts.length === 1 ? '' : 's'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3.5 bg-white hover:bg-[#f1f3f4] border border-[#dadce0] text-[#202124] font-medium rounded-lg transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
