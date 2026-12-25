import test from 'node:test';
import assert from 'node:assert/strict';
import {routeGemini,geminiStatus,classifyFreeFailure} from '../server/gemini-routing.js';
test('administrator editorial free-first routing, paid fallback, cooldown and safe errors',async()=>{
  const originalNow=Date.now;let now=originalNow();Date.now=()=>now;
  const oldFree=process.env.GEMINI_FREE_KEY,oldPaid=process.env.GEMINI_API_KEY;
  const free='fixture-free-key',paid='fixture-paid-key',calls:string[]=[];
  try{
    process.env.GEMINI_FREE_KEY=free;process.env.GEMINI_API_KEY=paid;
    const invoke=async(key:string)=>{calls.push(key);return 'generated';};
    const run=(first:boolean,fn=invoke)=>routeGemini('fixture',first,fn);
    const expect=(keys:string[])=>{assert.deepEqual(calls,keys);calls.length=0;};
    assert.deepEqual(geminiStatus(),{freeConfigured:true,paidConfigured:true});
    assert.equal(await run(true),'generated');expect([free]);
    assert.equal(await run(false),'generated');expect([paid]);
    for(const [error,reason] of [[{status:503},'transient'],[{cause:{code:'ECONNRESET'}},'transient'],[{status:400,details:[{reason:'API_KEY_INVALID'}]},'credential'],[{status:403},'credential'],[{status:404},'model']] as const){
      assert.equal(classifyFreeFailure(error),reason);
      assert.equal(await run(true,async key=>{calls.push(key);if(key===free)throw error;return 'generated';}),'generated');expect([free,paid]);
    }
    for(const message of ['invalid argument','blocked prompt safety']){
      const e=new Error(message);await assert.rejects(run(true,async key=>{calls.push(key);throw e;}),err=>err===e);expect([free]);
    }
    assert.equal(await run(true,async key=>{calls.push(key);if(key===free)throw {status:429};return 'generated';}),'generated');expect([free,paid]);
    assert.equal(await run(true),'generated');expect([paid]);
    now+=61000;assert.equal(await run(true),'generated');expect([free]);
    const paidError=new Error('paid failure');await assert.rejects(run(true,async key=>{calls.push(key);throw key===free?{status:503}:paidError;}),err=>err===paidError);expect([free,paid]);
    delete process.env.GEMINI_FREE_KEY;assert.equal(await run(true),'generated');expect([paid]);
    process.env.GEMINI_FREE_KEY=paid;assert.equal(await run(true),'generated');expect([paid]);
    process.env.GEMINI_FREE_KEY=free;delete process.env.GEMINI_API_KEY;const outage={status:503};await assert.rejects(run(true,async key=>{calls.push(key);throw outage;}),err=>err===outage);expect([free]);
  }finally{Date.now=originalNow;if(oldFree===undefined)delete process.env.GEMINI_FREE_KEY;else process.env.GEMINI_FREE_KEY=oldFree;if(oldPaid===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=oldPaid;}
});
