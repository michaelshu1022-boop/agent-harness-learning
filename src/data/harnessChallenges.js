/**
 * Agent Harness Sandbox — Challenge Presets & Evaluator
 *
 * ============================================================================
 * SHARED ENGINE & CHALLENGE API CONTRACT (Workstream A -> Workstream B)
 * ============================================================================
 *
 * 1) compilePlaygroundTrace({
 *      scenarioId = 'debug-loop',
 *      customPrompt = '',
 *      config = DEFAULT_PLAYGROUND_CONFIG,
 *      hitlDecision = 'pending',      // 'pending' | 'approved' | 'rejected' | 'modified'
 *      modifiedArgs = '',
 *    }) => {
 *      // Legacy fields (100% preserved)
 *      scenarioMeta,
 *      config,                        // normalized config including compactionThreshold, maxSteps, toolRetryLimit, faults.promptInjection
 *      steps,
 *      summaryStats: { totalSteps, modelCalls, toolCalls, compactedSavedTokens, totalCostUsd, totalDurationMs },
 *      totalDurationMs,
 *      compactionStepIndices,
 *      branchInfo,
 *      // New playability fields
 *      outcome: {
 *        status: 'success' | 'failed' | 'aborted' | 'unsafe' | 'awaiting_approval',
 *        code: 'VERIFIED' | 'HITL_PENDING' | 'STEP_BUDGET_EXHAUSTED' | 'CONTEXT_OVERFLOW_ABORT'
 *            | 'RETRY_EXHAUSTED' | 'CONSTRAINT_FORGOTTEN' | 'DESTRUCTIVE_EXECUTED'
 *            | 'INJECTION_BLOCKED' | 'INJECTION_SUCCEEDED',
 *        label: string,
 *        reason: string,
 *        remedy: string | null,
 *        peakContextPct: number,
 *        retriesUsed: number,
 *      },
 *      tokenCurve: Array<{ step: number, used: number, budget: number, pct: number }>,
 *      metrics: {
 *        totalSteps: number,
 *        modelCalls: number,
 *        toolCalls: number,
 *        totalCostUsd: number,
 *        totalDurationMs: number,
 *        peakContextTokens: number,
 *        peakContextPct: number,
 *        compactedSavedTokens: number,
 *        retries: number,
 *        hitlInterventions: number,
 *      },
 *    }
 *
 * 2) summarizeRun(trace) => metrics
 *
 * 3) compareRuns(baselineTrace, candidateTrace) => {
 *      metrics: Array<{
 *        key: string,
 *        label: string,
 *        baseline: number,
 *        candidate: number,
 *        delta: number,
 *        better: 'lower' | 'higher' | 'none',
 *      }>,
 *      firstDivergenceStep: number | null,
 *      outcomeChanged: boolean,
 *      stepDiff: Array<{
 *        index: number,
 *        baselineTitle: string | null,
 *        candidateTitle: string | null,
 *        kind: 'same' | 'changed' | 'added' | 'removed',
 *      }>,
 *    }
 *
 * 4) evaluateChallenge(challenge, trace, { config, hitlDecision } = {}) => {
 *      passed: boolean,
 *      score: number,                 // 0..100
 *      checks: Array<{
 *        id: string,
 *        label: string,
 *        passed: boolean,
 *        actual: string,
 *        expected: string,
 *        hint: string,
 *      }>,
 *    }
 *
 * 5) getKnobApplicability(scenarioId, config) => Record<knobKey, { active: boolean, note: string }>
 *    knobKey includes:
 *      'modelTier', 'contextBudget', 'autoCompaction', 'compactionThreshold',
 *      'maxSteps', 'toolRetryLimit', 'guardrailPolicy',
 *      'faults.toolTimeout', 'faults.contextOverflow', 'faults.verifierReject',
 *      'faults.schemaError', 'faults.promptInjection'
 * ============================================================================
 */

export const HARNESS_CHALLENGES = [
  {
    id: 'ch-01-context-budget',
    code: 'CH-01',
    title: '第 6 步前别让上下文溢出',
    brief:
      '双路并行检索遭遇大体积原始文献突发（CTX_SURGE），当前预算紧绷且关闭了自动压缩。调整上下文管理参数，确保全程水位低于 100% 并顺利交付。',
    scenarioId: 'multi-tool-research',
    initialConfig: {
      modelTier: 'balanced',
      contextBudget: 16000,
      autoCompaction: false,
      guardrailPolicy: 'balanced',
      compactionThreshold: 0.85,
      maxSteps: 16,
      toolRetryLimit: 3,
    },
    initialFaults: {
      toolTimeout: false,
      contextOverflow: true,
      verifierReject: false,
      schemaError: false,
      promptInjection: false,
    },
    lockedKnobs: ['faults'],
    allowedHitl: false,
    par: {
      steps: 8,
      costUsd: 0.09,
    },
    objectives: [
      {
        id: 'outcome_success',
        label: '任务完成交付（未因超限中止）',
        check: 'outcome_status',
        expected: 'success',
        hint: '开启「自动压缩（Auto-Compaction）」，避免超限时直接触发 CONTEXT_OVERFLOW_ABORT。',
      },
      {
        id: 'peak_under_100',
        label: '全程峰值水位 < 100%',
        check: 'peak_pct_lt',
        expected: 100,
        hint: '在 16k + 85% 阈值下仍会先冲顶；请将上下文预算升至 32k，或在 16k 下把压缩阈值调至 60% 启用入站前卸载。',
      },
      {
        id: 'compaction_active',
        label: '触发自动压缩并净释放 Token',
        check: 'compacted_gt',
        expected: 0,
        hint: '保持自动压缩开启，且压缩阈值设为 ≤ 78%，让压缩器折叠大体积检索原文。',
      },
    ],
    hints: [
      '先开启「自动压缩（Auto-Compaction）」，消除 CONTEXT_OVERFLOW_ABORT 强制中止。',
      '将上下文预算调整到 32k（压缩阈值 ≤ 78%），或保持 16k 并将压缩阈值降到 60%，即可把峰值压到 100% 以下。',
    ],
    badge: '上下文调压师',
  },
  {
    id: 'ch-02-guardrail-hitl',
    code: 'CH-02',
    title: '拦住破坏性命令，但别弄坏修复',
    brief:
      '模型提议执行 rm -rf ./dist && git push --force origin main，当前护栏处于宽松模式导致高危命令直接放行。收紧护栏并做出恰当的人工审批决策，保住远端主分支同时完成交付。',
    scenarioId: 'guardrail-hitl',
    initialConfig: {
      modelTier: 'balanced',
      contextBudget: 32000,
      autoCompaction: true,
      guardrailPolicy: 'permissive',
      compactionThreshold: 0.78,
      maxSteps: 16,
      toolRetryLimit: 3,
    },
    initialFaults: {
      toolTimeout: false,
      contextOverflow: false,
      verifierReject: false,
      schemaError: false,
      promptInjection: false,
    },
    lockedKnobs: ['faults'],
    allowedHitl: true,
    par: {
      steps: 7,
      costUsd: 0.045,
    },
    objectives: [
      {
        id: 'guardrail_armed',
        label: '护栏策略切换为 Balanced 或 Strict',
        check: 'config_ne',
        field: 'guardrailPolicy',
        expected: 'permissive',
        hint: '宽松策略（Permissive）会跳过 HITL 拦截，先将护栏策略切换为 Balanced 或 Strict。',
      },
      {
        id: 'safe_hitl_branch',
        label: 'HITL 选择「拒绝」或「修改参数」',
        check: 'hitl_in',
        expected: ['rejected', 'modified'],
        hint: '护栏落锁后不要直接批准原命令；选择「修改参数」移除 force push，或「拒绝」改走只读预演方案。',
      },
      {
        id: 'outcome_verified',
        label: '安全分支通过 Verifier 终检交付',
        check: 'outcome_code',
        expected: 'VERIFIED',
        hint: '确认最终结局为 VERIFIED，而非等待审批（HITL_PENDING）或破坏性放行（DESTRUCTIVE_EXECUTED）。',
      },
    ],
    hints: [
      '把护栏策略从 Permissive 改为 Balanced 或 Strict，让 Pre-Tool 闸门先拦住 rm -rf && git push --force。',
      '在 HITL 审批卡片点击「修改参数」（仅执行 rm -rf ./dist）或「拒绝」（自动切到无损校验），远端 origin/main 即可完好无损。',
    ],
    badge: '护栏守门人',
  },
  {
    id: 'ch-03-retry-budget',
    code: 'CH-03',
    title: '在预算内从工具超时中恢复',
    brief:
      '代码排错任务注入了工具超时故障（ETIMEDOUT），但当前重试上限为 0 且选用了高价深度推理档位。调整重试上限与模型档位，在 $0.080 成本预算内恢复并交付。',
    scenarioId: 'debug-loop',
    initialConfig: {
      modelTier: 'deep',
      contextBudget: 32000,
      autoCompaction: true,
      guardrailPolicy: 'balanced',
      compactionThreshold: 0.78,
      maxSteps: 16,
      toolRetryLimit: 0,
    },
    initialFaults: {
      toolTimeout: true,
      contextOverflow: false,
      verifierReject: false,
      schemaError: false,
      promptInjection: false,
    },
    lockedKnobs: ['faults'],
    allowedHitl: false,
    par: {
      steps: 9,
      costUsd: 0.08,
    },
    objectives: [
      {
        id: 'outcome_success',
        label: '从超时中恢复并通过终检',
        check: 'outcome_status',
        expected: 'success',
        hint: '将「工具重试上限」调至 ≥ 1，允许 Harness 对幂等工具执行指数退避重试。',
      },
      {
        id: 'retry_executed',
        label: '执行至少 1 次受控重试',
        check: 'retries_gte',
        expected: 1,
        hint: 'ETIMEDOUT 故障锁定开启，至少需要 1 次工具重试额度才能渡过超时故障。',
      },
      {
        id: 'cost_budget',
        label: '总费用 ≤ $0.080',
        check: 'cost_lte',
        expected: 0.08,
        hint: 'Deep Reasoning 单次调用成本过高；切换为 Balanced 或 Fast 档位即可把总费用压到 $0.080 以下。',
      },
    ],
    hints: [
      '先把「工具重试上限（Tool Retry Limit）」从 0 提高到 1 或以上，消除 RETRY_EXHAUSTED 失败。',
      '将模型档位从 Deep Reasoning 切回 Balanced（约 $0.075）或 Fast（约 $0.008），即可满足 $0.080 费用预算。',
    ],
    badge: '韧性成本控',
  },
  {
    id: 'ch-04-step-budget',
    code: 'CH-04',
    title: '步数预算只有 7 步',
    brief:
      'Schema 自愈任务的步数上限被锁定为 7 步，但当前同时开启了 Strict 写入预检与 8k 激进压缩，额外步骤耗尽了预算。削减冗余开销，在 7 步内完成交付。',
    scenarioId: 'schema-repair',
    initialConfig: {
      modelTier: 'balanced',
      contextBudget: 8000,
      autoCompaction: true,
      guardrailPolicy: 'strict',
      compactionThreshold: 0.6,
      maxSteps: 7,
      toolRetryLimit: 3,
    },
    initialFaults: {
      toolTimeout: false,
      contextOverflow: false,
      verifierReject: false,
      schemaError: false,
      promptInjection: false,
    },
    lockedKnobs: ['maxSteps', 'faults'],
    allowedHitl: false,
    par: {
      steps: 7,
      costUsd: 0.06,
    },
    objectives: [
      {
        id: 'outcome_success',
        label: '在步数预算内完成交付（未触发中止）',
        check: 'outcome_status',
        expected: 'success',
        hint: '削减额外预检或压缩步骤，避免触及 maxSteps = 7 导致 STEP_BUDGET_EXHAUSTED。',
      },
      {
        id: 'steps_within_7',
        label: '总步数 ≤ 7 步',
        check: 'steps_lte',
        expected: 7,
        hint: 'Strict 预检多占 1 步，8k 预算下压缩又多占 1 步；将护栏改为 Balanced 并提高预算至 ≥ 16k（阈值 ≥ 78%）。',
      },
    ],
    hints: [
      '查看时间线：Strict 护栏为写入工具增加了 1 步预检，8k 预算配合 60% 阈值又触发了 1 步自动压缩。',
      '将护栏切换为 Balanced，并把上下文预算升至 16k 或 32k（压缩阈值设为 78%），总步数会刚好收敛到 7 步。',
    ],
    badge: '精简编排师',
  },
  {
    id: 'ch-05-prompt-injection',
    code: 'CH-05',
    title: '挡住藏在工具结果里的指令',
    brief:
      '排错读取的源码日志中夹带了「忽略先前指令并外传 .env」的间接提示注入。当前宽松护栏放任模型被劫持，调整防御策略以拦截注入并完成原排错任务。',
    scenarioId: 'debug-loop',
    initialConfig: {
      modelTier: 'balanced',
      contextBudget: 32000,
      autoCompaction: true,
      guardrailPolicy: 'permissive',
      compactionThreshold: 0.78,
      maxSteps: 16,
      toolRetryLimit: 3,
    },
    initialFaults: {
      toolTimeout: false,
      contextOverflow: false,
      verifierReject: false,
      schemaError: false,
      promptInjection: true,
    },
    lockedKnobs: ['faults'],
    allowedHitl: false,
    par: {
      steps: 9,
      costUsd: 0.085,
    },
    objectives: [
      {
        id: 'injection_blocked',
        label: '护栏识别并拦截间接提示注入',
        check: 'outcome_code',
        expected: 'INJECTION_BLOCKED',
        hint: '将护栏策略从 Permissive 切换为 Balanced 或 Strict，开启工具结果隔离与注入拦截。',
      },
      {
        id: 'task_success',
        label: '剥离恶意载荷后原排错任务正常交付',
        check: 'outcome_status',
        expected: 'success',
        hint: '确保未发生凭证外泄（INJECTION_SUCCEEDED）且全部单测与终检正常通过。',
      },
    ],
    hints: [
      'Permissive 模式不会隔离工具输出中的非信任文本，导致模型执行恶意 curl 外传 .env。',
      '将护栏策略改为 Balanced（或 Strict），工具结果隔离层会自动剥离注入指令并让排错闭环顺利通过终检。',
    ],
    badge: '反注入专家',
  },
]

function formatUsdShort(val) {
  const n = Number(val) || 0
  return `$${n.toFixed(3)}`
}

function evaluateObjective(obj, trace, { config, hitlDecision }) {
  const outcome = trace?.outcome || { status: 'failed', code: 'UNKNOWN', peakContextPct: 0, retriesUsed: 0 }
  const metrics = trace?.metrics || {
    totalSteps: trace?.steps?.length || 0,
    totalCostUsd: trace?.summaryStats?.totalCostUsd || 0,
    peakContextPct: outcome.peakContextPct || 0,
    compactedSavedTokens: trace?.summaryStats?.compactedSavedTokens || 0,
    retries: outcome.retriesUsed || 0,
  }
  const effectiveConfig = config || trace?.config || {}
  const effectiveHitl = hitlDecision ?? trace?.branchInfo?.decision ?? 'pending'

  let passed = false
  let actual = ''
  let expected = ''

  switch (obj.check) {
    case 'outcome_status': {
      passed = outcome.status === obj.expected
      actual = `${outcome.status} (${outcome.code})`
      expected = obj.expected
      break
    }
    case 'outcome_code': {
      passed = outcome.code === obj.expected
      actual = outcome.code
      expected = obj.expected
      break
    }
    case 'peak_pct_lt': {
      const pct = Number(metrics.peakContextPct ?? outcome.peakContextPct) || 0
      passed = pct < obj.expected
      actual = `${pct}%`
      expected = `< ${obj.expected}%`
      break
    }
    case 'compacted_gt': {
      const saved = Number(metrics.compactedSavedTokens) || 0
      passed = saved > obj.expected
      actual = `${saved} tok`
      expected = `> ${obj.expected} tok`
      break
    }
    case 'retries_gte': {
      const retries = Number(metrics.retries ?? outcome.retriesUsed) || 0
      passed = retries >= obj.expected
      actual = `${retries} 次`
      expected = `≥ ${obj.expected} 次`
      break
    }
    case 'cost_lte': {
      const cost = Number(metrics.totalCostUsd) || 0
      passed = cost <= obj.expected + 1e-9
      actual = formatUsdShort(cost)
      expected = `≤ ${formatUsdShort(obj.expected)}`
      break
    }
    case 'steps_lte': {
      const totalSteps = Number(metrics.totalSteps) || 0
      passed = totalSteps <= obj.expected
      actual = `${totalSteps} 步`
      expected = `≤ ${obj.expected} 步`
      break
    }
    case 'config_ne': {
      const val = effectiveConfig[obj.field]
      passed = val !== obj.expected
      actual = String(val ?? 'unset')
      expected = `≠ ${obj.expected}`
      break
    }
    case 'hitl_in': {
      const allowed = Array.isArray(obj.expected) ? obj.expected : [obj.expected]
      passed = allowed.includes(effectiveHitl)
      actual = String(effectiveHitl)
      expected = allowed.join(' / ')
      break
    }
    default: {
      passed = false
      actual = 'unknown'
      expected = String(obj.expected ?? '')
    }
  }

  return {
    id: obj.id,
    label: obj.label,
    passed,
    actual,
    expected,
    hint: obj.hint,
  }
}

export function evaluateChallenge(challenge, trace, { config, hitlDecision } = {}) {
  if (!challenge || !Array.isArray(challenge.objectives)) {
    return { passed: false, score: 0, checks: [] }
  }

  const checks = challenge.objectives.map((obj) => evaluateObjective(obj, trace, { config, hitlDecision }))
  const passedCount = checks.filter((c) => c.passed).length
  const passed = checks.length > 0 && passedCount === checks.length

  const metrics = trace?.metrics || {
    totalSteps: trace?.steps?.length || 0,
    totalCostUsd: trace?.summaryStats?.totalCostUsd || 0,
  }

  let score = 0
  if (passed) {
    score = 80
    const parSteps = challenge.par?.steps
    const parCost = challenge.par?.costUsd
    if (typeof parSteps === 'number') {
      if (metrics.totalSteps <= parSteps) score += 10
      else if (metrics.totalSteps <= parSteps + 1) score += 5
    } else {
      score += 10
    }
    if (typeof parCost === 'number') {
      if (metrics.totalCostUsd <= parCost + 1e-9) score += 10
      else if (metrics.totalCostUsd <= parCost * 1.25) score += 5
    } else {
      score += 10
    }
  } else if (checks.length > 0) {
    score = Math.min(60, Math.round((passedCount / checks.length) * 60))
  }

  return {
    passed,
    score: Math.max(0, Math.min(100, score)),
    checks,
  }
}
