// Assign an editorial system to each *source strategy*, independently of pitch rank.
const books=[
 {id:'essay',label:'人文摄影志',font:'Songti SC',photo:'place',
  lens:'自然窗光或傍晚侧光，温润克制的暖调，环境人像，保留真实生活细节与空间，人物有细微可读的反应。像一篇人物摄影报道。',
  voice:'沿着一个人的生活时刻写。开头留下小矛盾，结尾回到这个人。标题简洁具体，像摄影随笔的小标题。'},
 {id:'poster',label:'大字海报',font:'Hiragino Sans GB',photo:'after',
  lens:'硬朗的戏剧侧光，借用海报的主色，简洁有力的色块和投影，大胆近景与斜线动势，捕捉一个有辨识度的瞬间，保持物理关系真实。',
  voice:'让品牌意象贯穿全案。关键信息短而有力，主题页像一句广告，收尾把品牌和动作连起来。'},
 {id:'sequence',label:'动作分镜',font:'PingFang SC',photo:'before',
  lens:'有方向感的使用者视角，清透中性光，冷调环境，局部暖色，清晰展示人的手、使用顺序、产品结构与空间位置。像一帧真实的动作分镜。',
  voice:'按发现、理解和使用的顺序写。用动词开头，画面留给真实动作和结构，讲稿把每一步对顾客的意义讲清。'},
];
function affinity(s,k){
 const topic=[s.focalPoint,s.objective,s.choice,s.metric].join(' ');
 const high=[/使用者的反应|环境里的变化|使用结果/u,/品牌专属意象|障碍和转折/u,/真实的使用动作|产品的物理特征/u];
 const frame=[/环境全景|同一场景的前后反差/u,/斜向动势|轮廓与负空间|比例反差|视觉双关/u,/主观视角|透视引导|极近特写/u];
 const aim=[/感受|意愿|情绪|生活|氛围|共鸣|人群/u,/品牌|记忆|记住|回忆|认知|辨识/u,/理解|方法|步骤|功能|流程|用法|操作/u];
 return 5*high[k].test(s.focalPoint)+3*frame[k].test(s.arrangement)+2*aim[k].test(topic);
}
export function planBooks(strategies) {
 if(strategies?.length!==3 || strategies.some(x=>!x?.id) || new Set(strategies.map(x=>x.id)).size!==3) throw Error('三本须有独立的源策略');
 const rows=[...strategies].sort((a,b)=>a.id.localeCompare(b.id));
 const assignments=[[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]];
 const score=order=>order.reduce((sum,k,i)=>sum+affinity(rows[i],k),0);
 const best=assignments.sort((a,b)=>score(b)-score(a))[0];
 return strategies.map(row=>({...books[best[rows.indexOf(row)]],strategyId:row.id,
   basis:[row.focalPoint,row.arrangement,row.metric].filter(Boolean).join(' · ')}));
}
