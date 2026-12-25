import {localPublicationReview} from '../utils/publicationExtras';
import { articlePermalink, normalizedArticleDirectory } from '../utils/siteProfile';
import { listingManifest } from '../utils/listingManifest';
import React, { useState, useEffect, useRef, useLayoutEffect } from 'react';
import {
  X,
  Download,
  Copy,
  Check,
  FileCode,
  CheckSquare,
  Square,
  ExternalLink,
  Archive,
  UploadCloud,
  Loader2,
  Server,
  FileText,
  AlertCircle,
  KeyRound,
  Palette,
} from 'lucide-react';
import { ArticleData, ArticleTheme } from '../types';
import {
  generateArticleHtml,
  generateIndexCardHtml,
  generateSitemapEntryXml,
  generateSchemaJson,
  generateUploadGuide,
  generateFoundForwardCss,
  generateHtaccess,
} from '../utils/generators';
import { slugify } from '../utils/markdown';
import { reviewDraft } from '../utils/articleQuality';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  article: ArticleData;
  activeTheme?: ArticleTheme;
  onDownloadStandaloneTool: () => void;
}

type Tab = 'found_forward' | 'direct_upload' | 'zip_bundle' | 'htaccess' | 'manual_snippets';

const FTP_STORAGE_KEY = 'found_forward_ftp_settings_v1';

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  onClose,
  article,
  activeTheme,
  onDownloadStandaloneTool,
}) => {
  const [activeTab, setActiveTab] = useState<Tab>('zip_bundle');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [isZipping, setIsZipping] = useState(false);
  const [checklist, setChecklist] = useState<{ [key: string]: boolean }>({});
  const [reviewConfirmed, setReviewConfirmed] = useState(false);

  const [ffReady,setFfReady]=useState(false);
  const [ffApproved,setFfApproved]=useState(false);
  const [ffReceipt,setFfReceipt]=useState('');
  const publicationVersion=useRef(0);
  const [ffBusy,setFfBusy]=useState(false);
  const [ffStatus,setFfStatus]=useState('');
  useLayoutEffect(()=>{publicationVersion.current++;setFfReady(false);setFfApproved(false);setFfReceipt('');setFfStatus('');setFfBusy(false);},[isOpen,article,activeTheme]);
  // FTP Upload state (password is kept strictly in memory, never saved to localStorage)
  const [ftpHost, setFtpHost] = useState('ftpupload.net');
  const [ftpPort, setFtpPort] = useState('21');
  const [ftpUser, setFtpUser] = useState('');
  const [ftpPassword, setFtpPassword] = useState('');
  const [rememberFtp, setRememberFtp] = useState(true);
  const [updateIndexCard, setUpdateIndexCard] = useState(true);
  const [updateSitemap, setUpdateSitemap] = useState(true);
  const [uploadCss, setUploadCss] = useState(true);

  const [ftpTesting, setFtpTesting] = useState(false);
  const [ftpUploading, setFtpUploading] = useState(false);
  const [ftpLogs, setFtpLogs] = useState<string[]>([]);
  const [uploadSuccessUrl, setUploadSuccessUrl] = useState<string | null>(null);
  const [ftpError, setFtpError] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  // Load saved non-sensitive FTP connection metadata (host, port, user only)
  useEffect(() => {
    try {
      const saved = localStorage.getItem(FTP_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.host) setFtpHost(parsed.host);
        if (parsed.port) setFtpPort(parsed.port);
        if (parsed.user) setFtpUser(parsed.user);
        // Strip any legacy stored password immediately
        if (parsed.password) {
          localStorage.setItem(
            FTP_STORAGE_KEY,
            JSON.stringify({
              host: parsed.host || 'ftpupload.net',
              port: parsed.port || '21',
              user: parsed.user || '',
            })
          );
        }
      }
    } catch {
      // Ignore malformed storage
    }
  }, []);

  useEffect(() => { setReviewConfirmed(false); }, [isOpen, article, ftpHost, ftpPort, ftpUser, updateIndexCard, updateSitemap, uploadCss]);

  if (!isOpen) return null;

  const slug = slugify(article.slug || article.title);
  const base = article.canonicalBase.replace(/\/$/, '');
  const url = articlePermalink(article)||'Website not configured';
  const editorialReview = reviewDraft(article);
  const readyChecks=localPublicationReview(article).checks;
  const supplied=article.publicationOrigin==='supplied';
  const reviewFlags = [...new Set([...editorialReview.issues, ...(supplied?[]:editorialReview.notes),...readyChecks.filter(c=>!c.ok&&(!supplied||c.label!=='Mobile preview')).map(c=>c.label+': '+c.detail)])];
  const manualNotes=supplied?[...new Set([...editorialReview.notes, 'Manually verify the claims and source support, then inspect the mobile preview. No length, FAQ or summary template is required.'])]:[];

  const articleHtml = generateArticleHtml(article, activeTheme);
  const standaloneHtml = generateArticleHtml({ ...article, standaloneCss: true }, activeTheme);
  const cardHtml = generateIndexCardHtml(article);
  const sitemapXml = generateSitemapEntryXml(article);
  const schemaJson = generateSchemaJson(article);
  const guideText = generateUploadGuide(article);
  const cssContent =
    activeTheme && activeTheme.customCss && activeTheme.id !== 'found-forward-classic'
      ? `${generateFoundForwardCss()}\n\n/* Active Theme: ${activeTheme.name} */\n${activeTheme.customCss}`
      : generateFoundForwardCss();
  const htaccessContent = generateHtaccess(article);

  const handleCopy = async (key: string, text: string) => {
    setExportError(null);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      setExportError('Clipboard access was denied by your browser. Please use Download instead.');
    }
  };

  const handleDownloadFile = (
    filename: string,
    content: string,
    mime: string = 'text/html;charset=utf-8'
  ) => {
    setExportError(null);
    const blob = new Blob([content], { type: mime });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(a.href);
  };

  const handleDownloadZip = async () => {
    setIsZipping(true);
    setExportError(null);
    try {
      const { default: JSZip } = await import('jszip');
      const zip = new JSZip();
      const folderName = `brief-to-page-${slug}`;
      const folder = zip.folder(folderName) || zip;

      folder.file(`${slug}.html`, standaloneHtml);
      folder.file(`${slug}-listing.json`, JSON.stringify(listingManifest(article),null,2));
      folder.file(`${slug}-card-snippet.html`, cardHtml);
      if(sitemapXml)folder.file(`${slug}-sitemap-entry.xml`, sitemapXml);
      folder.file(`${slug}-schema.json`, schemaJson);
      folder.file('UPLOAD-INSTRUCTIONS.txt', guideText);

      const blob = await zip.generateAsync({ type: 'blob' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `brief-to-page-${slug}-bundle.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(a.href);
    } catch (err: any) {
      setExportError(err?.message || 'Could not package ZIP bundle. Please try downloading individual files.');
    } finally {
      setIsZipping(false);
    }
  };

  const handleSaveFtpConnectionMeta = () => {
    if (rememberFtp) {
      try {
        localStorage.setItem(
          FTP_STORAGE_KEY,
          JSON.stringify({
            host: ftpHost,
            port: ftpPort,
            user: ftpUser,
          })
        );
      } catch {
        // Ignore storage quota errors
      }
    } else {
      localStorage.removeItem(FTP_STORAGE_KEY);
    }
  };

  const handleTestFtp = async () => {
    setFtpTesting(true);
    setFtpError(null);
    setFtpLogs([]);
    try {
      const res = await fetch('/api/ftp/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          host: ftpHost,
          port: ftpPort,
          user: ftpUser,
          password: ftpPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Connection failed');
      handleSaveFtpConnectionMeta();
      setFtpLogs(['FTP connection successful.', 'Verified htdocs directory access.']);
    } catch (err: any) {
      setFtpError(err.message);
    } finally {
      setFtpTesting(false);
    }
  };

  const handleDirectUpload = async () => {
    if (!reviewConfirmed) { setFtpError('Review the article and destination before publishing.'); return; }
    setFtpUploading(true);
    setFtpError(null);
    setUploadSuccessUrl(null);
    setFtpLogs(['Starting direct upload to InfinityFree...']);

    handleSaveFtpConnectionMeta();

    try {
      const res = await fetch('/api/ftp/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          host: ftpHost,
          port: ftpPort,
          user: ftpUser,
          password: ftpPassword,
          slug,
          articleHtml,
          cardSnippet: cardHtml,
          sitemapEntry: sitemapXml,
          blogCss: uploadCss ? cssContent : undefined,
          updateIndexCard,
          updateSitemap,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (data.logs) setFtpLogs(data.logs);
        throw new Error(data.error || 'Direct upload failed.');
      }

      setFtpLogs(data.logs || ['Upload complete!']);
      setUploadSuccessUrl(data.liveUrl || url);
    } catch (err: any) {
      setFtpError(err.message);
    } finally {
      setFtpUploading(false);
    }
  };

  const isFoundForward=normalizedArticleDirectory(article.articleDirectory)==='blog'&&/^https:\/\/[^/]+$/.test(base)&&Boolean(activeTheme?.siteBaseUrl&&activeTheme.siteBaseUrl.replace(/\/$/,'')===base);
  const publishFF=async(operation:'check'|'publish')=>{
    if(!isFoundForward||ffBusy||(operation==='publish'&&(!ffReady||!ffApproved||!ffReceipt)))return;
    const version=++publicationVersion.current;
    setFfBusy(true);setFfStatus('Checking verified destination…');
    const receipt=ffReceipt;setFfReady(false);setFfApproved(false);setFfReceipt('');
    try{
      const html=generateArticleHtml({...article,standaloneCss:true,floatingAffiliateBar:false},activeTheme);
      const res=await fetch('/api/found-forward/publish',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
        schema:'brief-found-forward-v1',draftId:article.id,themeId:activeTheme?.id,site:base,operation,confirmed:operation==='publish'&&ffApproved,receipt,slug,canonical:url,html,title:article.title,description:article.description,
        category:article.category,author:article.author,date:article.date,readTime:article.readTime,tags:article.tags||[]})});
      const data=await res.json();if(version!==publicationVersion.current)return;if(!res.ok||!data.ok)throw Error(data.error||'Website publisher unavailable.');
      if(operation==='check'&&typeof data.receipt!=='string')throw Error('No verified review receipt.');
      setFfReceipt(operation==='check'?data.receipt:'');setFfReady(operation==='check');setFfStatus(operation==='check'?'Available. Review the article then click Publish.':'Published: '+data.canonical);
    }catch(err){if(version===publicationVersion.current){setFfReady(false);setFfStatus(err instanceof Error?err.message:'Website publisher unavailable.');}}
    finally{if(version===publicationVersion.current)setFfBusy(false);}
  };
  const toggleCheck = (id: string) => {
    setChecklist((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#202124]/50 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="publish-modal-title"
    >
      <div className="bg-white border border-[#e5e7eb] rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col shadow-xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-[#f8fafc] border-b border-[#e5e7eb] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#e8f0fe] text-[#1a73e8] flex items-center justify-center shrink-0">
              <UploadCloud className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 id="publish-modal-title" className="text-base font-semibold text-[#202124]">
                Publish &amp; Export
              </h3>
              <div className="flex items-center gap-2 text-xs text-[#5f6368] mt-0.5 flex-wrap">
                <span className="truncate">Target: {base}</span>
                {activeTheme && (
                  <>
                    <span className="text-[#dadce0]">·</span>
                    <span className="inline-flex items-center gap-1 text-[#1a73e8] font-medium">
                      <Palette className="w-3 h-3" />
                      {activeTheme.name}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close publish dialog"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#5f6368] hover:text-[#202124] hover:bg-[#f1f3f4] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 sm:px-6 py-3 border-b border-[#e5e7eb] bg-white shrink-0">
          <details open={reviewFlags.length>0||manualNotes.length>0} className="text-xs">
            <summary className="flex items-center gap-2 cursor-pointer select-none font-semibold text-[#202124]">
              {reviewFlags.length ? <AlertCircle className="w-4 h-4 text-[#b06000]" /> : <Check className="w-4 h-4 text-[#137333]" />}
              <span>Publication review</span>
              <span className={reviewFlags.length ? "text-[#b06000] font-medium" : "text-[#137333] font-medium"}>{reviewFlags.length ? reviewFlags.length + " automated check(s) to review" : "No automated issues found"}</span>
            </summary>
            <p className="mt-2 text-[#5f6368] break-all">Planned article URL: <span className="font-mono">{url}</span></p>
            <p className="mt-1 text-[#5f6368]">{editorialReview.wordCount.toLocaleString()} words · {article.sections.length} blocks. This is an editorial checklist, not Search or AdSense approval. You can download an unfinished draft; review these flags before publishing.</p>
            {reviewFlags.length > 0 && <ul className="list-disc ml-4 mt-2 space-y-1 text-[#3c4043] max-h-32 overflow-y-auto">
              {reviewFlags.map((flag, i) => <li key={i}>{flag}</li>)}
            </ul>}
            {!!manualNotes.length&&<div className="mt-2 text-[#5f6368]"><strong>Manual editorial checks (not automated blockers)</strong><ul className="list-disc ml-4 mt-1 space-y-1 max-h-24 overflow-y-auto">{manualNotes.map((note,i)=><li key={i}>{note}</li>)}</ul></div>}
          </details>
        </div>
        {/* Tab switcher */}
        <div className="px-6 pt-2 border-b border-[#e5e7eb] bg-white flex gap-1 overflow-x-auto no-scrollbar text-xs">
          {[
            { id: 'found_forward' as Tab,label:'Website publisher',icon:UploadCloud },
            { id: 'zip_bundle' as Tab, label: 'Complete Bundle (.zip)', icon: Archive },
            { id: 'manual_snippets' as Tab, label: 'Snippets & Checklist', icon: FileCode },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`pb-2.5 pt-1.5 px-3 font-medium border-b-2 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'border-[#1a73e8] text-[#1a73e8] font-semibold'
                    : 'border-transparent text-[#5f6368] hover:text-[#202124]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 text-xs">
          {exportError && (
            <div className="p-3 bg-[#fce8e6] border border-[#f5c2c0] text-[#c5221f] rounded-xl flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{exportError}</span>
              </div>
              <button
                type="button"
                onClick={() => setExportError(null)}
                className="p-1 hover:bg-white/60 rounded-lg cursor-pointer"
                aria-label="Dismiss export error"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          {activeTab==='found_forward'&&<div className="space-y-4">
            <h4 className="font-semibold text-base">Publish to selected website</h4>
            <p>Fixed destination: {isFoundForward?url:'Choose a saved website profile with an HTTPS origin and blog directory.'}</p>
            <p>Uses the separately installed compatible private HTTPS publisher at the exact saved origin. No FTP password in this browser. ZIP export stays available if the host blocks automation.</p>
            <button disabled={!isFoundForward||ffBusy} onClick={()=>publishFF('check')} className="border rounded px-3 py-2 disabled:opacity-40">Check destination &amp; slug</button>
            <label className="flex gap-2"><input type="checkbox" disabled={!ffReady||ffBusy} checked={ffApproved} onChange={e=>setFfApproved(e.target.checked)}/>I reviewed the exact article, links, rights and destination, and approve publishing it.</label>
            <button disabled={!ffReady||!ffApproved||ffBusy} onClick={()=>publishFF('publish')} className="bg-[#173a36] text-white rounded px-3 py-2 disabled:opacity-40">Publish to website</button>
            <p role="status">{ffStatus}</p>
          </div>}
          {/* TAB 1: DIRECT FTP UPLOAD */}
          {activeTab === 'direct_upload' && (
            <div className="space-y-4">
              <div className="p-3.5 bg-[#f8fafc] border border-[#e5e7eb] rounded-xl text-[#5f6368] flex items-start gap-2.5">
                <Server className="w-4 h-4 text-[#1a73e8] shrink-0 mt-0.5" />
                <div className="leading-relaxed">
                  <strong className="text-[#202124] block mb-0.5">
                    Direct InfinityFree FTP Deployment
                  </strong>
                  Uploads <code className="font-mono text-[#202124]">{slug}.html</code> into{' '}
                  <code className="font-mono text-[#202124]">htdocs/blog/</code> and optionally
                  updates your index card and sitemap. Your FTP password is never saved in browser
                  storage.
                </div>
              </div>

              {ftpError && (
                <div className="p-3.5 bg-[#fce8e6] border border-[#f5c2c0] text-[#c5221f] rounded-xl flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <strong className="block">Upload Error</strong>
                    <span>{ftpError}</span>
                  </div>
                </div>
              )}

              {uploadSuccessUrl && (
                <div className="p-4 bg-[#e6f4ea] border border-[#ceead6] text-[#137333] rounded-xl flex items-start gap-3">
                  <Check className="w-5 h-5 shrink-0 mt-0.5" />
                  <div className="space-y-1.5">
                    <p className="font-semibold text-sm">Published successfully</p>
                    <p className="text-xs">
                      Article uploaded, card snippet added to <code>blog/index.html</code>, and
                      sitemap updated.
                    </p>
                    <a
                      href={uploadSuccessUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 font-semibold text-xs text-[#137333] bg-white px-3 py-1.5 rounded-lg border border-[#ceead6] hover:bg-[#f8fafc]"
                    >
                      <span>Open Live Article</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#f8fafc] p-4 border border-[#e5e7eb] rounded-xl">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-[#3c4043] mb-1">
                    FTP Host
                  </label>
                  <input
                    type="text"
                    value={ftpHost}
                    onChange={(e) => setFtpHost(e.target.value)}
                    placeholder="ftpupload.net"
                    className="w-full h-9 px-3 text-xs font-mono bg-white border border-[#dadce0] rounded-lg focus:outline-none focus:border-[#1a73e8]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#3c4043] mb-1">
                    Port
                  </label>
                  <input
                    type="text"
                    value={ftpPort}
                    onChange={(e) => setFtpPort(e.target.value)}
                    placeholder="21"
                    className="w-full h-9 px-3 text-xs font-mono bg-white border border-[#dadce0] rounded-lg focus:outline-none focus:border-[#1a73e8]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#3c4043] mb-1">
                    FTP Username
                  </label>
                  <input
                    type="text"
                    value={ftpUser}
                    onChange={(e) => setFtpUser(e.target.value)}
                    placeholder="e.g. if0_12345678"
                    className="w-full h-9 px-3 text-xs font-mono bg-white border border-[#dadce0] rounded-lg focus:outline-none focus:border-[#1a73e8]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-[#3c4043] mb-1">
                    FTP Password (session only)
                  </label>
                  <input
                    type="password"
                    value={ftpPassword}
                    onChange={(e) => setFtpPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full h-9 px-3 text-xs font-mono bg-white border border-[#dadce0] rounded-lg focus:outline-none focus:border-[#1a73e8]"
                  />
                </div>

                <div className="sm:col-span-3 pt-2.5 border-t border-[#e5e7eb] flex flex-wrap gap-x-5 gap-y-2 text-xs text-[#3c4043]">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={updateIndexCard}
                      onChange={(e) => setUpdateIndexCard(e.target.checked)}
                      className="rounded accent-[#1a73e8]"
                    />
                    <span>Update <code>blog/index.html</code></span>
                  </label>

                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={updateSitemap}
                      onChange={(e) => setUpdateSitemap(e.target.checked)}
                      className="rounded accent-[#1a73e8]"
                    />
                    <span>Update <code>sitemap.xml</code></span>
                  </label>

                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={uploadCss}
                      onChange={(e) => setUploadCss(e.target.checked)}
                      className="rounded accent-[#1a73e8]"
                    />
                    <span>Upload <code>blog.css</code></span>
                  </label>

                  <label className="flex items-center gap-1.5 cursor-pointer text-[#5f6368]">
                    <input
                      type="checkbox"
                      checked={rememberFtp}
                      onChange={(e) => setRememberFtp(e.target.checked)}
                      className="rounded accent-[#1a73e8]"
                    />
                    <span>Remember host &amp; username</span>
                  </label>
                </div>
              </div>

              <label className="flex items-start gap-2.5 p-3 bg-[#fff8e1] border border-[#f9e0a0] rounded-lg text-xs text-[#795000] cursor-pointer">
                <input type="checkbox" checked={reviewConfirmed} onChange={e => setReviewConfirmed(e.target.checked)} className="mt-0.5 accent-[#1a73e8] shrink-0" />
                <span>I reviewed this article, its sources and the destination. I understand this will upload files and may update existing live pages.</span>
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleTestFtp}
                  disabled={ftpTesting || !ftpUser || !ftpPassword}
                  className="h-10 px-4 bg-white hover:bg-[#f8fafc] text-[#3c4043] border border-[#dadce0] rounded-lg font-medium text-xs flex items-center gap-1.5 disabled:opacity-50 cursor-pointer transition-colors"
                >
                  {ftpTesting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <KeyRound className="w-3.5 h-3.5 text-[#5f6368]" />
                  )}
                  <span>Test Connection</span>
                </button>

                <button
                  type="button"
                  onClick={handleDirectUpload}
                  disabled={ftpUploading || !ftpUser || !ftpPassword || !reviewConfirmed}
                  className="flex-1 h-10 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-lg font-semibold text-xs flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {ftpUploading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <UploadCloud className="w-4 h-4" />
                  )}
                  <span>{ftpUploading ? 'Uploading...' : 'Upload & Publish'}</span>
                </button>
              </div>

              {ftpLogs.length > 0 && (
                <div className="bg-[#1e293b] text-[#e2e8f0] p-3.5 rounded-xl font-mono text-[11px] space-y-1">
                  {ftpLogs.map((log, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <span className="text-[#81c995]">&gt;</span>
                      <span>{log}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: ZIP PACKAGE */}
          {activeTab === 'zip_bundle' && (
            <div className="space-y-4">
              <div className="p-4 bg-[#f8fafc] border border-[#e5e7eb] rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <Archive className="w-4 h-4 text-[#1a73e8]" />
                    <span className="font-semibold text-sm text-[#202124]">
                      Complete Publishing Bundle (.zip)
                    </span>
                  </div>
                  <p className="text-xs text-[#5f6368] max-w-lg leading-relaxed">
                    Includes standalone <code className="font-mono text-[#202124]">{slug}.html</code>, listing manifest, index card, structured data and optional sitemap entry. Export only; no upload. Place article in <code>{normalizedArticleDirectory(article.articleDirectory)||'/'}</code>.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadZip}
                  disabled={isZipping}
                  className="shrink-0 h-10 px-4 bg-[#1a73e8] hover:bg-[#1557b0] text-white font-semibold text-xs rounded-lg transition-colors flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>{isZipping ? 'Packaging...' : 'Download Bundle (.zip)'}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 bg-white border border-[#e5e7eb] rounded-xl flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-xs text-[#202124] font-mono truncate">
                      {slug}.html
                    </p>
                    <p className="text-[11px] text-[#5f6368]">Standalone themed HTML page</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDownloadFile(`${slug}.html`, standaloneHtml)}
                    className="h-8 px-2.5 text-xs font-medium text-[#1a73e8] hover:bg-[#e8f0fe] rounded-lg transition-colors cursor-pointer flex items-center gap-1 shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Save</span>
                  </button>
                </div>

                <div className="p-3.5 bg-white border border-[#e5e7eb] rounded-xl flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-xs text-[#202124]">Listing manifest (JSON)</p>
                    <p className="text-[11px] text-[#5f6368]">Future index integration; title, description, image, date, URL</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDownloadFile(`${slug}-listing.json`, JSON.stringify(listingManifest(article),null,2),'application/json;charset=utf-8')}
                    className="h-8 px-2.5 text-xs font-medium text-[#1a73e8] hover:bg-[#e8f0fe] rounded-lg transition-colors cursor-pointer flex items-center gap-1 shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Save</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: APACHE .HTACCESS */}
          {activeTab === 'htaccess' && (
            <div className="space-y-4">
              <div className="p-4 bg-[#f8fafc] border border-[#e5e7eb] rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h4 className="font-semibold text-[#202124] text-sm">
                    Apache .htaccess Configuration
                  </h4>
                  <p className="text-xs text-[#5f6368] mt-0.5">
                    Clean URLs without <code>.html</code>, HTTPS redirect, GZIP compression &amp;
                    browser caching.
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCopy('htaccess', htaccessContent)}
                    className="h-8 px-3 bg-white hover:bg-[#f1f3f4] border border-[#dadce0] text-[#3c4043] text-xs font-medium rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    {copiedKey === 'htaccess' ? (
                      <Check className="w-3.5 h-3.5 text-[#137333]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedKey === 'htaccess' ? 'Copied' : 'Copy'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      handleDownloadFile('.htaccess', htaccessContent, 'text/plain;charset=utf-8')
                    }
                    className="h-8 px-3 bg-[#1a73e8] hover:bg-[#1557b0] text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download</span>
                  </button>
                </div>
              </div>

              <div className="bg-[#1e293b] text-[#e2e8f0] rounded-xl overflow-hidden flex flex-col font-mono text-xs">
                <div className="bg-[#0f172a] px-4 py-2 border-b border-[#334155] flex items-center justify-between text-[#94a3b8] text-[11px]">
                  <span>htdocs/.htaccess</span>
                  <span className="tabular-nums">{htaccessContent.length} bytes</span>
                </div>
                <pre className="p-4 overflow-auto max-h-[300px] leading-relaxed select-all">
                  {htaccessContent}
                </pre>
              </div>
            </div>
          )}

          {/* TAB 4: MANUAL SNIPPETS & CHECKLIST */}
          {activeTab === 'manual_snippets' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 bg-[#f8fafc] border border-[#e5e7eb] rounded-xl flex items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-xs text-[#202124]">Sitemap XML Entry</p>
                    <p className="text-[11px] text-[#5f6368]">Paste before &lt;/urlset&gt;</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy('sitemap', sitemapXml)}
                    className="h-8 px-2.5 text-xs font-medium text-[#3c4043] hover:bg-white border border-transparent hover:border-[#dadce0] rounded-lg flex items-center gap-1 cursor-pointer"
                  >
                    {copiedKey === 'sitemap' ? (
                      <Check className="w-3.5 h-3.5 text-[#137333]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedKey === 'sitemap' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>

                <div className="p-3.5 bg-[#f8fafc] border border-[#e5e7eb] rounded-xl flex items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-xs text-[#202124] font-mono">blog.css</p>
                    <p className="text-[11px] text-[#5f6368]">Active theme stylesheet</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy('css', cssContent)}
                    className="h-8 px-2.5 text-xs font-medium text-[#3c4043] hover:bg-white border border-transparent hover:border-[#dadce0] rounded-lg flex items-center gap-1 cursor-pointer"
                  >
                    {copiedKey === 'css' ? (
                      <Check className="w-3.5 h-3.5 text-[#137333]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedKey === 'css' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>

              <div className="bg-white border border-[#e5e7eb] p-4 rounded-xl space-y-2">
                <p className="font-semibold uppercase tracking-wider text-[#5f6368] text-[11px]">
                  Manual Deployment Checklist
                </p>
                {[
                  {
                    id: 's1',
                    label: `1. Upload ${slug}.html to htdocs/blog/ via File Manager or FTP.`,
                  },
                  {
                    id: 's2',
                    label: '2. Paste the post card snippet inside blog/index.html.',
                  },
                  {
                    id: 's3',
                    label: '3. Append the sitemap entry to htdocs/sitemap.xml.',
                  },
                ].map((step) => (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => toggleCheck(step.id)}
                    className="w-full text-left flex items-start gap-2.5 cursor-pointer p-2 rounded-lg hover:bg-[#f8fafc] transition-colors"
                  >
                    {checklist[step.id] ? (
                      <CheckSquare className="w-4 h-4 text-[#137333] shrink-0 mt-0.5" />
                    ) : (
                      <Square className="w-4 h-4 text-[#5f6368] shrink-0 mt-0.5" />
                    )}
                    <span
                      className={
                        checklist[step.id] ? 'line-through text-[#80868b]' : 'text-[#202124]'
                      }
                    >
                      {step.label}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Standalone Offline Tool Footer */}
          <div className="pt-3 border-t border-[#e5e7eb] flex items-center justify-between text-xs text-[#5f6368]">
            <span>Need an offline single-file publisher?</span>
            <button
              type="button"
              onClick={onDownloadStandaloneTool}
              className="text-[#1a73e8] hover:underline font-medium cursor-pointer"
            >
              Download Standalone .html Tool
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

