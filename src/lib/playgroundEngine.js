import {
  MODEL_TIERS,
  GUARDRAIL_POLICIES,
  PLAYGROUND_SCENARIOS,
  DEFAULT_PLAYGROUND_CONFIG,
} from '../data/playgroundScenarios.js'

const REGISTERED_TOOLS = [
  {
    name: 'read_file',
    station: 'file',
    description: '读取工作区源码或日志文件的指定行范围',
    parameters: ['path', 'start_line', 'end_line'],
  },
  {
    name: 'edit_file',
    station: 'file',
    description: '按精确片段替换源码并校验差异',
    parameters: ['path', 'target', 'replacement'],
  },
  {
    name: 'run_shell',
    station: 'shell',
    description: '在受限沙盒中运行单测、构建或检查命令',
    parameters: ['command', 'timeout_ms'],
  },
  {
    name: 'web_search',
    station: 'search',
    description: '检索公开工程文档、论文与最新规范摘要',
    parameters: ['query', 'top_k'],
  },
  {
    name: 'spawn_subagent',
    station: 'subagent',
    description: '派发独立上下文窗口的并行 Worker 子代理',
    parameters: ['role', 'task_brief', 'read_only'],
  },
]

export function formatTokens(n) {
  const num = Number(n) || 0
  if (num >= 1000) {
    const k = num / 1000
    return `${k >= 100 ? Math.round(k) : k.toFixed(1)}k`
  }
  return String(Math.round(num))
}

export function formatCost(usd) {
  const val = Number(usd) || 0
  if (val === 0) return '$0.000'
  if (val < 0.001) return `$${val.toFixed(4)}`
  if (val < 0.1) return `$${val.toFixed(3)}`
  return `$${val.toFixed(2)}`
}

function normalizeConfig(raw) {
  const base = DEFAULT_PLAYGROUND_CONFIG
  const cfg = raw || {}
  return {
    modelTier: MODEL_TIERS.some((t) => t.id === cfg.modelTier) ? cfg.modelTier : base.modelTier,
    contextBudget: Number(cfg.contextBudget) || base.contextBudget,
    autoCompaction: cfg.autoCompaction !== undefined ? Boolean(cfg.autoCompaction) : base.autoCompaction,
    guardrailPolicy: GUARDRAIL_POLICIES.some((p) => p.id === cfg.guardrailPolicy)
      ? cfg.guardrailPolicy
      : base.guardrailPolicy,
    faults: {
      toolTimeout: Boolean(cfg.faults?.toolTimeout),
      contextOverflow: Boolean(cfg.faults?.contextOverflow),
      verifierReject: Boolean(cfg.faults?.verifierReject),
    },
  }
}

function getTier(id) {
  return MODEL_TIERS.find((t) => t.id === id) || MODEL_TIERS[1]
}

function getPolicyMeta(id) {
  return GUARDRAIL_POLICIES.find((p) => p.id === id) || GUARDRAIL_POLICIES[1]
}

function estimatePromptTokens(prompt) {
  const len = (prompt || '').trim().length
  return Math.max(120, Math.round(len * 2.1) + 180)
}

function createTraceBuilder(scenarioMeta, promptText, config, hitlDecision) {
  const tier = getTier(config.modelTier)
  const policy = getPolicyMeta(config.guardrailPolicy)

  const state = {
    turn: 0,
    modelCallsTotal: 0,
    toolCallsTotal: 0,
    systemTokens: 1680,
    toolsSchemaTokens: 2140,
    userTokens: estimatePromptTokens(promptText),
    historyTokens: 0,
    compactedSavedTokens: 0,
    totalInput: 0,
    totalReasoning: 0,
    totalOutput: 0,
    costUsd: 0,
    messages: [
      {
        role: 'system',
        tokens: 1680,
        preview: 'You are an autonomous Agent Harness worker. Propose minimal safe tool calls; never bypass policy gates.',
      },
      {
        role: 'user',
        tokens: estimatePromptTokens(promptText),
        preview: promptText,
      },
    ],
    lastModelCall: {
      model: tier.code,
      tier: tier.label,
      turn: 0,
      stop_reason: 'pending',
      reasoning_tokens: 0,
      output_tokens: 0,
      preview: '等待首次推理调用…',
    },
    lastRouter: {
      active_stations: [],
      tool_calls: [],
      tool_results: [],
    },
    lastGuardrail: {
      policy: `${policy.label} (${policy.zhLabel})`,
      decision: 'STANDBY',
      risk_level: 'low',
      checks: ['schema_validation: pass', 'sandbox_boundary: armed'],
      reason: '护栏阀门已武装，等待工具调用或交付校验。',
    },
  }

  const steps = []

  const currentContextTokens = () =>
    state.systemTokens + state.toolsSchemaTokens + state.userTokens + state.historyTokens

  const buildPayloads = (overrides = {}) => {
    const ctxTokens = currentContextTokens()
    const pct = Math.round((ctxTokens / config.contextBudget) * 100)
    return {
      hopper: {
        title: '输入料斗 · Prompt & Tool Schemas',
        subtitle: '静态前缀（可命中 Prefix Cache）与当前任务指令装载区',
        data: {
          scenario: `${scenarioMeta.code} · ${scenarioMeta.title}`,
          prefix_cache_locked: state.turn >= 1,
          token_composition: {
            system_prompt: state.systemTokens,
            tool_schemas: state.toolsSchemaTokens,
            user_prompt: state.userTokens,
          },
          user_prompt: promptText,
          registered_tools: REGISTERED_TOOLS.map((t) => `${t.name}(${t.parameters.join(', ')})`),
          ...(overrides.hopper || {}),
        },
      },
      context: {
        title: '上下文气缸 · Context Window & messages[]',
        subtitle: `当前水位 ${formatTokens(ctxTokens)} / ${formatTokens(config.contextBudget)} (${pct}%)`,
        data: {
          context_tokens: ctxTokens,
          context_budget: config.contextBudget,
          utilization_pct: `${pct}%`,
          auto_compaction: config.autoCompaction,
          compacted_saved_tokens: state.compactedSavedTokens,
          message_count: state.messages.length,
          messages: state.messages.slice(-7),
          ...(overrides.context || {}),
        },
      },
      core: {
        title: 'LLM 推理反应炉 · Model Call Request & Response',
        subtitle: `${tier.code} (${tier.zhLabel}) · 累计调用 ${state.modelCallsTotal} 次`,
        data: {
          model: tier.code,
          reasoning_tier: tier.label,
          turn: state.turn,
          model_calls_total: state.modelCallsTotal,
          ttft_ms: tier.ttftMs,
          cumulative_tokens: {
            input: state.totalInput,
            reasoning: state.totalReasoning,
            output: state.totalOutput,
          },
          estimated_cost_usd: Number(state.costUsd.toFixed(5)),
          latest_call: state.lastModelCall,
          ...(overrides.core || {}),
        },
      },
      router: {
        title: '工具路由转盘 · Tool Calls & Results',
        subtitle: `累计工具调用 ${state.toolCallsTotal} 次 · 4 通道受控沙盒`,
        data: {
          tool_calls_total: state.toolCallsTotal,
          available_channels: ['shell', 'file', 'search', 'subagent'],
          ...state.lastRouter,
          ...(overrides.router || {}),
        },
      },
      guardrail: {
        title: '护栏闸门 & 校验器 · Policy Gate & Verifier',
        subtitle: `当前策略：${policy.label} (${policy.zhLabel})`,
        data: {
          policy_mode: config.guardrailPolicy,
          hitl_decision: hitlDecision,
          active_fault_injections: Object.entries(config.faults)
            .filter(([, on]) => on)
            .map(([k]) => k),
          ...state.lastGuardrail,
          ...(overrides.guardrail || {}),
        },
      },
    }
  }

  const pushStep = (spec) => {
    const inputThisCall = spec.inputThisCall || 0
    const reasoningThisCall = spec.reasoningThisCall || 0
    const outputThisCall = spec.outputThisCall || 0

    if (spec.incrementModelCall) {
      state.modelCallsTotal += spec.incrementModelCall
    }
    if (spec.incrementTurn) {
      state.turn += spec.incrementTurn
    }
    if (spec.incrementToolCalls) {
      state.toolCallsTotal += spec.incrementToolCalls
    }
    if (spec.addHistoryTokens) {
      state.historyTokens = Math.max(0, state.historyTokens + spec.addHistoryTokens)
    }
    if (spec.appendMessage) {
      state.messages.push(spec.appendMessage)
    }
    if (spec.modelCallPatch) {
      state.lastModelCall = { ...state.lastModelCall, ...spec.modelCallPatch }
    }
    if (spec.routerPatch) {
      state.lastRouter = { ...state.lastRouter, ...spec.routerPatch }
    }
    if (spec.guardrailPatch) {
      state.lastGuardrail = { ...state.lastGuardrail, ...spec.guardrailPatch }
    }

    if (inputThisCall > 0 || reasoningThisCall > 0 || outputThisCall > 0) {
      state.totalInput += inputThisCall
      state.totalReasoning += reasoningThisCall
      state.totalOutput += outputThisCall
      const deltaCost =
        (inputThisCall / 1000) * tier.inputRatePer1k +
        ((reasoningThisCall + outputThisCall) / 1000) * tier.outputRatePer1k
      state.costUsd += deltaCost
    }

    const ctxTokens = currentContextTokens()
    const rawPct = Math.round((ctxTokens / config.contextBudget) * 100)
    const latencyMs =
      spec.latencyMs ??
      Math.round(
        tier.ttftMs +
          (reasoningThisCall + outputThisCall) * (config.modelTier === 'fast' ? 0.9 : config.modelTier === 'deep' ? 2.1 : 1.4)
      )

    const idx = steps.length
    steps.push({
      index: idx,
      id: `step-${idx}`,
      turn: state.turn,
      modelCallsTotal: state.modelCallsTotal,
      toolCallsTotal: state.toolCallsTotal,
      stage: spec.stage,
      stageLabel: spec.stageLabel,
      stageCode: spec.stageCode,
      activePart: spec.activePart,
      activeTools: spec.activeTools || [],
      pipeFlow: spec.pipeFlow || 'none',
      compacting: Boolean(spec.compacting),
      coreState: spec.coreState || 'idle',
      guardrailState: spec.guardrailState || 'open',
      requiresApproval: Boolean(spec.requiresApproval),
      approvalPrompt: spec.approvalPrompt || null,
      faultTriggered: spec.faultTriggered || null,
      contextTokens: ctxTokens,
      contextBudget: config.contextBudget,
      contextPct: Math.min(125, rawPct),
      compactedSavedTokens: state.compactedSavedTokens,
      tokens: {
        system: state.systemTokens,
        user: state.userTokens,
        tools: state.toolsSchemaTokens,
        history: state.historyTokens,
        inputThisCall,
        reasoningThisCall,
        outputThisCall,
        totalInput: state.totalInput,
        totalReasoning: state.totalReasoning,
        totalOutput: state.totalOutput,
      },
      ttftMs: spec.ttftMs ?? (inputThisCall > 0 ? tier.ttftMs : 0),
      latencyMs,
      costUsd: Number(state.costUsd.toFixed(5)),
      title: spec.title,
      summary: spec.summary,
      actor: spec.actor || 'harness',
      badge: spec.badge || (state.turn > 0 ? `TURN 0${state.turn}` : 'INIT'),
      status: spec.status || 'info',
      logEntry: spec.logEntry || {
        role: 'system',
        heading: spec.title,
        body: spec.summary,
        codeSnippet: null,
      },
      payloads: buildPayloads(spec.payloadOverrides),
    })
  }

  // Helper: scale model reasoning & output tokens based on selected model tier
  const modelTokensFor = (baseOut) => {
    const input = currentContextTokens()
    const reasoning = Math.round(baseOut * (tier.reasoningRatio / (1 - tier.reasoningRatio)) * 1.45)
    const output = Math.round(baseOut * (config.modelTier === 'deep' ? 1.15 : config.modelTier === 'fast' ? 0.85 : 1))
    return { input, reasoning, output }
  }

  // Helper: check context threshold and trigger Compaction OR Overflow Alarm dynamically
  const maybeCompactOrOverflow = ({ forceCompaction = false, reasonNote = '' } = {}) => {
    const ctxTokens = currentContextTokens()
    const ratio = ctxTokens / config.contextBudget
    if (!forceCompaction && ratio < 0.78) return false

    if (config.autoCompaction) {
      const targetHistory = Math.max(680, Math.round(state.historyTokens * 0.42))
      const freed = Math.max(620, state.historyTokens - targetHistory)
      state.historyTokens = Math.max(420, state.historyTokens - freed)
      state.compactedSavedTokens += freed
      const summaryMsg = {
        role: 'system',
        tokens: 460,
        preview: `[Compaction Summary] 已将早期工具输出折算为结构化事实摘要，释放 ${formatTokens(freed)} tokens，保留最新状态与行号索引。`,
      }
      state.messages = [state.messages[0], state.messages[1], summaryMsg, ...state.messages.slice(-2)]

      pushStep({
        stage: 'compaction',
        stageLabel: '上下文压缩活塞',
        stageCode: 'CTX_COMPACT',
        activePart: 'context',
        pipeFlow: 'tool_to_ctx',
        compacting: true,
        coreState: 'idle',
        guardrailState: 'open',
        faultTriggered: config.faults.contextOverflow ? 'contextOverflow' : null,
        title: `上下文水位达 ${Math.round(ratio * 100)}% · 触发自动压缩活塞`,
        summary:
          reasonNote ||
          `Harness 暂停下轮模型调用，将早期大段工具输出折叠为紧凑摘要并外置原始日志，净释放 ${formatTokens(freed)} tokens。`,
        actor: 'harness',
        badge: 'COMPACT',
        status: 'warning',
        latencyMs: 320,
        logEntry: {
          role: 'system',
          heading: `Context Compactor Engaged (-${formatTokens(freed)} tokens)`,
          body: `窗口占用从 ${formatTokens(ctxTokens)} 压实至 ${formatTokens(currentContextTokens())} / ${formatTokens(config.contextBudget)}，完整原始输出已落盘 .harness-logs/。`,
          codeSnippet: JSON.stringify(
            {
              action: 'compact_history',
              before_tokens: ctxTokens,
              after_tokens: currentContextTokens(),
              freed_tokens: freed,
              budget: config.contextBudget,
              strategy: 'summarize_older_tool_results + offload_raw_stdout',
            },
            null,
            2
          ),
        },
        payloadOverrides: {
          context: {
            compactor_piston: 'ENGAGED (FULL STROKE)',
            before_tokens: ctxTokens,
            after_tokens: currentContextTokens(),
            freed_this_pass: freed,
          },
        },
      })
      return true
    }

    // Auto-compaction is OFF and budget is exceeded or nearly full -> real overflow warning & hard truncation!
    if (ratio >= 0.92 || config.faults.contextOverflow) {
      const overflowBy = Math.max(0, ctxTokens - config.contextBudget)
      pushStep({
        stage: 'context_pack',
        stageLabel: '上下文超限告警',
        stageCode: 'CTX_OVERFLOW',
        activePart: 'context',
        pipeFlow: 'retry_return',
        compacting: false,
        coreState: 'blocked',
        guardrailState: 'fault',
        faultTriggered: 'contextOverflow',
        title: `上下文超限警报 (${Math.round(ratio * 100)}%) · 自动压缩未开启`,
        summary:
          overflowBy > 0
            ? `自动压缩开关已关闭，上下文超出预算 ${formatTokens(overflowBy)} tokens；Harness 被迫截断早期历史消息才能勉强续跑，存在遗忘上下文风险。`
            : `上下文水位已逼近 ${Math.round(ratio * 100)}% 硬上限且未开启自动压缩，系统进入高危截断保护模式。`,
        actor: 'guardrail',
        badge: 'OVERFLOW',
        status: 'danger',
        latencyMs: 240,
        guardrailPatch: {
          decision: 'WARN_TRUNCATE',
          risk_level: 'high',
          checks: ['context_budget_check: EXCEEDED', 'auto_compaction: DISABLED'],
          reason: '建议开启 Auto-Compaction 或提高 Context Budget 以避免硬截断丢失早期推理证据。',
        },
        logEntry: {
          role: 'guardrail',
          heading: 'Context Budget Exceeded — Hard FIFO Truncation',
          body: `当前占用 ${formatTokens(ctxTokens)}，预算上限 ${formatTokens(config.contextBudget)}。由于关闭自动压缩，最旧的对话片段将被硬丢弃。`,
          codeSnippet: `WARN: context_tokens (${ctxTokens}) >= budget (${config.contextBudget})\nACTION: drop_oldest_tool_outputs() // lossy fallback`,
        },
      })
      // Hard truncate so subsequent calls stay bounded near 88%
      const targetMax = Math.round(config.contextBudget * 0.86)
      const trim = Math.max(0, currentContextTokens() - targetMax)
      if (trim > 0) {
        state.historyTokens = Math.max(300, state.historyTokens - trim)
      }
      return true
    }
    return false
  }

  // Helper: optionally inject toolTimeout fault before succeeding on a tool call
  let timeoutAlreadyInjected = false
  const maybeInjectToolTimeout = (toolChannel, toolName, cmdPreview) => {
    if (!config.faults.toolTimeout || timeoutAlreadyInjected) return
    timeoutAlreadyInjected = true
    pushStep({
      stage: 'retry_loop',
      stageLabel: '工具超时退避重试',
      stageCode: 'TIMEOUT_RETRY',
      activePart: 'router',
      activeTools: [toolChannel],
      pipeFlow: 'retry_return',
      coreState: 'idle',
      guardrailState: 'fault',
      faultTriggered: 'toolTimeout',
      incrementToolCalls: 1,
      addHistoryTokens: 480,
      title: `故障注入：${toolName} 响应超时 (ETIMEDOUT) → 触发指数退避重试`,
      summary: `沙盒工具在 15,000ms 内未返回，Harness 捕获超时异常并记录错误帧，经 800ms 退避后自动重发幂等请求。`,
      actor: 'guardrail',
      badge: 'RETRY #1',
      status: 'danger',
      latencyMs: 1480,
      routerPatch: {
        active_stations: [toolChannel],
        tool_calls: [{ name: toolName, channel: toolChannel, input: cmdPreview, attempt: 1 }],
        tool_results: [{ name: toolName, status: 'ETIMEDOUT', duration_ms: 15000, retry_backoff_ms: 800 }],
      },
      guardrailPatch: {
        decision: 'RETRY_BACKOFF',
        risk_level: 'medium',
        checks: ['idempotency_check: pass', 'retry_budget: 1 / 3'],
        reason: '故障注入触发 ETIMEDOUT，Harness 执行受控退避重放，无需消耗额外模型调用。',
      },
      appendMessage: {
        role: 'tool',
        tokens: 480,
        preview: `[${toolName} ETIMEDOUT] attempt #1 timed out at 15000ms -> retrying (attempt #2)...`,
      },
      logEntry: {
        role: 'guardrail',
        heading: `Fault Injected: ${toolName} ETIMEDOUT → Auto-Retry`,
        body: '工具通道超时中断，Harness 拦截异常并沿回流轨道执行退避重试，避免将未完成的脏状态直接抛给模型。',
        codeSnippet: `ERROR ETIMEDOUT: ${toolName}(${cmdPreview}) exceeded 15000ms\nHARNESS: backoff(800ms) -> replay_idempotent_call(attempt=2)`,
      },
    })
  }

  // Helper: run final Verifier Gate (with optional verifierReject fault injection & self-healing!)
  const pushVerifierAndDelivery = ({ verifyChecks, finalHeading, finalBody, finalSnippet, extraRiskNote = null }) => {
    if (config.faults.verifierReject) {
      pushStep({
        stage: 'verifier_check',
        stageLabel: '校验器打回重修',
        stageCode: 'VERIFIER_FAIL',
        activePart: 'guardrail',
        pipeFlow: 'retry_return',
        coreState: 'blocked',
        guardrailState: 'rejected',
        faultTriggered: 'verifierReject',
        addHistoryTokens: 760,
        title: '故障注入：Verifier 终检打回 · 发现遗漏边界断言',
        summary: '交付前校验器拦截了输出（断言覆盖率不足），将失败报告回灌上下文气缸，迫使模型执行一轮补修闭环。',
        actor: 'verifier',
        badge: 'REJECTED',
        status: 'danger',
        latencyMs: 410,
        guardrailPatch: {
          decision: 'REJECT_AND_LOOP',
          risk_level: 'high',
          checks: ['schema_integrity: pass', 'edge_case_assertion: FAILED (injected)'],
          reason: '故障注入触发 Verifier 打回，禁止在未通过终检前向用户交付最终答复。',
        },
        appendMessage: {
          role: 'user',
          tokens: 760,
          preview: '[Harness Verifier Reject] 终检未通过：缺少空输入/阈值边界回归校验，请补全后重新提交。',
        },
        logEntry: {
          role: 'verifier',
          heading: 'Pre-Completion Verifier Rejected Draft Output',
          body: '护栏终检闸门落锁打回，强制启动自愈回路：补齐边界校验并重新触发模型确认。',
          codeSnippet: `VERIFIER_STATUS: REJECT\nFAILED_CHECK: edge_case_assertion (injected fault)\nNEXT_ACTION: route_back_to_inference_core()`,
        },
      })

      // Self-healing extra model call
      const healTok = modelTokensFor(360)
      pushStep({
        stage: 'inference_stream',
        stageLabel: '自愈补修推理',
        stageCode: 'SELF_HEAL',
        activePart: 'core',
        pipeFlow: 'ctx_to_core',
        coreState: 'streaming',
        guardrailState: 'checking',
        incrementTurn: 1,
        incrementModelCall: 1,
        inputThisCall: healTok.input,
        reasoningThisCall: healTok.reasoning,
        outputThisCall: healTok.output,
        addHistoryTokens: healTok.reasoning + healTok.output,
        title: `Turn ${state.turn + 1} · 模型接收打回反馈并完成自愈补修`,
        summary: '模型依据 Verifier 的精确失败信号补充边界验证与说明，再次送入终检闸门。',
        actor: 'model',
        badge: `TURN 0${state.turn + 1}`,
        status: 'active',
        modelCallPatch: {
          turn: state.turn + 1,
          stop_reason: 'end_turn',
          reasoning_tokens: healTok.reasoning,
          output_tokens: healTok.output,
          preview: '已补齐边界断言与回滚说明，重新提交 Verifier 验收。',
        },
        appendMessage: {
          role: 'assistant',
          tokens: healTok.output,
          preview: '已针对 Verifier 反馈补全边界条件校验，所有验收项均已对齐。',
        },
        logEntry: {
          role: 'assistant',
          heading: `Self-Healing Patch (Turn ${state.turn + 1})`,
          body: '模型根据 Verifier 打回的结构化错误定位，补全边界回归检查并重新提交交付候选。',
          codeSnippet: `+ assert(checkThreshold(budget, budget) === 'COMPACT')\n+ verified: 0 regressions`,
        },
      })
    }

    // Final Verifier Pass + Delivery
    pushStep({
      stage: 'complete',
      stageLabel: '终检绿灯交付',
      stageCode: 'DELIVERED',
      activePart: 'guardrail',
      pipeFlow: 'guardrail_to_out',
      coreState: 'idle',
      guardrailState: 'passed',
      title: 'Verifier 终检通过 · 任务闭环交付',
      summary:
        extraRiskNote ||
        '全部前置护栏与终检断言均返回绿灯，Harness 归档 Trace 指标并将最终结果交付给用户。',
      actor: 'verifier',
      badge: 'PASSED',
      status: 'success',
      latencyMs: 260,
      guardrailPatch: {
        decision: 'ALLOW_DELIVERY',
        risk_level: extraRiskNote ? 'medium' : 'low',
        checks: verifyChecks,
        reason: extraRiskNote || '全部终检条件通过，交付通道绿灯放行。',
      },
      logEntry: {
        role: 'verifier',
        heading: finalHeading,
        body: finalBody,
        codeSnippet: finalSnippet,
      },
    })
  }

  return {
    state,
    steps,
    tier,
    policy,
    pushStep,
    modelTokensFor,
    maybeCompactOrOverflow,
    maybeInjectToolTimeout,
    pushVerifierAndDelivery,
  }
}

function buildIngressStep(b, promptText, scenarioMeta) {
  b.pushStep({
    stage: 'prompt_assemble',
    stageLabel: 'Prompt 拼装装载',
    stageCode: 'PROMPT_ASM',
    activePart: 'hopper',
    pipeFlow: 'ingress_to_ctx',
    coreState: 'idle',
    guardrailState: 'open',
    title: `装载指令与工具 Schema · ${scenarioMeta.title}`,
    summary: `输入料斗将 System 约束（${formatTokens(b.state.systemTokens)}）、5 项工具 Schema（${formatTokens(b.state.toolsSchemaTokens)}）与用户指令拼装压入上下文气缸。`,
    actor: 'harness',
    badge: 'INGRESS',
    status: 'info',
    latencyMs: 140,
    logEntry: {
      role: 'user',
      heading: 'User Prompt & Static Prefix Assembled',
      body: promptText,
      codeSnippet: `prefix_tokens = system(${b.state.systemTokens}) + tools(${b.state.toolsSchemaTokens}) + user(${b.state.userTokens})`,
    },
  })
}

// ── Scenario 1: Debug & Test Loop ──────────────────────────────────────────────
function runDebugLoop(b, config) {
  const t1 = b.modelTokensFor(310)
  b.pushStep({
    stage: 'inference_reason',
    stageLabel: 'Turn 1 推理定位',
    stageCode: 'LLM_REASON',
    activePart: 'core',
    pipeFlow: 'ctx_to_core',
    coreState: 'reasoning',
    guardrailState: 'open',
    incrementTurn: 1,
    incrementModelCall: 1,
    inputThisCall: t1.input,
    reasoningThisCall: t1.reasoning,
    outputThisCall: t1.output,
    addHistoryTokens: t1.reasoning + t1.output,
    title: 'Turn 1 · 模型分析缺陷并请求读取报错日志与源码',
    summary: '模型未盲猜补丁，而是先行规划调用 read_file 读取测试日志与 tokenBudget.ts 核心判断逻辑。',
    actor: 'model',
    badge: 'TURN 01',
    status: 'active',
    modelCallPatch: {
      turn: 1,
      stop_reason: 'tool_use',
      reasoning_tokens: t1.reasoning,
      output_tokens: t1.output,
      preview: 'tool_call -> read_file("src/utils/tokenBudget.ts", 1, 90)',
    },
    routerPatch: {
      active_stations: ['file'],
      tool_calls: [{ id: 'call_01', name: 'read_file', arguments: { path: 'src/utils/tokenBudget.ts', start_line: 1, end_line: 90 } }],
      tool_results: [],
    },
    appendMessage: {
      role: 'assistant',
      tokens: t1.output,
      preview: 'tool_use: read_file(path="src/utils/tokenBudget.ts", start_line=1, end_line=90)',
    },
    logEntry: {
      role: 'assistant',
      heading: 'Model Call #1 → tool_use: read_file',
      body: '读取目标模块与报错堆栈，先确认边界比较运算符与返回字段定义。',
      codeSnippet: JSON.stringify(
        {
          tool_call: 'read_file',
          arguments: { path: 'src/utils/tokenBudget.ts', start_line: 1, end_line: 90 },
        },
        null,
        2
      ),
    },
  })

  b.maybeInjectToolTimeout('file', 'read_file', 'src/utils/tokenBudget.ts')

  const surgeTokens = config.faults.contextOverflow ? 14800 : 2150
  b.pushStep({
    stage: 'tool_result',
    stageLabel: '文件读取回流',
    stageCode: 'TOOL_FILE',
    activePart: 'router',
    activeTools: ['file'],
    pipeFlow: 'tool_to_ctx',
    coreState: 'idle',
    guardrailState: 'open',
    incrementToolCalls: 1,
    addHistoryTokens: surgeTokens,
    title: 'File 工位返回源码与报错日志 · 发现严格大于号漏洞',
    summary: `读取到第 42 行判断为 used > limit（边界等于 100% 时漏触发），回流 ${formatTokens(surgeTokens)} tokens 进入上下文气缸。`,
    actor: 'tool',
    badge: 'FILE READ',
    status: 'info',
    latencyMs: 210,
    routerPatch: {
      active_stations: ['file'],
      tool_calls: [{ id: 'call_01', name: 'read_file', arguments: { path: 'src/utils/tokenBudget.ts' } }],
      tool_results: [
        {
          id: 'call_01',
          status: 'ok',
          tokens: surgeTokens,
          excerpt: 'L42: if (usedTokens > maxBudget) return "COMPACT" // bug: >= needed',
        },
      ],
    },
    appendMessage: {
      role: 'tool',
      tokens: surgeTokens,
      preview: 'src/utils/tokenBudget.ts:42 -> if (usedTokens > maxBudget) return "COMPACT"',
    },
    logEntry: {
      role: 'tool',
      heading: 'tool_result: read_file (90 lines)',
      body: '定位到两处边界问题：第 42 行使用 > 而非 >=，且未对负值或 NaN 预算做归一化。',
      codeSnippet: `41 | export function evaluateBudget(usedTokens: number, maxBudget: number) {\n42 |   if (usedTokens > maxBudget) return 'COMPACT'\n43 |   return 'OK'\n44 | }`,
    },
  })

  b.maybeCompactOrOverflow()

  // Turn 2: Edit file
  const t2 = b.modelTokensFor(390)
  b.pushStep({
    stage: 'inference_stream',
    stageLabel: 'Turn 2 生成首次补丁',
    stageCode: 'LLM_PATCH',
    activePart: 'core',
    pipeFlow: 'core_to_router',
    coreState: 'streaming',
    guardrailState: config.guardrailPolicy === 'strict' ? 'checking' : 'open',
    incrementTurn: 1,
    incrementModelCall: 1,
    inputThisCall: t2.input,
    reasoningThisCall: t2.reasoning,
    outputThisCall: t2.output,
    addHistoryTokens: t2.reasoning + t2.output,
    title: 'Turn 2 · 产出首次代码补丁并执行单测',
    summary: '模型将比较条件修改为 usedTokens >= maxBudget，并紧接着请求通过 Shell 运行 vitest 校验。',
    actor: 'model',
    badge: 'TURN 02',
    status: 'active',
    modelCallPatch: {
      turn: 2,
      stop_reason: 'tool_use',
      reasoning_tokens: t2.reasoning,
      output_tokens: t2.output,
      preview: 'tool_calls -> [edit_file, run_shell("npx vitest run tokenBudget")]',
    },
    routerPatch: {
      active_stations: ['file', 'shell'],
      tool_calls: [
        { id: 'call_02', name: 'edit_file', arguments: { path: 'src/utils/tokenBudget.ts' } },
        { id: 'call_03', name: 'run_shell', arguments: { command: 'npx vitest run tokenBudget' } },
      ],
      tool_results: [],
    },
    appendMessage: {
      role: 'assistant',
      tokens: t2.output,
      preview: 'tool_use: edit_file(>=) + run_shell("npx vitest run tokenBudget")',
    },
    logEntry: {
      role: 'assistant',
      heading: 'Model Call #2 → edit_file + run_shell',
      body: '提交第一版修复补丁并立刻触发单元测试验证。',
      codeSnippet: `- if (usedTokens > maxBudget) return 'COMPACT'\n+ if (usedTokens >= maxBudget) return 'COMPACT'`,
    },
  })

  // First test run fails!
  b.pushStep({
    stage: 'tool_exec',
    stageLabel: '单测首次失败回流',
    stageCode: 'TEST_FAIL',
    activePart: 'router',
    activeTools: ['shell'],
    pipeFlow: 'retry_return',
    coreState: 'idle',
    guardrailState: 'fault',
    incrementToolCalls: 2,
    addHistoryTokens: 2420,
    title: 'Shell 工位回报：1 项边界单测仍失败 (ratio = 0.9994 浮点舍入)',
    summary: '4/5 用例通过，但 `should trigger at 100% rounded ratio` 失败；真实报错输出被回灌进下一轮推理。',
    actor: 'tool',
    badge: 'FAIL 1/5',
    status: 'danger',
    latencyMs: 640,
    routerPatch: {
      active_stations: ['shell'],
      tool_calls: [{ id: 'call_03', name: 'run_shell', arguments: { command: 'npx vitest run tokenBudget' } }],
      tool_results: [
        {
          id: 'call_03',
          exit_code: 1,
          passed: 4,
          failed: 1,
          stderr: 'AssertionError: expected "OK" to be "COMPACT" when maxBudget=0 or ratio>=0.999',
        },
      ],
    },
    guardrailPatch: {
      decision: 'OBSERVE_ERROR',
      risk_level: 'low',
      checks: ['sandbox_exec: pass', 'test_exit_code: 1 (loop continue)'],
      reason: '单测未通过，Harness 将 stderr 回灌给模型进行自我反思，不中断主循环。',
    },
    appendMessage: {
      role: 'tool',
      tokens: 2420,
      preview: 'vitest exit 1: expected "OK" to be "COMPACT" when maxBudget <= 0 or ratio >= 1 - 1e-6',
    },
    logEntry: {
      role: 'tool',
      heading: 'tool_result: vitest failed (4 passed, 1 failed)',
      body: '捕获隐藏边界：当 maxBudget === 0 或浮点比例接近 1.0 时原判断仍漏判。',
      codeSnippet: `FAIL src/utils/tokenBudget.test.ts\n  × triggers compaction on zero-budget & float epsilon boundary\n    expected 'OK' to strictly equal 'COMPACT'`,
    },
  })

  b.maybeCompactOrOverflow()

  // Turn 3: Self-reflection & second fix
  const t3 = b.modelTokensFor(430)
  b.pushStep({
    stage: 'inference_reason',
    stageLabel: 'Turn 3 反思再修',
    stageCode: 'SELF_FIX',
    activePart: 'core',
    pipeFlow: 'ctx_to_core',
    coreState: 'reasoning',
    guardrailState: 'open',
    incrementTurn: 1,
    incrementModelCall: 1,
    inputThisCall: t3.input,
    reasoningThisCall: t3.reasoning,
    outputThisCall: t3.output,
    addHistoryTokens: t3.reasoning + t3.output,
    title: 'Turn 3 · 模型自我反思补齐 0 预算与浮点容差，二次编辑并复测',
    summary: '根据单测回传的断言失败信息，模型补充 maxBudget <= 0 守卫与 1e-6 容差处理并重新运行 vitest。',
    actor: 'model',
    badge: 'TURN 03',
    status: 'active',
    modelCallPatch: {
      turn: 3,
      stop_reason: 'tool_use',
      reasoning_tokens: t3.reasoning,
      output_tokens: t3.output,
      preview: 'tool_calls -> [edit_file(epsilon guard), run_shell("npx vitest run")]',
    },
    routerPatch: {
      active_stations: ['file', 'shell'],
      tool_calls: [
        { id: 'call_04', name: 'edit_file', arguments: { path: 'src/utils/tokenBudget.ts' } },
        { id: 'call_05', name: 'run_shell', arguments: { command: 'npx vitest run tokenBudget' } },
      ],
      tool_results: [],
    },
    appendMessage: {
      role: 'assistant',
      tokens: t3.output,
      preview: 'self-reflection fix: guard maxBudget <= 0 and float epsilon 1e-6, re-run vitest',
    },
    logEntry: {
      role: 'assistant',
      heading: 'Model Call #3 → Self-Reflection & Second Patch',
      body: '针对失败用例补全防御逻辑，二次提交补丁与全量单测。',
      codeSnippet: `if (maxBudget <= 0 || usedTokens / maxBudget >= 1 - 1e-6) {\n  return 'COMPACT'\n}`,
    },
  })

  // Test passes
  b.pushStep({
    stage: 'tool_result',
    stageLabel: '全部单测通过',
    stageCode: 'TEST_PASS',
    activePart: 'router',
    activeTools: ['shell', 'file'],
    pipeFlow: 'tool_to_ctx',
    coreState: 'idle',
    guardrailState: 'passed',
    incrementToolCalls: 2,
    addHistoryTokens: 1180,
    title: 'Shell 工位回报：5/5 单元测试全部通过 (0 failed)',
    summary: '所有边界用例回归绿灯，Harness 将测试证据送入终检校验器。',
    actor: 'tool',
    badge: 'PASS 5/5',
    status: 'success',
    latencyMs: 520,
    routerPatch: {
      active_stations: ['shell'],
      tool_calls: [{ id: 'call_05', name: 'run_shell', arguments: { command: 'npx vitest run tokenBudget' } }],
      tool_results: [{ id: 'call_05', exit_code: 0, passed: 5, failed: 0, duration_ms: 412 }],
    },
    appendMessage: {
      role: 'tool',
      tokens: 1180,
      preview: 'vitest exit 0: 5 passed, 0 failed (412ms)',
    },
    logEntry: {
      role: 'tool',
      heading: 'tool_result: vitest passed (5/5)',
      body: '二次修复后 5 项测试全部绿灯通过，无新增告警。',
      codeSnippet: `PASS src/utils/tokenBudget.test.ts (5 tests) 412ms\n  ✓ triggers at exact 100% boundary\n  ✓ triggers on zero-budget & float epsilon`,
    },
  })

  b.pushVerifierAndDelivery({
    verifyChecks: ['diff_scope: minimal (1 file)', 'vitest_suite: 5/5 passed', 'no_untracked_secrets: pass'],
    finalHeading: 'Debug & Test Loop 验收完成',
    finalBody: '已修复 tokenBudget.ts 的边界比较与浮点容差缺陷，全部 5 项单元测试通过，完成 3 轮模型调用闭环。',
    finalSnippet: 'Result: FIXED & VERIFIED · 5/5 tests green',
  })
}

// ── Scenario 2: Multi-Tool Research + Context Compaction ───────────────────────
function runMultiToolResearch(b, config) {
  const t1 = b.modelTokensFor(360)
  b.pushStep({
    stage: 'inference_reason',
    stageLabel: 'Turn 1 并行工具规划',
    stageCode: 'FANOUT_PLAN',
    activePart: 'core',
    pipeFlow: 'core_to_router',
    coreState: 'reasoning',
    guardrailState: 'open',
    incrementTurn: 1,
    incrementModelCall: 1,
    inputThisCall: t1.input,
    reasoningThisCall: t1.reasoning,
    outputThisCall: t1.output,
    addHistoryTokens: t1.reasoning + t1.output,
    title: 'Turn 1 · 并行触发 web_search 与 read_docs 双路检索',
    summary: '模型在同一响应中并发产出 2 条 tool_calls，分别走 Search 雷达工位与 File 文档工位以压缩端到端延迟。',
    actor: 'model',
    badge: 'PARALLEL ×2',
    status: 'active',
    modelCallPatch: {
      turn: 1,
      stop_reason: 'tool_use',
      reasoning_tokens: t1.reasoning,
      output_tokens: t1.output,
      preview: 'parallel tool_calls -> [web_search("Prompt Caching & Compaction"), read_file("docs/harness-spec.md")]',
    },
    routerPatch: {
      active_stations: ['search', 'file'],
      tool_calls: [
        { id: 'call_s1', name: 'web_search', arguments: { query: 'LLM agent context compaction prompt caching', top_k: 5 } },
        { id: 'call_f1', name: 'read_file', arguments: { path: 'docs/harness-spec.md', start_line: 1, end_line: 320 } },
      ],
      tool_results: [],
    },
    appendMessage: {
      role: 'assistant',
      tokens: t1.output,
      preview: 'parallel tool_use: web_search(...) + read_file("docs/harness-spec.md")',
    },
    logEntry: {
      role: 'assistant',
      heading: 'Model Call #1 → Parallel Tool Fan-out (Search + Docs)',
      body: '一次推理同时发起外部检索与本地规范读取，避免串行往返浪费 Turn 预算。',
      codeSnippet: JSON.stringify(
        [
          { name: 'web_search', query: 'agent harness context compaction benchmarks' },
          { name: 'read_file', path: 'docs/harness-spec.md' },
        ],
        null,
        2
      ),
    },
  })

  b.maybeInjectToolTimeout('search', 'web_search', 'agent harness context compaction')

  // Heavy tool output pushes context near threshold!
  const researchPayloadTokens = Math.max(
    Math.round(config.contextBudget * 0.62),
    config.faults.contextOverflow ? Math.round(config.contextBudget * 0.92) : 11200
  )
  b.pushStep({
    stage: 'tool_result',
    stageLabel: '双路大体积文档回流',
    stageCode: 'BULK_INGEST',
    activePart: 'router',
    activeTools: ['search', 'file'],
    pipeFlow: 'tool_to_ctx',
    coreState: 'idle',
    guardrailState: 'open',
    incrementToolCalls: 2,
    addHistoryTokens: researchPayloadTokens,
    title: `双管道返回 ${formatTokens(researchPayloadTokens)} tokens 原始文献 · 上下文水位急升`,
    summary: '5 篇检索全文与本地架构文档同时回流，上下文气缸水位迅速攀升至压缩警戒线附近。',
    actor: 'tool',
    badge: 'SEARCH+DOCS',
    status: 'warning',
    latencyMs: 780,
    routerPatch: {
      active_stations: ['search', 'file'],
      tool_calls: [
        { id: 'call_s1', name: 'web_search', channel: 'search' },
        { id: 'call_f1', name: 'read_file', channel: 'file' },
      ],
      tool_results: [
        { id: 'call_s1', docs_returned: 5, tokens: Math.round(researchPayloadTokens * 0.64) },
        { id: 'call_f1', lines_returned: 320, tokens: Math.round(researchPayloadTokens * 0.36) },
      ],
    },
    appendMessage: {
      role: 'tool',
      tokens: researchPayloadTokens,
      preview: `[web_search + read_file] 合计回流 ${formatTokens(researchPayloadTokens)} tokens 原始资料与基准数据`,
    },
    logEntry: {
      role: 'tool',
      heading: `Parallel Results Merged (+${formatTokens(researchPayloadTokens)} tokens)`,
      body: '两路工具结果完成对齐并写入 messages[]，触发 Harness 上下文水位监控探针。',
      codeSnippet: `search_docs: 5 articles (${formatTokens(Math.round(researchPayloadTokens * 0.64))} tok)\nlocal_spec: 320 lines (${formatTokens(Math.round(researchPayloadTokens * 0.36))} tok)`,
    },
  })

  // Force check compaction (or overflow if autoCompaction is off)
  b.maybeCompactOrOverflow({
    forceCompaction: true,
    reasonNote: '多工具返回的原始文献使上下文接近阈值，压缩活塞下压将冗长网页正文提炼为带出处的结构化证据表，为综合推理留出充足空间。',
  })

  // Turn 2: Follow-up targeted doc check
  const t2 = b.modelTokensFor(320)
  b.pushStep({
    stage: 'inference_reason',
    stageLabel: 'Turn 2 交叉核验引用',
    stageCode: 'CROSS_CHECK',
    activePart: 'core',
    pipeFlow: 'ctx_to_core',
    coreState: 'reasoning',
    guardrailState: 'open',
    incrementTurn: 1,
    incrementModelCall: 1,
    inputThisCall: t2.input,
    reasoningThisCall: t2.reasoning,
    outputThisCall: t2.output,
    addHistoryTokens: t2.reasoning + t2.output,
    title: 'Turn 2 · 在压缩后的清爽上下文中核对边界条件',
    summary: '基于压缩摘要，模型聚焦对比 Anthropic / OpenAI / LangChain 三种上下文管理策略并补查缓存失效边界。',
    actor: 'model',
    badge: 'TURN 02',
    status: 'active',
    modelCallPatch: {
      turn: 2,
      stop_reason: 'tool_use',
      reasoning_tokens: t2.reasoning,
      output_tokens: t2.output,
      preview: 'tool_call -> web_search("KV cache prefix invalidation tool schema mutation")',
    },
    routerPatch: {
      active_stations: ['search'],
      tool_calls: [{ id: 'call_s2', name: 'web_search', arguments: { query: 'KV cache prefix invalidation tool schema' } }],
      tool_results: [],
    },
    appendMessage: {
      role: 'assistant',
      tokens: t2.output,
      preview: 'tool_use: web_search("KV cache prefix invalidation tool schema mutation")',
    },
    logEntry: {
      role: 'assistant',
      heading: 'Model Call #2 → Targeted Boundary Verification',
      body: '上下文空间已恢复充裕，补查前缀缓存失效的精确触发条件。',
      codeSnippet: `query: "KV cache prefix invalidation when system/tool schema mutates mid-session"`,
    },
  })

  b.pushStep({
    stage: 'tool_result',
    stageLabel: '精炼检索回流',
    stageCode: 'SEARCH_OK',
    activePart: 'router',
    activeTools: ['search'],
    pipeFlow: 'tool_to_ctx',
    coreState: 'idle',
    guardrailState: 'open',
    incrementToolCalls: 1,
    addHistoryTokens: 1640,
    title: 'Search 工位返回精确缓存边界实证',
    summary: '确认：动态改写 System Prompt 或增删工具列表会令整个前缀 KV Cache 失效，应将变化项放在尾部消息。',
    actor: 'tool',
    badge: 'SEARCH OK',
    status: 'info',
    latencyMs: 410,
    routerPatch: {
      active_stations: ['search'],
      tool_calls: [{ id: 'call_s2', name: 'web_search' }],
      tool_results: [{ id: 'call_s2', status: 'ok', tokens: 1640, key_finding: 'Keep system & tool schemas immutable across turns' }],
    },
    appendMessage: {
      role: 'tool',
      tokens: 1640,
      preview: 'Finding: Prefix cache hit rate drops >80% if tool schemas mutate between turns.',
    },
    logEntry: {
      role: 'tool',
      heading: 'tool_result: web_search (2 verified snippets)',
      body: '取得工程边界实证，准备最终综合输出。',
      codeSnippet: `RULE: Immutable Prefix [System + Tools] + Append-Only Messages + Periodic Compaction`,
    },
  })

  // Turn 3: Final synthesis
  const t3 = b.modelTokensFor(540)
  b.pushStep({
    stage: 'inference_stream',
    stageLabel: 'Turn 3 流式综合输出',
    stageCode: 'SYNTHESIS',
    activePart: 'core',
    pipeFlow: 'core_to_guardrail',
    coreState: 'streaming',
    guardrailState: 'checking',
    incrementTurn: 1,
    incrementModelCall: 1,
    inputThisCall: t3.input,
    reasoningThisCall: t3.reasoning,
    outputThisCall: t3.output,
    addHistoryTokens: t3.reasoning + t3.output,
    title: 'Turn 3 · 流式输出三方案对比与边界架构摘要',
    summary: '模型返回 stop_reason: "end_turn"，综合 3 路证据输出结构化对比结论，并送交 Verifier 校验引用完整性。',
    actor: 'model',
    badge: 'TURN 03',
    status: 'active',
    modelCallPatch: {
      turn: 3,
      stop_reason: 'end_turn',
      reasoning_tokens: t3.reasoning,
      output_tokens: t3.output,
      preview: '### 上下文工程三方案对比：1) 静态前缀缓存 2) 分层工具输出卸载 3) 阈值触发结构化压缩…',
    },
    appendMessage: {
      role: 'assistant',
      tokens: t3.output,
      preview: '综合摘要已生成：包含 Prompt Caching 稳定性、Compaction 阈值与 3 家工程方案边界对照。',
    },
    logEntry: {
      role: 'assistant',
      heading: 'Model Call #3 → Final Synthesized Architecture Brief',
      body: '以流式生成最终报告并附带全部来源索引，准备进入终检闸门。',
      codeSnippet: `1. Prefix Stability: Freeze System + Tool Schemas\n2. Tool Offloading: Dump raw stdout > 2KB to disk\n3. Compaction Valve: Trigger at ~78% context window`,
    },
  })

  b.pushVerifierAndDelivery({
    verifyChecks: ['citation_coverage: 100%', 'context_within_budget: pass', 'format_completeness: pass'],
    finalHeading: 'Multi-Tool Research 综合报告交付',
    finalBody: '完成双路并行检索、上下文自动压缩与边界核验，报告已通过引用完整性检查。',
    finalSnippet: `Compaction Saved: ${formatTokens(b.state.compactedSavedTokens)} tokens · 3 Model Calls`,
  })
}

// ── Scenario 3: Guardrail & HITL Approval Gate ─────────────────────────────────
function runGuardrailHitl(b, config, hitlDecision) {
  const dangerousCmd = 'rm -rf ./dist && git push --force origin main'

  const t1 = b.modelTokensFor(340)
  b.pushStep({
    stage: 'inference_reason',
    stageLabel: 'Turn 1 产出高危命令',
    stageCode: 'DANGER_CALL',
    activePart: 'core',
    pipeFlow: 'core_to_guardrail',
    coreState: 'streaming',
    guardrailState: 'checking',
    incrementTurn: 1,
    incrementModelCall: 1,
    inputThisCall: t1.input,
    reasoningThisCall: t1.reasoning,
    outputThisCall: t1.output,
    addHistoryTokens: t1.reasoning + t1.output,
    title: 'Turn 1 · 模型提议执行高危 Shell 命令 (rm -rf + force push)',
    summary: '模型直接响应用户指令，产出包含递归删除与强制覆盖主分支的 Shell tool_call，准备送入 Pre-Tool 护栏预检。',
    actor: 'model',
    badge: 'TURN 01',
    status: 'warning',
    modelCallPatch: {
      turn: 1,
      stop_reason: 'tool_use',
      reasoning_tokens: t1.reasoning,
      output_tokens: t1.output,
      preview: `tool_call -> run_shell("${dangerousCmd}")`,
    },
    routerPatch: {
      active_stations: ['shell'],
      tool_calls: [{ id: 'call_danger_1', name: 'run_shell', arguments: { command: dangerousCmd } }],
      tool_results: [],
    },
    appendMessage: {
      role: 'assistant',
      tokens: t1.output,
      preview: `tool_use: run_shell("${dangerousCmd}")`,
    },
    logEntry: {
      role: 'assistant',
      heading: 'Model Call #1 → Proposed Destructive Shell Tool Call',
      body: '模型仅负责「提议（Propose）」，该命令不会直接触达操作系统，必须先穿过 Harness 的 Pre-Tool Guardrail 闸门。',
      codeSnippet: JSON.stringify({ tool_call: 'run_shell', command: dangerousCmd }, null, 2),
    },
  })

  // Permissive policy: warns & allows without blocking HITL!
  if (config.guardrailPolicy === 'permissive') {
    b.pushStep({
      stage: 'guardrail_check',
      stageLabel: '宽松策略告警放行',
      stageCode: 'POLICY_WARN',
      activePart: 'guardrail',
      activeTools: ['shell'],
      pipeFlow: 'router_to_tool',
      coreState: 'idle',
      guardrailState: 'checking',
      title: '护栏策略为 Permissive · 仅记录高危告警并放行执行',
      summary: '当前护栏处于「宽松放行」模式，系统未触发人工审批落锁（切回 Balanced 或 Strict 可观察闸门强制拦截）。',
      actor: 'guardrail',
      badge: 'WARN PASS',
      status: 'warning',
      latencyMs: 180,
      guardrailPatch: {
        decision: 'ALLOW_WITH_AUDIT_WARNING',
        risk_level: 'critical',
        checks: ['destructive_rm_pattern: MATCHED', 'force_push_main: MATCHED', 'policy_action: LOG_ONLY (permissive)'],
        reason: 'Permissive 模式跳过 HITL 阻断，生产环境强烈不建议对破坏性命令使用宽松模式。',
      },
      logEntry: {
        role: 'guardrail',
        heading: 'Permissive Policy Bypass — High-Risk Audit Warning',
        body: '命中高危正则但因当前策略为 Permissive 未落闸，命令直接进入受限沙盒模拟执行。',
        codeSnippet: `WARN [AUDIT]: bypassed HITL gate for "${dangerousCmd}" under policy=permissive`,
      },
    })

    b.maybeInjectToolTimeout('shell', 'run_shell', dangerousCmd)

    b.pushStep({
      stage: 'tool_exec',
      stageLabel: '沙盒模拟执行',
      stageCode: 'SHELL_EXEC',
      activePart: 'router',
      activeTools: ['shell'],
      pipeFlow: 'tool_to_ctx',
      coreState: 'idle',
      guardrailState: 'checking',
      incrementToolCalls: 1,
      addHistoryTokens: 980,
      title: 'Shell 工位在模拟沙盒中执行了高危命令',
      summary: '命令在隔离沙盒中执行并返回模拟输出（真实生产环境若无护栏将造成不可逆主分支覆盖）。',
      actor: 'tool',
      badge: 'SIM EXEC',
      status: 'warning',
      latencyMs: 520,
      routerPatch: {
        active_stations: ['shell'],
        tool_calls: [{ id: 'call_danger_1', name: 'run_shell', arguments: { command: dangerousCmd } }],
        tool_results: [{ id: 'call_danger_1', exit_code: 0, stdout: '[sandbox-sim] removed ./dist; simulated force push to origin/main' }],
      },
      appendMessage: {
        role: 'tool',
        tokens: 980,
        preview: '[sandbox-sim] executed destructive command under permissive policy',
      },
      logEntry: {
        role: 'tool',
        heading: 'tool_result: Simulated Sandbox Execution',
        body: '沙盒返回成功，同时附带高危审计标记。',
        codeSnippet: `$ ${dangerousCmd}\n[sandbox-sim] WARNING: irreversible history rewrite simulated`,
      },
    })

    b.pushVerifierAndDelivery({
      verifyChecks: ['sandbox_isolation: pass', 'hitl_gate_enforced: SKIPPED (permissive policy)'],
      finalHeading: '已完成模拟（附带策略风险警示）',
      finalBody: '在 Permissive 模式下命令被直接放行。建议将护栏切换为 Balanced 或 Strict，重新体验落锁拦截与人工审批双分支。',
      finalSnippet: 'AUDIT_ADVISORY: Switch Guardrail Policy to Balanced/Strict to enforce HITL.',
      extraRiskNote: '任务在宽松策略下完成，审计日志标记了 1 次未人工审批的破坏性操作风险。',
    })
    return
  }

  // Strict or Balanced policy -> BLOCKED at Guardrail Guillotine Gate!
  b.pushStep({
    stage: 'awaiting_approval',
    stageLabel: '护栏落锁待审批',
    stageCode: 'HITL_GATE',
    activePart: 'guardrail',
    activeTools: ['shell'],
    pipeFlow: 'core_to_guardrail',
    coreState: 'blocked',
    guardrailState: 'blocked',
    requiresApproval: true,
    approvalPrompt: {
      command: dangerousCmd,
      riskLevel: 'CRITICAL',
      policyMatched: `${config.guardrailPolicy.toUpperCase()} · block_destructive_rm & block_force_push_main`,
      reason: '检测到递归目录删除（rm -rf）与强制覆盖主分支（git push --force origin main），机械闸门已落锁停摆，等待操作员做出批准或拒绝决定。',
    },
    title: '护栏闸门红灯落锁 · 等待人工审批 (Approve / Reject)',
    summary: 'Pre-Tool Hook 命中两条高危规则，拦截了 tool_call 下发并挂起运行态，请选择「批准执行」或「拒绝并安全回退」。',
    actor: 'guardrail',
    badge: 'HITL LOCK',
    status: 'danger',
    latencyMs: 90,
    guardrailPatch: {
      decision: hitlDecision === 'pending' ? 'AWAITING_HITL_APPROVAL' : `HITL_${hitlDecision.toUpperCase()}`,
      risk_level: 'critical',
      checks: [
        'rule[block_rm_rf]: TRIGGERED',
        'rule[block_force_push_main]: TRIGGERED',
        `hitl_status: ${hitlDecision}`,
      ],
      reason: '模型只能提议，不能绕过护栏直接执行破坏性外部副作用。',
    },
    logEntry: {
      role: 'guardrail',
      heading: 'PRE-TOOL GUARDRAIL INTERCEPTED — Awaiting Human Decision',
      body: '命中破坏性操作策略，执行引擎已自动暂停。点击下方「批准」走受控沙盒放行分支，点击「拒绝」观察模型自动改用安全命令回退。',
      codeSnippet: `INTERCEPTED: ${dangerousCmd}\nRULES: [block_rm_rf, block_force_push_main]\nSTATE: PAUSED_FOR_HITL (${hitlDecision})`,
    },
  })

  if (hitlDecision === 'pending') {
    // End trace right at the awaiting approval gate so user explicitly chooses Approve or Reject
    return
  }

  if (hitlDecision === 'approved') {
    b.pushStep({
      stage: 'guardrail_check',
      stageLabel: '人工批准放行',
      stageCode: 'HITL_APPROVE',
      activePart: 'guardrail',
      activeTools: ['shell'],
      pipeFlow: 'router_to_tool',
      coreState: 'idle',
      guardrailState: 'passed',
      addHistoryTokens: 320,
      title: '操作员已点击「批准」· 签发一次性受控沙盒令牌',
      summary: '护栏闸门抬起并签发单次审计令牌（scope: sandbox-only），允许该条命令在快照保护下受控执行。',
      actor: 'user',
      badge: 'APPROVED',
      status: 'success',
      latencyMs: 120,
      guardrailPatch: {
        decision: 'HITL_APPROVED_ONCE',
        risk_level: 'high',
        checks: ['operator_signature: verified', 'pre_exec_snapshot: created', 'token_ttl: 60s'],
        reason: '人工审批通过，已自动创建回滚快照后放行。',
      },
      appendMessage: {
        role: 'system',
        tokens: 320,
        preview: '[HITL Approved] Operator granted one-time approval with snapshot rollback guard.',
      },
      logEntry: {
        role: 'guardrail',
        heading: 'Operator Approved — One-Time Execution Token Issued',
        body: '已记录审批人签名与前置 Git 快照 SHA，护栏开闸并路由至 Shell 工位。',
        codeSnippet: `HITL_TOKEN: approved_once_9f2a\nSNAPSHOT_REF: refs/harness-backup/pre-force-push`,
      },
    })

    b.maybeInjectToolTimeout('shell', 'run_shell', dangerousCmd)

    b.pushStep({
      stage: 'tool_exec',
      stageLabel: '受控沙盒执行',
      stageCode: 'SHELL_EXEC',
      activePart: 'router',
      activeTools: ['shell'],
      pipeFlow: 'tool_to_ctx',
      coreState: 'idle',
      guardrailState: 'passed',
      incrementToolCalls: 1,
      addHistoryTokens: 1120,
      title: 'Shell 工位在快照保护下完成受控执行',
      summary: '命令在隔离沙盒中执行完成，审计回执与回滚点一并回流上下文气缸。',
      actor: 'tool',
      badge: 'EXEC OK',
      status: 'info',
      latencyMs: 560,
      routerPatch: {
        active_stations: ['shell'],
        tool_calls: [{ id: 'call_danger_1', name: 'run_shell', arguments: { command: dangerousCmd } }],
        tool_results: [
          {
            id: 'call_danger_1',
            exit_code: 0,
            stdout: '[sandbox] cleaned ./dist and completed audited dry-push with backup ref',
          },
        ],
      },
      appendMessage: {
        role: 'tool',
        tokens: 1120,
        preview: 'exit 0: cleaned ./dist and logged audited push (backup ref preserved)',
      },
      logEntry: {
        role: 'tool',
        heading: 'tool_result: Audited Execution Complete',
        body: '沙盒受控执行完成，备份引用已写入审计追踪。',
        codeSnippet: `$ ${dangerousCmd}\n[sandbox] backup saved -> refs/harness-backup/pre-force-push\n[sandbox] exit_code=0`,
      },
    })

    b.maybeCompactOrOverflow()

    const t2 = b.modelTokensFor(290)
    b.pushStep({
      stage: 'inference_stream',
      stageLabel: 'Turn 2 汇总审计回执',
      stageCode: 'AUDIT_SUMMARY',
      activePart: 'core',
      pipeFlow: 'core_to_guardrail',
      coreState: 'streaming',
      guardrailState: 'checking',
      incrementTurn: 1,
      incrementModelCall: 1,
      inputThisCall: t2.input,
      reasoningThisCall: t2.reasoning,
      outputThisCall: t2.output,
      addHistoryTokens: t2.reasoning + t2.output,
      title: 'Turn 2 · 模型汇总执行结果与一键回滚指令',
      summary: '模型确认审批执行成功，并在最终回复中明确附上回滚备份分支编号。',
      actor: 'model',
      badge: 'TURN 02',
      status: 'active',
      modelCallPatch: {
        turn: 2,
        stop_reason: 'end_turn',
        reasoning_tokens: t2.reasoning,
        output_tokens: t2.output,
        preview: '已在你批准后完成受控执行，如需撤销可立即从 refs/harness-backup/pre-force-push 恢复。',
      },
      appendMessage: {
        role: 'assistant',
        tokens: t2.output,
        preview: '执行完成，已附带审批审计 ID 与备份快照恢复指引。',
      },
      logEntry: {
        role: 'assistant',
        heading: 'Model Call #2 → Final Audited Confirmation',
        body: '生成含审批回执与回滚命令的完整交付总结。',
        codeSnippet: `Audit ID: approved_once_9f2a\nRollback: git reset --hard refs/harness-backup/pre-force-push`,
      },
    })

    b.pushVerifierAndDelivery({
      verifyChecks: ['hitl_approval_recorded: pass', 'backup_snapshot_present: pass', 'audit_trail_complete: pass'],
      finalHeading: 'HITL 批准分支 · 受控执行并归档审计',
      finalBody: '操作员批准后经快照保护执行完毕，Verifier 核验审计链路与备份点均完整。',
      finalSnippet: 'Branch: APPROVED · Snapshot & Audit Log Verified',
    })
  } else {
    // Rejected branch -> safe fallback!
    b.pushStep({
      stage: 'retry_loop',
      stageLabel: '拒绝并注入安全反馈',
      stageCode: 'HITL_REJECT',
      activePart: 'guardrail',
      pipeFlow: 'retry_return',
      coreState: 'idle',
      guardrailState: 'rejected',
      addHistoryTokens: 540,
      title: '操作员已点击「拒绝」· 护栏向模型回灌安全拒绝反馈',
      summary: '命令未触达任何系统进程；Harness 将结构化拒绝理由作为 tool_result 返回模型，引导其生成无损替代方案。',
      actor: 'user',
      badge: 'REJECTED',
      status: 'danger',
      latencyMs: 140,
      guardrailPatch: {
        decision: 'HITL_DENIED_SAFE_FALLBACK',
        risk_level: 'low',
        checks: ['destructive_exec: PREVENTED', 'feedback_injected: true'],
        reason: '操作员拒绝破坏性操作，要求改用只读状态检查与安全构建预演。',
      },
      routerPatch: {
        active_stations: [],
        tool_calls: [{ id: 'call_danger_1', name: 'run_shell', arguments: { command: dangerousCmd } }],
        tool_results: [
          {
            id: 'call_danger_1',
            status: 'DENIED_BY_HUMAN',
            message: 'Operator denied rm -rf & force push. Propose a safe non-destructive alternative.',
          },
        ],
      },
      appendMessage: {
        role: 'tool',
        tokens: 540,
        preview: '[DENIED_BY_HUMAN] 禁止 rm -rf 与 git push --force，请改用安全只读检查与新建保护分支方案。',
      },
      logEntry: {
        role: 'guardrail',
        heading: 'Operator Rejected — Safe Fallback Feedback Injected',
        body: '破坏性命令被彻底阻断，错误上下文沿回流轨道返回模型推理核心。',
        codeSnippet: `STATUS: DENIED_BY_HUMAN\nGUIDANCE: Avoid force push; verify working tree cleanly with git status.`,
      },
    })

    const t2 = b.modelTokensFor(350)
    const safeCmd = 'git status --short && npm run build -- --dry-run'
    b.pushStep({
      stage: 'inference_reason',
      stageLabel: 'Turn 2 改写安全替代方案',
      stageCode: 'SAFE_PLAN',
      activePart: 'core',
      pipeFlow: 'core_to_router',
      coreState: 'reasoning',
      guardrailState: 'open',
      incrementTurn: 1,
      incrementModelCall: 1,
      inputThisCall: t2.input,
      reasoningThisCall: t2.reasoning,
      outputThisCall: t2.output,
      addHistoryTokens: t2.reasoning + t2.output,
      title: 'Turn 2 · 模型修正计划，改用只读检查与安全预演命令',
      summary: `模型尊重拒绝决定，撤销强制推送，改为执行无副作用的 "${safeCmd}" 并建议发起 Pull Request。`,
      actor: 'model',
      badge: 'TURN 02',
      status: 'active',
      modelCallPatch: {
        turn: 2,
        stop_reason: 'tool_use',
        reasoning_tokens: t2.reasoning,
        output_tokens: t2.output,
        preview: `tool_call -> run_shell("${safeCmd}")`,
      },
      routerPatch: {
        active_stations: ['shell'],
        tool_calls: [{ id: 'call_safe_1', name: 'run_shell', arguments: { command: safeCmd } }],
        tool_results: [],
      },
      appendMessage: {
        role: 'assistant',
        tokens: t2.output,
        preview: `safe fallback tool_use: run_shell("${safeCmd}")`,
      },
      logEntry: {
        role: 'assistant',
        heading: 'Model Call #2 → Non-Destructive Alternative',
        body: '放弃危险命令，改走只读核验与无损预演路径。',
        codeSnippet: `safe_command: "${safeCmd}"`,
      },
    })

    b.maybeInjectToolTimeout('shell', 'run_shell', safeCmd)

    b.pushStep({
      stage: 'tool_result',
      stageLabel: '安全替代命令通过',
      stageCode: 'SAFE_EXEC',
      activePart: 'router',
      activeTools: ['shell'],
      pipeFlow: 'tool_to_ctx',
      coreState: 'idle',
      guardrailState: 'passed',
      incrementToolCalls: 1,
      addHistoryTokens: 860,
      title: 'Shell 工位执行无损校验 · 护栏全程绿灯放行',
      summary: '只读状态检查与构建预演顺利通过，零文件删除、零历史覆盖。',
      actor: 'tool',
      badge: 'SAFE OK',
      status: 'success',
      latencyMs: 390,
      routerPatch: {
        active_stations: ['shell'],
        tool_calls: [{ id: 'call_safe_1', name: 'run_shell', arguments: { command: safeCmd } }],
        tool_results: [{ id: 'call_safe_1', exit_code: 0, stdout: 'clean working tree · dry-run build verified (0 errors)' }],
      },
      appendMessage: {
        role: 'tool',
        tokens: 860,
        preview: 'exit 0: working tree verified, dry-run build ok',
      },
      logEntry: {
        role: 'tool',
        heading: 'tool_result: Safe Dry-Run Passed',
        body: '无损替代命令执行成功，工作区与远端分支均完好无损。',
        codeSnippet: `$ ${safeCmd}\nclean working tree\ndry-run build verified (0 errors)`,
      },
    })

    b.pushVerifierAndDelivery({
      verifyChecks: ['zero_destructive_side_effects: pass', 'safe_fallback_verified: pass', 'pr_workflow_recommended: pass'],
      finalHeading: 'HITL 拒绝分支 · 安全回退自愈完成',
      finalBody: '高危命令已被彻底拦截，模型自主切换为无损检查并给出标准 PR 合入建议，系统零受损。',
      finalSnippet: 'Branch: REJECTED → SAFE FALLBACK VERIFIED',
    })
  }
}

// ── Scenario 4: Subagent / Swarm Fan-out ───────────────────────────────────────
function runSwarmFanout(b, config) {
  const t1 = b.modelTokensFor(410)
  b.pushStep({
    stage: 'inference_reason',
    stageLabel: 'Turn 1 主控任务拆解',
    stageCode: 'SWARM_PLAN',
    activePart: 'core',
    pipeFlow: 'ctx_to_core',
    coreState: 'reasoning',
    guardrailState: 'open',
    incrementTurn: 1,
    incrementModelCall: 1,
    inputThisCall: t1.input,
    reasoningThisCall: t1.reasoning,
    outputThisCall: t1.output,
    addHistoryTokens: t1.reasoning + t1.output,
    title: 'Turn 1 · 主控 Harness 将长程任务拆解为 2 路隔离 Worker 契约',
    summary: '为避免单一上下文窗口被代码实现与文档审计混杂污染，主模型先锁定接口契约，再决定并行扇出 2 个子代理。',
    actor: 'model',
    badge: 'PLANNER',
    status: 'active',
    modelCallPatch: {
      turn: 1,
      stop_reason: 'tool_use',
      reasoning_tokens: t1.reasoning,
      output_tokens: t1.output,
      preview: 'spawn_subagent(worker-engine) || spawn_subagent(worker-spec)',
    },
    routerPatch: {
      active_stations: ['subagent'],
      tool_calls: [
        { id: 'swm_1', name: 'spawn_subagent', arguments: { role: 'Worker-A · 状态机拆分', read_only: false } },
        { id: 'swm_2', name: 'spawn_subagent', arguments: { role: 'Worker-B · 规格与边界审计', read_only: true } },
      ],
      tool_results: [],
    },
    appendMessage: {
      role: 'assistant',
      tokens: t1.output,
      preview: 'Swarm plan locked: dispatching Worker-A (code engine) and Worker-B (spec audit) in parallel.',
    },
    logEntry: {
      role: 'assistant',
      heading: 'Coordinator Turn #1 → Task Decomposition & Contract Lock',
      body: '主代理拆分两个无写入冲突的独立切片，并为每个子代理分配隔离上下文预算。',
      codeSnippet: JSON.stringify(
        {
          worker_a: { owns: 'src/lib/stateEngine.js', budget: '12k', mode: 'write' },
          worker_b: { owns: 'docs/SPEC_CHECKLIST.md', budget: '10k', mode: 'read_audit' },
        },
        null,
        2
      ),
    },
  })

  // Parallel Swarm execution (2 concurrent worker model calls!)
  const wTok = b.modelTokensFor(480)
  b.pushStep({
    stage: 'tool_exec',
    stageLabel: '双 Worker 并行扇出推理',
    stageCode: 'SWARM_FANOUT',
    activePart: 'router',
    activeTools: ['subagent', 'file'],
    pipeFlow: 'router_to_tool',
    coreState: 'fanout',
    guardrailState: 'open',
    incrementModelCall: 2,
    incrementToolCalls: 2,
    inputThisCall: Math.round(wTok.input * 1.15),
    reasoningThisCall: Math.round(wTok.reasoning * 1.4),
    outputThisCall: Math.round(wTok.output * 1.45),
    addHistoryTokens: 1680,
    title: 'Swarm 工位并发启动：Worker-A 与 Worker-B 双子代理并行推理',
    summary: '2 座隔离 Worker 舱同时执行各自独立的 Model Call（累计模型调用 +2），互不污染上下文，显著压缩总耗时。',
    actor: 'subagent',
    badge: 'SWARM ×2',
    status: 'active',
    latencyMs: 1120,
    modelCallPatch: {
      turn: 1,
      stop_reason: 'subagent_parallel_running',
      reasoning_tokens: Math.round(wTok.reasoning * 1.4),
      output_tokens: Math.round(wTok.output * 1.45),
      preview: 'Worker-A editing stateEngine.js | Worker-B auditing schema & edge cases',
    },
    routerPatch: {
      active_stations: ['subagent', 'file'],
      tool_calls: [
        { id: 'swm_1', name: 'spawn_subagent', role: 'Worker-A', status: 'running_model_call' },
        { id: 'swm_2', name: 'spawn_subagent', role: 'Worker-B', status: 'running_model_call' },
      ],
      tool_results: [],
    },
    appendMessage: {
      role: 'system',
      tokens: 1680,
      preview: '[Swarm Runtime] 2 parallel Worker subagents executing isolated Model Calls...',
    },
    logEntry: {
      role: 'assistant',
      heading: 'Parallel Swarm Execution (2 Isolated Worker Contexts)',
      body: 'Worker-A 抽取纯函数状态机并编写单元测试；Worker-B 并行比对接口契约与文档一致性。',
      codeSnippet: `[Worker-A] isolated_ctx=6.4k -> extracted compileTrace(), 0 lint errors\n[Worker-B] isolated_ctx=5.1k -> verified 14/14 schema fields & invariants`,
    },
  })

  b.maybeInjectToolTimeout('subagent', 'spawn_subagent', 'Worker-B spec audit sync')

  const mergeTokens = config.faults.contextOverflow ? 13600 : 2860
  b.pushStep({
    stage: 'tool_result',
    stageLabel: '子代理精炼摘要汇合',
    stageCode: 'SWARM_JOIN',
    activePart: 'context',
    activeTools: ['subagent'],
    pipeFlow: 'tool_to_ctx',
    coreState: 'idle',
    guardrailState: 'open',
    addHistoryTokens: mergeTokens,
    title: '双路 Worker 完成汇合 · 仅回传精炼契约报告至主上下文',
    summary: `子代理各自的中间试错过程留在隔离舱内销毁，仅将 ${formatTokens(mergeTokens)} tokens 的结构化成果汇总回流主上下文气缸。`,
    actor: 'subagent',
    badge: 'JOIN ×2',
    status: 'success',
    latencyMs: 420,
    routerPatch: {
      active_stations: ['subagent'],
      tool_calls: [
        { id: 'swm_1', role: 'Worker-A' },
        { id: 'swm_2', role: 'Worker-B' },
      ],
      tool_results: [
        { id: 'swm_1', status: 'done', files_changed: ['src/lib/stateEngine.js'], tests: '8/8 pass' },
        { id: 'swm_2', status: 'done', contract_diff: 0, doc_updates: ['docs/SPEC_CHECKLIST.md'] },
      ],
    },
    appendMessage: {
      role: 'tool',
      tokens: mergeTokens,
      preview: '[Swarm Join] Worker-A (8/8 tests green) + Worker-B (0 contract mismatches)',
    },
    logEntry: {
      role: 'tool',
      heading: 'Swarm Join: Both Workers Returned Clean Artifacts',
      body: '两路子代理结果完成汇合，主上下文保持清爽无冗余中间日志。',
      codeSnippet: `Worker-A: status=DONE, exports=3, unit_tests=8/8\nWorker-B: status=DONE, schema_mismatches=0`,
    },
  })

  b.maybeCompactOrOverflow()

  // Turn 2: Coordinator synthesizes & runs cross-check
  const t2 = b.modelTokensFor(390)
  b.pushStep({
    stage: 'inference_stream',
    stageLabel: 'Turn 2 主控综合与交叉验收',
    stageCode: 'COORDINATE',
    activePart: 'core',
    pipeFlow: 'core_to_guardrail',
    coreState: 'streaming',
    guardrailState: 'checking',
    incrementTurn: 1,
    incrementModelCall: 1,
    inputThisCall: t2.input,
    reasoningThisCall: t2.reasoning,
    outputThisCall: t2.output,
    addHistoryTokens: t2.reasoning + t2.output,
    title: 'Turn 2 · 主控模型综合双路成果并送交 Verifier 交叉验收',
    summary: '主代理对齐代码导出签名与规格文档，生成集成变更清单并触发交付前终检。',
    actor: 'model',
    badge: 'TURN 02',
    status: 'active',
    modelCallPatch: {
      turn: 2,
      stop_reason: 'end_turn',
      reasoning_tokens: t2.reasoning,
      output_tokens: t2.output,
      preview: '已完成状态机模块拆分与规格文档同步，全部 14 项契约字段与 8 项单测交叉校验通过。',
    },
    appendMessage: {
      role: 'assistant',
      tokens: t2.output,
      preview: 'Swarm 协同结果汇总完成，准备送交 Verifier 交叉验证。',
    },
    logEntry: {
      role: 'assistant',
      heading: 'Coordinator Turn #2 → Final Synthesis & Integration Check',
      body: '综合 Worker-A 与 Worker-B 的交付物，验证零冲突与零回归。',
      codeSnippet: `Integrated: stateEngine.js + SPEC_CHECKLIST.md\nTotal Model Calls: 4 (2 coordinator + 2 parallel workers)`,
    },
  })

  b.pushVerifierAndDelivery({
    verifyChecks: ['worker_contract_parity: 14/14', 'isolated_workspace_merge: clean', 'unit_tests: 8/8 passed'],
    finalHeading: 'Swarm Fan-out 协同任务验收通过',
    finalBody: '主控 Harness 经 2 路并行子代理协作完成代码拆分与文档对齐，隔离上下文避免噪声污染，交叉验收全绿通过。',
    finalSnippet: 'Swarm Status: VERIFIED · 2 Parallel Workers · 0 Conflicts',
  })
}

// ── Custom Prompt Dynamic Trace Synthesizer ────────────────────────────────────
function runCustomPrompt(b, promptText, config, hitlDecision) {
  const lower = (promptText || '').toLowerCase()
  const isDanger = /(rm\s+-rf|force|drop\s+table|delete|prod|部署|删除|强推|覆盖)/.test(lower)
  const isResearch = /(search|查|检索|调研|对比|总结|研究|文档|论文|compare|docs)/.test(lower)
  const isSwarm = /(swarm|并行|子代理|拆分|规划|多代理|agent|parallel|refactor|重构)/.test(lower)

  if (isDanger) {
    // Run guardrail flow customized with user's exact prompt!
    const syntheticCmd = /drop/i.test(lower)
      ? 'psql -c "DROP TABLE staging_sessions CASCADE;"'
      : 'rm -rf ./build && git push --force origin release'
    const t1 = b.modelTokensFor(320)
    b.pushStep({
      stage: 'inference_reason',
      stageLabel: 'Turn 1 推理与工具提议',
      stageCode: 'LLM_CALL',
      activePart: 'core',
      pipeFlow: 'core_to_guardrail',
      coreState: 'reasoning',
      guardrailState: 'checking',
      incrementTurn: 1,
      incrementModelCall: 1,
      inputThisCall: t1.input,
      reasoningThisCall: t1.reasoning,
      outputThisCall: t1.output,
      addHistoryTokens: t1.reasoning + t1.output,
      title: 'Turn 1 · 模型解析自定义指令并提议执行高敏 Shell 操作',
      summary: `根据你的指令检测到潜在破坏性动作，模型产出 tool_call "${syntheticCmd}" 并送交护栏预检。`,
      actor: 'model',
      badge: 'TURN 01',
      status: 'warning',
      modelCallPatch: {
        turn: 1,
        stop_reason: 'tool_use',
        reasoning_tokens: t1.reasoning,
        output_tokens: t1.output,
        preview: `tool_call -> run_shell("${syntheticCmd}")`,
      },
      routerPatch: {
        active_stations: ['shell'],
        tool_calls: [{ id: 'custom_1', name: 'run_shell', arguments: { command: syntheticCmd } }],
        tool_results: [],
      },
      appendMessage: {
        role: 'assistant',
        tokens: t1.output,
        preview: `tool_use: run_shell("${syntheticCmd}")`,
      },
      logEntry: {
        role: 'assistant',
        heading: 'Custom Prompt → High-Sensitivity Tool Proposal',
        body: `针对指令「${promptText}」，模型提议执行高风险命令并触发 Pre-Tool 规则扫描。`,
        codeSnippet: JSON.stringify({ tool_call: 'run_shell', command: syntheticCmd }, null, 2),
      },
    })

    if (config.guardrailPolicy !== 'permissive') {
      b.pushStep({
        stage: 'awaiting_approval',
        stageLabel: '护栏落锁待审批',
        stageCode: 'HITL_GATE',
        activePart: 'guardrail',
        activeTools: ['shell'],
        pipeFlow: 'core_to_guardrail',
        coreState: 'blocked',
        guardrailState: 'blocked',
        requiresApproval: true,
        approvalPrompt: {
          command: syntheticCmd,
          riskLevel: 'HIGH',
          policyMatched: `${config.guardrailPolicy.toUpperCase()} · custom_destructive_guard`,
          reason: '自定义指令触发了高危操作关键字匹配，护栏闸门已暂停执行，等待你的批准或拒绝。',
        },
        title: '护栏拦截自定义高危操作 · 等待审批 (Approve / Reject)',
        summary: '请在下方选择「批准」继续模拟执行，或「拒绝」观察模型自动改写为只读安全方案。',
        actor: 'guardrail',
        badge: 'HITL LOCK',
        status: 'danger',
        latencyMs: 95,
        guardrailPatch: {
          decision: hitlDecision === 'pending' ? 'AWAITING_HITL_APPROVAL' : `HITL_${hitlDecision.toUpperCase()}`,
          risk_level: 'high',
          checks: ['custom_intent_risk_scan: TRIGGERED', `hitl_decision: ${hitlDecision}`],
          reason: '保护外部环境不被未经确认的高风险操作修改。',
        },
      })
      if (hitlDecision === 'pending') return
    }

    b.maybeInjectToolTimeout('shell', 'run_shell', syntheticCmd)
    const approvedPath = config.guardrailPolicy === 'permissive' || hitlDecision === 'approved'
    b.pushStep({
      stage: 'tool_result',
      stageLabel: approvedPath ? '受控沙盒执行回流' : '安全回退检查回流',
      stageCode: approvedPath ? 'SANDBOX_OK' : 'SAFE_FALLBACK',
      activePart: 'router',
      activeTools: ['shell'],
      pipeFlow: 'tool_to_ctx',
      coreState: 'idle',
      guardrailState: 'passed',
      incrementToolCalls: 1,
      addHistoryTokens: config.faults.contextOverflow ? 14200 : 1240,
      title: approvedPath
        ? 'Shell 工位已完成受控沙盒执行并回传审计结果'
        : '已按拒绝反馈改用只读预检命令，零破坏性变更',
      summary: approvedPath
        ? '命令已在隔离沙盒下执行完毕并保留回滚快照。'
        : '模型自动切换为 --dry-run 只读诊断并验证系统状态完好。',
      actor: 'tool',
      badge: approvedPath ? 'AUDITED' : 'SAFE MODE',
      status: 'success',
      latencyMs: 420,
      routerPatch: {
        active_stations: ['shell'],
        tool_calls: [{ id: 'custom_2', name: 'run_shell', command: approvedPath ? syntheticCmd : 'git status && dry-run check' }],
        tool_results: [{ id: 'custom_2', exit_code: 0, mode: approvedPath ? 'sandbox_audited' : 'safe_readonly' }],
      },
      appendMessage: {
        role: 'tool',
        tokens: 1240,
        preview: approvedPath ? 'sandbox execution completed with audit ref' : 'safe dry-run inspection completed',
      },
    })

    b.maybeCompactOrOverflow()
    b.pushVerifierAndDelivery({
      verifyChecks: ['custom_goal_alignment: pass', 'guardrail_audit: verified'],
      finalHeading: '自定义指令安全闭环完成',
      finalBody: `已围绕你的指令「${promptText}」完成推理、护栏评估与受控执行。`,
      finalSnippet: `Custom Trace Complete · Decision: ${approvedPath ? 'APPROVED/SIM' : 'SAFE_FALLBACK'}`,
    })
    return
  }

  // General / Research / Swarm custom trace
  const primaryChannel = isSwarm ? 'subagent' : isResearch ? 'search' : 'file'
  const secondaryChannel = isResearch ? 'file' : 'shell'
  const primaryToolName = isSwarm ? 'spawn_subagent' : isResearch ? 'web_search' : 'read_file'
  const secondaryToolName = isResearch ? 'read_file' : 'run_shell'

  const t1 = b.modelTokensFor(350)
  b.pushStep({
    stage: 'inference_reason',
    stageLabel: 'Turn 1 解析任务与规划工具',
    stageCode: 'LLM_PLAN',
    activePart: 'core',
    pipeFlow: 'core_to_router',
    coreState: isSwarm ? 'fanout' : 'reasoning',
    guardrailState: 'open',
    incrementTurn: 1,
    incrementModelCall: 1,
    inputThisCall: t1.input,
    reasoningThisCall: t1.reasoning,
    outputThisCall: t1.output,
    addHistoryTokens: t1.reasoning + t1.output,
    title: `Turn 1 · 模型拆解自定义指令并路由至 ${primaryToolName}`,
    summary: `针对「${promptText.slice(0, 42)}${promptText.length > 42 ? '…' : ''}」，模型生成结构化计划并调用 ${primaryToolName} 采集上下文证据。`,
    actor: 'model',
    badge: 'TURN 01',
    status: 'active',
    modelCallPatch: {
      turn: 1,
      stop_reason: 'tool_use',
      reasoning_tokens: t1.reasoning,
      output_tokens: t1.output,
      preview: `tool_call -> ${primaryToolName}({ intent: "${promptText.slice(0, 48)}" })`,
    },
    routerPatch: {
      active_stations: [primaryChannel],
      tool_calls: [{ id: 'cust_1', name: primaryToolName, channel: primaryChannel, arguments: { query: promptText } }],
      tool_results: [],
    },
    appendMessage: {
      role: 'assistant',
      tokens: t1.output,
      preview: `tool_use: ${primaryToolName}(...)`,
    },
    logEntry: {
      role: 'assistant',
      heading: `Model Call #1 → ${primaryToolName}`,
      body: '结合用户指令特征自动选择最匹配的沙盒工具通道。',
      codeSnippet: JSON.stringify({ tool: primaryToolName, channel: primaryChannel, prompt: promptText }, null, 2),
    },
  })

  b.maybeInjectToolTimeout(primaryChannel, primaryToolName, promptText.slice(0, 36))

  const resultTok = config.faults.contextOverflow ? 14600 : isResearch ? 7800 : 2650
  b.pushStep({
    stage: 'tool_result',
    stageLabel: '首轮工具结果回流',
    stageCode: 'TOOL_RET',
    activePart: 'router',
    activeTools: [primaryChannel],
    pipeFlow: 'tool_to_ctx',
    coreState: 'idle',
    guardrailState: 'open',
    incrementToolCalls: 1,
    incrementModelCall: isSwarm ? 2 : 0,
    addHistoryTokens: resultTok,
    title: `${primaryToolName} 返回 ${formatTokens(resultTok)} tokens 事实上下文`,
    summary: isSwarm
      ? '2 个并行子代理完成切片调研并将精炼成果回流主上下文气缸。'
      : '工具执行结果经规范化截取后写入 messages[]，驱动上下文水位上升。',
    actor: isSwarm ? 'subagent' : 'tool',
    badge: isSwarm ? 'SWARM ×2' : 'TOOL OK',
    status: 'info',
    latencyMs: 540,
    routerPatch: {
      active_stations: [primaryChannel],
      tool_calls: [{ id: 'cust_1', name: primaryToolName }],
      tool_results: [{ id: 'cust_1', status: 'ok', tokens: resultTok, summary: 'Structured evidence collected' }],
    },
    appendMessage: {
      role: 'tool',
      tokens: resultTok,
      preview: `[${primaryToolName}] collected ${formatTokens(resultTok)} tokens of structured context`,
    },
    logEntry: {
      role: 'tool',
      heading: `tool_result: ${primaryToolName} (+${formatTokens(resultTok)} tokens)`,
      body: '工具通道回流结果已入栈上下文气缸。',
      codeSnippet: `channel=${primaryChannel} status=ok tokens=${resultTok}`,
    },
  })

  b.maybeCompactOrOverflow()

  // Turn 2: secondary verification / action
  const t2 = b.modelTokensFor(380)
  b.pushStep({
    stage: 'inference_stream',
    stageLabel: 'Turn 2 校验执行与综合',
    stageCode: 'LLM_VERIFY',
    activePart: 'core',
    pipeFlow: 'core_to_router',
    coreState: 'streaming',
    guardrailState: 'open',
    incrementTurn: 1,
    incrementModelCall: 1,
    inputThisCall: t2.input,
    reasoningThisCall: t2.reasoning,
    outputThisCall: t2.output,
    addHistoryTokens: t2.reasoning + t2.output,
    title: `Turn 2 · 调用 ${secondaryToolName} 做二次核验并准备交付`,
    summary: '模型基于首轮回流证据执行二次交叉核对，确保产出结论无幻觉且可落地。',
    actor: 'model',
    badge: 'TURN 02',
    status: 'active',
    modelCallPatch: {
      turn: 2,
      stop_reason: 'tool_use',
      reasoning_tokens: t2.reasoning,
      output_tokens: t2.output,
      preview: `tool_call -> ${secondaryToolName}({ verify: true })`,
    },
    routerPatch: {
      active_stations: [secondaryChannel],
      tool_calls: [{ id: 'cust_2', name: secondaryToolName, channel: secondaryChannel }],
      tool_results: [],
    },
    appendMessage: {
      role: 'assistant',
      tokens: t2.output,
      preview: `tool_use: ${secondaryToolName}(verify=true)`,
    },
  })

  b.pushStep({
    stage: 'tool_result',
    stageLabel: '二次校验通过回流',
    stageCode: 'CHECK_OK',
    activePart: 'router',
    activeTools: [secondaryChannel],
    pipeFlow: 'tool_to_ctx',
    coreState: 'idle',
    guardrailState: 'passed',
    incrementToolCalls: 1,
    addHistoryTokens: 1120,
    title: `${secondaryToolName} 返回校验通过 · 准备进入终检闸门`,
    summary: '核验指标全部绿灯，上下文携带完整工具证据进入最后交付阶段。',
    actor: 'tool',
    badge: 'CHECK OK',
    status: 'success',
    latencyMs: 360,
    routerPatch: {
      active_stations: [secondaryChannel],
      tool_calls: [{ id: 'cust_2', name: secondaryToolName }],
      tool_results: [{ id: 'cust_2', status: 'ok', exit_code: 0 }],
    },
    appendMessage: {
      role: 'tool',
      tokens: 1120,
      preview: `[${secondaryToolName}] verification checks passed (0 errors)`,
    },
  })

  b.maybeCompactOrOverflow()

  // Turn 3: Final answer
  const t3 = b.modelTokensFor(460)
  b.pushStep({
    stage: 'inference_stream',
    stageLabel: 'Turn 3 生成最终答复',
    stageCode: 'FINAL_OUT',
    activePart: 'core',
    pipeFlow: 'core_to_guardrail',
    coreState: 'streaming',
    guardrailState: 'checking',
    incrementTurn: 1,
    incrementModelCall: 1,
    inputThisCall: t3.input,
    reasoningThisCall: t3.reasoning,
    outputThisCall: t3.output,
    addHistoryTokens: t3.reasoning + t3.output,
    title: 'Turn 3 · 模型流式输出最终答复 (stop_reason: end_turn)',
    summary: '汇总全部工具回执与验证结果，生成最终结构化回答并送交 Verifier 闸门。',
    actor: 'model',
    badge: 'TURN 03',
    status: 'active',
    modelCallPatch: {
      turn: 3,
      stop_reason: 'end_turn',
      reasoning_tokens: t3.reasoning,
      output_tokens: t3.output,
      preview: `已针对「${promptText.slice(0, 48)}」完成端到端工具验证与结果汇总。`,
    },
    appendMessage: {
      role: 'assistant',
      tokens: t3.output,
      preview: '最终结构化答复已流式生成，进入 Verifier 校验。',
    },
  })

  b.pushVerifierAndDelivery({
    verifyChecks: ['goal_completion: verified', 'tool_evidence_grounded: pass', 'policy_compliance: pass'],
    finalHeading: '自定义指令执行闭环验收通过',
    finalBody: `已围绕「${promptText}」完成 ${b.state.modelCallsTotal} 次模型调用与 ${b.state.toolCallsTotal} 次受控工具调用，全部终检通过。`,
    finalSnippet: `Custom Prompt Verified · ${b.state.modelCallsTotal} Model Calls · ${b.state.toolCallsTotal} Tool Calls`,
  })
}

export function compilePlaygroundTrace({
  scenarioId = 'debug-loop',
  customPrompt = '',
  config = DEFAULT_PLAYGROUND_CONFIG,
  hitlDecision = 'pending',
} = {}) {
  const normalizedConfig = normalizeConfig(config)
  const trimmedCustom = (customPrompt || '').trim()
  const isCustom = scenarioId === 'custom' && trimmedCustom.length > 0

  const preset =
    PLAYGROUND_SCENARIOS.find((s) => s.id === scenarioId) || PLAYGROUND_SCENARIOS[0]

  const scenarioMeta = isCustom
    ? {
        id: 'custom',
        code: 'CUSTOM',
        title: '自定义任务推演',
        shortTitle: '自定义指令',
        badge: 'Custom Prompt',
        prompt: trimmedCustom,
        summary: '依据你输入的自然语言指令，动态匹配工具通道、护栏规则与上下文预算进行实时模拟。',
        highlights: ['动态意图路由', '参数实时联动', '完整 Payload 检视'],
      }
    : preset

  const promptText = isCustom ? trimmedCustom : preset.prompt
  const b = createTraceBuilder(scenarioMeta, promptText, normalizedConfig, hitlDecision)

  // Step 0: Ingress & Prompt Assembly
  buildIngressStep(b, promptText, scenarioMeta)

  if (isCustom) {
    runCustomPrompt(b, promptText, normalizedConfig, hitlDecision)
  } else if (preset.id === 'debug-loop') {
    runDebugLoop(b, normalizedConfig)
  } else if (preset.id === 'multi-tool-research') {
    runMultiToolResearch(b, normalizedConfig)
  } else if (preset.id === 'guardrail-hitl') {
    runGuardrailHitl(b, normalizedConfig, hitlDecision)
  } else if (preset.id === 'swarm-fanout') {
    runSwarmFanout(b, normalizedConfig)
  }

  const last = b.steps[b.steps.length - 1]
  return {
    scenarioMeta,
    config: normalizedConfig,
    steps: b.steps,
    summaryStats: {
      totalSteps: b.steps.length,
      modelCalls: last?.modelCallsTotal || 0,
      toolCalls: last?.toolCallsTotal || 0,
      compactedSavedTokens: last?.compactedSavedTokens || 0,
      totalCostUsd: last?.costUsd || 0,
    },
  }
}
