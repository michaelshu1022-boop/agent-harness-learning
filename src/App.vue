<script setup>
import { ref, h, nextTick, defineAsyncComponent, onMounted, onUnmounted } from 'vue'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import TopNav from './components/TopNav.vue'
import HeroSection from './components/HeroSection.vue'
import ExecutionLifecycle from './components/ExecutionLifecycle.vue'
import AgentPlayground from './components/AgentPlayground.vue'
import SourcesFooter from './components/SourcesFooter.vue'

gsap.registerPlugin(ScrollTrigger)

const ASYNC_SECTION_IDS = ['part-1', 'part-2', 'part-3', 'part-4']
const ALL_SECTION_IDS = [
  'part-1',
  'execution-flow',
  'playground',
  'part-2',
  'part-3',
  'part-4',
  'sources',
]

const AsyncChapterFallback = {
  name: 'AsyncChapterFallback',
  render() {
    return h(
      'div',
      {
        class: 'async-chapter-skeleton',
        'aria-busy': 'true',
        'aria-live': 'polite',
      },
      [
        h('div', { class: 'container async-chapter-skeleton-inner' }, [
          h('div', { class: 'skeleton-bar skeleton-bar--eyebrow' }),
          h('div', { class: 'skeleton-bar skeleton-bar--title' }),
          h('div', { class: 'skeleton-bar skeleton-bar--lead' }),
        ]),
      ]
    )
  },
}

const appRootRef = ref(null)
const mainRef = ref(null)
const activeSection = ref('part-1')

let mm = null
let activeGsapContext = null
let currentReduceMotion = false
let resizeObserver = null
let mutationObserver = null
let refreshTimer = null
let hashFallbackTimer = null
let lastDocHeight = 0
let pendingHash = ''
let pendingHashBehavior = 'instant'
let lastInitialHashTargetId = ''
let userCancelledInitialHash = false
let isHashNavigating = false
const mountedAsyncSections = new Set()

const isReducedMotion = () =>
  currentReduceMotion ||
  (typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches)

const getRequiredAsyncSections = (targetId) => {
  if (!targetId || targetId === 'top') return []
  if (targetId === 'part-1') return ['part-1']
  if (targetId === 'execution-flow' || targetId === 'playground') return ['part-1']
  if (targetId === 'part-2') return ['part-1', 'part-2']
  if (targetId === 'part-3' || targetId.startsWith('pi-')) return ['part-1', 'part-2', 'part-3']
  if (targetId === 'part-4' || targetId.startsWith('p4-')) return [...ASYNC_SECTION_IDS]
  if (targetId === 'sources' || targetId.startsWith('source-')) return [...ASYNC_SECTION_IDS]
  return [...ASYNC_SECTION_IDS]
}

const inferActiveSection = (targetId) => {
  if (!targetId || targetId === 'top') return 'part-1'
  if (ALL_SECTION_IDS.includes(targetId)) return targetId
  if (targetId.startsWith('pi-')) return 'part-3'
  if (targetId.startsWith('p4-')) return 'part-4'
  if (targetId.startsWith('source-')) return 'sources'
  return null
}

const getHeaderOffset = () => {
  const headerEl = document.querySelector('.top-nav')
  const headerHeight = headerEl ? headerEl.getBoundingClientRect().height : 62
  return Math.round(headerHeight + 20)
}

const revealVisibleAndPassedElements = () => {
  if (!appRootRef.value) return
  const threshold = window.innerHeight * 0.96
  appRootRef.value.querySelectorAll('.section-header, .reveal-card, .stagger-item').forEach((el) => {
    const rect = el.getBoundingClientRect()
    if (rect.top <= threshold) {
      const style = window.getComputedStyle(el)
      if (parseFloat(style.opacity) < 0.99 || style.transform !== 'none') {
        gsap.killTweensOf(el)
        gsap.set(el, { opacity: 1, y: 0, clearProps: 'transform,opacity' })
      }
    }
  })
}

const scheduleRefresh = () => {
  if (isHashNavigating) return
  if (refreshTimer) window.clearTimeout(refreshTimer)
  refreshTimer = window.setTimeout(() => {
    refreshTimer = null
    if (isHashNavigating) return
    ScrollTrigger.refresh()
  }, 140)
}

const bindScrollAnimations = (scopeEl, reduceMotion) => {
  if (!scopeEl) return

  // Top-to-bottom chapter tracking for sticky TopNav sync (idempotent per section)
  ALL_SECTION_IDS.forEach((id) => {
    const el = document.getElementById(id)
    if (!el || el.dataset.sectionTrackBound === '1') return
    el.dataset.sectionTrackBound = '1'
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

  const foldThreshold = window.innerHeight * 0.92

  // Narrative chapter header reveals
  scopeEl.querySelectorAll('.section-header').forEach((header) => {
    if (header.dataset.gsapBound === '1') return
    header.dataset.gsapBound = '1'
    if (header.getBoundingClientRect().top < foldThreshold) {
      gsap.set(header, { opacity: 1, y: 0, clearProps: 'transform,opacity' })
      return
    }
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

  // Batched scroll reveals for structural cards & Anatomy plates
  const belowFoldCards = []
  scopeEl.querySelectorAll('.reveal-card').forEach((card) => {
    if (card.dataset.gsapBound === '1') return
    card.dataset.gsapBound = '1'
    if (card.getBoundingClientRect().top < foldThreshold) {
      gsap.set(card, { opacity: 1, y: 0, clearProps: 'transform,opacity' })
    } else {
      belowFoldCards.push(card)
    }
  })

  if (belowFoldCards.length) {
    gsap.set(belowFoldCards, { y: 20, opacity: 0 })
    ScrollTrigger.batch(belowFoldCards, {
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
      onEnterBack: (batch) => {
        gsap.to(batch, {
          y: 0,
          opacity: 1,
          duration: 0.45,
          stagger: 0.04,
          ease: 'power3.out',
          overwrite: true,
          clearProps: 'transform,opacity',
        })
      },
    })
  }

  // Grouped item waterfalls (sources, tools, checklist rows)
  scopeEl.querySelectorAll('.stagger-group').forEach((group) => {
    if (group.dataset.gsapBound === '1') return
    group.dataset.gsapBound = '1'
    const items = group.querySelectorAll('.stagger-item')
    if (!items.length) return
    if (group.getBoundingClientRect().top < foldThreshold) {
      gsap.set(items, { opacity: 1, y: 0, clearProps: 'transform,opacity' })
      return
    }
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
}

const alignElementToOffset = (targetEl) => {
  const offset = getHeaderOffset()
  const targetTop = Math.max(0, Math.round(targetEl.getBoundingClientRect().top + window.scrollY - offset))
  window.scrollTo({ top: targetTop, left: 0, behavior: 'instant' })
  return { offset, targetTop }
}

const scrollToTargetId = (targetId) => {
  if (refreshTimer) {
    window.clearTimeout(refreshTimer)
    refreshTimer = null
  }

  isHashNavigating = true

  if (targetId === 'top') {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
    activeSection.value = 'part-1'
    window.requestAnimationFrame(() => {
      ScrollTrigger.refresh()
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
      isHashNavigating = false
    })
    return
  }

  const targetEl = document.getElementById(targetId)
  if (!targetEl) {
    isHashNavigating = false
    return
  }

  // 1. Instant scroll to target (overrides html { scroll-behavior: smooth } so ScrollTrigger never cancels mid-flight)
  alignElementToOffset(targetEl)

  const mappedSection = inferActiveSection(targetId)
  if (mappedSection) {
    activeSection.value = mappedSection
  }

  revealVisibleAndPassedElements()

  // 2. Refresh ScrollTrigger AFTER we are already at targetTop, then re-verify alignment
  window.requestAnimationFrame(() => {
    const elNow = document.getElementById(targetId)
    if (elNow) {
      const expectedTop = getHeaderOffset()
      if (Math.abs(elNow.getBoundingClientRect().top - expectedTop) > 2) {
        alignElementToOffset(elNow)
      }
    }
    ScrollTrigger.refresh()
    if (elNow) {
      const expectedTop = getHeaderOffset()
      if (Math.abs(elNow.getBoundingClientRect().top - expectedTop) > 2) {
        alignElementToOffset(elNow)
      }
    }
    revealVisibleAndPassedElements()
    isHashNavigating = false
  })
}

const tryResolvePendingHash = (force = false) => {
  if (!pendingHash) return

  let targetId = ''
  try {
    targetId = decodeURIComponent(pendingHash.slice(1))
  } catch {
    targetId = pendingHash.slice(1)
  }

  if (!targetId) {
    pendingHash = ''
    return
  }

  if (targetId === 'top') {
    pendingHash = ''
    if (hashFallbackTimer) {
      window.clearTimeout(hashFallbackTimer)
      hashFallbackTimer = null
    }
    scrollToTargetId('top')
    return
  }

  const required = getRequiredAsyncSections(targetId)
  const allRequiredMounted = required.every((id) => mountedAsyncSections.has(id))
  const targetEl = document.getElementById(targetId)

  if (!force && (!allRequiredMounted || !targetEl)) {
    return
  }

  if (!targetEl) {
    if (force) {
      pendingHash = ''
    }
    return
  }

  const isInitialLoad = pendingHashBehavior === 'initial'
  pendingHash = ''
  if (hashFallbackTimer) {
    window.clearTimeout(hashFallbackTimer)
    hashFallbackTimer = null
  }

  nextTick(() => {
    window.requestAnimationFrame(() => {
      if (isInitialLoad && userCancelledInitialHash) return
      scrollToTargetId(targetId)
      if (isInitialLoad) {
        lastInitialHashTargetId = targetId
      }
    })
  })
}

const queueHashNavigation = (rawHash, behavior) => {
  if (!rawHash || rawHash === '#') return
  pendingHash = rawHash
  pendingHashBehavior = behavior

  if (hashFallbackTimer) window.clearTimeout(hashFallbackTimer)
  hashFallbackTimer = window.setTimeout(() => {
    hashFallbackTimer = null
    tryResolvePendingHash(true)
  }, 2400)

  tryResolvePendingHash(false)
}

const onAsyncSectionMounted = (sectionId) => {
  if (mountedAsyncSections.has(sectionId)) return
  mountedAsyncSections.add(sectionId)

  const sectionEl = document.getElementById(sectionId)
  if (sectionEl && activeGsapContext) {
    activeGsapContext.add(() => {
      bindScrollAnimations(sectionEl, currentReduceMotion)
    })
  }

  tryResolvePendingHash(false)

  if (mountedAsyncSections.size === ASYNC_SECTION_IDS.length) {
    if (mutationObserver) {
      mutationObserver.disconnect()
      mutationObserver = null
    }
    nextTick(() => {
      window.requestAnimationFrame(() => {
        ScrollTrigger.refresh()
        revealVisibleAndPassedElements()
      })
    })
  } else {
    scheduleRefresh()
  }
}

const scanMountedAsyncSections = () => {
  ASYNC_SECTION_IDS.forEach((id) => {
    if (!mountedAsyncSections.has(id) && document.getElementById(id)) {
      onAsyncSectionMounted(id)
    }
  })
}

const createAsyncChapter = (loader) =>
  defineAsyncComponent({
    loader: async () => {
      const mod = await loader()
      nextTick(() => {
        window.requestAnimationFrame(() => {
          scanMountedAsyncSections()
        })
      })
      return mod
    },
    loadingComponent: AsyncChapterFallback,
    delay: 180,
    suspensible: false,
  })

const PartOneConcepts = createAsyncChapter(() => import('./components/PartOneConcepts.vue'))
const PartTwoRoadmap = createAsyncChapter(() => import('./components/PartTwoRoadmap.vue'))
const PartThreePiAgent = createAsyncChapter(() => import('./components/PartThreePiAgent.vue'))
const PartFourHandsOn = createAsyncChapter(() => import('./components/PartFourHandsOn.vue'))

const handleResize = () => {
  scheduleRefresh()
}

const handleHashChange = () => {
  userCancelledInitialHash = false
  lastInitialHashTargetId = ''
  const nextHash = window.location.hash
  if (!nextHash) return
  queueHashNavigation(nextHash, 'navigate')
}

const handleAnchorClick = (event) => {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return
  }
  const anchor = event.target instanceof Element ? event.target.closest('a[href^="#"]') : null
  if (!anchor) return
  const href = anchor.getAttribute('href')
  if (!href || href === '#') return

  event.preventDefault()
  userCancelledInitialHash = false
  lastInitialHashTargetId = ''

  if (window.location.hash !== href) {
    try {
      window.history.pushState(null, '', href)
    } catch {
      window.location.hash = href
    }
  }
  queueHashNavigation(href, 'navigate')
}

const handleUserScrollIntent = () => {
  userCancelledInitialHash = true
  lastInitialHashTargetId = ''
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
      activeGsapContext = context
      currentReduceMotion = reduceMotion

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

      // 2. Bind chapter tracking + scroll animations for synchronously mounted sections
      bindScrollAnimations(appRootRef.value, reduceMotion)

      // 3. Hero staggered entrance (crisp technical-monograph deceleration)
      if (!reduceMotion && window.scrollY < 160) {
        gsap.from('.hero-anim', {
          y: 12,
          opacity: 0,
          duration: 0.48,
          stagger: 0.035,
          ease: 'power3.out',
          overwrite: 'auto',
          clearProps: 'transform,opacity',
        })
      }

      return () => {
        activeGsapContext = null
        if (appRootRef.value) {
          appRootRef.value
            .querySelectorAll('[data-gsap-bound], [data-section-track-bound]')
            .forEach((el) => {
              delete el.dataset.gsapBound
              delete el.dataset.sectionTrackBound
            })
        }
      }
    },
    appRootRef.value
  )

  // Observe async chapter insertions into <main> so each chapter registers immediately on mount
  scanMountedAsyncSections()
  if (mainRef.value && mountedAsyncSections.size < ASYNC_SECTION_IDS.length && typeof MutationObserver !== 'undefined') {
    mutationObserver = new MutationObserver(() => {
      scanMountedAsyncSections()
    })
    mutationObserver.observe(mainRef.value, { childList: true })
  }

  // Handle initial deep-link hash (e.g. /#part-3, /#part-4, /#playground) cleanly after async chapters above it mount
  if (window.location.hash) {
    queueHashNavigation(window.location.hash, 'initial')
  }

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      if (!isHashNavigating) {
        ScrollTrigger.refresh()
      }
      if (lastInitialHashTargetId && !userCancelledInitialHash) {
        const targetEl = document.getElementById(lastInitialHashTargetId)
        if (targetEl) {
          const expectedTop = getHeaderOffset()
          const currentTop = targetEl.getBoundingClientRect().top
          if (Math.abs(currentTop - expectedTop) > 24) {
            scrollToTargetId(lastInitialHashTargetId)
          }
        }
        lastInitialHashTargetId = ''
      }
    })
  }

  appRootRef.value.addEventListener('click', handleAnchorClick)
  window.addEventListener('resize', handleResize, { passive: true })
  window.addEventListener('hashchange', handleHashChange)
  window.addEventListener('wheel', handleUserScrollIntent, { passive: true })
  window.addEventListener('touchstart', handleUserScrollIntent, { passive: true })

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
  if (appRootRef.value) {
    appRootRef.value.removeEventListener('click', handleAnchorClick)
  }
  window.removeEventListener('resize', handleResize)
  window.removeEventListener('hashchange', handleHashChange)
  window.removeEventListener('wheel', handleUserScrollIntent)
  window.removeEventListener('touchstart', handleUserScrollIntent)
  if (refreshTimer) window.clearTimeout(refreshTimer)
  if (hashFallbackTimer) window.clearTimeout(hashFallbackTimer)
  if (resizeObserver) resizeObserver.disconnect()
  if (mutationObserver) mutationObserver.disconnect()
  if (mm) mm.revert()
})
</script>

<template>
  <div ref="appRootRef" class="app-shell">
    <TopNav :active-section="activeSection" />
    <main ref="mainRef" class="monograph-main">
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

:deep(.async-chapter-skeleton) {
  padding: clamp(3.5rem, 6.5vw, 5rem) 0;
  border-top: 1px solid var(--border-subtle);
}

:deep(.async-chapter-skeleton-inner) {
  display: flex;
  flex-direction: column;
  gap: 14px;
  max-width: 780px;
}

:deep(.skeleton-bar) {
  border-radius: 6px;
  background-color: var(--surface-subtle);
}

:deep(.skeleton-bar--eyebrow) {
  width: 140px;
  height: 12px;
}

:deep(.skeleton-bar--title) {
  width: min(460px, 78%);
  height: 30px;
}

:deep(.skeleton-bar--lead) {
  width: min(620px, 92%);
  height: 18px;
}
</style>
