/** Display strings for the pill, the popover and the settings screen.
 *
 * `en` is the upstream wording, kept word for word so the English popover is
 * unchanged. `zh` is this fork's Chinese reading of the same numbers: labels
 * a person scans (本回合, 缓存命中), not the names of the counters behind
 * them. Units that are the same in both (tok/s, TTFT, Token) are not
 * translated. */

export type Language = "zh" | "en";

export interface Strings {
  // Composer pill
  titleIdle: string;
  titleRate: (rateText: string) => string;
  cached: string;
  sub: string;
  tool: string;
  failed: string;
  canceled: string;
  waiting: string;
  toolRunning: string;
  titleTeam: (count: number) => string;
  titleTeamRate: (count: number, rate: string) => string;
  titleTokens: (tokens: string) => string;
  titleCache: (percent: string) => string;

  // Popover header and speed basis
  decode: string;
  rates: string;
  basisLive: string;
  basisDecode: string;
  basisWhole: string;
  liveRow: (seconds: number) => string;
  /** Appended to the marked rate row's accessibility label. */
  selectedNote: string;
  more: string;
  less: string;
  prefill: string;
  prefillBeta: string;
  cacheLoadBeta: string;
  promptRateBeta: string;
  overWindows: (rate: string, samples: number) => string;
  tok: string;

  // Cost and session totals
  thisTurn: string;
  session: string;
  turns: (count: number) => string;
  sessionTotal: (cost: string | null, count: number) => string;
  sessionTokens: (tokens: string, count: number) => string;
  observed: string;

  // Token mix
  tokenMix: string;
  cacheHit: string;
  newInput: string;
  cacheRead: string;
  output: string;
  noTurnYet: string;

  // Timing and accounting rows
  thinking: string;
  thinkingNote: string;
  cachedOf: (cached: string, prompt: string) => string;
  context: string;
  steps: string;
  gaps: string;
  toolTime: string;
  inATool: string;
  userWait: string;
  waitingForYou: string;
  subagents: string;
  delegated: string;
  running: (count: number) => string;
  team: string;
  turnTime: string;
  observedOf: (observed: string, total: string) => string;
  calibration: string;
  charsPerToken: (value: string) => string;

  // Hints
  partialHint: string;
  noUsageEver: string;
  noUsageCall: string;
  prefillHint: string;
  shapeHint: string;

  // Diagnostics
  usagePayloads: string;
  callsBehindSteps: string;
  largestStepPrompt: string;
  overContext: string;
  claimClamped: string;
  tokensWithoutWindow: string;
  unmeasured: string;
  refused: string;
  exportTrace: (count: number) => string;
}

const EN: Strings = {
  titleIdle: "Turn speed",
  titleRate: (rateText) => `Turn speed ${rateText} decode`,
  cached: "cached",
  sub: "sub",
  tool: "tool",
  failed: "failed",
  canceled: "canceled",
  waiting: "waiting",
  toolRunning: "tool running",
  titleTeam: (count) => `${count} sub`,
  titleTeamRate: (count, rate) => `${count} sub @ ${rate} tok/s`,
  titleTokens: (tokens) => `${tokens} tok`,
  titleCache: (percent) => `cache ${percent}`,

  decode: "decode",
  rates: "Rates",
  basisLive: "live",
  basisDecode: "decode",
  basisWhole: "whole",
  liveRow: (seconds) => `live (${seconds}s)`,
  selectedNote: " (shown on the pill)",
  more: "More",
  less: "Less",
  prefill: "prefill / TTFT",
  prefillBeta: "prefill / TTFT \u03b2",
  cacheLoadBeta: "cache load \u03b2",
  promptRateBeta: "prompt tok/s \u03b2",
  overWindows: (rate, samples) => `${rate} over ${samples} window${samples === 1 ? "" : "s"}`,
  tok: "tok",

  thisTurn: "this turn",
  session: "session",
  turns: (count) => `${count} turn${count === 1 ? "" : "s"}`,
  sessionTotal: (cost, count) => `${cost} \u00b7 ${count} ${count === 1 ? "turn" : "turns"}`,
  sessionTokens: (tokens, count) => `${tokens} tok \u00b7 ${count} ${count === 1 ? "turn" : "turns"}`,
  observed: "observed",

  tokenMix: "Token mix",
  cacheHit: "cache hit",
  newInput: "input",
  cacheRead: "cache read",
  output: "output",
  noTurnYet: "No turn observed yet.",

  thinking: "thinking \u2248",
  thinkingNote: "(not in reported out)",
  cachedOf: (cached, prompt) => `cached ${cached} / ${prompt}`,
  context: "context",
  steps: "steps",
  gaps: "gaps",
  toolTime: "tool time",
  inATool: "in a tool",
  userWait: "user wait",
  waitingForYou: "waiting for you",
  subagents: "subagents",
  delegated: "delegated",
  running: (count) => `${count} running`,
  team: "team",
  turnTime: "turn time",
  observedOf: (observed, total) => `${observed} of ${total}`,
  calibration: "calibration",
  charsPerToken: (value) => `${value} chars/tok`,

  partialHint:
    "Discovered while it was running: steps, tokens and cache cover the observed stretch only, so no whole-turn rate is claimed.",
  noUsageEver:
    "\u2248 estimated from characters: no usage events from the provider. For exact tokens enable options.includeUsage: true for this model.",
  noUsageCall:
    "\u2248 estimated from characters: the current model call reports its usage when it finishes.",
  prefillHint:
    "prompt and cache rates share their window with queueing: on a hosted provider both are floors",
  shapeHint:
    "prompt rate assumes the prompt counter already holds the cache reads: separate counters would make it a floor",

  usagePayloads: "usage payloads",
  callsBehindSteps: "calls behind steps",
  largestStepPrompt: "largest step prompt",
  overContext: "over context",
  claimClamped: "claim clamped",
  tokensWithoutWindow: "tokens without a window",
  unmeasured: "unmeasured",
  refused: "refused",
  exportTrace: (count) => `\u21b3 export trace (${count} payloads) to the console`,
};

const ZH: Strings = {
  titleIdle: "回合速度",
  titleRate: (rateText) => `回合速度 ${rateText} 解码`,
  cached: "缓存",
  sub: "子代理",
  tool: "工具中",
  failed: "失败",
  canceled: "已取消",
  waiting: "等待中",
  toolRunning: "工具运行中",
  titleTeam: (count) => `${count} 子代理`,
  titleTeamRate: (count, rate) => `${count} 子代理 @ ${rate} tok/s`,
  titleTokens: (tokens) => `${tokens} Token`,
  titleCache: (percent) => `缓存命中 ${percent}`,

  decode: "解码",
  rates: "速率",
  basisLive: "实时",
  basisDecode: "解码",
  basisWhole: "全程",
  liveRow: (seconds) => `实时（${seconds}s）`,
  selectedNote: "（胶囊当前显示）",
  more: "更多",
  less: "收起",
  prefill: "首字延迟",
  prefillBeta: "首字延迟 β",
  cacheLoadBeta: "缓存加载 β",
  promptRateBeta: "提示处理 β",
  overWindows: (rate, samples) => `${rate} · ${samples} 个窗口`,
  tok: "Token",

  thisTurn: "本回合",
  session: "会话累计",
  turns: (count) => `${count} 回合`,
  sessionTotal: (cost, count) => `${cost} · ${count} 回合`,
  sessionTokens: (tokens, count) => `${tokens} Token · ${count} 回合`,
  observed: "已观测",

  tokenMix: "Token 构成",
  cacheHit: "缓存命中",
  newInput: "输入",
  cacheRead: "缓存读取",
  output: "输出",
  noTurnYet: "还没有观测到回合。",

  thinking: "思考 ≈",
  thinkingNote: "（未计入上报输出）",
  cachedOf: (cached, prompt) => `命中 ${cached} / ${prompt}`,
  context: "上下文",
  steps: "调用步数",
  gaps: "间隔",
  toolTime: "工具耗时",
  inATool: "工具运行中",
  userWait: "等待输入",
  waitingForYou: "等你确认",
  subagents: "子代理",
  delegated: "已委派",
  running: (count) => `${count} 个运行中`,
  team: "团队",
  turnTime: "回合耗时",
  observedOf: (observed, total) => `${observed} / 共 ${total}`,
  calibration: "校准",
  charsPerToken: (value) => `${value} 字符/Token`,

  partialHint: "回合进行中才接入：步数、Token 与缓存只覆盖观测到的部分，不给出全程速率。",
  noUsageEver: "≈ 按字符估算：该模型未上报用量。要精确 Token，请在模型配置里开启 options.includeUsage: true。",
  noUsageCall: "≈ 按字符估算：本次模型调用结束后才上报用量。",
  prefillHint: "提示与缓存速率的计时窗口包含排队，在托管模型上只是下限",
  shapeHint: "提示速率假定 prompt 计数已含缓存读取；若是分开计数，则只是下限",

  usagePayloads: "用量载荷",
  callsBehindSteps: "每步调用数",
  largestStepPrompt: "最大步 prompt",
  overContext: "超出上下文",
  claimClamped: "已截断",
  tokensWithoutWindow: "无窗口 Token",
  unmeasured: "未计时",
  refused: "已剔除",
  exportTrace: (count) => `↳ 导出 trace（${count} 条载荷）到控制台`,
};

/** The strings for a language. An unknown or absent language reads as
 * English, which is what a host that predates the setting sends. */
export function stringsFor(language: Language | null | undefined): Strings {
  return language === "zh" ? ZH : EN;
}
