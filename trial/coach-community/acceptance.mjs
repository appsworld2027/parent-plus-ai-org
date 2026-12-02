import assert from 'node:assert/strict';
import test from 'node:test';
import { createCommunity } from '/candidate/community.mjs';
const coach = {id:'fictional-1',role:'coach',verified:true};
const peer = {id:'fictional-2',role:'coach',verified:true};
const moderator = {id:'fictional-mod',role:'moderator',verified:true};
const unauthorised = [undefined, {...coach,verified:false}, {...coach,role:'parent'}, {role:'coach',verified:true}];

test('private coaching discussion from post through reply', () => {
  const c = createCommunity();
  for (const actor of unauthorised) {
    assert.throws(() => c.list(actor));
    assert.throws(() => c.post(actor,'Private tactics'));
  }
  const {id} = c.post(coach,'  Practice progression  ');
  assert.ok(id);
  c.reply(peer,id,'Start small');
  assert.deepEqual(c.list(coach).map(({id: visibleId,text,authorId,replies}) =>
    [visibleId,text,authorId,replies.map(r => [r.text,r.authorId])]),
    [[id,'Practice progression',coach.id,[['Start small',peer.id]]]]);
  for (const actor of unauthorised) assert.throws(() => c.reply(actor,id,'Denied'));
});

test('moderation is private, restricted and removes the affected discussion', () => {
  const c = createCommunity();
  const {id} = c.post(coach,'Example content');
  const visible = c.post(peer,'Unrelated content');
  for (const actor of unauthorised) assert.throws(() => c.report(actor,id,'Denied'));
  c.report(peer,id,'Example concern');
  assert.throws(() => c.reports(peer));
  assert.throws(() => c.reports({...moderator,verified:false}));
  assert.throws(() => c.hide(peer,id));
  assert.deepEqual(c.reports(moderator).map(({postId,reason,reporterId}) => [postId,reason,reporterId]),
    [[id,'Example concern',peer.id]]);
  assert.ok(!JSON.stringify(c.list(peer)).includes('Example concern'));
  c.hide(moderator,id);
  assert.deepEqual(c.list(coach).map(post => post.id),[visible.id]);
  assert.throws(() => c.reply(coach,id,'Cannot reply'));
});

test('invalid inputs fail and separate communities do not share data', () => {
  const c = createCommunity();
  for (const invalid of ['', '  ', 'a'.repeat(501), null]) {
    assert.throws(() => c.post(coach,invalid));
  }
  const {id} = c.post(coach,'Valid');
  assert.throws(() => c.reply(peer,id,'  '));
  assert.throws(() => c.report(peer,id,'a'.repeat(501)));
  assert.throws(() => c.reply(peer,'unknown','Example'));
  assert.throws(() => c.report(peer,'unknown','Example'));
  assert.throws(() => c.hide(moderator,'unknown'));
  assert.deepEqual(createCommunity().list(coach),[]);
});
