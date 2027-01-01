import { test } from 'node:test';
import assert from 'node:assert/strict';
import { codeFromInput, codeFromLink, joinLink, joinMessage } from './joinLink.ts';

test('a join link gives its code; anything else gives nothing', () => {
  assert.equal(codeFromLink(joinLink('ABCD-EFG2')), 'ABCD-EFG2');
  assert.equal(codeFromLink('since:///join?code=abcdefg2&x=1'), 'ABCD-EFG2');
  for (const other of [null, '', 'since://', 'since://join', 'since://join?code=', 'since://join?code=ABCD-EFG23', 'since://joiner?code=ABCD-EFG2', 'https://example.com/join?code=ABCD-EFG2', 'since://join?code=ABCD-EF01']) {
    assert.equal(codeFromLink(other), null, String(other));
  }
});

test('the box takes a typed code, or the whole message', () => {
  assert.equal(codeFromInput('abcd-e'), 'ABCD-E');
  assert.equal(codeFromInput(joinMessage('ABCD-EFG2')), 'ABCD-EFG2');
  assert.equal(codeFromInput('Here it is: wxyz-2345 ok'), 'WXYZ-2345');
  assert.equal(codeFromInput(' not a code at all'), 'NOT A COD');
});
