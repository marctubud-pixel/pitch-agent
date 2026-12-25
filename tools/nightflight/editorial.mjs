import {buildTalkContext,planTalkPage} from './talk-editor.mjs';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {comparableSeries} from './page-direction.mjs';

// Bind local copywriting to one exact revision, never to a project name or page count.
export function editionKey(plan) {
  return createHash('sha256').update(JSON.stringify([plan.pages,
    [plan.figures,plan.derivatives,plan.peerImages].flatMap(fs=>(fs || []).map(f=>[f.id,f.sha256]))])).digest('hex');
}
export async function readScript(plan,folder) {
  if(!folder) return;
  try {
    const raw=await readFile(join(folder,editionKey(plan)+'.json'),'utf8');
    if(raw.length>524288) throw Error('现场编辑稿过大');
    return JSON.parse(raw);
  } catch(e) {
    if(e.code!=='ENOENT') throw e;
  }
}

const short=s=>Array.from(s).length;
function automatic(page) {
  const {role,points,title,figures=[]}=page;
  // Keep chart denominators, labels, comparisons, figure bindings and slogans as units.
  const cues=points.filter(s=>s!==title && s!=='主标 · '+title);
  const base={title,points,cues:cues.length?cues:[title]};
  const compact=(lines,layout)=>[{...base,points:lines,layout}];
  if (role==='direction' && figures.length===1 && !page.imageSide) {
    const main=points.filter(s=>/^主标 · /u.test(s));
    const sub=points.filter(s=>/^副标 · /u.test(s));
    if(main.length===1 && sub.length===1 && short(main[0])<=25 && short(sub[0])<=42)
      return [{...base,title:main[0].slice(5),points:[sub[0].slice(5)],layout:'headline',
        cues:[...new Set([title,...cues])]}];
  }
  if (role==='compare' && figures.length>=2 && points.length===figures.length+1 &&
      /建议|首选|主推/u.test(points.at(-1)) && short(points.at(-1))<=72) {
    const last=points.at(-1);
    return [{...base,points:points.slice(0,-1),cues:points.slice(0,-1)},
      {role:'decision',label:'选择依据',title:'推荐方案',points:[last],cues:[last],layout:'opening'}];
  }
  const restricted=points.some(s=>/若|如果|除非|仅当|才可|必须|不得|主推|首选|不适用|待确认|禁止|暂不|未必|才可|有待|不适合|仅限|待核|不能|尚未(?:获|核|确认|验证|公开|披露|确定)|暂定|至少|至多|前提|未定|不超过|待定/u.test(s));
  if(role==='trend' && comparableSeries(points) && !restricted) {
    const {group}=comparableSeries(points);
    const context=points.filter(s=>!s.startsWith(group+' · '));
    if(context.length<=1 && short(context.join(''))<=68) return compact(context,'chart');
  }
  if(role==='peers' && figures.length>=2 && !restricted) {
    const labels=points.slice(0,figures.length).map(t=>t.match(/^([^：:]{2,22})[：:]/u)?.[1]);
    if(labels.length===figures.length && labels.every(Boolean)) return compact(labels,'gallery');
  }
  if(role==='overview' && !figures.length && !restricted) {
    const labels=points.map(t=>t.match(/^([^：:]{2,14})[：:]/u)?.[1]).filter(Boolean);
    if(labels.length===3 && new Set(labels).size===3) return compact(labels,'index');
  }
  if(role==='breakdown' && figures.length===1 && !restricted && points.length) {
    const label=title.replace(/^方案[A-Z]设计拆解[：:]/u,'');
    const detail=points[0].replace(/^[^：:]{2,14}[：:]/u,'');
    if(short(label)<=22 && short(detail)<=48)
      return [{...base,title:label,points:[detail],layout:'detail'}];
  }
  if(figures.length || !['brief','insight','audience','execution','decision','breakdown'].includes(role)) {
    return [base];
  }
  // Only split unambiguous, parallel headings with complete explanations.
  const pairs=points.map(s=>s.match(/^([^：:，。！？]{2,14})[：:](.{8,})$/u));
  if (pairs.length>=3 && pairs.every(Boolean) && new Set(pairs.map(m=>m[1])).size===pairs.length &&
    ['execution','decision'].includes(role) && !restricted && !points.some(s=>s.includes('%'))) {
    const group=items=>({title,points:items.map(m=>m[1]),cues:items.map(m=>m[0]),layout:'index'});
    if(pairs.length>=5 && pairs.length<=6 && short(points.join(''))>140) return [group(pairs.slice(0,3)),group(pairs.slice(3))];
    if(pairs.length<=4) return [group(pairs)];
  }
  if(short(title)<=32 && points.length && !restricted) {
    const lead=points[0];
    if(role==='decision' && points.length>1) return [base];
    if(short(lead)<=62) return compact([lead],'opening');
    if(!/[0-9%]/u.test(title) && ['insight','brief'].includes(role)) return compact([],'opening');
  }
  return [base];
}

export function editForStage(plan,script,{compact=false,directed=!script}={}) {
  if(plan.edition==='talk') return plan;
  if(script && script.key!==editionKey(plan)) throw Error('现场编辑稿与当前逐页稿不匹配');
  const figures=new Set([...(plan.figures || []),...(plan.derivatives || [])].map(f=>f.id));
  const out=[];
  const context=buildTalkContext(plan);
  context.directed=directed;
  for(const page of plan.pages) {
    let entries=script?.parts?.[page.number] ?? planTalkPage(page,context,automatic);
    if(compact && entries.length>1 && script?.brief?.[page.number])
      entries=[{...script.brief[page.number],cues:entries.flatMap(m=>m.cues)}];
    if(!Array.isArray(entries) || !entries.length || entries.length>3) throw Error('现场拆页数量无效');
    entries.forEach((entry,i)=>{
      const {title,points,cues,layout,focus,detail}=entry;
      const valid=t=>typeof t==='string' && t.trim() && t.length<=3000;
      if((detail && (!Array.isArray(detail) || detail.length!==3 || !detail.every(v=>Number.isFinite(v) && v>=0 && v<=1) || detail[0]<.2)) ||
         !valid(title) || !Array.isArray(points) || !points.every(valid) ||
         !Array.isArray(cues) || !cues.length || !cues.every(valid) ||
         (focus && !figures.has(focus)) || (layout==='chart' && !comparableSeries(page.points)))
        throw Error('请检查原第 '+page.number+' 页的现场编辑稿');
      const role=entry.role || page.role;
      const editorial={sourceNumber:page.number,
        sourceChars:entry.sourceChars ?? [page.title,...page.points].join('').replace(/\s/gu,'').length,
        ...(entry.lineage && {lineage:entry.lineage}),...(entry.hero>=0 && {hero:entry.hero}),
        ...(entry.task && {task:entry.task,reason:entry.reason,screenChars:entry.screenChars,footer:entry.footer}),part:i+1,total:entries.length,layout,focus,detail,
        ...(layout==='chart' && {series:comparableSeries(page.points)})};
      out.push({...page,number:out.length+1,role,label:entry.label || page.label,
        figures:i===0 ? page.figures : [],sources:entry.sources===false?[]:page.sources,
        title,points,notes:cues.join('\n'),editorial});
    });
  }
  return {...plan,edition:'talk',sourceCount:plan.pages.length,curated:Boolean(script),pages:out};
}

export function speakerNotes(page) {
  const refs=[...new Set((page.sources || []).map(s=>s.source).filter(Boolean))];
  return ['讲述提示',...page.notes.split('\n').filter(Boolean).map(x=>'• '+x),
    ...(refs.length?['','','资料来源',...refs]:[])].join('\n');
}


// Older approved copy records predate the mechanism field. Enrich only a
// derived edition, and only after an exact match of every previously saved field.
export function bindApprovedCopy(plan,approved) {
  const current=approved.filter(c=>c.displayed);
  if(JSON.stringify(plan.copy)===JSON.stringify(current)) return plan;
  if(plan.version===3 && plan.copy?.length && plan.copy.every(c=>!Object.hasOwn(c,'mechanism')) &&
     JSON.stringify(plan.copy)===JSON.stringify(current.map(({mechanism,...old})=>old)))
    return {...plan,copy:current};
  throw Error('采用文案与逐页稿不一致，请重新编稿');
}
