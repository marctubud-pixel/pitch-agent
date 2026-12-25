import test from 'node:test';
import assert from 'node:assert/strict';
import {artSystems, designRoles, baseSlots, slotsOf, eligibleCuts, realign, nextSlots, applyDirection, directorEvidence, directorScope} from './whole-book.mjs';
import {fullIntact, completeReview, unresolved, reviewedPage, receiptScope} from './full-contract.mjs';
const designs=Array.from('ABC',(label,i)=>({label:'一页'+label,reason:'来源于实际海报里动作和背景的关系',lens:'抓拍夜间店堂里的人物',voice:'从误解出发，突出动词',paper:'#fafaf3',ink:'#162639',accent:['bb2811','11663e','3612cf'][i],font:['Songti SC','PingFang SC','Hiragino Sans GB'][i],layout:['right','left','inset'][i],ratio:56,margin:66,scale:84,photo:['place','before','after'][i],rhythm:designRoles.map((_,j)=>['stage','band','wide','reading','right','left'][(i+j)%6])}));
const art=()=>artSystems(designs,designs.map((_,id)=>({id:'id'+id})));
test('AI art is tied to source id, controls geometry, light and type, and never executes markup',()=>{
 const d=art();assert.equal(d[2].strategyId,'id2');assert.equal(d[0].design.accent,'BB2811');
 assert.throws(()=>artSystems([designs[0],designs[0],designs[0]],[{id:'A'},{id:'B'},{id:'C'}]));
 assert.throws(()=>artSystems(designs.map(x=>({...x,font:'url(x)'})),[{}, {}, {}]));
});
test('physical page numbers follow deletions, previous must-fix cannot move or disappear',()=>{
 const slots=nextSlots(baseSlots,[2,5,11]);
 assert.equal(slots.indexOf(12),8);
 assert.throws(()=>nextSlots(slots,[12]));
 assert.throws(()=>nextSlots(baseSlots,[6,4,5]));
 assert.throws(()=>nextSlots(baseSlots,[9,9]));
 const prev=[{level:'P0',role:'logic',operation:'text',target:'layout',page:12,problem:'纸张'}];
 const changed=realign(prev,baseSlots,slots);
 assert.equal(changed[0].page,9);
 assert.equal(unresolved({issues:prev,pages:baseSlots,slots:baseSlots},[],slots,slots)[0].page,9);
 assert.throws(()=>realign([{...prev[0],page:2}],baseSlots,slots));
});
test('only optional redundant content can leave a book; keep the original evidence and every critical page',()=>{
 assert(!eligibleCuts.includes(12));
 const slides=baseSlots.map(slot=>({title:'页'+slot,body:'x',notes:'原稿'+slot,slot}));
 const output=applyDirection(slides,[{slot:5,into:6,why:'具名同类证据已说明产品差异'}]);
 assert.equal(output.length,19);assert(output[4].notes.includes('原稿5'));assert.equal(slides[5].notes,'原稿6');
 assert.throws(()=>applyDirection(slides,[{slot:5,into:5,why:'x'}]));
 assert.throws(()=>slotsOf({slides:[{slot:1},{slot:2}]}));
});

import {stablePage} from './whole-book.mjs';
test('when a figure is cut twice a source follows its host page',()=>{
 const rows=baseSlots.map(slot=>({slot,notes:slot===5?'差别　资料来源　https://domain.invalid/p':'讲稿',title:'标题',body:'正文'}));
 const next=applyDirection(rows,[{slot:5,into:9,why:'同意合并'}]);
 const last=applyDirection(next,[{slot:9,into:8,why:'可精简'}]);
 assert.match(last.find(x=>x.slot===8).notes,/https:\/\/domain\.invalid\/p/);
 assert.equal(last.length,18);
});
test('renumbering, deleting a preceding research page or polishing another field does not resolve a reported flaw',()=>{
 const rows=baseSlots.map(slot=>({slot,notes:'错字',body:'正文',title:'标题'}));
 const after=applyDirection(rows,[{slot:5,into:16,why:'保留资料'}]);
 const values=rows=>rows.map(s=>stablePage(s,{},[]));
 const previous={slots:baseSlots,issues:[{slot:16,role:'director',level:'P0',field:'notes',target:'layout',operation:'note',problem:'漏写',page:16}],
  pages:baseSlots.map(n=>'old '+n),fingerprints:values(rows)};
 const pending=()=>unresolved(previous,[],after.map((_,i)=>'new '+i),slotsOf({slides:after}),values(after));
 assert.equal(pending()[0].page,15);
 after[14].body='另一句';assert.equal(pending().length,1);
 after[14].notes='完成修复';assert.equal(pending().length,0);
});

import {decisionsOf} from './book-director.mjs';
test('irregular desktop model instructions are rejected before caching',()=>{
 const clean={thesis:'无冗余',cuts:[],edits:[],retakes:[],reframe:[],hold:''};
 const run=patch=>decisionsOf({...clean,...patch},{slots:baseSlots,issues:[]},{},1);
 assert.equal(run({}).ready,true);
 assert.throws(()=>run({reframe:[4]}));
 assert.throws(()=>run({edits:[{slot:14,why:'误导',change:'核对',field:'xyz'}]}));
 assert.throws(()=>run({retakes:[2,3,14].map(slot=>({slot,prompt:'现场',why:'缺失'}))}));
});

test('research footers retain whole institution names and never clip a word or surrogate',async()=>{
 const {sourceFor,refreshSource}=await import('./full-layout.mjs');
 const f={source:'International Research Association《Annual Review》',url:'https://example.org/press',year:'2024'};
 const page={source:f.source.slice(0,32)+'  /  2024',notes:'发现。　资料来源　'+f.source+'　'+f.url+'　边界。'};
 assert.equal(sourceFor(f),'International Research Association  /  2024');
 const old=structuredClone(page);
 refreshSource(page,[{...f,url:'https://example.org'}, {...f,source:'第二个机构'}]);
 assert.deepEqual(page,old);
 refreshSource(page,[f]);
 assert.equal(page.source,sourceFor(f));
 assert.equal(page.notes,old.notes);
 const long={...f,source:'研究机构'.repeat(30)};
 assert.equal(sourceFor(long),'example.org  /  2024');
 assert.equal(sourceFor({...long,url:'invalid'}),'完整出处见讲稿  /  2024');
});
test('notes reaching the model limit must end in a complete sentence',async()=>{
 const {checkNotes}=await import('./full-layout.mjs');
 assert.throws(()=>checkNotes([{notes:'场'.repeat(108)+'如果'}],110),/完整/);
 assert.throws(()=>checkNotes([{notes:'场'.repeat(108)+'…'}],110),/完整/);
 checkNotes([{notes:'场'.repeat(107)+'。”'},{notes:'一段简洁讲稿'}],110);
});

test('repair instructions apply to the editable prefix and carry the original qualifiers',async()=>{
 const {editingGuide,editPage}=await import('./full-refine.mjs');
 const pages=baseSlots.map(slot=>({slot,title:'第'+slot+'个想法',body:'有人不愿排队。',notes:'没看到入口，不知道往哪走。　补充依据　已有个案。　资料来源　机构　https://example.org'}));
 const issue={role:'director',field:'notes',page:7,problem:'需标明假设'};
 const guide=editingGuide(pages[6],[issue]);
 assert.equal(guide.notes.可编辑,'没看到入口，不知道往哪走。');
 assert.equal(guide.notes.限定词顺序,'没|不');
 const prior=guide.notes.可编辑;
 const logs=[];
 assert.equal(editPage(pages,7,[{field:'notes',before:prior,after:'看不到入口。'}],logs,[issue]).length,1);
 assert.equal(logs.length,0);
 assert.equal(editPage(pages,7,[{field:'notes',before:'已有个案。',after:'全部如此。'}],logs,[issue]).length,1);
 assert.equal(logs.length,0);
 assert.deepEqual(editPage(pages,7,[{field:'notes',before:prior,after:'我们假设有人没看到入口，不知道往哪走。'}],logs,[issue]),[]);
 assert.equal(logs.length,1);
 assert(pages[6].notes.endsWith('　补充依据　已有个案。　资料来源　机构　https://example.org'));
});
test('a corrected publisher changes the rendered page fingerprint but not body or notes',async()=>{
 const {stablePage}=await import('./whole-book.mjs');
 const x={title:'标题',body:'正文',notes:'讲稿',source:'Institution Nam'};
 const a=stablePage(x,{},[]),b=stablePage({...x,source:'Institution Name'},{},[]);
 assert.notEqual(a.page,b.page);
 assert.equal(a.body,b.body);assert.equal(a.notes,b.notes);
});

test('a blocked single-field reader edit goes back to the editor once and cannot clear unrelated defects',async()=>{
 const {editingGuide,editPage,revisionRequest}=await import('./full-refine.mjs');
 const pages=baseSlots.map(slot=>({slot,title:'标题'+slot,body:'减少陈列，突出制作。',notes:'有空再来一次。'}));
 const issue={role:'copy',level:'P0',target:'layout',operation:'text',targets:['body'],page:5,problem:'展示与策略冲突'};
 const art={...issue,role:'craft',operation:'note',targets:['art']};
 const faults=[issue,art,{...issue,role:'logic'}];
 const guide=editingGuide(pages[4],faults);
 assert.equal(guide.body.必改,true);
 assert.equal(guide.notes.必改,false);
 for(const change of [{level:'P1'},{target:'visual'},{operation:'hold'},{targets:['body','art']},{targets:['source']}]){
   assert.equal(editingGuide(pages[4],[{...issue,...change}]).body.必改,false);
 }
 const edits=[{field:'body',before:'减少陈列',after:'不作陈列'}];
 const applied=[];
 const missed=editPage(pages,5,edits,applied,faults);
 assert.deepEqual(missed.map(x=>x.field),['body']);
 assert.equal(applied.length,0);
 assert.match(revisionRequest(missed,edits),/body.*限定词.*不/u);
 assert(!revisionRequest(missed,edits).includes('https:'));
 assert.equal(pages[4].body,'减少陈列，突出制作。');
 assert.equal(editPage(pages,5,[{...edits[0],after:'舍去陈列'}],applied,faults).length,0);
 assert.equal(applied[0].field,'body');
 assert.equal(editPage(pages,5,[],[],[art]).length,0);
});
