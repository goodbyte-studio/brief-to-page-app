<?php
// Deployment artifact. Install only after staging verification. PHP 8.1+ and DOM required.
// Secret/config is server environment only, never a query string, browser storage or repository.
declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
function fail(int $status, string $message): never { http_response_code($status); echo json_encode(['ok'=>false,'error'=>$message]); exit; }
function reply(array $data): never {echo json_encode($data, JSON_UNESCAPED_SLASHES); exit;}
function staged(string $path,string $contents): string {
  $tmp=tempnam(dirname($path),'.ff-publish-');
  if($tmp===false || file_put_contents($tmp,$contents,LOCK_EX)!==strlen($contents)) {if($tmp)@unlink($tmp);throw new RuntimeException('stage');}
  chmod($tmp,0644);return $tmp;
}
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
if(!is_string($html)||strlen($html)>10000000||!str_starts_with($html,'<!doctype html>'))fail(400,'Invalid article');
// Reject active content rather than attempting to sanitize arbitrary website code.
$doc=new DOMDocument();
if(!@$doc->loadHTML($html,LIBXML_NONET|LIBXML_NOERROR|LIBXML_NOWARNING))fail(400,'Invalid HTML');
$allowed=explode(' ','html head meta title link style script body main article header footer nav section div p h1 h2 h3 h4 h5 h6 aside ol ul li a span strong em b i small time figure figcaption img table thead tbody tfoot tr th td caption blockquote pre code hr br dl dt dd details summary sup sub');
$canon=0;
foreach($doc->getElementsByTagName('*') as $element){
  $name=strtolower($element->tagName);
  if(!in_array($name,$allowed,true))fail(400,'Unsupported HTML element');
  if($name==='script'){
    if($element->getAttribute('type')!=='application/ld+json'||$element->hasAttribute('src'))fail(400,'Active scripts are not permitted');
    try{json_decode($element->textContent,true,64,JSON_THROW_ON_ERROR);}catch(Throwable){fail(400,'Invalid structured metadata');}
  }
  if($name==='meta'&&$element->hasAttribute('http-equiv'))fail(400,'Redirect or refresh not permitted');
  if($name==='style'&&preg_match('/@import|url\s*\(|expression\s*\(|(?:^|[;{])\s*behavior\s*:|<\//i',$element->textContent))fail(400,'External or executable CSS not permitted');
  foreach($element->attributes as $attr){
    $n=strtolower($attr->name);$v=trim($attr->value);
    if(str_starts_with($n,'on')||in_array($n,['srcdoc','srcset','formaction','action','ping','xlink:href'],true))fail(400,'Active attribute not permitted');
    if($n==='style'&&preg_match('/url\s*\(|expression\s*\(|(?:^|[;{])\s*behavior\s*:/i',$v))fail(400,'Unsupported inline style');
    if(in_array($n,['href','src'],true)){
      if($name==='link'){
        $rel=$element->getAttribute('rel');
        if($rel==='canonical'){if($v!==$canonical)fail(400,'Wrong article canonical');$canon++;}
        elseif(!in_array($rel,['preconnect','stylesheet'],true)||!preg_match('~^https://fonts\\.(googleapis|gstatic)\\.com(?:/|$)~',$v))fail(400,'Unsupported resource');
      } elseif($n==='src'){
        if(!preg_match('~^https://[^\s]+$~D',$v)&&!preg_match('~^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$~D',$v))fail(400,'Unsupported image source');
      } elseif(!preg_match('~^(https?://[^\s]+|#[A-Za-z0-9_:-]*|(?:\.\./)?(?:index|privacy|about|contact)\.html)$~D',$v))fail(400,'Unsupported article link');
    }
  }
}
if($canon!==1||$doc->getElementsByTagName('h1')->length!==1||$doc->getElementsByTagName('article')->length!==1)fail(400,'Article requires one canonical, H1 and article element');
// Lock and journal live outside document root. Set an explicit writable private directory.
$private=getenv('FOUND_FORWARD_PUBLISH_PRIVATE_DIR');
$root=__DIR__;
if(!is_string($private)||!is_dir($private)||!is_writable($private)||!($privateReal=realpath($private))||str_starts_with($privateReal.DIRECTORY_SEPARATOR,$root.DIRECTORY_SEPARATOR))fail(503,'Private publisher directory unavailable');
$lock=fopen($privateReal.'/publish.lock','c');
if(!$lock||!flock($lock,LOCK_EX|LOCK_NB))fail(409,'Publisher busy');
$journal=$privateReal.'/publish-pending.json';
if(file_exists($journal))fail(503,'Previous interrupted publication requires operator recovery');
$article=$root.'/blog/'.$slug.'.html';$json=$root.'/blog/posts.json';$txt=$root.'/blog/posts.txt';$sitemap=$root.'/sitemap.xml';
if(file_exists($article)||is_link($article))fail(409,'Slug already exists');
foreach([$json,$txt,$sitemap] as $path)if(!is_file($path)||is_link($path))fail(503,'Existing journal index or sitemap missing');
try{
  $old=[file_get_contents($json),file_get_contents($txt),file_get_contents($sitemap)];
  $records=json_decode($old[0],true,64,JSON_THROW_ON_ERROR);
  if(!is_array($records)||!array_is_list($records)||$records!==json_decode($old[1],true,64,JSON_THROW_ON_ERROR))fail(503,'Existing index files disagree; reconcile manually');
  foreach($records as $record)if(($record['slug']??null)===$slug)fail(409,'Slug already indexed');
  $xml=new DOMDocument();if(!@$xml->loadXML($old[2],LIBXML_NONET)||$xml->doctype||$xml->documentElement?->localName!=='urlset')fail(503,'Existing sitemap invalid');
  foreach($xml->getElementsByTagName('loc') as $loc)if($loc->textContent===$canonical)fail(409,'Slug already in sitemap');
  if($d['operation']==='check')reply(['ok'=>true,'canonical'=>$canonical,'status'=>'available']);
  array_unshift($records,['slug'=>$slug,'title'=>$d['title'],'category'=>$d['category'],'readTime'=>$d['readTime'],'description'=>$d['description'],'date'=>$d['date'],'author'=>$d['author'],'tags'=>$d['tags'],'canonical'=>$canonical]);
  $list=json_encode($records,JSON_THROW_ON_ERROR|JSON_PRETTY_PRINT|JSON_UNESCAPED_SLASHES|JSON_UNESCAPED_UNICODE)."\n";
  $ns=$xml->documentElement->namespaceURI;
  $url=$xml->createElementNS($ns,'url');$loc=$xml->createElementNS($ns,'loc');$loc->appendChild($xml->createTextNode($canonical));$url->appendChild($loc);$xml->documentElement->appendChild($url);
  $files=[$article=>$html,$json=>$list,$txt=>$list,$sitemap=>$xml->saveXML()];
  $staged=[];$changed=[];
  // Recovery record kept private: old exact bytes, path names fixed by validated slug.
  if(file_put_contents($journal,json_encode(['slug'=>$slug,'old'=>array_map('base64_encode',$old)],JSON_THROW_ON_ERROR),LOCK_EX)===false)throw new RuntimeException('journal');
  chmod($journal,0600);
  try{
    foreach($files as $path=>$bytes)$staged[$path]=staged($path,$bytes);
    foreach($staged as $path=>$tmp){
      if($path===$article&&file_exists($article))throw new RuntimeException('conflict');
      if(!rename($tmp,$path))throw new RuntimeException('rename');
      $changed[]=$path;
    }
    if(!unlink($journal))throw new RuntimeException('journal cleanup');
  }catch(Throwable){
    $rollback=true;
    foreach(array_reverse($changed) as $path){
      try{if($path===$article){if(!unlink($article))$rollback=false;}else{$i=array_search($path,[$json,$txt,$sitemap],true);if(!rename(staged($path,$old[$i]),$path))$rollback=false;}}catch(Throwable){$rollback=false;}
    }
    if($rollback)@unlink($journal);
    foreach($staged as $tmp)if(is_file($tmp))@unlink($tmp);
    fail(500,'Publisher failed; review private recovery state before retry');
  }finally{foreach($staged as $tmp)if(is_file($tmp))@unlink($tmp);}
  reply(['ok'=>true,'canonical'=>$canonical,'status'=>'published']);
}catch(Throwable){fail(500,'Publication unavailable; verify website before retry');}
