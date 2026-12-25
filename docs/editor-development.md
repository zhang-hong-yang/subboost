# SubBoost 编辑器开发与验证

[功能进度与计划](./editor-roadmap.md)列出界面操作和待办事项。本文说明修改一项功能时需要核对哪些代码和输出。开发时使用模拟节点和独立的测试订阅，避免把真实订阅地址、密钥或本地环境文件写入仓库。

## 从界面追到下载的 YAML

| 要查的问题 | 代码入口 |
| --- | --- |
| 左侧模块切换、搜索与滚动 | [高级模式](../packages/ui/src/product/converter/advanced-mode/root.tsx) · [页面布局](../packages/ui/src/product/home/home-layout.tsx) |
| 各编辑页对应的预览与定位 | [页面状态](../packages/ui/src/product/home/home-layout.tsx) · [节点输出](../packages/ui/src/product/preview/node-output-preview.tsx) · [基础与 DNS](../packages/ui/src/product/preview/dns-preview.tsx) · [YAML 定位](../packages/ui/src/product/preview/diff-highlight.tsx) |
| 两侧的代理组和规则排序 | [组列表](../packages/ui/src/product/converter/group-order-list.tsx) · [规则排序](../packages/ui/src/product/converter/use-rule-ordering.ts) · [可视化预览](../packages/ui/src/product/preview/visual-graph.tsx) |
| 成员草稿、筛选与循环引用 | [成员弹窗](../packages/ui/src/product/converter/advanced-mode/sections/proxy-group-member-editor.tsx) · [组成员面板](../packages/ui/src/product/converter/advanced-mode/sections/proxy-group-advanced-panel.tsx) |
| 节点被哪些组直接引用 | [节点详情](../packages/ui/src/product/converter/advanced-mode/sections/node-management/node-details-dialog.tsx)按当前 YAML 的 `proxy-groups[].proxies` 查找 |
| 新增规则的位置与冲突提示 | [手动添加规则](../packages/ui/src/product/converter/advanced-mode/sections/proxy-groups-custom-rules.tsx) · [插入位置计算](../packages/ui/src/product/converter/advanced-mode/sections/rule-insertion.ts) |
| 预览正确，保存后重新打开却不同 | [保存订阅](../packages/ui/src/product/home/use-subscription-link.tsx) · [载入订阅](../packages/ui/src/product/home/use-editing-subscription-loader.ts) |
| 预览和客户端下载的 YAML 不同 | [浏览器生成参数](../packages/ui/src/store/config-store/generated-yaml.ts) · [服务端生成参数](../packages/core/src/subscription/config-utils.ts) · [共用生成器](../packages/core/src/generator/index.ts) |
| 模板导入后遗漏设置 | [模板校验](../packages/core/src/templates/config-template.ts) · [应用模板](../packages/ui/src/store/config-store/actions/template-actions.ts) · [上传模板](../packages/ui/src/templates/template-library-surface.tsx) |

### 预览联动

`HomeLayout` 维护当前编辑页、预览模式、选中的节点名和规则定位信息。它们仅影响界面，不写入订阅。总览和中转页允许展开查看，只有代理组页的 `VisualGraph` 接收 `groupsOnly`，启用组与组内规则调序。全局规则预览使用独立的 `RulePriorityPreview`。

节点和 DNS 预览从[生成结果](../packages/ui/src/store/config-store/generated-policy-targets.ts)读取，不按导入顺序推断。节点只统计 `proxy-groups[].proxies` 中的直接引用。改动 [YAML 序列化](../packages/core/src/generator/yaml.ts)时，需同步验证单行节点的名称、转义字符和 `dialer-proxy` 定位。用超过 50 个节点的模拟订阅测试跨页选中，确认只滚动列表，页面位置和配置内容不变。

[双向定位](../packages/ui/src/product/converter/row-locator.tsx)按行类型和代理组 ID 或规则键匹配。两侧高亮同一项，只有目标侧滚动并接收键盘焦点。`RevealRow` 在收到新定位请求时处理搜索和折叠，避免干扰后续手动操作。回归时从「全部分类」和筛选结果分别定位预设组、自定义组与组内规则，再从预览定位锁定项和 MATCH。确认调序后仍能定位，单独定位不改变生成的 YAML。

### 排序与锁

- `proxyGroupOrder` 决定客户端 `proxy-groups` 的排列。`ruleOrder` 决定 `rules` 的匹配优先级。展开代理组后调序使用同一份规则顺序，只移动本组可调整的规则，包含指向该组的手写规则。
- `lockedRuleKeys` 随订阅保存。重排时按规则键跳过锁定位置，增删规则后序号可能变化。`MATCH` 始终排在末尾。客户端 YAML 只包含最终顺序，无需解析锁定信息。
- 节点搜索后，拖动和方向键只重排可见节点，输入序号则按完整节点列表移动。规则的 `#` 始终是全局位置，数字输入框的计数范围取决于「调整所有规则顺序」开关。

单条规则的插入预览将草稿传给共用规则生成器，按生成结果计算序号，不写入订阅。新增 `DOMAIN` 或 `DOMAIN-SUFFIX` 时，只查找较早的手写 `DOMAIN`、`DOMAIN-SUFFIX` 和 `DOMAIN-KEYWORD`。若首条覆盖规则去向不同则显示提示。选择提前插入时保留其他已锁定的位置。远程规则集和批量导入不做这项冲突检查。

### 健康检查

在[共用表单](../packages/ui/src/product/converter/advanced-mode/sections/health-check-fields.tsx)编辑参数。[校验与规范化](../packages/core/src/config/health-check.ts)保留显式的 `false` 和零容差。预设组和自定义组从高级设置读取覆盖值，中转组从组本身读取。每个字段依次取单组设置、当前订阅的全局设置、默认值。清空单组字段可恢复继承。

| 编辑器字段 | YAML | 约定 |
| --- | --- | --- |
| `testUrl` | `url` | HTTP(S) 地址，禁止内嵌用户名或密码 |
| `testInterval` | `interval` | 秒，默认 300。新设置需填正整数，保留旧订阅中的 0 |
| `testTimeout` | `timeout` | 毫秒，留空允许沿用客户端默认值 |
| `testTolerance` | `tolerance` | 0 到 65535 毫秒，仅自动测速组输出 |
| `testExpectedStatus` | `expected-status` | 字符串，可填 `204`、`200/302`、`200-299` 或 `*` |
| `testLazy` | `lazy` | `true` 表示最近一个间隔用过该组才继续检测，`false` 表示闲置时也定时检测 |

两级都未指定检测时机时，[普通自动测速组](../packages/core/src/generator/proxy-group-type.ts)输出 `lazy: false`，[中转自动测速组](../packages/core/src/generator/chain.ts)输出 `lazy: true`，故障切换和负载均衡省略该字段。使用远程 `proxy-providers` 时，[提供方的健康检查](../packages/core/src/subscription/proxy-providers.ts)使用订阅级参数。组内覆盖只作用于该组。

### 导入、预览和副本

#### 手动导入链接

[`POST /api/source-import`](../local/app/api/source-import/route.ts)的各次尝试共用 [20 秒时限](../local/src/lib/source-import-limits.ts)，[浏览器](../local/app/page.tsx)最多等待 25 秒。排查长时间加载时，分别检查 DNS、重定向和[压缩响应中断](../local/src/lib/pinned-http.ts)。这项总时限只用于手动导入。

#### 预览规则集

[`POST /api/rules/preview`](../local/app/api/rules/preview/route.ts) 接收 `{ "url": "…" }`，每位已登录管理员每分钟最多请求 60 次。支持文本、YAML 的 `payload` 和 MRS v1 域名或 IP 规则。下载上限 10 MiB，MRS 解压上限 16 MiB。[服务端](../packages/server-core/src/rules/preview.ts)返回 `format`、`behavior`、`items` 和 `truncated`，最多 10,000 条且条目总计不超过 512 KiB。[前端](../packages/ui/src/product/converter/advanced-mode/sections/rule-set-preview.tsx)只在样本内搜索，每页 50 条。预览截断不改变订阅引用的规则集。

#### 创建副本

[订阅列表](../packages/ui/src/dashboard/subscription-dashboard-surface.tsx)复用现有复制接口。副本有独立链接，保留已保存的来源、节点、配置和自动更新间隔。需要保留当时的节点时，在副本中关闭自动更新。

## 模板复用

登录后在首页调好规则，点「上传模板」并命名。保存后在「我的模板」找到它。要套用到正在编辑的订阅，可在首页切到「快捷模式」打开「我的模板」。从独立模板库点「使用」会回到首页的新草稿。两处都需要确认，之后还要在首页单独保存订阅。

- 内置模板切换启用的预设组，清除手动规则、自定义规则集、预设规则修改、规则排序与锁定。保留自定义组和 DNS。
- 私有配置模板保存分组、成员和筛选、中转、规则、健康检查及基础与 DNS。节点连接参数和订阅源不会随模板复制。节点名、来源 ID、中转引用、规则地址和 DNS 原文可能含私人信息。跨订阅使用时要检查引用。
- [模板校验](../packages/core/src/templates/config-template.ts)沿用 v1。旧模板没有 `proxyGroupOrder` 时沿用草稿组序，更新规则但缺少 `lockedRuleKeys` 时按原逻辑清锁。新模板中的空数组表示清空。模板库和首页使用同一账号的草稿，直接打开模板库时也要初始化账号作用域。

回归时分别从首页和直接打开的模板库进入。用模拟数据调整代理组、成员顺序和规则锁，保存再套用，检查生成的 YAML 和锁定位置。取消确认应保留原稿、当前模板标识和所在页面。

## 选择性导入与导出

在配置生成器底部点「配置迁移」。导出时选择要迁移的内容，下载 `subboost-project.json`。导入时选择该文件，可再次缩小范围。展开「导入差异」检查条目后，点「确认替换并应用」。这一步只修改编辑器草稿，核对右侧预览后再保存订阅。取消或关闭不会套用文件。

| 分区 | 保存内容 |
| --- | --- |
| 代理组 | 启用和隐藏列表、自定义组、组顺序、成员和筛选、中转、组监听 |
| 规则集 | 自定义规则集及其目标、规则集基础地址 |
| 规则 | 手动规则、预设规则修改、全局顺序、锁定及国内规则选项 |
| 基础配置 | 端口、健康检查、运行模式和其他基础字段 |
| DNS | `dns`、`hosts`、顶层 `nameserver-policy` |
| 节点 | 当前节点、节点筛选与节点监听端口。替换时会清空原节点回收站 |
| 订阅源 | 原始链接、粘贴的 YAML 或节点文本、来源标签及命名选项 |

节点和订阅源分别选择，两端默认关闭。任一项都可能带有明文凭据。即使不勾选，规则与 DNS 地址、成员名称和来源 ID 也可能含有私人信息。仅导入可信文件。基础配置不迁移本机 `secret`、`authentication`、手写监听器、TLS、隧道、节点及代理提供方等保留字段。修改基础或 DNS 时会重新序列化 YAML，注释和排版可能改变。

[项目文件](../packages/ui/src/product/home/project-file.ts)使用 `subboost-project/v1`，单文件上限 16 MB。按字段白名单生成补丁，复用模板校验与 YAML 生成器。所选分区整块替换，空列表会移除对应旧条目。跨分区引用不会自动补齐。建议将关联的组、规则集和规则一起迁移。[差异明细](../packages/ui/src/product/home/project-diff.ts)按稳定标识比较，每类展示前 50 条，计数包含全部差异。项目文件的读写在浏览器内完成，不上传文件。

## 提交前验证

在仓库根目录使用 [package.json](../package.json) 支持的 Node.js 版本。首次运行先执行 `npm ci` 和 `npm run local:db:generate`。开发服务使用 `npm run dev`。运行完整应用检查前先停止共用同一份 `local/.next` 的开发服务。

本地应用通过 `@local/*` 引用 `local/src/*`。修改路径别名时，同步检查[根目录 TypeScript 配置](../tsconfig.json)、[应用配置](../local/tsconfig.json)和 [Vitest 配置](../vitest.config.ts)。

```bash
npm run lint
npm run test:coverage
npm run check:local-app
```

日常调试可用 `npm run test:unit -- use-rule-ordering health-check-fields rule-set-preview`。完整覆盖率检查还会运行 `test/regression` 下的界面和接口用例。

1. 在浅色、深色和窄屏下分别检查输入与滚动。切换「规则」「代理组」和 YAML 视图，确认定位及搜索没有改变输出。
2. 用三条规则锁住中间一条，再交换另外两条。确认锁定位置不变、`MATCH` 最后、组显示顺序不变。拖动整个代理组后再核对规则顺序。
3. 将全局间隔设为 60 秒、超时设为 3000 毫秒，只将故障切换组超时改成 5000 毫秒。确认说明显示 60 秒，该组输出 `timeout: 5000` 且没有 `tolerance`。
4. 搜索代理组成员，批量移除匹配节点后取消，确认 YAML 不变。再试一次并应用，确认其他成员不变。若甲组已引用乙组，在乙组中应无法添加甲组。
5. 在 `DOMAIN-SUFFIX,example.org,DIRECT` 后添加 `DOMAIN,api.example.org,REJECT`。分别验证保留原顺序、提前插入和前一条已锁定时的提示。
6. 保存测试订阅，重新打开并下载 YAML。核对规则顺序、组顺序、成员列表和健康检查参数。锁定状态应在编辑器恢复，下载文件中不应出现 `lockedRuleKeys`。
