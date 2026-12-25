import test from 'node:test';
import assert from 'node:assert/strict';
import {checkGround,renewal,ruleId} from './editorial-policy.mjs';
import {decisionsOf} from './book-director.mjs';
import {baseSlots,directorScope} from './whole-book.mjs';
const r={slides:baseSlots.map(slot=>({slot,title:'体验点',body:'全天都能报名',notes:'开放日均可预约。'})),plan:{policy:ruleId,slots:baseSlots}};
const log={slots:baseSlots,issues:[],plan:r.plan,fingerprints:baseSlots.map(()=>({body:'same',page:'unchanged'}))};
const verdict={thesis:'画面和体验位置相符',edits:[],retakes:[],reframe:[],cuts:[],hold:[],advice:[]};
const proof={kind:'事实',quote:'全天都能报名',harm:'顾客可能在停业时到店',basis:'周末开放'};
const change={slot:7,why:'全天与简报限定冲突',field:'body',change:'注明开放时段',...proof};
test('advice stays visible without triggering a new rewrite; later cuts cannot reopen a finished book',()=>{
 const input={...verdict,advice:[{slot:7,why:'略长',change:'用短句'}]};
 const d=decisionsOf(input,log,r,2,log);
 assert.equal(d.ready,true);
 assert.equal(d.advice.length,1);
 assert.throws(()=>decisionsOf({...input,cuts:[{slot:2,into:3,why:'与产品重复'}]},log,r,2,log));
 assert.notEqual(directorScope(log,d),directorScope(log,{...d,advice:[]}));
});
test('a proved contradiction can still block delivery; ungrounded rewrites cannot pass validation',()=>{
 const decide=(item,prior)=>decisionsOf({...verdict,edits:[item]},log,r,prior?2:1,prior,'周末开放');
 assert.equal(decide(change,log).ready,false);
 assert.throws(()=>decide({...change,quote:'听说全天营业'}));
 assert.throws(()=>decide({...change,kind:'审美'}));
 assert.throws(()=>decide({...change,basis:'多写几个词'},log));
 assert.throws(()=>decide({...change,harm:''}));
});
test('renumbering does not generate new evidence; repeated unresolved harm is still actionable',()=>{
 const prev={...log,issues:[{slot:7,level:'P0',role:'logic',problem:'营业时间'}]};
 assert.equal(renewal(prev,7,{page:'unchanged'}),'待复核');
 assert.equal(renewal(log,7,{page:'unchanged'}),'沿用');
 assert.equal(renewal(log,7,{page:'new'}),'重读');
 assert.doesNotThrow(()=>checkGround(proof,r.slides[6],'周末开放','沿用'));
 assert.throws(()=>checkGround({...proof,basis:proof.quote},r.slides[6],'周末开放','沿用'));
});

import {stablePage} from './whole-book.mjs';
import {unresolved} from './full-contract.mjs';
import {bindIssue} from './editorial-policy.mjs';
test('a shorter part of the challenged phrase is not an independent fact',()=>{
 assert.throws(()=>checkGround({...proof,basis:'全天'},r.slides[6],[r.slides[6].body],'沿用'));
});
test('upstream stops must be grounded on the actual page',()=>{
 const run=hold=>decisionsOf({...verdict,hold},log,r,1);
 assert.throws(()=>run('主观感觉'));
 assert.equal(run([{...proof,slot:7,why:'上游简报冲突'}]).block.slot,7);
});
test('unrelated edits cannot close a text or image defect raised by the three readers',()=>{
 const row=r.slides[6],finger=(s,id)=>stablePage(s,{images:[{key:id}]},[{sha256:id}]);
 const item={page:1,operation:'note',target:'layout',slot:7,role:'copy',level:'P0',ground:proof};
 const after=(issue,slide,pic)=>unresolved({slots:[7],issues:[bindIssue(issue,row)],fingerprints:[finger(row,'old')]},[],[],[7],[finger(slide,pic)]);
 assert.equal(after(item,{...row,notes:'修别处'},'old').length,1);
 assert.equal(after(item,{...row,body:'仅限周末'},'old').length,0);
 const visual={...item,role:'craft',ground:{...proof,kind:'画面',quote:row.title}};
 assert.equal(after(visual,{...row,notes:'修别处'},'old').length,1);
 assert.equal(after(visual,row,'new').length,0);
});

import {inquiry,resolveAppeals,requireRouting} from './editorial-policy.mjs';
import {createHash} from 'node:crypto';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
function dispute(){
 const slide={title:'下雨再看',body:'猫正转过头',notes:'窗外有鱼'};
 const preview=hash('actual');
 const item={level:'P0',page:1,slot:7,role:'craft',target:'layout',operation:'note',problem:'没有猫',ground:{kind:'画面',quote:'猫正转过头',harm:'误认'}};
 const book={pages:[hash([slide.title,slide.body,slide.notes,preview])],previews:[preview],slots:[7],receipts:[{completionId:'old'}],issues:[item]};
 const proof=(id,row)=>{const value={P1:{T1:row.P1}};return {result:value,inputs:[preview],receipt:{model:'m',requestId:id,images:1,inputPacketHash:hash(id)},sha256:hash(value)}};
 const blind=proof('one',{P1:{match:'相符',quote:'猫正转过头',observed:'画面左下角的花猫回头，眼睛朝向窗户'}}),
 judge=proof('two',{P1:{decision:'撤回',quote:'窗外有鱼',counter:'窗左下角可以看见花猫回头看向鱼，原票忽略了左侧'}});
 const evidence={raw:book.issues,material:{P1:slide},blind,judge,round:1};
 return {book,evidence,item};
}
test('独立复核须锚定当前实页、两次独立调用和可回查的反证',()=>{
 const {book,evidence}=dispute();
 assert.deepEqual(inquiry(book.issues),[1]);
 assert.deepEqual(resolveAppeals(book,evidence,1),[]);
 assert.equal(evidence.raw.length,1);
 for(const change of [b=>b.previews[0]='别页',b=>b.slots[0]=9,b=>b.receipts[0].completionId='two']){
  const b=structuredClone(book);change(b);assert.throws(()=>resolveAppeals(b,evidence,1));
 }
 for(const change of [e=>e.judge.receipt.requestId='one',e=>e.round++,e=>e.blind.result.P1.T1.quote='改字',e=>delete e.judge]){
  const alt=structuredClone(evidence);change(alt);assert.throws(()=>resolveAppeals(book,alt,1));
 }
});
test('独立复核不能放行上游、事实、总监或不确定的意见',()=>{
 const {book,evidence,item}=dispute();
 for(const update of [{slot:12},{slot:10},{operation:'hold'},{role:'director'},{target:'visual'},{ground:{kind:'事实'}},{level:'P1'}])
  assert.deepEqual(inquiry([{...item,...update}]),[]);
 for(const [key,update] of [['blind',{match:'存疑'}],['judge',{decision:'保留'}],['judge',{quote:'不存在的证据'}],['blind',{observed:''}]]){
  const alt=structuredClone(evidence);Object.assign(alt[key].result.P1.T1,update);alt[key].sha256=hash(alt[key].result);
  assert.deepEqual(resolveAppeals(book,alt,1),book.issues);
 }
});

test('旧稿沿用的原票失去本页摘录时，不因两次模型肯定而放行',()=>{
 const {book,evidence}=dispute();
 evidence.raw[0].ground.quote='上一版才有的句子';
 assert.deepEqual(resolveAppeals(book,evidence,1),book.issues);
});

import {appealable} from './full-contract.mjs';
test('未改变争议内容时不能换轮次重新抽票，换页码和改无关文字都无效',()=>{
 const {book,evidence,item}=dispute();
 item.targets=['art'];
 const prev={issues:[{...item,page:2}],slots:[2,7],fingerprints:[{},{art:'photo',body:'caption'}]};
 book.fingerprints=[{art:'photo',body:'other'}];
 const pages=appealable(book,prev,book.issues);
 assert.deepEqual(pages,[]);
 assert.throws(()=>resolveAppeals(book,evidence,1,pages));
 book.fingerprints[0].art='replacement';
 assert.deepEqual(appealable(book,prev,book.issues),[1]);
 assert.deepEqual(appealable(book,undefined,book.issues),[1]);
});

test('同页只反证一项不能撤回两项，替换评审输入和上游混填会被拦截',()=>{
 const {book,evidence,item}=dispute();
 assert.throws(()=>requireRouting([{...item,target:'visual'}]));
 assert.throws(()=>requireRouting([{...item,operation:'hold'}]));
 requireRouting([item,{...item,target:'visual',operation:'hold'}]);
 assert.throws(()=>resolveAppeals(book,{...evidence,blind:{...evidence.blind,inputs:[hash('other')]}},1));
 evidence.raw.push({...item,problem:'另一条问题'});
 assert.throws(()=>resolveAppeals(book,evidence,1));
 for(const proof of [evidence.blind,evidence.judge]){
   proof.result.P1.T2={...proof.result.P1.T1};
   proof.sha256=hash(proof.result);
 }
 evidence.judge.result.P1.T2.decision='存疑';evidence.judge.sha256=hash(evidence.judge.result);
 assert.deepEqual(resolveAppeals(book,evidence,1),book.issues);
});
test('原票同一句话从事实换成逻辑时，仍保留上一轮的事实票',async()=>{
 const {unresolved}=await import('./full-contract.mjs');
 const {book,item}=dispute();
 const first={...book,issues:[{...item,ground:{...item.ground,kind:'事实'}}]};
 const later=unresolved(first,book.issues,book.pages,book.slots);
 assert.deepEqual(later.map(x=>x.ground.kind),['画面','事实']);
});

test('三岗的可修画面问题逐类纳入复核',()=>{
 const {item}=dispute();
 for(const operation of ['note','text','gallery','comparison','reflow','rhythm','shadows'])
  assert.deepEqual(inquiry([{...item,operation}]),[1]);
});

test('揭晓逻辑可引用本案既定编排原话。不能拿计划证明产品事实、上一轮批注或编造的改述',()=>{
 const story={hidden:'先看到动作，完整海报才揭晓预约地点。',answer:'第一次看到店名和周末活动。'};
 const draft={...r,plan:{...r.plan,origin:{cue:{reveal:12}},story}};
 const prior={...log,plan:draft.plan};
 const decide=(patch={})=>decisionsOf({...verdict,edits:[{...change,kind:'逻辑',basis:story.hidden,...patch}]},prior,draft,3,prior);
 assert.equal(decide().ready,false);
 assert.throws(()=>decide({kind:'事实'}));
 assert.throws(()=>decide({basis:'我记得原来计划是不能展示商家信息'}));
 assert.throws(()=>decide({quote:'海报没问题'}));
});
