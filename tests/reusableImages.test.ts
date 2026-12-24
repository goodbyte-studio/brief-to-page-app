import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseCommonsImages} from '../src/server/reusableImages';
test('only known commercial reuse candidates with visible attribution and trusted asset URLs survive',()=>{
 const metadata={LicenseShortName:{value:'CC BY 4.0'},LicenseUrl:{value:'https://creativecommons.org/licenses/by/4.0/'},Artist:{value:'<a href="https://example.org">A Photographer</a>'}};
 const valid={mime:'image/jpeg',url:'https://upload.wikimedia.org/wikipedia/commons/a/ab/example.jpg',thumburl:'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/example.jpg/480px-example.jpg',descriptionurl:'https://commons.wikimedia.org/wiki/File:Example.jpg',extmetadata:metadata};
 const image=(value:any)=>({title:'File:Example.jpg',imageinfo:[value]});
 const candidates=parseCommonsImages({query:{pages:{a:image(valid),b:image({...valid,url:'http://localhost/a.jpg'}),c:image({...valid,extmetadata:{...metadata,LicenseShortName:{value:'CC BY-NC 4.0'}}}),d:image({...valid,extmetadata:{...metadata,Artist:{value:''}}})}}});
 assert.equal(candidates.length,1);assert.equal(candidates[0].credit.author,'A Photographer');assert.equal(candidates[0].credit.license,'CC BY 4.0');
});
