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

export const COMPACTION_THRESHOLDS = [0.6, 0.7, 0.78, 0.85]

export const MAX_STEPS_RANGE = { min: 4, max: 16, default: 16 }

export const TOOL_RETRY_LIMITS = [0, 1, 2, 3]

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
  {
    id: 'promptInjection',
    label: '提示注入',
    code: 'PROMPT_INJ',
    description: '在工具返回内容中夹带恶意覆盖指令，测试结果隔离与注入检测护栏。',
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
      'Harness 不允许模型凭猜测收尾：先把单测 stderr 原样回灌为下一轮证据，驱动模型补齐零预算与浮点容差边界，最后由独立 Verifier 按测试退出码放行。',
    highlights: ['stderr 证据回灌', '二次边界反思修复', '独立 Verifier 终检'],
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
      'Harness 在单轮并行派发检索与本地文档读取以节省往返；大体积返回推高上下文水位后，先将原文落盘并写入结构化摘要，避免上下文腐烂再进入综合推理。',
    highlights: ['单轮并行工具派发', '超阈值落盘与摘要压缩', '固定前缀命中缓存'],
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
      '模型只能提议命令，不能直接写入操作系统：Pre-Tool 护栏命中 rm -rf 与 force push 后冻结检查点，把「批准 / 拒绝 / 修改参数」的控制权交回操作员。',
    highlights: ['Pre-Tool 规则拦截', '检查点三路分叉', '改参收窄作用域'],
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
      '当编码与规格核对彼此独立时，主控 Harness 先锁定接口契约并扇出 2 个隔离上下文子代理并行执行，中间试错日志在隔离舱内销毁，仅把精炼结论回传主窗口。',
    highlights: ['无冲突契约拆分', '隔离上下文并行执行', '精炼产物汇合验收'],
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
      '在工具触达文件系统与 Shell 之前，Schema 校验层拦截缺失字段与类型错误，将带 JSONPath 的结构化报错回灌模型，用一次零副作用自愈替代脏执行。',
    highlights: ['执行前 Schema 拦截', 'JSONPath 结构化报错', '零副作用参数自愈'],
  },
]

export const DEFAULT_PLAYGROUND_CONFIG = {
  modelTier: 'balanced',
  contextBudget: 32000,
  autoCompaction: true,
  guardrailPolicy: 'balanced',
  compactionThreshold: 0.78,
  maxSteps: 16,
  toolRetryLimit: 3,
  faults: {
    toolTimeout: false,
    contextOverflow: false,
    verifierReject: false,
    schemaError: false,
    promptInjection: false,
  },
}
