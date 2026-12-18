<script setup>
import { ref } from 'vue'

defineProps({
  activeSection: {
    type: String,
    default: 'part-1',
  },
})

const mobileMenuOpen = ref(false)

const navItems = [
  { id: 'part-1', num: '01', label: '核心认知' },
  { id: 'execution-flow', num: 'FLOW', label: '执行链路' },
  { id: 'playground', num: 'PLAY', label: '交互沙盒' },
  { id: 'part-2', num: '02', label: '从零到一' },
  { id: 'part-3', num: '03', label: 'Pi Agent' },
  { id: 'part-4', num: '04', label: '动手实战' },
  { id: 'sources', num: 'REF', label: '资料来源' },
]

const closeMobileMenu = () => {
  mobileMenuOpen.value = false
}
</script>

<template>
  <header class="top-nav">
    <div class="progress-track" aria-hidden="true">
      <div id="reading-progress-bar" class="progress-fill"></div>
    </div>
    <div class="container nav-inner">
      <a href="#top" class="brand" @click="closeMobileMenu">
        <span class="brand-mark mono">AH</span>
        <span class="brand-text">Agent Harness 学习指南</span>
      </a>

      <!-- Desktop Navigation -->
      <nav class="nav-links nav-links--desktop" aria-label="章节导航">
        <a
          v-for="item in navItems"
          :key="item.id"
          :href="`#${item.id}`"
          class="nav-link"
          :class="{ 'is-active': activeSection === item.id }"
        >
          <span class="nav-num mono">{{ item.num }}</span>
          <span>{{ item.label }}</span>
        </a>
      </nav>

      <!-- Mobile Labeled Menu Toggle (Stitch Responsive Standard >= 44px) -->
      <button
        type="button"
        class="mobile-menu-btn"
        :aria-expanded="mobileMenuOpen"
        aria-controls="mobile-nav-drawer"
        @click="mobileMenuOpen = !mobileMenuOpen"
      >
        <span>{{ mobileMenuOpen ? '收起目录' : '章节目录' }}</span>
        <span class="menu-bars" aria-hidden="true">{{ mobileMenuOpen ? '×' : '≡' }}</span>
      </button>
    </div>

    <!-- Mobile Clean Slide-Down Drawer -->
    <nav
      v-if="mobileMenuOpen"
      id="mobile-nav-drawer"
      class="mobile-drawer"
      aria-label="移动端章节导航"
    >
      <div class="container mobile-drawer-inner">
        <a
          v-for="item in navItems"
          :key="`mob-${item.id}`"
          :href="`#${item.id}`"
          class="mobile-nav-link"
          :class="{ 'is-active': activeSection === item.id }"
          @click="closeMobileMenu"
        >
          <span class="nav-num mono">{{ item.num }}</span>
          <span>{{ item.label }}</span>
        </a>
      </div>
    </nav>
  </header>
</template>

<style scoped>
.top-nav {
  position: sticky;
  top: 0;
  z-index: 40;
  min-height: var(--header-height);
  background-color: rgba(249, 250, 251, 0.88);
  backdrop-filter: blur(14px);
  border-bottom: 1px solid var(--border-subtle);
}

.progress-track {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 2px;
  background-color: transparent;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  width: 100%;
  background-color: var(--accent-primary);
  transform-origin: left center;
  transform: scaleX(0);
  will-change: transform;
}

.nav-inner {
  height: var(--header-height);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
}

.brand {
  display: inline-flex;
  align-items: center;
  gap: 11px;
  min-height: var(--tap-min);
  color: var(--ink-primary);
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 0.96rem;
  letter-spacing: -0.01em;
  white-space: nowrap;
  flex-shrink: 0;
}

.brand-mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border-radius: var(--radius-sm);
  background-color: var(--ink-primary);
  color: var(--surface-canvas);
  font-size: 0.74rem;
  font-weight: 600;
  letter-spacing: 0.05em;
}

.nav-links--desktop {
  display: flex;
  align-items: center;
  gap: clamp(12px, 1.45vw, 20px);
}

.nav-link {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: var(--tap-min);
  padding: 0 2px;
  color: var(--ink-secondary);
  font-size: 0.87rem;
  font-weight: 500;
  letter-spacing: 0.015em;
  white-space: nowrap;
  flex-shrink: 0;
}

.nav-link::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 2px;
  background-color: var(--accent-primary);
  transform: scaleX(0);
  transform-origin: center;
  transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
}

.nav-link:hover {
  color: var(--ink-primary);
}

.nav-link.is-active {
  color: var(--accent-primary);
  font-weight: 600;
}

.nav-link.is-active::after {
  transform: scaleX(1);
}

.nav-link.is-pending {
  color: var(--ink-muted);
}

.nav-num {
  font-size: 0.72rem;
  opacity: 0.68;
}

.mobile-menu-btn {
  display: none;
  align-items: center;
  gap: 7px;
  min-height: var(--tap-min);
  padding: 0 12px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-strong);
  background-color: var(--surface-card);
  color: var(--ink-primary);
  font-size: 0.84rem;
  font-weight: 600;
  white-space: nowrap;
  flex-shrink: 0;
}

.menu-bars {
  font-family: var(--font-mono);
  font-size: 1.05rem;
  line-height: 1;
}

.mobile-drawer {
  border-top: 1px solid var(--border-subtle);
  background-color: var(--surface-card);
  box-shadow: var(--shadow-elevated);
}

.mobile-drawer-inner {
  display: flex;
  flex-direction: column;
  padding-top: 10px;
  padding-bottom: 14px;
}

.mobile-nav-link {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: var(--tap-min);
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  color: var(--ink-secondary);
  font-size: 0.94rem;
  font-weight: 500;
}

.mobile-nav-link.is-active {
  background-color: var(--accent-primary-soft);
  color: var(--accent-primary);
  font-weight: 600;
}

@media (max-width: 1080px) {
  .nav-inner {
    gap: 10px;
  }

  .brand {
    font-size: 0.88rem;
    gap: 8px;
  }

  .nav-links--desktop {
    display: none;
  }

  .mobile-menu-btn {
    display: inline-flex;
  }
}
</style>
