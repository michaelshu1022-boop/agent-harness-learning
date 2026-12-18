export const PART3_META = {
  eyebrow: 'PART 03 · 标杆案例深剖',
  title: '03 · 彻底吃透 Pi Agent —— 极简、透明、可自扩展的 Agent Harness',
  lead:
    '前面我们建立了通用 Agent Harness 的概念、7 步执行链路与从零到一建设方法。本部分以 Mario Zechner 开源的 Pi Agent（原仓库 badlogic/pi-mono，2026 年 4 月起已迁至 earendil-works/pi，npm 作用域同步迁至 @earendil-works/*）为解剖样本：看一个把系统提示与默认工具压缩到极致的“极简派”Harness，如何在透明可控的前提下，通过四层解耦架构、树状会话与热重载扩展演进出完整生产力。',
  motto: '核心哲学：“改变 Harness 去适应你的工作流，而不是被迫改变工作流去适应一个黑盒产品。”',
  scopeNotice:
    '本部分延续全站规范：聚焦架构机制、分层职责、运行链路与工程取舍（不贴完整业务源码，仅在关键节点配 6–15 行极简结构/协议切片辅助理解）；所有事实性描述均标明公开资料来源，并显式区分「公开资料事实」、「教学示例」与「综合归纳」。',
}

// 3.1 Positioning & Four-Layer Architecture
export const PART3_POSITIONING = {
  origins: [
    {
      sourceId: 'marioPi2025',
      title: '为何从重型代理转向“反框架”极简内核',
      body:
        'Mario Zechner 在公开博文中指出，主流商业编程代理在持续迭代中逐渐演变成功能繁杂的“太空飞船”：系统提示词随版本暗中漂移、后台隐藏注入各类提醒、终端高频闪烁、内建流程越来越重。Pi 的出发点是把上下文透明度与控制权交还给开发者——屏幕里发给模型的每一段指令都可见、可改、可复现。',
    },
    {
      sourceId: 'ronacherPi2026',
      title: '为什么连 OpenClaw 这类上层系统也选它作内核',
      body:
        'Armin Ronacher 在剖析 OpenClaw 底层架构时指出，Pi 之所以被选作内核，在于它没有强加死板的编排假设，而是提供了极小、极稳的读写与命令行执行原语；需要新工作流时，甚至可以让代理直接编写扩展并在本地热重载，把“模型擅长写代码”的能力反过来用于改造 Harness 本身。',
    },
  ],
  layers: [
    {
      id: 'pi-ai',
      order: 'LAYER 01',
      name: 'pi-ai',
      role: '统一多模型推理网关层',
      position: '最底层 · 面向模型供应商',
      dependsOn: '无内部上层依赖，直接对接各 LLM 厂商接口',
      summary:
        '屏蔽 Anthropic、OpenAI、Google、DeepSeek、OpenRouter 及本地运行时（含 Ollama 等 OpenAI 兼容本地端点）等多类模型接口与流式协议差异，向上提供一致的消息结构、工具调用事件流、鉴权管理与 Token / 费用计量能力。',
      mechanisms: [
        '统一流式事件协议：把不同厂商五花八门的增量文本、思考片段与工具调用块标准化为同一套事件流，让上层循环不必关心底层是哪家模型。',
        '会话中途无缝切模型：因为消息与工具调用历史都以厂商无关的统一表示保存，开发者可以在同一段对话中途切换不同模型继续推理，而不丢失上下文。',
        '显式计量与可观测性：同步汇总输入/输出 Token、缓存命中与估算费用，为上层状态栏与成本审计提供直接依据。',
      ],
      boundaryNote:
        '只负责“把标准上下文发出去、把标准流式响应接回来”，不包含代理循环、不操作本地文件、不绑定终端界面。',
      sourceIds: ['marioPi2025', 'piMonoRepo', 'piDocsOfficial'],
    },
    {
      id: 'pi-agent-core',
      order: 'LAYER 02',
      name: 'pi-agent-core',
      role: '通用事件驱动代理循环内核',
      position: '第二层 · 面向状态机与循环调度',
      dependsOn: '依赖 pi-ai',
      summary:
        '实现与具体产品形态无关的核心 Agent Loop：维护会话消息状态、调度模型推理与工具执行、发射细粒度生命周期事件，并通过 Steering 与 Follow-up 双队列接管运行中的人类干预。',
      mechanisms: [
        '事件驱动的异步循环：围绕 agent_start → turn_start → message_update → tool_execution_start/end → turn_end → agent_end 依次派发事件，任何界面或脚本只需订阅事件即可观测全过程。',
        'Steering（中途转向）队列：当代理正在执行工具时，如果人类发现方向跑偏，可实时插队纠偏；现行内核（commit 208a2cc / issue #2330 重构后）会等待当前轮次工具批次全部执行完毕，在下一轮模型推理前安全注入该指令（注：早期版本曾在单工具结束后中断并跳过同批剩余工具，现行已统一改为等待批次完成后注入）。',
        'Follow-up（顺延排队）队列：人类可在代理忙碌时提前排入后续任务，内核会等待当前轮次自然收敛并进入空闲后再按顺序启动下一轮，不打断正在进行的动作。',
      ],
      boundaryNote:
        '只管“循环怎么转、工具怎么调、队列怎么插队、事件怎么派发”，不预设文件操作语义，也不依赖终端渲染器。',
      sourceIds: ['piMonoRepo', 'piDocsOfficial'],
    },
    {
      id: 'pi-tui',
      order: 'LAYER 03',
      name: 'pi-tui',
      role: '无闪烁差异渲染终端界面库',
      position: '独立视图层 · 面向终端交互体验',
      dependsOn: '独立组件库，不绑定模型接口',
      summary:
        '专为流式 AI 终端交互设计的轻量 TUI 框架。它不强行接管全屏备用缓冲区（避免像 vim / less 那样切屏导致无法用鼠标直接上滚复制历史输出），而是直接写入常规终端滚动区，让原生复制文本、历史回滚与终端搜索保持可用。',
      mechanisms: [
        '行级差异渲染（Differential Rendering）：每次界面状态更新时，将新帧与上一帧逐行比对，只针对发生变化的局部行发出光标定位与重绘指令，避免整屏清屏重刷。',
        '同步输出协议（Synchronized Output / Mode 2026，CSI ?2026h/l）：在支持的现代终端（如 Ghostty、Kitty、iTerm2 等）中把整批更新原子化提交，消除流式吐字与工具输出刷屏时的撕裂与闪烁。',
        '可扩展交互原语：向上层提供编辑器、选择列表、确认框、底部状态栏与覆盖层（Overlay）能力，既支撑内建功能，也开放给用户扩展直接复用。',
      ],
      boundaryNote:
        '纯视图与交互层，不含任何 LLM 调用逻辑；即便在无头 Print / RPC / SDK 模式下，整个应用也能干净剥离这一层运行。',
      sourceIds: ['marioPi2025', 'piMonoRepo'],
    },
    {
      id: 'pi-coding-agent',
      order: 'LAYER 04',
      name: 'pi-coding-agent',
      role: '面向研发场景的 Harness 装配层与 CLI 宿主',
      position: '应用层 · 面向开发者与宿主集成',
      dependsOn: '编排整合 pi-ai + pi-agent-core + pi-tui',
      summary:
        '把底层三块积木装配成开箱即用的编程代理（pi）：注入极短系统提示词、挂载 4 个核心工具、管理本地 JSONL 树状会话、加载扩展/技能/主题/包，并对外暴露四种运行模式。',
      mechanisms: [
        '会话与上下文装配器：读取层级项目上下文（AGENTS.md，亦兼容 CLAUDE.md）、系统提示词追加文件（APPEND_SYSTEM.md）或完全替换文件（SYSTEM.md），沿树状会话路径回溯当前分支消息，并与压缩策略协同控制窗口水位。',
        '扩展宿主与热重载机制：自动发现全局与项目级扩展目录，暴露工具拦截、上下文改写、自定义压缩、自定义斜杠命令与 UI 挂载点，支持会话内即时 /reload。',
        '多形态入口统一内核：Interactive 终端、Print/JSON 管道、RPC 子进程协议与 TypeScript SDK 共享同一套 AgentSession 内核，行为高度一致。',
      ],
      boundaryNote:
        '保持内核克制——只预装最小公分母能力；权限闸门、计划模式、子代理编排、任务看板等个性流程全部下放给扩展按需组装。',
      sourceIds: ['piMonoRepo', 'piDocsOfficial'],
    },
  ],
  queueTimeline: {
    title: 'Steering vs Follow-up：运行中人机插队时机对照',
    subtitle: '两者都允许在代理忙碌时继续输入，区别在于“本批次工具一完就立刻纠偏”还是“等整轮任务彻底跑完再接着做”。',
    tracks: [
      {
        id: 'steering',
        badge: 'Steering · 中途纠偏',
        shortcut: '交互键：Enter',
        tone: 'accent',
        steps: [
          'LLM 推理',
          '工具批次全部跑完（T1 → T2）',
          '⚡ 优先注入 Steering 纠偏指令',
          '立即开启下一轮推理',
        ],
        note: '不打断当前批次内未跑完的工具（commit 208a2cc 后现行行为），批次收口后抢在下一轮推理前扭转方向。',
      },
      {
        id: 'followup',
        badge: 'Follow-up · 顺延排队',
        shortcut: '交互键：Alt + Enter',
        tone: 'neutral',
        steps: [
          'LLM 推理',
          '工具批次执行',
          '本轮自然 end_turn 空闲',
          '⏭ 依次取出 Follow-up 开启新轮次',
        ],
        note: '完全不干扰正在推进的当前目标，等代理自然停步收尾后再按队列顺序执行下一项安排。',
      },
    ],
    sourceIds: ['piMonoRepo', 'piDocsOfficial'],
  },
  architectureSynthesis:
    '综合归纳：四层拆分本质上是把“模型适配（pi-ai）”、“控制循环（pi-agent-core）”、“人机呈现（pi-tui）”与“领域装配（pi-coding-agent）”彻底解耦。正因为循环内核与视图、工具完全分离，Pi 才能同时胜任终端交互工具、CI 管道脚本、外部 IDE 后端，乃至成为 OpenClaw 等上层 Agent 系统的嵌入式执行引擎。',
}

// 3.2 Minimal Core: Tiny System Prompt + 4 Default Tools + Design by Subtraction
export const PART3_MINIMAL_CORE = {
  promptBudget: {
    metric: '< 1,000 tokens',
    label: '系统提示词 + 默认 4 工具定义合计体量',
    summary:
      '根据公开资料，Pi 将默认系统提示词与核心工具声明压到不足 1,000 tokens。它只交代最基础的角色定位、工作目录、4 个工具的清晰契约与“先读后改、善用终端工具”的极简纪律，不在用户背后偷偷塞入动辄数千 Token 的隐式系统提醒或频繁变更的内部工作流指令。',
    overrideNote:
      '项目与个人规范完全显式化，三个定制文件分工明确：AGENTS.md（按目录层级加载项目上下文，亦兼容 CLAUDE.md）、APPEND_SYSTEM.md（在默认系统提示词末尾追加自定义指令）与 SYSTEM.md（完全替换默认系统提示词）——做到“上下文里有什么，人一眼全知道”。',
    sourceIds: ['marioPi2025', 'piDocsOfficial', 'ronacherPi2026'],
  },
  promptSkeleton: {
    title: '< 1,000 Tokens 系统提示词 + 4 工具结构骨架示意',
    badge: '教学结构示意',
    contrastNote: '对比对照：重型代理常在首轮塞入 8,000–20,000+ tokens 隐藏指令与数十个工具 Schema；Pi 将固定底噪压在不足 1,000 tokens，把绝大多数窗口留给真实代码与推演。',
    lines: [
      { kind: 'comment', text: '# 01 · 极简角色定位（~60 tokens）' },
      { kind: 'code', text: 'You are an expert coding assistant operating inside pi, a coding agent harness.' },
      { kind: 'comment', text: '# 02 · 仅 4 个默认核心工具签名（~450 tokens）' },
      { kind: 'code', text: 'Tools:' },
      { kind: 'code', text: '  - read(path, offset?, limit?)    // 按路径/行范围读取文本或图片' },
      { kind: 'code', text: '  - write(path, content)           // 新建文件或整文件覆写' },
      { kind: 'code', text: '  - edit(path, oldText, newText)   // 基于精确文本锚点做局部替换' },
      { kind: 'code', text: '  - bash(command, timeout?)        // 复用 Unix CLI（rg / fd / git / test）' },
      { kind: 'comment', text: '# 03 · 极简工程纪律（~250 tokens）' },
      { kind: 'code', text: 'Guidelines: 先 read 再 edit；用 bash 跑搜索与验证；改动保持最小边界；不凭空捏造文件内容。' },
      { kind: 'comment', text: '# 04 · 显式工作区环境与用户定制层（~120 tokens + 显式挂载）' },
      { kind: 'code', text: 'CWD: /workspace/project  |  Date: YYYY-MM-DD' },
      { kind: 'highlight', text: '+ [显式注入] AGENTS.md（项目上下文） / APPEND_SYSTEM.md（追加） / SYSTEM.md（整篇替换）' },
    ],
  },
  coreTools: [
    {
      name: 'read',
      tag: '观察原语',
      role: '读取文件内容与图片',
      detail:
        '负责按路径与行范围读取代码、配置、日志甚至图像素材，为模型提供精准的一手事实依据，避免盲猜文件现状。',
    },
    {
      name: 'write',
      tag: '创建 / 覆写原语',
      role: '新建文件或整文件写入',
      detail:
        '用于从零生成新文件或整体替换体量较小、改动面过大的文件；职责单纯，不混杂复杂 diff 协议。',
    },
    {
      name: 'edit',
      tag: '外科手术原语',
      role: '基于精确文本锚点的局部修改',
      detail:
        '对既有源码执行最小化精准替换，既减少输出 Token 浪费，也让每一次变更边界清晰可控、易于审阅。',
    },
    {
      name: 'bash',
      tag: '万能杠杆原语',
      role: '同步执行 Shell 命令并回传输出与退出码',
      detail:
        '把代码检索（rg / fd）、版本控制（git / gh）、测试构建、依赖排查全部交回给成熟 Unix CLI 生态——前沿模型已在预训练与强化学习中深度掌握这些工具，无需为每类命令重复包装脆弱的专用工具 Schema。',
    },
  ],
  extraReadOnlyNote:
    '注：仓库中也提供可选的只读辅助工具（如 grep、find、ls），但默认关闭，仅在显式启用（如只读排查场景）时按需挂载，避免默认工具表膨胀。',
  omissions: [
    {
      feature: '默认不内置 MCP（Model Context Protocol）客户端',
      rationale:
        '公开资料指出，挂接多个 MCP 服务往往会在首轮就往上下文灌入大量工具 Schema，稀释注意力并破坏前缀缓存。Pi 倾向用普通 CLI 工具或轻量技能脚本按需调用外部服务，需要 MCP 时再通过社区扩展接入。',
      tradeoff: '取舍：极低初始 Token 开销与更高透明度；代价是跨 SaaS 标准化即插即用体验弱于原生支持 MCP 的产品。',
    },
    {
      feature: '默认不内置 Sub-agents 与后台常驻任务管理',
      rationale:
        '作者认为黑盒化的内建子代理往往遮蔽真实上下文与开销；若确需并行会话或观察长进程，开发者可直接借助 tmux、多开终端或通过扩展自行定义可控的派生策略。',
      tradeoff: '取舍：执行轨迹单一透明、易于定位故障；代价是开箱没有现成的多代理并发分治编排。',
    },
    {
      feature: '默认不内置 Plan Mode 与内建 To-Do 看板',
      rationale:
        '重型状态机式的计划模式容易把对话锁死在僵硬阶段里。Pi 认为如果任务需要规划，直接让模型把计划写成工作区里的普通 Markdown 文件或在对话里讨论即可，文件本身就是跨会话可编辑的真相源。',
      tradeoff: '取舍：零框架约束、进度完全落盘可见；代价是缺少开箱即用的只读规划锁定与结构化任务 UI。',
    },
    {
      feature: '默认 YOLO 执行（不预置高频弹窗审批流）',
      rationale:
        'Pi 认为面向资深开发者的本地命令行代理，高频机械点击“允许”容易演变成流于形式的“安全剧场”；真正需要防误操作时，应依靠沙箱/容器隔离，或按团队红线加载确定性的扩展拦截钩子。',
      tradeoff: '取舍：交互流畅、不打断心流；代价是直接在宿主机裸跑存在误改风险，生产或敏感环境必须外加隔离或权限扩展。',
    },
  ],
  sourceIds: ['marioPi2025', 'piMonoRepo', 'ronacherPi2026'],
}

// 3.3 Mapping Pi Agent onto the 7-Step Execution Lifecycle
export const PART3_LIFECYCLE_MAP = [
  {
    stepNum: '01',
    stepTitle: '输入接入与会话初始化',
    generalRole: '规范化提示词、绑定会话、初始化步数/权限/工作区边界',
    piLayer: 'pi-coding-agent + pi-agent-core',
    piDefault:
      '接收用户输入后，先关联当前本地 JSONL 树状会话的叶节点，将提示词封装为带父节点指针的新节点。若代理当前空闲则直接开启新轮次；若代理正在运行中，则按用户指令进入 Steering（中途纠偏）或 Follow-up（顺延排队）队列。',
    piTradeoff:
      '默认不强制注入硬性步数上限或内置敏感信息脱敏网关，强调启动零阻塞；如团队需要入口策略校验、成本上限或自动环境探测，可在会话启动与输入事件中挂接扩展补齐。',
    governanceStatus: '默认轻量化 · 入口拦截交由扩展',
    sourceIds: ['piMonoRepo', 'piDocsOfficial'],
  },
  {
    stepNum: '02',
    stepTitle: '上下文组装与载荷编排',
    generalRole: '按稳定前缀编排系统规则、工具定义、分层知识与历史摘要',
    piLayer: 'pi-coding-agent',
    piDefault:
      '沿 JSONL 会话树从当前活动节点回溯至根节点，线性重建本分支历史；前方拼接极稳定的超短前缀（< 1,000 tokens 的系统提示词 + 4 个核心工具定义），再按层级附加显式项目文档（AGENTS.md / APPEND_SYSTEM.md 或覆写的 SYSTEM.md）与已激活技能说明。绝不在后台悄悄塞入未声明的隐藏提醒。',
    piTradeoff:
      '超短且稳定的固定前缀天然极利于 Prompt Caching 命中，且避免 Context Rot 提前发生；若历史逼近窗口水位，支持触发内建或自定义压缩（Compaction）生成阶段摘要，同时原分支节点仍完整保留在树中可随时回溯。',
    governanceStatus: 'Pi 核心强项 · 极致透明与高缓存友好',
    sourceIds: ['marioPi2025', 'piMonoRepo', 'piDocsOfficial'],
  },
  {
    stepNum: '03',
    stepTitle: '模型调用与推理决策',
    generalRole: '经由 Provider Adapter 发起推理，产出 tool_use 意图或候选 end_turn',
    piLayer: 'pi-ai + pi-agent-core',
    piDefault:
      '由 pi-ai 统一将标准载荷转换并发送至目标厂商 API，实时接收流式文本、推理片段与工具调用意图，转换为统一的 message_start / message_update / message_end 事件，同步交给 pi-tui（或 JSON/RPC 输出流）即时呈现。',
    piTradeoff:
      '核心优势是厂商中立与中途换脑：例如先用推理强的模型定位架构问题，中途通过 /model 切换到更快更省的模型执行机械修改，整个会话历史由 pi-ai 自动完成跨厂商格式转换。',
    governanceStatus: 'Pi 核心强项 · 厂商无关与无缝切换',
    sourceIds: ['marioPi2025', 'piMonoRepo', 'piDocsOfficial'],
  },
  {
    stepNum: '04',
    stepTitle: '工具拦截、审批与执行',
    generalRole: '参数校验、确定性策略网关、高危人工审批与隔离沙箱运行',
    piLayer: 'pi-coding-agent（工具层 & 扩展钩子）',
    piDefault:
      '模型提出 read / write / edit / bash 调用后，先经过工具参数结构校验，默认采用 YOLO 策略直接在当前工作目录同步执行工具（bash 捕获 stdout/stderr 与退出码），不弹出反复打断节奏的确认窗。',
    piTradeoff:
      '这是 Pi 与全功能派差异最大的一步：安全审批与沙箱并非“不能做”，而是“默认不强加”。通过扩展拦截 tool_call 事件，开发者可以轻松加上危险命令拦截（如阻断敏感路径写入、强制确认高危 Shell），甚至把工具调用路由到容器或远程微虚拟机执行。',
    governanceStatus: '默认直通（YOLO）· 门禁与沙箱按需扩展',
    sourceIds: ['marioPi2025', 'piDocsOfficial', 'piMonoRepo'],
  },
  {
    stepNum: '05',
    stepTitle: '结果治理、传感器与回填',
    generalRole: '大输出截断/卸载、后置确定性传感器（Lint/Test）、配对回填与落盘',
    piLayer: 'pi-coding-agent + pi-tui',
    piDefault:
      '捕获工具原始输出与退出状态后，对超长输出做安全截断保护防止单次命令撑爆上下文窗口，再将结果与对应 tool_call_id 严格配对写入会话树节点并派发 tool_execution_end 事件；pi-tui 立即以行级差异渲染刷新终端。',
    piTradeoff:
      '默认不绑定特定语言栈的后置 Lint/Typecheck 传感器，避免对项目工具链做强假设；但模型自己可直接调用 bash 运行项目测试，也可以通过扩展在 edit/write 完成后自动触发静态检查并将报错拼回观察结果。',
    governanceStatus: '默认基础截断与配对 · 领域传感器按需挂载',
    sourceIds: ['piMonoRepo', 'piDocsOfficial'],
  },
  {
    stepNum: '06',
    stepTitle: '循环判断、纠偏与终检闸门',
    generalRole: '预算与死循环检测、压缩决策、退出前完成度终检并路由回跳或放行',
    piLayer: 'pi-agent-core',
    piDefault:
      '当前轮次的工具调用批次全部执行完毕后，核心循环立即检查 Steering 队列：若人类中途插话纠偏，则安全注入该转向指令并立刻回跳 Step 02 进入下一轮推理（注：早期版本曾在单工具结束后中断并跳过同批剩余工具，现行 commit 208a2cc 重构后已统一改为等待本批次工具完成后再注入）。若无插话且本轮仍有工具结果待消化，继续下一轮推理；当模型输出 end_turn 准备停步时，再检查 Follow-up 队列是否有顺延排队任务。',
    piTradeoff:
      '与强治理 Harness 不同，Pi 默认不内置“自动拦截 end_turn 并强制打回重测”的隐式终检，因为交互场景下人类就在终端前实时把关；但在无人值守自动化场景中，可通过扩展挂钩在结束前强制验收测试结果。',
    governanceStatus: '强实时人机 Steering · 自动终检交由扩展',
    sourceIds: ['piMonoRepo', 'piDocsOfficial'],
  },
  {
    stepNum: '07',
    stepTitle: '最终输出、收尾与轨迹沉淀',
    generalRole: '交付验证结论、工作区保持干净、归档全链路 Trace 供复盘迭代',
    piLayer: 'pi-coding-agent + pi-tui / 输出模式层',
    piDefault:
      '根据启动模式不同，向终端渲染最终答复（Interactive）、直接打印文本或结构化 JSONL 事件流到 stdout（Print/JSON）、通过 stdio 响应外部宿主（RPC），或把完整会话对象返还给调用方（SDK）。所有分支对话与工具轨迹均已持久化为可读的本地 JSONL 文件。',
    piTradeoff:
      '会话文件本身就是完整、无黑盒加密的纯文本 JSONL 轨迹：既能通过 /tree 随时回溯任意分叉点重新探索，也方便后续导出分享、做离线复盘或接入外部评测体系。',
    governanceStatus: '纯文本树状落盘 · 极高可审计与可复用性',
    sourceIds: ['piDocsOfficial', 'piMonoRepo'],
  },
]

// 3.4 Tree Sessions, Extension System & Four Execution Modes
export const PART3_TREE_SESSIONS = {
  lead:
    '传统线性聊天一旦走入死胡同，踩坑过程和报错垃圾就会永久留在上下文里污染后续推理。Pi 将本地会话存为带父节点指针的 JSONL 有向树，让你像操作 Git 分支一样管理对话上下文。',
  nodes: [
    {
      id: 'root',
      x: 84,
      y: 120,
      label: 'N1 · 初始需求',
      branch: 'main',
      kind: 'root',
      parent: 'null（根节点）',
      contextPath: 'N1',
      title: '根节点：排查登录接口偶发 500',
      desc: '会话起点。所有后续探索都挂在该节点之下，永远不会被后续试错覆盖销毁。',
    },
    {
      id: 'diag',
      x: 256,
      y: 120,
      label: 'N2 · 日志定位',
      branch: 'main',
      kind: 'shared',
      parent: 'N1',
      contextPath: 'N1 → N2',
      title: '共享事实节点：通过 read + bash 锁定异常堆栈',
      desc: '已查明根因线索的关键事实节点。此处可打上标签（Label）作为书签，成为多条尝试路径的共同起点。',
    },
    {
      id: 'fail-a',
      x: 446,
      y: 52,
      label: 'N3a · 方案 A（踩坑）',
      branch: 'abandoned',
      kind: 'abandoned',
      parent: 'N2',
      contextPath: 'N1 → N2 → N3a',
      title: '废弃旁支：错误假设导致大改鉴权中间件',
      desc: '尝试方案 A 后测试大面积报错，产出上千行无效排障噪音。在线性聊天里，这些噪音会一直拖累后续推理。',
    },
    {
      id: 'side-quest',
      x: 446,
      y: 192,
      label: 'N3c · 旁路探索',
      branch: 'side',
      kind: 'side',
      parent: 'N2',
      contextPath: 'N1 → N2 → N3c',
      title: '旁路支线（Side Quest）：顺手确认相关工具函数',
      desc: '用 /tree 在当前 JSONL 会话文件内切出一条旁支，单独搞清某个历史遗留模块的边界条件，看完结论后再用 /tree 切回主线，不污染主修复上下文。',
    },
    {
      id: 'fix-b',
      x: 446,
      y: 120,
      label: 'N3b · 方案 B（精准修复）',
      branch: 'active',
      kind: 'active',
      parent: 'N2',
      contextPath: 'N1 → N2 → N3b',
      title: '激活分支：从 N2 重新分叉，精准判空修复',
      desc: '使用 /tree 回到干净的 N2 节点再发问，Pi 自动创建新分支 N3b——模型完全看不到 N3a 的踩坑垃圾，注意力保持巅峰。',
    },
    {
      id: 'verified',
      x: 646,
      y: 120,
      label: 'N4 · 回归验证交付',
      branch: 'active',
      kind: 'active',
      parent: 'N3b',
      contextPath: 'N1 → N2 → N3b → N4',
      title: '当前叶节点：测试全绿并归档',
      desc: '当前组装给模型的上下文严格只包含 N1 → N2 → N3b → N4 这一条干净路径；而 N3a 与 N3c 仍保留在同一个 JSONL 文件里随时可回看。',
    },
  ],
  operations: [
    {
      cmd: '/tree',
      title: '可视化树状导航与分支切换',
      desc: '在终端内展开当前会话的有向树图，任意跳转回历史节点、切换活跃分支或为关键里程碑节点打标签。',
    },
    {
      cmd: '/fork',
      title: '从历史节点派生独立会话文件',
      desc: '保留选定历史节点之前的前置上下文快照，生成一个全新的独立 JSONL 会话文件（在文件头通过 parentSession 指向原会话），适合把探索支线彻底独立成长程新任务。',
    },
    {
      cmd: 'Compaction',
      title: '分支摘要与自定义压缩',
      desc: '当主线变长时将旧节点浓缩为高密度摘要，既释放上下文窗口，又支持通过扩展替换成团队定制的摘要策略。',
    },
  ],
  jsonlSnippet: {
    title: '底层 JSONL 树节点结构切片（对应上方示例）',
    caption: '点击上方任意节点，下方会同步高亮“模型实际回溯读到的行”——注意 N3a 与 N3b 共享 parentId: "N2"，因此切到 N3b 主线后 N3a 的踩坑噪音完全不会进入上下文。',
    lines: [
      { nodeId: 'header', raw: '{"type":"session","id":"sess_01","cwd":"/repo/auth-api"}' },
      { nodeId: 'root', raw: '{"id":"N1","parentId":null,"role":"user","text":"排查登录接口偶发 500"}' },
      { nodeId: 'diag', raw: '{"id":"N2","parentId":"N1","role":"assistant","summary":"read+bash 锁定异常堆栈"}' },
      { nodeId: 'fail-a', raw: '{"id":"N3a","parentId":"N2","role":"assistant","summary":"[废弃支线] 大改中间件导致报错"}' },
      { nodeId: 'fix-b', raw: '{"id":"N3b","parentId":"N2","role":"assistant","summary":"[主线修复] 回到 N2 分叉，精准判空"}' },
      { nodeId: 'side-quest', raw: '{"id":"N3c","parentId":"N2","role":"assistant","summary":"[旁路探索] 确认遗留工具函数边界"}' },
      { nodeId: 'verified', raw: '{"id":"N4","parentId":"N3b","role":"assistant","summary":"回归测试全绿并交付"}' },
    ],
  },
  sourceIds: ['piDocsOfficial', 'piMonoRepo'],
}

export const PART3_EXTENSIONS = {
  lead:
    'Pi 不追求把所有人的工作流塞进核心仓库，而是把生命周期事件、工具注册表、上下文组装器和 TUI 交互原语全部向 TypeScript 扩展开放——甚至允许你让 Pi 自己编写扩展并热重载。',
  layers: [
    {
      num: '01',
      name: 'TypeScript Extensions（进程内生命周期扩展）',
      location: '全局目录与项目本地扩展目录自动发现，支持 /reload 热重载',
      capabilities:
        '订阅并拦截工具调用（构建高危命令审批或路径保护）、动态改写或过滤发送给模型的上下文、覆写默认压缩逻辑、注册新工具与斜杠命令、把工具执行路由到远端或容器沙箱。',
      selfModHighlight:
        '“自我扩展”工作流：缺少某个顺手能力（如特定发布检查、差异审阅面板或权限守卫）时，直接让 Pi 为当前项目写一个扩展文件，执行 /reload 后无需重启即刻生效。',
    },
    {
      num: '02',
      name: 'Skills & Prompt Templates（按需规程与可复用模板）',
      location: '模块化指令文档与 Markdown 模板文件',
      capabilities:
        'Skills 封装特定领域的分步规程，按需加载避免首轮上下文膨胀；Prompt Templates 把高频提示词固化为 /name 快捷展开指令，统一团队提问规范。',
      selfModHighlight:
        '将“稳定纪律”与“偶发任务模板”分离，保持核心系统提示词长期精简不腐化。',
    },
    {
      num: '03',
      name: 'Themes & Custom TUI Components（视觉与交互扩展）',
      location: '主题配置与扩展 UI 上下文（状态栏、覆盖层、选择器）',
      capabilities:
        '自定义终端配色与语法高亮主题，或利用 pi-tui 原语绘制状态栏指标、交互式确认窗与自定义工作流面板。',
      selfModHighlight:
        '同一套 UI 交互原语在 RPC 模式下也可映射为协议请求，由外部 GUI 客户端接管渲染。',
    },
    {
      num: '04',
      name: 'Pi Packages（跨项目分发与组合包）',
      location: '通过 npm 或 Git 仓库统一安装管理',
      capabilities:
        '把一套经过验证的 Extensions、Skills、Prompt Templates 与 Themes 打包为独立可分享的 Pi Package，团队一键同步，无需修改 Pi 核心源码。',
      selfModHighlight:
        '形成“极简稳定内核 + 活跃社区与团队私有包”的生态分工，彻底告别等官方排期加功能。',
    },
  ],
  sourceIds: ['piDocsOfficial', 'piMonoRepo', 'ronacherPi2026'],
}

export const PART3_MODES_SECTION = {
  lead:
    '得益于循环内核与终端视图的彻底解耦，Pi 可以在不重写核心逻辑的前提下，以四种不同边界运行在交互终端、CI 管道、跨语言外部界面与进程内服务中。',
  sourceIds: ['piDocsOfficial', 'piMonoRepo'],
}

export const PART3_MODES = [
  {
    id: 'interactive',
    code: 'MODE 01',
    name: 'Interactive（交互终端模式）',
    tag: '默认 · 人机实时协作',
    boundaryHost: '终端 TTY（前台单进程）',
    boundaryArrow: '⇄ pi-tui 差异渲染 ⇄',
    boundaryKernel: 'AgentSession 内核',
    boundaryHint: '同进程人机直连，保留原生滚动复制',
    runtimeShape: '前台终端进程 + pi-tui 差异渲染引擎',
    ioProtocol: '键盘交互、斜杠命令（/tree、/model、/reload）与实时流式终端输出',
    bestFor: '日常深度编码、架构探索、需要随时 Steering 中途纠偏与树状分支试错的开发者工作台。',
    mechanism:
      '直接运行在终端常规滚动缓冲区，保留原生选中复制与滚动能力；状态栏实时呈现当前模型、分支与 Token/费用消耗，人类始终掌握最高裁决权。',
  },
  {
    id: 'print-json',
    code: 'MODE 02',
    name: 'Print / JSON（单次管道与事件流模式）',
    tag: '无头 · 脚本与 CI 集成',
    boundaryHost: 'Shell / CI 管道',
    boundaryArrow: '→ 参数输入 / stdout 流 →',
    boundaryKernel: 'pi 单次无头进程',
    boundaryHint: '剥离 TUI，输出纯文本或 JSONL 后即退',
    runtimeShape: '单次非交互 CLI 执行，任务完成即退出',
    ioProtocol: '纯文本输出至 stdout（Print），或逐行输出结构化 JSONL 事件流（JSON 模式）',
    bestFor: 'Shell 管道串联、Git Hooks、CI/CD 自动审查、批量仓库巡检以及外部日志采集解析。',
    mechanism:
      '彻底剥离 TUI 渲染开销：Print 模式直接交出最终答案供下游命令消费；JSON 模式则把模型增量输出、每次工具调用与结果原封不动以事件流吐出，便于机器解析与审计。',
  },
  {
    id: 'rpc',
    code: 'MODE 03',
    name: 'RPC（跨语言子进程协议模式）',
    tag: '长驻子进程 · 外部 UI 与 IDE 宿主',
    boundaryHost: '外部宿主（IDE / Py / Rust / Go）',
    boundaryArrow: '⇄ stdin/stdout JSONL ⇄',
    boundaryKernel: 'pi 长驻子进程',
    boundaryHint: '跨语言进程隔离，双向命令与 UI 回调',
    runtimeShape: '长生命周期有状态子进程，与宿主进程彻底隔离',
    ioProtocol: '基于 stdin / stdout 的换行分隔 JSON 协议（双向请求/响应 + 实时事件流 + UI 交互回调）',
    bestFor: '非 Node.js 技术栈（Python / Rust / Go / Swift 等）集成、桌面图形客户端、编辑器插件与多进程隔离宿主。',
    mechanism:
      '宿主通过标准输入发送 prompt、steer、follow_up、fork、compact、switch_session 等控制指令，并实时接收事件流；连扩展发起的选择框与确认框也能通过协议回传给外部图形界面渲染。',
  },
  {
    id: 'sdk',
    code: 'MODE 04',
    name: 'SDK（进程内可编程嵌入模式）',
    tag: '库级集成 · 自建定制 Agent 产品',
    boundaryHost: '你的 Node / Bun 应用',
    boundaryArrow: '⟿ 进程内直接 import ⟿',
    boundaryKernel: 'AgentSession 对象',
    boundaryHint: '零序列化开销，深度定制工具与持久化',
    runtimeShape: '直接作为 TypeScript / Node.js / Bun 进程内库调用',
    ioProtocol: '原生对象方法、强类型事件订阅与自定义资源加载器钩子',
    bestFor: '在现有后端服务、桌面应用或自研多代理平台（如 OpenClaw 类系统）内部深度定制完整 Agent Harness。',
    mechanism:
      '绕过子进程序列化开销，直接编程装配 AgentSession、覆写系统提示词、注入私有业务工具、自定义会话持久化后端与权限策略，把 Pi 当作可拆卸的 Harness 引擎底座。',
  },
]

// 3.5 Comparison: Minimalist Pi vs Full-Featured Harnesses (Claude Code / LangChain DeepAgents)
export const PART3_COMPARISON = {
  lead:
    '理解 Pi 的最好方式，是把它放回整个 Agent Harness 光谱里对照：一端是以 Pi 为代表的「极简原语派」，中间是以 LangChain DeepAgents 为代表的「可组合中间件框架派」，另一端是以 Claude Code 为代表的「开箱全功能产品派」。三者没有绝对高低，核心差异在于把复杂度放在“内核默认”还是“按需装配”。',
  columns: [
    { key: 'dimension', label: '对比维度' },
    { key: 'pi', label: '极简原语派 · Pi Agent' },
    { key: 'claudeCode', label: '全功能产品派 · Claude Code' },
    { key: 'deepAgents', label: '中间件框架派 · LangChain DeepAgents' },
  ],
  rows: [
    {
      dimension: '核心定位与哲学',
      pi: '极简透明的“反框架”内核：只提供最小原语，由开发者通过扩展把 Harness 改造成顺手的形态。',
      claudeCode: '面向研发团队的开箱即用深度集成产品：把主流最佳实践直接沉淀为内置工作流与防线。',
      deepAgents: '面向工程团队的通用可编程 Harness 框架：通过核心循环加可插拔 Middleware 适配多样业务场景。',
      sourceIds: ['marioPi2025', 'claudeCodeDocs', 'langchainCustom2026'],
    },
    {
      dimension: '系统提示与默认工具',
      pi: '系统提示 + 默认 4 工具（read / write / edit / bash）压在 < 1,000 tokens，无隐藏提示词注入。',
      claudeCode: '丰富的内置专用工具集（文件、检索、编辑、Bash、任务规划等），结合 CLAUDE.md 与延迟按需加载机制。',
      deepAgents: '围绕文件系统、Bash、沙箱与记忆原语组织工具，并通过中间件动态注入环境映射与阶段提醒。',
      sourceIds: ['marioPi2025', 'claudeCodeDocs', 'langchainAnatomy2026'],
    },
    {
      dimension: '规划 / 子代理 / MCP',
      pi: '核心默认全部省略（无内置 Plan Mode、Subagents、MCP）；需要时用 CLI 脚本、tmux 或扩展按需引入。',
      claudeCode: '一等公民原生内置：支持只读 Plan Mode（甚至模型路由）、独立上下文 Subagents 与 .mcp.json 标准化接入。',
      deepAgents: '作为可选能力模块提供：支持任务拆解规划、子代理委托与可插拔工具/协议适配。',
      sourceIds: ['marioPi2025', 'claudeCodeDocs', 'langchainImprove2026'],
    },
    {
      dimension: '安全审批与运行边界',
      pi: '默认 YOLO 直通执行，不设内置弹窗；把安全边界交由外部容器/沙箱或扩展拦截钩子显式定义。',
      claudeCode:
        '内建多档权限模式（含 Plan 只读、工具白名单、审批交互）与 Git Worktree（在同一仓库下检出独立隔离的工作目录，互不干扰当前分支）隔离工作区。',
      deepAgents: '强调确定性 Pre/Post-Tool 策略中间件、隔离执行沙箱与步数/死循环保护机制。',
      sourceIds: ['marioPi2025', 'claudeCodeDocs', 'langchainCustom2026'],
    },
    {
      dimension: '上下文与会话治理',
      pi: '本地 JSONL 有向树状会话（/tree、/fork），靠分支隔离踩坑噪音，并支持自定义 Compaction 扩展。',
      claudeCode: '面向线性长程任务自动做上下文压缩，并借独立 Subagents 隔离大量检索与日志噪音。',
      deepAgents: '突出自动上下文治理：大输出卸载落盘（Offloading）、阶段压缩、防死循环守卫与退出前终检中间件。',
      sourceIds: ['piDocsOfficial', 'claudeCodeDocs', 'langchainImprove2026'],
    },
    {
      dimension: '模型生态与多形态嵌入',
      pi: '天然厂商中立（pi-ai 支持多模型且可会话中途切换），提供 Interactive / Print-JSON / RPC / SDK 四种原生嵌入形态。',
      claudeCode:
        '与 Anthropic Claude 系列模型深度协同优化（如思考预算与 opusplan——由 Opus 负责高阶规划、Sonnet 负责编码执行的混合路由模式），侧重终端与 IDE 产品体验。',
      deepAgents: '模型无关且深度融入 LangChain / LangGraph 生态，面向企业级后端服务、编排与评测流水线。',
      sourceIds: ['piDocsOfficial', 'claudeCodeDocs', 'langchainAnatomy2026'],
    },
    {
      dimension: '扩展与自进化方式',
      pi: 'TypeScript 进程内扩展 + /reload 热重载 + Pi Packages，鼓励让代理自己写扩展适配个人工作流。',
      claudeCode: '围绕 .claude/ 目录提供 Skills、Rules、Custom Subagents、Hooks 与 MCP 插件生态，强调团队标准化复用。',
      deepAgents: '通过代码级生命周期 Middleware、可组合图节点与评测回归套件实现工程化演进。',
      sourceIds: ['piDocsOfficial', 'claudeCodeDocs', 'langchainCustom2026'],
    },
  ],
  synthesis: {
    title: '综合归纳：不是“谁取代谁”，而是选对你的复杂度安放位置',
    lead:
      '把第一部分的“任务-Harness 匹配度（Task-Harness Fit）”与本节 Pi 案例结合来看，可以提炼出三条清晰的选型坐标：',
    rules: [
      {
        label: '什么时候选极简派（Pi 范式）',
        text: '当你高度看重上下文 100% 透明、多模型自由切换、低 Token 底噪，或需要把一个轻量、可控、可编程改造的代理内核嵌入自研产品/私有工作流时，Pi 的“四层解耦 + 四工具 + 扩展自演化”极具优势。',
      },
      {
        label: '什么时候选全功能产品派（Claude Code 范式）',
        text: '当团队希望开箱即用、零配置获得成熟的 Plan Mode、权限护栏、子代理检索隔离与标准化 MCP 连接，把精力留在业务交付而非维护 Harness 扩展本身时，全功能产品派的边际效率更高。',
      },
      {
        label: '什么时候选中间件框架派（DeepAgents 范式）',
        text: '当你的目标不是“个人终端助手”，而是面向无人值守长程任务、生产级服务编排、严格合规审计与自动化评测闭环时，把确定性护栏、大输出卸载和退出前终检沉淀为服务端 Middleware 更稳妥。',
      },
    ],
    closingInsight:
      '一个值得记住的架构洞察：随着底层模型越来越强，全功能派需要不断做“减法”去修剪过时脚手架，而极简派则在稳定小内核之上按需做“加法”挂载扩展——两条路线最终都会收敛到同一个本质：保持核心循环极简透明，把领域确定性约束放在清晰可插拔的边界层。',
  },
}
