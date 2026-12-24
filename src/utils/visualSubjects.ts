/**
 * Deterministic, local visual subject extraction for an outlook/editorial article.
 * This is not evidence that an announced, rumored or future model exists.
 * The return value is an existing-world illustrative category, never a product SKU.
 */
const LOOKAHEAD=/\b(?:upcomin(?:g)?|future|forecast|outlook|rumou?rs?|anticipated|expected|yet to be announced|launch expectations?|next year|predictions?|roadmap|what (?:sources|research|evidence|we) (?:confirm|say|show|know)(?:s)?(?: about)?)\b/i;
function temporal(value:string):boolean{
 const year=new Date().getUTCFullYear();
 return LOOKAHEAD.test(value)||Array.from(value.matchAll(/\b(20\d{2})\b/g)).some(x=>Number(x[1])>year);
}
const WRAPPER=/\b(?:what (?:official )?(?:sources|research|evidence|we) (?:confirm|say|show|know)(?:s)?(?: about)?|what we know about|as of|an outlook|a closer look|in focus|what to expect|the complete guide|upcomin(?:g)?|future|forecast|outlook|rumou?red|rumou?rs?|anticipated|expected|launch expectations?|predictions?|roadmap|prospects?)\b/gi;
function clean(value:string):string{
 return value.toLowerCase().replace(/https?:\/\/\S+/g,' ').replace(WRAPPER,' ').replace(/\b20\d{2}\b/g,' ').replace(/[^\p{L}\p{N}\s-]/gu,' ').replace(/\s+/g,' ').trim();
}
const CATEGORIES:Array<{pattern:RegExp;label:string;exclude?:RegExp}>=[
 {pattern:/\b(?:adventure[- ](?:touring[- ]?)?(?:bike|motorbike|motorcycle)|adv[- ](?:bike|motorbike|motorcycle)|dual[- ](?:sport|purpose)[- ](?:bike|motorbike|motorcycle)|travel[- ]enduro)\b/i,label:'adventure motorcycle',exclude:/\b(?:bicycle|cycling|gravel bike|pedal|mountain bike|mtb)\b/i},
 {pattern:/\b(?:electric[- ](?:motorcycle|motorbike)|e[- ]motorcycle)\b/i,label:'electric motorcycle'},
 {pattern:/\b(?:electric[- ](?:bicycle|bike)|e[- ]bike)\b/i,label:'electric bicycle',exclude:/\b(?:motorcycle|motorbike)\b/i},
 {pattern:/\b(?:mountain[- ]bike|gravel[- ]bike|touring[- ]bicycle)\b/i,label:'touring bicycle'},
 {pattern:/\b(?:electric[- ](?:car|vehicle|suv)|battery[- ]electric[- ]vehicle)\b/i,label:'electric car'},
 {pattern:/\b(?:foldable|folding)\s+(?:smartphones?|phones?|handsets?)\b/i,label:'foldable smartphone'},
 {pattern:/\b(?:mirrorless|digital)\s+camera\b/i,label:'mirrorless camera'},
 {pattern:/\b(?:gaming|portable gaming)\s+laptop\b/i,label:'gaming laptop'},
 {pattern:/\b(?:noise[- ]cancell(?:ing|ation)|wireless)\s+headphones?\b/i,label:'wireless headphones'},
 {pattern:/\b(?:espresso|coffee)\s+machine\b/i,label:'espresso machine'},
 {pattern:/\b(?:solar panels?|photovoltaic panels?)\b/i,label:'solar panel'},
];
function category(value:string):string|undefined{
 const normalized=clean(value);
 return CATEGORIES.find(x=>x.pattern.test(normalized)&&!x.exclude?.test(normalized))?.label;
}
const ABSTRACT=/\b(?:what (?:official )?(?:manufacturers|sources|research|evidence) (?:confirm|say|show)|source(?:s)?|evidence|confirmed|timeline|availability|launch|market|pricing|price|rumou?r|forecasts?|outlook|expectations?|uncertaint(?:y|ies)|what to expect|what we know|overview|introduction|conclusion|buyers?|buying|whether to wait)\b/i;
/**
 * Only broaden outlook/forecast or source-framed editorial topics, and only
 * to an independently named concrete category. Never run on product slots.
 * An abstract related section may inherit the article category; a specific
 * option without a known visual category is left to exact/manual search.
 */
export interface VisualEvidenceSource{title:string;uri?:string}
function officialBrand(uri:unknown):'ktm'|'royal-enfield'|'bmw'|'triumph'|undefined{
 if(typeof uri!=='string')return;
 try{
  const u=new URL(uri);if(!/^https?:$/.test(u.protocol)||u.username||u.password)return;
  const h=u.hostname.toLowerCase();
  const host=(domain:string)=>h===domain||h.endsWith('.'+domain);
  if(host('ktm.com'))return 'ktm';
  if(host('royalenfield.com'))return 'royal-enfield';
  if(['bmw-motorrad.com','bmw-motorrad.in','bmw-motorrad.co.uk','bmwmotorcycles.com','bmw-motorrad.de'].some(host))return 'bmw';
  if(['triumphmotorcycles.com','triumphmotorcycles.in','triumphmotorcycles.co.uk'].some(host))return 'triumph';
 }catch{return;}
}
function evidenceText(source:VisualEvidenceSource):string{
 let path='';
 try{path=decodeURIComponent(new URL(source.uri||'').pathname).slice(0,400)}catch{}
 return ((typeof source.title==='string'?source.title.slice(0,300):'')+' '+path).replace(/[-_/]+/g,' ').replace(/\s+/g,' ').trim();
}
function titleCase(value:string){return value.toUpperCase();}
function namedModel(source:VisualEvidenceSource):string|undefined{
 const brand=officialBrand(source.uri),input=evidenceText(source);
 if(brand==='ktm'){
  const matches=Array.from(input.matchAll(/\b(\d{2,4})\s+(?:adventure|adv)\b(?:\s+(rally|[rsx])\b)?/gi));
  const model=matches.find(x=>x[2])||matches[0];
  if(model)return 'KTM '+model[1]+' Adventure'+(model[2]?' '+titleCase(model[2]):'');
 }else if(brand==='royal-enfield'){
  const matches=Array.from(input.matchAll(/\bhimalayan(?:\s+(4(?:11|50)))?\b/gi));
  const model=matches.find(x=>x[1])||matches[0];
  if(model)return 'Royal Enfield Himalayan'+(model[1]?' '+model[1]:'');
 }else if(brand==='bmw'){
  const model=input.match(/\b([frg])\s*(\d{3,4})\s*gs\b(?:\s+(adventure))?/i);
  if(model)return 'BMW '+titleCase(model[1])+' '+model[2]+' GS'+(model[3]?' Adventure':'');
 }else if(brand==='triumph'){
  const matches=Array.from(input.matchAll(/\btiger\s+(\d{3,4})\b(?:\s+(gt pro|rally pro|gt|rally|sport|explorer)\b)?/gi));
  const model=matches.find(x=>x[2])||matches[0];
  if(model)return 'Triumph Tiger '+model[1]+(model[2]?' '+model[2].replace(/\bgt\b/i,'GT').replace(/\b(pro|rally|sport|explorer)\b/gi,w=>w[0].toUpperCase()+w.slice(1).toLowerCase()):'');
 }
}
export function isNamedVisualIllustration(subject:string):boolean{
 return /^(?:KTM \d{2,4} Adventure(?: S| R| X| RALLY)?|Royal Enfield Himalayan(?: 411| 450)?|BMW [FRG] \d{3,4} GS(?: Adventure)?|Triumph Tiger \d{3,4}(?: GT Pro| Rally Pro| GT| Rally| Sport| Explorer)?)$/i.test(subject.trim());
}
/** Returns only model families explicitly named by readable manufacturer evidence. */
export function visualIllustrativeSubjects(subject:string,articleTitle:string,evidence:ReadonlyArray<VisualEvidenceSource>=[]):string[]{
 if(!temporal(subject)&&!temporal(articleTitle))return [];
 const direct=category(subject),inherited=category(articleTitle);
 const cleanSubject=clean(subject);
 const related=direct||((!cleanSubject||subject.trim()===articleTitle.trim()||ABSTRACT.test(subject))?inherited:undefined)||
  (inherited==='adventure motorcycle'&&/\b(?:adventure|motorcycle|motorbike|adv)\b/i.test(cleanSubject)&&!/\b(?:bicycle|cycling|pedal|gravel)\b/i.test(cleanSubject)?inherited:undefined);
 if(!related)return [];
 if(related==='adventure motorcycle'&&evidence.length){
   const models=[...new Set(evidence.slice(0,12).flatMap(x=>{const model=x&&namedModel(x);return model?[model]:[]}))];
   // All proposed models originate from captured manufacturer titles/paths.
   // Favor a model explicitly named in the actual section; do not manufacture a variant.
   const normalized=clean(subject);
   return models.sort((a,b)=>Number(normalized.includes(clean(b)))-Number(normalized.includes(clean(a))));
 }
 return [related];
}
export function visualIllustrativeSubject(subject:string,articleTitle:string,evidence:ReadonlyArray<VisualEvidenceSource>=[]):string|undefined{
 return visualIllustrativeSubjects(subject,articleTitle,evidence)[0];
}
