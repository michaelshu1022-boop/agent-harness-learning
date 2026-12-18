export const LIFECYCLE_OVERVIEW = {
  eyebrow: 'EXECUTION LIFECYCLE · 端到端执行链路全解',
  synthesisTag: '综合教学模型 · 理论来源呼应',
  title: '一条提示词如何穿过 Agent Harness：从输入到最终输出',
  lead:
    '把抽象概念放进一次真实运行里看清楚：当你输入一条提示词后，它并不会直通模型并一次完成任务，而是依次经过输入接入、上下文组装、模型推理、工具拦截执行、结果回填、循环与终检判断，在多轮回跳中收敛并最终交付。',
  goldenRule:
    '核心分工原则：模型只负责在单次推理中“提出意图（Propose）”，Harness 负责决定“能否执行、如何安全执行、回填什么信息、何时允许结束（Dispose & Verify）”。',
  scenarioPrompt: '示例输入提示词：“帮我排查登录接口偶发 500 报错，定位根因并验证修复有效。”',
  illustrationNote:
    '说明：本节七步链路为跨资料综合提炼的教学模型；演练中出现的 12%、2,400 行、40 行、第 14 轮、最多 20 步等数值均为教学推演示例数据，用于直观展示运行机理，非实测基准值。',
}

export const LIFECYCLE_SCENARIOS = [
  {
    id: 'happy',
    label: '路径 A：典型多轮闭环',
    desc: '展示从输入接入、工具查日志、大输出卸载、修改修复到终检通过的完整主路径。',
  },
  {
    id: 'guardrail',
    label: '路径 B：异常拦截与纠偏分支',
    desc: '展示当模型给出高危命令、工具报错、上下文逼近上限或未测就想收工时，Harness 如何接管纠偏。',
  },
]

export const MESSAGES_PROTOCOL_SNIPPET = {
  title: '协议原语透视 · messages[] 工具配对与终检打回 JSON 切片',
  badge: 'WIRE PROTOCOL · 14 LINES',
  code: `[
  { "role": "system", "content": "你是后端排障助手，改动后必须运行测试验证..." },
  { "role": "user",   "content": "排查登录接口偶发 500 报错，定位根因并验证修复。" },
  { "role": "assistant",
    "tool_use": { "id": "call_01", "name": "read_log", "args": { "service": "auth" } }
  },
  { "role": "tool_result",
    "tool_use_id": "call_01",
    "content": "[摘要 40/2400 行] NullPointerException at AuthSession.renew():84",
    "offloaded_to": "/tmp/run-042/auth-500.log"
  },
  { "role": "user",
    "content": "[Harness 终检拦截] 尚未执行回归测试，请跑通测试后再交付。"
  }
]`,
  protocolNote:
    '协议说明：Anthropic 用 tool_use / tool_use_id，OpenAI 用 tool_calls / tool_call_id，字段名略有差异但“按唯一调用 ID 严格配对回填”的协议等价；终检打回本质上也是在拦截 end_turn 后追加一条反馈消息并继续下一轮循环。',
}

export const LIFECYCLE_STEPS = [
  {
    id: 'step-1',
    num: '01',
    shortTitle: '输入接入',
    title: '提示词进入 Agent Harness（输入接入与会话初始化）',
    actor: 'harness',
    actorLabel: 'Harness 确定性层',
    phaseRole: '入口网关与状态加载',
    inputState: '用户的原始自然语言提示词 + 当前会话标识 / 工作区路径',
    outputState: '标准化用户消息事件 + 已初始化的会话状态与预算上下文',
    whatHappens: [
      '输入规范化与会话绑定：Harness 接收用户输入，将其封装为带时间戳与角色标识的标准消息事件，并关联到当前会话（新会话初始化状态，续跑会话则恢复已有轨迹）。',
      '前置边界与预算初始化：在调用任何模型之前，先加载本次运行的硬性护栏参数——最大循环步数（Max Steps）、单次工具超时、Token/费用上限与权限策略配置。',
      '工作区与环境快照探测：若是任务型/编程型 Harness，会在首轮启动时轻量探测当前工作目录、可用工具链与近期变更摘要，避免模型一开始盲目试探。',
      '跨会话状态对齐：若工作区存在既有任务清单或进度交接档案（如结构化进度文件），先标记为待注入上下文源。',
    ],
    scenarioHappy:
      '用户输入“排查登录接口偶发 500 报错并验证修复”。Harness 创建新会话记录，绑定当前项目工作区，设定示例预算（如最多 20 步与隔离沙箱权限），并记录本次任务目标。',
    scenarioGuardrail:
      '若用户在输入中无意粘贴了敏感密钥或要求直接操作生产库，前置策略层会在进入模型前先执行敏感信息脱敏（PII/Secret Redaction）并锁定只读/测试环境边界。',
    failureIfWeak:
      '如果省略前置初始化，系统就没有步数上限和预算护栏；一旦后续失控循环，既无法自动止损，也缺少工作区基线用于回滚。',
    sourceIds: ['microsoft2026', 'langchainImprove2026', 'anthropic2025'],
  },
  {
    id: 'step-2',
    num: '02',
    shortTitle: '上下文组装',
    title: '上下文组装（Context Assembly & Prompt Payload 编排）',
    actor: 'harness',
    actorLabel: 'Harness 确定性层',
    phaseRole: '稀缺注意力内存调度',
    inputState: '系统规则 + 项目地图 + 工具清单 + 历史轨迹 + 当前用户/工具观察消息',
    outputState: '结构有序、符合 Token 预算与缓存前缀稳定的单次模型请求载荷',
    whatHappens: [
      '固定前缀编排（利于缓存命中）：把最稳定的内容放在载荷最前方——核心系统提示（角色、工作纪律与验证原则）+ 精简工具定义清单，最大化 Prompt Caching 命中率、降低重复调用成本。',
      '分层知识与渐进披露：只注入精简的“项目地图”（如百行级目录索引与核心约定）及可用 Skills 的轻量摘要，不把整仓文档或所有专有规程一次性硬塞进窗口。',
      '历史消息与记忆拼装：按时间顺序拼接本会话的历史推理记录、已回填的工具观察结果；如果此前已发生过窗口压缩，则以高信噪比阶段摘要替代陈旧细节。',
      '动态提醒与预算检查：核算本次载荷总 Token 数是否在安全水位线内；必要时注入轻量系统状态提示（如剩余步数/时间预算、当前未完成子任务项）。',
    ],
    scenarioHappy:
      'Harness 将“核心系统提示 + 4 个基础工具描述（读文件、改文件、搜代码、沙箱执行）+ 项目精简架构地图 + 用户报错排查请求”按稳定前缀顺序打包，示例中首轮仅占窗口约 12%。',
    scenarioGuardrail:
      '若任务拉长（如推演到第 14 轮上下文逼近阈值），组装器不再盲目拼接前 10 轮的冗长试错过程，而是调用压缩摘要保留“已确认根因与修改文件清单”，确保模型注意力不被历史噪音稀释（对抗 Context Rot）。',
    failureIfWeak:
      '把上千行规范和几十个重叠工具一次性塞入，会让模型在第一步就陷入注意力分散，同时破坏前缀缓存导致单位任务费用飙升数倍。',
    sourceIds: ['openai2026', 'langchainAnatomy2026', 'databricks2026'],
  },
  {
    id: 'step-3',
    num: '03',
    shortTitle: '模型调用',
    title: '模型调用与推理决策（Model Invocation & Proposal）',
    actor: 'model',
    actorLabel: 'Model 概率推理层',
    phaseRole: '无状态思考与意图生成',
    inputState: 'Harness 组装完成的完整上下文请求载荷',
    outputState: '结构化模型响应：要么是“工具调用意图（tool_use）”，要么是“候选终稿（end_turn）”',
    whatHappens: [
      '发起推理请求与流式接收：Harness 通过 Provider Adapter 将载荷发送给底层大语言模型，处理网络瞬时故障重试、备用模型降级以及流式事件转发（用于界面实时展示思考与输出）。',
      '模型单次无状态推理：模型通读当前上下文中的全部信息——目标、规则、可用工具签名和过往观察结果——在内部完成推理与规划，决定“下一步最该做什么”。',
      '产出分支 A（请求调用工具）：若信息不足或需要动手修改/验证，模型输出一个或多个结构化工具调用意图（包含工具名称、参数对象与唯一调用 ID），并返回停止原因为 tool_use。',
      '产出分支 B（准备给出答复）：若模型认为目标已达成，则输出面向用户的候选最终文本回复，并返回停止原因为 end_turn。',
    ],
    scenarioHappy:
      '第 1 轮推理中，模型判断尚缺报错堆栈，不会凭空瞎猜，而是发出 tool_use 意图（call_01）：请求调用“日志读取工具”查看近期 500 错误记录并定位登录鉴权路由。',
    scenarioGuardrail:
      '在第 2 轮改完代码后，模型可能仅凭静态阅读就乐观输出 end_turn（自认为已修好），或者在参数里误填越界路径——这些意图都不会自动生效，必须交由下一步的 Harness 裁决。',
    failureIfWeak:
      '若把模型输出直接当“绝对正确的结果”而不做结构化解析与分流，或缺少接口瞬时重试/降级，单次 API 抖动或格式轻微偏差就会让整个长程任务中断。',
    sourceIds: ['langchainAnatomy2026', 'langchainCustom2026', 'databricks2026'],
  },
  {
    id: 'step-4',
    num: '04',
    shortTitle: '工具执行',
    title: '工具调用前拦截、审批与隔离执行（Tool Mediation & Guardrails）',
    actor: 'harness',
    actorLabel: 'Harness 确定性层',
    phaseRole: '权限裁决与真实世界动作',
    inputState: '模型提交的结构化工具调用意图（工具名 + 参数 + 调用 ID）',
    outputState: '原始工具执行结果（标准输出 / 退出码 / 文件变更）或确定性拦截/错误说明',
    whatHappens: [
      'Schema 参数与合法性校验：先校验模型请求的工具是否存在、必填参数与类型是否符合定义；若参数畸形，直接构造清晰的校验错误反馈，不盲目执行。',
      '确定性策略网关（Pre-Tool Hook）：对照权限与风险策略检查本次调用——文件路径是否在允许工作区内、命令是否命中高危规则（如删库、未授权外网请求）。',
      '人工审批闸门（Human-in-the-Loop）：若动作被判定为“高危或不可逆”，Harness 挂起执行循环，把拟执行操作与影响范围呈现给人类，待批准后再放行；若被拒绝则将拒绝理由回传模型。',
      '隔离沙箱执行与超时控制：审核通过的调用进入隔离执行环境（Sandbox / Workspace），在限定 CPU、内存、网络与超时配额内运行工具并捕获完整输出与退出状态。',
    ],
    scenarioHappy:
      '策略网关判定“读取测试日志”属于只读安全操作，自动放行；沙箱执行后成功定位到登录鉴权模块并抓取到示例中的 2,400 行原始服务日志。后续修改代码与运行单元测试同样在隔离工作区完成。',
    scenarioGuardrail:
      '如果模型试图执行“清理整个日志目录”或“直接连生产数据库验证”，策略网关会在执行前对策略规则覆盖的越界路径与高危命令实现确定性拦截（配合沙箱最小权限兜底），向模型返回明确的拒绝原因与合规替代方式；若工具执行超时，则中止子进程并返回超时诊断，绝不拖死主流程。',
    failureIfWeak:
      '只靠提示词“恳求”模型不要干坏事，在长程复杂对话中必然失守；缺少沙箱隔离时，一次误操作就会破坏宿主机环境或泄露凭证。',
    sourceIds: ['langchainCustom2026', 'osmani2026', 'databricks2026'],
  },
  {
    id: 'step-5',
    num: '05',
    shortTitle: '结果回填',
    title: '结果治理、传感器检查与上下文回填（Backfill & Offloading）',
    actor: 'harness',
    actorLabel: 'Harness 确定性层',
    phaseRole: '信息提纯与反馈闭环注入',
    inputState: '原始工具输出、退出码、工作区文件变更状态',
    outputState: '配对好的精炼观察消息（tool_result）+ 持久化轨迹与状态更新',
    whatHappens: [
      '大输出卸载（Tool Output Offloading）：检测工具返回体积，若超过阈值（如数千行日志或构建输出），只截取高信息密度的头尾摘要填入对话历史，把完整原文落盘到工作区文件并附带读取路径指针。',
      '后置确定性传感器（Post-Tool Hook）：如果本次工具修改了代码或关键配置，可自动触发快速计算型检查（如类型检查、Lint、格式校验）。贯彻“成功静默、失败详尽”：通过则不增噪音，失败则把精准报错与修复指引附加到观察结果。',
      '严格配对回填历史：将处理后的观察结果绑定对应的工具调用 ID（tool_use_id / tool_call_id），作为标准观察消息追加到会话历史，确保模型下一轮能准确对应“哪次调用得到了什么反馈”。',
      '持久化落盘与计量：将本轮完整原始输出、耗时、Token 消耗与文件差异写入持久化 Trace 与会话存储，保障崩溃可恢复、事后可审计。',
    ],
    scenarioHappy:
      '示例中 2,400 行原始日志触发大输出卸载：Harness 将完整日志存为 `/tmp/run-042/auth-500.log`，仅把包含 500 报错堆栈的 40 行关键摘录与文件路径回填进 `messages[]`；修改代码后自动触发静态检查，无报错则静默放行。',
    scenarioGuardrail:
      '若模型修改登录接口时引入了类型错误，后置 Lint/Typecheck 传感器立刻捕获并把“具体文件行号 + 报错语义”附加到回填结果里，让模型在下一轮第一时间自愈，无需等人工发现。',
    failureIfWeak:
      '把数万 Token 的原始报错日志直接塞回上下文，一两轮就会淹没系统规则并触发 Context Rot；而如果没有后置传感器，错误会一路累积到最后才爆发。',
    sourceIds: ['langchainAnatomy2026', 'fowler2026', 'osmani2026'],
  },
  {
    id: 'step-6',
    num: '06',
    shortTitle: '循环判断',
    title: '循环判断、退出前终检与防漂移控制（Loop Control & Gate）',
    actor: 'harness',
    actorLabel: 'Harness 确定性层',
    phaseRole: '调度中枢与质量闸门',
    inputState: '更新后的会话状态、当前步数/成本计数、模型停止原因（tool_use 或 end_turn）',
    outputState: '路由决策：① 回跳至 Step 02 继续下一轮；② 触发压缩/纠偏后再继续；③ 放行至 Step 07 最终输出；④ 超限有序中止',
    whatHappens: [
      '路径 1（仍有工具结果待消化）：检查步数与成本是否触达上限 → 检查上下文水位是否需要触发压缩（Compaction）或干净重启（Context Reset） → 检查死循环守卫（是否连续多次修改同一文件却未消除同类错误）。通过则携新状态回跳至 Step 02 开启下一轮模型推理。',
      '路径 2（模型声明 end_turn 准备结束）：不直接放行，而是进入“退出前完成度核查闸门（Pre-Completion Gate）”，对照任务契约核验是否跑过必选测试、是否遗漏验收条件。',
      '终检打回机制：若核查发现未跑测试、测试仍失败或任务清单还有未完成项，Harness 拦截本次结束意图，向 messages[] 注入明确待补项说明并打回 Step 02 迫使模型继续完善。',
      '熔断与升级人工：若连续纠偏仍陷死循环、遇到缺少外部权限的硬阻塞，或触达最大步数/预算红线，则果断终止循环并整理当前进展与阻塞点移交人类决策。',
    ],
    scenarioHappy:
      '第 1 轮读完日志后，循环控制器判定还有工具观察待消化且预算充足，触发 06 → 02 回跳开启第 2 轮；第 2 轮修复并补跑回归测试全部通过后，终检闸门确认需求闭环，放行进入 Step 07。',
    scenarioGuardrail:
      '情景一：第 2 轮模型改完代码没跑测试就尝试 end_turn，退出前核查闸门立即拦下并往 messages[] 注入“尚未执行回归测试验证修复有效”，打回 Step 02。情景二：若对同一文件连续修改多次同一报错未解，死循环守卫注入“暂停微调、重新核对假设”提示，避免空转烧钱。',
    failureIfWeak:
      '没有退出前核查，模型极易“看着改完了”就过早宣布成功；没有死循环检测与步数熔断，一次错误假设就能耗尽所有预算。',
    sourceIds: ['anthropic2025', 'anthropic2026', 'langchainImprove2026', 'fowler2026'],
  },
  {
    id: 'step-7',
    num: '07',
    shortTitle: '最终输出',
    title: '最终输出、工作区收尾与轨迹沉淀（Delivery & Post-Run）',
    actor: 'harness',
    actorLabel: 'Harness 确定性层',
    phaseRole: '交付、清理与持续进化输入',
    inputState: '通过终检的最终回复 + 已验证的工作区变更 + 完整运行事件流',
    outputState: '面向用户的清晰交付结论 + 干净可复用的工作区状态 + 可供评测复盘的 Trace 档案',
    whatHappens: [
      '交付结构化最终结果：向用户输出最终说明（根因定位、改动范围、实际验证依据与残余注意事项），保证结论有可核查的事实支撑而非空口承诺。',
      '工作区与进度档案收尾：确认隔离工作区处于“干净状态”（无残留测试进程、临时垃圾文件已清理、必要时更新进度日志与版本提交点），方便下一次会话或人类直接接手。',
      '全链路 Trace 与指标归档：汇总记录本次运行总轮次、工具调用分布、缓存命中率、Token 成本、耗时与拦截事件，沉淀为可检索的可观测记录。',
      '反哺外层棘轮迭代：若本次运行暴露了新的边缘失败、误拦截或冗长绕路，将其标记为样本输入行为评测套件（Behavioral Evals），推动 Harness 持续演进。',
    ],
    scenarioHappy:
      '用户收到清晰答复：说明登录接口偶发 500 源于会话续期分支未判空、列出修改文件与已通过的回归测试结果；工作区干净整洁，后台 Trace 完整记录了各轮耗时与成本。',
    scenarioGuardrail:
      '即使任务因缺少外部权限而熔断中止，收尾阶段也会保留干净的只读现场与结构化排查报告，明确列出“已查明事实 + 卡点原因 + 建议人工操作”，而不是留下一堆破损半成品。',
    failureIfWeak:
      '忽略收尾与 Trace 归档，每次运行结束后经验就彻底流失，团队既无法复盘为何变慢变贵，也无法将历史踩坑转化为下一轮防回归资产。',
    sourceIds: ['anthropic2025', 'openai2026', 'google2026', 'osmani2026'],
  },
]

// 10-frame 2-round live replay script driving both the 7-step flow rail and the Live messages[] Stack
export const LIFECYCLE_REPLAY_FRAMES = [
  {
    id: 'r1-s1',
    round: 1,
    roundTitle: 'Round 1 · 查日志与卸载',
    stepIdx: 0,
    transitionTag: '会话启动 · 初始化预算与沙箱',
    highlightLoopBack: false,
    highlightBypass: false,
    liveNote: '收到用户提示词后，先完成标准化封装、预算上限加载与工作区基线绑定，此时尚未调用模型。',
    messages: [
      {
        id: 'sys-pending',
        role: 'SYSTEM + TOOLS',
        title: '待装配：核心系统提示 + 4 基础工具签名',
        meta: '准备阶段',
        state: 'pending',
      },
      {
        id: 'u1',
        role: 'USER',
        title: '排查登录接口偶发 500 报错，定位根因并验证修复有效。',
        meta: '新写入 · msg#1',
        state: 'new',
      },
    ],
  },
  {
    id: 'r1-s2',
    round: 1,
    roundTitle: 'Round 1 · 查日志与卸载',
    stepIdx: 1,
    transitionTag: '装配稳定前缀 · 提升缓存命中',
    highlightLoopBack: false,
    highlightBypass: false,
    liveNote: '把稳定不变的 System 规则与工具 Schema 固定在最前方，再拼接精简项目地图与用户任务（示例首轮约占窗口 12%）。',
    messages: [
      {
        id: 'sys',
        role: 'SYSTEM + TOOLS',
        title: '系统纪律 + 4 工具定义 + 百行项目地图',
        meta: '稳定缓存前缀',
        state: 'cached',
      },
      {
        id: 'u1',
        role: 'USER',
        title: '排查登录接口偶发 500 报错，定位根因并验证修复有效。',
        meta: '已装入 · msg#1',
        state: 'existing',
      },
    ],
  },
  {
    id: 'r1-s3',
    round: 1,
    roundTitle: 'Round 1 · 查日志与卸载',
    stepIdx: 2,
    transitionTag: '分支 A · 模型发出 tool_use（call_01）',
    highlightLoopBack: false,
    highlightBypass: false,
    liveNote: '模型完成第 1 轮推理，判断缺少堆栈证据，输出结构化工具调用意图 call_01（而非瞎猜修复）。',
    messages: [
      {
        id: 'sys',
        role: 'SYSTEM + TOOLS',
        title: '系统纪律 + 4 工具定义 + 百行项目地图',
        meta: '缓存前缀',
        state: 'cached',
      },
      {
        id: 'u1',
        role: 'USER',
        title: '排查登录接口偶发 500 报错，定位根因并验证修复有效。',
        meta: 'msg#1',
        state: 'existing',
      },
      {
        id: 'a1',
        role: 'ASSISTANT · tool_use',
        title: 'read_log({ service: "auth", status: 500 })',
        meta: '新产出 · id: call_01',
        state: 'new',
      },
    ],
  },
  {
    id: 'r1-s4',
    round: 1,
    roundTitle: 'Round 1 · 查日志与卸载',
    stepIdx: 3,
    transitionTag: '确定性校验 · 沙箱执行查日志',
    highlightLoopBack: false,
    highlightBypass: false,
    liveNote: '策略网关放行只读工具并在沙箱内运行，捕获 2,400 行原始日志（暂留在 Harness 缓冲区，尚未直接塞进 messages[]）。',
    messages: [
      {
        id: 'sys',
        role: 'SYSTEM + TOOLS',
        title: '系统纪律 + 4 工具定义 + 百行项目地图',
        meta: '缓存前缀',
        state: 'cached',
      },
      {
        id: 'u1',
        role: 'USER',
        title: '排查登录接口偶发 500 报错，定位根因并验证修复有效。',
        meta: 'msg#1',
        state: 'existing',
      },
      {
        id: 'a1',
        role: 'ASSISTANT · tool_use',
        title: 'read_log({ service: "auth", status: 500 })',
        meta: '执行中 · id: call_01',
        state: 'existing',
      },
      {
        id: 'sandbox-buf',
        role: 'SANDBOX BUFFER',
        title: '原始日志 2,400 行（尚未入栈，待卸载治理）',
        meta: '隔离执行输出',
        state: 'pending',
      },
    ],
  },
  {
    id: 'r1-s5',
    round: 1,
    roundTitle: 'Round 1 · 查日志与卸载',
    stepIdx: 4,
    transitionTag: '大输出卸载 · 2,400 行 → 40 行摘要',
    highlightLoopBack: false,
    highlightBypass: false,
    liveNote: '触发 Tool Output Offloading：完整 2,400 行落盘至 /tmp/run-042/auth-500.log，仅把 40 行关键报错堆栈按 call_01 配对回填进 messages[]。',
    messages: [
      {
        id: 'sys',
        role: 'SYSTEM + TOOLS',
        title: '系统纪律 + 4 工具定义 + 百行项目地图',
        meta: '缓存前缀',
        state: 'cached',
      },
      {
        id: 'u1',
        role: 'USER',
        title: '排查登录接口偶发 500 报错，定位根因并验证修复有效。',
        meta: 'msg#1',
        state: 'existing',
      },
      {
        id: 'a1',
        role: 'ASSISTANT · tool_use',
        title: 'read_log({ service: "auth", status: 500 })',
        meta: 'id: call_01',
        state: 'existing',
      },
      {
        id: 't1',
        role: 'TOOL RESULT · OFFLOADED',
        title: '2,400 行 → 卸载落盘 / 仅回填 40 行核心堆栈（AuthSession.renew:84）',
        meta: '配对 call_01 · 附文件路径',
        state: 'offloaded',
      },
    ],
  },
  {
    id: 'r1-s6',
    round: 1,
    roundTitle: 'Round 1 · 查日志与卸载',
    stepIdx: 5,
    transitionTag: '触发 06 → 02 主闭环回跳 · 进入 Round 2',
    highlightLoopBack: true,
    highlightBypass: false,
    liveNote: '循环调度器检测到新的 tool_result 待消化、步数未超限、窗口水位安全，触发 06 → 02 回跳，开启第 2 轮推理。',
    messages: [
      {
        id: 'sys',
        role: 'SYSTEM + TOOLS',
        title: '系统纪律 + 4 工具定义 + 百行项目地图',
        meta: '缓存前缀',
        state: 'cached',
      },
      {
        id: 'u1',
        role: 'USER',
        title: '排查登录接口偶发 500 报错，定位根因并验证修复有效。',
        meta: 'msg#1',
        state: 'existing',
      },
      {
        id: 'a1',
        role: 'ASSISTANT · tool_use',
        title: 'read_log({ service: "auth", status: 500 })',
        meta: 'id: call_01',
        state: 'existing',
      },
      {
        id: 't1',
        role: 'TOOL RESULT · OFFLOADED',
        title: '40 行核心堆栈摘要 + /tmp/run-042/auth-500.log',
        meta: '待模型消化 → 回跳 Step 02',
        state: 'offloaded',
      },
    ],
  },
  {
    id: 'r2-s2',
    round: 2,
    roundTitle: 'Round 2 · 修复、终检打回与交付',
    stepIdx: 1,
    transitionTag: 'Round 2 重装上下文 · 稳定前缀继续命中缓存',
    highlightLoopBack: true,
    highlightBypass: false,
    liveNote: '第 2 轮回到 Step 02：前方 System+Tools 稳定前缀直接复用缓存，尾部追加 Round 1 的精炼观察结果，进入新一轮推理。',
    messages: [
      {
        id: 'sys',
        role: 'SYSTEM + TOOLS',
        title: '系统纪律 + 4 工具定义 + 百行项目地图',
        meta: '缓存命中 (Cache Hit)',
        state: 'cached',
      },
      {
        id: 'u1',
        role: 'USER',
        title: '排查登录接口偶发 500 报错，定位根因并验证修复有效。',
        meta: 'msg#1',
        state: 'existing',
      },
      {
        id: 'r1-pair',
        role: 'ROUND 1 PAIR',
        title: 'call_01(read_log) ↔ 40 行堆栈摘要（已卸载大日志）',
        meta: '高信噪比历史',
        state: 'offloaded',
      },
    ],
  },
  {
    id: 'r2-s3',
    round: 2,
    roundTitle: 'Round 2 · 修复、终检打回与交付',
    stepIdx: 2,
    transitionTag: '分支 B · 模型改完代码尝试 end_turn → 直达 Step 06',
    highlightLoopBack: false,
    highlightBypass: true,
    liveNote: '模型已补上空指针判空修改，但未跑回归测试就乐观输出候选终稿（end_turn），跳过工具直达 Step 06 退出前终检闸门。',
    messages: [
      {
        id: 'sys',
        role: 'SYSTEM + TOOLS',
        title: '系统纪律 + 4 工具定义 + 百行项目地图',
        meta: '缓存命中',
        state: 'cached',
      },
      {
        id: 'r1-pair',
        role: 'ROUND 1–2 HISTORY',
        title: '已读堆栈摘要 + edit_file(AuthSession.ts 补判空)',
        meta: '已完成改动',
        state: 'existing',
      },
      {
        id: 'a2-end',
        role: 'ASSISTANT · end_turn (候选)',
        title: '“我已修复 AuthSession.renew 空指针问题，排查完成。”',
        meta: '待终检核验 · 跳过工具',
        state: 'new',
      },
    ],
  },
  {
    id: 'r2-s6',
    round: 2,
    roundTitle: 'Round 2 · 修复、终检打回与交付',
    stepIdx: 5,
    transitionTag: '终检闸门拦截 · 未跑测试打回重做 → 补测通过放行',
    highlightLoopBack: true,
    highlightBypass: true,
    liveNote: 'Pre-Completion Gate 拦下草率的 end_turn：向 messages[] 注入一条反馈消息打回 Step 02，强制模型补跑回归测试至全部绿灯后才放行。',
    messages: [
      {
        id: 'sys',
        role: 'SYSTEM + TOOLS',
        title: '系统纪律 + 4 工具定义 + 百行项目地图',
        meta: '缓存命中',
        state: 'cached',
      },
      {
        id: 'r1-pair',
        role: 'ROUND 1–2 HISTORY',
        title: '堆栈摘要 + edit_file(AuthSession.ts) + 候选 end_turn',
        meta: '历史轨迹',
        state: 'existing',
      },
      {
        id: 'gate-reject',
        role: 'HARNESS GATE · 拦截打回',
        title: '测试未跑，打回重做：请运行登录接口回归测试并确认通过。',
        meta: '拦截 end_turn → 回跳 Step 02',
        state: 'gate-reject',
      },
      {
        id: 'retest-pass',
        role: 'TOOL RESULT · 补测绿灯',
        title: 'pytest tests/test_login.py → 12 passed, 0 failed（终检放行）',
        meta: '验收通过 → 放行 Step 07',
        state: 'final',
      },
    ],
  },
  {
    id: 'r2-s7',
    round: 2,
    roundTitle: 'Round 2 · 修复、终检打回与交付',
    stepIdx: 6,
    transitionTag: '终检放行 · 最终交付、收尾工作区并归档 Trace',
    highlightLoopBack: false,
    highlightBypass: false,
    liveNote: '通过终检闸门后交付结构化答复（根因、改动文件与回归测试依据），清理隔离工作区并将完整轨迹归档至 Trace。',
    messages: [
      {
        id: 'sys',
        role: 'SYSTEM + TOOLS',
        title: '系统纪律 + 4 工具定义 + 百行项目地图',
        meta: '已归档 Trace',
        state: 'cached',
      },
      {
        id: 'hist-clean',
        role: 'VERIFIED TRACE',
        title: '查日志卸载 → 补判空修复 → 终检打回补测 → 12 项测试全绿',
        meta: '全链路留痕',
        state: 'existing',
      },
      {
        id: 'final-out',
        role: 'ASSISTANT · end_turn 交付',
        title: '根因：renew() 未判空；已修复并通过 12 项登录回归测试。',
        meta: '已验证交付 · 工作区干净',
        state: 'final',
      },
    ],
  },
]
