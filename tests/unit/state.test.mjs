import test from 'node:test';
import assert from 'node:assert/strict';
import { restore, initial, randomMix, safePayload, clock } from '../../src/core/state.js';
test('Invalid local storage values have no effect on another scene',()=>{
  const state = restore({scene:'bogus',volume:6,mixes:[{scene:'coast',seed:-1,wind:1.2,rain:0.7},{scene:'dunes',rain:1}]});
  assert.deepEqual(state.mixes[0],{...initial(0),rain:0.7});
  assert.deepEqual(state.mixes[1],initial(1));
  assert.equal(state.scene,'coast');
  assert.equal(state.volume,0.64);
  assert.equal(restore({volume:0}).volume,0);
});
test('Mix presets round-trip, including a channel with no melody',()=>{
  const state=restore();
  state.mixes=state.mixes.map((p,i)=>randomMix(i));
  state.scene='dunes';
  state.mixes[2].melody=0;
  assert.deepEqual(restore(JSON.parse(JSON.stringify(state))),state);
});
test('A postcard preserves arbitrary plain text without closing the data element',()=>{
  const message='</script><h1>海边 & "晚安"</h1>🌙';
  const payload=safePayload({message});
  assert.ok(!payload.includes('<'));
  assert.deepEqual(JSON.parse(payload),{message});
  assert.equal(clock(3601.2),'60:01');
});
