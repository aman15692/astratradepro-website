import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequest} from '../src/api/ai-explain.js';
let calls=0, last;
const env={AI:{run:async (_model,options)=>{calls++;last=options;return {response:'Advisory test reply'};}}};
const req=(body,ip='192.0.2.1')=>new Request('https://example.test/api/ai-explain',{method:'POST',headers:{'content-type':'application/json','CF-Connecting-IP':ip},body:JSON.stringify(body)});
test('valid telemetry, no arbitrary fields forwarded',async()=>{let r=await onRequest({request:req({card_id:'why_no_signal',context:{mode:'PAPER',avg_adx:21,secret:'never-forward-this'}}),env});assert.equal(r.status,200);assert.ok(!JSON.stringify(last).includes('never-forward-this'));assert.ok(JSON.stringify(last).includes('PAPER'));});
test('invalid card and oversized body never reach AI',async()=>{let n=calls;assert.equal((await onRequest({request:req({card_id:'invalid',context:{}}),env})).status,400);assert.equal((await onRequest({request:req({card_id:'why_no_signal',context:{x:'a'.repeat(5000)}}),env})).status,413);assert.equal(calls,n);});
test('per-isolate request budget returns fallback',async()=>{for(let i=0;i<8;i++) assert.equal((await onRequest({request:req({card_id:'why_no_signal',context:{}},'192.0.2.2'),env})).status,200);assert.equal((await onRequest({request:req({card_id:'why_no_signal',context:{}},'192.0.2.2'),env})).status,429);});
