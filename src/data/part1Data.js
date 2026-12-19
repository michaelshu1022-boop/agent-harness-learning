export const MENTAL_MODEL_LAYERS = [
  {
    id: 'model',
    order: 'CORE',
    name: '大语言模型（Model）',
    role: '只管思考与提建议的“大脑”',
    summary: '读懂当前上下文，决定下一步该查什么文件或改哪行代码。但它自己没有手脚，碰不到磁盘和终端，也记不住上一次对话。',
    withoutIt: '系统退化成写死的脚本，无法理解开放需求，也无法根据报错灵活应变。',
    scopeTag: '被驾驭的对象，不在 Harness 内部',
  },
  {
    id: 'loop-tools',
    order: 'L1',
    name: '执行循环与工具（Loop & Tools）',
    role: '给大脑装上“双手与工作循环”',
    summary: '反复驱动“让模型想一步 → 替它读文件/改代码/跑命令 → 把结果喂回模型”的循环，直到任务完成或触达步数上限。',
    withoutIt: '模型只能停留在聊天框里“建议你去改第 42 行”，无法真正动手编辑文件或运行命令。',
    scopeTag: 'Harness 运行内核',
  },
  {
    id: 'context-state',
    order: 'L2',
    name: '上下文与持久记忆（Context & Memory）',
    role: '控制模型每一步能“看见什么”',
    summary: '把当下最需要的项目结构、关键报错和任务进度精炼喂给模型；遇到几千行冗长日志先存成文件只给摘要，避免越聊越糊涂。',
    withoutIt: '几轮对话就被大段日志塞满注意力，或者新开窗口后彻底失忆，留下半成品。',
    scopeTag: 'Harness 信息供给层',
  },
  {
    id: 'control-eval',
    order: 'L3',
    name: '安全护栏与验收反馈（Guardrails & Checks）',
    role: '管住“不能干什么”与“何时算干完”',
    summary: '高危命令先拦截审批、代码放进隔离环境运行；改完自动跑编译与测试，没通过就打回重修，并全程记账留痕。',
    withoutIt: 'Agent 容易误删文件、改完不测就宣称完工，或在错误方向上空转烧光费用。',
    scopeTag: 'Harness 安全与校验层',
  },
]

export const PART1_DEFINITION = {
  intuition: {
    title: '先建立 30 秒直觉：聊天框里的模型 vs 装上 Harness 的 Agent',
    analogy:
      '类比“总厨与厨房工作台”：大语言模型像一位只看纸条出主意的总厨，而 Agent Harness 是整套厨房工作台、刀具、食材台账与出餐质检流——它决定总厨能拿到什么信息（上下文）、能碰哪些工具（沙箱与权限）、菜没熟透能不能端出去（自动校验）。',
    bareModel: {
      label: '裸模型（Chat 聊天框直连）',
      tag: '只能纸上谈兵',
      points: [
        '看不到你的项目全貌，全靠人手动复制粘贴代码片段和报错日志。',
        '只能输出修改建议，必须由人手动改文件、跑命令、再把新报错贴回去。',
        '聊久了容易忘记早先约束，也无法自己验证改完后程序到底跑没跑通。',
      ],
    },
    withHarness: {
      label: 'Model + Harness（完整 Agent）',
      tag: '能动手、会自检、有底线',
      points: [
        '按需自主读目录、搜代码、翻文档，同时替模型挡掉几千行无关噪音。',
        '在权限与沙箱边界内直接改文件、跑测试，报错结果自动喂回下一轮。',
        '试图提前收工时由终检闸门核验，测试没过直接打回重修，全程可回放。',
      ],
    },
  },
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
      claimTitle: '面向使用者的“外层控制论调节器（Cybernetic Governor）”',
      quoteSummary:
        'Birgitta Böckeler（martinfowler.com）用“控制论调节器”（像恒温空调一样持续纠偏的闭环控制器）来界定 Harness：编码工具内置了内层 Harness，团队围绕自身仓库建的规则文件、自定义 linter 与结构测试则构成外层 Harness，靠“前馈指引（动手前给规矩）”和“反馈传感器（动手后自动测）”把输出拉回正轨。',
    },
    {
      sourceId: 'databricks2026',
      claimTitle: '模型是“大脑”，Harness 是承载执行与规则的运行环境',
      quoteSummary:
        'Databricks 明确区分三者角色：Model 负责推理预测（“大脑”），Harness 是包裹模型之外的软件基础设施与执行环境，负责驱动动作、管理记忆、调用工具与强制治理规则，二者结合才构成完整工作的 Agent。',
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
      '把一线团队的表述放在一起交叉印证，可以看到“Agent Harness”并非某一个具体框架的产品名，而是清晰的工程分工：模型负责提出下一步动作（Propose），Harness 负责决定动作能否放行、如何安全执行、把什么结果回喂给模型，以及何时才算真正完成（Dispose & Verify）。',
    points: [
      {
        label: '与 Model 的边界',
        text: '模型是概率推理引擎，决定“想做什么”；Harness 是确定性软件外骨骼，决定“能看到什么、能碰什么、出错怎么纠偏”。',
      },
      {
        label: '与 Agent Framework 的边界',
        text: 'Agent Framework（通用编排库）提供积木零件；Agent Harness 是面向具体场景装配完毕、带有默认策略与运行时约束的“成套驾驭系统”。框架用来造系统，Harness 是模型实际运行于其中的环境与控制闭环。',
      },
      {
        label: '内层 vs 外层双重视角',
        text: '开发通用 Agent 产品时，你造的是“内层运行时 Harness”（循环、沙箱、压缩、工具调度）；在业务仓库落地时，你维护的是“外层工程 Harness”（项目地图、架构约束、测试反馈与评审规范）。两者协同工作。',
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
      sourceIds: ['databricks2026', 'fowler2026', 'langchainAnatomy2026'],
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
  deepProse: [
    {
      heading: '长程跨会话失效：贪大求全、过早宣布胜利与交接断层',
      sourceIds: ['anthropic2025'],
      body: '在跨越多个上下文窗口的真实应用开发里，前沿模型最常暴露的并非“不会写单段代码”，而是跨会话协作纪律缺失：其一是 One-shot 贪大求全——试图在单个窗口内一口气写完所有功能，结果在半途耗尽上下文，留下未提交的残破现场；其二是过早宣布胜利——下一轮新会话看到仓库里已有部分界面或测试文件，便误以为任务已完成并草率收工。Anthropic 提出的破局范式是用 Harness 拆分出“Initializer 初始化阶段”与“增量 Coding 阶段”：先落盘结构化的功能验收清单与进度交接档案，并约束每次增量会话只推进一个原子特性、验证通过且保持工作区干净后再交棒。',
    },
    {
      heading: 'Context Rot（上下文腐化）：为什么大窗口不等于无限注意力',
      sourceIds: ['langchainAnatomy2026', 'anthropic2026'],
      body: '即便模型标称支持十万级上下文，注意力依然是边际收益递减的有限预算。随着多轮工具调用不断把上千行构建日志、失败堆栈与探索死胡同追加进 messages[]，早期系统约束与任务契约的权重会被快速稀释，出现 Context Rot——模型开始遗忘明确禁令、重复犯同类错误，甚至在窗口将满时表现出“上下文焦虑”而草率收尾。因此，优秀的 Harness 绝不把上下文当无限日志桶，而是像操作系统管理内存一样做大输出落盘卸载、周期压缩或携交接件做干净的 Context Reset。',
    },
    {
      heading: '从概率劝说到确定性护栏：Guides + Sensors 的控制论闭环',
      sourceIds: ['fowler2026', 'anthropic2024', 'osmani2026'],
      body: '把所有规矩写进提示词只能起到概率性软劝说作用，无法阻止模型在边界条件下“走捷径”。借鉴控制论视角，成熟 Harness 将控制拆为两层：动手前用前馈指引（Guides，精炼架构地图与工具契约）缩小搜索空间；动手时与交付前则由确定性策略网关和反馈传感器（Sensors，路径锁、高危黑名单、类型检查与自动化测试）强制把关——模型只管提出动作意图（Propose），能否执行与何时算真正完工一律由 Harness 裁决（Dispose & Verify）。',
    },
  ],
  miniContrast: {
    title: '一个真实任务里：裸模型如何翻车 vs Harness 如何兜底',
    scenario: '任务示例：“排查登录接口偶发 500 报错，定位根因并验证修复有效”',
    steps: [
      {
        step: '01 · 查日志阶段',
        bare: '把 2,400 行原始日志全塞进对话，关键指令瞬间被噪音淹没，模型越聊越晕（Context Rot）。',
        harness: '自动把完整日志存成工作区文件，只将 40 行报错堆栈与路径指针回填给模型。',
      },
      {
        step: '02 · 改完收工阶段',
        bare: '模型改完一行代码、肉眼扫一遍觉得没问题，没跑测试就直接回复“已彻底修复”。',
        harness: '终检闸门拦下结束意图，自动触发单元测试；失败则把报错行号打回下一轮继续修。',
      },
      {
        step: '03 · 走入死胡同阶段',
        bare: '方向判断有误，却在同一文件上反复微调十余次，静默烧光 Token 与时间。',
        harness: '死循环守卫察觉连续同类报错，强制提醒更换假设；触达预算上限则有序移交人工。',
      },
    ],
  },
  sources: [
    {
      sourceIds: ['anthropic2025'],
      category: '长程跨会话失效',
      items: [
        '跨上下文窗口失忆：复杂任务跨越多个窗口，新会话像“没有交接文档的下一班工程师”，不得不反复猜测现状。',
        '试图一次做完（One-shot）：模型贪大求全，做到一半耗尽上下文，留下半成品与破损环境。',
        '过早宣布胜利：后续会话看到仓库里已有部分进展，就误判整个项目已完工。',
        '跳过端到端验证：仅靠肉眼读代码或浅层检查就标记功能通过，真实交互流程其实跑不通。',
      ],
    },
    {
      sourceIds: ['langchainImprove2026', 'langchainAnatomy2026'],
      category: '执行循环与注意力退化',
      items: [
        'Context Rot（上下文腐化，好比桌面上堆满废纸导致找不到原始需求单）：历史消息与冗长工具日志不断堆积，模型推理质量显著下滑，甚至触发窗口溢出报错。',
        '缺乏自验证倾向：模型天然偏向认可自己的第一版“看起来合理”的方案，不会主动进入“构建 → 跑测 → 对照需求修复”闭环。',
        '死循环（Doom Loop）：一旦选错方向，会在同一个文件上做十余次微调却始终绕不出死胡同。',
      ],
    },
    {
      sourceIds: ['openai2026'],
      category: '环境不可读与仓库熵增',
      items: [
        '巨型规则手册失效：把所有规范塞进单一冗长的 AGENTS.md 会挤占上下文、让“全部重要”变成“无重点”，且迅速过时、无法机械检查。',
        '隐性知识对 Agent 不可见：只存在于聊天记录、外部文档或人脑里的约定，在 Agent 视角等同于不存在。',
        '代码熵增与 QA 瓶颈：高吞吐生成会放大仓库里原本不规范的模式；若应用 UI、日志与指标对 Agent 不可读，人类 QA 会立刻成为新瓶颈。',
      ],
    },
    {
      sourceIds: ['databricks2026'],
      category: '生产治理与安全缺口',
      items: [
        '工具过载与脆弱接线：一次暴露过多重叠工具会干扰决策；工具描述细微缺陷会导致静默误用。',
        '缺少硬护栏与审计：无审批闸门和隔离沙箱时，不可逆动作（如越权数据访问或不可逆的外部写操作）风险失控；缺乏 Trace 则无法排障与合规审计。',
      ],
    },
  ],
  synthesis: {
    title: '综合归纳：所有表象背后其实是四组结构性矛盾',
    lead:
      '一线团队踩过的坑，本质上都源于“纯语言模型”与“真实工程任务”之间的四组固有错配。Harness 的使命就是用确定性软件结构弥合它们：',
    contradictions: [
      {
        num: '01',
        axis: '无状态单次推理  vs  长程连续状态',
        explanation:
          '模型每次调用都是无状态的；真实任务却跨越几十轮甚至多天。Harness 用文件系统、版本历史与结构化进度清单替模型承载状态。',
      },
      {
        num: '02',
        axis: '有限且易衰减的注意力  vs  海量的环境信息',
        explanation:
          '塞进窗口的信息越多，关键指令越容易被稀释。Harness 像操作系统管内存一样调度上下文：按需加载、大输出外置、适时压缩或重置。',
      },
      {
        num: '03',
        axis: '概率性生成输出  vs  确定性工程红线',
        explanation:
          '提示词只能“劝说”模型守规矩，无法保证 100% 不犯错。安全边界、编译测试与依赖约束必须下沉为 Harness 层的确定性检查与拦截。',
      },
      {
        num: '04',
        axis: '极高的生成吞吐  vs  稀缺的人类注意力',
        explanation:
          'Agent 几分钟就能改完十个文件，逐行人工盯屏会拖垮效率。Harness 用自动验证传感器把人工审查收敛到真正需要拍板的节点。',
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
      detail: 'LangChain 固定 gpt-5.2-codex 模型不变，仅调整 deepagents-cli 的系统提示、工具与 Middleware，Terminal Bench 2.0 排名从第 30 名开外升至 Top 5。',
      sourceId: 'langchainImprove2026',
    },
    {
      value: '~1,500 PRs',
      delta: '0 行手写代码',
      label: '工程角色从“写代码”转向“建环境”',
      detail: 'OpenAI 团队 5 个月由 3–7 名工程师驱动 Codex 交付百万行级产品，主要工程工作变为设计环境、反馈闭环与架构约束。',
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
      body: 'Addy Osmani 指出，很多被归咎于模型笨的失败其实是配置与脚手架问题（skill/harness issue）；通过“棘轮机制（Ratchet，像棘轮扳手一样只进不退的防回归闭环）”，每次真实失败都沉淀为一条永久规则、Hook 或检查项，让系统越用越稳。',
    },
    {
      sourceId: 'anthropic2026',
      title: '模型变强不会消灭 Harness，而是让脚手架边界向上迁移',
      body: 'Anthropic 在 Sonnet 4.5 → Opus 4.5 → Opus 4.6 的迭代中发现：Harness 的每个组件都在编码“模型当前独自做不到的假设”。升级到 Opus 4.5 后，用于应对“上下文焦虑”（窗口快满时慌忙草率收工）的强制上下文重置脚手架可以拆除；升级到 Opus 4.6 后，显式 sprint 分解也得以简化——但任务天花板随之抬升，在模型新能力边界之外的独立评估器（Evaluator）等脚手架依然不可或缺。',
    },
    {
      sourceId: 'fowler2026',
      title: '外化人类资深工程师的“隐式经验”',
      body: 'Martin Fowler 站点文章强调，人类开发者自带审美直觉、组织上下文和“署名负责”的约束；Agent 没有这些隐式 Harness。工程化 Harness 的目标不是完全取代人，而是把人的精力导向最高价值的意图澄清与权衡。',
    },
    {
      sourceId: 'google2026',
      title: '让 Agent 系统像常规软件一样可测试、可演进',
      body: 'Google Developers Blog 指出，仅看端到端大榜无法定位退化原因；建立针对 Harness 关键动作的行为评测（Behavioral Evals，类似软件集成测试），才能在改提示词、调工具或升级模型时确信没有发生隐蔽回归。',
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
