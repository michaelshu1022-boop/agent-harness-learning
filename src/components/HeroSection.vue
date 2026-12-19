<script setup>
import { ref, computed, nextTick } from 'vue'
import gsap from 'gsap'
import { MENTAL_MODEL_LAYERS } from '../data/part1Data'

const selectedLayerId = ref('loop-tools')
const detailPanelRef = ref(null)

const selectedLayer = computed(
  () => MENTAL_MODEL_LAYERS.find((item) => item.id === selectedLayerId.value) || MENTAL_MODEL_LAYERS[0]
)

const selectLayer = async (id) => {
  if (id === selectedLayerId.value) return
  selectedLayerId.value = id
  await nextTick()
  if (detailPanelRef.value && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    gsap.fromTo(
      detailPanelRef.value,
      { opacity: 0, y: 10 },
      { opacity: 1, y: 0, duration: 0.36, ease: 'power4.out' }
    )
  }
}
</script>

<template>
  <section id="top" class="hero">
    <div class="container">
      <!-- Editorial Monograph Front-Matter Colophon Rule -->
      <div class="colophon-bar hero-anim">
        <span class="colophon-kicker mono">AGENT HARNESS · 交互式技术专著</span>
        <span class="colophon-meta mono">SYSTEMS MONOGRAPH · 4 CHAPTERS &amp; INTERACTIVE LABS</span>
      </div>

      <div class="hero-grid">
        <div class="hero-copy">
          <h1 class="hero-title hero-anim">
            Agent Harness
            <span class="title-inline-chip mono" aria-hidden="true">Model + Harness</span>
            学习指南
          </h1>

          <p class="hero-lead hero-anim">
            同一个大模型，在聊天框里只能“给你提建议”，装上 <strong>Agent Harness</strong> 后就能自己读代码、跑命令、看报错、反复改到测试通过——Harness 就是包裹在模型之外、让它安全干活的运行时与控制外骨骼。
          </p>

          <p class="hero-scope hero-anim">
            本指南串联“从懂原理到亲手做出”的完整闭环：先建立概念直觉并附一手来源核验，再以动态消息栈拆解<strong>7 步执行闭环</strong>，梳理区分 <strong>MVP 与生产进阶</strong> 的设计路线，解剖极简派标杆 <strong>Pi Agent</strong>，最后通过场景裁剪、约 <strong>220 行零框架 TypeScript 最小内核</strong>、红队攻防对照与 <code>HARNESS_SPEC.md</code> 导出一站式开工。
          </p>

          <!-- Single Primary CTA -->
          <div class="hero-actions hero-anim">
            <a href="#part-1" class="btn-primary">开始系统学习</a>
          </div>

          <!-- Editorial Front-Matter Table of Contents -->
          <nav class="hero-toc hero-anim" aria-label="本页章节导览">
            <span class="toc-heading mono">CONTENTS · 全书导览</span>
            <div class="toc-grid">
              <a href="#part-1" class="toc-link">
                <span class="toc-code mono">01</span>
                <span class="toc-label">核心认知与来源对照</span>
              </a>
              <a href="#execution-flow" class="toc-link">
                <span class="toc-code mono">FLOW</span>
                <span class="toc-label">7 步端到端执行链路</span>
              </a>
              <a href="#playground" class="toc-link">
                <span class="toc-code mono">PLAY</span>
                <span class="toc-label">交互沙盒与模型调用可视化</span>
              </a>
              <a href="#part-2" class="toc-link">
                <span class="toc-code mono">02</span>
                <span class="toc-label">从零到一设计与验收</span>
              </a>
              <a href="#part-3" class="toc-link">
                <span class="toc-code mono">03</span>
                <span class="toc-label">彻底吃透 Pi Agent</span>
              </a>
              <a href="#part-4" class="toc-link toc-link--capstone">
                <span class="toc-code mono">04</span>
                <span class="toc-label">动手打造最小 Harness</span>
              </a>
            </div>
          </nav>
        </div>

        <!-- Architectural Plate: Core Identity & Layered Mental Model -->
        <aside class="hero-plate hero-anim" aria-label="Agent 组成公式与分层心智模型">
          <div class="equation-block">
            <div class="plate-caption-row">
              <span class="equation-label mono">FIG 0.1 · CORE IDENTITY</span>
              <span class="equation-note">核心组成公式</span>
            </div>
            <div class="equation-row">
              <span class="eq-term eq-agent">Agent</span>
              <span class="eq-op" aria-hidden="true">=</span>
              <span class="eq-term eq-model">Model<small>推理大脑</small></span>
              <span class="eq-op" aria-hidden="true">+</span>
              <span class="eq-term eq-harness">Harness<small>运行时与控制系统</small></span>
            </div>
          </div>

          <div class="layer-explorer">
            <div class="explorer-header">
              <div class="explorer-title-group">
                <span class="mono explorer-title">FIG 0.2 · 分层心智模型</span>
                <span class="explorer-meta-pill">教学综合模型</span>
              </div>
              <span class="explorer-loop mono">Reason → Act → Observe → Guard</span>
            </div>

            <div class="layer-stack" role="tablist" aria-label="Agent Harness 架构层级">
              <button
                v-for="layer in MENTAL_MODEL_LAYERS"
                :key="layer.id"
                type="button"
                role="tab"
                :aria-selected="selectedLayerId === layer.id"
                class="layer-item"
                :class="{
                  'is-selected': selectedLayerId === layer.id,
                  'is-core': layer.id === 'model',
                }"
                @click="selectLayer(layer.id)"
              >
                <span class="layer-order mono">{{ layer.order }}</span>
                <span class="layer-body">
                  <span class="layer-name">{{ layer.name }}</span>
                  <span class="layer-role">{{ layer.role }}</span>
                </span>
              </button>
            </div>

            <div
              ref="detailPanelRef"
              class="layer-detail"
              :class="{ 'layer-detail--core': selectedLayer.id === 'model' }"
              role="tabpanel"
            >
              <div class="detail-top">
                <strong class="detail-title">{{ selectedLayer.name }}</strong>
                <span class="detail-tag">{{ selectedLayer.scopeTag }}</span>
              </div>
              <p class="detail-summary">{{ selectedLayer.summary }}</p>
              <p class="detail-missing">
                <span class="missing-label">缺少这一层会怎样：</span>{{ selectedLayer.withoutIt }}
              </p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  </section>
</template>

<style scoped>
.hero {
  padding: clamp(1.75rem, 3.6vw, 3rem) 0 clamp(3.25rem, 5.5vw, 4.75rem);
}

/* Front-matter colophon rule */
.colophon-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 18px;
  padding-bottom: 14px;
  margin-bottom: clamp(1.75rem, 3.5vw, 2.75rem);
  border-bottom: 1px solid var(--border-subtle);
}

.colophon-kicker {
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  color: var(--accent-primary);
}

.colophon-meta {
  font-size: 0.72rem;
  letter-spacing: 0.06em;
  color: var(--ink-muted);
}

.hero-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.06fr) minmax(0, 0.94fr);
  gap: clamp(2.25rem, 4.8vw, 4.25rem);
  align-items: start;
}

.hero-copy {
  min-width: 0;
}

.hero-title {
  font-size: clamp(2.05rem, 3.45vw, 3.05rem);
  font-weight: 700;
  line-height: 1.2;
  letter-spacing: -0.03em;
  text-wrap: balance;
  margin-bottom: 22px;
}

.title-inline-chip {
  display: inline-flex;
  align-items: center;
  vertical-align: middle;
  font-size: 0.35em;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: var(--accent-primary);
  background-color: var(--accent-primary-soft);
  border: 1px solid var(--accent-primary-border);
  padding: 0.36em 0.72em;
  border-radius: var(--radius-pill);
  margin: 0 0.14em;
  transform: translateY(-0.14em);
  max-width: 100%;
}

.hero-lead {
  font-size: 1.06rem;
  line-height: 1.84;
  color: var(--ink-primary);
  max-width: var(--measure-prose);
  margin-bottom: 16px;
}

.hero-scope {
  font-size: 0.97rem;
  line-height: 1.84;
  color: var(--ink-secondary);
  max-width: var(--measure-prose);
  margin-bottom: 28px;
}

.hero-scope strong {
  color: var(--ink-primary);
  font-weight: 600;
}

.hero-scope code {
  font-family: var(--font-mono);
  font-size: 0.85em;
  color: var(--ink-primary);
  background-color: var(--surface-subtle);
  border: 1px solid var(--border-subtle);
  padding: 1px 6px;
  border-radius: 5px;
  overflow-wrap: anywhere;
}

.hero-actions {
  margin-bottom: 32px;
}

.btn-primary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 46px;
  padding: 11px 26px;
  border-radius: var(--radius-sm);
  background-color: var(--accent-primary);
  color: #ffffff;
  border: 1px solid var(--accent-primary);
  font-size: 0.94rem;
  font-weight: 600;
  letter-spacing: 0.015em;
}

.btn-primary:hover {
  background-color: var(--accent-primary-hover);
  border-color: var(--accent-primary-hover);
  color: #ffffff;
  transform: translateY(-1px);
}

/* Book-style front-matter TOC */
.hero-toc {
  padding-top: 18px;
  border-top: 1px solid var(--border-subtle);
  max-width: 580px;
}

.toc-heading {
  display: block;
  font-size: 0.7rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  color: var(--ink-muted);
  margin-bottom: 10px;
}

.toc-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 2px 22px;
}

.toc-link {
  display: flex;
  align-items: center;
  gap: 9px;
  min-height: 38px;
  padding: 6px 0;
  border-bottom: 1px solid rgba(228, 228, 231, 0.55);
  font-size: 0.86rem;
  font-weight: 400;
  color: var(--ink-secondary);
  min-width: 0;
}

.toc-code {
  font-size: 0.7rem;
  font-weight: 600;
  color: var(--accent-primary);
  min-width: 34px;
  flex-shrink: 0;
}

.toc-label {
  overflow-wrap: break-word;
}

.toc-link:hover {
  color: var(--ink-primary);
  border-bottom-color: var(--accent-primary-border);
}

.toc-link--capstone {
  color: var(--ink-primary);
  font-weight: 500;
}

.toc-link--capstone:hover {
  color: var(--accent-primary);
}

/* Architectural Monograph Plate (flat, hairline-framed, no heavy card shadow) */
.hero-plate {
  min-width: 0;
  padding: 20px 0 6px clamp(1.5rem, 3vw, 2.5rem);
  border-left: 1px solid var(--border-subtle);
}

.equation-block {
  padding-bottom: 22px;
  margin-bottom: 22px;
  border-bottom: 1px solid var(--border-subtle);
}

.plate-caption-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 12px;
}

.equation-label {
  font-size: 0.71rem;
  font-weight: 600;
  letter-spacing: 0.07em;
  color: var(--ink-muted);
}

.equation-note {
  font-size: 0.76rem;
  color: var(--ink-muted);
}

.equation-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 9px;
}

.eq-term {
  display: inline-flex;
  flex-direction: column;
  padding: 7px 13px;
  border-radius: 6px;
  font-family: var(--font-mono);
  font-size: 0.9rem;
  font-weight: 600;
  line-height: 1.25;
}

.eq-term small {
  font-family: var(--font-sans);
  font-size: 0.72rem;
  font-weight: 400;
  opacity: 0.84;
  margin-top: 2px;
}

.eq-agent {
  background-color: var(--ink-primary);
  color: #ffffff;
}

.eq-model {
  background-color: var(--surface-card);
  color: var(--ink-primary);
  border: 1px solid var(--border-strong);
}

.eq-harness {
  background-color: var(--accent-primary-soft);
  color: var(--accent-primary);
  border: 1px solid var(--accent-primary-border);
}

.eq-op {
  font-family: var(--font-mono);
  font-weight: 600;
  color: var(--ink-muted);
}

.explorer-header {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 6px 12px;
  margin-bottom: 12px;
}

.explorer-title-group {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.explorer-title {
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  color: var(--ink-secondary);
}

.explorer-meta-pill {
  font-size: 0.7rem;
  font-weight: 500;
  color: var(--synthesis-ink);
  background-color: var(--synthesis-bg);
  border: 1px solid var(--synthesis-border);
  padding: 1px 8px;
  border-radius: var(--radius-pill);
}

.explorer-loop {
  font-size: 0.7rem;
  color: var(--accent-primary);
  opacity: 0.9;
}

/* Hairline architectural stack instead of heavy boxed cards */
.layer-stack {
  display: flex;
  flex-direction: column;
  border-top: 1px solid var(--border-subtle);
  margin-bottom: 18px;
}

.layer-item {
  display: grid;
  grid-template-columns: 48px minmax(0, 1fr);
  column-gap: 12px;
  align-items: center;
  min-height: 54px;
  text-align: left;
  padding: 10px 12px;
  border: none;
  border-bottom: 1px solid var(--border-subtle);
  border-left: 2.5px solid transparent;
  background-color: transparent;
}

.layer-item:hover {
  background-color: rgba(244, 244, 245, 0.72);
}

.layer-item.is-selected {
  background-color: var(--accent-primary-soft);
  border-left-color: var(--accent-primary);
}

.layer-item.is-core.is-selected {
  background-color: var(--surface-subtle);
  border-left-color: var(--ink-primary);
}

.layer-order {
  font-size: 0.71rem;
  font-weight: 600;
  color: var(--ink-muted);
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  border-radius: 5px;
  text-align: center;
  padding: 3px 0;
}

.layer-item.is-selected .layer-order {
  color: var(--accent-primary);
  border-color: var(--accent-primary-border);
}

.layer-item.is-core.is-selected .layer-order {
  color: var(--ink-primary);
  border-color: var(--ink-primary);
}

.layer-body {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.layer-name {
  font-size: 0.9rem;
  font-weight: 600;
  color: var(--ink-primary);
  line-height: 1.4;
}

.layer-role {
  font-size: 0.8rem;
  color: var(--ink-muted);
  line-height: 1.45;
}

/* Editorial left-rule layer annotation */
.layer-detail {
  padding: 14px 16px;
  border-left: 3px solid var(--accent-primary);
  background: linear-gradient(90deg, rgba(240, 253, 250, 0.7) 0%, rgba(255, 255, 255, 0.9) 100%);
  border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
}

.layer-detail--core {
  border-left-color: var(--ink-primary);
  background: rgba(244, 244, 245, 0.65);
}

.detail-top {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 6px 10px;
  margin-bottom: 8px;
}

.detail-title {
  font-size: 0.93rem;
  color: var(--ink-primary);
}

.detail-tag {
  font-size: 0.72rem;
  padding: 2px 8px;
  border-radius: var(--radius-pill);
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
  color: var(--ink-secondary);
}

.detail-summary {
  font-size: 0.88rem;
  line-height: 1.74;
  color: var(--ink-secondary);
  margin-bottom: 10px;
}

.detail-missing {
  font-size: 0.84rem;
  line-height: 1.68;
  color: var(--risk-ink);
  background-color: var(--risk-bg);
  border-left: 2.5px solid var(--risk-ink);
  border-radius: 0 6px 6px 0;
  padding: 7px 11px;
}

.missing-label {
  font-weight: 600;
}

@media (max-width: 960px) {
  .hero-grid {
    grid-template-columns: 1fr;
    gap: 2.25rem;
  }

  .hero-plate {
    border-left: none;
    border-top: 1px solid var(--border-subtle);
    padding: 24px 0 0;
  }
}

@media (max-width: 768px) {
  .colophon-bar {
    margin-bottom: 1.5rem;
  }

  .title-inline-chip {
    display: inline-flex;
    margin: 6px 0 2px;
    transform: none;
  }

  .btn-primary {
    width: 100%;
  }

  .toc-grid {
    grid-template-columns: 1fr;
  }

  .toc-link {
    min-height: var(--tap-min);
  }

  .eq-term {
    padding: 6px 10px;
    font-size: 0.85rem;
  }
}
</style>
