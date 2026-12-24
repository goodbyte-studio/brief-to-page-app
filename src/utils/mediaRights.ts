import type { MediaCredit } from '../types';
import { escapeHtml } from './markdown';
export function safeEditorialImageUrl(value?:string):string {
 const src=(value||'').trim();
 if(/^data:image\/(?:jpeg|png|gif|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(src))return src;
 if(/^\/(?!\/)[\w/.-]+$/.test(src)&&!src.includes('..'))return src;
 try { const u=new URL(src); return ['https:','http:'].includes(u.protocol)&&!u.username&&!u.password?u.href:''; }catch{return ''}
}
export function safeMediaSource(value?:string):string {
 try {const u=new URL(value||'');return u.protocol==='https:'&&!u.username&&!u.password?u.href:'';}catch{return ''}
}
export function createManualMediaCredit(author:string,permission:string,sourceUrl='',licenseUrl=''):MediaCredit {
 const source=safeMediaSource(sourceUrl), license=safeMediaSource(licenseUrl);
 if(sourceUrl.trim()&&!source)throw Error('Use a valid HTTPS source page.');
 if(licenseUrl.trim()&&!license)throw Error('Use a valid HTTPS license page.');
 if(!author.trim()||!permission.trim())throw Error('Enter the creator/source and the rights or permission you reviewed.');
 return {author:author.trim().slice(0,300),license:permission.trim().slice(0,300),sourceUrl:source,licenseUrl:license};
}
export function renderMediaCredit(credit?: MediaCredit):string{
 if(!credit||!credit.author?.trim()||!credit.license?.trim())return '';
 const source=safeMediaSource(credit.sourceUrl),license=safeMediaSource(credit.licenseUrl);
 // Authorized local files may not have a public source URL. Keep the credit text
 // without fabricating a link. Never render active/untrusted URL schemes.
 return '<span class="media-credit">Image: '+(source?'<a href="'+escapeHtml(source)+'" target="_blank" rel="noopener noreferrer">'+escapeHtml(credit.author)+'</a>':escapeHtml(credit.author))+' · '+(license?'<a href="'+escapeHtml(license)+'" target="_blank" rel="noopener noreferrer">'+escapeHtml(credit.license)+'</a>':escapeHtml(credit.license))+'</span>';
}
export function featuredImageFigure(article:{featuredImageUrl?:string;featuredImageAlt?:string;featuredImageCaption?:string;featuredImageCredit?:MediaCredit;title:string}):string{
 const src=safeEditorialImageUrl(article.featuredImageUrl);
 if(!src)return '';
 const credit=renderMediaCredit(article.featuredImageCredit);
 return '<figure class="article-figure article-featured-image"><img src="'+escapeHtml(src)+'" alt="'+escapeHtml(article.featuredImageAlt||article.title)+'" style="width:100%;height:auto;border-radius:8px;display:block;" referrerpolicy="no-referrer" decoding="async" />'+((credit||article.featuredImageCaption)?'<figcaption>'+(article.featuredImageCaption?escapeHtml(article.featuredImageCaption)+' ':'')+credit+'</figcaption>':'')+'</figure>';
}
