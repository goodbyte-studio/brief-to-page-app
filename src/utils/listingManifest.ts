import { assertNoPendingProjection } from './pendingArticleMedia';
import { resolveArticleAds,planAdPlacements } from './adLayout';
import type { ArticleData } from '../types';
import { articlePermalink, normalizedArticleDirectory } from './siteProfile';
import { slugify } from './markdown';
import { safeEditorialImageUrl } from './mediaRights';
export function listingManifest(article:ArticleData){
 assertNoPendingProjection(article);
 const slug=slugify(article.slug||article.title);const image=safeEditorialImageUrl(article.featuredImageUrl);const canonical=articlePermalink(article);
 return {schema:'brief-to-page-listing-v1',slug,filename:`${slug}.html`,directory:normalizedArticleDirectory(article.articleDirectory),title:article.title,summary:article.description,datePublished:article.date,dateModified:article.updatedAt,category:article.category,canonical:canonical||null,image:image?{url:image,alt:article.featuredImageAlt||'',storage:image.startsWith('data:')?'embedded':/^https?:/i.test(image)?'external':'relative',credit:article.featuredImageCredit||null}:null,seo:{title:article.title,description:article.description,canonical:canonical||null,previewOnly:true},adLayout:{contract:"brief-static-ad-v1",positions:resolveArticleAds(article)?Array.from(planAdPlacements(article).values()):[],configured:false},reviewRequired:Boolean(article.researchReview?.warning||article.pendingArticleMedia?.items.length||article.pendingSourceImage)};
}
