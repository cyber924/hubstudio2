// Free quota is reserved for the verified administrator's public editorial workflow (scheduled and manual).
type Tier = 'free' | 'paid';
export function geminiKeys(fallbackKey?: string) {
  const valid = (s?: string) => {const k=s?.trim();return k && !['YOUR_GEMINI_API_KEY','MY_GEMINI_API_KEY'].includes(k) ? k : undefined;};
  const paid = valid(process.env.GEMINI_API_KEY) || valid(fallbackKey);
  const free = valid(process.env.GEMINI_FREE_KEY);
  return {paid, free: free && free !== paid ? free : undefined};
}
export function geminiStatus() { const {paid,free}=geminiKeys();return {freeConfigured:!!free,paidConfigured:!!paid}; }
export type FreeFailure = 'quota' | 'transient' | 'credential' | 'model';
export function classifyFreeFailure(error: unknown): FreeFailure | undefined {
  const seen = new Set<unknown>(), parts: string[] = [];
  function visit(value: unknown, depth = 0): void {
    if (value == null || depth > 5 || seen.has(value)) return;
    seen.add(value);
    if (typeof value === 'object') {
      const e = value as Record<string, unknown>;
      for (const field of ['name','message','status','statusCode','code','reason','cause','error','response','details']) visit(e[field], depth + 1);
      if (Array.isArray(value)) for (const entry of value.slice(0,8)) visit(entry, depth + 1);
    } else if (typeof value === 'string' || typeof value === 'number') parts.push(String(value));
  }
  visit(error);
  const msg = parts.join(' ');
  if (/safety|blocked.prompt|prohibited.content|recitation|content.filter|policy.violation/i.test(msg)) return;
  if (/\b429\b|RESOURCE_EXHAUSTED|quota|rate.limit|too.many.requests/i.test(msg)) return 'quota';
  if (/\b(?:408|500|502|503|504)\b|UNAVAILABLE|DEADLINE_EXCEEDED|internal.server.error|bad.gateway|high.demand|overload|timed?.out|timeout|aborterror|fetch.failed|network.error|econnreset|etimedout|eai_again|socket.hang.up/i.test(msg)) return 'transient';
  if (/\b(?:401|403)\b|UNAUTHENTICATED|PERMISSION_DENIED|API_KEY_INVALID|API_KEY_SERVICE_BLOCKED|ACCOUNT_STATE_INVALID|api.key.not.valid|invalid.api.key|api.key.expired|key.*revoked|billing.not.enabled/i.test(msg)) return 'credential';
  if (/\b404\b|NOT_FOUND|model.{0,60}(?:not.available|not.supported|not.enabled|not.exist)|not.supported.for.generatecontent/i.test(msg)) return 'model';
}
export function isQuotaError(error: unknown) { return classifyFreeFailure(error)==='quota'; }
let freeCooldownUntil=0;
function logUsage(site:string,tier:Tier,ok:boolean,fallback:boolean,result?:unknown) {
 const u=(result as {usageMetadata?:{promptTokenCount?:number;candidatesTokenCount?:number;totalTokenCount?:number}}|undefined)?.usageMetadata;
 const number=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null;
 console.info('GEMINI_ROUTE_USAGE',JSON.stringify({site,day:new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date()),tier,ok,fallback,inputTokens:number(u?.promptTokenCount),outputTokens:number(u?.candidatesTokenCount),totalTokens:number(u?.totalTokenCount)}));
}
export async function routeGemini<T>(site:string,freeFirst:boolean,invoke:(key:string)=>Promise<T>,fallbackKey?:string):Promise<T>{
 const {paid,free}=geminiKeys(fallbackKey);
 const attempt=async(tier:Tier,key:string,fallback=false)=>{try{const result=await invoke(key);logUsage(site,tier,true,fallback,result);return result;}catch(e){logUsage(site,tier,false,fallback);throw e;}};
 if(freeFirst&&free&&Date.now()>=freeCooldownUntil){
  try{return await attempt('free',free);}catch(e){const reason=classifyFreeFailure(e);if(!reason||!paid)throw e;if(reason==='quota')freeCooldownUntil=Date.now()+60000;console.info('[gemini-text] operation='+site+'.blog switch=paid reason='+reason);return attempt('paid',paid,true);}
 }
 if(paid)return attempt('paid',paid,!!(freeFirst&&free&&Date.now()<freeCooldownUntil));
 if(freeFirst&&free)return attempt('free',free);
 throw Object.assign(new Error('Gemini 서버 키를 확인해 주세요.'),{status:503,code:'GEMINI_API_KEY_MISSING'});
}
