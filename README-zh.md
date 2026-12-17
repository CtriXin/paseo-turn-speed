# turn-speed · 中文定制分支

这是 [Drenalol/paseo-turn-speed](https://github.com/Drenalol/paseo-turn-speed) 的 fork。
`main` 原样跟随上游；`zh` 分支在它之上加了下面这些，各台机器装的都是 `zh`。
上游的英文说明见 [README.md](README.md)，测量原理以它为准，这里只讲差异和维护。

**要接着改这套东西，先读 [AGENTS.md](AGENTS.md)**：那是写给零上下文的 AI 或人的完整手册，
包括代码地图、每条硬约束、怎么验证、怎么发布、哪些还没解决。

## 与上游的差异

| 项 | 上游 | `zh` 分支 |
|---|---|---|
| 语言 | 英文 | 默认中文，设置里可切回 English；设置页入口名跟随语言 |
| 弹层内容 | 全部计数行 | 默认收起，只留速率、花费、Token 构成和当前状态；点「更多」展开其余 |
| 速率口径 | 一排小标签，只改胶囊数字 | 三行并列可点，点哪行胶囊和标题就显示哪个，选中的行有圆点 |
| 点击 | 保存后才生效 | 点下去就生效，保存在后台完成 |
| 弹层高度 | 超出被裁 | 内容超过 Paseo 的上限（视口高的 60%）时内部滚动；「收起」固定在标题下方 |
| 校准 | 弹层和设置页都显示 | 只在诊断模式显示 |
| 花费 | 无 | 本回合、会话累计的估算花费 |
| Token 构成 | 只有一行 in / out | 输入 / 缓存读取 / 输出 三段条，带占比 |
| 会话累计 | 无 | 每个回合结束落盘，重载不丢 |
| 弹层内边距 | 2 | 12（Paseo 0.21 的弹层容器不再留白） |
| 测试脚本 | `.tmp-test/*.test.js` | `.tmp-test/**/*.test.js`（见下） |

## 弹层怎么读

- **速率**三行并列：实时（只在回合运行中有）、解码、全程。点哪一行，胶囊就显示哪个
  数字，选中的行有圆点。回合结束后没有「实时」，胶囊自动回到解码。
- **收起时**只有：速率、本回合花费、会话累计、Token 构成，以及此刻的状态
  （工具运行中、等你确认、子代理运行中）。
- **「更多」**展开其余：首字延迟、缓存命中详情、工具耗时、回合耗时、上下文、
  思考 Token、调用步数和估算说明。它和设置里的「弹层默认展开程度」是同一个开关。
  展开后「收起」固定在标题下方，不随内容滚动，列表底部还有一个。
- 诊断模式不受收起影响，「校准」也在这里。

输入框那一排还有一个 Paseo **自带**的回合统计（点「工作了 …」弹出），行标签是英文。
那是 Paseo 自己的界面，不归本插件管。

## 花费怎么来的

Paseo 只给发布了官方价格的 provider 算花费，走自定义端点的模型一律显示为 0。
这里改为按价目自己估：

```
花费 ≈ 新输入 × 输入单价 + 缓存读取 × 缓存单价 + 输出 × 输出单价
```

- 价目自动读自本机 pi 的 `~/.pi/agent/models.json`（每模型的 `cost`，按每百万 Token 计），
  不需要再填一遍。模型按 id 匹配，带不带 provider 前缀都能对上。
- 没收录的模型用设置里的「默认价目」，也可以按模型单独覆盖。
- 不上报用量的模型只有按字符估出来的输出 Token，所以花费只含输出，且恒带 `≈`。

Token 计数和速率仍是上游的测量逻辑，这次没有改。有一个已知的局限：上游的校准是
按英文设计的，中文输出下估算的 Token 会偏低，只影响带 `≈` 的数字和运行中的实时速率，
上报用量的回合不受影响。详见 [AGENTS.md](AGENTS.md) §8.2。

## 安装

```bash
paseo plugin add github:CtriXin/paseo-turn-speed --ref zh
```

换掉已装的原版时先卸载：

```bash
paseo plugin remove turn-speed
```

`remove` 会把 `~/.paseo/plugin-settings/turn-speed/` 一起删掉，里面是各模型的校准
数据和偏好。要保留就先备份这个目录，装好后放回去再 `paseo plugin reload turn-speed`。

## 跟随上游更新

```bash
git fetch upstream
git checkout main && git merge --ff-only upstream/main
git checkout zh && git rebase main
npm run verify
git push origin zh
```

然后每台机器：

```bash
paseo plugin update turn-speed --ref zh --yes
```

## 开发

```bash
npm ci                 # 只有类型检查和测试用得上
npm run verify         # 类型检查 + 测试 + 客户端包检查
paseo plugin install "$(pwd)"
paseo plugin reload turn-speed   # 每次改完源码
```

看不到 Paseo 界面时，用仓里的预览工具把弹层渲染出来，并能实测点击：

```bash
node scripts/preview/build.mjs
python3 -m http.server 8765 --bind 127.0.0.1 --directory scripts/preview/dist
# 浏览器打开 http://127.0.0.1:8765/index.html ；点击实测：
ego-browser nodejs < scripts/preview/tap-test.js
```

说明见 [scripts/preview/README.md](scripts/preview/README.md)。

两点容易踩：

- 测试用的是 `tsconfig.test.json`（CommonJS、Node10 解析），而 `@getpaseo/plugin`
  只发布了 `exports`。所以被测试引用的模块不能对它做值导入，纯逻辑放在
  `shared/pricing.ts`、`shared/totals.ts`、`shared/i18n.ts` 这类不依赖它的文件里。
- 新增对 `shared/` 的值导入后，tsc 的产物会落到 `.tmp-test/client/`、`.tmp-test/shared/`，
  所以测试脚本用的是递归匹配。看到「通过数正好等于旧数字」时，清掉 `.tmp-test` 再跑一遍。
