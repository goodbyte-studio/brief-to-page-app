<?php
declare(strict_types=1);
// Trusted local filesystem transaction helper. The optional replace callback is
// a direct-call test seam only; the HTTP endpoint never accepts it.
function staged(string $path,string $contents): string {
  $tmp=tempnam(dirname($path),'.ff-publish-');
  if($tmp===false || dirname($tmp)!==dirname($path) || file_put_contents($tmp,$contents,LOCK_EX)!==strlen($contents)) {if($tmp)@unlink($tmp);throw new RuntimeException('stage');}
  chmod($tmp,0644);return $tmp;
}
function publishTransaction(array $files,string $article,string $json,string $txt,string $sitemap,array $old,string $journal,string $slug,?callable $replace=null): void {
  $replace=$replace??fn($from,$to)=>rename($from,$to);
  $staged=[];$changed=[];
  // Recovery record kept private: old exact bytes, path names fixed by validated slug.
  $journalData=json_encode(['slug'=>$slug,'old'=>array_map('base64_encode',$old),'newSha256'=>array_map(fn($bytes)=>hash('sha256',$bytes),array_values($files))],JSON_THROW_ON_ERROR);
  $journalHandle=fopen($journal,'x');
  if(!$journalHandle)throw new RuntimeException('journal');
  chmod($journal,0600);
  if(fwrite($journalHandle,$journalData)!==strlen($journalData)||!fflush($journalHandle)||(function_exists('fsync')&&!fsync($journalHandle))){fclose($journalHandle);throw new RuntimeException('journal');}
  fclose($journalHandle);
  try{
    foreach($files as $path=>$bytes)$staged[$path]=staged($path,$bytes);
    foreach($staged as $path=>$tmp){
      if($path===$article){
        // Hard-link from same filesystem is atomic and refuses preexisting names.
        if(!@link($tmp,$path))throw new RuntimeException('conflict');
        $changed[]=$path;unlink($tmp);
      }else{
        $i=array_search($path,[$json,$txt,$sitemap],true);
        if(is_link($path)||realpath($path)!==$path||hash_file('sha256',$path)!==hash('sha256',$old[$i]))throw new RuntimeException('index changed');
        if(!$replace($tmp,$path))throw new RuntimeException('rename');
        $changed[]=$path;
      }
    }
    if(!unlink($journal))throw new RuntimeException('journal cleanup');
  }catch(Throwable){
    $rollback=true;
    foreach(array_reverse($changed) as $path){
      try{if(is_link($path)||realpath($path)!==$path||hash_file('sha256',$path)!==hash('sha256',$files[$path])){$rollback=false;continue;}if($path===$article){if(!unlink($article))$rollback=false;}else{$i=array_search($path,[$json,$txt,$sitemap],true);if(!rename(staged($path,$old[$i]),$path))$rollback=false;}}catch(Throwable){$rollback=false;}
    }
    if($rollback)@unlink($journal);
    foreach($staged as $tmp)if(is_file($tmp))@unlink($tmp);
    throw new RuntimeException('Publisher failed; review private recovery state before retry');
  }finally{foreach($staged as $tmp)if(is_file($tmp))@unlink($tmp);}
}
