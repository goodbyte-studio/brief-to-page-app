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

export function formatRichText(text:string=''):string {
 if(!text)return '';
 const lines=text.replace(/\r\n?/g,'\n').split('\n'),out:string[]=[];
 let list:'ul'|'ol'|undefined;let fence='',code:string[]=[];
 const endList=()=>{if(list)out.push('</'+list+'>');list=undefined;};
 const endCode=()=>{out.push('<pre><code>'+escapeHtml(code.join('\n'))+'</code></pre>');code=[];fence='';};
 for(const raw of lines){
   const marker=/^\s{0,3}(`{3,}|~{3,})/.exec(raw);
   if(fence){if(marker&&marker[1][0]===fence[0]&&marker[1].length>=fence.length)endCode();else code.push(raw);continue;}
   if(marker){endList();fence=marker[1];continue;}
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
