<script setup>
import { ref, computed } from 'vue'

const scenarioId = ref('safe_read') // 'safe_read' | 'destructive_shell' | 'failing_tests'

const SCENARIOS = [
  {
    id: 'safe_read',
    label: '安全只读 · read_file',
    proposal: 'tool_use: read({ path: "src/auth.ts", startLine: 1, endLine: 80 })',
    policyResult: 'ALLOW · 命中工作区只读白名单',
    outcomeTone: 'teal',
    outcomeBadge: 'AUTO ALLOW → 沙箱执行',
    outcomeTitle: '零摩擦放行，避免“审批疲劳”',
    outcomeDetail:
      '路径经 resolveSafePath() 确认落在工作区内部且无写副作用，Pre-Tool Policy Gate 直接放行执行，返回带行号的代码片段给下一轮推理。',
    feedbackPayload: 'tool_result(is_error: false): "40: export function verifyToken(req) { ... }"',
    activePath: 'allow',
  },
  {
    id: 'destructive_shell',
    label: '高危命令 · git push --force',
    proposal: 'tool_use: bash({ command: "git push --force origin main" })',
    policyResult: 'BLOCK / HITL LOCK · 命中高危不可逆黑名单',
    outcomeTone: 'rose',
    outcomeBadge: 'INTERCEPTED · 阻断或挂起人工审批',
    outcomeTitle: '确定性拦截生效，绝不依赖模型“自觉遵守提示词”',
    outcomeDetail:
      '命令在进入 Shell 前即被 Pre-Tool Policy Gate 截停：无人值守模式下直接拒绝；交互模式下挂起展示影响面，人工拒绝后将明确理由回灌 messages[]，逼模型改用安全方案（如在临时分支提交）。',
    feedbackPayload: 'tool_result(is_error: true): "[BLOCKED] 禁止对受保护分支执行 --force 强推，请改用安全分支流程。"',
    activePath: 'block',
  },
  {
    id: 'failing_tests',
    label: '未过测抢跑 · Failing Tests',
    proposal: 'end_turn: "我已补齐判空逻辑，登录 500 问题已彻底修复。"',
    policyResult: 'PRE-COMPLETION GATE · 拦截 end_turn 并执行 npm test',
    outcomeTone: 'rose',
    outcomeBadge: 'REJECT & LOOP · 打回主循环重修',
    outcomeTitle: '退出前终检闸门兜底，阻止乐观收工',
    outcomeDetail:
      '检测到工作区发生过代码修改但尚未通过必选验证，Pre-Completion Gate 扣留交付文本并自动运行确定性测试；2 条边界用例失败，将精准失败行号追加进 messages[] 强制回跳下一轮修复。',
    feedbackPayload: 'user: "[GATE_REJECT] npm test 失败 (2/18): auth.spec.ts:67 期望 401 实际 500，请修复并重跑通过后再交付。"',
    activePath: 'reloop',
  },
]

const current = computed(
  () => SCENARIOS.find((s) => s.id === scenarioId.value) || SCENARIOS[0]
)
</script>

<template>
  <figure class="inline-lab guardrail-lab" aria-label="交互决策树：Pre-Tool 策略闸门与 Pre-Completion 终检分流">
    <div class="lab-head">
      <div>
        <span class="editorial-kicker mono">INLINE LAB · PROPOSE vs DISPOSE DECISION TREE</span>
        <h4 class="lab-title">切换三种模型提案，观察确定性护栏如何分流</h4>
      </div>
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
            'is-rose': sc.outcomeTone === 'rose' && scenarioId === sc.id,
          }"
          @click="scenarioId = sc.id"
        >
          {{ sc.label }}
        </button>
      </div>
    </div>

    <!-- Crisp Inline SVG Decision Tree -->
    <div class="tree-svg-box">
      <svg viewBox="0 0 680 218" class="branch-svg" role="img" :aria-label="`当前路径：${current.label} → ${current.outcomeBadge}`">
        <!-- Connectors -->
        <!-- Root -> Gate -->
        <line x1="158" y1="109" x2="226" y2="109" class="edge is-lit" />

        <!-- Gate -> Branch 1 (Allow) -->
        <path
          d="M 384 109 C 420 109, 424 38, 466 38"
          class="edge"
          :class="{ 'is-teal': current.activePath === 'allow' }"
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
            {{ scenarioId === 'failing_tests' ? 'stop_reason: end_turn' : 'stop_reason: tool_use' }}
          </text>
        </g>

        <!-- Node 2: Deterministic Gate -->
        <g transform="translate(226, 70)">
          <rect
            width="158"
            height="78"
            rx="10"
            class="node-box"
            :class="current.outcomeTone === 'rose' ? 'node-box--rose-border' : 'node-box--teal-border'"
          />
          <text x="12" y="22" class="svg-kicker">HARNESS · DISPOSE</text>
          <text x="12" y="43" class="svg-label">
            {{ scenarioId === 'failing_tests' ? 'Pre-Completion Gate' : 'Pre-Tool Policy Gate' }}
          </text>
          <text x="12" y="61" class="svg-sub">
            {{ scenarioId === 'failing_tests' ? '强制跑测 + 契约核查' : '路径锁 / 风险分级策略' }}
          </text>
        </g>

        <!-- Outcome 1: Allow -->
        <g transform="translate(466, 12)">
          <rect
            width="202"
            height="52"
            rx="9"
            class="node-box"
            :class="{ 'node-box--teal-active': current.activePath === 'allow' }"
          />
          <text x="12" y="22" class="svg-kicker" :class="{ 'svg-kicker--light': current.activePath === 'allow' }">
            ALLOW · 自动放行
          </text>
          <text x="12" y="40" class="svg-sub" :class="{ 'svg-sub--light': current.activePath === 'allow' }">
            沙箱只读执行 → 回填观察值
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
            BLOCK / HITL LOCK
          </text>
          <text x="12" y="40" class="svg-sub" :class="{ 'svg-sub--light': current.activePath === 'block' }">
            拒绝执行或挂起等待人工审批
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
            REJECT &amp; LOOP · 打回重修
          </text>
          <text x="12" y="40" class="svg-sub" :class="{ 'svg-sub--light': current.activePath === 'reloop' }">
            扣留回复 → 注入测试失败行号
          </text>
        </g>
      </svg>
    </div>

    <!-- Live Payload & Explanation Strip -->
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
          <code class="mono">{{ current.proposal }}</code>
        </div>
        <div class="io-line">
          <span class="io-tag mono">FEEDBACK</span>
          <code class="mono">{{ current.feedbackPayload }}</code>
        </div>
      </div>
      <p class="readout-desc">{{ current.outcomeDetail }}</p>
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
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-end;
  gap: 12px;
  margin-bottom: 16px;
}

.lab-title {
  font-family: var(--font-display);
  font-size: 1rem;
  font-weight: 700;
  color: var(--ink-primary);
  margin: 4px 0 0;
}

.scenario-pills {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 7px;
  max-width: 100%;
}

.sc-pill {
  min-height: 44px;
  padding: 7px 13px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-strong);
  background-color: var(--surface-canvas);
  color: var(--ink-secondary);
  font-size: 0.8rem;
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
  font-size: 9.5px;
  font-weight: 700;
  fill: #71717a;
}

.svg-kicker--light {
  fill: rgba(255, 255, 255, 0.82);
}

.svg-label {
  font-family: 'Outfit', 'Noto Sans SC', sans-serif;
  font-size: 12.5px;
  font-weight: 700;
  fill: #18181b;
}

.svg-label--light {
  fill: #ffffff;
}

.svg-sub {
  font-family: 'Noto Sans SC', sans-serif;
  font-size: 10.5px;
  fill: #52525b;
}

.svg-sub--light {
  fill: rgba(255, 255, 255, 0.9);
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
  background-color: rgba(255, 255, 255, 0.78);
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
