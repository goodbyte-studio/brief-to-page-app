// Ordinary single-sheet XLSX workbooks only. No executable or remote resources.
import {MAX_BATCH_BYTES,MAX_BATCH_ROWS} from './batchPublishing';

const LIMIT=8_000_000;
const fail=(reason:string):never=>{throw Error(reason+' Use the CSV UTF-8 template for unsupported workbooks.');};
const utf8=new TextDecoder('utf-8',{fatal:true});
type Entry={name:string;method:number;start:number;packed:number;size:number;offset:number;end:number;crc:number};

function zipEntries(bytes:Uint8Array):Map<string,Entry>{
 if(bytes.length>MAX_BATCH_BYTES||bytes.length<22)fail('XLSX must be at most 2 MB.');
 const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const u16=(i:number)=>d.getUint16(i,true),u32=(i:number)=>d.getUint32(i,true);
 // Strict EOCD; no appended payload, ZIP64, split disks or archive comments.
 const end=bytes.length-22;
 if(u32(end)!==0x06054b50||u16(end+4)||u16(end+6)||u16(end+20))fail('Unsupported XLSX ZIP structure.');
 const count=u16(end+10),start=u32(end+16),length=u32(end+12);
 if(!count||count>64||u16(end+8)!==count||start+length!==end)fail('Invalid XLSX directory.');
 const entries=new Map<string,Entry>();let cursor=start,total=0;
 for(let i=0;i<count;i++){
  if(cursor+46>end||u32(cursor)!==0x02014b50)fail('Invalid XLSX directory entry.');
  const flags=u16(cursor+8),method=u16(cursor+10),packed=u32(cursor+20),size=u32(cursor+24);
  const n=u16(cursor+28),extra=u16(cursor+30),comment=u16(cursor+32),offset=u32(cursor+42);
  if(flags&~0x806||![0,8].includes(method)||extra||comment||u16(cursor+34)||!n||n>180||cursor+46+n>end)fail('Unsupported ZIP entry.');
  const name=utf8.decode(bytes.subarray(cursor+46,cursor+46+n));
  if(!/^[A-Za-z0-9_./\[\]-]+$/.test(name)||name.startsWith('/')||name.split('/').some(p=>!p||p==='.'||p==='..')||entries.has(name.toLowerCase()))fail('Unsafe or duplicate XLSX entry.');
  if(!/^(?:\[Content_Types\]\.xml|_rels\/\.rels|docProps\/[A-Za-z0-9_-]+\.xml|xl\/(?:workbook\.xml|sharedStrings\.xml|styles\.xml|theme\/theme[0-9]+\.xml|_rels\/workbook\.xml\.rels|worksheets\/sheet[0-9]+\.xml))$/.test(name))fail('Unsupported workbook parts (macros, embedded objects and external links are not allowed).');
  total+=size;if(size>LIMIT||total>LIMIT||packed>MAX_BATCH_BYTES||(method===0&&packed!==size))fail('Expanded XLSX exceeds safe size limits.');
  if(offset+30>start||u32(offset)!==0x04034b50||u16(offset+6)!==flags||u16(offset+8)!==method||u32(offset+14)!==u32(cursor+16)||u32(offset+18)!==packed||u32(offset+22)!==size||u16(offset+26)!==n||u16(offset+28))fail('Local ZIP header does not match directory.');
  const data=offset+30+n;if(data+packed>start||utf8.decode(bytes.subarray(offset+30,data))!==name)fail('Invalid local XLSX entry.');
  entries.set(name.toLowerCase(),{name,method,start:data,packed,size,offset,end:data+packed,crc:u32(cursor+16)});cursor+=46+n;
 }
 if(cursor!==end)fail('Invalid XLSX directory length.');
 let pos=0;for(const e of [...entries.values()].sort((a,b)=>a.offset-b.offset)){if(e.offset!==pos)fail('Overlapping or hidden XLSX ZIP entries.');pos=e.end;}if(pos!==start)fail('Unexpected XLSX ZIP payload.');
 return entries;
}

function checkedText(bytes:Uint8Array,e:Entry):string{
 let crc=-1;for(const b of bytes){crc^=b;for(let k=0;k<8;k++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
 if((~crc>>>0)!==e.crc)fail("XLSX entry checksum mismatch.");return utf8.decode(bytes);
}

async function inflate(bytes:Uint8Array,e:Entry):Promise<string>{
 const packed=bytes.slice(e.start,e.start+e.packed);
 if(e.method===0)return checkedText(packed,e);
 // Bound actual emitted bytes, not just attacker-controlled directory sizes.
 const reader=new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
 const out=new Uint8Array(e.size);let offset=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;if(offset+value.length>out.length)fail('Expanded XLSX does not match declared size.');out.set(value,offset);offset+=value.length;}}finally{await reader.cancel().catch(()=>{});}
 if(offset!==out.length)fail('Truncated XLSX entry.');return checkedText(out,e);
}
const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
function xml(s:string,root:string,namespace:string):Document{
 if(/<!DOCTYPE|<!ENTITY/i.test(s))fail('XML declarations of entities are not supported.');
 const doc=new DOMParser().parseFromString(s,'application/xml');
 if(doc.documentElement.localName!==root||doc.documentElement.namespaceURI!==namespace||doc.getElementsByTagName('parsererror').length)fail('Invalid workbook XML.');
 return doc;
}
const kids=(e:Element,name:string)=>Array.from(e.children).filter(c=>c.localName===name&&c.namespaceURI===ns);
const displayText=(e:Element)=>Array.from(e.getElementsByTagNameNS(ns,'t')).map(t=>t.textContent||'').join('');

export async function xlsxToBatchCsv(buffer:ArrayBuffer):Promise<string>{
 const bytes=new Uint8Array(buffer),entries=zipEntries(bytes);
 const read=async(name:string)=>{const e=entries.get(name.toLowerCase());if(!e)fail('Missing workbook part '+name+'.');return inflate(bytes,e!);};
 const relNs='http://schemas.openxmlformats.org/package/2006/relationships';
 for(const e of entries.values())if(e.name.endsWith('.rels')){
  const doc=xml(await read(e.name),'Relationships',relNs);
  for(const r of Array.from(doc.documentElement.children)){
   if(r.getAttribute('TargetMode')||!r.getAttribute('Type')?.startsWith('http://schemas.openxmlformats.org/')||!/^\/?[A-Za-z0-9_./-]+$/.test(r.getAttribute('Target')||'')||r.getAttribute('Target')?.split('/').includes('..'))fail('External or unsupported workbook relationships.');
  }
 }
 const types=await read('[Content_Types].xml');
 if(/macroEnabled|vbaProject|externalLink|oleObject/i.test(types))fail('Macro or external workbook content is not supported.');
 const book=xml(await read('xl/workbook.xml'),'workbook',ns),sheets=Array.from(book.getElementsByTagNameNS(ns,'sheet'));
 if(sheets.length!==1||sheets[0].getAttribute('state')==='hidden'||sheets[0].getAttribute('state')==='veryHidden')fail('Use a workbook with one visible worksheet.');
 const rels=xml(await read('xl/_rels/workbook.xml.rels'),'Relationships',relNs);
 const rid=sheets[0].getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id');
 const matches=Array.from(rels.documentElement.children).filter(r=>r.getAttribute('Id')===rid&&r.getAttribute('Type')?.endsWith('/worksheet'));
 if(!rid||matches.length!==1)fail('Invalid worksheet relationship.');
 const target=matches[0].getAttribute('Target')||'';
 const path=target.startsWith('/')?target.slice(1):'xl/'+target;
 if(!/^xl\/worksheets\/sheet[0-9]+\.xml$/.test(path)||[...entries.values()].filter(e=>/^xl\/worksheets\//.test(e.name)).length!==1)fail('Use a single ordinary worksheet.');
 const shared=entries.has('xl/sharedstrings.xml')?Array.from(xml(await read('xl/sharedStrings.xml'),'sst',ns).getElementsByTagNameNS(ns,'si')).map(displayText):[];
 if(shared.length>1000)fail('Too many shared strings.');
 const sheet=xml(await read(path),'worksheet',ns);
 if(sheet.getElementsByTagNameNS(ns,'f').length||sheet.getElementsByTagNameNS(ns,'hyperlink').length||sheet.getElementsByTagNameNS(ns,'mergeCell').length)fail('Formulas, hyperlinks and merged cells are not supported.');
 const data=kids(sheet.documentElement,'sheetData');if(data.length!==1)fail('Invalid worksheet data.');
 const rows:string[][]=[];let last=0,chars=0;
 for(const row of kids(data[0],'row')){
  const n=Number(row.getAttribute('r'));if(!Number.isInteger(n)||n<=last||n>MAX_BATCH_ROWS+1)fail('Use at most 30 consecutive article rows.');last=n;
  const values:string[]=[];const seen=new Set<number>();
  for(const c of kids(row,'c')){
   const address=/^([A-S])([1-9][0-9]*)$/.exec(c.getAttribute('r')||'');if(!address||Number(address[2])!==n)fail('Invalid cell address or too many columns.');
   const col=address![1].charCodeAt(0)-65;if(seen.has(col))fail('Duplicate cell address.');seen.add(col);
   const type=c.getAttribute('t')||'n',v=kids(c,'v')[0]?.textContent||'';let value='';
   if(type==='s'){if(!/^\d+$/.test(v)||Number(v)>=shared.length)fail('Invalid shared string.');value=shared[Number(v)];}
   else if(type==='inlineStr'){
    const inline=kids(c,'is');
    // OpenPyXL serializes an empty string as a self-closing inlineStr cell.
    if(inline.length===0&&Array.from(c.childNodes).every(node=>node.nodeType===3&&/^[\t\n\r ]*$/.test(node.nodeValue||'')))value='';
    else{if(inline.length!==1)fail('Invalid text cell.');value=displayText(inline[0]);}
   }
   else if(type==='b'&&/^[01]$/.test(v))value=v==='1'?'true':'false';
   else if(type==='n'&&(!v||/^-?\d+(?:\.\d+)?(?:[Ee][+-]?\d+)?$/.test(v)))value=v;
   else fail('Unsupported cell type.');
   chars+=value.length;if(chars>MAX_BATCH_BYTES)fail('Workbook text exceeds safe limits.');values[col]=value;
  }
  if(n!==rows.length+1)fail('Remove blank rows from the workbook.');
  rows.push(values);
 }
 const width=rows[0]?.length||0;if(!width)fail('Workbook is empty.');
 if(rows.some(r=>r.length>width))fail('Column count exceeds the header.');
 const result=rows.map(r=>Array.from({length:width},(_,i)=>'"'+(r[i]||'').replace(/"/g,'""')+'"').join(',')).join('\r\n');
 if(result.length>MAX_BATCH_BYTES)fail('Workbook text exceeds safe limits.');
 return result;
}
