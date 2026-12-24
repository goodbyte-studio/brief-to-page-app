import { ARCHETYPE_METADATA, inferArticleArchetype, type ArticleArchetype } from './articleArchetype';
import { BUILTIN_WRITING_SKILLS, type WritingSkill } from '../utils/writingSkills';
export type IntentSource = 'manual' | 'ai' | 'fallback';
export interface EditorialIntent {
 format: ArticleArchetype; styleId: string; styleLabel: string;
 formatSource: IntentSource; styleSource: IntentSource;
 originalTopic:string; workingTitle:string; titleSource:IntentSource; targetWords?:number; lengthSource?:IntentSource;
}
export const AUTOMATIC_STYLE_IDS = BUILTIN_WRITING_SKILLS.map(s=>s.id);
const formats=Object.keys(ARCHETYPE_METADATA) as ArticleArchetype[];
const isFormat=(x:unknown):x is ArticleArchetype=>typeof x==='string'&&formats.includes(x as ArticleArchetype);
const isStyle=(x:unknown):x is string=>typeof x==='string'&&AUTOMATIC_STYLE_IDS.includes(x);
export function fallbackStyle(topic:string, format:ArticleArchetype):string {
 const text=topic.toLowerCase();
 if(format==='product_roundup'||format==='single_review'||(format==='comparison'&&/\b(?:buy|price|headphones?|phone|laptop|camera|store|amazon|flipkart|product|model|review)\b/.test(text)))return 'affiliate_critic';
 if(/\b(?:technical|algorithm|protocol|programming|architecture|code|engineering|science|physics|mechanism)\b/.test(text))return 'technical_authority';
 if(/\b(?:my experience|personal story|storytelling|essay|reflection|memoir|journey)\b/.test(text))return 'conversational_essay';
 if(/\b(?:seo|search intent|featured snippet|ai overview|search engine)\b/.test(text))return 'seo_geo_ranker';
 return 'editorial_journalist';
}
export function parseIntentChoice(raw:unknown):{format?:ArticleArchetype;styleId?:string;workingTitle?:string;targetWords?:number;queries:string[]} {
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return {queries:[]};
 const value=raw as Record<string,unknown>;
 // Only known IDs and short search phrases are used; no status/claims or model-supplied prose are accepted.
 return {format:isFormat(value.format)?value.format:undefined,styleId:isStyle(value.styleId)?value.styleId:undefined,workingTitle:typeof value.workingTitle==='string'?value.workingTitle:undefined,targetWords:[700,1200,2200,3200].includes(Number(value.targetWords))?Number(value.targetWords):undefined,
 queries:Array.isArray(value.queries)?value.queries.filter((q):q is string=>typeof q==='string'&&q.trim().length>=3&&q.trim().length<=110&&!/[\r\n]/.test(q)).map(q=>q.trim()).slice(0,2):[]};
}
const cleanTitle=(s:string)=>s.replace(/\s+/g,' ').trim();
const ignored=new Set(['a','an','the','to','of','how','what','why','is','are','and','for','in','on','about','best','guide','write','article','please','me','with']);
const stem=(w:string)=>w.toLowerCase().replace(/ies$/,'y').replace(/s$/,'');
/** A proposed title is editorial framing only. Preserve all numeric, geographic, and relevant original terms. */
export function validatedWorkingTitle(topic:string, candidate:unknown):string|undefined {
 if(typeof candidate!=='string')return;
 const raw=cleanTitle(topic), title=cleanTitle(candidate);
 if(title.length<5||title.length>180||/https?:|[<>\r\n]/i.test(candidate))return;
 const numbers=(v:string):string[]=>Array.from(v.match(/\d+(?:[.,]\d+)*(?:%|[kKmM])?/g)||[]);
 const rawNumbers=numbers(raw), proposedNumbers=numbers(title);
 if(rawNumbers.some(x=>!proposedNumbers.includes(x))||proposedNumbers.some(x=>!rawNumbers.includes(x)))return;
 for(const sign of ['₹','$','€','£']) if(raw.includes(sign)!==title.includes(sign))return;
 const risky=/\b(?:tested|hands-on|guaranteed|proven|exclusive|shocking|secret|unbelievable|confirmed|official leak|viral)\b/gi;
 for(const claim of title.match(risky)||[])if(!raw.toLowerCase().includes(claim.toLowerCase()))return;
 const terms=(raw.toLowerCase().match(/[\p{L}\p{N}]+/gu)||[]).filter(w=>w.length>1&&!ignored.has(w)).map(stem);
 const proposed=(title.toLowerCase().match(/[\p{L}\p{N}]+/gu)||[]).map(stem);
 // Require topic terms (including places such as India and specific model names). Conservative fallback is better than losing constraints.
 if(terms.some(word=>!proposed.includes(word)))return;
 return title;
}
export function resolveEditorialIntent(topic:string, requestedFormat:unknown, requestedStyle:unknown, manualSkill?: WritingSkill|null, rawAi?:unknown, workingTitleOverride?:unknown):{intent:EditorialIntent;skill:WritingSkill;queries:string[]} {
 const ai=parseIntentChoice(rawAi);
 const forceFormat=isFormat(requestedFormat);
 const manualId=typeof requestedStyle==='string'&&requestedStyle!=='auto'?requestedStyle:'';
 const builtinManual=BUILTIN_WRITING_SKILLS.find(s=>s.id===manualId);
 const validatedManual= builtinManual || (manualId && manualSkill?.id===manualId && typeof manualSkill.name==='string'&&manualSkill.name.trim()&&typeof manualSkill.voiceAndCadence==='string'&&typeof manualSkill.structuralPlaybook==='string'&&typeof manualSkill.evidenceRules==='string'&&Array.isArray(manualSkill.bannedPhrases) ? manualSkill : undefined);
 const heuristic=inferArticleArchetype(topic);
 const conflictingCommercial=heuristic.includesProducts&&ai.format&&!['product_roundup','single_review','comparison'].includes(ai.format) || !heuristic.includesProducts&&heuristic.archetype==='howto_tutorial'&&ai.format==='product_roundup';
 const validAiFormat=conflictingCommercial?undefined:ai.format;
 const format=forceFormat?requestedFormat:validAiFormat||heuristic.archetype;
 const skill=validatedManual||BUILTIN_WRITING_SKILLS.find(s=>s.id===(ai.styleId||fallbackStyle(topic,format)))||BUILTIN_WRITING_SKILLS[0];
 const originalTopic=cleanTitle(topic);
 const manualTitle=typeof workingTitleOverride==='string' ? cleanTitle(workingTitleOverride).slice(0,180) : '';
 const aiTitle=validatedWorkingTitle(originalTopic,ai.workingTitle);
 const workingTitle=manualTitle||aiTitle||originalTopic;
 const targetWords=ai.targetWords||(/\b(?:in.depth|comprehensive|complete|detailed|deep dive)\b/i.test(topic)?2200:format==='single_review'||format==='news_analysis'?700:1200);
 return {intent:{format,styleId:skill.id,styleLabel:skill.name,formatSource:forceFormat?'manual':validAiFormat?'ai':'fallback',styleSource:validatedManual?'manual':ai.styleId?'ai':'fallback',originalTopic,workingTitle,titleSource:manualTitle?'manual':aiTitle?'ai':'fallback',targetWords,lengthSource:ai.targetWords?'ai':'fallback'},skill,queries:ai.queries};
}
