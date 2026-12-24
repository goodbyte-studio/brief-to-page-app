import {UpdateControl} from './UpdateControl';
import React from 'react';
import {
  Sparkles,
  FileEdit,
  BookMarked,
  ShieldCheck,
  Download,
  UploadCloud,
  Cpu,
  Palette,
} from 'lucide-react';

export type MainWorkspaceTab = 'auto' | 'editor' | 'studio' | 'ai';

interface HeaderProps {
  activeTab: MainWorkspaceTab;
  studioSubTab: 'seo' | 'themes';
  onOpenStudio: (view: 'seo' | 'themes') => void;
  onChangeTab: (tab: MainWorkspaceTab) => void;
  onDownloadHtml: () => void;
  onOpenDrafts: () => void;
  draftCount: number;
  onOpenPublishModal: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  studioSubTab,
  onOpenStudio,
  onChangeTab,
  onDownloadHtml,
  onOpenDrafts,
  draftCount,
  onOpenPublishModal,
}) => {
  const tabs: Array<{
    id: MainWorkspaceTab | 'seo' | 'themes';
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'auto', label: 'Write', icon: Sparkles },
    { id: 'editor', label: 'Editor', icon: FileEdit },
    { id: 'seo', label: 'SEO & GEO', icon: ShieldCheck },
    { id: 'themes', label: 'Themes', icon: Palette },
    { id: 'ai', label: 'AI & Research', icon: Cpu },
  ];

  return (
    <header className="studio-header sticky top-0 z-40 bg-white/95 backdrop-blur-xs border-b border-[#e5e7eb]">
      <div className="studio-header-inner max-w-[1440px] mx-auto px-3 sm:px-6 py-2 md:min-h-15 flex flex-wrap md:flex-nowrap items-center justify-between gap-2 md:gap-3">
        {/* Zone 1: Clean Brand Mark */}
        <button
          type="button"
          onClick={() => onChangeTab('auto')}
          className="flex items-center gap-2.5 shrink-0 text-left cursor-pointer"
        >
          <span className="studio-brand-mark w-8 h-8 rounded-lg bg-[#1a73e8] text-white font-bold text-xs flex items-center justify-center tracking-tight shrink-0">
            B→P
          </span>
          <span className="studio-brand-name font-display font-bold text-[15px] text-[#202124] tracking-tight whitespace-nowrap ">
            Brief to Page
          </span>
        </button>

        {/* Zone 2: 4 Clean Primary Workspace Views */}
        <nav aria-label="Main workspace views" className="studio-navigation order-3 md:order-none flex items-center justify-between md:justify-start gap-1 overflow-x-auto no-scrollbar w-full md:w-auto min-w-0">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const studioView = tab.id === 'seo' || tab.id === 'themes' ? tab.id : undefined;
            const isActive = studioView ? activeTab === 'studio' && studioSubTab === studioView : activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => { if (tab.id === 'seo' || tab.id === 'themes') onOpenStudio(tab.id); else onChangeTab(tab.id); }}
                aria-current={isActive ? "page" : undefined}
                className={`h-9 px-2 md:px-3 rounded-lg text-xs md:text-sm font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-[#e8f0fe] text-[#1a73e8] font-semibold'
                    : 'text-[#5f6368] hover:text-[#202124] hover:bg-[#f1f3f4]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Export & Publish */}
        <div className="studio-actions order-2 md:order-none flex items-center gap-1.5 sm:gap-2 shrink-0">
          <UpdateControl/>
          <button
            type="button"
            onClick={onOpenDrafts}
            aria-label={`Open saved drafts (${draftCount})`}
            className="h-9 px-2.5 flex items-center gap-1.5 bg-white hover:bg-[#f8fafc] text-[#3c4043] border border-[#dadce0] rounded-lg text-sm font-medium"
            title={`Open saved drafts (${draftCount})`}
          >
            <BookMarked className="w-4 h-4 text-[#1a73e8]" />
            <span className="hidden lg:inline">Drafts</span>
            <span className="tabular-nums font-mono text-xs">{draftCount}</span>
          </button>
          <button
            type="button"
            onClick={onDownloadHtml}
            className="studio-publish flex items-center gap-1.5 h-9 px-3.5 text-white bg-[#1a73e8] hover:bg-[#1557b0] border border-[#dadce0] rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Download standalone HTML file with active theme"
            aria-label="Download HTML"
          >
            <Download className="w-4 h-4" />
            <span className="hidden lg:inline">Download HTML</span>
          </button>

          <button
            type="button"
            onClick={onOpenPublishModal}
            className="studio-export-kit flex items-center gap-1.5 h-9 px-4 bg-white border hover:bg-[#f8fafc] text-[#3c4043] rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            aria-label="Export kit" title="Export HTML, ZIP bundle, sitemap & publish checklist"
          >
            <UploadCloud className="w-4 h-4" />
            <span className="hidden lg:inline">Export kit</span>
          </button>
        </div>
      </div>
    </header>
  );
};
