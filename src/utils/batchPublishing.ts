import type { ArticleData, ArticleTheme } from '../types';
import { composeSuppliedArticle, EMPTY_PUBLISHING_INPUT } from './publishingInput';
import { applySiteProfile } from './siteProfile';
import { generateArticleHtml } from './generators';
import JSZip from 'jszip';

export const MAX_BATCH_BYTES=2_000_000;
export const MAX_BATCH_ROWS=30;
const columns=['title','article','slug','description','author','category','primaryKeyword','secondaryKeywords','siteBase','references','researchNotes','affiliateDisclosure','imageDataUrl','imageAlt','imageCreator','imagePermission','imageSourceUrl','imageLicenseUrl','imageReviewed'] as const;
type Column=typeof columns[number];
export const BATCH_TEMPLATE=columns.join(',')+'\r\n';
export type BatchRow={key:string;line:number;title:string;article?:ArticleData;error?:string;reviewed:boolean};

/** Header-only, macro-free OOXML template. Fixed ASCII headers are literal text cells. */
export async function createBatchXlsxTemplate():Promise<Blob>{
 const z=new JSZip();
 const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
 const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
 const pkg='http://schemas.openxmlformats.org/package/2006/relationships';
 const declaration='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
 const put=(name:string,xml:string)=>z.file(name,declaration+xml,{createFolders:false});
 put('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>');
 put('_rels/.rels','<Relationships xmlns="'+pkg+'"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>');
 put('xl/workbook.xml','<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets><sheet name="Articles" sheetId="1" r:id="rId1"/></sheets></workbook>');
 put('xl/_rels/workbook.xml.rels','<Relationships xmlns="'+pkg+'"><Relationship Id="rId1" Type="'+rel+'/worksheet" Target="worksheets/sheet1.xml"/></Relationships>');
 const headers=columns.map((header,i)=>'<c r="'+String.fromCharCode(65+i)+'1" t="inlineStr"><is><t>'+header+'</t></is></c>').join('');
 put('xl/worksheets/sheet1.xml','<worksheet xmlns="'+ns+'"><sheetData><row r="1">'+headers+'</row></sheetData></worksheet>');
 return z.generateAsync({type:'blob',compression:'DEFLATE',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}

/** Strict quoted CSV, no spreadsheet formula evaluation or remote fetch. */
export function parseBatchCsv(text:string):string[][]{
 if(text.length>MAX_BATCH_BYTES||text.includes('\0'))throw Error('CSV is too large or contains invalid text.');
 text=text.replace(/^\uFEFF/,'');
 const rows:string[][]=[];let record:string[]=[],field='',quoted=false,closed=false;
 const endField=()=>{record.push(field);field='';closed=false;if(record.length>columns.length)throw Error('Too many CSV columns. Use the provided template.');};
 const endRow=()=>{endField();if(record.some(x=>x.trim()))rows.push(record);record=[];if(rows.length>MAX_BATCH_ROWS+1)throw Error('Import up to '+MAX_BATCH_ROWS+' article rows at a time.');};
 for(let i=0;i<text.length;i++){
  const ch=text[i];
  if(quoted){if(ch==='"'){if(text[i+1]==='"'){field+='"';i++;}else{quoted=false;closed=true;}}else field+=ch;continue;}
  if(ch===','){endField();continue;}
  if(ch==='\r'||ch==='\n'){if(ch==='\r'&&text[i+1]==='\n')i++;endRow();continue;}
  if(closed)throw Error('Unexpected text after a closing CSV quote.');
  if(ch==='"'){if(field)throw Error('Quote inside an unquoted CSV field.');quoted=true;}else field+=ch;
 }
 if(quoted)throw Error('Unclosed quoted CSV field.');
 if(record.length||field||closed)endRow();
 return rows;
}

export function composeBatch(text:string,theme:ArticleTheme,id:()=>string,now:string):BatchRow[]{
 const rows=parseBatchCsv(text);
 if(rows.length<2)throw Error('Add one or more article rows to the spreadsheet template.');
 const headers=rows[0].map(x=>x.trim());
 if(new Set(headers).size!==headers.length||headers.some(h=>!columns.includes(h as Column))||!headers.includes('title')||!headers.includes('article'))throw Error('Use unique template headers, including title and article.');
 const result=rows.slice(1).map((row,i):BatchRow=>{
  const key=id();const get=(c:Column)=>row[headers.indexOf(c)]||'';const title=get('title').trim()||'Row '+(i+2);
  try{
   if(row.length!==headers.length)throw Error('Column count does not match the header.');
   const bool=(c:Column)=>{const v=get(c).trim().toLowerCase();if(v&&!['true','false'].includes(v))throw Error(c+' must be true or false.');return v==='true';};
   const input={...EMPTY_PUBLISHING_INPUT, article:get('article'),title:get('title'),slug:get('slug'),description:get('description'),author:get('author'),category:get('category'),primaryKeyword:get('primaryKeyword'),secondaryKeywords:get('secondaryKeywords'),siteBase:get('siteBase'),references:get('references'),researchNotes:get('researchNotes'),affiliateDisclosure:bool('affiliateDisclosure'),images: get('imageDataUrl')?[{id:'image',dataUrl:get('imageDataUrl'),alt:get('imageAlt'),caption:'',creator:get('imageCreator'),permission:get('imagePermission'),sourceUrl:get('imageSourceUrl'),licenseUrl:get('imageLicenseUrl'),reviewed:bool('imageReviewed'),position:'hero' as const}]:[]};
   if(!input.images.length&&['imageAlt','imageCreator','imagePermission','imageSourceUrl','imageLicenseUrl','imageReviewed'].some(c=>get(c as Column).trim()))throw Error('Image metadata requires a locally supplied image data URL.');
   const supplied=composeSuppliedArticle(input,key,now);
   const article=applySiteProfile(supplied,theme);
   if(supplied.author)article.author=supplied.author;
   if(supplied.canonicalBase)article.canonicalBase=supplied.canonicalBase;
   return {key,line:i+2,title:article.title,article,reviewed:false};
  }catch(e){return {key,line:i+2,title,error:e instanceof Error?e.message:'Invalid row.',reviewed:false};}
 });
 const count=new Map<string,number>();
 for(const r of result)if(r.article)count.set(r.article.slug,(count.get(r.article.slug)||0)+1);
 return result.map(r=>r.article&&count.get(r.article.slug)!>1?{...r,article:undefined,error:'Duplicate slug in this file. Give each article a unique slug.'}:r);
}

export async function createBatchZip(articles:ArticleData[],theme:ArticleTheme):Promise<Blob>{
 const z=new JSZip();const seen=new Set<string>();
 if(!articles.length||articles.length>MAX_BATCH_ROWS)throw Error('Select reviewed articles.');
 for(const a of articles){if(!/^[a-z0-9-]+$/.test(a.slug)||seen.has(a.slug))throw Error('Duplicate or invalid page slug.');seen.add(a.slug);z.file(a.slug+'.html',generateArticleHtml({...a,standaloneCss:true},theme));}
 return z.generateAsync({type:'blob'});
}
