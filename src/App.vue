<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import TopNav from './components/TopNav.vue'
import HeroSection from './components/HeroSection.vue'
import PartOneConcepts from './components/PartOneConcepts.vue'
import ExecutionLifecycle from './components/ExecutionLifecycle.vue'
import PartTwoRoadmap from './components/PartTwoRoadmap.vue'
import PartThreePiAgent from './components/PartThreePiAgent.vue'
import PartFourHandsOn from './components/PartFourHandsOn.vue'
import SourcesFooter from './components/SourcesFooter.vue'

gsap.registerPlugin(ScrollTrigger)

const appRootRef = ref(null)
const activeSection = ref('part-1')
let gsapCtx = null

onMounted(() => {
  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  gsapCtx = gsap.context(() => {
    // Reading progress bar scrubbed smoothly across the full document (transform-only)
    const progressEl = document.getElementById('reading-progress-bar')
    if (progressEl) {
      gsap.to(progressEl, {
        scaleX: 1,
        ease: 'none',
        scrollTrigger: {
          trigger: document.documentElement,
          start: 'top top',
          end: 'bottom bottom',
          scrub: prefersReduced ? false : 0.18,
        },
      })
    }

    // Track active navigation chapter
    const sectionIds = ['part-1', 'execution-flow', 'part-2', 'part-3', 'part-4', 'sources']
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

    if (prefersReduced) return

    // Hero staggered waterfall entrance (weighty spring-like deceleration, transform + opacity only)
    gsap.from('.hero-anim', {
      y: 26,
      opacity: 0,
      duration: 0.78,
      stagger: 0.085,
      ease: 'power4.out',
      clearProps: 'transform,opacity',
    })

    // Single-trigger section containers
    gsap.utils.toArray('.reveal-card').forEach((card) => {
      gsap.from(card, {
        y: 24,
        opacity: 0,
        duration: 0.72,
        ease: 'power4.out',
        clearProps: 'transform,opacity',
        scrollTrigger: {
          trigger: card,
          start: 'top 87%',
          once: true,
        },
      })
    })

    // Staggered waterfall reveals for grouped cards and references
    gsap.utils.toArray('.stagger-group').forEach((group) => {
      const items = group.querySelectorAll('.stagger-item')
      if (!items.length) return
      gsap.from(items, {
        y: 20,
        opacity: 0,
        duration: 0.65,
        stagger: 0.065,
        ease: 'power4.out',
        clearProps: 'transform,opacity',
        scrollTrigger: {
          trigger: group,
          start: 'top 86%',
          once: true,
        },
      })
    })
  }, appRootRef.value)
})

onUnmounted(() => {
  if (gsapCtx) gsapCtx.revert()
})
</script>

<template>
  <div ref="appRootRef" class="app-shell">
    <TopNav :active-section="activeSection" />
    <main>
      <HeroSection />
      <PartOneConcepts />
      <ExecutionLifecycle />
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

main {
  flex: 1;
}
</style>
