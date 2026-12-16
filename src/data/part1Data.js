export const MENTAL_MODEL_LAYERS = [
  {
    id: 'model',
    order: 'CORE',
    name: '大语言模型（Model）',
    role: '概率推理与决策大脑',
    summary: '接收当前上下文并输出下一步意图或工具调用请求，本身无状态、不直接接触文件系统或外部世界。',
    withoutIt: '没有语义理解与泛化规划能力，无法处理开放式任务。',
    scopeTag: '不在 Harness 内部，是被驾驭的对象',
  },
  {
    id: 'loop-tools',
    order: 'L1',
    name: '执行循环与工具介质（Loop & Tools）',
    role: '将文本决策转化为真实行动',
    summary: '驱动“推理 → 调用工具 → 观察结果 → 继续或终止”的循环，并管理文件读写、Shell/代码执行、检索与 MCP 等工具生命周期。',
    withoutIt: '模型只能纸上谈兵地“建议修改代码”，无法真正编辑文件或运行命令。',
    scopeTag: 'Harness 核心运行时',
  },
  {
    id: 'context-state',
    order: 'L2',
    name: '上下文装配与持久状态（Context & Memory）',
    role: '在有限窗口内精准供给信息',
    summary: '负责项目地图加载、Skills 渐进披露、大输出卸载到文件、上下文压缩/重置与跨会话进度交接。',
    withoutIt: '长程任务迅速触发 Context Rot（注意力退化）或跨会话失忆，留下半成品。',
    scopeTag: 'Harness 信息供给层',
  },
  {
    id: 'control-eval',
    order: 'L3',
    name: '验证传感器、安全护栏与可观测（Control & Guardrails）',
    role: '确定性约束与自校正闭环',
    summary: '通过隔离沙箱、权限审批闸门、编译/测试/Lint 反馈传感器、死循环拦截与全链路 Trace 确保可靠交付。',
    withoutIt: 'Agent 容易误删数据、过早宣布完成、陷入死循环，且出错后无法复盘归因。',
    scopeTag: 'Harness 治理与反馈层',
  },
]

export const PART1_DEFINITION = {
  sources: [
    {
      sourceId: 'langchainAnatomy2026',
      claimTitle: '“只要不是模型本身，就是 Harness”',
      quoteSummary:
        'LangChain 提出简洁公式 Agent = Model + Harness：Harness 是除模型权重之外的全部代码、配置与执行逻辑——包括系统提示、工具与描述、文件系统/沙箱/浏览器等基础设施、子代理编排以及确定性中间件。',
    },
    {
      sourceId: 'microsoft2026',
      claimTitle: '将语言模型转化为“能干活的 Agent”的运行时脚手架',
      quoteSummary:
        'Microsoft Learn 将 Agent Harness 定义为 runtime scaffolding：负责驱动模型与工具调用循环、管理会话状态与上下文、执行审批策略，并持续推进多步长程任务。',
    },
    {
      sourceId: 'fowler2026',
      claimTitle: '面向使用者的“外层调节器（Cybernetic Governor）”',
      quoteSummary:
        'Birgitta Böckeler（martinfowler.com）指出“Harness”在不同语境范围不同：编码工具本身内置了内层 Harness，而团队围绕自身代码库构建的规则文件、自定义 linter、结构测试与评审流程则构成外层 Harness，本质上是一个结合前馈指引与反馈传感器的控制论调节器。',
    },
    {
      sourceId: 'databricks2026',
      claimTitle: '模型是“大脑”，Harness 是“身体与工作台”',
      quoteSummary:
        'Databricks 将三者明确区分：Model 负责推理预测，Harness 负责执行动作、管理记忆、运行工具与强制规则，二者结合才构成完整工作的 Agent。',
    },
    {
      sourceId: 'arxiv2026',
      claimTitle: '跨越 70 个项目的非 LLM 工程基础设施层',
      quoteSummary:
        'arXiv 2604.18071 对 70 个公开 Agent 项目的实证调研将“Agent Harness”作为分析性统称，概括围绕模型运行的五大高频架构维度：子代理架构、上下文管理、工具系统、安全隔离机制与编排控制。',
    },
  ],
  synthesis: {
    title: '综合归纳：理解 Agent Harness 的三层心智边界',
    lead:
      '如果把上述各家表述放在一起交叉印证，可以发现“Agent Harness”并不是某一个具体框架的产品名，而是一个工程分工概念：模型负责提出下一步动作（propose），Harness 负责决定该动作是否被允许、如何安全执行、把什么结果回喂给模型，以及何时算真正完成（dispose & verify）。',
    points: [
      {
        label: '与 Model 的边界',
        text: '模型是概率推理引擎，决定“想做什么”；Harness 是确定性软件外骨骼，决定“能看到什么、能碰什么、出错怎么纠偏”。',
      },
      {
        label: '与 Agent Framework 的边界',
        text: 'Agent Framework（如通用编排库）提供积木零件；Agent Harness 是面向具体工作场景装配完毕、带有默认策略与运行时约束的“成套驾驭系统”。框架是你用来造系统的库，Harness 是模型实际运行于其中的环境与控制闭环。',
      },
      {
        label: '内层 vs 外层双重视角',
        text: '做通用 Agent 产品时，你造的是“内层运行时 Harness”（循环、沙箱、压缩、工具调度）；在业务仓库落地时，你维护的是“外层工程 Harness”（项目地图、架构约束、测试反馈与评审规范）。两者协同工作。',
      },
    ],
  },
  comparisonTable: [
    {
      dimension: 'Prompt Engineering（提示工程）',
      focus: '优化单次输入措辞，引导模型输出更贴合预期的文本',
      artifact: '单段或模板化提示词',
      limitation: '不管理多轮状态、外部动作、工具报错与验证闭环',
      sourceIds: ['databricks2026'],
    },
    {
      dimension: 'Context Engineering（上下文工程）',
      focus: '策展“在每一步应该让模型看到哪些信息、隐藏哪些噪音”',
      artifact: '检索流水线、记忆文件、Skills 渐进披露、压缩与卸载策略',
      limitation: '偏重信息供给，本身不包含沙箱隔离、权限审批与执行控制',
      sourceIds: ['databricks2026', 'fowler2026'],
    },
    {
      dimension: 'Harness Engineering（驾驭系统工程）',
      focus: '设计模型周围完整的运行环境、执行循环、确定性护栏与反馈验证闭环',
      artifact: '完整运行时脚手架（循环 + 工具 + 上下文策略 + 沙箱 + 传感器 + 评测）',
      limitation: '包含前两者作为子集，需随模型能力演进持续维护与修剪',
      sourceIds: ['databricks2026', 'langchainAnatomy2026', 'openai2026'],
    },
  ],
}

export const PART1_PROBLEMS = {
  sources: [
    {
      sourceId: 'anthropic2025',
      category: '长程跨会话失效',
      items: [
        '跨上下文窗口失忆：复杂任务跨越多个窗口，新会话像“没有交接文档的下一班工程师”，不得不反复猜测现状。',
        '试图一次做完（One-shot）：模型贪大求全，做到一半耗尽上下文，留下半成品与破损环境。',
        '过早宣布胜利：后续会话看到仓库里已有部分进展，就误判整个项目已完工。',
        '跳过端到端验证：仅靠肉眼读代码或浅层检查就标记功能通过，真实交互流程其实跑不通。',
      ],
    },
    {
      sourceId: 'langchainImprove2026',
      category: '执行循环与注意力退化',
      items: [
        'Context Rot（上下文腐化）：历史消息和冗长工具日志不断堆积，模型推理质量显著下滑，甚至触发窗口溢出报错。',
        '缺乏自验证倾向：模型天然偏向认可自己的第一版“看起来合理”的方案，不会主动进入“构建 → 跑测 → 对照需求修复”闭环。',
        '死循环（Doom Loop）：一旦选错方向，会在同一个文件上做十余次微调却始终绕不出死胡同。',
      ],
    },
    {
      sourceId: 'openai2026',
      category: '环境不可读与仓库熵增',
      items: [
        '巨型规则手册失效：把所有规范塞进单一冗长的 AGENTS.md 会挤占上下文、让“全部重要”变成“无重点”，且迅速过时、无法机械检查。',
        '隐性知识对 Agent 不可见：只存在于聊天记录、外部文档或人脑里的约定，在 Agent 视角等同于不存在。',
        '代码熵增与 QA 瓶颈：高吞吐生成会放大仓库里原本不规范的模式；若应用 UI、日志与指标对 Agent 不可读，人类 QA 会立刻成为新瓶颈。',
      ],
    },
    {
      sourceId: 'databricks2026',
      category: '生产治理与安全缺口',
      items: [
        '工具过载与脆弱接线：一次暴露过多重叠工具会干扰决策；工具描述细微缺陷会导致静默误用。',
        '缺少硬护栏与审计：无审批闸门和隔离沙箱时，不可逆动作（删数据、强推分支、外发消息）风险失控；缺乏 Trace 则无法排障与合规审计。',
      ],
    },
  ],
  synthesis: {
    title: '综合归纳：所有表象背后其实是四组结构性矛盾',
    lead:
      '公开资料列举的十余种常见坑，本质上都源于“纯语言模型”与“真实世界软件/业务任务”之间的四组固有错配。Harness 存在的意义就是用工程结构弥合这四组错配：',
    contradictions: [
      {
        num: '01',
        axis: '无状态单次推理  vs  长程连续状态',
        explanation:
          '模型每次调用都是无状态的；真实任务却要求跨几十轮甚至多天持续推进。Harness 必须用文件系统、版本历史与结构化进度清单替模型承载状态。',
      },
      {
        num: '02',
        axis: '有限且易衰减的注意力  vs  海量的环境信息',
        explanation:
          '塞进窗口的信息越多，关键指令越容易被稀释。Harness 必须像操作系统管理内存一样管理上下文：按需加载、大输出外置、适时压缩或干净重启。',
      },
      {
        num: '03',
        axis: '概率性生成输出  vs  确定性工程红线',
        explanation:
          '提示词只能“劝说”模型遵守规则，无法保证 100% 不犯错。安全边界、格式规范、编译测试与依赖约束必须下沉为 Harness 层的确定性检查与拦截。',
      },
      {
        num: '04',
        axis: '极高的生成吞吐  vs  稀缺的人类注意力',
        explanation:
          '当 Agent 可以几分钟改完十个文件时，逐行人工盯屏会拖垮效率。Harness 通过自动验证传感器和清晰交付件，把人工审查压缩到真正需要判断的节点。',
      },
    ],
  },
}

export const PART1_WHY = {
  metrics: [
    {
      value: '52.8% → 66.5%',
      delta: '+13.7 pt',
      label: '仅优化 Harness 的成绩跃升',
      detail: 'LangChain 固定 gpt-5.2-codex 模型不变，仅调整系统提示、工具与 Middleware，Terminal Bench 2.0 排名从 Top 30 升至 Top 5。',
      sourceId: 'langchainImprove2026',
    },
    {
      value: '~1,500 PRs',
      delta: '0 行手写代码',
      label: '工程角色从“写代码”转向“建环境”',
      detail: 'OpenAI 团队 5 个月由 3–7 名工程师驱动 Codex 交付百万行级产品，核心工作变为设计环境、反馈闭环与架构约束。',
      sourceId: 'openai2026',
    },
    {
      value: '70 个公开项目',
      delta: '5 大架构维度',
      label: '能力增长 ≠ 治理自动成熟',
      detail: 'arXiv 实证调研发现，多数项目具备中等隔离但高可信审计稀缺，非 LLM 工程层已成为决定可靠性与可复用的关键架构决策面。',
      sourceId: 'arxiv2026',
    },
  ],
  sourceArguments: [
    {
      sourceId: 'osmani2026',
      title: '把“等下一代模型”改写为可落地的工程杠杆',
      body: 'Addy Osmani 指出，很多被归咎于模型笨的失败其实是配置与脚手架问题（skill/harness issue）；通过“棘轮机制（Ratchet）”，每次真实失败都沉淀为一条永久规则、Hook 或检查项，让系统越用越稳。',
    },
    {
      sourceId: 'anthropic2026',
      title: '模型变强不会消灭 Harness，而是让脚手架边界向上迁移',
      body: 'Anthropic 在对比 Opus 4.5 与 4.6 时发现：Harness 中的每个组件都在编码“模型当前独自做不到的假设”。模型升级后旧的防焦虑脚手架可以拆掉，但任务天花板随之抬升，新的多阶段协同与独立评估脚手架又变得必不可少。',
    },
    {
      sourceId: 'fowler2026',
      title: '外化人类资深工程师的“隐式经验”',
      body: 'Martin Fowler 站点文章强调，人类开发者自带审美直觉、组织上下文和“署名负责”的约束；Agent 没有这些隐式 Harness。工程化 Harness 的目标不是完全取代人，而是把人的精力导向最高价值的意图澄清与权衡。',
    },
    {
      sourceId: 'google2026',
      title: '让 Agent 系统像常规软件一样可测试、可演进',
      body: 'Google Developers Blog 指出，仅看端到端大榜无法定位退化原因；建立针对 Harness 关键动作的行为评测（Behavioral Evals），才能在改提示词、调工具或升级模型时确信没有发生隐蔽回归。',
    },
  ],
  synthesis: {
    title: '综合归纳：为什么开发者和团队现在必须吃透 Harness',
    takeaways: [
      {
        heading: '第一，性能与成本的决定性变量正在从“选模型”转向“搭 Harness”',
        body: '当主流前沿模型的基础能力逐步接近时，真正拉开任务完成率、Token 成本和返工率差距的，是上下文策略、验证闭环与工具设计。',
      },
      {
        heading: '第二，Harness 是可沉淀、可复利、且不锁定单一模型的工程资产',
        body: '提示词微调往往脆弱且随模型版本漂移；但结构化文档地图、隔离沙箱、计算型验证传感器、审批策略和行为评测套件属于你自己的软件系统，换模型也能持续复用。',
      },
      {
        heading: '第三，决定“能不能放手让 Agent 跑长任务”的是控制闭环，而非胆量',
        body: '缺乏边界与验证的自主性只会高速制造技术债。先设计好可观测、可拦截、可自检的 Harness，自主执行才真正具备生产价值。',
      },
    ],
  },
}
