import test from 'node:test';
import assert from 'node:assert/strict';
import {createSpeechStandby} from '../src/standby-speech.mjs';
test('starting capture consumes the prepared connection once and preserves each incoming sentence',async()=>{
 let options;const rows=[];
 const standby=createSpeechStandby(async o=>{options=o;return {stop(){}};},{language:'en-US'});
 const handlers={signal:new AbortController().signal,onFinal:r=>rows.push(r)};
 const live=await standby.claim(handlers);standby.dispose();
 assert.equal(standby.claim(handlers),null);assert.equal(options.signal.aborted,false);
 for(const text of ['First.','Second.','Third.'])options.onFinal(text);
 assert.deepEqual(rows,['First.','Second.','Third.']);await live.stop();
});
test('leaving setup releases the unused socket and prevents a stale claim',()=>{
 let signal;const standby=createSpeechStandby(async options=>{signal=options.signal;},{});
 standby.dispose();assert.equal(signal.aborted,true);
 assert.equal(standby.claim({signal:new AbortController().signal}),null);
});
