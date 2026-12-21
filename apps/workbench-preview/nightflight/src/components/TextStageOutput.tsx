import { useState, type ReactNode } from 'react';
import { briefNeedsClarification, headlineReviewProtocol, safeURL, type Artifact, type Asset, type BrandMemory, type CopyDuty, type Project, type ResearchImage } from '../live';
import { CopyReviewPanel } from './CopyReviewPanel';
import { ResearchSource } from './ResearchSource';
export { ResearchSource } from './ResearchSource';
import { StrategyGrid } from './ProposalDesk';
import { StrategyOutput } from './StrategyOutput';
import { briefCard } from './briefCard';
import { firstStatement, headlineFromSections, publishedSlogan, rowOf, sectionsOf, type Row } from './stageText';

type TextStage = 'brief' | 'research' | 'strategy' | 'copy';

function Rows({ rows, mini = false }: { rows: Row[]; mini?: boolean }) {
  if (!rows.length) return null;
  return (
    <dl className={mini ? 'mini' : 'kv'}>
      {rows.map(({ label, value }, i) => (
        <div key={i}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Pending({ children }: { children: ReactNode }) {
  return <p className="pending">{children}</p>;
}

function Brief({ p, text, name, correct }: { p: Project; text: string; name?: string; correct?: () => void }) {
  const { rows, assumptions } = briefCard(text);
  return (
    <>
      {briefNeedsClarification(p) ? (
        <section className="block">
          <h2>委托范围</h2>
          <p>{p.briefScope?.reason}</p>
          {correct && <button className="btn btn-dark" onClick={correct}>补充委托需求</button>}
        </section>
      ) : text ? (
        <section className="block" data-artifact={name}>
          <h2>项目任务卡</h2>
          {rows.length ? <Rows rows={rows} /> : <p>尚无可单列的已知项目信息。</p>}
          {!!assumptions.length && (
            <>
              <h3>你没有提到、主理人先按假设处理的部分</h3>
              <ul className="plain-list">
                {assumptions.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </>
          )}
        </section>
      ) : (
        <Pending>尚无任务卡。</Pending>
      )}
    </>
  );
}

export function ResearchImageGallery({ images, artifacts, attachments }: { images: ResearchImage[]; artifacts: Artifact[]; attachments?: Asset[] }) {
  return (
    <div className="research-image-gallery">
      {images.map((image) => {
        const original = artifacts.find((a) => a.stage === 'research' && a.kind === 'image' && a.name === image.name);
        const url = original && safeURL(original.url);
        return (
          <figure key={image.sha256}>
            {url ? (
              <a href={url} target="_blank" rel="noopener noreferrer" aria-label={`放大查看${image.title}`}>
                <img src={url} alt={image.title} loading="lazy" />
              </a>
            ) : <p className="pending">本版原图暂不可用</p>}
            <figcaption>
              <strong>{image.title}</strong>
              <p>{image.observation}</p>
              {image.firstRead && <details><summary>第一次读图原话</summary><p>{image.firstRead.front}</p></details>}
              {/^https?:\/\//i.test(image.pageUrl) && (
                <a href={image.pageUrl} target="_blank" rel="noopener noreferrer" aria-label={`查看${image.title}的出处`}>查看出处 ↗</a>
              )}
              {image.creatorRationale && image.rationaleQuote && /^https?:\/\//i.test(image.rationaleSourceUrl || '') && (
                <div className="research-case-note">
                  <h4>创作者说明</h4>
                  <p>{image.creatorRationale}</p>
                  <details>
                    <summary>核对原话</summary>
                    <blockquote>{image.rationaleQuote}</blockquote>
                    {image.rationaleAttachment && <p>核对材料　<ResearchSource finding={{ source: image.rationaleAttachment, url: '' }} attachments={attachments} /></p>}
                    <a href={image.rationaleSourceUrl} target="_blank" rel="noopener noreferrer">查看说明出处 ↗</a>
                  </details>
                </div>
              )}
              {image.takeaway && <div className="research-case-note"><h4>对本案的启发</h4><p>{image.takeaway}</p></div>}
            </figcaption>
          </figure>
        );
      })}
    </div>
  );
}

type ResearchReport = NonNullable<Project['research']>;
const digestChapters = [
  ['行业与市场', '行业'],
  ['竞争与同类传播', '竞品'],
  ['人群与接触情境', '用户'],
] as const;

function ResearchGaps({ gaps }: { gaps: string[] }) {
  if (!gaps.length) return null;
  return <details className="research-original">
    <summary>尚缺哪些依据（{gaps.length}）</summary>
    <ul className="plain-list">{gaps.map(gap => <li key={gap}>{gap}</li>)}</ul>
  </details>;
}

export function ResearchDigest({ report, artifacts, attachments }: { report: ResearchReport; artifacts: Artifact[]; attachments?: Asset[] }) {
  const gaps = report.ready ? report.gaps.map(g=>typeof g==='string' ? {chapter:'',message:g} : g) : [];
  return (
    <>
      {digestChapters.map(([chapter, label]) => {
        const rows = report.digest?.filter(item => item.chapter === chapter && report.findings[item.findingIndex]);
        const chapterGaps = gaps.filter(gap => gap.chapter===chapter).map(gap=>gap.message);
        if (!rows?.length && !chapterGaps.length) return null;
        return (
          <section className="block research-digest" key={chapter}>
            <h2>{label}</h2>
            <ol className="findings">
              {rows?.map(({ title, detail, findingIndex }, index) => {
                const finding = report.findings[findingIndex];
                return (
                  <li id={'research-finding-'+findingIndex} key={findingIndex + '-' + index}>
                    <span className="finding-no">{index + 1}</span>
                    <div>
                      <h3>{title}</h3>
                      <p>{detail}</p>
                      <details>
                        <summary>{finding.images?.length ? `查看竞品原图与依据（${finding.images.length}）` : '依据与来源'}</summary>
                        {finding.images?.length ? (
                          <ResearchImageGallery images={finding.images} artifacts={artifacts} attachments={attachments} />
                        ) : (
                          <>
                            <p>{finding.evidence}</p>
                            <ul className="sources"><li>
                              <ResearchSource finding={finding} attachments={attachments} />
                            </li></ul>
                          </>
                        )}
                      </details>
                    </div>
                  </li>
                );
              })}
            </ol>
            <ResearchGaps gaps={chapterGaps} />
          </section>
        );
      })}
      <ResearchGaps gaps={gaps.filter(gap => !digestChapters.some(([chapter]) => gap.chapter===chapter)).map(gap=>gap.message)} />
      {report.ready && !!report.strategyAdvice?.length && (
        <section className="block research-advice">
          <h2>给策略的建议</h2>
          <ol className="findings">
            {report.strategyAdvice.map(({ recommendation, findingIndices }, index) => {
              const evidence = [...new Set(findingIndices)].map(i => report.findings[i]).filter(Boolean);
              if (!evidence.length) return null;
              return <li key={index}>
                <span className="finding-no">{index + 1}</span>
                <div>
                  <h3>{recommendation}</h3>
                  <details>
                    <summary>查看研究依据（{evidence.length}）</summary>
                    {[...new Set(findingIndices)].map(i=>{
                      const finding=report.findings[i];
                      if (!finding) return null;
                      const visible=report.digest?.find(row=>row.findingIndex===i);
                      if (!visible) return <div key={i}><p>{finding.evidence}</p><ResearchSource finding={finding} attachments={attachments}/>
                        {finding.images?.length ? <ResearchImageGallery images={finding.images} artifacts={artifacts} attachments={attachments}/> : null}
                      </div>;
                      return <button type="button" className="link-btn" key={i} onClick={()=>{
                        const row=document.getElementById('research-finding-'+i);
                        row?.querySelector('details')?.setAttribute('open','');
                        row?.scrollIntoView({block:'center'});
                      }}>{visible.title}</button>;
                    })}
                  </details>
                </div>
              </li>;
            })}
          </ol>
        </section>
      )}
    </>
  );
}

function MemoryPanel({ memory, original }: { memory: BrandMemory; original: string }) {
  const { plan, rows, status } = memory;
  const outcome = {test:'建议试新稿', keep:'保留原稿', unstable:'换序有分歧，保留原稿', hold:'待核对可行性'}[status];
  const pairs = (items: string[][]) => <dl>{items.map(([key,value]) =>
    <div key={key}><dt>{key}</dt><dd>{value}</dd></div>
  )}</dl>;
  return <details className="ci-memory">
    <summary>品牌记忆 · {outcome}</summary>
    {pairs([
      ['顾客时刻', plan.moment], ['新稿主张', plan.line], ['识别细节', plan.cue],
      ['为何想到它', plan.why], ['首张构思', plan.first], ['可能误认', plan.risk]
    ])}
    <details>
      <summary>再用两次 · 体验与服务设想</summary>
      {pairs([['第二次',plan.again], ['第三次',plan.later], ['现场体验',plan.bridge], ['另需批准',plan.service]])}
    </details>
    <details>
      <summary>查看两次 AI 评审</summary>
      {pairs([['对照原稿',original], ['保留细节',plan.retain], ['简报原文',plan.anchor]])}
      {rows.map((vote,i) => {
        const name = (v: string) => v === '甲' ? (i ? '新稿' : '原稿') : v === '乙' ? (i ? '原稿' : '新稿') : v;
        return <dl key={i}>
          <div><dt>{i ? '换序复评' : '首次评审'}</dt><dd>
            品牌联系 {name(vote.brand)}　行动意愿 {name(vote.action)}　可执行 {name(vote.usable)}
            <p>{i ? '甲为新稿，乙为原稿。' : '甲为原稿，乙为新稿。'}{vote.reason}</p>
            <p>{vote.risk}</p>
          </dd></div>
        </dl>;
      })}
    </details>
    <details>
      <summary>如何验证 · 尚未实测</summary>
      {pairs([['原目标',plan.control], ['延迟回想',plan.recall], ['实际选择',plan.metric], ['何时撤回',plan.stop]])}
    </details>
  </details>;
}

function ConsumerInsight({ p, strategy = false, text = '' }: { p: Project; strategy?: boolean; text?:string }) {
  const report = p.research;
  const record = report?.decisionStudy;
  if (!report || !record || ![1, 2, 3, 4, 5].includes(record.version)) return null;
  const c = record.study;
  const o = record.version >= 2 ? c.opportunity : undefined;
  const brand = record.version >= 3 ? record.brand : undefined;
  const plan = record.version >= 4 ? record.design : undefined;
  const memory = strategy && record.version === 5 ? record.memory : undefined;
  const useNew = memory?.status === 'test';
  const verdict = plan && {advance:'建议试行',keep:'保留原做法',open:'暂不押注'}[plan.review.verdict];
  const rival = brand && report.findings[brand.challenge.ref-1];
  const level = brand && {tradeoff:'具体取舍待验证',trial:'先争取试用',memory:'先争取记住',open:'购买依据不足'}[brand.decision.level];
  const claim = strategy && brand ? sectionsOf(text).find(s=>s.heading==='核心主张') : undefined;
  const lead = strategy && o ? (claim && firstStatement(claim.lines)) || o.proposition : plan?.idea.tension ?? brand?.decision.reason ?? c.choice;
  const basis = [
    ['市场样本', c.market, o?.marketDecision],
    [c.competition.refs.length === 1 ? '同类单例' : '竞品对比', c.competition, o?.competitionDecision],
    ['人群依据', c.audience, o?.audienceDecision]
  ] as const;
  return <section className="consumer-insight" aria-label="消费洞察">
    <div className="ci-label">{strategy && o ? '创意主张' : '消费洞察'} · {level ?? '待验证'}</div>
    <h3>{lead}</h3>
    {o && <p className="ci-opportunity">{plan ? plan.offer.front : brand ? (strategy ? brand.decision.purchase : brand.decision.withdraw) : o.change}</p>}
    {plan && <>
      {strategy && <p className="ci-opportunity">{plan.offer.invite}</p>}
      {memory && <MemoryPanel memory={memory} original={plan.offer.scene} />}
      <details className="ci-design">
        <summary>创意、体验与服务 · {useNew ? '对照原稿' : memory?.status === 'hold' ? '待核对' : verdict}</summary>
        <dl>
          {[
            ...(!strategy ? [['品牌动作',plan.role]] : [['顾客心思',plan.idea.tension]]),
            [useNew ? '原稿画面' : '主画面',plan.offer.scene],['现场核对',plan.offer.action],['试用边界',plan.offer.limit],
            ['服务待批',plan.edit.servicePlan],['同行照做',plan.review.copy],
            ['现场对照',plan.offer.control],['另测实付',plan.offer.metric],['何时撤回',plan.offer.stop],
            ['服务验证',plan.review.serviceTest],['简报原文',plan.idea.anchor]
          ].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl>
        <details>
          <summary>核对画面能否成立 · 另行验证</summary>
          <dl>{[['本轮取舍',plan.review.delta],['最初风险',plan.edit.risk],['动作核对',plan.review.audit],
            ['检验方法',plan.review.practice],['检验范围',plan.review.gain]]
            .map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        </details>
        <details>
          <summary>对照最初构思</summary>
          <dl>{[['原画面',plan.idea.creative],['原体验',plan.idea.experience],['修订试法',plan.edit.ritual],['原服务',plan.idea.service],['原条件',plan.idea.resources]]
            .map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        </details>
      </details>
    </>}
    {brand && <details className="ci-brand">
      <summary>{plan ? '购买理由与同类反例' : strategy ? '购买理由与反例' : '同类对照与反例'}</summary>
      <dl>
        {plan && [
          ['何时够用',plan.category.enough],['熟练用法',plan.category.effort],['省哪一步',plan.category.switch],
          ['不买条件',plan.category.undo],['产品原文',plan.category.proof]
        ].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        {strategy && !plan ? <div><dt>先试理由</dt><dd>{brand.decision.reason}</dd></div>
          : <div><dt>购买假说</dt><dd>{brand.decision.purchase}</dd></div>}
        <div><dt>正面对手</dt><dd>{brand.challenge.parity}
          {rival && <details><summary>查看竞品原文</summary><p>{rival.evidence}<br/>
            <ResearchSource finding={rival} attachments={p.attachments}/></p></details>}
        </dd></div>
        {[
          ['会输在哪',brand.challenge.lost],['洞察反例',brand.challenge.objection],...(strategy ? [['判断调整',brand.decision.withdraw]] : []),
          ['本品依据',brand.decision.proof],['同等条件',brand.challenge.equal],[plan ? '原有提案' : '创意动作',brand.decision.creative],
          ['还缺什么',brand.decision.gap],['遮牌检验',brand.decision.productTest],['表现相近时',brand.decision.equalBet],
          [plan ? '原案对照' : '品牌对照',brand.decision.experiment],['实际选择',brand.decision.metric],['何时撤回',brand.decision.stop]
        ].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
    </details>}
    <details>
      <summary>{brand ? '查看原始推导与依据' : o ? '查看推导与验证' : '市场、竞品与判断依据'}</summary>
      <dl>
        {brand && <div><dt>最初假设</dt><dd>{c.choice}<p>{o?.change}</p></dd></div>}
        {o && <div><dt>{brand ? '初步推导' : '综合判断'}</dt><dd>{o.inference}</dd></div>}
        {basis.map(([label, item, decision]) => <div key={label}>
          <dt>{label}</dt><dd>{item.line}
            {decision && <p><strong>取舍</strong>　{decision}</p>}
            <details>
              <summary>查看 {item.refs.length} 条出处</summary>
              {item.refs.map(n => {
                const f = report.findings[n - 1];
                return f && <p key={n}>{f.evidence}<br />研究 {n} · <ResearchSource finding={f} attachments={p.attachments} /></p>;
              })}
            </details>
          </dd>
        </div>)}
        {[
          ...(o ? [...(brand ? [['初步主张', o.proposition]] : [[strategy ? '消费洞察' : '创意主张', strategy ? c.choice : o.proposition]]),
            ['品牌记忆', o.signature], ['换个品牌呢', o.swap], ['共同目标', o.goal], ['衡量方式', o.measure]] : []),
          ['证据边界', c.limit], ['可能的替代', c.alternative], ['另一种解释', c.rival],
          ['简报原文', c.proof], ['策略取舍', c.tradeoff], ['主画面建议', c.move], ['核实原选择', c.probe], ['比较广告', c.test]
        ].map(([label, text]) => <div key={label}><dt>{label}</dt><dd>{text}</dd></div>)}
      </dl>
    </details>
  </section>;
}

function Research({ p }: { p: Project }) {
  const archived = p.stage==='research' && p.status==='running' && p.researchFollowup
    ? [...(p.versions ?? [])].reverse().find(v=>v.research?.findings.length) : undefined;
  const report = p.research ?? archived?.research;
  const files = [...p.artifacts,...(p.versions ?? []).flatMap(v=>v.artifacts)];
  const sections = report?.sections;
  if (report && sections) {
    const chapters = [...digestChapters,['产品与品牌','产品与品牌']];
    return <>{chapters.map(([chapter,label])=>{
      const rows=sections.filter(row=>row.chapter===chapter);
      const gaps=report.gaps.flatMap(g=>typeof g!=='string' && g.chapter===chapter ? [g.message] : []);
      return <section className="block" key={chapter}><h2>{label}</h2>
        <ol className="findings">{rows.map((row,index)=><li key={index}><span className="finding-no">{index+1}</span>
          <div><h3>{row.conclusion}</h3><p>{row.explanation}</p><details><summary>依据与来源</summary>
            {row.sourceDetail && <p>{row.sourceDetail}</p>}
            {row.evidenceIndices.map(i=>{const f=report.findings[i];return f && <div key={i}><p>{f.evidence}</p>
              <ResearchSource finding={f} attachments={p.attachments}/>
              {!!f.images?.length && <ResearchImageGallery images={f.images} artifacts={files} attachments={p.attachments}/>}</div>;})}
          </details></div></li>)}</ol>
        {!rows.length && !gaps.length && <p>本轮没有取得能回答此项的依据。</p>}
        {rows.length ? <ResearchGaps gaps={gaps}/> : gaps.map(message=><p key={message}>{message}</p>)}
      </section>;
    })}</>;
  }
  if (report && !report.digest?.length && report.findings.length) {
    const chapterNames: Record<string,string> = Object.fromEntries(digestChapters);
    const groups = [...new Set(report.findings.map(f=>f.chapter || '已核实的发现'))];
    return <>{groups.map(group=><section className="block" key={group}>
      <h2>{chapterNames[group] || group}</h2>
      <ol className="findings">{report.findings.filter(f=>(f.chapter || '已核实的发现')===group).map((f,i)=>
        <li key={i}><span className="finding-no">{i+1}</span><div><h3>{f.conclusion}</h3><p>{f.implication}</p>
          <details><summary>依据与来源</summary><p>{f.evidence}</p><ResearchSource finding={f} attachments={p.attachments}/>
            {!!f.images?.length && <ResearchImageGallery images={f.images} artifacts={files} attachments={p.attachments}/>}
          </details></div></li>)}</ol>
    </section>)}</>;
  }
  if (report && !report.ready && !report.findings.length) {
    const scope = report.searchScope;
    const lastLog = [...p.events].reverse().find(e=>e.stage==='research' && e.text.startsWith('公开检索取得 '));
    const excluded = scope?.pages.find(page=>page.reason);
    const reason = excluded ? excluded.title + '：' + excluded.reason : undefined;
    return <section className="block"><h2>这轮查到了什么</h2>
      <p>{scope ? `检索取得 ${scope.urls.length} 个候选链接，读到 ${scope.readable} 份原文。` : lastLog?.text}</p>
      <p>本轮没有核实出可用于本案的结论。</p>
      {reason && <p>{reason}</p>}
    </section>;
  }
  if (!report && p.stage === 'research' && p.status === 'running') return null;
  if (report?.digest?.length) return <ResearchDigest report={report} artifacts={files} attachments={p.attachments} />;
  if (p.artifacts.some(a => a.stage === 'research')) {
    return <p className="research-archive-note">这版研究可在下方的研究底稿中查看。</p>;
  }
  return <Pending>尚无研究发现。</Pending>;
}

const copyDuties: Record<CopyDuty, string> = {
  continuity: '稳健延续',
  feature: '放大品牌或产品特征',
  emotion: '放大用户氛围或情绪',
};

export function CopyOutput({
  name,
  p,
  text,
  onChoose,
  busy,
  renderReview,
  recommendationLabel,
  publishedDirections,
}: {
  p: Pick<Project, 'id' | 'directions' | 'mode' | 'stage' | 'status' | 'artifacts' | 'choice' | 'copyReview'>;
  text: string;
  name?: string;
  onChoose?: (name: string) => void;
  busy?: boolean;
  renderReview?: (directionName: string) => ReactNode;
  recommendationLabel?: string;
  publishedDirections?: { name: string; main: string }[];
}) {
  const [browsing, browse] = useState('');
  if (!p.directions.length)
    return <Pending>{text ? '已有文案原稿，尚未登记候选方向。' : '尚无创意方向。'}</Pending>;
  const sections = sectionsOf(text);
  const rows = sections.flatMap((s) => s.lines.map(rowOf)).filter((r): r is Row => !!r);
  const publication = p.copyReview?.status === 'ready' ? p.copyReview : undefined;
  const isEngine = publication && 'workbook' in publication;
  const engine = isEngine ? publication : undefined;
  const ticket = isEngine ? undefined : publication;
  const headlineReview = headlineReviewProtocol(ticket);
  const recommended = publication
    ? publication.draft.directions.find((d) => d.id === publication.recommendation.directionId)?.name
    : rows.find((r) => r.label === '推荐方向' && p.directions.includes(r.value))?.value;
  const directions = p.directions.map((name, i) => {
    const signed = ticket?.draft.directions.find((entry) => entry.name === name);
    const main = publishedSlogan(p, name) ?? publishedDirections?.find((entry) => entry.name === name)?.main
      ?? headlineFromSections(sections, name, i);
    return { name, main, signed };
  });
  const current = directions.find((d) => d.name === browsing)
    || directions.find((d) => d.name === p.choice)
    || directions.find((d) => d.name === recommended)
    || directions[0];
  const engineDirection = engine?.draft.directions.find(d => d.name === current.name);
  const engineCandidates = engine?.workbook.directions.find(d => d.id === engineDirection?.id)?.candidates;
  const workbook = ticket?.sloganWorkbook;
  const workingDraft = workbook?.polish.directions.find(d => d.id === current.signed?.id);
  const candidates = workbook?.plan.directions.find(d => d.id === current.signed?.id)?.candidates;
  return (
    <>
      <section className="block copy-compare" data-artifact={name}>
        <h2>{directions.length === 3 ? '三个创意方向' : '创意方向'}</h2>
        <div className="dir-grid">
          {directions.map((d, index) => (
            <article key={d.name} className={'dir' + (d === current ? ' is-picked' : '')}>
              <p className="mono-label">
                {'方向 ' + String.fromCharCode(65 + index)}
                {d.signed?.duty && ' · ' + copyDuties[d.signed.duty]}
                {d.name === recommended && ' · ' + (recommendationLabel ?? (engine || headlineReview || ticket?.protocol === 'director-headline-v1' ? '本版推荐' : '旧版推荐'))}
                {d.name === p.choice && ' · 已选定'}
              </p>
              <h3>
                <button type="button" className="copy-browse" aria-pressed={d === current}
                  onClick={() => browse(d.name)}>{d.main || '主标题待补'}</button>
              </h3>
            </article>
          ))}
        </div>
      </section>
      <section className="block copy-theme" key={current.name}>
        {renderReview ? renderReview(current.name) : engine && engineDirection ? (
          <>
            <p>{engineDirection.secondary}</p>
            {current.name === recommended && <p><strong>推荐理由</strong>　{engine.recommendation.reason}</p>}
            {engine?.protocol === 'director-engine-selection-v2' ? (
              <>
                <h3>本方向备选文案</h3>
                <ul>
                  {engineCandidates?.filter(candidate => candidate.text !== current.main).map(candidate =>
                    <li key={candidate.text}>{candidate.text}</li>)}
                </ul>
              </>
            ) : engineCandidates && <details className="research-original">
              <summary>查看本案创作底稿</summary>
              <p>{engineDirection.claim}　{engineDirection.mechanism}</p>
              {engineCandidates.map(candidate => <p key={candidate.text}>
                <strong>{candidate.text}</strong>　{candidate.text === current.main ? '已选 · ' : ''}{candidate.use}
              </p>)}
            </details>}
          </>
        ) : ticket?.protocol === 'director-headline-v1' ? (
          <details className="research-original">
            <summary>盲读与取舍</summary>
            {ticket.sloganWorkbook?.second?.map((read,i)=><p key={i}><strong>{i===0?'是否读得懂':'是否愿意转述'}</strong>　{read.output.items.find(item=>item.text===current.main)?.observation}</p>)}
            <p>{ticket.recommendation.reason}　{ticket.recommendation.tradeoff}</p>
          </details>
        ) : current.signed && headlineReview && ticket ? (
          <details className="research-original">
            <summary>本标题的评审与推荐</summary>
            <CopyReviewPanel review={ticket} direction={current.signed} />
          </details>
        ) : (
          <details className="research-original">
            <summary>评审记录</summary>
            <p>{ticket ? '旧版按主副文合读评审。单标题暂无独立通过记录。' : '本版未登记单标题评审。'}</p>
          </details>
        )}
        {workingDraft && candidates && (
          <details className="research-original">
            <summary>查看本案创作底稿</summary>
            <h3>候选与取舍</h3>
            {candidates.map(c => <p key={c.text}><strong>{c.text}</strong>　{workingDraft.killed.find(k => k.text === c.text)?.reason ?? '保留进入打磨'}</p>)}
            <h3>打磨记录</h3>
            {workingDraft.versions.map(v => <p key={v.text}><strong>{v.text}</strong>　{v.use} · {v.tradeoff}</p>)}
            <p>{workingDraft.edits}</p>
            {ticket?.sloganRevisions?.filter(r => r.after.some(d => d.id === current.signed?.id)).map(r => {
              const before = r.before.find(d => d.id === current.signed?.id)?.main;
              const after = r.after.find(d => d.id === current.signed?.id)?.main;
              return <p key={before + '→' + after}>{before} → {after}　{r.changes.join('；')}</p>;
            })}
          </details>
        )}
        {p.stage === 'copy' && p.status === 'waiting' && p.mode === 'collab' && onChoose && (
          <button type="button" className="btn btn-dark" disabled={busy}
            onClick={() => onChoose(current.name)}>采用此方向</button>
        )}
      </section>
    </>
  );
}

export function TextStageOutput({
  correct,
  p,
  id,
  onChoose,
  busy,
}: {
  p: Project;
  id: TextStage;
  correct?: () => void;
  onChoose?: (name: string) => void;
  busy?: boolean;
}) {
  const files = p.artifacts.filter((a) => a.stage === id && a.kind === 'text');
  const name = files[0]?.name;
  const text = files
    .map((a) => a.text)
    .filter(Boolean)
    .join('\n\n');
  switch (id) {
    case 'brief':
      return <Brief p={p} text={text} name={name} correct={correct} />;
    case 'research':
      return <><ConsumerInsight p={p} /><Research p={p} /></>;
    case 'strategy':
      if(p.strategicRoutes?.length===3) return <>
        <ConsumerInsight p={p} strategy text={text} />
        <StrategyGrid plans={p.creativeTeam?.commerce?.length===3?p.creativeTeam.commerce:p.strategicRoutes}/>
        <details className="pd-detail"><summary>查看策略依据</summary>
          <StrategyOutput p={p} text={text.split('\n## 三条商业策略')[0]} name={name}/>
        </details>
      </>;
      return <StrategyOutput p={p} text={text} name={name} />;
    case 'copy':
      return <CopyOutput key={JSON.stringify([p.id, files.map((f) => f.url), text])} p={p} name={name} text={text} onChoose={onChoose} busy={busy} />;
  }
}
