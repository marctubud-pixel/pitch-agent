# 个人网页版与桌面运行入口

## 桌面待提交草稿和交付文件名

App 与 useProposalDrafts 管理本机编辑队列。service.mjs 提供 GET /api/proposal-drafts、GET 与 POST /api/proposal-drafts/:id，proposal-drafts.mjs 管理 SQLite 草稿表与附件表。个人网关拒绝此路径。草稿提交与清除受版本检查保护。shared/nightflight-download.mjs 为前端与本机文件响应共用，历史链接通过 history=1 降为内审。

## 选定稿与提案入口

service.mjs 管理 opinion_drafts 与既有项目动作的事务。useOpinionDraft.ts 顺序写入未提交意见。proposalVersion.ts 统一对比、预览、当前稿与资料库状态。StartScreen.tsx 和 App.tsx 在同一输入中保留交付选择。brainstormProposal.ts 只准备待确认的提案文字与原件，沿用原有建项校验。

## 同稿排版和三套提案

service.mjs 校验同稿试排、选样和历史版本。layout.mjs 调用 direction-studies.mjs 生成代表页，page-direction.mjs 与 html-deck.mjs 共用同一份画面和分页决定。editorial.mjs、talk-editor.mjs、creative-director.mjs 处理精编与演讲，母稿随项目保留。manuscript.mjs 按研究出处绑定竞品图。client-copy.mjs 供逐页稿、导出与三案页稿检查使用。

全自动三案继续由 art-direction.mjs 独立规划各本。十稿和脑暴沿用独立交付。普通 KV 延展、脑暴样机和摄影场景共用 shared/nightflight-scenes.mjs 的选择规则。

## 可选的十稿交付

全自动文字 KV 的 kvSprint 由 service.mjs 持久化。full-proposal.mjs 在 visual 即交付原件和十稿建议，绕过整本流程。creative-exploration.mjs 复用 creative-team-ai 的逐次回执与试读，三组构思交叉归并后再出图。两路实图读取独立于作者意图，允许没有主推。KVSelection 只在视觉完成后显示。pick_kv 仅更新项目内的人工选择，禁止跨版本写入，不触发模型。

## 三案的画面细节和独立读法

route-strategy.mjs 在新完整提案的三案中写入 visualIdea。策略交接、copy-review 与 full-proposal 复算第二次策略输出所附的 routesHash，并按原稿顺序校验。creative-read.mjs 先批量试读不含意图的十条画面描述，再将原始回答与原定方向核对，只对问题稿修订和重新试读。明确读到原意和由痕迹联想到一段经历分开记录，间接联想需要同编号首读原话。creative-team-ai.mjs 使用最终选中的画稿描述，按图编号保存盲读和取舍。实图的品牌和消费者首读不能接收三案解释。总监保留选稿权，融合复核区分偏好与表达损失。full-proposal 将 frameReview 写入原有创意选稿记录。旧记录不新增义务，独立脑暴仍走原通道。

## 长期品牌表达的比较

decision-insight 在本轮自动策略完成第四版判断、已有可试提案后才调用 brand-memory.mjs。提议一条有实物依据、跨三个时刻能辨认的线索，固定原稿中有价值的细节。两次独立阅读只交换画面描述，不看服务、解释或生成身份。readMemory 用前十次判断、输入输出、画面次序和两次答卷复算决策。原始提案保留在研究记录中。selectedDecision 给一页策略和 projectEvidence 当前采用的画面及验证方法，不把后续场景或待批准服务作为已确认执行。投票不代表消费者品牌回想或实付结果。未采用的挑战稿只供复核。

## 产品相近时的创意和服务

全自动整案在策略入口使用 decision-insight.mjs 的 strategyDecision。研究仍交第三版。brand-design.mjs 独立还原品类、提出构思、修订执行、选择新旧方案并简化现场体验，将五次结果与原始五份调用绑定。readDecision 先核旧记录，再核 design 及由取舍决定的品牌角色。strategy-one-pager 在精简与渲染时分别固定 offer 的品类购买理由和品牌邀请。体验与对照只用 offer，review.practice 作为后台演示核对。三条路线、整案交接和讲稿保留提案边界。新记录随策略一次提交，服务没有自动开通权限。

## 同类品牌的选择

全自动完整提案在 research-digest 和没有研究判断的 strategy 入口共用 assessDecision。decision-insight 的第一、二版读取保留。第三版通过 brand-choice.mjs 独立挑战原假设，再按可核实的同类和本品依据给出有条件的选择理由。readDecision 核对引文、直接对手、原始研究和前后三次加两次调用记录，返回含挑战和裁定的消费判断。一页策略与三路策略据此处理购买假说和品牌动作。full-proposal 先取复核后的首页洞察，full-layout 继承裁定。研究和策略详情按当前版本展现。

## 研究到策略的交接

本机无附件完整提案在 route-research.mjs 核原文后另判资料类型、时机与选择范围。每轮复核后只交可用来源，拒绝理由留在 searchScope，资料不够时沿用 service.mjs 的定向补查。decision-insight.mjs 保留历史记录，完整新案在第三次判断中增加商业机会、客户目标原句、三个维度的取舍、品牌替换和可比较行为。strategy-one-pager.mjs 核对同版引用后写入首页和依据。route-strategy.mjs 让三个方向共用结果指标，保留各自的诊断动作。service.mjs 和 full-proposal.mjs 分别在保存和使用前校验。TextStageOutput 和 ProposalDesk 显示同版判断与测量口径。原件、样本内容和运行副本不进入源码。

## 复验后仍有建议的提案

finish-edits.mjs 将当前独立审读转换为精修目标并核对资料页上引文与已存来源。full-review.mjs 在第二轮按余项决定各册下一步，full-refine.mjs 只对有任务的册执行第三轮。service.mjs 的 refine_full 对尚未选案的历史第二轮成稿校验版本及验收记录，保护原件和历史记录后再进入同一处理流程。

## 内页摄影的限流恢复

codex-runner.mjs 在原生图片缺失时核对同次 CLI 会话的最终消息。full-photos.mjs 对内页摄影、补拍及活动示意共用任务内队列，复用已完成镜头。仅在同次请求明确限流且未出图时等待，限定次数并遵守任务取消信号。既有桌面 API 独立运行。

## 终审建议的执行

full-contract.mjs 按当前分镜、页码、任务等级和保留意见分配可重拍的内页。full-review.mjs 与 full-refine.mjs 只对仍有任务的版本补拍或精修，沿用原来的整册复验。finish-edits.mjs 解析逐字断行的依据。review-tasks.mjs 从当前版原审读生成任务并核对新照片。focused-revision.mjs 在选定稿剩余次数内执行。focus-contract.mjs 对照原验收记录、原生换行、补拍前后文件和新的验图结果。保留既有签收与回退路径。

## 选定稿试验复核

study-repair.mjs 只接收原稿有据可查的试验推论与关联统计问题。focused-revision.mjs 在授权范围内编辑、补齐原分镜缺图，按实页采集策略复核结果。full-review.mjs 对照原审读记录与独立复核，保留新发现。focus-contract.mjs 在交付及签收时再核对原审读、实际成稿、试验口径与图像凭据。

## 相邻镜头补拍

storyboard.mjs 让摄影导演对照退回照片，决定机位、先拍的关键动作和相邻参照。full-photos.mjs 用本案主图和选定的同段实图生成摄影，以机位、原图、参照摘要和页码区分缓存。先拍的镜头替换后可以作为其余补拍的依据。整组按实际放映次序执行原有盲读和看图验收。

## 消费者为何改变选择

finish-edits.mjs 按审读原文定位可调整的文字和断行，creative-team-deck.mjs 以实际字体宽度决定能否采用断行。三案的 full-refine 与 full-review、单案的 focused-revision 与 focus-contract 分别记录修改和实页校验。单案一旦未通过重新审读即保留已通过的版本。ProposalDesk 与 SelectedBook 仅读取当前稿中有效的调整。独立配置 polish 使用 EditorialPolish。

screen-insight.mjs 管理正文独立阅读，full-layout.mjs 负责三册的洞察和策略页。focused-revision.mjs 管理同一意见中的导出和限次返修，focus-contract.mjs 校验授权、正文引文及审读轮次。终审沿用 full-review.mjs，不把逐条结果当作整本放行。桌面配置 comparison 读取 ScreenContrast，试验配置 screen 读取 ScreenProof，两者均不迁移 locked 的历史项目。

## 单案返修

service.mjs 在项目原版之上记录 focus，负责项目排他、版本恢复和发布。focus-contract.mjs 校验字段边界、原件身份与交付凭据。focused-revision.mjs 将意见解析、编辑、实际排版、原生回读和复核串联，full-review.mjs 可按选定 key 复验整本。SelectedBook.tsx 消费当前选定稿，不覆盖 creativeTeam.routes。

## 研究与策略共享消费判断

由 route-research.mjs 搜集不同对象的材料。research-digest.mjs 保留原摘要，decision-insight.mjs 以带编号的资料和原简报提炼、复核并限定判断范围。service.mjs 在接收摘要及策略时校验。缺少旧记录时由 codex-runner.mjs 在策略入口按材料补做。strategy-one-pager.mjs 向三案交接，full-proposal.mjs 与 full-layout.mjs 供选稿、视觉和逐页稿使用。详情通过 TextStageOutput.tsx 回看实际发现。

## 保留必改的摄影处理

`full-contract.mjs` 合并未执行的可更换摄影意见，与 `full-refine.mjs` 和 `storyboard.mjs` 使用相同的镜头和复验身份。旧决定不改写。

## 七阶段的镜头规划与复验

夜航全自动三案在视觉开发中由 `storyboard.mjs` 读取采用图，保存调度、分镜、前段盲读与整组实图检查。镜头重新生成后须重新读图。排版核对本案图序和摘要，由最终页的三岗及总监再审。终审按 `full-contract.mjs` 计算每册状态，`full-refine.mjs` 只修可处理的册，未变更的册有独立的原始票据与文件。合作方式与工作区均调用已有的独立脑暴页面。

## 开场实页

- book-director 将仅含前段实页的独立观感交给总监。whole-book 验证其原图顺序和回执。full-photos 将铺垫的保密要求传入重拍，creative-team-deck 在封面优先使用核准的替代摄影。

## 三案导演编排

- full-layout 在逐案读取前确定调度。book-plan 校验开场、揭晓和高潮，whole-book 在精修时保持放映顺序，full-review 逐页复查原生图片。book-director 先盲读原文和实页，再另行核票。editorial-policy 只解除两次都有反证的可修争议，full-contract 回放未结意见、复核原票和版本。旧稿保留原验证路径。

## 文字返修

- full-refine.mjs 将三岗可唯一定位的单字段文字必改与总监改稿共同交给编辑。文字检查失败时返回受影响字段与限定词差异，仍通过原有校验和整本复验。不以改其他字段抵消硬伤。

## 终审的图像依据

- book-plan.mjs 在原生 PPT 实际图片摘要和单案输入相符时标注来源，full-review.mjs 和 book-director.mjs 同时使用。full-refine.mjs 对已有补拍指令的纯配图问题保留原文，同页的文字问题独立修正。未更改上游暂停或验收条件。

## 逐案读取编排依据

- book-plan.mjs 记录展示位置、原策略身份及本案图像摘要。full-layout.mjs 先分案生成三份计划，再进入逐页写作和交叉精编。终审要求历次记录与同一份编排相符。

## 精编后的整页恢复

- 每次修改保留原生成回执。full-layout.mjs 先按内容位置选出完整页，再交给排版和复验。full-photos.mjs 按方案键和影像类别寻址，旧版仍可使用原素材名称。

## 写作前的整本编排

全自动 KV 在原版式阶段先由 book-plan.mjs 定义每案入选内容、节奏和摄影，full-layout.mjs 依序调用模型，逐页稿和交叉精编仅按保留内容写作。creative-team-deck.mjs 依据高潮编号调度主视觉、现场或活动的专门版面。editorial-policy.mjs 统一全册与各岗审读，full-contract.mjs 复核计划、历史和问题对应的内容。旧审读协议按原条件兼容。

## 整本创意指导

新三案用 `book-director.mjs` 在选稿后阅读三张采用图，并在终审时逐案读全册。 `whole-book.mjs` 定义内容位置、资料承接、设计参数与同版审核证据。`full-layout.mjs` 和 `creative-team-deck.mjs` 共同输出实际保留页， `full-refine.mjs` 委托 `full-photos.mjs` 定点补拍。 `full-contract.mjs` 对三本按各自的页序验证历史记录。桌面和放映共用内容定位规则，保留旧数据回读。以下固定美术规则适用于旧版。

## 自动三案的美术与终审

`art-direction.mjs` 从三个源策略选择摄影、标题字体和编排，`full-photos.mjs` 与 `creative-team-deck.mjs` 使用同一分配。终审每轮先核对原生文件，再按实际图片分批审读。服务把前一版连同意见存入版本记录，再调用 `full-refine.mjs` 做局部修订。`full-contract.mjs` 逐轮核对文件、预览、讲稿、回执覆盖与上游锁。旧版无协议号的结果保留原检查。

## 提案席位与原始策略的对应

纯文字全自动 KV 在本机 Codex 分支由 `route-research.mjs` 处理品类、人群和同类的检索与证据检查。其他入口保留原研究器。`route-strategy.mjs` 在原策略交接后创建三份可独立执行的判断，校验商业目标、顾虑、视觉 focalPoint 与 arrangement、行动、指标和研究来源。策略版本变化清除下游关联。新建数据先在调用缓存前校验完整性，旧版读取继续兼容。

`creative-team-ai.mjs` 按策略分配十张原稿。总监在三组中各取一稿，重排后的 `commerce.id` 与 `copyId` 仍为原始编号。视觉与版式交接保留该映射。`full-layout.mjs`、`full-refine.mjs` 和 `full-review.mjs` 分别负责三本独立成稿、修订与复验。可共用产品事实与现场底图。跨本对照检查洞察、取舍、激活和验证，验收与恢复沿用已有并发和文件完整性检查。

`ProposalDesk` 仅用于完整比稿。它复用旧七阶段详情和资料库，交付目录按最终的 A、B、C 读取。创意和终审细节保留在 `TeamSheet` 内。桌面 strategy 配置使用独立 bundle 标识和用户数据目录。

## 七阶段全自动的三套完整比稿

`StartScreen` 将本机合适的全自动 KV 标为 `fullProposal`。服务在同一项目上推进七个阶段。简报、研究、策略和文案进入原执行器，原文案校验支持本机 Codex 回执。视觉阶段经 `full-proposal.mjs` 串接 `creative-team-ai.mjs` 与 `full-photos.mjs`。进入版式时 `full-layout.mjs` 配对、交叉精编并渲染。终审使用 `full-review.mjs` 校验原件并调用 `final-review.mjs` 的同一分批三岗审读器。`full-contract.mjs` 校验三套文件引用。`full-refine.mjs` 按原件和首审记录执行一次受限精修，三本一并复验，通过现有版本保护机制保存原稿。UI 复用前四步详情，后续工作在同一阶段栏展开。`full-contract.mjs` 还核对首审和复验的逐页覆盖。三套验收复用版本校验及 `accept_final`，绑定本次终审记录摘要。旧的七页项目仍按旧结构读取。

## 历史短版创意团队

旧项目通过建项参数 `creativeTeam: true` 进入 `tools/nightflight/service.mjs` 的同一项目表、租约、取消信号、文件存储和只读历史。服务仅接受全自动、纯文字、无额外大纲的 KV。未启用或旧客户端不变。前端用 `CreativeTeam` 展示七阶段和选择依据，用 `TeamProposal` 切换同页、备注、放映与下载。切换仅改变当前观看方向。

`creative-team.mjs` 调度模型与成册。`creative-team-ai.mjs` 复用现有图文模型桥与按请求缓存，按图片的内容和顺序关联投票、决策、融合、再审和讲稿。模型先后给出品牌与受众两个独立视角，总监直接看稿决策。并发上限为两项。`creative-team-deck.mjs` 一次测量中文行宽，以同一计划输出原生 PPTX、讲稿与浏览器预览。`creative-team-publication.mjs` 核验各页文字、讲稿、海报原件，生成三套提案与内部记录。服务逐步保存原稿与评审，三套文件齐备后一次写入关联。项目资料与模型原始回执不随代码分发。

本分支试行单一比稿负责人。七个工作步骤、委托范围与历史稿兼容见[实验运行合同](../specs/nightflight-runtime.md)。

个人网页版按「HTTPS → 登录网关 → 回环工作台」访问个人项目与资料库。网关处理同源登录会话及模型设置，工作台按用途调用服务端模型桥。文字使用 DeepSeek，带图理解和生图使用 OpenAI。桌面版使用同一工作台及模型协议，由原生菜单和 macOS 钥匙串管理设置。运行数据、模型密钥及导出的历史项目快照由所有者单独保管。部署和迁移见[个人工作台](../../deploy/onepitch/README.md)。

# 夜航本机入口

### 创意总监试用

轮次启动时，只有明确开启创意总监才能传入 `directorVersion`（`2.3`、`2.4` 或 `2.5`）。未传的旧客户端用 2.3，当前页面开启后预选 2.4。重试从轮次读取版本，已有选票不重算。2.4 在同一次简报复核中增加 `ballots[].proposal`，由 `memory`、`demo` 和 `reason` 组成。两个编号均可为空，均为空时为弃选。汇总 `review.proposal` 按两项职责和作品编号完全一致的整套选票计数。至少两票且票数最高才进入 `options`，同票并列。若任何评审报告并列首选中含有明确的简报硬伤，`blockedIds` 标注争议，整项暂缓。原三项汇总独立计算。

2.5 在四次首读之后，四次原稿复核之前，独立询问四次创意潜力，仅传本岗首读与原图、任务信息。新增 `review.potential`，其中 `ballots` 记录每岗 `lead`、`reason` 和十个 `works`。每张动作只能是 keep 保留、revise 改执行、demo 仅演示、drop 放弃。前两类合计至多三个，`lead` 可为空或取自前两类。首选 `verdict` 至少两票并保留最高平票。保留集 `shortlist` 先计首选，再按保留票从高到低装入至少两票的完整同票组，遇到超过三张的组即停。`blockedIds` 合并原稿审查发现的全部硬伤。方向建议不会改变原稿主推、组合、勾选或交付。

独立脑暴沿用同一会话与轮次表。`start` 仅在带布尔值 `director:true` 时启用。轮次保留原输入和可选的 `director`，其中记录规则版本、阶段、筛选依据和评审结果。旧轮次无需迁移。桌面体验包的 director 配置单独存放用户数据和模型设置，不改个人站的访问范围。

- `tools/nightflight/brainstorm-engine.mjs` 沿用原图预处理、模型接口和选图校验。`brainstorm-director.mjs` 组织两次调用，记录十四案构思和取舍，只让合规的十案进入原有串行生图。自由发散不读历史母图。
- `brainstorm.mjs` 在原图齐全后按摘要核验本轮快照。`brainstorm-jury.mjs` 为每个角色打乱图片顺序并重新编号，先收齐第一印象再各自对照简报，恢复原编号后分别汇总三项选择。成功的策划与评审保留可用的请求标识、模型和输入摘要。现场材料与模型原始报文不进 Git。
- 等待评审时轮次运行中。停止、失败或重启均保留完成的图。十张齐全时轮次完成，评审状态另存。`review` 只对未完成评审的总监轮次重试。前端 `BrainstormDirector.tsx` 负责手动揭晓与证据查看，不改选图、不创建提案。

### 摄影样机

PhotoStudio 可独立导入原稿，或接收交付面板的源文件。内置无品牌底图随应用离线分发。包装场景在手提自立袋（`carry`）基础上新增手持饮料瓶（`use`）和桌面礼盒（`gift`）。

单独确认生成底图后，浏览器向 POST `/api/brainstorm/photo-scene` 发送 `target`、`scene`、`confirm` 与可选的 `description`。仅包装可另选 `form`（`pouch`、`bottle`、`box`）。服务和引擎均校验组合，省略时沿用旧版场景默认值。引擎分别组合环境、载体和持握要求，空附件请求只生成空白底图。作业临时目录在完成后清理。

浏览器识别候选四角，校正后使用逆透视采样、透明度和可选光照合成。瓶身按平面标签或瓶身照片处理曲面，礼盒按正、右、顶三面分别取样。前景蒙版叠加预设遮挡和手绘修正，从未修改的底图还原前景。原稿、各面文件和画笔操作都留在本机。

交付记录源文件与底图摘要、四角及参数，另记包装形态、各面来源摘要与角点、遮挡计数，并验证预览与 ZIP 内的摄影稿字节。打包函数同时返回 ZIP 和实际写入的摄影稿引用。交付面板在点击下载时按稿件记录，关闭时检查全部已附稿，包括暂时隐藏的稿件。同一场景换稿后使用新的引用。下载记录只在当前面板中有效。无数据库迁移，不改变后台自动提案的图片调用路径。

### 场景选择

浏览器交付面板与桌面正式提案共用纯函数 `shared/nightflight-scenes.mjs`。前者按轮次快照和作品描述在本地合成可选场景，后者在已有视觉延展任务内选用相应的场景指令。两者均先区分包装和主视觉，再考虑明确的媒介、排除条件、人群与品类。无需新增服务或迁移项目。

### 版本与终审

服务把处理阶段、反馈、附件与采用关系、产物引用和终审信息封入项目历史。恢复请求使用项目动作 `restore_version`，携带历史标识、预期修订号与幂等编号。原件保留在项目目录，恢复前检查归档指纹，保留分支历史而不重复调用模型。前端依据当前文件派生的 `delivery` 状态区分已生成、待核、必改和可交付。恢复记录不含运行锁或命令回放。

### 独立创意脑暴

图库作品的交付层使用本地 Canvas 与 fflate，按作品依次处理，检测重复文件与资源上限。尺寸、样机、创意说明和校验清单只写入浏览器下载，用户资料、完整简报与图库参考不额外打包。


本机前端 `#/brainstorm` 独立于两种提案模式。入口可从首页、简报草稿或当前项目打开。草稿和项目会带入文字、简报附件和已指定的提案类型。仅在用户采用时把一张作品、创意说明和简报交回新建页，后续沿用原有提案流程。

`tools/nightflight/service.mjs` 在本机及同源校验后分派 `/api/brainstorm`。个人网关拒绝转发此路径。`brainstorm.mjs` 在同一份 SQLite 的独立表 `brainstorm_sessions` 存储会话、轮次快照、收藏和作品关系。图片在数据目录下的 `brainstorm/<会话编号>/`，只按会话已登记编号读取。一个会话只运行一轮，停止和退出均保留成片，重启不会自动继续付费操作。

首轮生成和 AI 找参考都要求 `brief` 含有效文字。只选参考、上传图片或填写补充方向可存草稿，不能单独发起首轮。已有轮次的续作和失败重试沿用原规则。

本机 `POST /api/brainstorm/brief` 接受 `uploads` 文档列表，返回提取的 `brief`，不创建会话或调用模型。文件名、页码和图片对象占位不计入正文。输入变动时丢弃旧的读取结果。前端将本次提取的正文与手写内容合并，图片单独提交。

「找参考」默认手动检索，独立于产出类型。打开后才读取本机图库。切换到 AI 页签只预览需求，确认后才发起推荐。更改产出类型或输入后清除旧推荐，保留显式选图，重新请求需确认。

`brainstorm-catalog.mjs` 只读本地 WorkBot 审核通过的预览，写入期间暂时停用。`brainstorm-engine.mjs` 复用模型适配器，为选图、十案策划与逐张创作分别构造输入。自由发散只使用当轮起点、用户供图和明确参考。收藏与母图独立。图库参考默认一次有效，锁定后才自动跨轮。详见[本机说明](../development/nightflight-local.md)。

夜航的视觉采用动作调用同一排版入口。包装和 KV 使用[客户逐页编稿与排版交接](../plans/客户提案结构与排版交接_试行.md)：服务筛选采用稿，适配器绑定本版证据及逐页材料，Deck Studio 编译后同时保存带物理页码的逐页稿、预览和 PPTX。其他任务保留原有排版路径。

`tools/nightflight/manuscript.mjs` 从同版阶段原件取材，核对策略正文及采用图，调用夜航读图模型。DeepSeek 按 [ppt-slide-script v4](../../skills/ppt-slide-script/SKILL.md) 写逐页稿。编稿校验区分印刷规格、实物与线描，排除图注中的无关计数。服务保存 Markdown 或供排版使用的逐页数据以及实际请求和回执。Deck Studio 绑定同批 PPTX、预览和逐页图。[本地终审](../../tools/nightflight/final-review.mjs) 读取这批原生证据，执行三岗、精修和复验，服务绑定原稿、精修版及提案人验收。

用户页面经同源服务读取本地项目。服务按阶段调用岗位模型或 Deck Studio，保存阶段原件、操作及版本。夜航的研究执行器生成带来源的发现和交接判断，项目服务据此决定推进策略或停在研究补查，研究详情展示同版判断。新文案由 DeepSeek 加载原版 slogan-engine 创建三组自由方向。项目保存候选、作者自选号、负责人推荐和两次调用回执，正文从作者选中的原稿生成。旧双团记录按原协议呈现。独立正式审核和部署仍按各自合同验收。目录及模块见[本机运行说明](../development/nightflight-local.md)。

夜航视觉执行器用 `tools/nightflight/visual-references.mjs` 将文案方向和实际原图绑定成逐案用图记录。上传图缺少方向依据时，公开图片检索器取回候选字节，视觉执行器核对内容并记录借鉴用途；服务保存来源与原图身份，按实际比较记录向排版交接。生图会话使用该方向选中的文件，包装并排评审独立检查同类图。见[主视觉候选与补图方法](../development/nightflight-local.md#主视觉候选)。

视觉编排和排版共用本版文案读取。桌面海报先用 `visual-references.mjs` 核读主参考，再把原图实见借项、文字 API 的改法和定稿标题组装为生图请求。每张的五项条件随生图回执保存。评审先盲读实图，再按同一份条件核对固定观察。疑点用主参考和对应候选原图单独复看。出图后 `visual-batch.mjs` 核对标题、品牌与商品字样，使用 `visual-comparison.mjs` 取原图无损裁片复读疑点。借改核对及全自动三案构图比较各有独立记录。候选、评分、原图和模型回执随版本保存。桌面独立海报用实见硬伤核定候选资格，用四岗意见排采用顺序。服务验证该顺序后发布，视觉页展示待修问题和推荐状态。包装评审把客户原件与同类对照分别标明，按盒身实际印字决定候选能否推荐。桌面通过「视觉理解」配置调用读图，首次预填 GPT‑6.2 Sol。

# 成稿汇总与原件读取 · 2026-11-15

成稿运行时从原任务、图像、评审及交接记录重建完整内容。启用大型汇总回执时，负责人和运行时核对同一 SHA-256，交给排版的仍是完整成稿文件。文案及成稿接收器、通用 Deck 输入口和排版前配置读取按[排版前合同](../development/proposal-prelayout.md)限制单次快照大小。

渲染程序可调用 `mapper.captureForRender(request)` 一次取得当前五源、已核对图片字节和私有票，再在导出后调用 `mapper.consume(token)` 重开原件。消费会重新核对数据库身份、快照、方法、原评与图片；本次与捕获时的输入或映射摘要有差异时拒绝交付。现有调用者仍可分别使用 `capture` 与 `consume`。

# 排版前检查与通用输入 · 2026-11-12

proposal-prelayout-contract/domain/native复用普通HTTP和实际store原件接收，专用layout job保存同版五源、原report与未知结果。generic-deck-input-mapper只经私票接当前原件并消费实际检查；前端prelayoutReadback独立只读scope与ProcessArea折叠报告不授执行、B生产或终审资格。source/semantic/方法、snapshot与稳定元组分别核对，不借本检查的入账假造上游变更。

当前30源码和30便携native检查接入，实际五源/B/Deck与完整App后段仍待新案验证，见[运行合同](../development/proposal-prelayout.md)和[本轮范围](../development/proposal-prelayout-verification-20261112.md)。旧模块图按原时点保留。

# 本地原图保存与同快照只读图谱 · 2026-11-12

reference-runtime抽出createReferenceMaterialStorage，视觉A只让存图/用途脱离模型执行开关；页面读取独立storage旗标，其他执行与未决锁保留。brief-server canonical GET与research-service调用sketch-native-reader，原store read-admission核当前source/IO；sketch-read-graph保留未知图谱并校验原job/attempt请求，前端sketchReadback和sketch-contracts只读同快照结果，不提升执行资格。新A命令记录实际时间且不回填旧audit。

当前九草图/54报告、B实际原件、排版前比稿检查、通用同Deck及终审/PPTX仍各有接线与实际验证工作，不由只读桥或组件样张签通过。范围和证据见[核验](../development/visual-storage-sketch-verification-20261112.md)。以下保留原时点模块图。

# 当前视觉参考与明确视图接线 · 2026-11-12

当前应用经visual-a-service/http复用原参考、草图与v2 runtime，actual claim核固定技术请求、source/target/binding和未知结果；新marker及claimOwner保存一次衔接的原结果。COPY同类重放修复沿原owner/creative模块，不建新业务状态机。前端严格初始129映射、原图与参考组件见[运行合同](../development/visual-workflow.md)。完整App草图/v2、成稿至交付仍按实际原件继续，不恢复旧run或内容审阅岗位。

Brief可选视图要求在既有交付内容内部传递，native final plan直接读取原task.brief约束每方向kind/views；原source字节/hash、旧明确要求与方法保持。真实UI、便携metadata和业务批准分别留证，最新[状态](../../status/current.md)不以数量签通过。以下为原时点地图。

# 当前PDF原件接入 · 2026-11-11

当前应用通过brief-server/brief-intake-service复用旧intake-runtime与intake-document-store，保存PDF原字节及同项目操作，前端按完整卡与原件身份读取/恢复/下载；不启动旧队列、解析或模型。模块合同见[PDF原件](../development/brief-originals.md)，默认旧模块地图继续保留原时点身份。

# 七阶段运行协议与研究接入 · 2026-11-11

新项目proposal-seven-v1从原生域和SQLite保存协议身份，旧记录保持旧STAGES。研究任务绑定固定r7方法SHA和实际prompt回执，受限服务仅处理指定研究，不恢复旧job；HTTP研究原件按实际正文SHA读取。默认执行关闭；当前读者登记、首读、typed修订和独立复查复用旧执行器，实际文件与全部席位齐备后才允许相应研究交接。模块职责与缺口见[接续](../development/seven-stage-research.md)和[读者运行合同](../development/research-reader.md)。

# 本地简报HTTP合流 · 2026-11-11

当前`apps/workbench-preview/src/services/http`以DTO、Brief封装和briefModels从同一原生快照投影项目、任务卡和七阶段提案。`tools/workbench/brief-server.mjs`提供项目与简报受限读写，只复用域和存储；没有执行器、恢复或调度副作用。根dev:brief与dev:http为独立入口，旧完整server、scratch、运行数据保持。具体修订、版本、回执和限制见[合同](../development/http-brief.md)。

# 岗位组织与页面治理 · 2026-11-11

业务分工与开发分工统一见[Agent组织总览](../agents/README.md)，逐页责任、保留结构及实际入口见[页面索引](../pages/README.md)。比稿Agent统筹业务，开发统筹组织实现，工作台UI负责人维护共同基线，独立UI审核者复验。排版内部页面由排版负责人负责；[整案终审](../specs/final-review.md)与内容、代码、UI及人类决定分开留证。

这是本轮明确的岗位与交接规范，当前仍由开发会话人工编排。通用生产服务与真实Agent调度没有因此接通。以下案例实现与历史记录保持原身份。

# 青屿终审记录绑定 · 2026-11-11

本轮终审（归档路径 `../../output/qingyu-final-review-20261111/README.md`）新增独立预览qingyu-final-review模块，保存真实独立裁定适配数据。record解析只读字段、五职责和23页；bind核整包记录、动态layout输入SHA、23页备注末行inputIdentity、ID/标题/Unicode正文及17份编译/渲染/上游源SHA，输出not_recorded/current/historical/stale。整包inputSha不与layout context hash混用，旧票不得套新输入。

QingyuLayoutPreview复用原读取、resolver、同Deck及epoch/abort准备，返回{deck,review}；下载仍消费deck。FinalReviewSummary展示结论、7建议及页码/owner/action，长依据、原句和原票索引折叠。正式状态和数据库不写，不新增业务API。当前4417；旧静态及旧serve保持。完整模型原票、质疑与裁定在本轮scratch，业务诊断不等于UI或生产批准。以下历史实现保留。

> 规范归属与版本现由[规范基线](../specs/README.md)统一登记；本页用于定位实际实现，不将工具存在当作业务已接通。

# 终审阅读模式 · 2026-11-11

终审页接续（归档路径 `../../output/qingyu-delivery-20261111/README.md`）在活跃独立预览复用QingyuLayoutPreview，新增可选presentation联合类型，默认layout，delivery模式先Deck、再只读待审摘要与折叠比较、最后演练下载。原current/historical/unavailable输入校验、同源prepare及取消保护保持；无新增业务API或正式状态写入。

DeliveryStage精确分派青屿，原生案例内嵌实际Deck，比较默认折叠。ProposalArea仅将delivery人工面板后置，原actor、权限、expectedRevision保持。stageOwners仅显示终审为比稿Agent，不改保存的历史lead。旧静态入口恢复原字节，当前4417由独立Vite提供，正式apps与后台未接续。以下历史实现记录保留。

# 七阶段与青屿整案排版投影 · 2026-11-11

本轮排版与UI复验（归档路径 `../../output/qingyu-layout-20261111/README.md`）在原4415采用。`domain/proposal.ts`保留八个存储身份，新增七项`ACTIVE_STAGES`；前台导航、统计、待办、助手及本地新模拟使用活动序列，视觉直接进入layout。原审阅正文与意见只读保留在历史；旧主route替换到layout并清除旧审阅focus/version。四个旧写入口拒绝新增决定、意见、正文修改及意见处理；原数据不标done。

`proposal/qingyu-layout/preview.ts`复用主题依据resolver，核青屿项目、研究头、Brief及封存策略/文案/图像登记，输出current/historical/unavailable。`assemble.ts`以原研究9页、策略3页及当前三方向原句原图组装23页Deck；`QingyuLayoutPreview`用既有准备/下载取消保护将同Deck交给Viewer和导出器。`LayoutStage`仅对精确青屿且原layout为空时进入只读分支，其余原生方案及风格选择保持。

比稿Agent实际做排版前材料核对，既有缺口随稿保留，不另设前台审阅门槛；岗位见[比稿Agent](../agents/proposal-director.md)及[排版负责人](../agents/layout-owner.md)。本轮未新增生产HTTP API、业务状态写入或通用无人值守编排。原得闲后端和冻结源不迁移；排版后终审与在线编辑仍按实际权限和状态独立处理。

实际浏览器逐页、翻页、缩略、目录、键盘、全屏、两桌面宽与主题及下载核对完成。R4修当前未开始导航淡字，R5修全屏说明与新增方向副文分行；均有独立窄审、构建与实际复验。最终PPTX核23页、3原生图表及XLSX、三圈、原文和11件原图；未作PowerPoint原生渲染。以下是退役环节的历史实现与此前节点。

# 历史：内容审阅的固定模板与真实快照 · 2026-11-11

内容审阅页（归档路径 `../../output/qingyu-content-review-20261110/README.md`）新增通用 `content-review/model.ts` 与 `ContentReadthrough.tsx`，分别承载总体、原审、比稿摘要及实际问题、承接、叙事、原句配图和真实修改记录。青屿 `qingyu-content-review/preview.ts` 单独适配原审与比稿原件，继承主题的项目、头、Brief和R4守卫，并逐字比较实际策略、文案和视觉注册输入。

ContentReviewStage保留原正式编辑，青屿预览只匹配正式内容为空且阶段未开始。ProposalArea复用唯一Contributions与既有右栏，stageOwners更正旧保存岗位的显示，不修改业务对象。R2分离署名并补原句，R3只修本页grid间距和深色选中色。实际浏览器核验完成，无新业务HTTP接口或后台启动。当前三项未决，正式阶段、排版及PPT编辑保持原边界。以下为此前节点。

# 视觉页完整试稿投影 · 2026-11-10

本轮UI与素材（归档路径 `../../output/qingyu-visual-ui-fill-20261110/README.md`）新增qingyu-visual/concept-images.ts typed表，限定封存bundle/r2与n7,k4,v2集合，按方向绑定主图、三草图、整板样机。15PNG在public/visual-concepts/qingyu-20261110追加，旧六参考/原件/来源及只读resolver保持；并未构造正式VisualBranch或通过记录。

QingyuVisualPreview维持原方向/三视图和Modal；协作唯一挂载并前置，VisualOwnerInfo默认折叠。R2整板最大宽940px、缩略图aria-hidden，主图alt保留。ProposalArea只更正演示说明，权限、草稿、API及正式业务接线保持。生成身份、原件与提示词和前端实现采用分别记录。以下为此前实现。

# 视觉页面恢复原版式 · 2026-11-10

原4415当前实现（归档路径 `../../output/qingyu-visual-layout-repair-20261110/README.md`）恢复QingyuVisualPreview的主图与右侧评审、三样机图位及三纸页结构。PreviewWorkspace默认收起规范与协作，展开不再占主区列，唯一Contributions持续挂载；显式开关管理焦点。查询、resolver、身份、权限及正式阶段接线保持，未增加业务API。以下为此前实现记录。

# 青屿视觉流程与项目规范 · 2026-11-10

当前视觉流程与页面（归档路径 `../../output/qingyu-visual-workflow-20261110/README.md`）继续使用只读 QingyuVisualPreview。`eligibility.ts`供 VisualStage 与 ProposalArea 共用精确分支；`workflow-intake.ts`核对封存参考接续与既有文案/研究，状态仅为 collected-unreviewed 或 unverified，不产生正式视觉对象或通过结论。`workflow-record.ts`关联实际岗位接续包与规范身份。输入主区和侧栏由同一次 resolver 持有，保留历史、不可用和刷新异常。

ProposalArea 将唯一 Contributions 节点传入 VisualStage 的青屿预览，其他项目及已有正式视觉仍沿原路径；原 actor、expectedRevision、权限、草稿和整阶段 target 保持。当前 n7/k4/v2 不映射成正式视觉方向。三视图对照与空稿只读；原六包装图不改字节。

项目[视觉开发负责人](../agents/visual-owner.md)从[统一 Skill](../../skills/visual-development-lead/SKILL.md)读取阶段检查和任务附录，保存调用版本与授权。本次只有真实参考接续，未运行独立视觉评审、生成或完整后台编排。规范结构检查不能证明美学成立。以下旧实现和原生成身份保留。

# 模块与实现地图

最新青屿实际包装参考（归档路径 `../../output/qingyu-packaging-references-20261110/README.md`）在qingyu-visual新增静态类型清单，严格绑定文案包/r2/n7,k4,v2，复用原resolver和身份三态。只替换参考区域，未传part时默认process；所有正式视觉及后续图位沿用。五件原图public追加、两件r3原件复用，没有新业务API或存储写入。见接续说明（归档路径 `../../output/qingyu-packaging-references-20261110/FRONTEND-HANDOFF.md`）。

最新青屿视觉布局预览（归档路径 `../../output/qingyu-visual-layout-20261110/README.md`）由qingyu-visual/QingyuVisualPreview.tsx提供专用只读投影。VisualStage仅在精确青屿包装、正式主题和视觉均为空时进入；非空视觉及其他项目沿原组件。新CSS限定预览范围，复用原扇面、文件夹和左右结构。

数据直接消费现有文案resolver的封存当前轮，继续保护case/head/brief/R4与current/historical/unavailable及刷新错误。局部状态仅为浏览、参考卡和Modal；不构造VisualBranch、ArtSpec、分数或视觉版本。原n7/k4/v2不强转A/B/C。没有新增业务API或持久化写入。实际接续见前端交接（归档路径 `../../output/qingyu-visual-layout-20261110/FRONTEND-HANDOFF.md`）。以下为此前结构。

最新青屿文案完整一轮（归档路径 `../../output/qingyu-copy-full-20261110/README.md`）在qingyu-themes新增封存包与边界解析。原稿、四岗原评、对应对抗、追加复核及总监推荐分别绑定实际来源；复核经异议、方向、维度、原分和状态对应形成有类型投影，保留原始JSON。正文只读三卡及建议，三组详情默认关闭。数据身份为本地R1/R2两稿，不伪装为后台已自动编排。

preview继续复用既有case/head/brief/R4/当前策略保护和只读查询，历史/不可用/刷新错误行为保持。实际字节核对在本地构建与采用前完成，浏览器只验证包内对应和展示。原研究生成仍r6，策略仍用户认可的简洁三板块；无新业务API、状态写入或方向选定。实际接续见前端交接（归档路径 `../../output/qingyu-copy-full-20261110/FRONTEND-HANDOFF.md`）。以下为此前结构及其当时状态。

最新三环策略图与文案初稿（归档路径 `../../output/strategy-rings-copy-20261110/README.md`）由qingyu-strategy/intersection-page.ts在同套原生Node上构造第二页，Page.template增加strategy.venn身份，Draft及vendor未改。仍先按原顺序编译整三页再替换中页，首末页与页码不变。文字、圆和引线由既有SVG和PPT对象写出器消费，本轮没有实际PPT导出或编辑验收。

qingyu-themes/preview.ts绑定当前策略展示稿ID并复用既有只读依据resolver。QingyuThemesPreview.tsx接入ThemesStage的精确青屿包装/空文案分支，三套初稿、理由与备选可读，其他项目仍走原实现。未增加业务命令、状态写入、方向选定或Skill；正式编排仍待对接。以下为此前结构及采用记录。

当前策略三板块（归档路径 `../../output/strategy-owner-simple-20261110/README.md`）使用本地summary.ts固定三页，经现有compile和DeckStudioPage纵向显示；主题与研究一致，不扩共享模板、内核或导出接口。正文为研究结论、三维交叉点与发力点，页末统一依据与历史。preview.ts继续拥有case/head/brief/R4及当前、历史、不可用三态。

策略负责人按[基础岗位要求](../agents/strategy-owner.md)工作，当前方法导航不再要求策略Skill。此为项目岗位要求与独立前端的采用，正式业务自动编排尚未重接。旧r3/r2/r1、原研究身份和审查均保存，新展示稿不继承旧批准。以下策略方法与实现描述为历史节点。

当前青屿策略第三版方法重推（归档路径 `../../output/qingyu-strategy-r3-20261110/README.md`）已更新4415。`draft-r3.json`保存送审正文和七项判断，安全渲染段落、列表与比较表；`reviewed-strategy.md`及`reviewed-packet.json`绑定实际送审稿、账本和显示身份。三方独立中性首读后核完整依据，原角色复核v2并关闭STR-01。范围只到定位建设与优先验证，不是实际购买或正式业务批准。

`preview.ts`保持case/head/brief/R4字节及三态保护，只读原研究与任务卡。`ClaimRecord`分列原R4闭包、本轮用户虎跑泉设定与公开补查。外置身份和本地采用核验固定策略方法r3、原研究r6、输入清单、三角色原件及问题关闭；CURRENT仍是项目方法导航，未接正式后台自动执行。见前端接续（归档路径 `../../output/qingyu-strategy-r3-20261110/FRONTEND-HANDOFF.md`）。

以下策略r2/r1段落均为历史结构和当时身份。r2曾被用户退回（归档路径 `../../output/qingyu-strategy-rejection-20261110/README.md`），旧稿、样图、文案及原审查保留，不构成当前认可。

当前青屿策略r2（归档路径 `../../output/qingyu-strategy-r2-20261109/README.md`）已实际使用策略方法r2（归档路径 `../../output/strategy-independent-review-r2-20261109/README.md`）重推并更新原4415。两个隔离角色先独立读稿，用户先冷读样例再核证；修改实际稿件后，两个新上下文复核同一02版。方法指针仍为项目导航，未接正式业务编排或改变研究/策略状态。

独立前端`src/proposal/qingyu-strategy`用单份`draft-r2.json`拥有页面实质文字和14条判断，`sample.svg`为同包冻结的原生矢量资源，分区引用而不重绘。JSON边界核引用与候选/机制/样例关系，纯resolver保留原case/head/brief、R4原字节守卫及current/historical/unavailable；页面只读原研究与任务卡两接口。外置identity由本地工具真实核回执字段、SHA与第一读，不冒称浏览器运行时密码核验。研究原生成r6与当前策略r2分列，旧策略r1（归档路径 `../../output/qingyu-strategy-20261109/README.md`）保留。见前端边界（归档路径 `../../output/qingyu-strategy-r2-20261109/FRONTEND-HANDOFF.md`）。

当前版式工坊（归档路径 `../../output/deck-studio-integration-20261109/README.md`）在研究和整案两个入口复用。独立前端`src/proposal/deck-studio`封装原DeckEngine 1.7.0，`templates.ts`检查受控模板与容量，`engine.ts`调用真实build并核图元及具名槽，`chart-layout.ts`准备共享图形坐标。`prepareResearchDeck`读原R4和R2，`prepareProposalDeck`读已有实际提案与风格，两者输出同一Deck/Page模型，供SVG及`exportDeckStudio`消费。导出使用原生PPTX对象与内嵌XLSX，未调用原包服务器、AI、字体下载或示例生成。

`QingyuStudioView.tsx`为默认五章九页阅读，完整证据和历史价后置；R1至R4继续可选。`LayoutStage.tsx`及`DeliveryArea.tsx`按本案每个风格准备实际Deck，未就绪项目不生成整案。`deck-studio-ui.tsx`管理上下文、取消及实际下载。原版本绑定、媒体SHA、权限与expectedRevision保持，模块不创建业务批准或阶段写入。项目Skill r7采用（归档路径 `../../.scratch/deck-studio-integration-20261109/SKILL-ADOPTION.json`）仅是模板输出规范，原R4/r6及R2/r3生成身份保持。源码和原入口实际身份见前端接续（归档路径 `../../output/deck-studio-integration-20261109/FRONTEND-HANDOFF.md`）。以下为此前实现记录。

当前青屿研究页默认公开资料报告修订4（归档路径 `../../output/qingyu-research-r4-20261109/README.md`）。`QingyuReportRevisions.tsx`保持原case/head/brief守卫，再选择R4及历史阅读版；非法R4不回落冒充正文。`report-r4.ts`解析五章六类图版与来源闭包；图表仅引用事实数值，竞争分组引用带依据的综合判断。四件原包装登记逐项继承R3，生成情境独立标识。`QingyuR4View.tsx`只读展示并收起完整依据；`pptx-r4.ts`按同源路径、签名和SHA核图后在浏览器生成原生PPTX，保留图表工作簿和完整备注，无新业务API或服务端生成放行。

项目Skill r6采用（归档路径 `../../.scratch/qingyu-research-r4-20261109/SKILL-ADOPTION.json`）为本轮人群/竞争实际研究的方法身份，源数据、实现清单与原入口回执（归档路径 `../../.scratch/qingyu-research-r4-20261109/verification/LIVE-VERIFICATION.json`）分别记录。正文/详情/排除材料先分流，竞争覆盖与清晰原图分开，四维综合不重复四段摘要；事实核验、模拟读者和原生呈现各自验收。项目Skill未全局安装或接正式业务编排，原R2/R3继续保留各自生成身份。下述是历史实现记录。

当前青屿采用研究修订3（归档路径 `../../output/qingyu-research-r3-20261109/README.md`）。`qingyu-report/report-r3.ts`在边界解析独立schema3：sources/facts/findings/gaps/media与五章内联blocks；数值只存Fact.quantity，模块引用事实ID。封闭当前四种证据身份，本地BRIEF不能冒充公开研究，产品媒体只接受原产品图。共享证据可达集跟进finding原子事实及派生依据；网页详情与PPT备注使用相同完整记录。

`QingyuReportRevisions.tsx`保留原binding拒绝与历史上下文，再显式切3/2/保存1；修订3错误不伪装回退。`QingyuR3View.tsx`呈现21个模块与底部唯一整报告下载，旧两版逐图控件移除，原数据/原件/导出历史不删。`pptx-r3.ts`用已装PptxGenJS生成原生图表/内嵌工作簿、独立文本形状表格与图片；全媒体同源/签名/SHA核齐，取消或上下文改变不交付。31页当前下载与逐页证据见交付记录。没有新增正式业务HTTP API、批准、job或存储写入。

项目Skill r5采用（归档路径 `../../.scratch/qingyu-research-r3-20261109/SKILL-ADOPTION.json`）为本轮真实资料重跑的方法身份，前端实现CB952…为独立实现身份；旧R2仍保留旧r3研究与r4图版来源，不能冒称新版本生成。源、采用、前端接续和未接能力见交接说明（归档路径 `../../output/qingyu-research-r3-20261109/FRONTEND-HANDOFF.md`）。以下保留历史实现记录。

此前青屿修订2通过六张研究图版（归档路径 `../../output/qingyu-visual-boards-20261109/README.md`）默认呈现。ChapterBoards.tsx（归档路径 `../../.scratch/frontend-ui-optimization-20261108/source/proposal-workbench/src/proposal/qingyu-report/ChapterBoards.tsx`）组织六类图形与资产身份，`QingyuR2View.tsx`把完整章节放进可展开详情。`board-export.ts`克隆实际SVG并核SHA内嵌图片，PNG固定1920×1080；SVG接收环境需要中文字体。生成场景为独立示意资产，不进入原八图证据清单。著作图版必要引用不足或集合超出支持范围时明确不可用，合法原分析仍可读。解析器、绑定、版本选择及业务接口未改。

项目Skill r4采用记录（归档路径 `../../.scratch/qingyu-visual-boards-20261109/SKILL-ADOPTION.json`）绑定八份文件，新增任务与证据匹配图形、结论先行、详情后置及图像身份随导出的合同。下述原r3采用身份仍是当前R2研究的生成依据，本轮r4只改变呈现规范。正式业务编排和全局安装仍未接入。

此前青屿研究页默认展示公开资料报告修订2（归档路径 `../../output/qingyu-research-rerun-20261109/README.md`）。`QingyuReportRevisions.tsx`在原绑定守卫之后选择新稿与保存的第1版，切换卸载抽屉，版本选择仅驻留组件状态。`content-r2.json`通过独立边界解析，规格、包装报价、图像身份和图表数值各自引用；未知价格不补零，历史价不冒认当前标价。六件茶包装与两件邻近品类分组，比例图明示0至100%轴。新稿损坏明确报错，不用旧稿冒充新稿。未写回保存的研究头、任务确认、批准或阶段状态。

项目调研Skill采用身份（归档路径 `../../.scratch/qingyu-research-rerun-20261109/SKILL-ADOPTION.json`）绑定七份实际文件。先按任务目的提出市场、人群、竞争、产品与载体作用问题，再并行资料检索、负责人综合、独立事实及读者复核。本次实际调用发生在开发调研过程，正式业务编排器没有因此接入Skill或新增API。

首版青屿包装案例的结果模块（归档路径 `../../.scratch/frontend-ui-optimization-20261108/source/proposal-workbench/src/proposal/qingyu-report/QingyuReportView.tsx`）保留为可选历史稿。固定五块为行业与市场、人群、竞品、产品本身、研究结论，先结果后图证，方法与核验默认折叠。单一 `content.json` 经过边界解析，图表数值引用datum及valuePath；`binding.ts` 严格绑定独立研究头和任务卡第1版，混读、同版范围变化与头更换拒绝正文，新简报仅提示历史状态。公开资料和原图不等于消费者实测，任务本身是虚构工程示例。见首版界面与交付范围（归档路径 `../../output/package-results-workbench-20261109/README.md`）。

`services/cases/installQingyu.ts` 在原normal库的各自锁内重读并增量安装独立示例，schema6/4保持；安装marker随原库保存，已装项目删除后不自动复活，占用身份不覆盖，empty场景不安装。两个存储key分别恢复，不保证跨key原子提交；无Web Locks的本地存储不安装。青屿无确认、评审、job或放行记录，正数coverage缺口阻止默认就绪。原用户数据、命令及露玛独立报告保留；没有新增正式后端API或研究编排器。

设计调研方法另有可审阅Skill候选与三任务演练（归档路径 `../../output/design-research-skill-v2-20261109/README.md`）。候选位于 `.scratch/design-research-skill-v2-20261109/candidate/design-research-lead`，分工来源底稿、事实/图像原件、独立读者及来源核验分别保存；独立演练页由该目录 `render-lab.py` 读取统一台账生成，R2.2增加实际可见的事实级定位，原版本保留。包装试稿内容已单独接入上面的结果模块，Skill本身尚未接业务编排或任何业务API，不覆盖已保存报告、Brief、审批或运行身份。

露玛研究页当前采用具体案例报告模块（归档路径 `../../.scratch/frontend-ui-optimization-20261108/source/proposal-workbench/src/proposal/research-case/CaseSlot.tsx`）。固定报告 `case-report:luma-uk-20261109-v1` 按行业与市场、人群细分、竞品分析、产品与包装、突破口五章组织，读取单一公开资料/数值/图片观察/分析前提账本，独立于原工程研究Artifact、Claim及审批。英国为明确的案例范围，原始简报不回写。公开来源详情不进入旧论点核验器；原检查条、方法视图和研究板在露玛的“既有研究与核验记录”内保留，青屿外的其他项目沿用原视图。

`research-case/binding.ts` 要求项目、历史简报快照及两份读取结果中的当前研究身份一致，也核对项目修订号；混合版本暂不展示，并可只读重新核对。新简报仅提示历史适用范围，不自动改正文。`report.ts` 校验来源、前提无环、单位与计算输入，每个SKU的单位价格必须用自己的标价与容量。参考图按原件SHA留存。正文和图表不触发模型、生成、业务写入或批准。具体研究结果、公开出处和本轮范围见案例报告（归档路径 `../../output/luma-research-report-20261109/RESEARCH.md`）及界面核对（归档路径 `../../output/luma-research-report-20261109/review.html`）。下述方法模块仍用于其他工程示例或历史查看，不能代表实际业务研究已执行。

研究阶段新增方法与图表模块（归档路径 `../../.scratch/frontend-ui-optimization-20261108/source/proposal-workbench/src/proposal/research-method/ResearchMethodView.tsx`），读取现有 `ResearchWorkspace` 与 `getBriefHistory`，按报告 `basedOn.briefVersion` 选取历史任务条件，再形成三个视角与机会假设的只读投影。`Artifact.researchMethodPlan` 是可选的版本化问题记录，由现有本地 `createResearchVersion` 创建新报告时附带；不迁移旧数据，不表示真实智能体执行。有效的历史问题内容保持原版，当前简报只用于提示过期。`researchClaims` 集中完整ID优先匹配、当前报告归属与观察证据资格；来源缺失或核验过期不会升级为已证实观察。

图表使用带来源身份的可辨识联合类型及统一SVG/数据表，当前报告图与主动展开的9类独立工程示例分开。默认Luma的4/2仅为本地模拟走查记录统计，旧数值附件严格匹配原报告、简报及摘录，修改后不沿用。未知数值不按零绘图。`services/mock/i18n` 按计划绑定简报身份处理演示本地化，保留用户原文；现有版本、权限、核验和放行协议保持。见[研究方法约定](../workflows/研究方法与图表表达.md)及本轮实际验证（归档路径 `../../output/research-method-charts-20261109/review.html`）。这些变更仅在4415独立前端，真实研究/模型编排与正式业务API仍未接入。

品牌资料由可选 `Proposal.brandResources` 保存文件元数据和用途说明，原件由独立仓库（归档路径 `../../.scratch/frontend-ui-optimization-20261108/source/proposal-workbench/src/services/proposal/BrandResourceRepository.ts`）在浏览器IndexedDB按项目与文件复合键保存，提交完成后才返回成功，下载核对归属与SHA。新建页冻结文件句柄及元数据，在原工作台回执之后、提案JSON之前批量保存；未知首步结果保持锁定并复用原请求。任务页和资料库复用只读列表，服务写入沿用manage、下载沿用read策略。真实上传API、服务端文件存储及模型上下文读取仍未接入；实际边界与验证（归档路径 `../../output/brand-resources-20261108/review.html`）与旧业务原件分开。

任务卡编辑器当前统一新建、当前、历史与更新视图：项目名称后为手选提案类型，另有品牌或产品、背景、目标受众、交付内容；底部补充字段为调研问题和限制条件。新建页和补充字段的多行输入固定三行，项目任务卡主区固定五行并内部滚动。`TaskCardEditor.multilineBrand` 默认关闭，仅简报的当前、历史和材料更新视图开启，使品牌与背景同高。原13字段值和来源保留存储；可见决定字段由 `ACTIVE_TASK_FIELDS` 定义，隐藏待决来源不自动接受，也不作为确定目标供本地概览、助手及模拟器消费。项目内 `BriefEditor` 持有字段/类型草稿、保存、确认与版本审阅；负责人在未确认时使用“确认简报”，已确认后使用“更新简报”保存内联修改。未确认且有修改时，仅在保存返回真实回执后按该修订号确认。已确认修改仍审阅并保存为新的待确认版本。字段在命令期间禁用；查询和手动保留编辑仅采纳更高修订号，避免同版回填清空刚输入的内容。历史只读，材料更新固定初始 Brief、修订号及类型，避免随异步读取悄悄更新CAS基线。见当前任务卡交付（归档路径 `../../output/taskcard-content-20261108/review.html`），此前展示见项目页精简记录（归档路径 `../../output/project-page-refine-20261108/review.html`）。

简报阶段通过 `BriefView.settings` 和 `supportingContent` 组合展示，`TaskCardEditor.moreContent` 仅保留单份品牌与参考资料，位于禁用字段集之外。模式草稿由稳定的 `BriefStage` 持有，当前卡仅显示自动/协作选项，既有确认阶段配置仍保留数据。`BriefVersionRecords` 复用 BriefHistory 读取实际版本与备注；新写入的 `editedBy/editedAt` 来自受保护命令，不以确认人或查看者补历史作者，空备注可按相邻保存版本的真实字段差异概括。`ProposalArea` 仍只有一个原有想法组件，与版本记录同处简报右栏，意见作者、阶段及稿件对象不变。

独立前端的 `Brief.proposalType` 为可选版本字段，当前类型由 `MockProposalService.sync` 投影，旧记录无此字段时保留原提案类型，历史缺值标为未记录。`BriefInput.editScope: 'task_card'` 在原有CAS命令内只更新可见字段，隐藏原始值和来源直接保留底层记录，避免本地化显示回写原文。未传此编辑范围的旧调用保持原完整保存语义。新建将同一手选类型传入初始Brief与提案创建回执；不增加独立类型写入或数据库迁移。上述合同及可见字段校验目前仅在独立本地模拟服务实现，正式接口仍需对接。

前端 `useNavigationBlocker` 可由调用方指定会替换编辑器的查询键；简报正文和更新候选监听 `version/intake`，其他调用保持仅路径保护。页内历史链接使用规范提案路由；浏览器历史项记录位置，取消离开时回到原位置，不覆盖目标历史项。实际回归、独立审查与使用限制见简报阶段整合记录（归档路径 `../../output/brief-stage-refine-20261108/review.html`）。

项目概览通过只读摘要投影（归档路径 `../../.scratch/frontend-ui-optimization-20261108/source/proposal-workbench/src/proposal/projectDetails.ts`）读取成功加载的当前 `Brief`，保留草稿/已确认与版本身份；已有任务卡中被清空的字段不回退旧提案摘要。只有成功读取但无当前任务卡时才回退原 `proposal.task`，其中范围与限制保持不同含义，不写回存储。项目页头展示已保存的本地汇报日期时间，并从团队已配置的比稿负责人角色显示确认人；不从在线状态猜测负责人，也不新增项目指派或服务端身份能力。

新建提案的选填汇报时间由独立前端的 `Proposal.presentationLocalTime` 保存，摘要透传到首页两处日期显示；值为不带时区的本地日历分钟，首页仅显示日期，旧日期键只读回退。原自由文本“时间安排”保持独立，schema 4 不升级或重置。创建页等待项目与提案两次保存后才跳转，部分保存重试复用首步回执。实际核对与其他文案建议见本轮审阅（归档路径 `../../output/new-proposal-time/review.html`），不代表真实后端接口已接通。

人类成员、智能体岗位、在线状态及完成通知分别按[角色与协作需求](../workflows/人类角色与协作通知.md)和[领域词表](../../GLOSSARY.md)理解。2026-11-08已明确以人类比稿负责人为中心，并包含工作台使用者、人类视觉负责人、设计师和只读游客；右上角在线成员、统一角色权限及负责人站内完成通知已在独立前端本地演示（归档路径 `../../.scratch/frontend-ui-optimization-20261108/source/proposal-workbench/docs/TEAM-COLLABORATION.md`）实现；真实账号、跨设备同步、后台完成事件及外部消息尚未接入。

当前采用中文桌面前端（归档路径 `../../.scratch/frontend-ui-optimization-20261108/source/proposal-workbench/docs/DESKTOP-CN.md`），结果见交付与审阅（归档路径 `../../output/frontend-desktop-cn-20261108/README.md`）。固定zh-CN，移除其他语言词典与手机分支；演示DB、项目、助手与设置使用独立存储键，保留旧记录。来源原始摘录继续参与原有核验，列表可折叠，核验详情仍完整展开；未改变后端API、阶段、审批或计费。

2026-11-08 前端体验优化在独立源码（归档路径 `../../.scratch/frontend-ui-optimization-20261108/source/proposal-workbench/README.md`）完成，当前界面规则见新版规格（归档路径 `../../.scratch/frontend-ui-optimization-20261108/source/proposal-workbench/docs/EXPERIENCE-20261108.md`），入口与核对结果见交付说明（归档路径 `../../output/frontend-ui-optimized-20261108/README.md`）。该版继续使用原有服务边界和模拟数据，只调整阅读顺序、导航与响应布局；没有把工程case API接入正式前端，也没有恢复业务运行时。原定版、旧apps工程和业务根保持原位。

本轮新增模块为 src/collaboration（成员、能力表、权限包装、回执收件箱）、services/mock/transactions（共享存储事务）、proposal/contributionTargets 与 recordTargets（方向、稿件版号及历史定位）。原数据生成身份不变，未新增真实生产API。

本表是实现导航，不替代规格或运行状态。各行的测试只证明其声明的范围。完整验收入口在[开发状态](../../status/current.md)。

| 模块 | 输入与输出 | 上下游及实现入口 | 验证入口与限制 |
| --- | --- | --- | --- |
| 需求、任务卡、输入资料 | 文本、PDF、图片、链接；任务卡版本与明确确认 | [intake-runtime](../../tools/workbench/intake-runtime.mjs)、[intake-domain](../../tools/workbench/intake-domain.mjs)、[project](../../tools/workbench/project.mjs) → 调研 | [intake-recovery 测试](../../tools/workbench/intake-recovery.test.mjs)；不能自行补年龄或产品事实 |
| 调研与来源 | 同用途范围、专业资料及品牌和用户问题；来源、断言和缺口 | [research-acquisition](../../tools/workbench/research-acquisition.mjs)、[source-capture-store](../../tools/workbench/source-capture-store.mjs) → 核验 | [source-acquisition 测试](../../tools/workbench/source-acquisition.test.mjs)；合成来源不是真实市场调查 |
| 核验、修改、独立复核 | 断言、允许引用的结构化证据；支持状态、修订及复核回执 | [research-semantic-review](../../tools/workbench/research-semantic-review.mjs)、[research-readiness-split](../../tools/workbench/research-readiness-split.mjs) → 交接 | [research-operator-correction-source 测试](../../tools/workbench/research-operator-correction-source.test.mjs)；任务成功与研究通过分开 |
| 交接与策略 | 已核验资料及限制；策略原文、三圈交集、切口和结论 | [research-handoff](../../tools/workbench/research-handoff.mjs)、[handoff 测试](../../tools/workbench/handoff-runtime.test.mjs)、[strategy-contract](../../tools/workbench/strategy-contract.mjs) → 文案 | [strategy-contract 测试](../../tools/workbench/strategy-contract.test.mjs)；结论必须回答核心问题 |
| 主题与文案 | 策略与品牌、用户及传播边界；三个方向、主副文案和创意说明 | [creative-panel](../../tools/workbench/creative-panel.mjs)、[copy 目标合同](../../tools/workbench/copy-direction-target.mjs)、[local copy driver](../../tools/workbench/local-acceptance-copy-driver.mjs) → 视觉 | [copy-message 测试](../../tools/workbench/copy-message.test.mjs)；模拟评分不代表文案质量或客户批准 |
| 参考池 | 已确认文案、用户用途与同用途图库；候选、借鉴范围及评审档案 | [reference-dossier](../../tools/workbench/reference-dossier.mjs)、[V2 driver](../../tools/workbench/local-acceptance-reference-pool-driver.mjs)、[pool runtime](../../tools/workbench/local-reference-pool-runtime.mjs) → 草图 | [driver 测试](../../tools/workbench/local-acceptance-reference-pool-driver.test.mjs)；V2 完整人工采用与 129 节点评审尚未由本节点证明 |
| 草图、视觉及手板 | 文案主题、经评参考与原图；草图、选定稿、视觉稿和 mockup | [sketch-runtime](../../tools/workbench/sketch-runtime.mjs)、[sketch-review-v2](../../tools/workbench/sketch-review-v2.mjs)、[final-visual-runtime](../../tools/workbench/final-visual-runtime.mjs) → 全案内容 | [sketch review 测试](../../tools/workbench/sketch-review-original.test.mjs)；结构通过不等于美术或成稿通过 |
| 整案内容与措辞 | 策略、文案及视觉；冻结的可排版内容合同 | [complete-content](../../tools/workbench/complete-content.mjs)、[complete-content-runtime](../../tools/workbench/complete-content-runtime.mjs) → 排版 | [local content driver 测试](../../tools/workbench/local-acceptance-content-driver.test.mjs)；两案当前仍在本阶段 |
| 排版、编辑、导出 | 冻结内容、品牌参数、图片、图表；页面模型、版本及 PPTX | [layout-runtime](../../tools/workbench/layout-runtime.mjs)、[editable-proposal](../../tools/auto-layout/editable-proposal.mjs)、[受控导出](../../tools/auto-layout/controlled-export.mjs) | [编辑生命周期测试](../../tools/auto-layout/editable-lifecycle.test.mjs)；整案实际浏览器操作及指定版本完整导出仍待验收 |
| 全局终审 | 内容及实际布局、原件和导出检查；交付门禁与回执 | [final-review-runtime](../../tools/workbench/final-review-runtime.mjs)、[engineering panel](../../tools/workbench/local-engineering-panel.mjs) → 编辑交付 | [final-review-runtime 测试](../../tools/workbench/final-review-runtime.test.mjs)；工程终审不是审美认证 |
| 编排、恢复与人工节点 | 当前版本、配置、命令、决定与预算；下一动作及持久记录 | [executor](../../tools/workbench/executor.mjs)、[store](../../tools/workbench/store.mjs)、[coordinator](../../tools/workbench/local-acceptance-coordinator.mjs) | [coordinator 测试](../../tools/workbench/local-acceptance-coordinator.test.mjs)；未知调用不自动重试，偏好不升级事实 |
| 助手与前端适配 | 有限项目投影和服务 DTO；解释当前状态与来源 | [assistant-runtime](../../tools/workbench/assistant-runtime.mjs)、[assistant-projection](../../tools/workbench/assistant-projection.mjs)、[前端工程](../../apps/proposal-workbench/README.md) | [assistant-http 测试](../../tools/workbench/assistant-http.test.mjs)；通用前端最终联调仍未完成 |

## 数据与版本的实际关系

[store.mjs](../../tools/workbench/store.mjs) 用 SQLite 保存项目修订和当前 head，项目快照关联任务卡、产物、jobs、attempts、评审、人工决定与 audit。快照版本不是自然语言记忆。执行回执、来源和图片保留实际管理路径及哈希；读取原件的边界在 [managed-layout-bytes](../../tools/workbench/managed-layout-bytes.mjs) 和 [artifact-content](../../tools/workbench/artifact-content.mjs)。

[editable-proposal.mjs](../../tools/auto-layout/editable-proposal.mjs) 管理在线编辑文档及版本。编辑后的稿件保留来源并进入待复审状态。指定版本导出不等于重新获得上游批准。现有普通 API 见 [versioned-api-v1](../versioned-api-v1.md)，独立验收 HTTP 见 [server.mjs](../../tools/local-acceptance/server.mjs)，两者不应混当同一生产鉴权入口。

## 本轮路径对应

`apps/`、`tools/`、`output/`、`sites/`、`.data/`、`.scratch/`、`.audit/`、`tmp/` 全部保持原位。新增 `README.md`、`status/`、`docs/architecture/`、`docs/integrations/index.md` 及 `projects/README.md` 作为导航。未建立第二套项目数据库、证据库或 Memory 服务。

独立验收页的辅助参考输入由 [controller](../../tools/local-acceptance/reference-input-controller.mjs) 维护两步原图/用途登记及已提交待刷新状态，[DOM](../../tools/local-acceptance/reference-input-dom.mjs) 接入原页面 action/pending 协议。只在显式 V2 的收集前人工节点开放，未接撤回和用途纠正，未证明浏览器或完整参考采纳。

## 当前并发与迁移候选

本轮在线静态提案不以在线编辑验收为前置。当前运行源仍固定在0dc，不能将候选代码或隔离测试算作已在4494运行。

R7 组合候选（归档路径 `../../.scratch/backend-release-r7/independent-review/VERDICT.json`）在并发和正文读取候选上增加单次草图核验内的图片解码复用。每次引用仍重新读取和校验文件字节。该版本只验证了组合与空库启动；迁移候选不支持将当前已进入后续阶段的案例切换到此版本。

并发候选（归档路径 `../../.scratch/bounded-execution/RUNTIME-HANDOFF.md`）将任务分为父线程准备、独立worker计算和父线程集中提交。worker只读冻结输入并隔离原件，父线程统一领取、登记和完成任务；有依赖的对抗审查及总监节点不能提前执行。实际双任务证据（归档路径 `../../.scratch/bounded-execution/native-batch-case995/RESULT.json`）只证明同一案例历史快照上的原生批处理和隔离SQLite提交，不证明现场迁移或整个流程的提速。

版本迁移候选（归档路径 `../../.scratch/fixture-migration-candidate/HANDOFF.md`）保留历史origin与实际runtime身份，通过独占根、原件核验及一致备份接续同一案例。它尚未提升；当前审查阻断（归档路径 `../../.scratch/fixture-migration-candidate/ROOT-REVIEW.json`）要求证明未知HTTP记录不会在二次重开时被改写或重复执行。不能通过更新旧记录为“成功”绕开。

## 保存结果的只读发布

独立publication（归档路径 `../../.scratch/static-publication/design.md`）在原流程真实complete且closed之后获取同一数据根的原fixture lease，以只读事务打开project/workflow/drafts。它返回保存的阶段结果，不调用business inspect、模型或生成；任何POST明确暂缓。生成来源身份与发布实现SHA分别记录，当前采用文件不代表实际案例验收通过。

页面仍按保存的native plan坐标、字体、图片fit和来源图表呈现。只读准入把正文、资源、原生manifest和原layout anchor绑定；自洽修改正文hash、替换图片字体或填入无来源图表均会拒绝。已有模型质量和客户批准不会从本地工程状态推断。

R4 发布器另提供折叠的工程参考记录统计，数据来自同一案例的参考素材元数据。它位于原生提案之外，不表示市场或消费者数据。发布实现的固定身份和独立审查见采用记录（归档路径 `../../.scratch/dexian-final-run/PUBLICATION-ADOPTION.json`）。

最终HTTP工具（归档路径 `../../.scratch/dexian-final-run/verify-static-complete.mjs`）将验证原件资源、重复GET和同根重开；产物收集器（归档路径 `../../.scratch/dexian-final-run/collect-static-delivery.py`）核对静态PPT/PDF、页面图和文字。两工具当前只完成代码/早期准入检查，实际整案尚未执行，视觉溢出仍需实际页面检查。

## 当前PDF解析接缝

本地HTTP的指定PDF解析继续复用旧intake，服务端原claim与实际原件/抽取JSON保持同一store；当前应用资料行的可选originalDocuments接口显示分页结果和缺能力/历史/未知状态，不创建新的业务阶段。合同见[本地解析](../development/brief-extraction.md)，模型读取、人工采用和自动采集分别接入。

## 当前研究自动采集接缝 · 2026-11-12

受限brief-server现通过research-acquisition-service复用旧四分支runtime、封口及唯一r7生产者；技术请求账本冻结原body与所选job，actual claim再核当前卡、原问题计划与revision。前端optional researchAcquisition保留原页面结构，单次显式有限推进、刷新不续跑。新隔离配置显式共根才允许当前PDF输入；原件和历史unknown继续留存。接口、恢复限制及当前未验范围见[采集运行合同](../development/research-acquisition.md)。旧模块地图和旧运行记录保留各自时点身份。

## 当前简洁策略接缝 · 2026-11-12

当前SIMPLE策略复用研究continuation、原生存储及独立全文核验，simple-strategy-service提供GET/continue/verify/reconcile。技术账本与actual claim绑定原job、卡/问题登记/研究release/完整policy和binding，unknown不重派。服务器创建授权默认research，显式工程终点只作用新建；策略保存仍为needs_acceptance。当前策略原IO窄恢复见[简洁策略合同](../development/simple-strategy.md)，双负责人至文案接续见[文案合同](../development/simple-copy.md)，不将三板块稿保存签作整链或客户批准。

## 当前SIMPLE策略至文案接缝 · 2026-11-12

brief-server通过simple-copy-service和simple-copy-http复用原生双负责人、owner commit、唯一copy-message-v2、全文核验与原四岗17节点评审。前端可选copyWorkflow由CopyWorkflowPanel展示当前实际正文与业务动作，完整packet与原执行输入由copyCreativeProjection核验，保留合法历史只读身份。

人工策略采用与续接分开，GET报告不声明逐份物理复核全部原票。原件、校准、业务质量和人类选案各有独立依据；下游unknown恢复、改稿再评及视觉至交付仍待接。接口与模块边界见[文案接续合同](../development/simple-copy.md)。此前案例记录保持各自时点身份。

## 图片原件只读核验接缝 · 2026-11-12

ordinary-model-project的两个原件verifier通过model-http-authority私有scope仅复用成功图片dimensions，每次原件读取及上下文校验保持，invoke关闭祖先scope，拒绝失效及generation防回填。当前微型便携回归另有明确Pillow环境，见[读取合同与证据](../development/image-readback.md)。不由此签视觉A或质量通过。

store的可选opened-file核验由native模块维护私有描述符身份，仅用于满足条件的本地接管。默认打开/旧reader不自动升级；身份核验不能替代任务、政策、CAS或人工决定。具体见`docs/development/native-store-identity.md`。

- B后端受限接缝：`visual-b-service`/`visual-b-http`/`visual-b-admission`复用原final-visual-runtime，根A/COPY/FD保持；默认关闭、精确来源与未知停止。当前B前端、实际图片和通用Deck整链分别待验，见[视觉合同](../development/visual-workflow.md)。

### 夜航研究摘要与证据底稿

独立复核按证据的观察对象纠正发现的章节，并为可展示的发现记录 `editorialAngle`。每组按不同角度计数，覆盖不足先按已有补查流程取证。研究复核通过后生成 `research.digest`，每条通过 `findingIndex` 定位同版本完整发现。详情视图展示行业、竞品和用户精选；研究交接、策略和版式使用原有正文、发现和竞品原图。对已核结果单独编辑摘要时保留既有证据、文件和原版本。参见[研究页面](../pages/research.md)。
