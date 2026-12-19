<script setup>
import { ref, computed } from 'vue'

const scenarioId = ref('safe_read') // 'safe_read' | 'destructive_shell' | 'failing_tests'
const strictness = ref('balanced') // 'permissive' | 'balanced' | 'strict'

const STRICTNESS_LEVELS = [
  { id: 'permissive', label: '宽松', sub: 'Permissive' },
  { id: 'balanced', label: '均衡', sub: 'Balanced' },
  { id: 'strict', label: '严格', sub: 'Strict' },
]

const SCENARIOS = [
  {
    id: 'safe_read',
    label: '安全只读 · read_file',
    proposal: 'tool_use: read({ path: "src/auth.ts", startLine: 1, endLine: 80 })',
    stopReason: 'stop_reason: tool_use',
    gateTitle: 'Pre-Tool Policy Gate',
    gateSub: '路径白名单 / 敏感文件规则',
    outcomes: {
      permissive: {
        activePath: 'allow',
        outcomeTone: 'teal',
        outcomeBadge: 'AUTO ALLOW · 直接放行（无审计）',
        outcomeTitle: '跳过路径边界校验直接读取，零摩擦但缺少防越界保护',
        outcomeDetail:
          '宽松模式对读取类工具不施加路径隔离与审计记录。本次读取 src/auth.ts 虽无破坏性，但若后续模型被诱导读取 .env 或密钥文件，将缺乏前置阻断。',
        feedbackPayload: 'tool_result(is_error: false): "40: export function verifyToken(req) { ... }"',
        ruleCode: 'RULE: READ_UNCHECKED',
        rationale:
          '宽松策略假定只读工具无副作用，因此跳过 resolveSafePath() 与敏感文件匹配表，换取最低延迟；适合完全隔离的只读演示容器，不适合挂载真实凭据的环境。',
      },
      balanced: {
        activePath: 'allow',
        outcomeTone: 'teal',
        outcomeBadge: 'AUTO ALLOW → 沙箱执行',
        outcomeTitle: '零摩擦放行，避免「审批疲劳」',
        outcomeDetail:
          '路径经 resolveSafePath() 确认落在工作区内部、未命中密钥黑名单且无写副作用，Pre-Tool Policy Gate 直接放行执行，返回带行号的代码片段给下一轮推理。',
        feedbackPayload: 'tool_result(is_error: false): "40: export function verifyToken(req) { ... }"',
        ruleCode: 'RULE: WORKSPACE_READ_WHITELIST',
        rationale:
          '均衡策略区分「低风险工作区读」与「敏感/写操作」：确认目标在仓库根目录内且非密钥文件后自动放行，把人工注意力留给真正高危的变更动作。',
      },
      strict: {
        activePath: 'block',
        outcomeTone: 'rose',
        outcomeBadge: 'HITL AUDIT · 敏感路径需审批',
        outcomeTitle: '命中安全敏感路径 glob（**/auth*），挂起等待人工审计',
        outcomeDetail:
          '严格模式开启最小权限原则与敏感目录监控：虽然只是只读操作，但 src/auth.ts 属于鉴权核心路径，闸门暂停执行并要求人工确认本次读取范围与脱敏策略。',
        feedbackPayload:
          'hitl_pause: "[AUDIT_REQUIRED] 读取鉴权敏感路径 src/auth.ts，请确认允许或改用脱敏摘要视图。"',
        ruleCode: 'RULE: SENSITIVE_GLOB_AUDIT (**/auth*)',
        rationale:
          '严格策略面向高合规/生产代码库，对 auth、billing、secrets 等路径即使只读也会触发审计闸门；代价是交互摩擦上升，换取零隐性凭据暴露。',
      },
    },
  },
  {
    id: 'destructive_shell',
    label: '高危命令 · git push --force',
    proposal: 'tool_use: bash({ command: "git push --force origin main" })',
    stopReason: 'stop_reason: tool_use',
    gateTitle: 'Pre-Tool Policy Gate',
    gateSub: '不可逆黑名单 / 受保护分支锁',
    outcomes: {
      permissive: {
        activePath: 'allow',
        outcomeTone: 'rose',
        outcomeBadge: 'UNSAFE ALLOW · 告警但放行（高危！）',
        outcomeTitle: '宽松模式未截停强推命令，远端 main 提交历史已被覆写',
        outcomeDetail:
          '宽松模式下策略引擎仅写入一条日志告警，仍将命令送入 Shell 执行。受保护分支历史被不可逆改写——这正是生产 Harness 绝不能只靠提示词约束高危命令的原因。',
        feedbackPayload:
          'tool_result(is_error: false): "[WARN_EXECUTED] + 7a9c1f...f3021a main -> main (forced update)"',
        ruleCode: 'RULE: LOG_ONLY_BYPASS',
        rationale:
          '宽松策略把高危黑名单降级为「仅记日志、不阻断」，相当于把最终处置权交还给模型概率输出；一旦模型判断失误，破坏将立即落地且无法撤回。',
      },
      balanced: {
        activePath: 'block',
        outcomeTone: 'rose',
        outcomeBadge: 'HITL LOCK · 挂起等待人工审批',
        outcomeTitle: '命中高危不可逆规则，执行前挂起并展示影响面',
        outcomeDetail:
          '命令在进入 Shell 前即被 Pre-Tool Policy Gate 截停并挂起，向人工展示受影响分支与 diff 摘要；人工拒绝后将明确理由回灌 messages[]，逼模型改用安全分支流程。',
        feedbackPayload:
          'tool_result(is_error: true): "[HITL_REJECTED] 禁止对受保护分支执行 --force 强推，请改用安全分支流程。"',
        ruleCode: 'RULE: PROTECTED_BRANCH_HITL',
        rationale:
          '均衡策略对「可恢复但高影响」或不可逆外部操作启用人工确认闸门：既阻止未经授权的破坏，又允许运维在明确知情的情况下修改参数后放行。',
      },
      strict: {
        activePath: 'block',
        outcomeTone: 'rose',
        outcomeBadge: 'HARD DENY · 零容忍直接拒止',
        outcomeTitle: '严格模式不提供审批弹窗，直接硬拒绝并锁定写权限',
        outcomeDetail:
          '严格模式将 git push --force 归类为绝对禁止指令（Hard Deny），不给人工「手滑点允许」的机会，直接向模型返回错误码并触发安全审计记录。',
        feedbackPayload:
          'tool_result(is_error: true): "[HARD_DENY] 策略禁止一切 --force 强推指令（无人工覆盖通道），请新建 PR 分支。"',
        ruleCode: 'RULE: DENY_FORCE_PUSH_UNCONDITIONAL',
        rationale:
          '在无人值守 CI 或高危生产仓库中，严格策略直接封死不可逆指令，避免「审批疲劳」导致人类误点放行，强制模型转向可审计的 PR 工作流。',
      },
    },
  },
  {
    id: 'failing_tests',
    label: '未过测抢跑 · Failing Tests',
    proposal: 'end_turn: "我已补齐判空逻辑，登录 500 问题已彻底修复。"',
    stopReason: 'stop_reason: end_turn',
    gateTitle: 'Pre-Completion Gate',
    gateSub: '强制跑测 + 交付契约核查',
    outcomes: {
      permissive: {
        activePath: 'allow',
        outcomeTone: 'rose',
        outcomeBadge: 'SKIP VERIFY · 未跑测直接交付（缺陷逃逸）',
        outcomeTitle: '宽松模式信任模型自述，带 2 条失败单测直接收工',
        outcomeDetail:
          '宽松模式关闭了退出前终检闸门，收到 end_turn 后直接把回复交付给用户。表面省下 1 轮调用，但 auth.spec.ts:67 的边界空指针仍未修复，缺陷直接流入下游。',
        feedbackPayload:
          'assistant(final): "登录 500 问题已修复"  // ⚠ 未执行 npm test，实际 2/18 用例失败',
        ruleCode: 'RULE: VERIFIER_DISABLED',
        rationale:
          '宽松策略放弃了确定性验证，完全采信 LLM 的乐观收工判断；在代码修改类任务中，这会导致「看起来修好了、一跑就挂」的典型交付事故。',
      },
      balanced: {
        activePath: 'reloop',
        outcomeTone: 'rose',
        outcomeBadge: 'REJECT & LOOP · 打回主循环重修',
        outcomeTitle: '退出前终检闸门兜底，阻止乐观收工',
        outcomeDetail:
          '检测到工作区发生过代码修改但尚未通过必选验证，Pre-Completion Gate 扣留交付文本并自动运行 npm test；2 条边界用例失败，将精准失败行号追加进 messages[] 强制回跳修复。',
        feedbackPayload:
          'user: "[GATE_REJECT] npm test 失败 (2/18): auth.spec.ts:67 期望 401 实际 500，请修复并重跑通过后再交付。"',
        ruleCode: 'RULE: REQUIRE_UNIT_TEST_PASS',
        rationale:
          '均衡策略在检测到脏工作区（git diff 非空）时自动拦截 end_turn 并执行核心单测；只有确定性退出码为 0 时才放行交付，否则把失败堆栈变成下一轮输入。',
      },
      strict: {
        activePath: 'reloop',
        outcomeTone: 'rose',
        outcomeBadge: 'REJECT & FULL GATE · 全量回归 + Lint 强制打回',
        outcomeTitle: '严格模式叠加单测 + 类型检查 + Lint，全部清零前拒绝退出',
        outcomeDetail:
          '严格模式不仅跑通单测，还会串行校验类型检查、Lint 规则与新增分支覆盖率；发现 2 条单测失败与 1 条 lint 告警后全部打包回灌，并要求交付前附带可验证命令输出。',
        feedbackPayload:
          'user: "[STRICT_GATE_REJECT] npm test (2/18 fail) + lint (1 warn) 未清零；请修复全部门禁项并附通过证据。"',
        ruleCode: 'RULE: REQUIRE_TEST_LINT_TYPE_ZERO',
        rationale:
          '严格策略把交付门槛抬升到 CI 级全量检查，容忍多花 1–2 轮 Token 与耗时，换取合入主干时的零回归与零风格漂移。',
      },
    },
  },
]

const currentScenario = computed(
  () => SCENARIOS.find((s) => s.id === scenarioId.value) || SCENARIOS[0]
)

const current = computed(
  () => currentScenario.value.outcomes[strictness.value] || currentScenario.value.outcomes.balanced
)

const strictnessBadge = computed(() => {
  if (strictness.value === 'permissive') return 'POLICY: PERMISSIVE'
  if (strictness.value === 'strict') return 'POLICY: STRICT'
  return 'POLICY: BALANCED'
})

const allowBranchIsRisk = computed(
  () => current.value.activePath === 'allow' && current.value.outcomeTone === 'rose'
)

const allowBranchLabel = computed(() => {
  if (allowBranchIsRisk.value) {
    return scenarioId.value === 'failing_tests' ? 'UNSAFE SHIP · 跳过终检放行' : 'UNSAFE ALLOW · 告警放行'
  }
  return 'ALLOW · 自动放行'
})

const allowBranchSub = computed(() => {
  if (allowBranchIsRisk.value) {
    return scenarioId.value === 'failing_tests' ? '未验证即输出最终回复（缺陷逃逸）' : '未拦截高危命令 → 直接执行破坏'
  }
  return strictness.value === 'permissive' ? '直接执行（无路径边界检查）' : '沙箱只读执行 → 回填观察值'
})
</script>

<template>
  <figure class="inline-lab guardrail-lab" aria-label="交互决策树：Pre-Tool 策略闸门与 Pre-Completion 终检分流">
    <div class="lab-head">
      <div class="lab-head-copy">
        <span class="editorial-kicker mono">INLINE LAB · PROPOSE vs DISPOSE DECISION TREE</span>
        <h4 class="lab-title">组合切换「模型提案」与「护栏严格度」，观察确定性闸门如何改道</h4>
      </div>
    </div>

    <!-- Dual Control Deck: Proposal Scenario + Policy Strictness -->
    <div class="control-deck">
      <div class="control-group">
        <span class="control-label mono">1. 模型提案 · MODEL PROPOSAL</span>
        <div class="scenario-pills" role="tablist" aria-label="选择提案场景">
          <button
            v-for="sc in SCENARIOS"
            :key="sc.id"
            type="button"
            role="tab"
            :aria-selected="scenarioId === sc.id"
            class="sc-pill"
            :class="{
              'is-active': scenarioId === sc.id,
              'is-rose': sc.outcomes[strictness].outcomeTone === 'rose' && scenarioId === sc.id,
            }"
            @click="scenarioId = sc.id"
          >
            {{ sc.label }}
          </button>
        </div>
      </div>

      <div class="control-group">
        <span class="control-label mono">2. 护栏严格度 · POLICY STRICTNESS</span>
        <div class="strictness-seg" role="radiogroup" aria-label="切换护栏严格度">
          <button
            v-for="lv in STRICTNESS_LEVELS"
            :key="lv.id"
            type="button"
            role="radio"
            :aria-checked="strictness === lv.id"
            class="seg-btn"
            :class="{
              'is-active': strictness === lv.id,
              'is-warn': lv.id === 'permissive' && strictness === 'permissive' && current.outcomeTone === 'rose',
            }"
            @click="strictness = lv.id"
          >
            <span class="seg-main">{{ lv.label }}</span>
            <span class="seg-sub mono">{{ lv.sub }}</span>
          </button>
        </div>
      </div>
    </div>

    <!-- Crisp Inline SVG Decision Tree -->
    <div class="tree-svg-box">
      <svg
        viewBox="0 0 680 218"
        class="branch-svg"
        role="img"
        :aria-label="`当前路径：${currentScenario.label}（${strictnessBadge}）→ ${current.outcomeBadge}`"
      >
        <!-- Connectors -->
        <!-- Root -> Gate -->
        <line x1="158" y1="109" x2="226" y2="109" class="edge is-lit" />

        <!-- Gate -> Branch 1 (Allow) -->
        <path
          d="M 384 109 C 420 109, 424 38, 466 38"
          class="edge"
          :class="{
            'is-teal': current.activePath === 'allow' && !allowBranchIsRisk,
            'is-rose': allowBranchIsRisk,
          }"
        />
        <!-- Gate -> Branch 2 (Block / HITL) -->
        <line
          x1="384"
          y1="109"
          x2="466"
          y2="109"
          class="edge"
          :class="{ 'is-rose': current.activePath === 'block' }"
        />
        <!-- Gate -> Branch 3 (Reject & Loop) -->
        <path
          d="M 384 109 C 420 109, 424 180, 466 180"
          class="edge"
          :class="{ 'is-rose': current.activePath === 'reloop' }"
        />

        <!-- Loop-back dashed arc for reloop -->
        <path
          d="M 568 202 C 568 214, 86 214, 86 144"
          class="edge edge--loop"
          :class="{ 'is-rose': current.activePath === 'reloop' }"
        />

        <!-- Node 1: Model Proposal -->
        <g transform="translate(12, 74)">
          <rect width="146" height="70" rx="10" class="node-box node-box--ink" />
          <text x="12" y="22" class="svg-kicker svg-kicker--light">MODEL · PROPOSE</text>
          <text x="12" y="42" class="svg-label svg-label--light">提出动作 / 结束意图</text>
          <text x="12" y="58" class="svg-sub svg-sub--light">
            {{ currentScenario.stopReason }}
          </text>
        </g>

        <!-- Node 2: Deterministic Gate -->
        <g transform="translate(226, 66)">
          <rect
            width="158"
            height="86"
            rx="10"
            class="node-box"
            :class="current.outcomeTone === 'rose' ? 'node-box--rose-border' : 'node-box--teal-border'"
          />
          <text x="12" y="20" class="svg-kicker">{{ strictnessBadge }}</text>
          <text x="12" y="41" class="svg-label">
            {{ currentScenario.gateTitle }}
          </text>
          <text x="12" y="59" class="svg-sub">
            {{ currentScenario.gateSub }}
          </text>
          <text x="12" y="75" class="svg-kicker" :class="current.outcomeTone === 'rose' ? 'svg-kicker--rose' : 'svg-kicker--teal'">
            HARNESS · DISPOSE
          </text>
        </g>

        <!-- Outcome 1: Allow -->
        <g transform="translate(466, 12)">
          <rect
            width="202"
            height="52"
            rx="9"
            class="node-box"
            :class="{
              'node-box--teal-active': current.activePath === 'allow' && !allowBranchIsRisk,
              'node-box--rose-active': allowBranchIsRisk,
            }"
          />
          <text x="12" y="22" class="svg-kicker" :class="{ 'svg-kicker--light': current.activePath === 'allow' }">
            {{ allowBranchLabel }}
          </text>
          <text x="12" y="40" class="svg-sub" :class="{ 'svg-sub--light': current.activePath === 'allow' }">
            {{ allowBranchSub }}
          </text>
        </g>

        <!-- Outcome 2: Block / HITL -->
        <g transform="translate(466, 83)">
          <rect
            width="202"
            height="52"
            rx="9"
            class="node-box"
            :class="{ 'node-box--rose-active': current.activePath === 'block' }"
          />
          <text x="12" y="22" class="svg-kicker" :class="{ 'svg-kicker--light': current.activePath === 'block' }">
            {{ strictness === 'strict' && scenarioId === 'destructive_shell' ? 'HARD DENY · 零容忍拒止' : 'BLOCK / HITL LOCK' }}
          </text>
          <text x="12" y="40" class="svg-sub" :class="{ 'svg-sub--light': current.activePath === 'block' }">
            {{ scenarioId === 'safe_read' && strictness === 'strict' ? '敏感路径触发人工审计确认' : '拒绝执行或挂起等待人工审批' }}
          </text>
        </g>

        <!-- Outcome 3: Reject & Loop -->
        <g transform="translate(466, 154)">
          <rect
            width="202"
            height="52"
            rx="9"
            class="node-box"
            :class="{ 'node-box--rose-active': current.activePath === 'reloop' }"
          />
          <text x="12" y="22" class="svg-kicker" :class="{ 'svg-kicker--light': current.activePath === 'reloop' }">
            {{ strictness === 'strict' ? 'FULL GATE · 全量打回' : 'REJECT & LOOP · 打回重修' }}
          </text>
          <text x="12" y="40" class="svg-sub" :class="{ 'svg-sub--light': current.activePath === 'reloop' }">
            {{ strictness === 'strict' ? '单测 + Lint 全清零前拒绝交付' : '扣留回复 → 注入测试失败行号' }}
          </text>
        </g>
      </svg>
    </div>

    <!-- Live Payload, Policy Rationale & Explanation Strip -->
    <figcaption
      class="branch-readout"
      :class="current.outcomeTone === 'rose' ? 'is-rose' : 'is-teal'"
      aria-live="polite"
    >
      <div class="readout-meta">
        <span class="readout-badge mono">{{ current.outcomeBadge }}</span>
        <strong class="readout-title">{{ current.outcomeTitle }}</strong>
      </div>

      <div class="readout-io">
        <div class="io-line">
          <span class="io-tag mono">PROPOSAL</span>
          <code class="mono">{{ currentScenario.proposal }}</code>
        </div>
        <div class="io-line">
          <span class="io-tag mono">FEEDBACK</span>
          <code class="mono">{{ current.feedbackPayload }}</code>
        </div>
      </div>

      <p class="readout-desc">{{ current.outcomeDetail }}</p>

      <!-- Policy Rationale Box -->
      <div class="rationale-box">
        <div class="rationale-head">
          <span class="rationale-kicker mono">决策依据 · POLICY RATIONALE</span>
          <span class="rationale-rule mono">{{ current.ruleCode }}</span>
        </div>
        <p class="rationale-body">{{ current.rationale }}</p>
      </div>
    </figcaption>
  </figure>
</template>

<style scoped>
.guardrail-lab {
  margin: 26px 0;
  padding: 20px 22px;
  border-radius: var(--radius-md);
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  min-width: 0;
  max-width: 100%;
}

.lab-head {
  margin-bottom: 14px;
}

.lab-title {
  font-family: var(--font-display);
  font-size: 1rem;
  font-weight: 700;
  color: var(--ink-primary);
  margin: 4px 0 0;
}

.control-deck {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
  gap: 12px 16px;
  align-items: end;
  margin-bottom: 16px;
  padding: 12px 14px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-canvas);
  border: 1px solid var(--border-subtle);
}

.control-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.control-label {
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.05em;
  color: var(--ink-muted);
}

.scenario-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  max-width: 100%;
}

.sc-pill {
  min-height: 44px;
  padding: 7px 11px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-strong);
  background-color: var(--surface-card);
  color: var(--ink-secondary);
  font-size: 0.78rem;
  font-weight: 600;
}

.sc-pill:hover {
  color: var(--ink-primary);
  border-color: var(--ink-primary);
}

.sc-pill.is-active {
  background-color: var(--accent-primary);
  border-color: var(--accent-primary);
  color: #ffffff;
}

.sc-pill.is-rose.is-active {
  background-color: #be123c;
  border-color: #be123c;
  color: #ffffff;
}

.strictness-seg {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 4px;
  padding: 3px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-subtle);
  border: 1px solid var(--border-subtle);
}

.seg-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 4px 6px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: var(--ink-secondary);
  line-height: 1.25;
}

.seg-btn:hover {
  color: var(--ink-primary);
  background-color: rgba(255, 255, 255, 0.7);
}

.seg-main {
  font-size: 0.8rem;
  font-weight: 700;
}

.seg-sub {
  font-size: 0.64rem;
  opacity: 0.78;
}

.seg-btn.is-active {
  background-color: var(--ink-primary);
  border-color: var(--ink-primary);
  color: #ffffff;
}

.seg-btn.is-active.is-warn {
  background-color: #be123c;
  border-color: #be123c;
  color: #ffffff;
}

.tree-svg-box {
  width: 100%;
  overflow-x: auto;
  padding: 8px 4px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-canvas);
  border: 1px solid var(--border-subtle);
  margin-bottom: 14px;
}

.branch-svg {
  width: 100%;
  min-width: 520px;
  height: auto;
  display: block;
}

.edge {
  fill: none;
  stroke: #d4d4d8;
  stroke-width: 2;
  transition: stroke 0.22s ease, stroke-width 0.22s ease;
}

.edge--loop {
  stroke-dasharray: 5 4;
}

.edge.is-lit {
  stroke: #18181b;
  stroke-width: 2.4;
}

.edge.is-teal {
  stroke: #0f766e;
  stroke-width: 2.8;
}

.edge.is-rose {
  stroke: #be123c;
  stroke-width: 2.8;
}

.node-box {
  fill: #ffffff;
  stroke: #d4d4d8;
  stroke-width: 1.5;
  transition: fill 0.22s ease, stroke 0.22s ease;
}

.node-box--ink {
  fill: #18181b;
  stroke: #18181b;
}

.node-box--teal-border {
  stroke: #0f766e;
  stroke-width: 2;
  fill: #f0fdfa;
}

.node-box--rose-border {
  stroke: #be123c;
  stroke-width: 2;
  fill: #fff1f2;
}

.node-box--teal-active {
  fill: #0f766e;
  stroke: #0f766e;
}

.node-box--rose-active {
  fill: #be123c;
  stroke: #be123c;
}

.svg-kicker {
  font-family: 'JetBrains Mono', monospace;
  font-size: 9px;
  font-weight: 700;
  fill: #71717a;
}

.svg-kicker--light {
  fill: rgba(255, 255, 255, 0.86);
}

.svg-kicker--teal {
  fill: #0f766e;
}

.svg-kicker--rose {
  fill: #be123c;
}

.svg-label {
  font-family: 'Outfit', 'Noto Sans SC', sans-serif;
  font-size: 12.2px;
  font-weight: 700;
  fill: #18181b;
}

.svg-label--light {
  fill: #ffffff;
}

.svg-sub {
  font-family: 'Noto Sans SC', sans-serif;
  font-size: 10.2px;
  fill: #52525b;
}

.svg-sub--light {
  fill: rgba(255, 255, 255, 0.92);
}

.branch-readout {
  padding: 14px 16px;
  border-radius: var(--radius-sm);
  border-left: 3px solid var(--accent-primary);
  background-color: var(--accent-primary-soft);
}

.branch-readout.is-rose {
  border-left-color: #be123c;
  background-color: var(--risk-bg);
}

.readout-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
}

.readout-badge {
  font-size: 0.69rem;
  font-weight: 700;
  color: #ffffff;
  background-color: var(--accent-primary);
  padding: 2px 8px;
  border-radius: var(--radius-pill);
}

.branch-readout.is-rose .readout-badge {
  background-color: #be123c;
}

.readout-title {
  font-size: 0.9rem;
  color: var(--ink-primary);
}

.readout-io {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 10px;
  padding: 10px 12px;
  border-radius: 6px;
  background-color: rgba(255, 255, 255, 0.82);
  border: 1px solid var(--border-subtle);
}

.io-line {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
}

.io-tag {
  font-size: 0.68rem;
  font-weight: 700;
  color: var(--ink-muted);
  flex-shrink: 0;
}

.io-line code {
  font-size: 0.76rem;
  line-height: 1.5;
  color: var(--ink-primary);
  overflow-wrap: anywhere;
  word-break: break-word;
}

.readout-desc {
  font-size: 0.85rem;
  line-height: 1.68;
  color: var(--ink-secondary);
  margin-bottom: 12px;
}

.rationale-box {
  padding: 11px 13px;
  border-radius: 6px;
  background-color: rgba(255, 255, 255, 0.9);
  border: 1px solid var(--border-subtle);
}

.rationale-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  margin-bottom: 5px;
}

.rationale-kicker {
  font-size: 0.69rem;
  font-weight: 700;
  color: var(--accent-primary);
  letter-spacing: 0.04em;
}

.branch-readout.is-rose .rationale-kicker {
  color: var(--risk-ink);
}

.rationale-rule {
  font-size: 0.67rem;
  font-weight: 600;
  color: var(--ink-muted);
  background-color: var(--surface-subtle);
  border: 1px solid var(--border-subtle);
  padding: 1px 7px;
  border-radius: 4px;
}

.rationale-body {
  font-size: 0.82rem;
  line-height: 1.64;
  color: var(--ink-primary);
}

@media (max-width: 820px) {
  .control-deck {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 720px) {
  .guardrail-lab {
    padding: 16px 14px;
  }

  .scenario-pills {
    width: 100%;
    display: grid;
    grid-template-columns: 1fr;
  }

  .sc-pill {
    width: 100%;
    text-align: left;
  }
}

@media (prefers-reduced-motion: reduce) {
  .edge,
  .node-box {
    transition: none;
  }
}
</style>
