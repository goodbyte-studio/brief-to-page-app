/** Search variants are intentionally separate from editorial claims/date constraints. */
const stop = new Set(('a an the of for in at on to from me my how can should is are which what why tell write article blog post about want best top latest upcoming new recommended comparison compare review guide').split(' '));
export function normalizeDiscoveryTopic(value:string):string {
 return value.replace(/\badventrue\b|\badveture\b/gi,'adventure')
  .replace(/\badventure\s+bi(?:k|ke|kes)\b/gi,'adventure motorcycle')
  .replace(/\bmotor\s+bikes?\b/gi,'motorcycle').replace(/\s+/g,' ').trim();
}
export function compactDiscoveryQuery(value:string):string {
 const raw=normalizeDiscoveryTopic(value);
 const words=raw.match(/[\p{L}\p{N}]+/gu)||[];
 const kept=words.filter(w=>!stop.has(w.toLowerCase())&&!/^20\d{2}$/.test(w));
 return [...new Set(kept)].slice(0,7).join(' ')||raw.slice(0,110);
}
export function discoveryQueries(topic:string, planned:string[]=[]):string[] {
 const raw=normalizeDiscoveryTopic(topic), compact=compactDiscoveryQuery(raw);
 const future=Array.from(raw.matchAll(/\b20\d{2}\b/g)).some(m=>Number(m[0])>new Date().getFullYear());
 const phrases=[...(future?[compact+' launch announced',compact]:[]),...planned.map(normalizeDiscoveryTopic),raw,compact];
 return [...new Set(phrases.map(p=>p.trim().slice(0,110)).filter(Boolean))].slice(0,3);
}

/** Region- and subject-scoped primary catalogue leads. These are not facts or recommendations. */
export function primaryCatalogLeads(topic:string):Array<{title:string;url:string}>{
 const text=normalizeDiscoveryTopic(topic);
 // No catalogue assumptions for accessories, apparel, parts, or other markets.
 if(!/\bIndia\b|₹|\bINR\b/i.test(text)||!/\badventure\s+motorcycles?\b/i.test(text)||/\b(?:gear|helmets?|boots?|gloves?|jackets?|accessories|parts|tyres?|tires?)\b/i.test(text))return [];
 return [
  {title:'Royal Enfield India – Himalayan motorcycle',url:'https://www.royalenfield.com/in/en/himalayan/'},
  {title:'KTM India – Adventure motorcycle',url:'https://www.ktm.com/en-in/models/adventure/ktm-390-adventure-s'},
  {title:'BMW Motorrad India – Adventure motorcycle',url:'https://www.bmw-motorrad.in/en/models/adventure/f450gs.html'},
  {title:'Triumph India – Adventure motorcycle',url:'https://www.triumphmotorcycles.in/motorcycles/adventure/tiger-900/tiger-900-gt-pro'},
 ];
}
