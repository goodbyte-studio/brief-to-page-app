import { resolveArticleAds } from "./adLayout";
import { slugify } from './markdown';
import type { ArticleData, ArticleTheme } from '../types';
export function normalizedSiteBase(value?:string):string {
 try {const u=new URL((value||'').trim());if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||!u.hostname.includes('.')||u.hostname.endsWith('.local'))return '';return (u.origin+u.pathname).replace(/\/$/,'');}catch{return ''}
}
export function normalizedArticleDirectory(value?:string):string {
 const dir=(value??'blog').trim().replace(/^\/+|\/+$/g,'');
 return /^(?:[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*)?$/.test(dir)?dir:'blog';
}
export function articlePermalink(article:Pick<ArticleData,'canonicalBase'|'slug'|'title'|'articleDirectory'>):string {
 const base=normalizedSiteBase(article.canonicalBase); if(!base)return '';
 const dir=normalizedArticleDirectory(article.articleDirectory),slug=slugify(article.slug||article.title);return slug?`${base}/${dir?dir+'/':''}${slug}.html`:'';
}
export function applySiteProfile(article:ArticleData, theme:ArticleTheme):ArticleData{
 const base=normalizedSiteBase(theme.siteBaseUrl);
 return {...article,themeId:theme.id,adSlotsOverride:article.adSlotsOverride??(article.reserveAdSlots===undefined?"inherit":article.reserveAdSlots?"on":"off"),reserveAdSlots:resolveArticleAds(article,theme),...(theme.siteArticleDirectory!==undefined?{articleDirectory:normalizedArticleDirectory(theme.siteArticleDirectory)}:{}),...(base?{canonicalBase:base}:{}),...(theme.siteName?.trim()?{heroLabel:theme.siteName.trim()}:{}),...(theme.siteAuthor?.trim()?{author:theme.siteAuthor.trim()}: {})};
}
