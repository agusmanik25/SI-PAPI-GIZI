// Release feature scope: exact configured identity, never inferred from request host.
export const stagingIdentity=env=>env?.FIREBASE_PROJECT_ID==='si-papi-gizi-staging'&&env?.APP_ORIGIN==='https://si-papi-gizi-staging.agusmanik25.workers.dev';
export const productionIdentity=env=>env?.FIREBASE_PROJECT_ID==='si-papigizi'&&env?.APP_ORIGIN==='https://si-papigizi.web.id';
export function releaseFeature(env,flag){
 return stagingIdentity(env)?env[flag]==='true':productionIdentity(env)&&(env[flag]===undefined||env[flag]==='true');
}
