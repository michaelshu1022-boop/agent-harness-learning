<script setup>
import { ref, computed } from 'vue'

const round = ref(4) // 1..6
const compactionOn = ref(true)

const ROUNDS_ON = [
  {
    r: 1,
    label: '第 1 轮 · 读目录与定位',
    system: 8,
    summary: 0,
    turns: 10,
    logs: 4,
    event: '稳定前缀（System + 4 工具）命中缓存；模型读目录与目标文件，窗口清爽。',
    survived: ['System 不可变约束 + 4 工具契约', '用户任务目标与 Done Criteria'],
    status: 'HEALTHY',
    tone: 'teal',
  },
  {
    r: 2,
    label: '第 2 轮 · 局部修改源码',
    system: 8,
    summary: 0,
    turns: 20,
    logs: 6,
    event: '模型调用 edit 修改 src/auth.ts；上下文处于高信噪比甜点区。',
    survived: ['System 约束', 'src/auth.ts:42-68 已验证行号与改动意图'],
    status: 'HEALTHY',
    tone: 'teal',
  },
  {
    r: 3,
    label: '第 3 轮 · 跑测产出 3,200 行日志',
    system: 8,
    summary: 0,
    turns: 30,
    logs: 8,
    event: '触发大输出卸载：3,200 行原始日志完整落盘至 .harness-logs/step-03.log，窗口仅回填前 15 行 + 后 25 行堆栈与文件指针（省下 ~30% 窗口）。',
    survived: ['System 约束', '日志指针 .harness-logs/step-03.log', '核心报错：auth.spec.ts:67 TypeError'],
    status: 'OFFLOADED',
    tone: 'teal',
  },
  {
    r: 4,
    label: '第 4 轮 · 触及 78% 水位 → 触发自动压缩',
    system: 8,
    summary: 14,
    turns: 12,
    logs: 4,
    event: '组装载荷前探测到上下文将逼近 80% 阈值：Compactor 将第 1–3 轮旧轨迹折叠为结构化 Summary 块并保留配对边界，水位瞬间回落至 38%。',
    survived: [
      'System 不可变护栏与任务契约（原样保留）',
      '当前计划与已完成/未完成子项',
      '已核实路径与行号：src/auth.ts:42、auth.spec.ts:67',
      '未解决失败项与 .harness-logs/step-03.log 指针',
    ],
    status: 'COMPACTED',
    tone: 'teal',
  },
  {
    r: 5,
    label: '第 5 轮 · 精准二修与复测',
    system: 8,
    summary: 14,
    turns: 22,
    logs: 6,
    event: '模型基于高密度摘要继续修正空指针分支，复跑单测全绿（成功静默，仅回传精炼 PASS 摘要）。',
    survived: ['System 约束', '结构化阶段摘要', '最近 2 轮干净工具调用记录'],
    status: 'HEALTHY',
    tone: 'teal',
  },
  {
    r: 6,
    label: '第 6 轮 · 终检放行并交付',
    system: 8,
    summary: 14,
    turns: 28,
    logs: 6,
    event: '总占用稳定在 56%，全程未越过 80% 警戒线，注意力无衰减，终检通过并干净交付。',
    survived: ['完整交付结论', '可回放 JSONL 轨迹与外部日志原文'],
    status: 'DELIVERED',
    tone: 'teal',
  },
]

const ROUNDS_OFF = [
  {
    r: 1,
    label: '第 1 轮 · 读目录与定位',
    system: 8,
    summary: 0,
    turns: 10,
    logs: 4,
    event: '起步阶段看起来与开启压缩无异，问题往往在长程任务中后段才集中爆发。',
    survived: ['System 约束', '早期上下文'],
    status: 'OK',
    tone: 'teal',
  },
  {
    r: 2,
    label: '第 2 轮 · 局部修改源码',
    system: 8,
    summary: 0,
    turns: 22,
    logs: 8,
    event: '完整旧文件内容与工具返回全部原样堆积进 messages[]。',
    survived: ['全部原始轮次（未裁剪）'],
    status: 'GROWING',
    tone: 'teal',
  },
  {
    r: 3,
    label: '第 3 轮 · 3,200 行日志直灌窗口',
    system: 8,
    summary: 0,
    turns: 30,
    logs: 36,
    event: '未启用大输出卸载：3,200 行冗长日志一次性灌入对话历史，瞬间吞掉 36% 窗口。',
    survived: ['被海量日志淹没的 System 约束'],
    status: 'NOISE SPIKE',
    tone: 'rose',
  },
  {
    r: 4,
    label: '第 4 轮 · 突破 80% → 出现 Context Rot',
    system: 8,
    summary: 0,
    turns: 42,
    logs: 38,
    event: '窗口占用飙升至 88%：虽未硬报错，但关键约束被海量噪音稀释，模型开始忘记早先约定并重复修改同一文件。',
    survived: ['注意力严重分散（Context Rot）'],
    status: 'CONTEXT ROT',
    tone: 'rose',
  },
  {
    r: 5,
    label: '第 5 轮 · 逼近硬上限（99%）',
    system: 8,
    summary: 0,
    turns: 51,
    logs: 40,
    event: '窗口几乎填满，推理退化加剧，模型急于草率输出 end_turn（上下文焦虑）或漏掉边界用例。',
    survived: ['仅剩 1% 输出余量'],
    status: 'CRITICAL 99%',
    tone: 'rose',
  },
  {
    r: 6,
    label: '第 6 轮 · 窗口溢出崩溃（112%）',
    system: 8,
    summary: 0,
    turns: 60,
    logs: 44,
    event: 'HTTP 400 context_length_exceeded：请求超过模型最大上下文窗口，长程任务中途崩盘且未生成交接件。',
    survived: ['任务中断 · 半成品残留在工作区'],
    status: 'OVERFLOW 400',
    tone: 'rose',
  },
]

const current = computed(() => {
  const list = compactionOn.value ? ROUNDS_ON : ROUNDS_OFF
  return list[round.value - 1] || list[0]
})

const totalPct = computed(
  () => current.value.system + current.value.summary + current.value.turns + current.value.logs
)

const displayPct = (val) => {
  const scale = totalPct.value > 100 ? 100 / totalPct.value : 1
  return `${Math.max(0, val * scale)}%`
}
</script>

<template>
  <figure class="inline-lab compaction-lab" aria-label="交互演示：上下文窗口水位、80% 压缩阈值与大输出卸载对比">
    <div class="lab-header">
      <div>
        <span class="editorial-kicker mono">INLINE LAB · CONTEXT WINDOW &amp; COMPACTION</span>
        <h4 class="lab-title">拖动轮次对比：自动压缩 + 大日志卸载 ON vs OFF</h4>
      </div>

      <div class="toggle-group" role="group" aria-label="切换自动压缩与卸载开关">
        <button
          type="button"
          class="toggle-btn"
          :aria-pressed="compactionOn"
          :class="{ 'is-on': compactionOn }"
          @click="compactionOn = true"
        >
          自动压缩 &amp; 卸载 ON
        </button>
        <button
          type="button"
          class="toggle-btn"
          :aria-pressed="!compactionOn"
          :class="{ 'is-off': !compactionOn }"
          @click="compactionOn = false"
        >
          关闭治理 OFF
        </button>
      </div>
    </div>

    <!-- Round Stepper + Range Slider -->
    <div class="round-controls">
      <div class="round-pills" role="tablist" aria-label="选择执行轮次">
        <button
          v-for="r in 6"
          :key="r"
          type="button"
          role="tab"
          :aria-selected="round === r"
          class="r-pill mono"
          :class="{
            'is-active': round === r,
            'is-warn': !compactionOn && r >= 4 && round === r,
          }"
          @click="round = r"
        >
          R{{ r }}
        </button>
      </div>
      <label class="slider-wrap">
        <span class="sr-only">拖动选择轮次（第 1 轮到第 6 轮）</span>
        <input
          v-model.number="round"
          type="range"
          min="1"
          max="6"
          step="1"
          class="round-slider"
        />
      </label>
    </div>

    <!-- Context Window Bar Meter with 80% Threshold -->
    <div class="meter-panel">
      <div class="meter-top">
        <span class="meter-label">{{ current.label }}</span>
        <span
          class="meter-pct mono"
          :class="totalPct >= 80 ? 'is-rose' : 'is-teal'"
        >
          {{ totalPct }}% 窗口占用 · {{ current.status }}
        </span>
      </div>

      <div class="bar-frame">
        <div class="bar-track" :class="{ 'is-overflow': totalPct > 100 }">
          <span
            class="seg seg--system"
            :style="{ width: displayPct(current.system) }"
            title="System + Tools 固定前缀"
          />
          <span
            v-if="current.summary > 0"
            class="seg seg--summary"
            :style="{ width: displayPct(current.summary) }"
            title="结构化压缩摘要 + 文件指针"
          />
          <span
            class="seg seg--turns"
            :style="{ width: displayPct(current.turns) }"
            title="对话轮次与工具轨迹"
          />
          <span
            class="seg seg--logs"
            :class="{ 'is-bloat': !compactionOn && current.logs >= 30 }"
            :style="{ width: displayPct(current.logs) }"
            title="Shell / 测试输出日志"
          />
        </div>
        <!-- 80% threshold marker -->
        <div class="threshold-line" style="left: 80%">
          <span class="threshold-tag mono">80% 压缩阈值</span>
        </div>
      </div>

      <div class="meter-legend">
        <span class="lg-item"><i class="dot dot--sys" />System + Tools ({{ current.system }}%)</span>
        <span v-if="current.summary > 0" class="lg-item">
          <i class="dot dot--sum" />压缩摘要块 ({{ current.summary }}%)
        </span>
        <span class="lg-item"><i class="dot dot--turns" />历史轮次 ({{ current.turns }}%)</span>
        <span class="lg-item">
          <i class="dot" :class="!compactionOn && current.logs >= 30 ? 'dot--bloat' : 'dot--logs'" />
          Shell 日志 ({{ current.logs }}%)
        </span>
      </div>
    </div>

    <!-- Live Explanation & What Survived Compaction -->
    <figcaption
      class="compaction-readout"
      :class="current.tone === 'rose' ? 'is-rose' : 'is-teal'"
      aria-live="polite"
    >
      <p class="event-text">{{ current.event }}</p>
      <div class="survived-strip">
        <span class="survived-kicker mono">
          {{ compactionOn ? 'MUST SURVIVE · 当前窗口核心保活信息' : 'ATTENTION STATE · 当前窗口状态' }}
        </span>
        <ul class="survived-chips">
          <li v-for="(item, idx) in current.survived" :key="idx">{{ item }}</li>
        </ul>
      </div>
    </figcaption>
  </figure>
</template>

<style scoped>
.compaction-lab {
  margin: 24px 0 32px;
  padding: 20px 22px;
  border-radius: var(--radius-md);
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  min-width: 0;
  max-width: 100%;
}

.lab-header {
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

.toggle-group {
  display: inline-flex;
  padding: 3px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-subtle);
  border: 1px solid var(--border-subtle);
  gap: 4px;
  max-width: 100%;
}

.toggle-btn {
  min-height: 44px;
  padding: 6px 12px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--ink-secondary);
  font-size: 0.79rem;
  font-weight: 600;
}

.toggle-btn.is-on {
  background-color: var(--accent-primary);
  color: #ffffff;
}

.toggle-btn.is-off {
  background-color: #be123c;
  color: #ffffff;
}

.round-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
}

.round-pills {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 6px;
}

.r-pill {
  min-width: 44px;
  min-height: 44px;
  padding: 0 10px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-strong);
  background-color: var(--surface-canvas);
  color: var(--ink-secondary);
  font-size: 0.78rem;
  font-weight: 700;
}

.r-pill.is-active {
  background-color: var(--ink-primary);
  border-color: var(--ink-primary);
  color: #ffffff;
}

.r-pill.is-warn {
  background-color: #be123c;
  border-color: #be123c;
  color: #ffffff;
}

.slider-wrap {
  flex: 1 1 180px;
  display: flex;
  align-items: center;
  min-width: 0;
}

.round-slider {
  width: 100%;
  accent-color: var(--accent-primary);
  cursor: pointer;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
}

.meter-panel {
  padding: 14px 16px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-canvas);
  border: 1px solid var(--border-subtle);
  margin-bottom: 14px;
}

.meter-top {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 24px;
}

.meter-label {
  font-size: 0.88rem;
  font-weight: 700;
  color: var(--ink-primary);
}

.meter-pct {
  font-size: 0.75rem;
  font-weight: 700;
  padding: 3px 9px;
  border-radius: var(--radius-pill);
}

.meter-pct.is-teal {
  color: var(--accent-primary);
  background-color: var(--accent-primary-soft);
  border: 1px solid var(--accent-primary-border);
}

.meter-pct.is-rose {
  color: var(--risk-ink);
  background-color: var(--risk-bg);
  border: 1px solid var(--risk-border);
}

.bar-frame {
  position: relative;
  margin-bottom: 12px;
}

.bar-track {
  display: flex;
  width: 100%;
  height: 26px;
  border-radius: 6px;
  overflow: hidden;
  background-color: #e4e4e7;
  border: 1px solid var(--border-strong);
}

.bar-track.is-overflow {
  border-color: #be123c;
  box-shadow: 0 0 0 2px rgba(190, 18, 60, 0.16);
}

.seg {
  height: 100%;
  transition: width 0.28s cubic-bezier(0.22, 1, 0.36, 1);
}

.seg--system {
  background-color: #18181b;
}

.seg--summary {
  background-color: #0f766e;
}

.seg--turns {
  background-color: #71717a;
}

.seg--logs {
  background-color: #5eead4;
}

.seg--logs.is-bloat {
  background-color: #be123c;
}

.threshold-line {
  position: absolute;
  top: -18px;
  bottom: -4px;
  width: 0;
  border-left: 1.5px dashed #be123c;
  pointer-events: none;
}

.threshold-tag {
  position: absolute;
  top: -2px;
  right: 4px;
  font-size: 0.66rem;
  font-weight: 700;
  color: #be123c;
  white-space: nowrap;
}

.meter-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 16px;
  font-size: 0.77rem;
  color: var(--ink-secondary);
}

.lg-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.dot {
  width: 9px;
  height: 9px;
  border-radius: 2px;
  display: inline-block;
}

.dot--sys {
  background-color: #18181b;
}

.dot--sum {
  background-color: #0f766e;
}

.dot--turns {
  background-color: #71717a;
}

.dot--logs {
  background-color: #5eead4;
}

.dot--bloat {
  background-color: #be123c;
}

.compaction-readout {
  padding: 14px 16px;
  border-radius: var(--radius-sm);
  border-left: 3px solid var(--accent-primary);
  background-color: var(--accent-primary-soft);
}

.compaction-readout.is-rose {
  border-left-color: #be123c;
  background-color: var(--risk-bg);
}

.event-text {
  font-size: 0.87rem;
  line-height: 1.7;
  color: var(--ink-primary);
  margin-bottom: 10px;
}

.survived-strip {
  padding-top: 9px;
  border-top: 1px solid rgba(15, 118, 110, 0.18);
}

.compaction-readout.is-rose .survived-strip {
  border-top-color: rgba(190, 18, 60, 0.18);
}

.survived-kicker {
  display: block;
  font-size: 0.68rem;
  font-weight: 700;
  color: var(--accent-primary);
  margin-bottom: 6px;
}

.compaction-readout.is-rose .survived-kicker {
  color: var(--risk-ink);
}

.survived-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.survived-chips li {
  font-size: 0.78rem;
  color: var(--ink-primary);
  background-color: rgba(255, 255, 255, 0.86);
  border: 1px solid var(--border-subtle);
  padding: 3px 9px;
  border-radius: 5px;
}

@media (max-width: 720px) {
  .compaction-lab {
    padding: 16px 14px;
  }

  .toggle-group {
    width: 100%;
    display: grid;
    grid-template-columns: 1fr 1fr;
  }

  .round-pills {
    width: 100%;
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
  }

  .r-pill {
    min-width: 0;
    padding: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .seg {
    transition: none;
  }
}
</style>
