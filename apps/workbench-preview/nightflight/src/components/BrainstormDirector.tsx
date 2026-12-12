import { useState } from 'react';
import { BrainstormDialog } from './BrainstormDialog';
import type { Director } from './brainstormTypes';

const axes = [
  ['idea','最有创意'], ['benefit','卖点最清楚'], ['pitch','建议主推'],
] as const;
type Review = NonNullable<Director['review']>;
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
          <b>{title}</b>
          {ids.length?<><strong>{ids.map(label).join('、')}</strong>
            <small>{tie?'并列，各 ':''}{votes} 票</small></>:<strong>{held?'暂不主推':'暂无推荐'}</strong>}
        </div>
        {held&&<p className="bs-muted">作品 {blockedIds.map(label).join('、')} 的简报硬性要求有待核实。</p>}
        {support&&<p className="bs-muted bs-clamp">{support.role}　{support[axis].reason}</p>}
      </section>
    })}
  </div>
}

function Evidence({director:{plan,review},label}:{director:Director;label:Label}) {
  return <div className="bs-pad bs-evidence">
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
      <h3>各角色的评审意见</h3>
      {review.ballots.map(b=><details key={b.role}>
        <summary>{b.role}</summary>
        {axes.map(([axis,title])=><p key={axis}>
          <b>{title} · {b[axis].id?label(b[axis].id):'未推荐'}</b>　{b[axis].reason}
        </p>)}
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
    {review&&<Verdicts review={review} label={label}/>}
    <div className="bs-line">
      <small>{review?'模型建议仅供参考，作品由你选择。':'创意总监已选出 10 个方向。'}</small>
      <button className="link-btn" aria-haspopup="dialog" onClick={()=>inspect(true)}>{review?'评审详情':'筛选依据'}</button>
    </div>
    {details&&<BrainstormDialog title={review?'创意总监 · 评审详情':'创意总监 · 筛选依据'} close={()=>inspect(false)}>
      <Evidence director={director} label={label}/>
    </BrainstormDialog>}
  </div>
}
