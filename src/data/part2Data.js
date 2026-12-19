export const PART2_META = {
  principle:
    '遵循“先跑通最小闭环、再逐层加固控制、最后引入评测与修剪”的渐进路线：先吃透上下文压缩、工具 Schema 与验证闭环三大工程机理，再按周日 MVP → 生产进阶六阶段逐步落地。',
  principleSourceIds: ['anthropic2024', 'google2026'],
  scopeBadge: '综合归纳 · 框架无关路线',
  frameworkNotice:
    '不绑定具体开发框架，聚焦模块契约、过关标准与 14 行核心伪代码骨架。先完成 Stage 00–02（周末 MVP 主线）即可跑出第一个可用 Harness，再按真实瓶颈叠加 Stage 03–05。',
  trackGuide:
    '先完成 Stage 00–02（周末 MVP 主线），再按真实瓶颈叠加 Stage 03–05（生产进阶层）。',
}

export const PART2_TIERS = {
  mvp: {
    id: 'mvp',
    code: 'STAGE 00–02',
    label: '周末 MVP 主线',
    shortLabel: 'MVP 主线',
    tagline: '最小可用 v0.1：划清边界、跑通循环、加上隔离与审批',
  },
  prod: {
    id: 'prod',
    code: 'STAGE 03–05',
    label: '生产进阶层',
    shortLabel: '生产进阶',
    tagline: '长程稳定、自动自检与回归演进，按真实瓶颈逐步叠加',
  },
}

export const BUILD_STAGES = [
  {
    id: 'stage-0',
    index: '00',
    tier: 'mvp',
    phaseTag: '前置规划',
    title: '任务界定与失败场景建模',
    subtitle: '先对齐 Task-Harness Fit（任务与脚手架匹配度），不急着造通用大框架',
    objective:
      '界定目标工作负载、资源访问边界与人工审批红线，并准备首批真实种子任务。',
    whyOrderMatters:
      '问答检索、数据分析与长程编程对沙箱、上下文和审批的要求差异极大；先划清边界，后续才不会过度设计或漏掉关键护栏。',
    actions: [
      '写清任务契约：明确输入形态、交付物、典型轮次（单轮 / 多步 / 跨会话）与可客观判定的完成标准（Done Criteria）。',
      '制定动作风险分级：将动作拆为“只读无害”“可逆变更（改工作区文件）”“高危不可逆（删数据、发外网、改生产）”。',
      '收集 5–10 个真实种子任务：覆盖直通、边界异常与易踩坑场景，作为后续自用试跑（Dogfooding）的固定试金石。',
      '反推最小工具集：只保留完成种子任务离不开的 3–5 个基础动作，克制接入非必需的外部集成。',
    ],
    modules: [
      {
        name: '任务契约规格（Task Contract）',
        responsibility: '约定目标、约束、输出格式与验收口径，防止范围漂移。',
        contract: '输入：业务需求与约束 → 输出：结构化完成条件清单',
      },
      {
        name: '动作风险分级表（Action Risk Matrix）',
        responsibility: '预先标定每类工具的默认放行、审计或拦截审批策略。',
        contract: '输入：候选动作集合 → 输出：Allow / Confirm / Deny 策略分级',
      },
      {
        name: '种子任务集（Seed Task Set）',
        responsibility: '提供固定真实样例用于早期回归对比，避免靠主观感觉调优。',
        contract: '输入：历史真实需求 → 输出：带预期结果与边界说明的样例集',
      },
    ],
    acceptance: [
      '能用一段不含糊的话说清本 Harness 的适用边界，以及明确“不打算支持”的场景。',
      '已列出至少 5 个真实种子任务，并为每个任务定义了可客观判定的完成标准。',
      '团队对“哪些动作必须经过人类确认”达成书面一致，没有模糊地带。',
    ],
    antiPatterns: [
      '还没跑通一个真实任务，就先设计多 Agent 协同、复杂向量库和插件市场。',
      '只用“回答更聪明”之类的主观形容词代替可验证的完成标准。',
    ],
    relatedSourceIds: ['langchainCustom2026', 'google2026'],
  },
  {
    id: 'stage-1',
    index: '01',
    tier: 'mvp',
    phaseTag: '最小闭环',
    title: '最小可控执行闭环（Minimal Core Loop）',
    subtitle: '搭通主循环骨架与极简正交工具，先让 v0.1 透明地跑起来',
    objective:
      '实现端到端可跑通的运行主循环、3–5 个无重叠基础工具与完整会话落盘，使 Agent 能独立完成简单多步任务。',
    whyOrderMatters:
      '先跑出可单步观察的 v0.1 最小循环，才能通过真实试跑暴露瓶颈并按需迭代，而不是靠纸上空想堆砌模块。',
    actions: [
      '实现主循环状态机：串起“组装上下文 → 调模型 → 分流工具执行或终检交付 → 追加历史 → 检查步数上限”。',
      '挂载 3–5 个正交基础工具（如读、改、检索、受限执行）：写清参数 Schema、边界与可读错误格式。',
      '编写精炼系统提示基线：只交代角色、工作纪律与工具原则，不提前塞入未验证的长篇禁令。',
      '第一天即内置止损与容错：配好 Max Steps（最大步数）、单次工具超时与异常捕获，工具失败时向模型回传清晰错误而非进程崩溃。',
      '落盘完整会话轨迹：按时间顺序记录每轮输入、工具入参、输出、耗时与 Token 消耗，确保可逐轮回放。',
    ],
    pseudocode: {
      badge: 'CORE LOOP SKELETON · 14 行核心伪代码',
      title: '语言无关的最小 while Agent Loop 骨架',
      caption:
        '整个 Agent Harness 的核心控制流就是一个带拦截切点与终检打回的 while 循环：后续 Stage 02–04 新增的沙箱、压缩与传感器，本质上都是挂进这几个固定切点。',
      lines: [
        { code: 'step = 0', tag: '' },
        { code: 'while step < maxSteps:', tag: '预算上限' },
        { code: '  step += 1', tag: '' },
        { code: '  reply = model.call(assembleContext(messages), tools)', tag: 'Step 02–03' },
        { code: '  if reply.stopReason == "tool_use":', tag: '分支 A · 调工具' },
        { code: '    gate = preToolHook(reply.toolCall)', tag: '策略 / 审批' },
        { code: '    obs = gate.ok ? runTool(reply.toolCall) : gate.reason', tag: 'Step 04 执行' },
        { code: '    messages.append(reply, formatToolResult(obs))', tag: 'Step 05 回填' },
        { code: '    continue', tag: '' },
        { code: '  if reply.stopReason == "end_turn":', tag: '分支 B · 候选交付' },
        { code: '    verdict = preCompletionGate(workspace, taskContract)', tag: 'Step 06 终检' },
        { code: '    if verdict.passed: return reply.text', tag: 'Step 07 放行' },
        { code: '    messages.append(reply, "终检未通过，请补齐：" + verdict.gaps)', tag: '打回重做' },
        { code: 'return handoffToHuman(messages, "达到 maxSteps 上限")', tag: '熔断交接' },
      ],
    },
    modules: [
      {
        name: '主循环调度器（Loop Controller）',
        responsibility: '驱动多轮迭代、步数熔断、工具/结束分流与异常收敛。',
        contract: '输入：任务目标 + 初始状态 → 输出：最终响应 + 完整执行轨迹',
      },
      {
        name: '模型适配层（Provider Adapter）',
        responsibility: '屏蔽各模型接口差异，统一消息格式、工具定义、流式事件与瞬时重试。',
        contract: '输入：标准化上下文与工具清单 → 输出：文本回复或结构化工具调用意图',
      },
      {
        name: '工具注册与分发器（Tool Registry & Dispatcher）',
        responsibility: '校验工具参数、路由执行，并将正常输出或结构化报错标准化回传。',
        contract: '输入：工具名 + 参数 → 输出：标准化观察结果（含错误原因与耗时）',
      },
      {
        name: '会话轨迹记录器（Session Transcript）',
        responsibility: '持久化每轮状态与调用明细，支持断点恢复与事后逐轮复盘。',
        contract: '输入：循环事件流 → 输出：可回放、可检索的结构化日志',
      },
    ],
    acceptance: [
      '用阶段 0 的简单种子任务试跑，Agent 能在无人工干预下连续多步调工具并正常收敛退出。',
      '故意传入非法参数或制造工具报错时，系统不崩溃，而是把清晰报错回灌给模型允许其自修重试。',
      '任意一次运行结束后，都能完整回放“模型每步看到了什么、调了什么、花了多少步与 Token”。',
    ],
    antiPatterns: [
      '一开始就挂入几十个重叠工具或未经筛选的 MCP，导致模型尚未动手就被工具描述淹没。',
      '把系统提示写成上千行万能说明书，却缺少最基本的工具返回值可读性检查。',
    ],
    relatedSourceIds: ['langchainAnatomy2026', 'langchainCustom2026', 'microsoft2026'],
  },
  {
    id: 'stage-2',
    index: '02',
    tier: 'mvp',
    phaseTag: '隔离与护栏',
    title: '工作区、隔离沙箱与安全护栏',
    subtitle: '把“能跑通”升级为“敢放权”——硬红线落在确定性执行层',
    objective:
      '构建可回滚的隔离工作区，并通过生命周期拦截钩子（Hooks / Middleware）在执行层强制落实权限、审批与预算红线。',
    whyOrderMatters:
      '提示词只能软劝说；在开放文件修改和命令执行后，必须立刻用物理隔离与确定性钩子托底，v0.1 才具备日常可用的安全下限。',
    actions: [
      '隔离工作区与快照基线：将改动约束在独立目录或 Git Worktree（同仓库独立工作目录）中，关键节点打快照以便秒级回滚。',
      '收口沙箱执行环境：把命令与代码运行放进容器或受限沙箱，明确挂载目录、出站网络白名单与 CPU/内存/超时配额。',
      '暴露生命周期钩子（Hooks）：在模型调用前后、工具执行前后开放挂载点，把鉴权、脱敏与审计从主循环解耦。',
      '按风险分级接入审批闸门：仅对高危不可逆动作挂起等待人类确认（展示命令与影响面），拒绝时把理由回传模型调整方案。',
      '加上预算与频次限流：配置单任务 Token/费用上限与单工具调用上限，防止失控循环烧干配额。',
    ],
    modules: [
      {
        name: '工作区与版本快照层（Workspace & Versioning）',
        responsibility: '划定可写路径边界并维护检查点，出错时支持无残留回滚。',
        contract: '输入：文件操作请求 → 输出：受路径约束的变更与可追溯版本记录',
      },
      {
        name: '隔离运行沙箱（Sandbox Runtime）',
        responsibility: '承接命令与代码执行，强制执行资源、超时与网络隔离。',
        contract: '输入：执行指令与工作区挂载 → 输出：隔离后的标准输出、错误输出与退出码',
      },
      {
        name: '策略网关与审批闸门（Policy & Approval Gate）',
        responsibility: '在工具执行前校验路径边界、脱敏敏感信息，并对高危动作执行阻断或人工审批挂起。',
        contract: '输入：待执行工具调用 → 输出：放行 / 拒绝并说明原因 / 挂起等待审批',
      },
      {
        name: '生命周期中间件管线（Lifecycle Hooks）',
        responsibility: '将鉴权、限流、审计等横切控制解耦为可插拔中间件，不污染核心循环。',
        contract: '输入：阶段事件上下文 → 输出：放行、改写或中断指令',
      },
    ],
    acceptance: [
      '红队越界演练：尝试读写工作区外路径、执行高危删除/强推命令、访问未授权外网时，策略覆盖的越界路径与高危命令由确定性护栏拦截生效（配合沙箱最小权限兜底），不依赖模型“自觉”。',
      '审批恢复演练：触发人工确认后能准确暂停并展示影响范围；批准后继续完成，拒绝后把理由回传模型调整方案。',
      '回滚演练：Agent 改坏工作区时，可在数秒内无残留恢复到上一个干净检查点。',
    ],
    antiPatterns: [
      '把安全边界只写在系统提示里，工具执行前没有确定性校验。',
      '对高频只读操作也弹窗审批，引发“审批疲劳”并迫使使用者干脆关闭全部护栏。',
    ],
    relatedSourceIds: ['langchainCustom2026', 'databricks2026', 'osmani2026'],
  },
  {
    id: 'stage-3',
    index: '03',
    tier: 'prod',
    phaseTag: '上下文与记忆',
    title: '上下文工程与长程记忆机制',
    subtitle: '把上下文当作稀缺内存精细调度，支撑 30+ 轮与跨会话续跑',
    objective:
      '落地“短地图按需加载 + 大输出落盘卸载 + 压缩/重置双层治理 + 跨会话交接档案”，让长程任务既不爆窗也不丢进度。',
    whyOrderMatters:
      '简单任务靠 MVP 主线即可跑通；当任务拉长到几十轮或跨窗口时，必须靠外置状态、按需供给与干净重启维持推理信噪比。',
    actions: [
      '拆分“短地图 + 按需规程”：把启动必载的规则压成百行级目录索引，专项规范与 Skills 按任务意图动态加载，稳住前缀缓存。',
      '给工具输出加卸载阈值：超长日志或文件内容自动落盘，对话里只回填头尾关键摘录与读取路径。',
      '实现“压缩 + 重置”双档治理：水位逼近阈值先压缩早期对话（保留目标、决策与文件指针）；跨大阶段时支持 Context Reset（携交接档案新开清爽窗口）。',
      '落盘双格式跨会话交接件：同时维护机器可读的结构化任务清单与人可读的进度日志，并约定新会话固定的启动对齐步骤。',
      '会话启动轻量预注入：自动附加目录骨架、可用工具链与近期变更摘要，减少模型盲目探索消耗的轮次。',
    ],
    modules: [
      {
        name: '上下文装配器（Context Assembler）',
        responsibility: '按稳定前缀顺序与 Token 预算编排系统指令、地图、摘要与当前观察，防止关键约束被稀释。',
        contract: '输入：各信息源与 Token 预算 → 输出：结构有序的模型输入视图',
      },
      {
        name: '渐进披露加载器（Skills Loader）',
        responsibility: '启动仅暴露轻量索引，命中特定领域时再动态挂载细则与专用工具。',
        contract: '输入：当前任务意图 → 输出：按需展开的专项指令与工具子集',
      },
      {
        name: '输出卸载与压缩器（Offloader & Compactor）',
        responsibility: '按阈值截断冗长观察并落盘存指针；高水位时折叠旧轨迹为高密度摘要。',
        contract: '输入：原始观察流 / 膨胀历史 → 输出：紧凑视图 + 外部文件指针',
      },
      {
        name: '跨会话交接存储（Progress & Task Store）',
        responsibility: '持久化子任务通过状态、关键决策与待办下一步，实现“换窗口不失忆”。',
        contract: '输入：阶段成果与决策 → 输出：新会话可直接续跑的交接文件',
      },
    ],
    acceptance: [
      '长程压力测试：连续运行 30+ 轮复合任务不触发超窗报错，单次大日志不会挤爆对话历史。',
      '跨会话续跑测试：任务过半时强制清空历史开新会话，新 Agent 仅凭交接档案能在 1–2 轮内对齐现状，不推翻已完成项也不漏项。',
      '信噪比检查：对比开启渐进披露前后的首轮输入体积，确认无关领域文档未被无谓注入。',
    ],
    antiPatterns: [
      '把全部团队规范、API 文档与历史踩坑塞进单一巨型提示文件。',
      '只保留模糊自然语言摘要，丢弃“哪些子任务已验证通过、哪些未完成”的结构化状态。',
    ],
    relatedSourceIds: [
      'anthropic2025',
      'anthropic2026',
      'openai2026',
      'langchainAnatomy2026',
      'langchainImprove2026',
    ],
  },
  {
    id: 'stage-4',
    index: '04',
    tier: 'prod',
    phaseTag: '自检与纠偏',
    title: '自验证闭环与防漂移控制',
    subtitle: '把质量传感器接进循环内部，根治草率收工与原地打转',
    objective:
      '接入分级确定性检查、退出前终检闸门与死循环守卫，让 Agent 借由客观报错自我修复，而不是把半成品丢给人类。',
    whyOrderMatters:
      '随着任务复杂度提高，仅靠模型自我判断极易乐观收工；把校验左移到循环内，才能显著降低人工返工率。',
    actions: [
      '分层接入验证传感器：优先挂快而确定的计算型检查（类型检查、Lint、单测、架构规则），再按需补端到端探针（接口冒烟 / 无头浏览器）。',
      '规范传感器信号格式：贯彻“成功静默、失败详尽”——通过不添噪音，失败只注入精准行号、违反规则与修复提示。',
      '挂载退出前终检闸门（Pre-Completion Gate）：拦截模型结束信号，核对必跑校验与任务契约，未达标即附待补项打回主循环。',
      '配置死循环守卫（Doom-Loop Guard）：追踪同一文件的连续无效修改或重复报错，达阈值强制注入反思纠偏，仍无进展则熔断移交人工。',
      '高复杂度场景引入独立评估器（Evaluator）：用干净上下文站在验收者视角实测交付物，打破生成者自评偏乐观。',
    ],
    modules: [
      {
        name: '计算型验证传感器（Computational Sensors）',
        responsibility: '在关键改动后自动运行编译、类型、单测与端到端探针，输出高可信度正误信号。',
        contract: '输入：当前工作区状态 → 输出：静默通过 / 结构化失败诊断报告',
      },
      {
        name: '退出前核查闸门（Pre-Completion Gate）',
        responsibility: '在 end_turn 出口核验必跑测试与清单状态，防过早宣布完成。',
        contract: '输入：结束意图 + 任务清单 → 输出：放行交付 / 打回并附待补项',
      },
      {
        name: '死循环守卫（Doom-Loop Guard）',
        responsibility: '识别重复编辑热点与连续同类报错，及时触发策略切换或预算前有序中止。',
        contract: '输入：近期工具调用与错误轨迹 → 输出：正常继续 / 强制反思提示 / 升级人工',
      },
      {
        name: '独立评估器（Optional Evaluator）',
        responsibility: '以独立上下文对照验收清单核验运行产物，规避自我确认偏差。',
        contract: '输入：验收标准 + 运行中产物 → 输出：分项验收结论与缺陷列表',
      },
    ],
    acceptance: [
      '缺陷注入验收：在种子任务中故意埋入边界 Bug 或破坏既有功能，验证 Agent 能否借传感器报错自行定位修复。',
      '防过早收工验收：仅完成部分需求或仍有校验未通过时，退出前闸门能稳定打回并驱动补齐。',
      '防死循环验收：构造缺外部权限的硬阻塞，验证系统能在限定步数内识别僵局并清晰汇报卡点，而非无限空转。',
    ],
    antiPatterns: [
      '把上千行原始测试日志整段灌回上下文，淹没真正的根因行。',
      '只检查“测试命令返回绿灯”，却未防备模型删改或跳过失败用例来蒙混过关。',
    ],
    relatedSourceIds: [
      'fowler2026',
      'anthropic2025',
      'anthropic2026',
      'langchainImprove2026',
      'osmani2026',
    ],
  },
  {
    id: 'stage-5',
    index: '05',
    tier: 'prod',
    phaseTag: '观测与演进',
    title: '可观测、行为评测与棘轮迭代',
    subtitle: '把 Harness 当正式软件维护：Trace 归因、回归护航、随模型升级做减法',
    objective:
      '建立全链路计量、快跑行为评测与“失败转资产”的棘轮机制，并周期性修剪过时脚手架。',
    whyOrderMatters:
      '没有回归防线，改提示词、增删工具或换模型都是在盲调；只增不减，则旧补丁终将变成拖累新一代模型的历史包袱。',
    actions: [
      '统一全链路追踪与计量：采集每轮步数、工具失败率、缓存命中率、Token 成本、耗时与最终人工采纳率。',
      '编写快跑行为评测（Behavioral Evals，像写集成测试一样断言关键动作）：如“模糊需求先追问”“改动后先跑测”“高危动作触发审批”，与低频端到端大榜互补。',
      '用批量通过率对抗随机性：通过多次批量跑分观察趋势，避免被单次偶然波动误导。',
      '运行棘轮机制（Ratchet，把每次真实失败固化为永久防线）：复盘失败 Trace，按“缺上下文 / 缺工具 / 缺护栏 / 缺校验”归因，沉淀为可追溯的规则、钩子或新用例。',
      '随模型升级执行脚手架修剪（Pruning）：换代后逐项做消融验证，拆除不再增值的临时补丁与冗余中间件。',
    ],
    modules: [
      {
        name: '全链路观测与计量（Tracing & Metering）',
        responsibility: '沉淀调用树、工具耗时、失败分布与单位任务成本，为优化提供事实依据。',
        contract: '输入：运行时事件流 → 输出：可检索 Trace、指标看板与异常归因摘要',
      },
      {
        name: '行为评测套件（Behavioral Eval Suite）',
        responsibility: '快速断言关键中间动作与契约，在改提示词、工具或模型时防隐蔽回归。',
        contract: '输入：评测用例集 + 待测 Harness 版本 → 输出：分项通过率与退化对比报告',
      },
      {
        name: '棘轮归因工作流（Trace Review & Ratchet）',
        responsibility: '将线上或试跑失败系统化转化为上下文改进、护栏升级与回归用例。',
        contract: '输入：失败 Trace 样本 → 输出：可追溯的 Harness 变更与防回归用例',
      },
      {
        name: '脚手架修剪审计（Scaffolding Pruning Audit）',
        responsibility: '随模型升级周期性核验既有约束是否仍承重，及时退役过时脚手架。',
        contract: '输入：既有规则/钩子清单 + 新模型评测结果 → 输出：保留 / 简化 / 退役决策',
      },
    ],
    acceptance: [
      '回归防线生效：改提示词、增删工具或切换模型时，数分钟内可跑完核心行为评测并产出清晰通过率变化。',
      '规则可追溯：随机抽查规则或钩子，均能说清它对应哪类历史失败或硬性合规要求。',
      '减法可验证：能通过消融对照识别出哪些组件真正承重、哪些在模型升级后可安全拆除。',
    ],
    antiPatterns: [
      '只盯一个笼统端到端总分，涨跌了却不知具体哪类行为变好或退化。',
      '往规则和钩子里“只增不减”堆补丁，导致规则互掐、浪费 Token 并束缚强模型。',
    ],
    relatedSourceIds: ['google2026', 'langchainImprove2026', 'osmani2026', 'anthropic2026'],
  },
]

export const PART2_ENGINEERING_PILLARS = [
  {
    id: 'compaction',
    code: 'PILLAR 01',
    title: '上下文工程与自动压缩机理（Context Engineering & Compaction）',
    sourceIds: ['langchainAnatomy2026', 'anthropic2025', 'anthropic2026'],
    paragraphs: [
      '上下文窗口不是免费的无限日志桶，而是边际收益迅速递减的稀缺注意力预算。随着轮次推进，旧的文件片段、失败堆栈与冗长命令输出不断稀释系统指令的注意力权重，诱发 Context Rot。因此，成熟 Harness 在接近窗口上限前（工程上通常设在 75%–80% 水位）就会主动触发治理，而不是等到 API 报 400 超窗才被动崩溃。',
      '自动压缩（Compaction）的核心难点在于“折叠旧历史而不丢失承重事实”。一份合格的结构化摘要回填必须明确保留四类信息：① 不可变系统约束与任务契约（Done Criteria）；② 当前阶段计划与已完成/未完成子项；③ 已经过工具核实的精确文件路径、符号名与行号；④ 尚未解决的报错堆栈与排障假设。同时，裁剪旧消息时必须成对处理 tool_use 与 tool_result，绝不破坏消息协议不变量。',
      '与压缩互补的是大输出落盘卸载（Offloading）与上下文重置（Context Reset）：遇到上千行构建或测试输出时，先完整写入工作区 .harness-logs/ 目录，仅在对话中回填头尾关键摘录与读取路径，让模型按需 read；当任务跨越大阶段或进入新子特性时，则直接携结构化交接档案（进度日志 + 功能清单）新开清爽窗口，避免历史包袱拖累推理。',
    ],
    checklistTitle: '压缩与卸载必须守住的 4 条红线',
    checklist: [
      '阈值前移：水位触达 ~75%–80% 主动折叠，为当前轮次工具返回与输出留足安全余量。',
      '保活四要素：系统不变量、当前计划、已核实路径/行号、未解决失败项必须显式写入摘要块。',
      '协议原子性：折叠旧轮次时，关联的 assistant tool_use 与 user tool_result 必须成对折叠。',
      '大日志外置：超阈值原始输出一律落盘存文件指针，对话内只保留可操作摘录。',
    ],
  },
  {
    id: 'tool-schema',
    code: 'PILLAR 02',
    title: '工具调用 Schema 设计与容错回灌（Tool Schema & ACI Design）',
    sourceIds: ['anthropic2024', 'arxiv2026', 'osmani2026'],
    paragraphs: [
      'Anthropic 在构建高效 Agent 的实践总结中强调，应该像打磨人机界面（UI）一样打磨“代理-计算机界面（ACI）”。模型只能通过工具名称、描述文本与 JSON Schema 理解外部世界：命名含糊或职责重叠的工具（例如同时挂载 search_code、find_text、grep_repo）会直接分散模型的动作概率分布，并在首轮就浪费大量固定前缀 Token。',
      '高质量工具设计遵循“小而正交、强约束、可自愈”三条准则：第一，默认只暴露完成任务必需的 3–5 个正交原语（如 read / write / edit / bash），避免把几十个未经筛选的接口一次性倾倒进工具表；第二，用严格的 JSON Schema 枚举值、必填字段和范围参数（如 startLine / endLine、相对工作区路径）把非法调用尽可能挡在接口定义层；第三，当模型传参错误或执行失败时，绝不让整个进程崩溃，而是把结构化、机器可读的校验错误（指出错在哪个字段、期望什么类型、下一步该先调用什么工具）通过 tool_result 回灌，使模型能在 1 轮内自动修正。',
    ],
    checklistTitle: '工具契约设计的 4 条实操准则',
    checklist: [
      '小而正交：保持工具数量精简、职责互不重叠，减少首轮前缀噪声与模型犹豫成本。',
      '防呆参数：优先使用清晰枚举、明确单位（如 timeoutMs）与行号切片参数，避免整文件盲读盲写。',
      '结构化报错：把参数校验失败与命令异常转为“原因 + 修复提示”回填 tool_result，驱动 1 轮自愈。',
      '边界内聚：路径归一化与危险命令过滤写在工具调度层，不依赖模型靠自觉遵守描述文案。',
    ],
  },
  {
    id: 'verification',
    code: 'PILLAR 03',
    title: '确定性验证闭环与退出前闸门（Verification Loops & Exit Gates）',
    sourceIds: ['fowler2026', 'anthropic2024', 'anthropic2026', 'google2026', 'osmani2026'],
    paragraphs: [
      '生成型模型天然存在“自我确认偏差”——改完代码后扫一眼文本，就倾向于相信自己的第一版实现已经正确。Birgitta Böckeler（martinfowler.com）将反馈传感器划分为两类：计算型传感器（Computational Sensors，如编译器、类型检查、Linter、单元测试与架构不变量规则）速度快、结果确定、零幻觉，应当永远排在第一防线；推理型评估器（Inferential Evaluator，即用干净独立上下文的另一个模型对照验收清单做审查或端到端实测）则留给计算型检查覆盖不到的交互体验、架构品味与开放式需求。',
      '要把验证真正变成闭环而不是事后摆设，关键在于两个工程设计：其一是“成功静默、失败详尽”（Addy Osmani）——校验通过时只返回极简确认，失败时才注入精准报错文件、行号与违例规则，避免绿灯日志反向制造 Context Rot；其二是挂载退出前终检闸门（Pre-Completion Exit Gate）拦截模型的 end_turn 交付信号：只要工作区发生过变更且必选验证未绿灯，Harness 就扣留最终答复并把缺口打回主循环重修。',
      '最后，为了确保改提示词、调工具或切换底层模型时不会引入隐蔽退化，Google 工程团队建议建立快跑行为评测（Behavioral Evals）作为日常回归防线——像写集成测试一样断言“缺信息先追问”“改码后必跑测”“高危命令触发拦截”，与低频端到端大榜形成互补。',
    ],
    checklistTitle: '验证闭环落地的 4 个关键控制点',
    checklist: [
      '计算型优先：先挂编译、类型、Lint、单测与 Schema 校验，以最低成本拦截绝大多数硬错误。',
      '成功静默、失败详尽：通过不灌水，失败仅回填根因行号与可操作修复线索。',
      '强退出前闸门：拦截未验证的 end_turn 抢跑，同时防范模型通过删改或跳过测试来蒙混过关。',
      '独立评估与行为评测：高复杂度交付引入干净上下文 Evaluator，日常迭代用快跑 Behavioral Evals 护航。',
    ],
  },
]
