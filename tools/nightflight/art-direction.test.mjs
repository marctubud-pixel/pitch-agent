import test from 'node:test';
import assert from 'node:assert/strict';
import {planBooks} from './art-direction.mjs';

test('art direction belongs to the strategy, survives a pitch rerank and remains distinct on ties',()=>{
 const rows=[
  {id:'C',focalPoint:'使用者的反应',arrangement:'环境全景'},
  {id:'A',focalPoint:'真实的使用动作',arrangement:'主观视角'},
  {id:'B',focalPoint:'品牌专属意象',arrangement:'单一物件的视觉双关'},
 ];
 const a=planBooks(rows);
 assert.deepEqual(a.map(r=>r.id),['essay','sequence','poster']);
 assert.equal(new Set(a.map(x=>x.font)).size,3);
 assert.deepEqual(planBooks(rows.toReversed()),a.toReversed());
 const tie=rows.map(({id})=>({id}));
 assert.equal(new Set(planBooks(tie).map(x=>x.id)).size,3);
 assert.deepEqual(planBooks(tie).toReversed(),planBooks(tie.toReversed()));
 assert.throws(()=>planBooks([rows[0],rows[0],rows[2]]));
});
