export const LIFECYCLE_OVERVIEW = {
  eyebrow: 'EXECUTION LIFECYCLE · 端到端执行链路全解',
  title: '一条提示词如何穿过 Agent Harness：从输入到最终输出',
  lead:
    '把抽象概念放进一次真实运行里看清楚：当你输入一条提示词后，它并不会直接“直通模型并魔法般完成任务”，而是要依次经过输入接入、上下文组装、模型推理、工具拦截执行、结果回填、循环与终检判断，直到满足验收条件才交付最终结果。',
  goldenRule: '核心分工原则：模型只负责在单次推理中“提出意图（Propose）”，Harness 负责决定“能否执行、如何安全执行、回填什么信息、何时允许结束（Dispose & Verify）”。',
  scenarioPrompt: '示例输入提示词：“帮我排查登录接口偶发 500 报错，定位根因并验证修复有效。”',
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
    contextSlots: [
      { name: '系统指令', weight: 18, state: 'pending' },
      { name: '项目地图 / 进度', weight: 14, state: 'pending' },
      { name: '工具声明', weight: 16, state: 'pending' },
      { name: '历史与摘要', weight: 12, state: 'active' },
      { name: '用户提示词', weight: 16, state: 'highlight' },
    ],
    scenarioHappy:
      '用户输入“排查登录接口偶发 500 报错并验证修复”。Harness 创建新会话记录，绑定当前项目工作区，设定最多 20 步与隔离沙箱权限，并记录本次任务目标。',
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
    contextSlots: [
      { name: '系统指令（稳定前缀）', weight: 22, state: 'highlight' },
      { name: '工具 Schema 清单', weight: 20, state: 'highlight' },
      { name: '精简地图 / Skills 摘要', weight: 16, state: 'highlight' },
      { name: '历史消息 / 压缩摘要', weight: 22, state: 'active' },
      { name: '当前输入 / 观察结果', weight: 20, state: 'highlight' },
    ],
    scenarioHappy:
      'Harness 将“核心系统提示 + 4 个基础工具描述（读文件、改文件、搜代码、沙箱执行）+ 项目精简架构地图 + 用户报错排查请求”按稳定前缀顺序打包，总占用仅占窗口的 12%。',
    scenarioGuardrail:
      '进入第 14 轮后上下文占用逼近阈值，组装器不再盲目拼接前 10 轮的冗长试错过程，而是调用压缩摘要保留“已确认根因与修改文件清单”，确保模型注意力不被历史噪音稀释（对抗 Context Rot）。',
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
    contextSlots: [
      { name: '输入上下文快照', weight: 62, state: 'active' },
      { name: '模型推理计算', weight: 18, state: 'model' },
      { name: '输出：tool_use / end_turn', weight: 20, state: 'highlight' },
    ],
    scenarioHappy:
      '第 1 轮推理中，模型判断尚缺报错堆栈，不会凭空瞎猜，而是发出 tool_use 意图：请求调用“代码检索工具”定位登录接口路由，并调用“日志读取工具”查看近期 500 错误记录。',
    scenarioGuardrail:
      '在复杂修复场景中，模型可能会在改完代码后仅凭静态阅读就乐观输出 end_turn（自认为已修好），或者在参数里误填一个越界路径——这些意图都不会自动生效，必须交由下一步的 Harness 裁决。',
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
      '确定性策略网关（Pre-Tool Hook）：对照权限与风险策略检查本次调用——文件路径是否在允许工作区内、命令是否命中高危黑名单（如强制删库、未授权外网请求）。',
      '人工审批闸门（Human-in-the-Loop）：若动作被判定为“高危或不可逆”，Harness 挂起执行循环，把拟执行操作与影响范围呈现给人类，待批准后再放行；若被拒绝则将拒绝理由回传模型。',
      '隔离沙箱执行与超时控制：审核通过的调用进入隔离执行环境（Sandbox / Workspace），在限定 CPU、内存、网络与超时配额内运行工具并捕获完整输出与退出状态。',
    ],
    contextSlots: [
      { name: '参数 Schema 校验', weight: 22, state: 'highlight' },
      { name: '策略 / 审批闸门', weight: 26, state: 'highlight' },
      { name: '隔离沙箱运行', weight: 30, state: 'active' },
      { name: '捕获输出 / 报错', weight: 22, state: 'highlight' },
    ],
    scenarioHappy:
      '策略网关判定“检索代码”和“读取测试日志”属于只读安全操作，自动放行；沙箱执行后成功定位到登录鉴权模块并抓取到 2,400 行原始服务日志。后续修改代码与运行单元测试同样在隔离工作区完成。',
    scenarioGuardrail:
      '如果模型试图执行“清理整个日志目录”或“直接连生产数据库验证”，策略网关在执行前 100% 确定性拦截，向模型返回明确的拒绝原因与合规替代方式；若工具执行超时，则中止子进程并返回超时诊断，绝不拖死主流程。',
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
      '严格配对回填历史：将处理后的观察结果绑定对应的工具调用 ID（tool_call_id），作为标准观察消息追加到会话历史，确保模型下一轮能准确对应“哪次调用得到了什么反馈”。',
      '持久化落盘与计量：将本轮完整原始输出、耗时、Token 消耗与文件差异写入持久化 Trace 与会话存储，保障崩溃可恢复、事后可审计。',
    ],
    contextSlots: [
      { name: '已有上下文历史', weight: 52, state: 'active' },
      { name: '原调用意图 (tool_use)', weight: 16, state: 'active' },
      { name: '精炼观察结果 + 传感器报错', weight: 22, state: 'highlight' },
      { name: '大日志外置文件指针', weight: 10, state: 'pending' },
    ],
    scenarioHappy:
      '2,400 行原始日志触发大输出卸载：Harness 将完整日志存为工作区临时文件，仅把包含 500 报错堆栈的 40 行关键摘录与文件路径回填进会话；修改代码后自动触发静态检查，无报错则静默放行。',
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
      '终检打回机制：若核查发现未跑测试、测试仍失败或任务清单还有未完成项，Harness 拦截本次结束意图，注入明确待补项说明并打回 Step 02 迫使模型继续完善。',
      '熔断与升级人工：若连续纠偏仍陷死循环、遇到缺少外部权限的硬阻塞，或触达最大步数/预算红线，则果断终止循环并整理当前进展与阻塞点移交人类决策。',
    ],
    contextSlots: [
      { name: '步数 / 成本预算检查', weight: 24, state: 'highlight' },
      { name: '死循环 / 窗口水位检测', weight: 26, state: 'highlight' },
      { name: '退出前终检闸门', weight: 28, state: 'highlight' },
      { name: '路由：回跳 Step 02 或放行', weight: 22, state: 'active' },
    ],
    scenarioHappy:
      '第 1 轮读完日志后，循环控制器判定尚未解决问题且预算充足，自动回跳 Step 02；第 2 轮定位空指针并修复；第 3 轮运行登录接口回归测试全部通过；第 4 轮模型发出 end_turn，退出前核查确认测试绿灯与需求一致，放行进入最终输出。',
    scenarioGuardrail:
      '情景一：模型在第 2 轮改完代码没跑测试就想结束，退出前核查闸门立即拦下并提示“尚未执行回归测试验证修复有效”，打回 Step 02。情景二：若对同一文件连续修改 5 次同一报错未解，死循环守卫注入“暂停微调、重新核对假设”提示，避免空转烧钱。',
    failureIfWeak:
      '没有退出前核查，模型极易“看着改完了”就过早宣布成功；没有死循环检测与步数熔断，一次错误假设就能耗尽所有预算。',
    sourceIds: ['anthropic2025', 'langchainImprove2026', 'fowler2026'],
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
    contextSlots: [
      { name: '最终答复与验证依据', weight: 36, state: 'highlight' },
      { name: '干净工作区 / 进度档案', weight: 28, state: 'active' },
      { name: '全链路 Trace 与成本账单', weight: 20, state: 'active' },
      { name: '评测样本沉淀', weight: 16, state: 'pending' },
    ],
    scenarioHappy:
      '用户收到清晰答复：说明登录接口偶发 500 源于会话续期分支未判空、列出修改文件与已通过的回归测试结果；工作区干净整洁，后台 Trace 完整记录了 4 轮耗时与成本。',
    scenarioGuardrail:
      '即使任务因缺少外部权限而熔断中止，收尾阶段也会保留干净的只读现场与结构化排查报告，明确列出“已查明事实 + 卡点原因 + 建议人工操作”，而不是留下一堆破损半成品。',
    failureIfWeak:
      '忽略收尾与 Trace 归档，每次运行结束后经验就彻底流失，团队既无法复盘为何变慢变贵，也无法将历史踩坑转化为下一轮防回归资产。',
    sourceIds: ['anthropic2025', 'openai2026', 'google2026', 'osmani2026'],
  },
]
