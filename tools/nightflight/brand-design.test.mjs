import test from 'node:test';
import assert from 'node:assert/strict';
import {design,readDesign,pinDesign} from './brand-design.mjs';
const packet={brief:'页声书签可以录音，按住红点播放。书店能提供样书。',feedback:[],groups:{}};
const prior={basis:'source',checks:[{id:'z',input:'9'.repeat(64)}],study:{choice:'一封信也能留话。'},brand:{checks:[],challenge:{objection:'用手机发就行。'},decision:{reason:'先试听这段样书，听清音色再决定。',creative:'允许听样书。'}}};
const category={enough:'一起读时，直接讲就够了。',effort:'录在手机里可以重听，每晚翻到那页还得翻找对应消息。',switch:'把声音留在常翻的那页，下一次翻开时不用再翻手机。',undo:'若家人已把同一条语音置顶且不需换故事，就暂不建议添置。',proof:'按住红点播放',front:'只听一次用手机就好，每晚读到这页，按书签就省得再找语音。'};
const idea={tension:'人不在也想陪读，又不想多交代一项任务。',anchor:'按住红点播放',creative:'把红点变成句号，让句子读到句号时接上家人的声音。',service:'建议店员帮家长试录一次开头，试听后决定是否带走。',resources:'需书店同意，另排人员和授权清除录音，无法保障就不上线。',experience:'给读者选一段样书，停在句号时按红点，听下一句。'};
const edit={role:'页声让故事在红点处换个人接着读。',risk:'句号不易辨认，容易被当做印刷。',scene:'指尖按下红点，另一人接上一句。',ritual:'在标点处换成录音接话。',benefit:'读者知道下一句能不能接上。',servicePlan:'另请店长同意后才能试录。'};
const review={audit:'手指按住才能听到声音，检查能否持续按住。',practice:'当场按住读完一句，松手听不到就停。',gain:'先听到一整句话，知道长度是否合适。',verdict:'advance',delta:'普通试听只确认音色，读到换人的位置才能发现交接是否自然。',copy:'同样照做后便利会消失，红点与句号的关系仍可争取记忆。',control:'随机分组，普通试听对比读到一半按下，记录试听人数。',metric:'付费选本品人数除以每组全部入组人数，含弃购者。',stop:'若只有试听变多，撤回影响付费的判断。',serviceTest:'批准后单独对比有无试录帮助，记录能否自行完成和店员耗时。'};
const offer={front:'纸条能留字，读到这里想听原声，按一下书签，省得解锁再找语音。',invite:'在页声的红点上按一下，听谁来接下一句。',scene:edit.scene,action:'读到句号，按下红点。',limit:'不能证明一定能接上每个人的停顿。',control:'两版样书交替陈列，统计每组试听人数除以总人数。',metric:review.metric,stop:review.stop};
async function run(patch={},duplicate=false){
 const rows=[category,idea,edit,review,offer],seen=[];
 const result=await design({packet,prior,call:async(_p,_i,_s,t)=>{
  const i=seen.length,raw={...rows[i],...patch[i]};seen.push(JSON.parse(t.context));t.validateResponse(raw);
  return {parsedOutput:raw,threadId:duplicate?'z':'call'+i,model:'test',inputPacketHash:String(i+1).repeat(64)};
 }});
 return {result,seen};
}
test('先冻结品类价值，构思看不到原演示，裁判同时看新旧与反例，精简不可丢掉品类',async()=>{
 const {result,seen}=await run();
 assert.equal(seen.length,5);
 assert.equal(seen[4].role,edit.role);
 assert(!JSON.stringify(seen.slice(0,2)).includes(prior.brand.decision.creative));
 assert.deepEqual(seen[1].category,category);assert.deepEqual(seen[2].idea,idea);
 assert.equal(seen[3].edit.role,edit.role);assert.equal(seen[3].idea,undefined);
 assert.equal(seen[3].previous.creative,prior.brand.decision.creative);
 assert.deepEqual(readDesign(result,prior,packet.brief).category,category);
 assert.deepEqual(pinDesign({insight:'被精简',brandRole:'旧稿'},result),{insight:offer.front,brandRole:offer.invite});
 for(const key of ['category','idea','edit','review','offer']){
  const changed=structuredClone(result);changed[key].added='xx';
  assert.throws(()=>readDesign(changed,prior,packet.brief));
 }
 await assert.rejects(run({},true));
 assert.throws(()=>readDesign(result,{...prior,basis:'other'},packet.brief));
});
test('拒绝伪造属性、将创意与服务重写成试用、许诺已开通服务、用试听代付款',async()=>{
 for(const patch of [{4:{metric:'观察谁听过。'}},{4:{invite:'页声获批后可上门代录。'}},{4:{control:'顾客都很开心。'}},{0:{proof:'一键转发'}},{1:{anchor:'专属芯片'}},{1:{creative:idea.experience}},{1:{service:'现已推出免费录制服务。'}},{2:{servicePlan:'现已提供试录服务。'}},{3:{practice:'获批后让人代录。'}},{3:{gain:'只靠售后服务。'}},{3:{metric:'试听人数除以路人。'}},{2:{role:'页声是同类唯一的读书人。'}},{3:{stop:'只要试听多就可以。'}}])await assert.rejects(run(patch));
 const {result}=await run({3:{verdict:'keep'}});
 assert.equal(result.role,prior.brand.decision.reason);
 assert.throws(()=>readDesign({...result,role:edit.role},prior,packet.brief));
 const open=await run({3:{verdict:'open'}});
 assert.match(open.result.role,/不足/);
});
