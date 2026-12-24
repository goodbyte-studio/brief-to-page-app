import type {createGatewayCredentialVault} from './gatewayCredentialVault';
type Vault=Pick<ReturnType<typeof createGatewayCredentialVault>,'matchingKey'>;
/** Explicit per-session key wins. A remembered key follows only its exact
 * endpoint/model, never a different gateway; .env fallback remains downstream. */
export function selectGatewayCredential(vault:Vault,baseUrl:unknown,model:unknown,sessionKey:unknown):string|undefined{
 const key=typeof sessionKey==='string'?sessionKey.trim():'';
 if(key&&key!=='local')return key;
 return vault.matchingKey(baseUrl,model);
}
