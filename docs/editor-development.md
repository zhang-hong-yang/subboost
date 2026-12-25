# SubBoost 编辑器开发与验证

[功能进度与计划](./editor-roadmap.md)列出界面操作和待办事项。本文说明修改一项功能时需要核对哪些代码和输出。开发时使用模拟节点和独立的测试订阅，避免把真实订阅地址、密钥或本地环境文件写入仓库。

## 从界面追到下载的 YAML

| 要查的问题 | 代码入口 |
| --- | --- |
| 左侧模块切换、搜索与滚动 | [高级模式](../packages/ui/src/product/converter/advanced-mode/root.tsx) · [页面布局](../packages/ui/src/product/home/home-layout.tsx) |
| 两侧的代理组和规则排序 | [组列表](../packages/ui/src/product/converter/group-order-list.tsx) · [规则排序](../packages/ui/src/product/converter/use-rule-ordering.ts) · [可视化预览](../packages/ui/src/product/preview/visual-graph.tsx) |
| 预览正确，保存后重新打开却不同 | [保存订阅](../packages/ui/src/product/home/use-subscription-link.tsx) · [载入订阅](../packages/ui/src/product/home/use-editing-subscription-loader.ts) |
| 预览和客户端下载的 YAML 不同 | [浏览器生成参数](../packages/ui/src/store/config-store/generated-yaml.ts) · [服务端生成参数](../packages/core/src/subscription/config-utils.ts) · [共用生成器](../packages/core/src/generator/index.ts) |
| 模板导入后遗漏设置 | [模板校验](../packages/core/src/templates/config-template.ts) · [应用模板](../packages/ui/src/store/config-store/actions/template-actions.ts) · [上传模板](../packages/ui/src/templates/template-library-surface.tsx) |

### 排序与锁

- `proxyGroupOrder` 决定客户端 `proxy-groups` 的排列。`ruleOrder` 决定 `rules` 的匹配优先级。展开代理组后调序使用同一份规则顺序，只移动本组可调整的 `RULE-SET`。
- `lockedRuleKeys` 随订阅保存。重排时按规则键跳过锁定位置，增删规则后序号可能变化。`MATCH` 始终排在末尾。客户端 YAML 只包含最终顺序，无需解析锁定信息。
- 节点搜索后，拖动和方向键只重排可见节点，输入序号则按完整节点列表移动。规则的 `#` 始终是全局位置，数字输入框的计数范围取决于「调整所有规则顺序」开关。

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
4. 保存测试订阅，重新打开并下载 YAML。核对规则顺序、组顺序和健康检查参数。锁定状态应在编辑器恢复，下载文件中不应出现 `lockedRuleKeys`。
