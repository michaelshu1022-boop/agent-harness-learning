<script setup>
import { ref, onMounted, onUnmounted } from 'vue'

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

const handleKeydown = (event) => {
  if (event.key === 'Escape' && mobileMenuOpen.value) {
    closeMobileMenu()
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown)
})
</script>

<template>
  <header class="top-nav">
    <div class="container nav-inner">
      <a href="#top" class="brand" @click="closeMobileMenu">
        <span class="brand-mark mono" aria-hidden="true">AH</span>
        <span class="brand-text">Agent Harness 学习指南</span>
      </a>

      <!-- Desktop Navigation: Book-like airy running header -->
      <nav class="nav-links nav-links--desktop" aria-label="章节导航">
        <a
          v-for="item in navItems"
          :key="item.id"
          :href="`#${item.id}`"
          class="nav-link"
          :class="{ 'is-active': activeSection === item.id }"
          :aria-current="activeSection === item.id ? 'location' : undefined"
        >
          <span class="nav-num mono">{{ item.num }}</span>
          <span class="nav-label">{{ item.label }}</span>
        </a>
      </nav>

      <!-- Mobile Labeled Menu Toggle (Responsive Standard >= 44px) -->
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

    <!-- Crisp 2.5px Deep Studio Teal reading progress line along bottom hairline -->
    <div class="progress-track" aria-hidden="true">
      <div id="reading-progress-bar" class="progress-fill"></div>
    </div>

    <!-- Mobile Clean Slide-Down Chapter Drawer -->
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
          :aria-current="activeSection === item.id ? 'location' : undefined"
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
  background-color: rgba(249, 250, 251, 0.9);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border-bottom: 1px solid var(--border-subtle);
}

.progress-track {
  position: absolute;
  bottom: -1px;
  left: 0;
  right: 0;
  height: 2.5px;
  background-color: rgba(24, 24, 27, 0.05);
  overflow: hidden;
  pointer-events: none;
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
  gap: 20px;
}

.brand {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  min-height: var(--tap-min);
  color: var(--ink-primary);
  font-family: var(--font-display);
  font-weight: 600;
  font-size: 0.93rem;
  letter-spacing: -0.015em;
  white-space: nowrap;
  flex-shrink: 0;
}

.brand:hover {
  color: var(--accent-primary);
}

.brand-mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 6px;
  background-color: var(--surface-card);
  border: 1px solid var(--border-strong);
  border-left: 2.5px solid var(--accent-primary);
  color: var(--ink-primary);
  font-size: 0.7rem;
  font-weight: 600;
  letter-spacing: 0.04em;
}

.nav-links--desktop {
  display: flex;
  align-items: center;
  gap: clamp(11px, 1.35vw, 20px);
  min-width: 0;
}

.nav-link {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: var(--tap-min);
  padding: 0 2px;
  color: var(--ink-muted);
  font-size: 0.84rem;
  font-weight: 400;
  letter-spacing: 0.01em;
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

.nav-num {
  font-size: 0.68rem;
  letter-spacing: 0.03em;
  color: var(--ink-muted);
  opacity: 0.72;
  transition: color 0.18s ease, opacity 0.18s ease;
}

.nav-link:hover .nav-num,
.nav-link.is-active .nav-num {
  color: var(--accent-primary);
  opacity: 1;
}

.mobile-menu-btn {
  display: none;
  align-items: center;
  gap: 7px;
  min-height: var(--tap-min);
  padding: 0 13px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-strong);
  background-color: var(--surface-card);
  color: var(--ink-primary);
  font-size: 0.84rem;
  font-weight: 500;
  white-space: nowrap;
  flex-shrink: 0;
}

.mobile-menu-btn:hover {
  border-color: var(--accent-primary-border);
  color: var(--accent-primary);
}

.menu-bars {
  font-family: var(--font-mono);
  font-size: 1.05rem;
  line-height: 1;
}

.mobile-drawer {
  border-top: 1px solid var(--border-subtle);
  background-color: rgba(255, 255, 255, 0.98);
  box-shadow: var(--shadow-elevated);
}

.mobile-drawer-inner {
  display: flex;
  flex-direction: column;
  padding-top: 6px;
  padding-bottom: 12px;
}

.mobile-nav-link {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: var(--tap-min);
  padding: 10px 12px;
  border-bottom: 1px solid var(--border-subtle);
  color: var(--ink-secondary);
  font-size: 0.94rem;
  font-weight: 500;
}

.mobile-nav-link:last-child {
  border-bottom: none;
}

.mobile-nav-link .nav-num {
  min-width: 36px;
}

.mobile-nav-link.is-active {
  background-color: var(--accent-primary-soft);
  color: var(--accent-primary);
  font-weight: 600;
  border-radius: var(--radius-sm);
}

.mobile-nav-link.is-active .nav-num {
  color: var(--accent-primary);
  opacity: 1;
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
