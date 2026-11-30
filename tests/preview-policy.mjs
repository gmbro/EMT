import test from 'node:test';
import assert from 'node:assert/strict';

test('a device prefix can translate an independent word but cannot guess a partial name or amount',async()=>{
 const {canStartLocalPrefix}=await import('../src/preview-policy.mjs');
 for(const word of ['We','I','Thanks!','Yes'])assert.equal(canStartLocalPrefix(word),true);
 for(const word of ['W','approv','May','bank','15','$',''])assert.equal(canStartLocalPrefix(word),false);
});
