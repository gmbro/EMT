import test from 'node:test';
import assert from 'node:assert/strict';
import {verifiedInsertions} from '../src/sentence-recovery.mjs';
const a='We have not approved the contract.',b='The budget is $15,000.';
const turn=[a,b,a].join(' ');
test('restores identical sentences on both sides of a unique budget anchor',()=>{
  assert.deepEqual(verifiedInsertions(turn,b,turn),{before:[a],after:[a]});
});
test('rejects conflicting polarity, numbers and ambiguous positions',()=>{
  assert.equal(verifiedInsertions(turn,b,turn.replaceAll('not approved','approved')),null);
  assert.equal(verifiedInsertions(turn,b,turn.replace('15,000','50,000')),null);
  assert.equal(verifiedInsertions(turn,a,turn),null);
});

import {sparseEnglishTurn} from '../src/sentence-recovery.mjs';
test('only requests a blind replay for substantial voiced audio with sparse English text',()=>{
  assert.equal(sparseEnglishTurn('The budget is $15,000.',60000),true);
  assert.equal(sparseEnglishTurn('The budget is $15,000.',20000),false);
  assert.equal(sparseEnglishTurn('예산은 $15,000입니다.',60000),false);
});
