/**
 * Safe markdown parser and HTML escaper for Editorial article generator.
 */

export function escapeHtml(str: string = ''): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function slugify(str: string = ''): string {
  return String(str ?? '')
    .toLowerCase()
    .trim()
    .replace(/['"]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function calculateReadTime(text: string): string {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const minutes = Math.max(1, Math.ceil(words / 200));
  return `${minutes} min read`;
}

/** Safe inline formatting. Code and link targets are treated as literal
 * data, not edited by emphasis substitutions. Raw HTML is never enabled. */
function formatInline(text:string):string {
 const token=/(`[^`\n]+`|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\))/g;
 let result='',last=0;
 const emphasis=(value:string)=>escapeHtml(value).replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/\*([^*]+?)\*/g,'<em>$1</em>').replace(/(^|[^\p{L}\p{N}_])_([^_]+?)_(?=$|[^\p{L}\p{N}_])/gu,'$1<em>$2</em>');
 for(const match of text.matchAll(token)){
   const index=match.index??0;result+=emphasis(text.slice(last,index));
   const literal=match[0];
   if(literal.startsWith('`'))result+='<code>'+escapeHtml(literal.slice(1,-1))+'</code>';
   else{
     const parts=/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/.exec(literal)!;
     try {const u=new URL(parts[2]); if(u.username||u.password)throw Error('unsafe');result+='<a href="'+escapeHtml(parts[2])+'" target="_blank" rel="noopener noreferrer">'+escapeHtml(parts[1])+'</a>';}
     catch{result+=escapeHtml(literal);}
   }
   last=index+literal.length;
 }
 return result+emphasis(text.slice(last));
}

export type AuthoredPipeTable={headers:string[];rows:string[][];align:Array<'left'|'center'|'right'>;next:number};

/** Strict, bounded Markdown pipe-table grammar. Keep all original columns,
 * including empty data cells. Quotes, fences and malformed rows never get
 * coerced into a different table or mapped to invented product fields. */
function pipeCells(raw:string):string[]|undefined {
 if(/^\s{4}|^\t|^\s*>/.test(raw)||!raw.includes('|'))return;
 const line=raw.trim();
 const cells:string[]=[];let cell='',ticks=0,pipeCount=0;
 for(let i=0;i<line.length;i++){
   const ch=line[i];
   if(ch==='\\'&&line[i+1]==='|'){cell+='|';i++;continue;}
   if(ch==='`'){
     let n=1;while(line[i+n]==='`')n++;
     if(!ticks)ticks=n;else if(ticks===n)ticks=0;
     cell+='`'.repeat(n);i+=n-1;continue;
   }
   if(ch==='|'&&!ticks){cells.push(cell.trim());cell='';pipeCount++;}
   else cell+=ch;
 }
 if(ticks||!pipeCount)return;
 cells.push(cell.trim());
 if(line.startsWith('|'))cells.shift();
 if(line.endsWith('|')&&!line.endsWith('\\|'))cells.pop();
 return cells;
}

/** Parse only a complete table with a delimiter and a real data row. */
export function parseAuthoredPipeTable(lines:readonly string[],start:number):AuthoredPipeTable|undefined {
 const headers=pipeCells(lines[start]||''),delimiter=pipeCells(lines[start+1]||'');
 if(!headers||!delimiter||headers.length<2||headers.length>24||delimiter.length!==headers.length||
   headers.some(cell=>!cell)||delimiter.some(cell=>!/^:?-{3,}:?$/.test(cell)))return;
 const rows:string[][]=[];
 let next=start+2;
 while(next<lines.length&&lines[next].trim()&&lines[next].includes('|')){
   const cells=pipeCells(lines[next]);
   if(!cells||cells.length!==headers.length||rows.length>=200)return;
   rows.push(cells);next++;
 }
 if(!rows.length)return;
 return {headers,rows,next,align:delimiter.map(cell=>cell.startsWith(':')&&cell.endsWith(':')?'center':cell.endsWith(':')?'right':'left')};
}

function renderAuthoredPipeTable(table:AuthoredPipeTable):string {
 const cell=(tag:'th'|'td',text:string,i:number)=>'<'+tag+(tag==='th'?' scope="col"':'')+' style="text-align:'+table.align[i]+'">'+formatInline(text)+'</'+tag+'>';
 return '<div class="comparison-wrap authored-table-wrap" tabindex="0" role="region" aria-label="Article table" style="max-width:100%;overflow-x:auto"><table class="comparison-table authored-table" style="width:100%;min-width:'+Math.max(360,table.headers.length*120)+'px;table-layout:auto"><thead><tr>'+table.headers.map((v,i)=>cell('th',v,i)).join('')+'</tr></thead><tbody>'+table.rows.map(row=>'<tr>'+row.map((v,i)=>cell('td',v,i)).join('')+'</tr>').join('')+'</tbody></table></div>';
}

export function formatRichText(text:string=''):string {
 if(!text)return '';
 const lines=text.replace(/\r\n?/g,'\n').split('\n'),out:string[]=[];
 let list:'ul'|'ol'|undefined;let fence='',code:string[]=[];
 const endList=()=>{if(list)out.push('</'+list+'>');list=undefined;};
 const endCode=()=>{out.push('<pre><code>'+escapeHtml(code.join('\n'))+'</code></pre>');code=[];fence='';};
 for(let lineIndex=0;lineIndex<lines.length;lineIndex++){
   const raw=lines[lineIndex];
   const marker=/^\s{0,3}(`{3,}|~{3,})/.exec(raw);
   if(fence){if(marker&&marker[1][0]===fence[0]&&marker[1].length>=fence.length)endCode();else code.push(raw);continue;}
   if(marker){endList();fence=marker[1];continue;}
   const table=parseAuthoredPipeTable(lines,lineIndex);
   if(table){endList();out.push(renderAuthoredPipeTable(table));lineIndex=table.next-1;continue;}
   const line=raw.trim();
   const bullet=/^[-•*]\s+(.+)$/.exec(line),ordered=/^(\d+)[.)]\s+(.+)$/.exec(line);
   const kind=bullet?'ul':ordered?'ol':undefined;
   if(kind){
     if(list!==kind){endList();list=kind;out.push(kind==='ol'&&Number(ordered?.[1])!==1?'<ol start="'+Number(ordered?.[1])+'">':'<'+kind+'>');}
     out.push('<li>'+formatInline(bullet?.[1]??ordered![2])+'</li>');continue;
   }
   endList();
   if(!line)continue;
   const heading=/^#{1,6}\s+(.+?)\s*#*\s*$/.exec(line);
   if(heading){const level=Math.min(6,Math.max(3,line.match(/^#+/)![0].length));out.push('<h'+level+'>'+formatInline(heading[1])+'</h'+level+'>');}
   else if(/^>\s?/.test(line))out.push('<blockquote>'+formatInline(line.replace(/^>\s?/,''))+'</blockquote>');
   else out.push('<p>'+formatInline(line)+'</p>');
 }
 endList();if(fence)endCode();
 return out.join('\n');
}
