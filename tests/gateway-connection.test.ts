import {test} from 'node:test';
import assert from 'node:assert/strict';
import {selectGatewayCredential} from '../src/server/gatewayConnection';
test('explicit session key wins and remembered credential never follows a different endpoint or model',()=>{
 let matches=0;
 const vault={matchingKey:(base:unknown,model:unknown)=>{matches++;return base==='http://127.0.0.1:8000/v1'&&model==='auto'?'fixture-vault-only':undefined;}};
 assert.equal(selectGatewayCredential(vault,'http://127.0.0.1:8000/v1','auto','session-fixture'),'session-fixture');assert.equal(matches,0);
 assert.equal(selectGatewayCredential(vault,'http://127.0.0.1:8000/v1','auto','local'),'fixture-vault-only');
 assert.equal(selectGatewayCredential(vault,'http://127.0.0.1:8001/v1','auto',''),undefined);
 assert.equal(selectGatewayCredential(vault,'http://127.0.0.1:8000/v1','different',''),undefined);
 assert.equal(selectGatewayCredential(vault,'https://example.invalid/v1','auto',''),undefined);
});
