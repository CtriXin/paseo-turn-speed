import type { Language } from "./i18n";

/** Settings screen strings, apart from the popover's so each stays short. */

export interface SettingsStrings {
  /** The screen's name in the host's list of plugin settings. */
  screenTitle: string;
  loading: string;
  retry: string;
  reloadSettings: string;

  sectionDisplay: string;
  language: string;
  languageHint: string;
  langZh: string;
  langEn: string;
  detail: string;
  detailHint: string;
  detailSimple: string;
  detailFull: string;

  sectionPill: string;
  idlePill: string;
  idlePillHint: string;
  speedBasis: string;
  speedBasisHint: string;
  basisLive: string;
  basisDecode: string;
  basisTurn: string;
  cacheInPill: string;
  cacheInPillHint: string;
  tokenFormat: string;
  tokenCompact: string;
  tokenPlain: string;

  sectionLive: string;
  window: string;
  windowHint: string;
  seconds: (count: number) => string;
  manualCpt: string;
  manualCptHint: string;
  cpt: string;
  cptHint: string;
  apply: string;
  applyValue: string;

  sectionAccuracy: string;
  rateLimit: string;
  rateLimitHint: string;
  applyLimit: string;

  sectionCache: string;
  cacheInfo: string;
  cacheReporting: string;
  cacheReportingHint: string;
  cacheAuto: string;
  cacheInclusive: string;
  cacheSeparate: string;

  sectionPromptSpeed: string;
  promptSpeedInfo: string;
  promptSpeedSwitch: string;
  promptSpeedHint: string;
  promptRateLimit: string;
  promptRateLimitHint: string;

  sectionCost: string;
  costInfo: string;
  source: string;
  sourceRead: (path: string, count: number) => string;
  sourceMissing: (path: string, reason: string) => string;
  sourceUnknown: string;
  defaultRate: string;
  defaultRateHint: string;
  rateInput: string;
  rateCached: string;
  rateOutput: string;
  saveRate: string;
  clearRate: string;
  overrides: string;
  overridesHint: string;
  overrideModel: string;
  addOverride: string;
  noOverrides: string;
  removeOverride: string;
  badRate: string;

  sectionDiagnostics: string;
  diagnosticsInfo: string;
  traceSwitch: string;
  traceHint: string;

  sectionCalibration: string;
  calibrationInfo: string;
  noMeasurements: string;
  charsPerTok: (value: string) => string;
}

const EN: SettingsStrings = {
  screenTitle: "Turn speed",
  loading: "Loading settings\u2026",
  retry: "Retry",
  reloadSettings: "Reload settings",

  sectionDisplay: "Display",
  language: "Language",
  languageHint: "Language of the pill, the popover and this screen.",
  langZh: "\u4e2d\u6587",
  langEn: "English",
  detail: "Popover detail",
  detailHint:
    "Folded keeps what a person scans (rates, cost, token mix) and hides the rest behind the popover's own More row; Unfolded shows everything. The More row and this setting are the same switch.",
  detailSimple: "Folded",
  detailFull: "Unfolded",

  sectionPill: "Pill",
  idlePill: "Show pills for idle agents",
  idlePillHint: "Off keeps the composer track clean: pills appear only while a turn runs or right after it.",
  speedBasis: "Speed basis",
  speedBasisHint:
    "Live estimates the running call and falls back to decode windows; Decode averages decode windows only; Whole turn divides tokens by turn time (user waits excluded).",
  basisLive: "Live decode (default)",
  basisDecode: "Decode windows",
  basisTurn: "Whole turn",
  cacheInPill: "Show cache hit rate in the pill",
  cacheInPillHint: "Appends the turn's prompt cache hit rate to the composer pill. The popover always shows it.",
  tokenFormat: "Token format",
  tokenCompact: "Compact (1.2k)",
  tokenPlain: "Grouped (1 240)",

  sectionLive: "Live estimate",
  window: "Live smoothing window",
  windowHint: "Tok/s is averaged over this window while a model call streams.",
  seconds: (count) => `${count} second${count === 1 ? "" : "s"}`,
  manualCpt: "Manual chars per token",
  manualCptHint:
    "Overrides auto-calibration for the live token estimate. Calibration keeps learning in the background.",
  cpt: "Chars per token",
  cptHint: "Typical values: 3\u20134 for English, 5\u20136 for Cyrillic text.",
  apply: "Apply",
  applyValue: "Apply value",

  sectionAccuracy: "Accuracy guard",
  rateLimit: "Implausible rate limit (tok/s)",
  rateLimitHint:
    "A step implying a faster decode than this is treated as late usage from a previous message and dropped from the turn instead of inflating the rate.",
  applyLimit: "Apply limit",

  sectionCache: "Prompt cache",
  cacheInfo:
    "Hit rate = cache reads / (new input + cache writes + cache reads), summed over the turn's model calls. Paseo does not report cache writes, so that term is currently always 0.",
  cacheReporting: "How cache reads are reported",
  cacheReportingHint:
    "Auto infers the shape from the turn: one call whose cache reads exceed its prompt can only mean separate counters, and it decides for every call. Claude and OpenCode report cache reads on top of the prompt; most OpenAI-compatible providers fold them in.",
  cacheAuto: "Auto (default)",
  cacheInclusive: "Included in prompt (OpenAI-style)",
  cacheSeparate: "Separate from prompt (Anthropic-style)",

  sectionPromptSpeed: "Prompt processing speed",
  promptSpeedInfo:
    "Beta. Paseo reports no prefill timing of its own, so the windows are this plugin's own clock: the turn's TTFT for the first call, then from one call's usage to the next call's first token. On a local server that is a prompt being read; on a hosted one the same window also holds queueing and network, which is why every number in this group is a floor. Only a window that is one model call reading one prompt gets a rate \u2014 and a prompt the cache restored without computing it is reported as cache load, which is a memory figure rather than a model one.",
  promptSpeedSwitch: "Show prompt processing speed (beta)",
  promptSpeedHint:
    "Adds to the turn popover: tok/s over the prompt tokens the model had to compute, a cache-load row when the cache carried the prompt, and a rate pooled over the turn's later calls. Off prints no prompt rate anywhere, including the one this row used to guess from the whole prompt.",
  promptRateLimit: "Implausible prompt rate (tok/s)",
  promptRateLimitHint:
    "A prompt window implying a faster rate than this measures a queue or a misread prompt rather than a model computing, so it is refused a number. Prompt processing runs far above decode rates, and a cache read above that again.",

  sectionCost: "Cost estimate",
  costInfo:
    "Cost \u2248 tokens \u00d7 the rate per million tokens. The rates come from pi's models.json when this machine runs pi; a model it does not list falls back to the default rate, and a per-model rate overrides both. Paseo's own cost is kept for the providers that publish one.",
  source: "Price source",
  sourceRead: (path, count) => `${count} models priced from ${path}`,
  sourceMissing: (path, reason) => `No rates from ${path}: ${reason}`,
  sourceUnknown: "Not read yet.",
  defaultRate: "Default rate",
  defaultRateHint: "Per million tokens, for models the source does not list.",
  rateInput: "Input",
  rateCached: "Cache read",
  rateOutput: "Output",
  saveRate: "Save rate",
  clearRate: "Clear rate",
  overrides: "Per-model rates",
  overridesHint: "By the model id the popover shows. These win over the source.",
  overrideModel: "Model id",
  addOverride: "Add model rate",
  noOverrides: "No per-model rates set.",
  removeOverride: "Remove",
  badRate: "Enter numbers of 0 or more.",

  sectionDiagnostics: "Diagnostics",
  diagnosticsInfo:
    "Every number in the popover is derived. Diagnostics shows the inputs instead: the usage payloads as they arrived, the baselines each difference was taken against, and the red flags where the turn's own numbers cannot hold at once. Read by scripts/verify-against-db.mjs against the provider's records.",
  traceSwitch: "Usage trace in the popover",
  traceHint:
    "Adds the raw payload lines, the call count behind each step, and an export for the verification script. Costs nothing when off, and changes no measurement.",

  sectionCalibration: "Calibration",
  calibrationInfo: "Learned per model from real usage: chars per output token, blended 0.7/0.3 and clamped to 2..8.",
  noMeasurements: "No measurements yet. Finish a turn with usage enabled.",
  charsPerTok: (value) => `${value} chars/tok`,
};

const ZH: SettingsStrings = {
  screenTitle: "回合速度",
  loading: "正在加载设置…",
  retry: "重试",
  reloadSettings: "重新加载设置",

  sectionDisplay: "显示",
  language: "语言",
  languageHint: "胶囊、弹层和本设置页使用的语言。",
  langZh: "中文",
  langEn: "English",
  detail: "弹层默认展开程度",
  detailHint: "收起：只留速率、花费和 Token 构成，其余收进弹层自己的「更多」行。展开：全部显示。「更多」和这里是同一个开关。",
  detailSimple: "收起",
  detailFull: "展开",

  sectionPill: "胶囊",
  idlePill: "空闲的 agent 也显示胶囊",
  idlePillHint: "关闭后保持输入栏干净：只在回合运行中或刚结束时出现。",
  speedBasis: "速率口径",
  speedBasisHint: "实时：估算当前这次调用，拿不到时退回解码窗口；解码：只对解码窗口求平均；全程：Token 数除以回合时间（不含等待你输入的时间）。",
  basisLive: "实时解码（默认）",
  basisDecode: "解码窗口",
  basisTurn: "全程",
  cacheInPill: "胶囊里显示缓存命中率",
  cacheInPillHint: "把本回合的提示缓存命中率附在胶囊后面。弹层里始终会显示。",
  tokenFormat: "Token 格式",
  tokenCompact: "紧凑（1.2k）",
  tokenPlain: "分组（1 240）",

  sectionLive: "实时估算",
  window: "实时平滑窗口",
  windowHint: "模型流式输出时，tok/s 按这个窗口求平均。",
  seconds: (count) => `${count} 秒`,
  manualCpt: "手动指定每 Token 字符数",
  manualCptHint: "覆盖实时 Token 估算的自动校准。校准仍在后台继续学习。",
  cpt: "每 Token 字符数",
  cptHint: "常见值：英文 3–4，西里尔文 5–6。",
  apply: "应用",
  applyValue: "应用数值",

  sectionAccuracy: "合理性保护",
  rateLimit: "不合理速率上限（tok/s）",
  rateLimitHint: "某一步推算出比这更快的解码，就当作上一条消息迟到的用量，从本回合剔除，而不是抬高速率。",
  applyLimit: "应用上限",

  sectionCache: "提示缓存",
  cacheInfo:
    "命中率 = 缓存读取 /（新输入 + 缓存写入 + 缓存读取），对本回合各次调用求和。Paseo 不上报缓存写入，所以这一项目前恒为 0。",
  cacheReporting: "缓存读取如何上报",
  cacheReportingHint:
    "自动：从本回合推断——只要有一次调用的缓存读取超过它的 prompt，就只能是分开计数，并对每次调用都生效。Claude 和 OpenCode 的缓存读取叠在 prompt 之上；多数 OpenAI 兼容的服务把它算在 prompt 里。",
  cacheAuto: "自动（默认）",
  cacheInclusive: "算在 prompt 里（OpenAI 式）",
  cacheSeparate: "与 prompt 分开（Anthropic 式）",

  sectionPromptSpeed: "提示处理速度",
  promptSpeedInfo:
    "测试版。Paseo 自己不上报预填充计时，所以这里的窗口是本插件自己的时钟：第一次调用用本回合的 TTFT，之后从上一次调用的用量到下一次调用的首字。本地服务上这对应读取 prompt；托管服务上同一个窗口还包含排队和网络，所以这一组的每个数都只是下限。只有「一次调用读一个 prompt」的窗口才给出速率——被缓存直接恢复、没有计算的 prompt 记为缓存加载，那是内存的数字，不是模型的。",
  promptSpeedSwitch: "显示提示处理速度（测试版）",
  promptSpeedHint:
    "在回合弹层里增加：模型实际计算的 prompt Token 的 tok/s、缓存扛起 prompt 时的缓存加载行，以及本回合后续调用合并的速率。关闭时任何地方都不打印 prompt 速率。",
  promptRateLimit: "不合理 prompt 速率上限（tok/s）",
  promptRateLimitHint:
    "一个 prompt 窗口推算出比这更快的速率，量到的是排队或读错的 prompt，而不是模型在计算，所以不给数字。提示处理远高于解码速率，缓存读取又更高。",

  sectionCost: "花费估算",
  costInfo:
    "花费 ≈ Token 数 × 每百万 Token 单价。本机装有 pi 时，单价自动读自 pi 的 models.json；没收录的模型用默认价目，也可以按模型单独覆盖。发布官方价格的 provider，仍以 Paseo 自己给出的花费为准。",
  source: "价目来源",
  sourceRead: (path, count) => `已从 ${path} 读取 ${count} 个模型的价目`,
  sourceMissing: (path, reason) => `未从 ${path} 读到价目：${reason}`,
  sourceUnknown: "尚未读取。",
  defaultRate: "默认价目",
  defaultRateHint: "每百万 Token 的单价，用于价目来源没收录的模型。",
  rateInput: "输入",
  rateCached: "缓存读取",
  rateOutput: "输出",
  saveRate: "保存价目",
  clearRate: "清除价目",
  overrides: "按模型覆盖",
  overridesHint: "按弹层里显示的模型 id 填写，优先于价目来源。",
  overrideModel: "模型 id",
  addOverride: "添加模型价目",
  noOverrides: "还没有设置按模型的价目。",
  removeOverride: "删除",
  badRate: "请填写不小于 0 的数字。",

  sectionDiagnostics: "诊断",
  diagnosticsInfo:
    "弹层里的每个数字都是推出来的。诊断显示的是输入：到达时的用量载荷、每次作差所基于的基线，以及本回合自身数字对不上的红旗。由 scripts/verify-against-db.mjs 对照 provider 的记录来读。",
  traceSwitch: "在弹层里显示用量 trace",
  traceHint: "增加原始载荷行、每步背后的调用次数，以及供校验脚本使用的导出。关闭时零开销，也不改变任何测量。",

  sectionCalibration: "校准",
  calibrationInfo: "按模型从真实用量学习：每输出 Token 的字符数，按 0.7/0.3 混合，并限制在 2..8。",
  noMeasurements: "还没有测量。在开启用量上报的情况下完成一个回合。",
  charsPerTok: (value) => `${value} 字符/Token`,
};

export function settingsStringsFor(language: Language | null | undefined): SettingsStrings {
  return language === "zh" ? ZH : EN;
}
