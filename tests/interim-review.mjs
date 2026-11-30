import assert from 'node:assert/strict';
import test from 'node:test';
import {createInterimReview} from '../src/interim-review.mjs';
function review(partial,final){
 const r=createInterimReview();
 for(const text of [partial,partial])r.observe({interimInputTranscription:{text}});
 r.observe({inputTranscription:{text:final}});
 return r.finish();
}
test('retains repeated omitted sentences for review without changing the authoritative result',()=>{
 const original='We have not approved. The budget is $15,000. Please confirm.';
 assert.equal(review(original,'The budget is $15,000.'),original);
 assert.equal(review(original,original),'');
});
test('corrected polarity, unfinished finals and ambiguous repeats do not create a review reconstruction',()=>{
 for(const final of ['We approved.','We have not approved','Yes.'])
 assert.equal(review('Yes. We have not approved. Yes.',final),'');
});
