<script setup>
import { computed } from 'vue'
import { SOURCES } from '../data/sources'

const props = defineProps({
  sourceId: {
    type: String,
    required: true,
  },
  compact: {
    type: Boolean,
    default: false,
  },
})

const source = computed(() => {
  const found = SOURCES[props.sourceId]
  if (import.meta.env.DEV && !found) {
    console.warn(`[CiteLink] 未在 sources.js 中找到对应来源 ID: "${props.sourceId}"`)
  }
  return found
})
</script>

<template>
  <a
    v-if="source"
    :href="source.url"
    target="_blank"
    rel="noopener noreferrer"
    class="cite-link"
    :title="`${source.org} · ${source.title} (${source.date})`"
  >
    <span class="cite-num">[{{ source.num }}]</span>
    <span v-if="!compact" class="cite-label">{{ source.shortLabel }}</span>
    <svg
      class="cite-arrow"
      width="11"
      height="11"
      viewBox="0 0 12 12"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M3.5 8.5L8.5 3.5M8.5 3.5H4.25M8.5 3.5V7.75"
        stroke="currentColor"
        stroke-width="1.35"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  </a>
</template>

<style scoped>
.cite-arrow {
  flex-shrink: 0;
  opacity: 0.72;
}
</style>
