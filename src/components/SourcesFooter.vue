<script setup>
import { SOURCE_LIST } from '../data/sources'
</script>

<template>
  <footer id="sources" class="section-block sources-footer reveal-section">
    <div class="container">
      <header class="section-header">
        <span class="section-eyebrow">REFERENCES · 公开资料索引</span>
        <h2 class="section-title">参考资料来源</h2>
        <p class="section-lead">
          以下为本学习页面实际检索并阅读的一手公开技术文章、官方文档与实证论文，正文中的全部引用编号均一一对应于此。
        </p>
      </header>

      <ol class="sources-grid stagger-group">
        <li
          v-for="item in SOURCE_LIST"
          :key="item.id"
          :id="`source-${item.id}`"
          class="source-item stagger-item"
        >
          <div class="source-head">
            <span class="source-num mono">[{{ String(item.num).padStart(2, '0') }}]</span>
            <span class="source-org">{{ item.org }}</span>
            <span class="source-date mono">{{ item.date }}</span>
          </div>
          <a
            :href="item.url"
            target="_blank"
            rel="noopener noreferrer"
            class="source-title-link"
          >
            {{ item.title }}
            <span class="ext-icon" aria-hidden="true">↗</span>
          </a>
          <p class="source-author">作者 / 团队：{{ item.author }}</p>
          <p class="source-note">{{ item.note }}</p>
        </li>
      </ol>

      <div class="footer-colophon">
        <p>Agent Harness 学习指南 · 覆盖概念原理、7 步执行链路、设计路线、Pi Agent 解剖，以及约 220 行零框架 TypeScript 最小参考内核与施工规格导出 · 使用 Vue 3、GSAP 与 Stitch 设计规范构建</p>
      </div>
    </div>
  </footer>
</template>

<style scoped>
.sources-footer {
  background-color: var(--surface-subtle);
}

.sources-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 36px;
}

.source-item {
  padding: 20px 0;
  border-top: 1px solid var(--border-strong);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.source-head {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.79rem;
  color: var(--ink-muted);
}

.source-num {
  color: var(--accent-primary);
  font-weight: 600;
}

.source-org {
  font-weight: 600;
  color: var(--ink-primary);
}

.source-date {
  margin-left: auto;
}

.source-title-link {
  font-family: var(--font-display);
  font-size: 0.98rem;
  font-weight: 600;
  color: var(--ink-primary);
  line-height: 1.45;
}

.source-title-link:hover {
  color: var(--accent-primary);
}

.ext-icon {
  display: inline-block;
  margin-left: 4px;
  font-size: 0.85em;
  color: var(--accent-primary);
}

.source-author {
  font-size: 0.81rem;
  color: var(--ink-muted);
}

.source-note {
  font-size: 0.88rem;
  color: var(--ink-secondary);
  line-height: 1.68;
}

.footer-colophon {
  margin-top: 48px;
  padding-top: 22px;
  border-top: 1px solid var(--border-strong);
  font-size: 0.82rem;
  color: var(--ink-muted);
  text-align: center;
}

@media (max-width: 768px) {
  .sources-grid {
    grid-template-columns: 1fr;
  }
}
</style>
