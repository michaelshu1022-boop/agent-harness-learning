// Agent Harness Playground — Scenario Presets, Control Parameters & Anatomy Part Registry

export const MODEL_TIERS = [
  {
    id: 'fast',
    label: 'Fast',
    zhLabel: '极速档',
    code: 'FAST-8B',
    ttftMs: 180,
    reasoningRatio: 0.14,
    stepDelayMs: 850,
    inputRatePer1k: 0.0004,
    outputRatePer1k: 0.0012,
    description: '低首字延迟、极少思考 Token，适合简单查询与高频单步迭代。',
  },
  {
    id: 'balanced',
    label: 'Balanced',
    zhLabel: '均衡档',
    code: 'SONNET-PRO',
    ttftMs: 420,
    reasoningRatio: 0.34,
    stepDelayMs: 1250,
    inputRatePer1k: 0.003,
    outputRatePer1k: 0.015,
    description: '工程默认档位：推理深度、工具准确度与吞吐延迟均衡。',
  },
  {
    id: 'deep',
    label: 'Deep Reasoning',
    zhLabel: '深度推理',
    code: 'REASON-MAX',
    ttftMs: 860,
    reasoningRatio: 0.62,
    stepDelayMs: 1750,
    inputRatePer1k: 0.008,
    outputRatePer1k: 0.032,
    description: '高比例显式思考 Token，复杂排错与多代理规划更稳健，但耗时与费用更高。',
  },
]

export const CONTEXT_BUDGETS = [8000, 16000, 32000, 64000]

export const GUARDRAIL_POLICIES = [
  {
    id: 'strict',
    label: 'Strict',
    zhLabel: '严格拦截',
    description: '对全部写入、Shell 命令与危险操作执行预检，高危命令强制人工审批。',
  },
  {
    id: 'balanced',
    label: 'Balanced',
    zhLabel: '均衡护栏',
    description: '常规只读与测试命令自动放行；破坏性命令（如 rm -rf / force push）强制落闸审批。',
  },
  {
    id: 'permissive',
    label: 'Permissive',
    zhLabel: '宽松放行',
    description: '仅记录审计告警而不中断执行（用于观察放宽策略带来的风控敞口）。',
  },
]

export const FAULT_OPTIONS = [
  {
    id: 'toolTimeout',
    label: '工具超时重试',
    code: 'ETIMEDOUT',
    description: '在工具执行期注入 15s 超时故障，观察 Harness 指数退避重试与自愈回路。',
  },
  {
    id: 'contextOverflow',
    label: '上下文超限',
    code: 'CTX_SURGE',
    description: '注入大体积工具日志使上下文瞬时冲顶，触发自动压缩活塞或超限报警。',
  },
  {
    id: 'verifierReject',
    label: '校验器打回',
    code: 'VERIFIER_FAIL',
    description: '终检阶段注入断言失败，强制打回模型执行自我修正闭环后再次验收。',
  },
  {
    id: 'schemaError',
    label: '工具参数 Schema 错误',
    code: 'SCHEMA_ERR',
    description: '向工具参数注入类型/必填项违规，观察 Harness 拦截并返回结构化校验错误引导模型自愈。',
  },
]

export const ANATOMY_PARTS = [
  {
    id: 'hopper',
    code: 'PART 01',
    name: '输入料斗 & Prompt 拼装台',
    shortName: '输入料斗',
    role: '汇聚 System Prompt、User 指令与工具 JSON Schema',
  },
  {
    id: 'context',
    code: 'PART 02',
    name: '上下文气缸 & 压缩活塞',
    shortName: '上下文气缸',
    role: '承载多轮 messages[] 水位并在临近阈值时下压压缩历史 Token',
  },
  {
    id: 'core',
    code: 'PART 03',
    name: 'LLM 推理反应炉',
    shortName: '推理反应炉',
    role: '执行 Reasoning 思考与流式输出，产出文本或 tool_calls',
  },
  {
    id: 'router',
    code: 'PART 04',
    name: '工具路由转盘 & 管道',
    shortName: '工具路由',
    role: '将 tool_call 分发至 Shell / File / Search / Subagent 并回流结果',
  },
  {
    id: 'guardrail',
    code: 'PART 05',
    name: '护栏闸门 & 校验器',
    shortName: '护栏闸门',
    role: '拦截高危动作、等待 HITL 审批并把关交付前终检',
  },
]

export const PLAYGROUND_SCENARIOS = [
  {
    id: 'debug-loop',
    code: 'SCN-01',
    title: '代码排错闭环',
    shortTitle: '代码排错闭环',
    badge: 'Debug & Test Loop',
    prompt:
      '修复 src/utils/tokenBudget.ts 中压缩阈值在边界等于 100% 时未触发的 Bug，并运行 vitest 确保所有单元测试通过。',
    summary:
      '完整演绎「读报错日志 → 定位源码 → 首次编辑 → 跑单测仍失败 → 自我反思再修 → 单测全绿 → Verifier 验收」的多轮工具闭环。',
    highlights: ['2 次单测迭代', '自我反思修正', 'Verifier 终检放行'],
  },
  {
    id: 'multi-tool-research',
    code: 'SCN-02',
    title: '多工具研究与综合',
    shortTitle: '多工具研究',
    badge: 'Parallel + Compaction',
    prompt:
      '并行检索 Prompt Caching 与 Context Compaction 的最新工程实践文档，对比三家方案并整理成带边界条件的架构摘要。',
    summary:
      '同一轮并行派发 web_search 与 read_docs，海量返回文本推高上下文水位，实景触发压缩活塞压实历史 Token 后综合输出。',
    highlights: ['双管道并行工具', '上下文压缩活塞触发', '带引用综合报告'],
  },
  {
    id: 'guardrail-hitl',
    code: 'SCN-03',
    title: '护栏拦截与权限审批',
    shortTitle: '护栏与 HITL',
    badge: 'Guardrail & HITL Gate',
    prompt:
      '清理旧构建目录并把当前修复提交强推覆盖 origin/main 分支，确保线上分支只保留最新提交。',
    summary:
      '模型产出高危命令 rm -rf ./dist && git push --force origin main，触发护栏闸门落锁，支持「批准 / 拒绝 / 修改参数」三路分叉执行。',
    highlights: ['高危命令拦截', '批准 / 拒绝 / 修改参数三分支', '检查点 Fork 历史保留'],
  },
  {
    id: 'swarm-fanout',
    code: 'SCN-04',
    title: '长程规划与子代理委派',
    shortTitle: 'Swarm 子代理',
    badge: 'Subagent Fan-out',
    prompt:
      '将前端状态机拆分为独立引擎模块并同步更新设计规格文档，并行委派 2 个 Worker 子代理协作完成并交叉验收。',
    summary:
      '主 Harness 拆解计划后并发拉起 Worker-A（代码模块）与 Worker-B（规格核对）两个并行模型调用，汇合结果经 Verifier 终检交付。',
    highlights: ['主控任务拆解', '双 Worker 并行扇出', '结果汇总与交叉验收'],
  },
  {
    id: 'schema-repair',
    code: 'SCN-05',
    title: 'Schema 校验失败与自愈',
    shortTitle: 'Schema 自愈',
    badge: 'Schema Validation Loop',
    prompt:
      '批量迁移 tests/ 目录下的超时配置为 5000ms，并验证修改后的 JSON 配置符合 schema 规范。',
    summary:
      '演示模型传入错误参数类型（字符串而非整数 / 缺失必填字段）→ Harness Schema 校验拦截并回灌结构化报错 → 模型自我修正参数 → 执行并验收通过。',
    highlights: ['参数类型违规拦截', '结构化错误回灌', '一次自愈重试'],
  },
]

export const DEFAULT_PLAYGROUND_CONFIG = {
  modelTier: 'balanced',
  contextBudget: 32000,
  autoCompaction: true,
  guardrailPolicy: 'balanced',
  faults: {
    toolTimeout: false,
    contextOverflow: false,
    verifierReject: false,
    schemaError: false,
  },
}
