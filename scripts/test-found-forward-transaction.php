<?php
declare(strict_types=1);
require __DIR__.'/../integrations/found-forward/publish-transaction.php';
$root=sys_get_temp_dir().'/ff-transaction-'.bin2hex(random_bytes(8));mkdir($root,0700);
$a=$root.'/article.html';$j=$root.'/posts.json';$t=$root.'/posts.txt';$s=$root.'/sitemap.xml';$journal=$root.'/journal.json';$old=['old-json','old-text','old-sitemap'];
foreach([$j,$t,$s] as $idx=>$file)file_put_contents($file,$old[$idx]);
$files=[$a=>'article',$j=>'new-json',$t=>'new-text',$s=>'new-map'];
$failed=false;$calls=0;
// Fail the second index rename after article and first index have committed.
try{publishTransaction($files,$a,$j,$t,$s,$old,$journal,'article',function($from,$to)use(&$calls){return ++$calls===2?false:rename($from,$to);});}
catch(RuntimeException){$failed=true;}
if(!$failed||file_exists($a)||file_exists($journal)||file_get_contents($j)!==$old[0]||file_get_contents($t)!==$old[1]||file_get_contents($s)!==$old[2])throw new RuntimeException('Rollback failed');
file_put_contents($a,'someone else');
try{publishTransaction($files,$a,$j,$t,$s,$old,$journal,'article');}catch(RuntimeException){ }
if(file_get_contents($a)!=='someone else'||file_get_contents($j)!==$old[0])throw new RuntimeException('No-overwrite failed');
foreach(glob($root.'/*') as $p)unlink($p);rmdir($root);
echo "Injected rename failure and atomic no-overwrite preserve existing files.\n";
