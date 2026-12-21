export const B = '/api/brainstorm';
export type Target = 'kv' | 'packaging';
export const targets = { kv: '主视觉 KV', packaging: '包装设计' };
export const modes = { free:'自由发散', extend:'延伸', mix:'融合', deepen:'深化' };
export type Mode = keyof typeof modes;
export interface Reference {
  id:string; title:string; url:string; industry:string; technique:string; source:string;
  take:string; avoid:string; tags:string; locked?:boolean
}
export type Catalog = { items:Reference[]; total:number; industries:string[]; techniques:string[] };
export interface Piece {
  id:string; title:string; idea:string; parentIds:string[]; refIds:string[];
  status:'pending'|'running'|'done'|'failed'|'stopped'; url?:string; error?:string
}
export interface Draft {brief:string; seed:string; target:Target; refs:Reference[]}
type Vote = {id:string|null; reason:string};
type Evidence = {id:string; detail:string};
type Verdict = {ids:string[]; votes:number; blockedIds?:string[]};
export type Proposal = {memory:string|null; demo:string|null};
export interface Director {
  version:'2.3'|'2.4'|'2.5';
  stage:'planning'|'drawing'|'reviewing'|'ready'|'failed'|'stopped';
  plan?:{
    benefit:string; features:string[]; conventions:string; referenceCount:number;
    shortlist:{id:string; reason:string}[]; rejected?:{title:string; reason:string}[]
  };
  review?:{
    ballots:{
      role:string; impressions:Evidence[]; violations?:Evidence[];
      idea:Vote; benefit:Vote; pitch:Vote; risk:string; proposal?:Proposal & {reason:string}
    }[];
    verdict:{idea:Verdict; benefit:Verdict; pitch:Verdict};
    proposal?:{options:Proposal[]; votes:number; blockedIds?:string[]};
    potential?:{
      ballots:{
        role:string; lead:string|null; reason:string;
        works:{id:string; action:'keep'|'revise'|'demo'|'drop'; detail:string}[]
      }[];
      verdict:{ids:string[]; votes:number};
      shortlist:{id:string; votes:number}[];
      blockedIds:string[]
    }
  };
  error?:string
}
export interface Round extends Draft {
  director?:Director;
  id:string; number:number; mode:Mode; parentIds:string[]; images:Piece[];
  status:'running'|'done'|'partial'|'failed'|'stopped'; error?:string
}
export interface Summary {id:string; title:string; updatedAt:string}
export interface Session extends Summary, Draft {
  uploads:{id:string; name:string; url:string}[]; favorites:string[]; rounds:Round[]
}
export type Reply = {session:Session};
export const where = (id:string) => B + '/' + encodeURIComponent(id);
export const refPayload = ({ id,take,avoid,locked }:Reference) => ({id,take,avoid,locked:!!locked});
export const code = (i:number) => String(i+1).padStart(2,'0');
export const note = (d:Draft) => [
  targets[d.target],d.brief,d.seed && '创意原点　'+d.seed,
  ...d.refs.map(r=>['', r.id+'　'+r.title, '借鉴　'+(r.take||'提取视觉关系'), '避开　'+(r.avoid||'原图品牌和产品信息'), r.source].filter(s=>s!=null).join('\n')),
].filter(Boolean).join('\n');
export const maxRefs = 8;
export const maxParents = 10;
export const message = (e:unknown) => e instanceof Error ? e.message : '操作未完成，请重试。';
