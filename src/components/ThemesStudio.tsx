import React, { useMemo, useRef, useState } from 'react';
import {
  Palette,
  Plus,
  Check,
  Copy,
  Download,
  Upload,
  Trash2,
  Sparkles,
  Wand2,
  Code2,
  Eye,
  Monitor,
  Smartphone,
  Edit3,
  FileCode,
  AlertCircle,
  CheckCircle2,
  Loader2,
  ArrowRight,
  Layers,
} from 'lucide-react';
import { ArticleData, ArticleTheme } from '../types';
import {
  THEME_CONNECTORS,
  buildThemeDesignerPrompt,
  convertRawHtmlToTheme,
  inspectThemeConnectors,
  sanitizeThemeCss,
  sanitizeThemeHtml,
  importThemeProfile,
} from '../utils/themeEngine';
import { generateArticleHtml } from '../utils/generators';
import { applySiteProfile, normalizedSiteBase, normalizedArticleDirectory, normalizedLayoutVariant } from '../utils/siteProfile';
import { triggerFileDownload } from '../utils/htmlImporter';
import type { ClientAiConfig } from './LocalAiWebHub';

interface ThemesStudioProps {
  themes: ArticleTheme[];
  activeThemeId: string;
  currentArticle: ArticleData;
  aiConfig: ClientAiConfig;
  onSelectTheme: (themeId: string) => void;
  onSaveTheme: (theme: ArticleTheme, activate?: boolean) => Promise<void>;
  onDeleteTheme: (themeId: string) => Promise<void>;
  onImportTheme: (theme: ArticleTheme) => Promise<void>;
}

const BLANK_STARTER_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{{TITLE}}</title>
  <meta name="description" content="{{DESCRIPTION}}">
  <link rel="canonical" href="{{CANONICAL_URL}}">
  {{JSON_LD}}
  {{SITE_CSS}}
</head>
<body>
  <header style="max-width:780px;margin:0 auto;padding:24px;border-bottom:1px solid #e5e7eb;display:flex;justify-content:space-between;align-items:center;">
    <strong>{{AUTHOR}}</strong>
    <span>{{CATEGORY}}</span>
  </header>
  <main style="max-width:780px;margin:0 auto;padding:48px 24px 80px;">
    <p style="font-size:13px;color:#5f6368;">{{CATEGORY}} · {{READ_TIME}} · {{DATE}}</p>
    <h1 style="font-size:40px;line-height:1.15;margin:10px 0 14px;">{{TITLE}}</h1>
    <p style="font-size:18px;color:#5f6368;line-height:1.6;">{{DESCRIPTION}}</p>
    {{FEATURED_IMAGE}}
    {{TOC}}
    <div class="article-content">
      {{CONTENT}}
    </div>
    {{DISCLOSURE}}
  </main>
</body>
</html>`;

export const ThemesStudio: React.FC<ThemesStudioProps> = ({
  themes,
  activeThemeId,
  currentArticle,
  aiConfig,
  onSelectTheme,
  onSaveTheme,
  onDeleteTheme,
  onImportTheme,
}) => {
  const [subTab, setSubTab] = useState<'library' | 'builder' | 'prompt'>('library');
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Prompt Generator state
  const [promptSiteName, setPromptSiteName] = useState('My website');
  const [promptVibe, setPromptVibe] = useState('clean modern magazine with crisp typography and generous whitespace');
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  // Theme Builder / Editor state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [layoutVariant,setLayoutVariant]=useState<ArticleTheme['layoutVariant']>();
  const [name, setName] = useState('');
  const [siteName,setSiteName]=useState('');
  const [siteBaseUrl,setSiteBaseUrl]=useState('');
  const [siteAuthor,setSiteAuthor]=useState('');
  const [siteArticleDirectory,setSiteArticleDirectory]=useState('blog');
  const [siteAdSlotsDefault,setSiteAdSlotsDefault]=useState(false);
  const [description, setDescription] = useState('');
  const [fontSummary, setFontSummary] = useState('Custom Site Fonts');
  const [htmlTemplate, setHtmlTemplate] = useState(BLANK_STARTER_HTML);
  const [customCss, setCustomCss] = useState('');
  const [swatches, setSwatches] = useState({
    bg: '#ffffff',
    surface: '#f8fafc',
    ink: '#202124',
    accent: '#1a73e8',
  });
  const [codePane, setCodePane] = useState<'html' | 'css'>('html');
  const [aiDesignBrief, setAiDesignBrief] = useState('');
  const [busyAction, setBusyAction] = useState<'idle' | 'mapping' | 'generating' | 'saving'>('idle');
  const [builderFeedback, setBuilderFeedback] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  const htmlUploadRef = useRef<HTMLInputElement>(null);
  const jsonImportRef = useRef<HTMLInputElement>(null);
  const htmlTextareaRef = useRef<HTMLTextAreaElement>(null);

  const activeTheme = useMemo(
    () => themes.find((t) => t.id === activeThemeId) || themes[0],
    [themes, activeThemeId]
  );

  const draftTheme: ArticleTheme = useMemo(
    () => ({
      id: editingId || 'preview-draft',
      name: name.trim() || 'Untitled Theme',
      siteName,siteBaseUrl,siteAuthor,siteArticleDirectory,siteAdSlotsDefault,layoutVariant,
      description: description.trim() || 'Custom article theme',
      isBuiltIn: false,
      htmlTemplate,
      customCss,
      fontSummary,
      swatches,
      createdAt: new Date().toISOString().slice(0, 10),
      updatedAt: new Date().toISOString().slice(0, 10),
    }),
    [editingId, name, description, htmlTemplate, customCss, fontSummary, swatches,siteName,siteBaseUrl,siteAuthor,siteArticleDirectory,siteAdSlotsDefault,layoutVariant]
  );

  const connectorReport = useMemo(() => inspectThemeConnectors(htmlTemplate), [htmlTemplate]);

  const activePreviewHtml = useMemo(
    () => generateArticleHtml({ ...currentArticle, standaloneCss: true }, activeTheme),
    [currentArticle, activeTheme]
  );

  const builderPreviewHtml = useMemo(
    () => generateArticleHtml(applySiteProfile({ ...currentArticle, standaloneCss: true },draftTheme), draftTheme),
    [currentArticle, draftTheme]
  );

  const generatedPrompt = useMemo(
    () => buildThemeDesignerPrompt(promptSiteName.trim() || 'My Website', promptVibe.trim() || 'clean editorial'),
    [promptSiteName, promptVibe]
  );

  const openNewBuilder = () => {
    setEditingId(null);
    setLayoutVariant(undefined);
    setName('');
    setSiteAdSlotsDefault(false);setSiteArticleDirectory('blog');setSiteName('');setSiteBaseUrl('');setSiteAuthor('');
    setDescription('');
    setFontSummary('Custom Site Fonts');
    setHtmlTemplate('');
    setCustomCss('');
    setSwatches({ bg: '#ffffff', surface: '#f8fafc', ink: '#202124', accent: '#1a73e8' });
    setBuilderFeedback(null);
    setSubTab('builder');
  };

  const openEditTheme = (theme: ArticleTheme, duplicate = false) => {
    setEditingId(duplicate || theme.isBuiltIn ? null : theme.id);
    setName(duplicate || theme.isBuiltIn ? `${theme.name} (Copy)` : theme.name);
    setSiteAdSlotsDefault(theme.siteAdSlotsDefault===true);setSiteName(theme.siteName||'');setSiteBaseUrl(theme.siteBaseUrl||'');setSiteAuthor(theme.siteAuthor||'');setSiteArticleDirectory(theme.siteArticleDirectory??'blog');
    setDescription(theme.description);
    setFontSummary(theme.fontSummary || 'Custom Site Fonts');
    const variant=normalizedLayoutVariant(theme.layoutVariant,theme.id);
    setLayoutVariant(variant);
    setHtmlTemplate(theme.htmlTemplate || (variant?'':BLANK_STARTER_HTML));
    setCustomCss(theme.customCss || '');
    setSwatches({ ...theme.swatches });
    setBuilderFeedback(null);
    setSubTab('builder');
  };

  const handleInsertConnector = (token: string) => {
    setCodePane('html');
    const el = htmlTextareaRef.current;
    if (el) {
      const start = el.selectionStart ?? htmlTemplate.length;
      const end = el.selectionEnd ?? htmlTemplate.length;
      const next = htmlTemplate.slice(0, start) + token + htmlTemplate.slice(end);
      setHtmlTemplate(next);
      requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(start + token.length, start + token.length);
      });
    } else {
      setHtmlTemplate((prev) => `${prev}\n${token}`);
    }
  };

  const handleAutoMapHtml = async (useAi = false) => {
    if (!htmlTemplate.trim()) {
      setBuilderFeedback({ type: 'error', text: 'Paste your website HTML into the HTML box first.' });
      return;
    }
    setBusyAction('mapping');
    setBuilderFeedback(null);
    try {
      if (!useAi) {
        const res = convertRawHtmlToTheme(htmlTemplate, name || 'Custom Website Theme');
        setHtmlTemplate(res.htmlTemplate);
        if (res.swatches) setSwatches(res.swatches);
        setBuilderFeedback({
          type: 'ok',
          text: `Mapped ${res.mappedConnectors.length} connectors automatically. Check the live preview on the right!`,
        });
      } else {
        const res = await fetch('/api/themes/convert-html', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            rawHtml: htmlTemplate,
            themeName: name || 'Custom Website Theme',
            useAi: true,
            aiConfig,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not convert HTML.');
        setHtmlTemplate(data.htmlTemplate || htmlTemplate);
        if (data.swatches) setSwatches(data.swatches);
        if (data.fontSummary) setFontSummary(data.fontSummary);
        setBuilderFeedback({
          type: 'ok',
          text: `Converted HTML into a connected theme (${data.mode === 'ai_mapped' ? 'AI-assisted' : 'instant auto-map'}).`,
        });
      }
    } catch (err: any) {
      setBuilderFeedback({ type: 'error', text: err?.message || 'Connector mapping failed.' });
    } finally {
      setBusyAction('idle');
    }
  };

  const handleGenerateThemeFromBrief = async () => {
    if (!aiDesignBrief.trim()) {
      setBuilderFeedback({ type: 'error', text: 'Describe the theme look you want (colors, fonts, layout) first.' });
      return;
    }
    setBusyAction('generating');
    setBuilderFeedback(null);
    try {
      const res = await fetch('/api/themes/convert-html', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          designPrompt: aiDesignBrief.trim(),
          themeName: name.trim() || 'AI Custom Theme',
          aiConfig,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Theme generation failed.');
      if (data.htmlTemplate) setHtmlTemplate(data.htmlTemplate);
      if (typeof data.customCss === 'string') setCustomCss(data.customCss);
      if (!name.trim() && data.name) setName(data.name);
      if (!description.trim() && data.description) setDescription(data.description);
      if (data.fontSummary) setFontSummary(data.fontSummary);
      if (data.swatches) setSwatches(data.swatches);
      setBuilderFeedback({
        type: 'ok',
        text: 'Generated your new HTML + CSS theme with all article connectors wired! Review the live preview and click Save.',
      });
    } catch (err: any) {
      setBuilderFeedback({ type: 'error', text: err?.message || 'Could not generate theme.' });
    } finally {
      setBusyAction('idle');
    }
  };

  const handleUploadHtmlFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      if (!text.trim()) return;
      const converted = convertRawHtmlToTheme(text, file.name.replace(/\.html?$/i, ''));
      setHtmlTemplate(converted.htmlTemplate);
      if (!name.trim()) setName(file.name.replace(/\.html?$/i, ''));
      if (converted.swatches) setSwatches(converted.swatches);
      setBuilderFeedback({
        type: 'ok',
        text: `Imported "${file.name}" and auto-mapped ${converted.mappedConnectors.length} connectors.`,
      });
    } catch {
      setBuilderFeedback({ type: 'error', text: 'Could not read that HTML file.' });
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveDraftTheme = async (activate = true) => {
    const cleanName = name.trim();
    if (!cleanName || cleanName.length < 2) {
      setBuilderFeedback({ type: 'error', text: 'Enter a theme name (at least 2 characters) before saving.' });
      return;
    }
    // Optional HTML: a website profile can reuse the built-in article layout.

    if(siteBaseUrl.trim()&&!normalizedSiteBase(siteBaseUrl)){setBuilderFeedback({type:'error',text:'Enter a valid HTTPS website base URL without credentials, query or fragment.'});return;}
    setBusyAction('saving');
    setBuilderFeedback(null);
    try {
      const now = new Date().toISOString().slice(0, 10);
      const id =
        editingId ||
        `theme_${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32) || 'custom'}_${Date.now().toString(36)}`;

      const themeToSave: ArticleTheme = {
        id,
        name: cleanName,
        siteName:siteName.trim()||undefined,
        siteBaseUrl:normalizedSiteBase(siteBaseUrl)||undefined,
        siteAuthor:siteAuthor.trim()||undefined,siteArticleDirectory:normalizedArticleDirectory(siteArticleDirectory),siteAdSlotsDefault,layoutVariant,
        description: description.trim() || 'Custom saved article theme',
        isBuiltIn: false,
        htmlTemplate: sanitizeThemeHtml(htmlTemplate),
        customCss: sanitizeThemeCss(customCss),
        fontSummary: fontSummary.trim() || 'Custom Typography',
        swatches,
        createdAt: now,
        updatedAt: now,
      };

      await onSaveTheme(themeToSave, activate);
      setEditingId(themeToSave.id);
      setSubTab('library');
    } catch (err: any) {
      setBuilderFeedback({ type: 'error', text: err?.message || 'Could not save theme.' });
    } finally {
      setBusyAction('idle');
    }
  };

  const handleExportThemeJson = (theme: ArticleTheme) => {
    const filename = `${theme.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || theme.id}.theme.json`;
    triggerFileDownload(JSON.stringify(theme, null, 2), filename, 'application/json;charset=utf-8');
  };

  const handleImportThemeJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed.name !== 'string' || typeof parsed.htmlTemplate !== 'string') {
        throw new Error('Invalid theme JSON file.');
      }
      const now = new Date().toISOString().slice(0, 10);
      const imported=importThemeProfile(parsed,`theme_${Date.now().toString(36)}`,now);
      await onImportTheme(imported);
    } catch {
      setBuilderFeedback({ type: 'error', text: 'Selected file is not a valid .theme.json export.' });
    } finally {
      e.target.value = '';
    }
  };

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(generatedPrompt);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 2000);
    } catch {
      // Clipboard restricted
    }
  };

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <input
        ref={htmlUploadRef}
        type="file"
        accept=".html,.htm"
        onChange={handleUploadHtmlFile}
        className="hidden"
      />
      <input
        ref={jsonImportRef}
        type="file"
        accept=".json"
        onChange={handleImportThemeJson}
        className="hidden"
      />

      {/* Page Header & Clean Segmented Navigation */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-[#e5e7eb]">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#202124] tracking-tight">
            Article Themes &amp; Connectors
          </h1>
          <p className="mt-1.5 text-sm text-[#5f6368] max-w-2xl leading-relaxed">
            Choose a neutral layout, retain an existing site profile, or save unlimited new HTML/CSS themes locally. Copy the connector prompt, paste any design, and apply it to any article in one click.
          </p>
        </div>

        <div className="inline-flex bg-[#f1f3f4] p-1 rounded-xl shrink-0 self-start md:self-auto">
          <button
            type="button"
            onClick={() => setSubTab('library')}
            className={`h-9 px-3.5 rounded-lg text-sm font-medium flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer ${
              subTab === 'library'
                ? 'bg-white text-[#1a73e8] shadow-2xs font-semibold'
                : 'text-[#5f6368] hover:text-[#202124]'
            }`}
          >
            <Layers className="w-4 h-4 shrink-0" />
            <span>Saved Themes</span>
            <span className="text-xs font-mono tabular-nums text-[#80868b]">{themes.length}</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('builder')}
            className={`h-9 px-3.5 rounded-lg text-sm font-medium flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer ${
              subTab === 'builder'
                ? 'bg-white text-[#1a73e8] shadow-2xs font-semibold'
                : 'text-[#5f6368] hover:text-[#202124]'
            }`}
          >
            <Code2 className="w-4 h-4 shrink-0" />
            <span>Add / Edit Theme</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('prompt')}
            className={`h-9 px-3.5 rounded-lg text-sm font-medium flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer ${
              subTab === 'prompt'
                ? 'bg-white text-[#1a73e8] shadow-2xs font-semibold'
                : 'text-[#5f6368] hover:text-[#202124]'
            }`}
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>Prompt &amp; Connectors</span>
          </button>
        </div>
      </div>

      {/* ================================================================= */}
      {/* SUB-TAB 1: SAVED THEME LIBRARY + LIVE ACTIVE PREVIEW              */}
      {/* ================================================================= */}
      {subTab === 'library' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-[#5f6368]">
              Active export &amp; preview theme:{' '}
              <strong className="text-[#202124]">{activeTheme?.name}</strong>
              <span className="mx-2 text-[#dadce0]">·</span>
              <span>Saved both in browser &amp; locally in <code className="font-mono text-[#202124]">data/themes.json</code></span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => jsonImportRef.current?.click()}
                className="h-9 px-3.5 bg-white hover:bg-[#f8fafc] border border-[#dadce0] text-[#3c4043] rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5 text-[#5f6368]" />
                <span>Import .theme.json</span>
              </button>
              <button
                type="button"
                onClick={openNewBuilder}
                className="h-9 px-4 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Add Website</span>
              </button>
            </div>
          </div>

          {/* Theme Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {themes.map((theme) => {
              const isActive = theme.id === activeTheme?.id;
              return (
                <div
                  key={theme.id}
                  className={`bg-white rounded-xl border transition-all flex flex-col justify-between overflow-hidden ${
                    isActive
                      ? 'border-[#1a73e8] ring-1 ring-[#1a73e8]'
                      : 'border-[#e5e7eb] hover:border-[#bdc1c6]'
                  }`}
                >
                  {/* Clean Color Swatch Preview Bar */}
                  <div className="h-2.5 grid grid-cols-4 border-b border-[#e5e7eb]">
                    <div style={{ backgroundColor: theme.swatches.bg }} title="Background" />
                    <div style={{ backgroundColor: theme.swatches.surface }} title="Surface" />
                    <div style={{ backgroundColor: theme.swatches.ink }} title="Ink" />
                    <div style={{ backgroundColor: theme.swatches.accent }} title="Accent" />
                  </div>

                  <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-base font-bold text-[#202124] leading-snug">
                          {theme.name}
                        </h3>
                        {isActive && (
                          <span className="text-[11px] font-semibold text-[#1a73e8] inline-flex items-center gap-1 shrink-0">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Active</span>
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#5f6368] mt-1 leading-relaxed">
                        {theme.description}
                      </p>
                      <p className="text-[11px] text-[#80868b] font-mono mt-2">
                        {theme.fontSummary || 'Custom Typography'} · {theme.isBuiltIn ? 'Built-in' : 'Saved locally'}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-[#f1f3f4] flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectTheme(theme.id)}
                        disabled={isActive}
                        className={`h-8 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          isActive
                            ? 'bg-[#e8f0fe] text-[#1a73e8] cursor-default'
                            : 'bg-[#1a73e8] hover:bg-[#1557b0] text-white'
                        }`}
                      >
                        {isActive ? 'Using This Theme' : 'Use Theme'}
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditTheme(theme, Boolean(theme.isBuiltIn))}
                          className="h-8 px-2.5 bg-white hover:bg-[#f1f3f4] border border-[#dadce0] rounded-lg text-xs font-medium text-[#3c4043] inline-flex items-center gap-1 cursor-pointer"
                          title={theme.isBuiltIn ? 'Duplicate and customize' : 'Edit theme'}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>{theme.isBuiltIn ? 'Clone' : 'Edit'}</span>
                        </button>

                        {!theme.isBuiltIn && (
                          <button
                            type="button"
                            onClick={() => handleExportThemeJson(theme)}
                            className="h-8 w-8 bg-white hover:bg-[#f1f3f4] border border-[#dadce0] rounded-lg text-[#5f6368] hover:text-[#202124] flex items-center justify-center cursor-pointer"
                            title="Export theme as .theme.json"
                            aria-label={`Export ${theme.name}`}
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                        )}

                        {!theme.isBuiltIn && (
                          confirmDeleteId === theme.id ? (
                            <button
                              type="button"
                              onClick={async () => {
                                await onDeleteTheme(theme.id);
                                setConfirmDeleteId(null);
                              }}
                              className="h-8 px-2 bg-[#c5221f] hover:bg-[#a50e0e] text-white rounded-lg text-[11px] font-semibold cursor-pointer"
                            >
                              Delete?
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(theme.id)}
                              className="h-8 w-8 bg-white hover:bg-[#fce8e6] border border-[#dadce0] hover:border-[#f6aea9] rounded-lg text-[#5f6368] hover:text-[#c5221f] flex items-center justify-center cursor-pointer"
                              title="Delete saved theme"
                              aria-label={`Delete ${theme.name}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Live Article Preview in Active Theme */}
          <div className="bg-white border border-[#e5e7eb] rounded-xl overflow-hidden">
            <div className="px-4 py-3 bg-[#f8fafc] border-b border-[#e5e7eb] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#202124]">
                <Eye className="w-4 h-4 text-[#1a73e8]" />
                <span>Live Preview — &ldquo;{currentArticle.title}&rdquo; in {activeTheme?.name}</span>
              </div>
              <div className="inline-flex bg-[#f1f3f4] p-0.5 rounded-lg">
                <button
                  type="button"
                  onClick={() => setPreviewDevice('desktop')}
                  className={`h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1 cursor-pointer ${
                    previewDevice === 'desktop' ? 'bg-white text-[#202124] shadow-2xs font-semibold' : 'text-[#5f6368]'
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5" />
                  <span>Desktop</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDevice('mobile')}
                  className={`h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1 cursor-pointer ${
                    previewDevice === 'mobile' ? 'bg-white text-[#202124] shadow-2xs font-semibold' : 'text-[#5f6368]'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>Mobile</span>
                </button>
              </div>
            </div>
            <div className="bg-[#f1f3f4] p-4 flex justify-center">
              <iframe
                srcDoc={activePreviewHtml}
                sandbox="allow-scripts"
                title="Active Theme Article Preview"
                className={`bg-white border border-[#dadce0] rounded-lg transition-all ${
                  previewDevice === 'mobile' ? 'w-[390px] h-[560px]' : 'w-full h-[560px]'
                }`}
              />
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-TAB 2: ADD / EDIT THEME WORKSPACE WITH LIVE PREVIEW           */}
      {/* ================================================================= */}
      {subTab === 'builder' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 6 Cols: Metadata, AI/Auto-Map Tools, Connectors & HTML/CSS Editor */}
          <div className="lg:col-span-6 space-y-4">
            <div className="bg-white border border-[#e5e7eb] rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-[#202124]">
                  {editingId ? 'Edit Saved Theme' : 'Add Website / Article Theme'}
                </h2><div className="flex flex-wrap items-center gap-2"><label className="text-xs">Native layout <select className="border rounded p-1" value={layoutVariant||''} onChange={e=>{const variant=normalizedLayoutVariant(e.target.value);setLayoutVariant(variant);if(variant&&!htmlTemplate.trim()){setSwatches({bg:'#f8f6f0',surface:'#fffdfa',ink:'#242321',accent:'#984b40'});setFontSummary('Baskerville / Palatino + system sans');}}}><option value="">Neutral editorial</option><option value="found-forward-v5">Found &amp; Forward v5</option></select></label><button type="button" className="border rounded px-2 py-1 text-xs" onClick={()=>{setHtmlTemplate('');setCustomCss('');}}>Use built-in editorial layout</button></div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => htmlUploadRef.current?.click()}
                    className="h-8 px-3 bg-white hover:bg-[#f8fafc] border border-[#dadce0] rounded-lg text-xs font-semibold text-[#3c4043] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload .html</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubTab('prompt')}
                    className="h-8 px-3 bg-[#e8f0fe] hover:bg-[#d2e3fc] text-[#1a73e8] rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Get Prompt</span>
                  </button>
                </div>
              </div>

              <section className="rounded-xl border p-3 space-y-2">
                <h3 className="font-semibold text-sm">Reusable site profile</h3><p className="text-xs text-gray-600">Selecting this theme applies website defaults to the active draft only. A native layout applies when the HTML template is empty. Use <code>{'{{SITE_NAME}}'}</code> for template branding or retain your own site HTML.</p>
                <label className="flex items-center gap-2 text-xs my-3"><input type="checkbox" checked={siteAdSlotsDefault} onChange={e=>setSiteAdSlotsDefault(e.target.checked)}/> Reserve conservative advertisement positions for this website by default</label><div className="grid sm:grid-cols-3 gap-2"><label className="text-xs">Site name<input value={siteName} onChange={e=>setSiteName(e.target.value)} placeholder="My Journal" className="w-full border rounded-lg p-2 bg-white mt-1"/></label><label className="text-xs">Website URL<input value={siteBaseUrl} onChange={e=>setSiteBaseUrl(e.target.value)} placeholder="https://example.com" className="w-full border rounded-lg p-2 bg-white mt-1"/></label><label className="text-xs">Default byline<input value={siteAuthor} onChange={e=>setSiteAuthor(e.target.value)} placeholder="Editorial team" className="w-full border rounded-lg p-2 bg-white mt-1"/></label><label className="text-xs">Articles directory<input value={siteArticleDirectory} onChange={e=>setSiteArticleDirectory(e.target.value)} placeholder="blog" className="w-full border rounded-lg p-2 bg-white mt-1"/></label></div>
              </section>
              {/* Theme Name & Description */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#5f6368] mb-1">
                    Theme Name *
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. My Tech Blog Theme"
                    className="w-full h-9 px-3 bg-white border border-[#dadce0] rounded-lg text-sm text-[#202124] focus:border-[#1a73e8] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5f6368] mb-1">
                    Font Pairing Label
                  </label>
                  <input
                    type="text"
                    value={fontSummary}
                    onChange={(e) => setFontSummary(e.target.value)}
                    placeholder="e.g. Newsreader + DM Sans"
                    className="w-full h-9 px-3 bg-white border border-[#dadce0] rounded-lg text-sm text-[#202124] focus:border-[#1a73e8] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-8">
                  <label className="block text-xs font-semibold text-[#5f6368] mb-1">
                    Short Description
                  </label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="e.g. Clean light editorial theme for my SaaS blog"
                    className="w-full h-9 px-3 bg-white border border-[#dadce0] rounded-lg text-sm text-[#202124] focus:border-[#1a73e8] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-xs font-semibold text-[#5f6368] mb-1">
                    Card Swatches
                  </label>
                  <div className="flex items-center gap-1.5 h-9">
                    {(['bg', 'surface', 'ink', 'accent'] as const).map((key) => (
                      <input
                        key={key}
                        type="color"
                        value={swatches[key]}
                        onChange={(e) => setSwatches((prev) => ({ ...prev, [key]: e.target.value }))}
                        title={`Theme ${key} swatch`}
                        className="w-8 h-8 rounded border border-[#dadce0] cursor-pointer bg-white p-0.5"
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* Quick Generate Theme with AI */}
              <div className="p-3.5 bg-[#f8fafc] border border-[#e5e7eb] rounded-xl space-y-2">
                <label className="block text-xs font-semibold text-[#202124]">
                  Optional: Generate a Brand-New Theme from a Description
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={aiDesignBrief}
                    onChange={(e) => setAiDesignBrief(e.target.value)}
                    placeholder="e.g. Minimalist Japanese magazine layout, off-white background, indigo accents, wide margins"
                    className="flex-1 h-9 px-3 bg-white border border-[#dadce0] rounded-lg text-xs text-[#202124] focus:border-[#1a73e8] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={busyAction !== 'idle' || !aiDesignBrief.trim()}
                    onClick={handleGenerateThemeFromBrief}
                    className="h-9 px-3.5 bg-[#1a73e8] hover:bg-[#1557b0] disabled:bg-[#dadce0] text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:cursor-not-allowed"
                  >
                    {busyAction === 'generating' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    <span>Generate</span>
                  </button>
                </div>
              </div>

              {builderFeedback && (
                <div
                  className={`p-3 rounded-lg border text-xs flex items-start gap-2 ${
                    builderFeedback.type === 'ok'
                      ? 'bg-[#e6f4ea] border-[#a8dab5] text-[#137333]'
                      : 'bg-[#fce8e6] border-[#f6aea9] text-[#c5221f]'
                  }`}
                >
                  {builderFeedback.type === 'ok' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span>{builderFeedback.text}</span>
                </div>
              )}

              {/* HTML / CSS Editor Tabs + Auto-Map Controls */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex bg-[#f1f3f4] p-0.5 rounded-lg text-xs">
                    <button
                      type="button"
                      onClick={() => setCodePane('html')}
                      className={`h-8 px-3 rounded-md font-medium cursor-pointer ${
                        codePane === 'html' ? 'bg-white text-[#1a73e8] shadow-2xs font-semibold' : 'text-[#5f6368]'
                      }`}
                    >
                      HTML Template
                    </button>
                    <button
                      type="button"
                      onClick={() => setCodePane('css')}
                      className={`h-8 px-3 rounded-md font-medium cursor-pointer ${
                        codePane === 'css' ? 'bg-white text-[#1a73e8] shadow-2xs font-semibold' : 'text-[#5f6368]'
                      }`}
                    >
                      Extra CSS (Optional)
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busyAction !== 'idle'}
                      onClick={() => handleAutoMapHtml(false)}
                      className="h-8 px-2.5 bg-white hover:bg-[#f1f3f4] border border-[#dadce0] rounded-lg text-xs font-semibold text-[#3c4043] inline-flex items-center gap-1 cursor-pointer"
                      title="Automatically insert {{TITLE}}, {{CONTENT}}, {{TOC}}, etc. into any raw pasted HTML page"
                    >
                      <Wand2 className="w-3.5 h-3.5 text-[#1a73e8]" />
                      <span>Auto-Map Connectors</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyAction !== 'idle'}
                      onClick={() => handleAutoMapHtml(true)}
                      className="h-8 px-2.5 bg-white hover:bg-[#f1f3f4] border border-[#dadce0] rounded-lg text-xs font-semibold text-[#1a73e8] inline-flex items-center gap-1 cursor-pointer"
                      title="Use your active AI (Qwen / Ollama / Gemini) to smartly convert raw HTML into a theme"
                    >
                      {busyAction === 'mapping' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      <span>AI Map</span>
                    </button>
                  </div>
                </div>

                {/* Clickable Connector Insert Ribbon */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {THEME_CONNECTORS.slice(0, 11).map((c) => {
                    const active = connectorReport.present.includes(c.token);
                    return (
                      <button
                        key={c.token}
                        type="button"
                        onClick={() => handleInsertConnector(c.token)}
                        title={`${c.label}: ${c.description} (click to insert)`}
                        className={`px-2 py-1 rounded-md text-[11px] font-mono border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#e6f4ea] border-[#a8dab5] text-[#137333] font-semibold'
                            : c.required
                            ? 'bg-[#fce8e6] border-[#f6aea9] text-[#c5221f] font-semibold'
                            : 'bg-white border-[#dadce0] text-[#5f6368] hover:border-[#1a73e8] hover:text-[#1a73e8]'
                        }`}
                      >
                        {active ? '✓ ' : '+ '}
                        {c.token}
                      </button>
                    );
                  })}
                </div>

                {codePane === 'html' ? (
                  <textarea
                    ref={htmlTextareaRef}
                    value={htmlTemplate}
                    onChange={(e) => setHtmlTemplate(e.target.value)}
                    rows={14}
                    spellCheck={false}
                    placeholder="Paste your website HTML or AI-generated theme HTML here..."
                    className="w-full p-3 bg-[#f8fafc] border border-[#dadce0] rounded-lg font-mono text-xs text-[#202124] leading-relaxed focus:bg-white focus:border-[#1a73e8] focus:outline-none"
                  />
                ) : (
                  <textarea
                    value={customCss}
                    onChange={(e) => setCustomCss(e.target.value)}
                    rows={14}
                    spellCheck={false}
                    placeholder="Optional extra CSS rules overriding colors, fonts, .article-content, .product-card, .comparison-table..."
                    className="w-full p-3 bg-[#f8fafc] border border-[#dadce0] rounded-lg font-mono text-xs text-[#202124] leading-relaxed focus:bg-white focus:border-[#1a73e8] focus:outline-none"
                  />
                )}
              </div>

              {/* Save Actions */}
              <div className="pt-3 border-t border-[#f1f3f4] flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs text-[#5f6368]">
                  {connectorReport.missingRequired.length > 0 ? (
                    <span className="text-[#c5221f] font-medium">
                      Missing required: {connectorReport.missingRequired.join(', ')}
                    </span>
                  ) : (
                    <span className="text-[#137333] font-medium">
                      Ready · {connectorReport.present.length}/{THEME_CONNECTORS.length} connectors connected
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleExportThemeJson(draftTheme)}
                    className="h-9 px-3 bg-white hover:bg-[#f8fafc] border border-[#dadce0] rounded-lg text-xs font-semibold text-[#3c4043] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export .json</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyAction !== 'idle'}
                    onClick={() => handleSaveDraftTheme(true)}
                    className="h-9 px-4 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    {busyAction === 'saving' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Check className="w-4 h-4" />
                    )}
                    <span>Save &amp; Use Theme</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Right 6 Cols: Instant Live Preview of Draft Theme */}
          <div className="lg:col-span-6 bg-white border border-[#e5e7eb] rounded-xl overflow-hidden sticky top-20">
            <div className="px-4 py-3 bg-[#f8fafc] border-b border-[#e5e7eb] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[#202124]">
                <Eye className="w-4 h-4 text-[#1a73e8]" />
                <span>Live Theme Preview</span>
              </div>
              <div className="inline-flex bg-[#f1f3f4] p-0.5 rounded-lg">
                <button
                  type="button"
                  onClick={() => setPreviewDevice('desktop')}
                  className={`h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1 cursor-pointer ${
                    previewDevice === 'desktop' ? 'bg-white text-[#202124] shadow-2xs font-semibold' : 'text-[#5f6368]'
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5" />
                  <span>Desktop</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDevice('mobile')}
                  className={`h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1 cursor-pointer ${
                    previewDevice === 'mobile' ? 'bg-white text-[#202124] shadow-2xs font-semibold' : 'text-[#5f6368]'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>Mobile</span>
                </button>
              </div>
            </div>

            <div className="bg-[#f1f3f4] p-3 flex justify-center">
              <iframe
                srcDoc={builderPreviewHtml}
                sandbox="allow-scripts"
                title="Draft Theme Live Preview"
                className={`bg-white border border-[#dadce0] rounded-lg transition-all ${
                  previewDevice === 'mobile' ? 'w-[375px] h-[640px]' : 'w-full h-[640px]'
                }`}
              />
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-TAB 3: THEME BUILDER PROMPT & CONNECTOR REFERENCE             */}
      {/* ================================================================= */}
      {subTab === 'prompt' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-white border border-[#e5e7eb] rounded-xl p-5 space-y-4">
            <div>
              <h2 className="text-base font-bold text-[#202124]">
                Copyable Theme Prompt (With All Article Connectors)
              </h2>
              <p className="text-xs text-[#5f6368] mt-1 leading-relaxed">
                Customize your site name and vibe below, copy this prompt into any AI (Qwen, ChatGPT, Claude, Gemini) or hand it to a designer, then paste the returned HTML into <strong>Add / Edit Theme</strong>.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#5f6368] mb-1">
                  Website / Blog Name
                </label>
                <input
                  type="text"
                  value={promptSiteName}
                  onChange={(e) => setPromptSiteName(e.target.value)}
                  className="w-full h-9 px-3 bg-white border border-[#dadce0] rounded-lg text-sm text-[#202124] focus:border-[#1a73e8] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#5f6368] mb-1">
                  Design Style / Aesthetic
                </label>
                <input
                  type="text"
                  value={promptVibe}
                  onChange={(e) => setPromptVibe(e.target.value)}
                  className="w-full h-9 px-3 bg-white border border-[#dadce0] rounded-lg text-sm text-[#202124] focus:border-[#1a73e8] focus:outline-none"
                />
              </div>
            </div>

            <div className="relative">
              <pre className="p-4 bg-[#f8fafc] border border-[#dadce0] rounded-xl text-xs font-mono text-[#202124] whitespace-pre-wrap leading-relaxed max-h-[420px] overflow-y-auto">
                {generatedPrompt}
              </pre>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleCopyPrompt}
                className="h-9 px-4 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copiedPrompt ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copiedPrompt ? 'Prompt Copied!' : 'Copy Full Theme Prompt'}</span>
              </button>

              <button
                type="button"
                onClick={() => setSubTab('builder')}
                className="h-9 px-3.5 bg-white hover:bg-[#f8fafc] border border-[#dadce0] text-[#202124] rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <FileCode className="w-3.5 h-3.5 text-[#1a73e8]" />
                <span>Paste HTML into Theme Builder</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Right 5 Cols: Full Connector Dictionary */}
          <div className="lg:col-span-5 bg-white border border-[#e5e7eb] rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Palette className="w-4 h-4 text-[#1a73e8]" />
              <h3 className="text-base font-bold text-[#202124]">Supported Article Connectors</h3>
            </div>
            <p className="text-xs text-[#5f6368] leading-relaxed">
              Place any of these tokens anywhere inside your HTML theme. Every time you preview or export an article, the studio injects live article data cleanly into each slot.
            </p>
            <div className="divide-y divide-[#f1f3f4] border border-[#e5e7eb] rounded-xl overflow-hidden max-h-[500px] overflow-y-auto">
              {THEME_CONNECTORS.map((c) => (
                <div key={c.token} className="p-3 bg-white flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <code className="text-xs font-mono font-semibold text-[#1a73e8]">
                        {c.token}
                      </code>
                      {c.required && (
                        <span className="text-[10px] font-semibold text-[#c5221f]">Required</span>
                      )}
                    </div>
                    <p className="text-xs text-[#5f6368] mt-0.5">{c.description}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
