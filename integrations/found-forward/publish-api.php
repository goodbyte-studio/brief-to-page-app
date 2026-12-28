<?php
// Deployment artifact. Install only after staging verification. PHP 8.1+ and DOM required.
// Secret/config is server environment only, never a query string, browser storage or repository.
declare(strict_types=1);
ini_set('display_errors','0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
function fail(int $status, string $message): never { http_response_code($status); echo json_encode(['ok'=>false,'error'=>$message]); exit; }
function reply(array $data): never {echo json_encode($data, JSON_UNESCAPED_SLASHES); exit;}
require_once __DIR__.'/publish-transaction.php';
function cleanText(mixed $v,int $limit): bool {return is_string($v)&&strlen($v)<=$limit*4&&!preg_match('/[\x00-\x08\x0b\x0c\x0e-\x1f]/',$v);}
if(($_SERVER['REQUEST_METHOD']??'')!=='POST')fail(405,'POST required');
$token=getenv('FOUND_FORWARD_PUBLISH_TOKEN');
$auth=$_SERVER['HTTP_AUTHORIZATION']??'';
if(!is_string($token)||!preg_match('/^[A-Za-z0-9_-]{32,256}$/D',$token)||!hash_equals('Bearer '.$token,$auth))fail(401,'Publisher authorization unavailable');
if(!class_exists('DOMDocument'))fail(503,'DOM support unavailable');
if(!str_starts_with($_SERVER['CONTENT_TYPE']??'','application/json'))fail(415,'JSON required');
$raw=file_get_contents('php://input',false,null,0,12000000);
try{$d=json_decode($raw,true,64,JSON_THROW_ON_ERROR);}catch(Throwable){fail(400,'Invalid JSON');}
if(!is_array($d)||($d['schema']??'')!=='brief-found-forward-v1'||!in_array($d['operation']??'', ['check','publish'],true))fail(400,'Invalid request');
$slug=$d['slug']??'';
if(!is_string($slug)||strlen($slug)>100||!preg_match('/^[a-z0-9]+(?:-[a-z0-9]+)*$/D',$slug))fail(400,'Invalid slug');
$base=getenv('PUBLISH_SITE_ORIGIN')?:'https://foundnforward.42web.io';
if(!preg_match('~^https://(?:[a-z0-9-]+\.)+[a-z]{2,}$~iD',$base))fail(503,'Site origin is not configured');
$canonical=$base.'/blog/'.$slug.'.html';
if(($d['canonical']??'')!==$canonical)fail(400,'Wrong canonical');
foreach(['title'=>180,'description'=>600,'category'=>100,'author'=>100,'date'=>40,'readTime'=>50] as $key=>$max)if(!cleanText($d[$key]??null,$max))fail(400,'Invalid metadata');
if(trim($d['title'])==='')fail(400,'Title required');
if(!is_array($d['tags']??null)||count($d['tags'])>20)fail(400,'Invalid tags');
foreach($d['tags'] as $tag)if(!cleanText($tag,80))fail(400,'Invalid tags');
$html=$d['html']??'';
if(!is_string($html)||strlen($html)>10000000||!str_starts_with($html,'<!doctype html>')||preg_match('/<\?|<%|<!ENTITY|<!\[CDATA\[/i',$html))fail(400,'Invalid article');
// Reject active content rather than attempting to sanitize arbitrary website code.
$doc=new DOMDocument();
if(!@$doc->loadHTML($html,LIBXML_NONET|LIBXML_NOERROR|LIBXML_NOWARNING))fail(400,'Invalid HTML');
$allowed=explode(' ','html head meta title link style script body main article header footer nav section div p h1 h2 h3 h4 h5 h6 aside ol ul li a span strong em b i small time figure figcaption img table thead tbody tfoot tr th td caption blockquote pre code hr br dl dt dd details summary sup sub');
$canon=0;
$global=explode(' ','id class title role tabindex aria-label aria-hidden aria-current data-section-id data-field data-source-ids data-brief-layout data-block-role data-block-presentation data-at-a-glance data-product-source-url data-product-source-type data-product-source-date data-product-link-review data-ad-slot data-ad-contract data-ad-state');
$attrs=['html'=>['lang'],'meta'=>['charset','name','property','content'],'link'=>['rel','href','crossorigin'],'script'=>['type'],'a'=>['href','target','rel'],'img'=>['src','alt','loading','referrerpolicy','width','height','decoding'],'time'=>['datetime'],'th'=>['scope','colspan','rowspan'],'td'=>['colspan','rowspan'],'details'=>['open'],'aside'=>['hidden'],'ol'=>['start']];
$inlineStyles=['font-size:11px;line-height:1.4','font-size:12px;opacity:.78','font-size:10px;text-transform:uppercase;color:var(--coral);font-weight:700;display:block;letter-spacing:0.06em','color:#2e6a4f;font-weight:600;font-size:12px','color:#b23b2b;font-weight:600;font-size:12px','font-size:10px;color:#55706a;margin-top:3px;font-style:italic','display:flex;align-items:flex-start;gap:10px','font-size:14px;color:var(--ink)','display:block','font-size:13px','max-width:100%;overflow-x:auto','text-align:left','text-align:center','text-align:right','width:100%;height:auto;border-radius:8px;display:block;','display:none;height:0;min-height:0;margin:0;padding:0;border:0;'];
for($i=3;$i<=24;$i++)$inlineStyles[]='width:100%;min-width:'.($i*120).'px;table-layout:auto';
$trustedStyles=['619e4d892ee8629d09101c56113bd6340f4ac5c62b87f1e936dd53a499199a88','eb0e5da2cf05c3bd842269f7dd83f1d89d02ccccd9a868c36183851139a3f756','e17fd7b483e796ea71de9db665c9a82bd3a2be59deb86ce61abb7166e47fd283'];
function publicUrl(string $value,bool $httpsOnly=false):bool {
  if(preg_match('/[\x00-\x20\x7f\\\\]/',$value))return false;
  $u=parse_url($value);
  return is_array($u)&&in_array(strtolower($u['scheme']??''),$httpsOnly?['https']:['https','http'],true)
    &&isset($u['host'])&&preg_match('/^(?:[a-z0-9-]+\.)+[a-z]{2,}$/iD',$u['host'])&&!preg_match('/\.(?:local|internal|localhost)$/iD',$u['host'])
    &&!isset($u['user'])&&!isset($u['pass'])&&!isset($u['port']);
}

foreach($doc->getElementsByTagName('*') as $element){
  $name=strtolower($element->tagName);
  if(!in_array($name,$allowed,true))fail(400,'Unsupported HTML element');
  if($name==='script'){
    if($element->getAttribute('type')!=='application/ld+json'||$element->hasAttribute('src'))fail(400,'Active scripts are not permitted');
    try{$decoded=json_decode($element->textContent,true,64,JSON_THROW_ON_ERROR);$element->textContent=json_encode($decoded,JSON_THROW_ON_ERROR|JSON_HEX_TAG|JSON_HEX_AMP|JSON_HEX_APOS|JSON_HEX_QUOT|JSON_UNESCAPED_SLASHES);}catch(Throwable){fail(400,'Invalid structured metadata');}
  }
  if($name==='meta'&&$element->hasAttribute('http-equiv'))fail(400,'Redirect or refresh not permitted');
  if($name==='style'&&!in_array(hash('sha256',trim($element->textContent)),$trustedStyles,true))fail(400,'Only the reviewed built-in article styles are supported');
  foreach($element->attributes as $attr){
    $n=strtolower($attr->name);$v=trim($attr->value);
    if($n!=='style'&&!in_array($n,$global,true)&&!in_array($n,$attrs[$name]??[],true))fail(400,'Unsupported HTML attribute');
    if($n==='style'&&!in_array($v,$inlineStyles,true))fail(400,'Only reviewed inline presentation is supported');
    if(in_array($n,['href','src'],true)){
      if($name==='link'){
        $rel=$element->getAttribute('rel');
        if($rel==='canonical'){if($v!==$canonical)fail(400,'Wrong article canonical');$canon++;}
        elseif(!in_array($rel,['preconnect','stylesheet'],true)||!preg_match('~^https://fonts\\.(googleapis|gstatic)\\.com(?:/|$)~',$v))fail(400,'Unsupported resource');
      } elseif($n==='src'){
        if(!publicUrl($v,true)&&!preg_match('~^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$~D',$v))fail(400,'Unsupported image source');
      } elseif(!publicUrl($v)&&!preg_match('~^(#[A-Za-z0-9_:-]*|(?:\.\./)?(?:index|privacy|about|contact)\.html|[a-z0-9]+(?:-[a-z0-9]+)*\.html)$~D',$v))fail(400,'Unsupported article link');
    }
  }
  if($name==='a'&&$element->getAttribute('target')==='_blank'){
    $rel=preg_split('/\s+/',trim($element->getAttribute('rel')),-1,PREG_SPLIT_NO_EMPTY);
    $element->setAttribute('rel',implode(' ',array_unique(array_merge($rel,['noopener','noreferrer']))));
  }
}
if($canon!==1||$doc->getElementsByTagName('h1')->length!==1||$doc->getElementsByTagName('article')->length!==1)fail(400,'Article requires one canonical, H1 and article element');
// Reject unexpected processing nodes; normalize through the audited DOM instead
// of writing the raw original string. CSP constrains browser behavior further.
$nodes=new DOMXPath($doc);
if($nodes->query('//processing-instruction()')->length)fail(400,'Processing instructions are not allowed');
$head=$doc->getElementsByTagName('head')->item(0);
if(!$head)fail(400,'Missing article head');
$csp=$doc->createElement('meta');$csp->setAttribute('http-equiv','Content-Security-Policy');
$csp->setAttribute('content',"default-src 'none'; script-src 'none'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src https: data:; base-uri 'none'; form-action 'none'; object-src 'none'; frame-src 'none'; connect-src 'none'");
$head->insertBefore($csp,$head->firstChild);
$normalized=$doc->saveHTML();
if(!is_string($normalized)||preg_match('/<\?|<%/i',$normalized))fail(400,'Unsupported serialization');
$fingerprint=hash('sha256',json_encode([$base,$slug,$d['title'],$d['description'],$d['category'],$d['author'],$d['date'],$d['readTime'],$d['tags'],$d['draftId']??'',$d['themeId']??'',$html],JSON_THROW_ON_ERROR|JSON_UNESCAPED_SLASHES));
function signReceipt(int $expires,string $fingerprint,string $token):string {return $expires.'.'.hash_hmac('sha256',$expires.'.'.$fingerprint,$token);}
if($d['operation']==='publish'){
 $receipt=$d['remoteReceipt']??'';
 if(!is_string($receipt)||!preg_match('/^(\d{10})\.[a-f0-9]{64}$/D',$receipt,$match)||(int)$match[1]<time()||(int)$match[1]>time()+300||!hash_equals(signReceipt((int)$match[1],$fingerprint,$token),$receipt))fail(400,'Check the exact article again before publishing');
}
$html=$normalized;

// Lock and journal live outside document root. Set an explicit writable private directory.
$private=getenv('FOUND_FORWARD_PUBLISH_PRIVATE_DIR');
$root=realpath(__DIR__);
if(!$root||realpath($_SERVER['DOCUMENT_ROOT']??'')!==$root)fail(503,'Publisher must be installed at the website root');
if(!is_string($private)||!is_dir($private)||!is_writable($private)||!($privateReal=realpath($private))||$privateReal!==rtrim($private,DIRECTORY_SEPARATOR)||is_link($private)||str_starts_with($privateReal.DIRECTORY_SEPARATOR,$root.DIRECTORY_SEPARATOR))fail(503,'Private publisher directory unavailable');
$lockPath=$privateReal.'/publish.lock';
if(is_link($lockPath)||file_exists($lockPath)&&!is_file($lockPath))fail(503,'Invalid publisher lock');
$lock=fopen($lockPath,'c');
if(!$lock||!flock($lock,LOCK_EX|LOCK_NB))fail(409,'Publisher busy');
$lockStat=fstat($lock);$pathStat=lstat($lockPath);if(!$lockStat||!$pathStat||is_link($lockPath)||$lockStat['ino']!==$pathStat['ino']||$lockStat['dev']!==$pathStat['dev'])fail(503,'Invalid publisher lock');
if(realpath($root.'/blog')!==$root.'/blog'||is_link($root.'/blog'))fail(503,'Invalid journal directory');
$journal=$privateReal.'/publish-pending.json';
if(file_exists($journal)||is_link($journal))fail(503,'Previous interrupted publication requires operator recovery');
$article=$root.'/blog/'.$slug.'.html';$json=$root.'/blog/posts.json';$txt=$root.'/blog/posts.txt';$sitemap=$root.'/sitemap.xml';
if(file_exists($article)||is_link($article))fail(409,'Slug already exists');
foreach([$json,$txt,$sitemap] as $path)if(!is_file($path)||is_link($path)||realpath($path)!==$path)fail(503,'Existing journal index or sitemap missing');
try{
  $old=[file_get_contents($json),file_get_contents($txt),file_get_contents($sitemap)];
  $records=json_decode($old[0],true,64,JSON_THROW_ON_ERROR);
  if(!is_array($records)||!array_is_list($records)||$records!==json_decode($old[1],true,64,JSON_THROW_ON_ERROR))fail(503,'Existing index files disagree; reconcile manually');
  foreach($records as $record)if(($record['slug']??null)===$slug)fail(409,'Slug already indexed');
  $xml=new DOMDocument();if(!@$xml->loadXML($old[2],LIBXML_NONET)||$xml->doctype||$xml->documentElement?->localName!=='urlset')fail(503,'Existing sitemap invalid');
  foreach($xml->getElementsByTagName('loc') as $loc)if($loc->textContent===$canonical)fail(409,'Slug already in sitemap');
  if($d['operation']==='check')reply(['ok'=>true,'canonical'=>$canonical,'status'=>'available','receipt'=>signReceipt(time()+300,$fingerprint,$token)]);
  array_unshift($records,['slug'=>$slug,'title'=>$d['title'],'category'=>$d['category'],'readTime'=>$d['readTime'],'description'=>$d['description'],'date'=>$d['date'],'author'=>$d['author'],'tags'=>$d['tags'],'canonical'=>$canonical]);
  $list=json_encode($records,JSON_THROW_ON_ERROR|JSON_PRETTY_PRINT|JSON_UNESCAPED_SLASHES|JSON_UNESCAPED_UNICODE)."\n";
  $ns=$xml->documentElement->namespaceURI;
  $url=$xml->createElementNS($ns,'url');$loc=$xml->createElementNS($ns,'loc');$loc->appendChild($xml->createTextNode($canonical));$url->appendChild($loc);$xml->documentElement->appendChild($url);
  $files=[$article=>$html,$json=>$list,$txt=>$list,$sitemap=>$xml->saveXML()];
  publishTransaction($files,$article,$json,$txt,$sitemap,$old,$journal,$slug);
  reply(['ok'=>true,'canonical'=>$canonical,'status'=>'published']);
}catch(Throwable){fail(500,'Publication unavailable; verify website before retry');}
