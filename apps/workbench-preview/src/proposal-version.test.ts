import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import type {Artifact,Project,TeamRoute} from '../nightflight/src/live';
import {proposalFiles,proposalVersion} from '../nightflight/src/components/proposalVersion';
import {PlansGallery} from '../nightflight/src/components/ProposalDesk';
import {SelectedBook} from '../nightflight/src/components/SelectedBook';
import {MediaStageOutput} from '../nightflight/src/components/MediaStageOutput';
import {proposalDownload} from '../nightflight/src/components/proposalDownload';
import {TeamProposal} from '../nightflight/src/components/TeamProposal';

const book=(key:TeamRoute['key'],pptx=key+'.pptx'):TeamRoute=>({
  key,theme:'方案'+key,pptx,why:'创意',kv:key+'.png',
  slides:[{preview:key+'-1.png',title:'封面',notes:''}],
});
const routes=[book('A'),book('B'),book('C')];
const deck=(name:string):Artifact=>({name,kind:'pptx',stage:'layout',url:'/files/'+name});
function project():Project {
  return {
    id:'sample',title:'样本',mode:'auto',brief:'',revision:1,stage:'final',status:'waiting',
    fullProposal:true,directions:[],events:[],artifacts:routes.map(r=>deck(r.pptx!)),
    creativeTeam:{routes,audit:{blocked:true,refined:true,byRoute:{
      A:{state:'limit',round:4}, B:{state:'hold',round:2}, C:{state:'ready',round:2},
    },reports:[{key:'A　方案A',role:'复核',summary:'',issues:['P2　必改 · 甲','P2　必改 · 乙']}]}},
    delivery:{state:'blocked',cleared:false,reason:'整组有必改项'},
  };
}
function preview(p:Project,active:TeamRoute) {
  return renderToStaticMarkup(createElement(TeamProposal,{p,active,routes,page:0,choose:()=>{},turn:()=>{},review:()=>{}}));
}

describe('三案选择与交付身份',()=>{
  beforeEach(()=>{vi.stubGlobal('location',{origin:'https://example.test'})});
  afterEach(()=>{vi.unstubAllGlobals()});
  it('创意主推仍标必改，另一册复验通过时下载不沿用整组的待核状态',()=>{
    const p=project();
    const gallery=renderToStaticMarkup(createElement(PlansGallery,{p,routes,select:()=>{}}));
    expect(gallery).toContain('创意主推，1 页必改');
    expect(gallery).toContain('备选一，上游待核');
    expect(gallery).toContain('备选二，复验通过 · 未定稿');
    const c=preview(p,routes[2]);
    expect(c).toContain('复验通过 · 未定稿');
    expect(c).toContain('download="【内审稿】C.pptx"');
    expect(c).toContain('下载 C 版内审稿 PPTX');
    expect(c).not.toContain('待核稿');
    expect(proposalFiles(p).map(x=>x.label)).toEqual(['A 案 · 创意主推 · 1 页必改','B 案 · 备选一 · 上游待核','C 案 · 备选二 · 复验通过 · 未定稿']);
  });
  it('锁定后选定的原文件置顶，可继续提意见，其他文件的审读结果不变',()=>{
    const p=project();
    p.focus={key:'C',state:'locked',origin:'base',round:0};
    p.delivery={state:'draft',cleared:false,reason:''};
    const files=proposalFiles(p);
    expect(files[0]).toMatchObject({current:true,label:'C 案 · 当前稿 · 复验通过 · 待意见',url:'https://example.test/files/C.pptx'});
    expect(files[1].label).toBe('A 案 · 备选稿 · 1 页必改');
    expect(p.artifacts[0].name).toBe('A.pptx');
    p.focus.state='pending';
    p.status='failed';
    expect(proposalFiles(p)[0].label).toContain('修改中断');
  });
  it('切到策略对比后仍能区分当前稿与其他两案',()=>{
    const p=project();
    p.focus={key:'C',state:'locked',origin:'base',round:0};
    const plans=routes.map(r=>({...r,commerce:{
      id:r.key,name:r.theme,objective:'',goal:'',occasion:'',tension:'',choice:'',proof:'',
      tradeoff:'',scene:'',arc:'',action:'',metric:'',test:'',
    }}));
    const table=renderToStaticMarkup(createElement(PlansGallery,{p,routes:plans,compare:true,select:()=>{}}));
    expect(table).toContain('三条策略对照');
    expect(table).toContain('当前稿，复验通过 · 待意见');
    expect(table).toContain('备选稿，1 页必改');
  });
  it('只给本次修改的同名产物显示定稿，保留原稿及早期修订',()=>{
    const p=project(), revised=book('A','rev-2.pptx');
    const earlier={...deck('rev-1.pptx'),stage:'final' as const,focusRound:1};
    p.artifacts.push(earlier,{...deck(revised.pptx!),stage:'final'});
    p.focus={key:'A',origin:'base',state:'blocked',round:2,
      result:{book:revised,items:[],changed:[1],receipt:'check',sha256:'digest',reason:''}};
    expect(proposalFiles(p)[0].label).toContain('有待处理项');
    p.focus.state='review';
    p.delivery={state:'review',cleared:false,reason:''};
    expect(proposalFiles(p)[0].label).toBe('A 案 · 当前稿 · 复验通过 · 待你确认');
    p.focus.state='accepted';
    p.status='done';
    expect(proposalFiles(p)[0].label).not.toContain('已定稿');
    p.delivery={state:'accepted',cleared:true,reason:''};
    const files=proposalFiles(p);
    expect(files[0]).toMatchObject({label:'A 案 · 当前稿 · 已定稿',url:'https://example.test/files/rev-2.pptx'});
    expect(files.filter(x=>x.current)).toHaveLength(1);
    expect(files[1].label).toBe('A 案 · 原稿 · 1 页必改');
    expect(files[4].label).toBe('旧修订稿');
    expect(files.slice(1).some(x=>x.label.includes('已定稿'))).toBe(false);
    expect(preview(p,revised)).toContain('download="【定稿】rev-2.pptx"');
    expect(preview(p,routes[0])).toContain('download="【内审稿】A.pptx"');
    expect(renderToStaticMarkup(createElement(SelectedBook,{p,busy:false,act:async()=>true,inspect:()=>{}})))
      .toContain('download="【定稿】rev-2.pptx"');
    expect(proposalDownload(p,files[0].file,true)).toMatchObject({name:'【内审稿】rev-2.pptx',href:'https://example.test/files/rev-2.pptx?history=1'});
    expect(proposalDownload(p,earlier).name).toBe('【内审稿】rev-1.pptx');
    p.delivery={state:'unverified',cleared:false,reason:''};
    expect(preview(p,revised)).toContain('download="【内审稿】rev-2.pptx"');
  });
  it('整组确认有独立的验收记录，不替用户选定单案',()=>{
    const p=project();
    p.creativeTeam!.audit={reports:[],blocked:false,refined:true};
    p.delivery={state:'review',cleared:false,reason:''};
    expect(proposalVersion(p,routes[0]).status).toContain('待你验收');
    p.status='done';
    p.delivery={state:'accepted',cleared:true,reason:''};
    expect(proposalFiles(p).every(x=>!x.current && x.label.includes('三案已验收'))).toBe(true);
    expect(p.artifacts.map(a=>proposalDownload(p,a).name)).toEqual(['【定稿】A.pptx','【定稿】B.pptx','【定稿】C.pptx']);
  });
  it('普通稿自动复验只作内审，人工验收仅标当前文件，退回版即便同名也仍是内审稿',()=>{
    const p=project();
    p.fullProposal=false;
    p.creativeTeam=undefined;
    p.status='done';
    p.artifacts=[deck('【内审稿】提案.pptx')];
    const output=(id:'layout'|'final')=>renderToStaticMarkup(createElement(MediaStageOutput,{p,id,busy:false,act:async()=>true}));
    p.delivery={state:'ready',cleared:true,reason:''};
    p.finalReview={outcome:'ready',protocol:'case-b-1.2.0',auditComplete:true,pptx:p.artifacts[0].name,
      originalPptx:'原稿.pptx',report:'回执.md',contact:'总览.png',rounds:1,changed:0,reason:''};
    expect(output('layout')).toContain('download="【内审稿】提案.pptx"');
    p.delivery.state='accepted';
    p.finalReview.acceptedAt='2026-12-26';
    expect(output('final')).toContain('download="【定稿】提案.pptx"');
    expect(output('layout')).toContain('download="【定稿】提案.pptx"');
    p.finalReturn={returnStage:'layout',reason:'退回'};
    p.versions=[{at:'2026-12-25',stage:'final',artifacts:[...p.artifacts]}];
    expect(output('final')).toContain('?history=1" download="【内审稿】提案.pptx"');
  });
  it('旧项目没有逐案记录时不臆测复验结果，单案文件沿用原名和地址',()=>{
    const p=project();
    p.creativeTeam!.audit=undefined;
    expect(proposalFiles(p).every(x=>x.label.includes('待核验'))).toBe(true);
    p.fullProposal=false;
    p.creativeTeam=undefined;
    p.artifacts=[deck('single.pptx')];
    expect(proposalFiles(p)).toMatchObject([{file:{name:'single.pptx'},label:'',current:false,url:'https://example.test/files/single.pptx'}]);
  });
  it('没有原件或只有失效链接时不生成下载，旧回执不显示通过',()=>{
    const p=project();
    p.delivery={state:'stale',cleared:false,reason:'文件有变动'};
    expect(proposalFiles(p).every(x=>!x.url && x.label.includes('原件待核对'))).toBe(true);
    expect(preview(p,routes[2])).not.toContain('download=');
    p.delivery={state:'accepted',cleared:true,reason:''};
    p.artifacts.pop();
    p.artifacts[0].url='';
    p.artifacts[1].url='https://other.example/file';
    expect(proposalFiles(p)).toHaveLength(2);
    expect(proposalFiles(p).every(x=>!x.url)).toBe(true);
    for(const route of routes){
      expect(preview(p,route)).not.toContain('download=');
      expect(proposalVersion(p,route).status).toBe('原件待核对');
    }
  });
});
