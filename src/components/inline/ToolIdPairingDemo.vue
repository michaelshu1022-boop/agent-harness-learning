<script setup>
import { ref, computed } from 'vue'

const mode = ref('normal') // 'normal' | 'missing' | 'schema_err' | 'challenge'
const focusedCall = ref('call_01')

const MODES = [
  { id: 'normal', label: '正常配对', code: '200 OK' },
  { id: 'missing', label: '缺失配对 ID', code: '400 ERR' },
  { id: 'schema_err', label: 'Schema 报错回灌', code: 'SELF-FIX' },
  { id: 'challenge', label: '动手配对挑战', code: 'TRY IT' },
]

// Interactive Challenge Data (purely deterministic shuffles)
const CHALLENGE_CALLS = [
  {
    id: 'call_01',
    tool: 'read_file',
    code: 'read_file({ path: "src/auth.ts", startLine: 38, endLine: 52 })',
  },
  {
    id: 'call_02',
    tool: 'run_shell',
    code: 'run_shell({ cmd: "npm test auth.spec.ts" })',
  },
  {
    id: 'call_03',
    tool: 'edit_file',
    code: 'edit_file({ path: "src/auth.ts", fix: "if (!req.user) return 401" })',
  },
]

const CHALLENGE_RESULTS = [
  {
    rid: 'res_read',
    expectedCallId: 'call_01',
    hintLabel: '源码行号片段',
    payload: '"42: const uid = req.user.id // 未做判空直接解构"',
  },
  {
    rid: 'res_shell',
    expectedCallId: 'call_02',
    hintLabel: '测试退出码与堆栈',
    payload: '"FAIL auth.spec.ts:67 — Expected 401, received 500 (exitCode: 1)"',
  },
  {
    rid: 'res_edit',
    expectedCallId: 'call_03',
    hintLabel: '补丁应用回执',
    payload: '"Applied 1 hunk to src/auth.ts (+3 -1 lines) · checksum ok"',
  },
]

// Deterministic non-identity shuffles so every puzzle starts scrambled
const SHUFFLE_PRESETS = [
  [1, 2, 0], // shell, edit, read
  [2, 0, 1], // edit, read, shell
  [1, 0, 2], // shell, read, edit
]

const puzzleIdx = ref(0)
const selectedSourceCall = ref('call_01')
// Map of result.rid -> assigned callId ('call_01' | 'call_02' | 'call_03' | null)
const assignments = ref({
  res_read: null,
  res_shell: null,
  res_edit: null,
})

const shuffledResults = computed(() => {
  const order = SHUFFLE_PRESETS[puzzleIdx.value] || SHUFFLE_PRESETS[0]
  return order.map((idx) => CHALLENGE_RESULTS[idx])
})

const assignPair = (rid, callId) => {
  const next = { ...assignments.value }
  // Enforce 1:1 bijection: if another result already held this callId, clear it
  for (const key of Object.keys(next)) {
    if (next[key] === callId && key !== rid) {
      next[key] = null
    }
  }
  next[rid] = next[rid] === callId ? null : callId
  assignments.value = next

  // Advance selectedSourceCall to next unassigned call for smooth rapid clicking
  const assignedCalls = new Set(Object.values(next).filter(Boolean))
  const nextFree = CHALLENGE_CALLS.find((c) => !assignedCalls.has(c.id))
  if (nextFree) {
    selectedSourceCall.value = nextFree.id
  }
}

const onResultCardClick = (rid) => {
  if (!selectedSourceCall.value) return
  assignPair(rid, selectedSourceCall.value)
}

const resetChallenge = () => {
  assignments.value = { res_read: null, res_shell: null, res_edit: null }
  selectedSourceCall.value = 'call_01'
}

const nextPuzzle = () => {
  puzzleIdx.value = (puzzleIdx.value + 1) % SHUFFLE_PRESETS.length
  resetChallenge()
}

const isCallAssigned = (callId) => Object.values(assignments.value).includes(callId)

const challengeStats = computed(() => {
  let paired = 0
  let correct = 0
  let wrong = 0
  const wrongPairs = []

  for (const res of CHALLENGE_RESULTS) {
    const picked = assignments.value[res.rid]
    if (!picked) continue
    paired += 1
    if (picked === res.expectedCallId) {
      correct += 1
    } else {
      wrong += 1
      const wrongCall = CHALLENGE_CALLS.find((c) => c.id === picked)
      const rightCall = CHALLENGE_CALLS.find((c) => c.id === res.expectedCallId)
      wrongPairs.push(
        `把「${res.hintLabel}」（本属 ${rightCall.id} ${rightCall.tool}）误绑到了 ${wrongCall.id} ${wrongCall.tool}`
      )
    }
  }

  return {
    paired,
    correct,
    wrong,
    allPaired: paired === 3,
    allCorrect: correct === 3,
    wrongPairs,
  }
})

// Live SVG connection geometry for 3-row challenge board (viewBox 0 0 120 318)
const ROW_Y = [54, 160, 266]

const challengeCurves = computed(() => {
  const curves = []
  shuffledResults.value.forEach((res, rightRowIdx) => {
    const picked = assignments.value[res.rid]
    if (!picked) return
    const leftRowIdx = CHALLENGE_CALLS.findIndex((c) => c.id === picked)
    if (leftRowIdx === -1) return
    const y1 = ROW_Y[leftRowIdx]
    const y2 = ROW_Y[rightRowIdx]
    const ok = picked === res.expectedCallId
    curves.push({
      key: `${picked}-${res.rid}`,
      d: `M 4 ${y1} C 50 ${y1}, 70 ${y2}, 116 ${y2}`,
      y1,
      y2,
      midY: (y1 + y2) / 2,
      ok,
    })
  })
  return curves
})

const modeInfo = computed(() => {
  if (mode.value === 'challenge') {
    const st = challengeStats.value
    if (st.allCorrect) {
      return {
        tone: 'accent',
        status: '3 / 3 配对正确 · 200 OK',
        headline: '协议校验通过！每个 tool_use.id 都准确挂回了对应观察值',
        detail:
          'Harness 按 1:1 映射将源码片段、单测失败堆栈与补丁回执写回紧邻的 user 消息，模型下一轮就能基于精准上下文继续推进，而不会把测试报错当成文件内容。',
        takeaway: '铁律：并行工具调用的返回顺序可以乱序完成，但回填 messages[] 时的 tool_use_id 绑定绝对不能错位。',
      }
    }
    if (st.wrong > 0) {
      return {
        tone: 'risk',
        status: `配对错位 · ${st.correct} / 3 正确`,
        headline: '检测到 tool_use_id 绑定错位，将引发模型幻觉或协议污染',
        detail: `${st.wrongPairs.join('；')}。点击右侧卡片内正确的 call_xx 按钮或重新点击左侧工具即可修正。`,
        takeaway: '危害：即便 API 因 ID 集合完整返回 200，错位的观察值也会让模型张冠李戴，产生极其隐蔽的推理漂移。',
      }
    }
    return {
      tone: 'accent',
      status: `待配对 · 已完成 ${st.paired} / 3`,
      headline: '先选左侧 tool_use，再点右侧对应 tool_result（或直接在右侧卡片点选 call_01~03）',
      detail:
        '左侧模型在单轮内并行提出了 3 个工具调用；右侧是 Harness 执行后乱序返回的 3 条观察结果，尚未填入 tool_use_id。请根据输出语义将它们正确配对。',
      takeaway: '提示：观察每条输出里的路径、退出码与 hunk 回执特征，完成全部 3 组绑定。',
    }
  }
  if (mode.value === 'missing') {
    return {
      tone: 'risk',
      status: 'HTTP 400 · 协议校验失败',
      headline: '压缩或裁剪历史时误删了 call_02 的 tool_result',
      detail:
        '消息队列里出现悬空的 assistant tool_use（id: "call_02"），但紧随其后的 user 消息未返回匹配 tool_use_id。模型 API 会直接拒收整个请求，而不是「忽略这条工具」。',
      takeaway: '铁律：裁剪、折叠或分支回溯 messages[] 时，必须把成对的 tool_use 与 tool_result 当作原子单元一起保留或一起折叠。',
    }
  }
  if (mode.value === 'schema_err') {
    return {
      tone: 'accent',
      status: 'IS_ERROR: TRUE · 1 轮自愈',
      headline: 'call_02 参数不合法，但仍严格按原 ID 回灌结构化校验错误',
      detail:
        '模型把 timeout 传成了字符串 "30s" 而非整数。Harness 不崩进程、也不丢弃该调用，而是用 tool_use_id: "call_02" + is_error: true 返回精准 Schema 报错，模型下一轮自动修正为 30000 并重试。',
      takeaway: '铁律：把参数校验失败变成可读的 tool_result 观察值，让模型靠一轮推理自修，比直接抛异常中断任务可靠得多。',
    }
  }
  return {
    tone: 'accent',
    status: 'PROTOCOL VALID · 严格 1:1 绑定',
    headline: '每个 tool_use.id 与下一条 user 消息的 tool_use_id 一一闭合',
    detail:
      '单轮推理允许模型并行提出多个工具调用（call_01 与 call_02）。Harness 依次或并行执行后，在紧邻的 user 消息中用完全一致的 tool_use_id 回填结果，模型据此把观察值准确挂回对应意图。',
    takeaway: '铁律：Anthropic 使用 tool_use.id ↔ tool_use_id，OpenAI 使用 tool_calls[].id ↔ tool_call_id，底层配对不变量完全相同。',
  }
})
</script>

<template>
  <figure class="inline-lab pairing-lab" aria-label="交互图解：tool_use 与 tool_result 唯一 ID 配对不变量">
    <div class="lab-top">
      <div>
        <span class="editorial-kicker mono">INLINE LAB · WIRE PROTOCOL INVARIANT</span>
        <h4 class="lab-title">动手切换或挑战：验证 <code class="mono">tool_use.id</code> ↔ <code class="mono">tool_use_id</code> 配对不变量</h4>
      </div>
      <div class="lab-tabs" role="tablist" aria-label="切换协议配对状态">
        <button
          v-for="m in MODES"
          :key="m.id"
          type="button"
          role="tab"
          :aria-selected="mode === m.id"
          class="lab-tab"
          :class="{
            'is-active': mode === m.id,
            'is-risk': m.id === 'missing' && mode === m.id,
          }"
          @click="mode = m.id"
        >
          <span>{{ m.label }}</span>
          <span class="lab-tab-code mono">{{ m.code }}</span>
        </button>
      </div>
    </div>

    <!-- MODE 4: Interactive 3x3 Pairing Challenge -->
    <template v-if="mode === 'challenge'">
      <div class="challenge-toolbar">
        <span class="challenge-guide">
          当前已选中左侧
          <strong class="mono">{{ selectedSourceCall }}</strong>
          · 点击右侧任意结果卡片即可连线配对
        </span>
        <div class="challenge-actions">
          <button type="button" class="ch-btn" @click="resetChallenge">重置</button>
          <button type="button" class="ch-btn ch-btn--primary" @click="nextPuzzle">
            重新出题（题 #{{ puzzleIdx + 1 }}）
          </button>
        </div>
      </div>

      <div class="pairing-stage pairing-stage--challenge">
        <!-- Left: 3 tool_use calls -->
        <div class="msg-col">
          <span class="col-head mono">ASSISTANT · 3 条并行 tool_use</span>
          <button
            v-for="call in CHALLENGE_CALLS"
            :key="call.id"
            type="button"
            class="wire-block wire-block--challenge"
            :class="{
              'is-focus': selectedSourceCall === call.id,
              'is-assigned': isCallAssigned(call.id),
            }"
            @click="selectedSourceCall = call.id"
          >
            <div class="wb-top mono">
              <span class="wb-type">{{ call.tool }}</span>
              <span class="wb-id">id: "{{ call.id }}"</span>
            </div>
            <code class="wb-code mono">{{ call.code }}</code>
          </button>
        </div>

        <!-- Center: Live dynamic SVG curves -->
        <div class="link-svg-wrap link-svg-wrap--challenge" aria-hidden="true">
          <svg viewBox="0 0 120 318" class="link-svg link-svg--challenge" preserveAspectRatio="none">
            <!-- Anchor dots -->
            <circle v-for="(y, i) in ROW_Y" :key="`l-${i}`" cx="4" :cy="y" r="3.5" class="link-dot link-dot--muted" />
            <circle v-for="(y, i) in ROW_Y" :key="`r-${i}`" cx="116" :cy="y" r="3.5" class="link-dot link-dot--muted" />

            <!-- Active user curves -->
            <g v-for="cv in challengeCurves" :key="cv.key">
              <path
                :d="cv.d"
                class="link-path"
                :class="cv.ok ? 'is-active' : 'is-broken'"
              />
              <circle cx="4" :cy="cv.y1" r="4" class="link-dot" :class="{ 'is-broken': !cv.ok }" />
              <circle cx="116" :cy="cv.y2" r="4" class="link-dot" :class="{ 'is-broken': !cv.ok }" />
              <g :transform="`translate(60, ${cv.midY})`">
                <circle
                  r="10"
                  :fill="cv.ok ? '#f0fdfa' : '#fff1f2'"
                  :stroke="cv.ok ? '#0f766e' : '#be123c'"
                  stroke-width="1.5"
                />
                <text
                  x="0"
                  y="3.5"
                  text-anchor="middle"
                  font-size="10.5"
                  font-weight="700"
                  :fill="cv.ok ? '#0f766e' : '#be123c'"
                  font-family="JetBrains Mono, monospace"
                >
                  {{ cv.ok ? '✓' : '×' }}
                </text>
              </g>
            </g>
          </svg>
        </div>

        <!-- Right: 3 shuffled tool_result cards -->
        <div class="msg-col">
          <span class="col-head mono">USER · 待填入 tool_use_id 的乱序结果</span>
          <div
            v-for="res in shuffledResults"
            :key="res.rid"
            class="wire-block wire-block--result wire-block--drop"
            :class="{
              'is-paired-ok': assignments[res.rid] && assignments[res.rid] === res.expectedCallId,
              'is-paired-wrong': assignments[res.rid] && assignments[res.rid] !== res.expectedCallId,
            }"
            role="button"
            tabindex="0"
            :aria-label="`将当前选中的 ${selectedSourceCall} 配对到此结果：${res.hintLabel}`"
            @click="onResultCardClick(res.rid)"
            @keydown.enter.prevent="onResultCardClick(res.rid)"
            @keydown.space.prevent="onResultCardClick(res.rid)"
          >
            <div class="wb-top mono">
              <span class="wb-type">tool_result</span>
              <span
                class="wb-id"
                :class="{
                  'wb-id--unset': !assignments[res.rid],
                  'wb-id--risk': assignments[res.rid] && assignments[res.rid] !== res.expectedCallId,
                }"
              >
                <template v-if="!assignments[res.rid]">tool_use_id: "???"</template>
                <template v-else-if="assignments[res.rid] === res.expectedCallId">
                  ✓ tool_use_id: "{{ assignments[res.rid] }}"
                </template>
                <template v-else>
                  × tool_use_id: "{{ assignments[res.rid] }}"
                </template>
              </span>
            </div>
            <code class="wb-code mono">{{ res.payload }}</code>
            <!-- Direct mobile-friendly ID picker buttons (>= 44px tap targets) -->
            <div class="pick-row" @click.stop>
              <span class="pick-hint mono">绑定 ID:</span>
              <button
                v-for="call in CHALLENGE_CALLS"
                :key="`${res.rid}-${call.id}`"
                type="button"
                class="pick-id-btn mono"
                :class="{
                  'is-picked-ok': assignments[res.rid] === call.id && call.id === res.expectedCallId,
                  'is-picked-wrong': assignments[res.rid] === call.id && call.id !== res.expectedCallId,
                }"
                :aria-pressed="assignments[res.rid] === call.id"
                @click="assignPair(res.rid, call.id)"
              >
                {{ call.id }}
              </button>
            </div>
          </div>
        </div>
      </div>
    </template>

    <!-- MODES 1-3: Original Inspection Board -->
    <div v-else class="pairing-stage">
      <!-- Assistant Column -->
      <div class="msg-col">
        <span class="col-head mono">ASSISTANT · 提出动作意图</span>
        <button
          type="button"
          class="wire-block"
          :class="{ 'is-focus': focusedCall === 'call_01' }"
          @click="focusedCall = 'call_01'"
        >
          <div class="wb-top mono">
            <span class="wb-type">tool_use</span>
            <span class="wb-id">id: "call_01"</span>
          </div>
          <code class="wb-code mono">read({ path: "src/auth.ts" })</code>
        </button>

        <button
          type="button"
          class="wire-block"
          :class="{
            'is-focus': focusedCall === 'call_02',
            'is-warn': mode === 'missing' || mode === 'schema_err',
          }"
          @click="focusedCall = 'call_02'"
        >
          <div class="wb-top mono">
            <span class="wb-type">tool_use</span>
            <span class="wb-id">id: "call_02"</span>
          </div>
          <code class="wb-code mono">
            {{ mode === 'schema_err' ? 'bash({ cmd: "npm test", timeout: "30s" })' : 'bash({ cmd: "npm test", timeout: 30000 })' }}
          </code>
        </button>
      </div>

      <!-- Center SVG Link Curves (desktop/tablet) -->
      <div class="link-svg-wrap" aria-hidden="true">
        <svg viewBox="0 0 120 176" class="link-svg" preserveAspectRatio="none">
          <!-- call_01 curve -->
          <path
            d="M 4 44 C 48 44, 72 44, 116 44"
            class="link-path"
            :class="{ 'is-active': focusedCall === 'call_01' }"
          />
          <circle cx="4" cy="44" r="3.5" class="link-dot" />
          <circle cx="116" cy="44" r="3.5" class="link-dot" />

          <!-- call_02 curve -->
          <path
            d="M 4 132 C 48 132, 72 132, 116 132"
            class="link-path"
            :class="{
              'is-active': focusedCall === 'call_02' && mode === 'normal',
              'is-broken': mode === 'missing',
              'is-warn': mode === 'schema_err',
            }"
          />
          <circle
            cx="4"
            cy="132"
            r="3.5"
            class="link-dot"
            :class="{ 'is-broken': mode === 'missing' }"
          />
          <circle
            v-if="mode !== 'missing'"
            cx="116"
            cy="132"
            r="3.5"
            class="link-dot"
            :class="{ 'is-warn': mode === 'schema_err' }"
          />
          <g v-else transform="translate(60, 132)">
            <circle r="11" fill="#fff1f2" stroke="#be123c" stroke-width="1.5" />
            <text
              x="0"
              y="4"
              text-anchor="middle"
              font-size="11"
              font-weight="700"
              fill="#be123c"
              font-family="JetBrains Mono, monospace"
            >
              ×
            </text>
          </g>
        </svg>
      </div>

      <!-- User Tool Results Column -->
      <div class="msg-col">
        <span class="col-head mono">USER · HARNESS 回填观察结果</span>
        <button
          type="button"
          class="wire-block wire-block--result"
          :class="{ 'is-focus': focusedCall === 'call_01' }"
          @click="focusedCall = 'call_01'"
        >
          <div class="wb-top mono">
            <span class="wb-type">tool_result</span>
            <span class="wb-id">tool_use_id: "call_01"</span>
          </div>
          <code class="wb-code mono">"42: const uid = req.user.id // 缺少判空"</code>
        </button>

        <div
          v-if="mode === 'missing'"
          class="wire-block wire-block--missing"
        >
          <div class="wb-top mono">
            <span class="wb-type wb-type--risk">MISSING RESULT</span>
            <span class="wb-id wb-id--risk">tool_use_id: "call_02" 未找到</span>
          </div>
          <code class="wb-code mono">HTTP 400: tool_use ids found without tool_result blocks</code>
        </div>

        <button
          v-else-if="mode === 'schema_err'"
          type="button"
          class="wire-block wire-block--error-result"
          :class="{ 'is-focus': focusedCall === 'call_02' }"
          @click="focusedCall = 'call_02'"
        >
          <div class="wb-top mono">
            <span class="wb-type wb-type--risk">is_error: true</span>
            <span class="wb-id">tool_use_id: "call_02"</span>
          </div>
          <code class="wb-code mono">"SCHEMA_ERR: timeout 需为整数(ms)，收到 \"30s\"。请传 30000"</code>
        </button>

        <button
          v-else
          type="button"
          class="wire-block wire-block--result"
          :class="{ 'is-focus': focusedCall === 'call_02' }"
          @click="focusedCall = 'call_02'"
        >
          <div class="wb-top mono">
            <span class="wb-type">tool_result</span>
            <span class="wb-id">tool_use_id: "call_02"</span>
          </div>
          <code class="wb-code mono">"[OFFLOADED → .harness-logs/] TAIL: FAIL auth.spec.ts:42"</code>
        </button>
      </div>
    </div>

    <!-- Live Diagnostic Caption -->
    <figcaption
      class="lab-verdict"
      :class="modeInfo.tone === 'risk' ? 'is-risk' : 'is-accent'"
      aria-live="polite"
    >
      <div class="verdict-top">
        <span class="verdict-pill mono">{{ modeInfo.status }}</span>
        <strong class="verdict-head">{{ modeInfo.headline }}</strong>
      </div>
      <p class="verdict-body">{{ modeInfo.detail }}</p>
      <p class="verdict-rule">{{ modeInfo.takeaway }}</p>
    </figcaption>
  </figure>
</template>

<style scoped>
.pairing-lab {
  margin: 24px 0 0;
  padding: 20px 22px;
  border-radius: var(--radius-md);
  background-color: var(--surface-canvas);
  border: 1px solid var(--border-subtle);
  min-width: 0;
  max-width: 100%;
}

.lab-top {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-end;
  gap: 12px;
  margin-bottom: 16px;
}

.lab-title {
  font-family: var(--font-display);
  font-size: 0.98rem;
  font-weight: 700;
  color: var(--ink-primary);
  margin: 4px 0 0;
}

.lab-title code {
  font-size: 0.86em;
  color: var(--accent-primary);
  background-color: var(--accent-primary-soft);
  padding: 1px 6px;
  border-radius: 4px;
}

.lab-tabs {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 6px;
  max-width: 100%;
}

.lab-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 44px;
  padding: 6px 12px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-strong);
  background-color: var(--surface-card);
  color: var(--ink-secondary);
  font-size: 0.8rem;
  font-weight: 600;
}

.lab-tab:hover {
  color: var(--ink-primary);
  border-color: var(--ink-primary);
}

.lab-tab.is-active {
  background-color: var(--accent-primary);
  border-color: var(--accent-primary);
  color: #ffffff;
}

.lab-tab.is-risk.is-active {
  background-color: #be123c;
  border-color: #be123c;
  color: #ffffff;
}

.lab-tab-code {
  font-size: 0.68rem;
  padding: 1px 5px;
  border-radius: 4px;
  background-color: var(--surface-subtle);
  color: var(--ink-muted);
}

.lab-tab.is-active .lab-tab-code {
  background-color: rgba(255, 255, 255, 0.2);
  color: #ffffff;
}

/* Challenge Toolbar */
.challenge-toolbar {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  margin-bottom: 12px;
}

.challenge-guide {
  font-size: 0.81rem;
  color: var(--ink-secondary);
}

.challenge-guide strong {
  color: var(--accent-primary);
  background-color: var(--accent-primary-soft);
  padding: 1px 6px;
  border-radius: 4px;
}

.challenge-actions {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 8px;
}

.ch-btn {
  min-height: 44px;
  padding: 6px 12px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-strong);
  background-color: var(--surface-canvas);
  color: var(--ink-primary);
  font-size: 0.78rem;
  font-weight: 600;
}

.ch-btn:hover {
  border-color: var(--ink-primary);
  background-color: var(--surface-subtle);
}

.ch-btn--primary {
  background-color: var(--ink-primary);
  border-color: var(--ink-primary);
  color: #ffffff;
}

.ch-btn--primary:hover {
  background-color: var(--accent-primary);
  border-color: var(--accent-primary);
}

.pairing-stage {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 88px minmax(0, 1fr);
  gap: 8px;
  align-items: stretch;
  margin-bottom: 14px;
}

.msg-col {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}

.col-head {
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.05em;
  color: var(--ink-muted);
}

.wire-block {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
  min-height: 74px;
  padding: 11px 13px;
  text-align: left;
  border-radius: var(--radius-sm);
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  border-left: 3px solid var(--ink-primary);
  min-width: 0;
}

.wire-block--challenge {
  min-height: 98px;
  justify-content: center;
}

.wire-block--drop {
  min-height: 98px;
  cursor: pointer;
}

.wire-block--result {
  border-left-color: var(--accent-primary);
}

.wire-block.is-focus {
  border-color: var(--accent-primary);
  background-color: var(--accent-primary-soft);
}

.wire-block.is-assigned {
  border-left-color: var(--accent-primary);
}

.wire-block.is-paired-ok {
  border-color: var(--accent-primary);
  border-left-color: var(--accent-primary);
  background-color: var(--accent-primary-soft);
}

.wire-block.is-paired-wrong {
  border-color: var(--risk-border);
  border-left-color: #be123c;
  background-color: var(--risk-bg);
}

.wire-block.is-warn {
  border-left-color: #be123c;
}

.wire-block--missing {
  border: 1.5px dashed #be123c;
  border-left-width: 3px;
  background-color: var(--risk-bg);
}

.wire-block--error-result {
  border-left-color: #be123c;
  background-color: #fff1f2;
  border-color: var(--risk-border);
}

.wb-top {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  font-size: 0.72rem;
}

.wb-type {
  font-weight: 700;
  color: var(--ink-primary);
}

.wb-type--risk {
  color: var(--risk-ink);
}

.wb-id {
  font-weight: 600;
  color: var(--accent-primary);
  background-color: var(--accent-primary-soft);
  padding: 1px 6px;
  border-radius: 4px;
}

.wb-id--unset {
  color: var(--ink-muted);
  background-color: var(--surface-subtle);
}

.wb-id--risk {
  color: var(--risk-ink);
  background-color: rgba(190, 18, 60, 0.12);
}

.wb-code {
  font-size: 0.75rem;
  line-height: 1.52;
  color: var(--ink-secondary);
  overflow-wrap: anywhere;
  word-break: break-word;
}

/* Direct mobile & desktop ID picker inside challenge result cards */
.pick-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 4px;
  padding-top: 6px;
  border-top: 1px dashed var(--border-subtle);
}

.pick-hint {
  font-size: 0.68rem;
  color: var(--ink-muted);
}

.pick-id-btn {
  min-height: 44px;
  min-width: 64px;
  padding: 4px 9px;
  border-radius: 6px;
  border: 1px solid var(--border-strong);
  background-color: var(--surface-canvas);
  color: var(--ink-secondary);
  font-size: 0.72rem;
  font-weight: 700;
}

.pick-id-btn:hover {
  border-color: var(--accent-primary);
  color: var(--ink-primary);
}

.pick-id-btn.is-picked-ok {
  background-color: var(--accent-primary);
  border-color: var(--accent-primary);
  color: #ffffff;
}

.pick-id-btn.is-picked-wrong {
  background-color: #be123c;
  border-color: #be123c;
  color: #ffffff;
}

.link-svg-wrap {
  display: flex;
  align-items: flex-end;
  padding-top: 22px;
}

.link-svg-wrap--challenge {
  align-items: stretch;
  padding-top: 24px;
}

.link-svg {
  width: 100%;
  height: 164px;
  display: block;
}

.link-svg--challenge {
  height: 100%;
  min-height: 314px;
}

.link-path {
  fill: none;
  stroke: var(--border-strong);
  stroke-width: 2;
  transition: stroke 0.2s ease, stroke-width 0.2s ease;
}

.link-path.is-active {
  stroke: var(--accent-primary);
  stroke-width: 2.8;
}

.link-path.is-broken {
  stroke: #be123c;
  stroke-dasharray: 5 4;
  stroke-width: 2.4;
}

.link-path.is-warn {
  stroke: #0f766e;
  stroke-dasharray: 4 3;
  stroke-width: 2.4;
}

.link-dot {
  fill: var(--accent-primary);
}

.link-dot--muted {
  fill: #d4d4d8;
}

.link-dot.is-broken {
  fill: #be123c;
}

.link-dot.is-warn {
  fill: #be123c;
}

.lab-verdict {
  padding: 13px 16px;
  border-radius: var(--radius-sm);
  border-left: 3px solid var(--accent-primary);
  background-color: var(--accent-primary-soft);
}

.lab-verdict.is-risk {
  border-left-color: #be123c;
  background-color: var(--risk-bg);
}

.verdict-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 5px;
}

.verdict-pill {
  font-size: 0.69rem;
  font-weight: 700;
  color: #ffffff;
  background-color: var(--accent-primary);
  padding: 2px 8px;
  border-radius: var(--radius-pill);
}

.lab-verdict.is-risk .verdict-pill {
  background-color: #be123c;
}

.verdict-head {
  font-size: 0.87rem;
  color: var(--ink-primary);
}

.verdict-body {
  font-size: 0.83rem;
  line-height: 1.66;
  color: var(--ink-secondary);
  margin-bottom: 6px;
}

.verdict-rule {
  font-size: 0.81rem;
  line-height: 1.6;
  font-weight: 600;
  color: var(--ink-primary);
}

.lab-verdict.is-risk .verdict-rule {
  color: var(--risk-ink);
}

@media (max-width: 720px) {
  .pairing-lab {
    padding: 16px 14px;
  }

  .pairing-stage {
    grid-template-columns: 1fr;
    gap: 12px;
  }

  .link-svg-wrap {
    display: none;
  }

  .lab-tabs {
    width: 100%;
    display: grid;
    grid-template-columns: 1fr;
  }

  .lab-tab {
    justify-content: space-between;
    width: 100%;
  }

  .challenge-actions {
    width: 100%;
    display: grid;
    grid-template-columns: 1fr 1fr;
  }

  .pick-row {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .pick-hint {
    grid-column: 1 / -1;
  }

  .pick-id-btn {
    min-width: 0;
    width: 100%;
  }
}

@media (prefers-reduced-motion: reduce) {
  .link-path {
    transition: none;
  }
}
</style>
