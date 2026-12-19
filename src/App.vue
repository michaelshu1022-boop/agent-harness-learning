<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import TopNav from './components/TopNav.vue'
import HeroSection from './components/HeroSection.vue'
import PartOneConcepts from './components/PartOneConcepts.vue'
import ExecutionLifecycle from './components/ExecutionLifecycle.vue'
import AgentPlayground from './components/AgentPlayground.vue'
import PartTwoRoadmap from './components/PartTwoRoadmap.vue'
import PartThreePiAgent from './components/PartThreePiAgent.vue'
import PartFourHandsOn from './components/PartFourHandsOn.vue'
import SourcesFooter from './components/SourcesFooter.vue'

gsap.registerPlugin(ScrollTrigger)

const appRootRef = ref(null)
const activeSection = ref('part-1')
let mm = null
let resizeObserver = null
let refreshTimer = null
let lastDocHeight = 0

const scheduleRefresh = () => {
  if (refreshTimer) window.clearTimeout(refreshTimer)
  refreshTimer = window.setTimeout(() => {
    refreshTimer = null
    ScrollTrigger.refresh()
  }, 160)
}

const handleResize = () => {
  scheduleRefresh()
}

onMounted(() => {
  if (!appRootRef.value) return

  mm = gsap.matchMedia()
  mm.add(
    {
      isDesktop: '(min-width: 900px)',
      reduceMotion: '(prefers-reduced-motion: reduce)',
    },
    (context) => {
      const { reduceMotion } = context.conditions

      // 1. Reading progress bar scrubbed smoothly across the full document (GPU transform-only)
      const progressEl = document.getElementById('reading-progress-bar')
      if (progressEl) {
        gsap.fromTo(
          progressEl,
          { scaleX: 0 },
          {
            scaleX: 1,
            ease: 'none',
            scrollTrigger: {
              trigger: document.documentElement,
              start: 'top top',
              end: 'bottom bottom',
              scrub: reduceMotion ? true : 0.14,
              invalidateOnRefresh: true,
            },
          }
        )
      }

      // 2. Top-to-bottom chapter tracking for sticky TopNav sync
      const sectionIds = ['part-1', 'execution-flow', 'playground', 'part-2', 'part-3', 'part-4', 'sources']
      sectionIds.forEach((id) => {
        const el = document.getElementById(id)
        if (!el) return
        ScrollTrigger.create({
          trigger: el,
          start: 'top 38%',
          end: 'bottom 38%',
          onEnter: () => {
            activeSection.value = id
          },
          onEnterBack: () => {
            activeSection.value = id
          },
        })
      })

      if (reduceMotion) return

      // 3. Hero staggered entrance (crisp technical-monograph deceleration)
      gsap.from('.hero-anim', {
        y: 12,
        opacity: 0,
        duration: 0.48,
        stagger: 0.035,
        ease: 'power3.out',
        overwrite: 'auto',
        clearProps: 'transform,opacity',
      })

      // 4. Narrative chapter header reveals
      gsap.utils.toArray('.section-header').forEach((header) => {
        gsap.from(header, {
          y: 18,
          opacity: 0,
          duration: 0.64,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: header,
            start: 'top 88%',
            once: true,
          },
        })
      })

      // 5. Batched scroll reveals for main structural cards & Anatomy plates
      const cards = gsap.utils.toArray('.reveal-card')
      if (cards.length) {
        gsap.set(cards, { y: 20, opacity: 0 })
        ScrollTrigger.batch(cards, {
          start: 'top 90%',
          once: true,
          interval: 0.08,
          batchMax: 4,
          onEnter: (batch) => {
            gsap.to(batch, {
              y: 0,
              opacity: 1,
              duration: 0.66,
              stagger: 0.07,
              ease: 'power3.out',
              overwrite: true,
              clearProps: 'transform,opacity',
            })
          },
        })
      }

      // 6. Grouped item waterfalls (sources, tools, checklist rows)
      gsap.utils.toArray('.stagger-group').forEach((group) => {
        const items = group.querySelectorAll('.stagger-item')
        if (!items.length) return
        gsap.from(items, {
          y: 16,
          opacity: 0,
          duration: 0.58,
          stagger: 0.055,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: group,
            start: 'top 88%',
            once: true,
          },
        })
      })
    },
    appRootRef.value
  )

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      ScrollTrigger.refresh()
    })
  }

  window.addEventListener('resize', handleResize, { passive: true })

  // Keep ScrollTrigger & reading progress bar accurate when interactive tabs/sandboxes resize page height
  if (typeof ResizeObserver !== 'undefined') {
    lastDocHeight = appRootRef.value.scrollHeight
    resizeObserver = new ResizeObserver(() => {
      if (!appRootRef.value) return
      const nextHeight = appRootRef.value.scrollHeight
      if (Math.abs(nextHeight - lastDocHeight) > 8) {
        lastDocHeight = nextHeight
        scheduleRefresh()
      }
    })
    resizeObserver.observe(appRootRef.value)
  }
})

onUnmounted(() => {
  window.removeEventListener('resize', handleResize)
  if (refreshTimer) window.clearTimeout(refreshTimer)
  if (resizeObserver) resizeObserver.disconnect()
  if (mm) mm.revert()
})
</script>

<template>
  <div ref="appRootRef" class="app-shell">
    <TopNav :active-section="activeSection" />
    <main class="monograph-main">
      <HeroSection />
      <PartOneConcepts />
      <ExecutionLifecycle />
      <AgentPlayground />
      <PartTwoRoadmap />
      <PartThreePiAgent />
      <PartFourHandsOn />
    </main>
    <SourcesFooter />
  </div>
</template>

<style scoped>
.app-shell {
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
}

.monograph-main {
  flex: 1;
  min-width: 0;
}
</style>
