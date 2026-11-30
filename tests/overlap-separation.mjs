import test from 'node:test';
import assert from 'node:assert/strict';
import {missingVoiceIndex,separatedInsertion,checkedDollarAmount,sharedTail,moneyCorrection} from '../src/overlap-separation.mjs';

const anchor='We have not approved the contract.', extra='The budget is $15,000.';
test('use measured onset order and keep the duplicate spoken anchor',()=>{
  assert.deepEqual(separatedInsertion(anchor,[anchor,extra],extra),{before:[],after:[extra]});
  assert.deepEqual(separatedInsertion(anchor,[extra,anchor],extra),{before:[extra],after:[]});
  assert.equal(missingVoiceIndex(anchor,[anchor,anchor]),-1);
  const repeated=anchor+' '+anchor;
  assert.deepEqual(separatedInsertion(repeated,[repeated,extra],extra),{before:[],after:[extra]});
});
test('reject corrections to negation or unsupported numbers',()=>{
  assert.equal(separatedInsertion(anchor,[anchor,extra],extra.replace('15','50')),null);
  assert.equal(missingVoiceIndex(anchor,[anchor.replace('not ',''),extra]),-1);
});
test('require agreement about the value and currency across both audio tails',()=>{
  const base='The budget is 15,000.';
  assert.equal(checkedDollarAmount(base,extra,'The budget is 15000 dollars.'),extra);
  for(const conflict of ['The budget is €15,000.','The budget is $50,000.','The budget is 15,000.']){
    assert.equal(checkedDollarAmount(base,extra,conflict),'');
  }
  assert.equal(checkedDollarAmount('The budget is 16,000.',extra,extra),'');
  assert.equal(sharedTail(new Float32Array(32000),new Float32Array(32000),.65),null);
});

test('repair only the corroborated amount, preserving units, qualifiers and other numbers',()=>{
  const wrong='The budget is $16,000.';
  assert.equal(moneyCorrection(wrong,extra,'The budget is 15,000.',extra),extra);
  assert.equal(moneyCorrection(wrong,'','The budget is 15,000.','The budget is 15,000.'),'');
  assert.equal(moneyCorrection(wrong,extra,extra,'The budget is $50,000.'),'');
  assert.equal(moneyCorrection(wrong,extra,extra,'The budget is €15,000.'),'');
  assert.equal(moneyCorrection(wrong,extra,'The budget is not $15,000.',extra),'');
});

import {reviewedMoneyRow} from '../src/overlap-separation.mjs';
test('recover price and next sentence only when the captured prefix and both replays agree',()=>{
  const merged={original:'The budget is '+anchor,numberUncertain:true,interimReview:extra};
  const replay=[anchor,extra,anchor].join(' ');
  assert.deepEqual(reviewedMoneyRow(merged,replay,replay),{original:extra,suffix:anchor});
  assert.equal(reviewedMoneyRow(merged,replay,extra),null);
  assert.deepEqual(reviewedMoneyRow({original:extra.replace('15','16')},replay,replay),{original:extra});
});

import {repeatedOpening} from '../src/overlap-separation.mjs';
test('recover the first occurrence when the earlier stem says the closing sentence twice',()=>{
  const twice=anchor+' '+anchor, rows=[extra,anchor];
  assert.equal(repeatedOpening(rows,[twice,'The budget is 15,000.'],twice),anchor);
  assert.equal(repeatedOpening(rows,[twice,'The budget is 16,000.'],twice),'');
  assert.equal(repeatedOpening(rows,[twice,extra],anchor),'');
  assert.equal(repeatedOpening(rows,[extra,twice],twice),'');
});
