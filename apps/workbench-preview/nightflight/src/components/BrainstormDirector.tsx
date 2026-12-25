import { useState } from 'react';
import { BrainstormDialog } from './BrainstormDialog';
import type { Director, Proposal } from './brainstormTypes';

const axes = [
  ['idea','最有创意'], ['benefit','卖点最清楚'], ['pitch','建议主推'],
] as const;
type Review = NonNullable<Director['review']>;
type Potential = NonNullable<Review['potential']>;
const actions = {keep:'保留构思',revise:'需重做',demo:'仅作演示',drop:'放弃'};
type Label = (id:string)=>string;

export function directorStatus({stage}:Director, complete:boolean) {
  return {
    planning:'创意总监 · 正在筛选 14 个方向',
    drawing:'创意总监 · 出图中',
    reviewing:'创意总监 · 正在评审',
    ready:'创意总监 · 评审完成',
    failed:complete?'评审未完成':'本轮未完成',
    stopped:complete?'评审已停止':'本轮已停止',
  }[stage];
}

function Verdicts({review,label}:{review:Review;label:Label}) {
  return <div className="bs-verdicts">
    {axes.map(([axis,title])=>{
      const {ids,votes,blockedIds}=review.verdict[axis];
      const held=!!blockedIds?.length;
      const tie=ids.length>1;
      const voters=review.ballots.filter(b=>b[axis].id===ids[0]);
      const preferred={idea:'美术设计',benefit:'受众理解',pitch:'品牌策略'}[axis];
      const support=ids.length===1&&(voters.find(b=>b.role===preferred)||voters[0]);
      return <section key={axis}>
        <div className="bs-row">
          <b>{review.potential&&axis==='pitch'?'当前稿主推':title}</b>
          {ids.length?<><strong>{ids.map(label).join('、')}</strong>
            <small>{tie?'并列，各 ':''}{votes} 票</small></>:<strong>{held?'暂不主推':'暂无推荐'}</strong>}
        </div>
        {held&&<p className="bs-muted">作品 {blockedIds.map(label).join('、')} 的简报硬性要求有待核实。</p>}
        {support&&<p className="bs-muted bs-clamp">{support.role}　{support[axis].reason}</p>}
      </section>
    })}
  </div>
}

function describeProposal({memory,demo}:Proposal,label:Label) {
  if(memory&&demo){
    return memory===demo ? label(memory)+' 兼顾记忆与卖点' : label(memory)+' 创意记忆 ＋ '+label(demo)+' 卖点演示';
  }
  if(memory)return label(memory)+' 创意记忆';
  if(demo)return label(demo)+' 卖点演示';
  return '未推荐';
}

function ProposalAdvice({proposal,label}:{proposal:NonNullable<Review['proposal']>;label:Label}) {
  const {options,votes,blockedIds}=proposal;
  return <section className="bs-proposal bs-row">
    <b>提案组合</b>
    {blockedIds?.length ? <span>作品 {blockedIds.map(label).join('、')} 的简报硬性要求待核实，暂不推荐组合。</span>
      :options.length ? <>
        <strong>{options.map(option=>describeProposal(option,label)).join('　或　')}</strong>
        <small>{options.length>1?'并列，各 ':''}{votes} 票</small>
      </> : <small>暂无一致建议，可查看各角色的选择。</small>}
  </section>
}

function PotentialAdvice({potential,label}:{potential:Potential;label:Label}) {
  const {verdict:{ids,votes},shortlist,blockedIds,ballots}=potential;
  const support=ids.length===1&&ballots.find(b=>b.lead===ids[0]);
  return <section className="bs-potential">
    <div className="bs-row">
      <b>和客户讨论的构思</b>
      {ids.length?<><strong>{ids.map(label).join('、')}</strong>
        <small>{ids.length>1?'并列，各 ':''}{votes} 票主推</small></>:<span>暂无主推构思</span>}
      <span>　<b>值得保留</b>　{shortlist.length?shortlist.map(s=>label(s.id)+'（'+s.votes+' 票保留）').join('、'):'暂无'}</span>
    </div>
    {support&&<p className="bs-muted bs-clamp">{support.role}　{support.reason}</p>}
    {!!blockedIds.length&&<p className="bs-warning">作品 {blockedIds.map(label).join('、')} 被指出未满足简报硬性要求，不能按原稿交付。</p>}
  </section>
}

function PotentialEvidence({potential,label}:{potential:Potential;label:Label}) {
  return <>
    <h3>创意潜力 · 逐张建议</h3>
    <p className="bs-muted">每位评审最多主推一个构思。「保留构思」和「需重做」都计入保留票。</p>
    {!!potential.blockedIds.length&&<p className="bs-warning">作品 {potential.blockedIds.map(label).join('、')} 不能按原稿交付。</p>}
    {potential.ballots.map(b=><details key={b.role}>
      <summary>{b.role} · {b.lead?'主推构思 '+label(b.lead):'未推荐构思'}</summary>
      <p>{b.reason}</p>
      {b.works.map(w=><p key={w.id}><b>{label(w.id)} · {actions[w.action]}</b>　{w.detail}</p>)}
    </details>)}
  </>
}

function Evidence({director:{plan,review},label}:{director:Director;label:Label}) {
  return <div className="bs-pad bs-evidence">
    {review?.potential&&<PotentialEvidence potential={review.potential} label={label}/>}
    {plan&&<>
      <p><b>核心卖点</b>　{plan.benefit}</p>
      {!!plan.features.length&&<p><b>产品特征</b>　{plan.features.join('、')}</p>}
      <p><b>常见做法与假设</b>　{plan.conventions}</p>
      <details>
        <summary>14 选 10 · 入选理由　<small>图库参考 {plan.referenceCount} 张</small></summary>
        {plan.shortlist.map(item=><p key={item.id}><b>{label(item.id)}</b>　{item.reason}</p>)}
      </details>
      {!!plan.rejected?.length&&<details>
        <summary>未入选的 {plan.rejected.length} 个方向</summary>
        {plan.rejected.map((item,i)=><p key={i}><b>{item.title}</b>　{item.reason}</p>)}
      </details>}
    </>}
    {review&&<>
      <h3>{review.potential?'当前稿 · 各角色的评审意见':'各角色的评审意见'}</h3>
      {review.ballots.map(b=><details key={b.role}>
        <summary>{b.role}</summary>
        {axes.map(([axis,title])=><p key={axis}>
          <b>{review.potential&&axis==='pitch'?'当前稿主推':title} · {b[axis].id?label(b[axis].id):'未推荐'}</b>　{b[axis].reason}
        </p>)}
        {b.proposal&&<p><b>提案组合 · {describeProposal(b.proposal,label)}</b>　{b.proposal.reason}</p>}
        <p><b>风险</b>　{b.risk}</p>
        {b.violations?.map(v=><p className="bs-warning" key={v.id}><b>简报要求 · {label(v.id)}</b>　{v.detail}</p>)}
        <details>
          <summary>逐张观察</summary>
          {b.impressions.map(i=><p key={i.id}><b>{label(i.id)}</b>　{i.detail}</p>)}
        </details>
      </details>)}
    </>}
  </div>
}

export function BrainstormDirector({director,label,revealed}:{
  director:Director; label:Label; revealed:boolean
}) {
  const [details,inspect]=useState(false);
  const {plan,review}=director;
  if(!plan&&!review||review&&!revealed)return null;
  return <div className="bs-director">
    {review?.potential&&<PotentialAdvice potential={review.potential} label={label}/>}
    {review?.proposal&&<ProposalAdvice proposal={review.proposal} label={label}/>}
    {review&&<Verdicts review={review} label={label}/>}
    <div className="bs-line">
      <small>{review&&(review.proposal||review.potential)&&'V'+director.version+' · '}{review?'模型建议仅供参考，作品由你选择。':'创意总监已选出 10 个方向。'}</small>
      <button className="link-btn" aria-haspopup="dialog" onClick={()=>inspect(true)}>{review?'评审详情':'筛选依据'}</button>
    </div>
    {details&&<BrainstormDialog title={review?'创意总监 · 评审详情':'创意总监 · 筛选依据'} close={()=>inspect(false)}>
      <Evidence director={director} label={label}/>
    </BrainstormDialog>}
  </div>
}
