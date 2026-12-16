<template>
  <section id="part-3" class="section-block reveal-section">
    <div class="container">
      <header class="section-header">
        <span class="section-eyebrow">PART 03 · 预留章节</span>
        <h2 class="section-title">待定</h2>
      </header>

      <div class="pending-card">
        <div class="pending-visual" aria-hidden="true">
          <span class="pending-slot"></span>
          <span class="pending-slot pending-slot--short"></span>
        </div>
        <div class="pending-content">
          <div class="pending-meta">
            <span class="pending-badge mono">SECTION 03 · TBD</span>
            <span class="pending-status">主题待后续确认</span>
          </div>
          <p class="pending-note">
            本部分为后续专题预留位置，当前保持空白，待确定主题后再补充展开。
          </p>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.pending-card {
  display: grid;
  grid-template-columns: 72px minmax(0, 1fr);
  gap: 24px;
  align-items: center;
  max-width: 760px;
  padding: 28px 32px;
  border-radius: var(--radius-lg);
  background-color: var(--pending-bg);
  border: 1.5px dashed var(--pending-border);
}

.pending-visual {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 8px;
  height: 56px;
  padding: 12px;
  border-radius: var(--radius-md);
  background-color: var(--surface-card);
  border: 1px solid var(--border-subtle);
}

.pending-slot {
  display: block;
  height: 5px;
  width: 100%;
  border-radius: var(--radius-pill);
  background-color: var(--border-strong);
}

.pending-slot--short {
  width: 62%;
}

.pending-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  margin-bottom: 10px;
}

.pending-badge {
  font-size: 0.74rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  color: var(--pending-ink);
  background-color: var(--surface-card);
  border: 1px solid var(--pending-border);
  padding: 3px 10px;
  border-radius: var(--radius-pill);
}

.pending-status {
  font-size: 0.85rem;
  color: var(--ink-muted);
}

.pending-note {
  font-size: 0.96rem;
  color: var(--ink-secondary);
  line-height: 1.76;
}

@media (max-width: 768px) {
  .pending-card {
    grid-template-columns: 1fr;
    gap: 16px;
    padding: 22px 20px;
  }

  .pending-visual {
    width: 64px;
  }
}
</style>
