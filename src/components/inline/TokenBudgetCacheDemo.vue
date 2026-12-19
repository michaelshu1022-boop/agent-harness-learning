<script setup>
import { ref, computed } from 'vue'

const prefixTokens = ref(3000) // 1000 | 3000 | 6000
const turns = ref(5) // 2 | 5 | 10
const cacheHit = ref(true) // true = fixed prefix (90% discount), false = dynamic prefix (cache miss)

const PREFIX_OPTIONS = [
  { value: 1000, label: '1k tokens' },
  { value: 3000, label: '3k tokens' },
  { value: 6000, label: '6k tokens' },
]

const TURN_OPTIONS = [2, 5, 10]

// Reference Claude/Sonnet-class pricing ($/1M input tokens)
const BASE_PRICE_PER_M = 3.0
const CACHED_PRICE_PER_M = 0.3 // 90% discount
const INIT_USER_TOKENS = 300
const DELTA_PER_TURN = 450

const formatTokens = (n) => {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`
  return String(n)
}

const formatUsd = (usd) => `$${usd.toFixed(4)}`

const calc = computed(() => {
  const prefix = prefixTokens.value
  const nTurns = turns.value

  let totalInputTokens = 0
  let hitCachedTokens = 0
  let hitUncachedTokens = 0

  for (let t = 1; t <= nTurns; t++) {
    const dynamicLen = INIT_USER_TOKENS + (t - 1) * DELTA_PER_TURN
    const turnInput = prefix + dynamicLen
    totalInputTokens += turnInput

    if (t === 1) {
      hitUncachedTokens += turnInput
    } else {
      // Prior prefix + prior turns remain KV-cached; only the newly appended delta is uncached
      const cachedThisTurn = prefix + INIT_USER_TOKENS + (t - 2) * DELTA_PER_TURN
      hitCachedTokens += cachedThisTurn
      hitUncachedTokens += DELTA_PER_TURN
    }
  }

  const hitCostUsd =
    (hitUncachedTokens * BASE_PRICE_PER_M + hitCachedTokens * CACHED_PRICE_PER_M) / 1_000_000
  const missCostUsd = (totalInputTokens * BASE_PRICE_PER_M) / 1_000_000

  const multiplier = hitCostUsd > 0 ? missCostUsd / hitCostUsd : 1
  const savingsPct = missCostUsd > 0 ? Math.round(((missCostUsd - hitCostUsd) / missCostUsd) * 100) : 0
  const cacheSharePct =
    totalInputTokens > 0 ? Math.round((hitCachedTokens / totalInputTokens) * 100) : 0

  const activeCostUsd = cacheHit.value ? hitCostUsd : missCostUsd
  const activeCachedTokens = cacheHit.value ? hitCachedTokens : 0
  const activeUncachedTokens = cacheHit.value ? hitUncachedTokens : totalInputTokens

  // Bar widths normalized against missCostUsd (100%)
  const hitBarPct = missCostUsd > 0 ? Math.max(8, Math.round((hitCostUsd / missCostUsd) * 100)) : 100

  return {
    totalInputTokens,
    hitCachedTokens,
    hitUncachedTokens,
    hitCostUsd,
    missCostUsd,
    multiplier,
    savingsPct,
    cacheSharePct,
    activeCostUsd,
    activeCachedTokens,
    activeUncachedTokens,
    hitBarPct,
  }
})
</script>

<template>
  <figure class="inline-lab cache-lab" aria-label="交互实验：System 与 Tools 前缀长度、轮次与 Prefix Cache 成本对比">
    <div class="lab-head">
      <div>
        <span class="editorial-kicker mono">INLINE LAB · PROMPT ASSEMBLY &amp; PREFIX KV-CACHE</span>
        <h4 class="lab-title">调节前缀长度与对话轮次：亲测「固定前缀缓存命中」与「中途改前缀失效」的成本差</h4>
      </div>
      <span
        class="ratio-pill mono"
        :class="cacheHit ? 'is-teal' : 'is-rose'"
      >
        {{ cacheHit ? `节省 ${calc.savingsPct}% · 缓存命中 ${calc.cacheSharePct}%` : `成本飙升 ${calc.multiplier.toFixed(1)}× · 缓存全失` }}
      </span>
    </div>

    <!-- 3 Controls -->
    <div class="cache-controls">
      <div class="ctrl-group">
        <span class="ctrl-label mono">System + Tools 前缀长度</span>
        <div class="ctrl-pills" role="radiogroup" aria-label="选择系统与工具前缀长度">
          <button
            v-for="p in PREFIX_OPTIONS"
            :key="p.value"
            type="button"
            role="radio"
            :aria-checked="prefixTokens === p.value"
            class="c-pill mono"
            :class="{ 'is-active': prefixTokens === p.value }"
            @click="prefixTokens = p.value"
          >
            {{ p.label }}
          </button>
        </div>
      </div>

      <div class="ctrl-group">
        <span class="ctrl-label mono">对话轮次 · TURNS</span>
        <div class="ctrl-pills" role="radiogroup" aria-label="选择对话轮次">
          <button
            v-for="t in TURN_OPTIONS"
            :key="t"
            type="button"
            role="radio"
            :aria-checked="turns === t"
            class="c-pill mono"
            :class="{ 'is-active': turns === t }"
            @click="turns = t"
          >
            {{ t }} 轮
          </button>
        </div>
      </div>

      <div class="ctrl-group ctrl-group--wide">
        <span class="ctrl-label mono">Prefix Cache 状态 · KV PREFIX STABILITY</span>
        <div class="mode-switch" role="group" aria-label="切换前缀缓存命中或失效">
          <button
            type="button"
            class="mode-btn"
            :aria-pressed="cacheHit"
            :class="{ 'is-teal': cacheHit }"
            @click="cacheHit = true"
          >
            前缀固定 · 命中 90% 折扣
          </button>
          <button
            type="button"
            class="mode-btn"
            :aria-pressed="!cacheHit"
            :class="{ 'is-rose': !cacheHit }"
            @click="cacheHit = false"
          >
            动态修改前缀 · 缓存失效
          </button>
        </div>
      </div>
    </div>

    <!-- Side-by-Side Cost & Cached-Token Comparison Bars -->
    <div class="compare-board">
      <div class="compare-card" :class="{ 'is-selected-teal': cacheHit }">
        <div class="compare-head">
          <span class="compare-name">
            前缀固定（Cache HIT）
            <em v-if="cacheHit" class="active-tag mono">当前模式</em>
          </span>
          <strong class="compare-cost mono is-teal">{{ formatUsd(calc.hitCostUsd) }}</strong>
        </div>
        <div class="cost-bar-track">
          <div class="cost-bar-fill cost-bar-fill--teal" :style="{ width: `${calc.hitBarPct}%` }" />
        </div>
        <div class="token-breakdown mono">
          <span>缓存命中 {{ formatTokens(calc.hitCachedTokens) }} ({{ calc.cacheSharePct }}%)</span>
          <span>全价新增 {{ formatTokens(calc.hitUncachedTokens) }}</span>
        </div>
      </div>

      <div class="compare-card" :class="{ 'is-selected-rose': !cacheHit }">
        <div class="compare-head">
          <span class="compare-name">
            动态改前缀（Cache MISS）
            <em v-if="!cacheHit" class="active-tag active-tag--rose mono">当前模式</em>
          </span>
          <strong class="compare-cost mono is-rose">
            {{ formatUsd(calc.missCostUsd) }}
            <small class="mult-tag">({{ calc.multiplier.toFixed(1) }}×)</small>
          </strong>
        </div>
        <div class="cost-bar-track">
          <div class="cost-bar-fill cost-bar-fill--rose" style="width: 100%" />
        </div>
        <div class="token-breakdown mono">
          <span>缓存命中 0 (0%)</span>
          <span>全价重算 {{ formatTokens(calc.totalInputTokens) }} (100%)</span>
        </div>
      </div>
    </div>

    <!-- Compact Telemetry Summary -->
    <div class="meta-strip mono">
      <span>累计输入 {{ formatTokens(calc.totalInputTokens) }} tokens</span>
      <span>当前估算 {{ formatUsd(calc.activeCostUsd) }}</span>
      <span>参考单价 $3.00 / $0.30 per 1M</span>
    </div>

    <!-- Engineering Explanation -->
    <figcaption
      class="cache-verdict"
      :class="cacheHit ? 'is-teal' : 'is-rose'"
      aria-live="polite"
    >
      <template v-if="cacheHit">
        <strong>前缀保持字节级一致（Append-Only）：</strong>
        第 1 轮写入 <code class="mono">{{ formatTokens(prefixTokens) }}</code> 的 System + Tools
        前缀后，第 2–{{ turns }} 轮全部复用 KV Cache，缓存命中率达
        <strong class="mono">{{ calc.cacheSharePct }}%</strong>，输入费用较无缓存直降
        <strong class="mono">{{ calc.savingsPct }}%</strong>（差值
        <strong class="mono">{{ calc.multiplier.toFixed(1) }}×</strong>）。
      </template>
      <template v-else>
        <strong>中途改动前缀导致整段缓存失效：</strong>
        只要在 <code>system</code> 顶部塞入动态时间戳、随机请求 ID，或中途增删工具 Schema，就会使每轮
        <code class="mono">{{ formatTokens(prefixTokens) }}</code> 前缀与历史对话全部按全价重算，{{ turns }}
        轮输入成本直接放大至固定前缀的
        <strong class="mono">{{ calc.multiplier.toFixed(1) }}×</strong>！正确做法是将动态状态追加到
        <code>messages[]</code> 尾部。
      </template>
    </figcaption>
  </figure>
</template>

<style scoped>
.cache-lab {
  margin: 22px 0 0;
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
  align-items: flex-start;
  gap: 10px 14px;
  margin-bottom: 14px;
}

.lab-title {
  font-family: var(--font-display);
  font-size: 0.98rem;
  font-weight: 700;
  color: var(--ink-primary);
  margin: 4px 0 0;
}

.ratio-pill {
  font-size: 0.72rem;
  font-weight: 700;
  padding: 4px 11px;
  border-radius: var(--radius-pill);
  white-space: nowrap;
}

.ratio-pill.is-teal {
  color: #ffffff;
  background-color: var(--accent-primary);
}

.ratio-pill.is-rose {
  color: #ffffff;
  background-color: #be123c;
}

.cache-controls {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 0.85fr) minmax(0, 1.35fr);
  gap: 10px 14px;
  padding: 12px 14px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-canvas);
  border: 1px solid var(--border-subtle);
  margin-bottom: 14px;
}

.ctrl-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.ctrl-label {
  font-size: 0.67rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: var(--ink-muted);
}

.ctrl-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.c-pill {
  flex: 1 1 auto;
  min-height: 44px;
  padding: 0 9px;
  border-radius: 6px;
  border: 1px solid var(--border-strong);
  background-color: var(--surface-card);
  color: var(--ink-secondary);
  font-size: 0.75rem;
  font-weight: 700;
}

.c-pill:hover {
  border-color: var(--ink-primary);
  color: var(--ink-primary);
}

.c-pill.is-active {
  background-color: var(--ink-primary);
  border-color: var(--ink-primary);
  color: #ffffff;
}

.mode-switch {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  padding: 3px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-subtle);
  border: 1px solid var(--border-subtle);
}

.mode-btn {
  min-height: 44px;
  padding: 6px 8px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--ink-secondary);
  font-size: 0.76rem;
  font-weight: 600;
  line-height: 1.3;
}

.mode-btn.is-teal {
  background-color: var(--accent-primary);
  color: #ffffff;
}

.mode-btn.is-rose {
  background-color: #be123c;
  color: #ffffff;
}

/* Comparison Board */
.compare-board {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 10px;
}

.compare-card {
  padding: 13px 15px;
  border-radius: var(--radius-sm);
  background-color: var(--surface-canvas);
  border: 1px solid var(--border-subtle);
  transition: border-color 0.2s ease, background-color 0.2s ease;
  min-width: 0;
}

.compare-card.is-selected-teal {
  border-color: var(--accent-primary);
  background-color: var(--accent-primary-soft);
}

.compare-card.is-selected-rose {
  border-color: #be123c;
  background-color: var(--risk-bg);
}

.compare-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  margin-bottom: 10px;
}

.compare-name {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 0.83rem;
  font-weight: 700;
  color: var(--ink-primary);
}

.active-tag {
  font-style: normal;
  font-size: 0.65rem;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 4px;
  color: var(--accent-primary);
  background-color: #ffffff;
  border: 1px solid var(--accent-primary-border);
}

.active-tag--rose {
  color: var(--risk-ink);
  border-color: var(--risk-border);
}

.compare-cost {
  font-size: 0.96rem;
  font-weight: 700;
}

.compare-cost.is-teal {
  color: var(--accent-primary);
}

.compare-cost.is-rose {
  color: var(--risk-ink);
}

.mult-tag {
  font-size: 0.74rem;
  font-weight: 700;
}

.cost-bar-track {
  width: 100%;
  height: 14px;
  border-radius: 999px;
  background-color: #e4e4e7;
  overflow: hidden;
  margin-bottom: 8px;
}

.cost-bar-fill {
  height: 100%;
  border-radius: 999px;
  transition: width 0.26s cubic-bezier(0.22, 1, 0.36, 1);
}

.cost-bar-fill--teal {
  background-color: #0f766e;
}

.cost-bar-fill--rose {
  background-color: #be123c;
}

.token-breakdown {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 4px 10px;
  font-size: 0.7rem;
  color: var(--ink-secondary);
}

.meta-strip {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 6px 14px;
  padding: 8px 12px;
  border-radius: 6px;
  background-color: var(--surface-subtle);
  font-size: 0.71rem;
  color: var(--ink-secondary);
  margin-bottom: 12px;
}

.cache-verdict {
  padding: 13px 16px;
  border-radius: var(--radius-sm);
  border-left: 3px solid var(--accent-primary);
  background-color: var(--accent-primary-soft);
  font-size: 0.84rem;
  line-height: 1.68;
  color: var(--ink-secondary);
}

.cache-verdict.is-rose {
  border-left-color: #be123c;
  background-color: var(--risk-bg);
}

.cache-verdict strong {
  color: var(--ink-primary);
}

.cache-verdict.is-rose strong {
  color: var(--risk-ink);
}

.cache-verdict code {
  font-family: var(--font-mono);
  font-size: 0.78rem;
  padding: 1px 5px;
  border-radius: 4px;
  background-color: rgba(255, 255, 255, 0.82);
  color: var(--ink-primary);
}

@media (max-width: 920px) {
  .cache-controls {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 720px) {
  .cache-lab {
    padding: 16px 14px;
  }

  .compare-board {
    grid-template-columns: 1fr;
  }
}

@media (prefers-reduced-motion: reduce) {
  .cost-bar-fill,
  .compare-card {
    transition: none;
  }
}
</style>
