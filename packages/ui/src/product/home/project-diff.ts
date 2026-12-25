import { stableJsonStringify } from "@subboost/core/node-identity";
import { buildModuleNameMap } from "@subboost/core/generator/rules";
import type { ConfigState } from "@subboost/ui/store/config-store/definitions";
import type { Project, Section } from "./project-file";

export const labels: Record<string, string> = {
  template: "模板", enabledProxyGroups: "启用组", hiddenProxyGroups: "隐藏组", proxyGroupOrder: "代理组顺序",
  proxyGroupAdvancedModeEnabled: "成员编辑", proxyGroupAdvanced: "组设置", proxyGroupNameOverrides: "组名",
  customProxyGroups: "自定义组", dialerProxyGroups: "中转", groupListeners: "组监听",
  customRules: "手动规则", customRuleSets: "规则集", builtinRuleEdits: "预设规则",
  ruleOrder: "规则顺序", lockedRuleKeys: "规则锁", sources: "订阅源", nodes: "节点", listenerPorts: "节点监听",
  ruleProviderBaseUrl: "规则集基础地址", settings: "", nodeNameFilter: "节点筛选",
  sharedHealthChecks: "共享健康检查", testUrl: "检测地址", testInterval: "检测间隔", testTimeout: "检测超时",
  testLazy: "按需检测", testTolerance: "切换容差", testExpectedStatus: "期望状态码",
};

type Item = { name: string; value: string; position?: number };
function items(part: Record<string, unknown>) {
  const out = new Map<string, Item>();
  for (const [key, value] of Object.entries(part)) {
    const label = labels[key] ?? key;
    if (Array.isArray(value)) {
      value.forEach((entry, index) => {
        const id = typeof entry === "string" ? entry : key === "nodes" ? entry.name : entry.id;
        let name = entry.name || entry.value || id;
        if (key === "customRules" || key === "customRuleSets") {
          const target = entry.target;
          name += " → " + (typeof target === "string" ? target : target.kind + ":" + target.id);
        }
        out.set(key + ":" + id, { name: label + " · " + name, value: stableJsonStringify(entry), position: index + 1 });
      });
    } else if (value && typeof value === "object") {
      for (const [id, entry] of Object.entries(value)) {
        if (key === "settings" && id === "dns" && entry && typeof entry === "object") {
          for (const [field, setting] of Object.entries(entry)) {
            out.set("dns:" + field, { name: "dns." + field, value: stableJsonStringify(setting) });
          }
          continue;
        }
        out.set(key + ":" + id, { name: label ? label + " · " + id : id, value: stableJsonStringify(entry) });
      }
    } else if (value !== undefined) {
      out.set(key, { name: label, value: stableJsonStringify(value) });
    }
  }
  return out;
}

export function projectChanges(before: Project, after: Project) {
  return (Object.keys(after) as Section[]).map(key => {
    const old = items(before[key]!);
    const next = items(after[key]!);
    const added: string[] = [], removed: string[] = [], modified: string[] = [];
    for (const [id, item] of next) {
      const prev = old.get(id);
      if (!prev) added.push(item.name);
      else if (prev.value !== item.value) {
        const numeric = /^(true|false|\d+)$/.test(prev.value) && /^(true|false|\d+)$/.test(item.value);
        if (prev.name !== item.name) modified.push(`${prev.name} 改为 ${item.name}`);
        else modified.push(item.name + (numeric ? ` · ${prev.value} → ${item.value}` : ""));
      } else if (prev.position !== item.position) modified.push(`${item.name} · #${prev.position} → #${item.position}`);
    }
    for (const [id, item] of old) if (!next.has(id)) removed.push(item.name);
    return { key, added, removed, modified };
  });
}

export function referenceWarnings(state: ConfigState) {
  const warnings = new Set<string>();
  const names = buildModuleNameMap(state.proxyGroupNameOverrides);
  const groups = new Map(state.enabledProxyGroups.map(id => ["module:" + id, names[id]]));
  for (const group of state.customProxyGroups) if (group.enabled !== false) groups.set("custom:" + group.id, group.name);
  for (const group of state.dialerProxyGroups) if (group.enabled !== false) groups.set("dialer:" + group.id, group.name);
  const nodes = new Set(state.nodes.map(node => node.name));
  const targets = new Set(["DIRECT", "REJECT", "REJECT-DROP", "PASS", ...nodes]);
  for (const name of groups.values()) {
    if (targets.has(name)) warnings.add("目标重名 · " + name);
    targets.add(name);
  }
  for (const { target } of [...state.customRuleSets, ...state.customRules, ...Object.values(state.builtinRuleEdits)]) {
    if (!target) continue;
    const id = typeof target === "string" ? target : target.kind + ":" + target.id;
    if (!groups.has(id) && !targets.has(id)) warnings.add("找不到规则目标 · " + id);
  }
  for (const group of state.dialerProxyGroups) {
    for (const name of [...group.relayNodes, ...group.targetNodes]) if (!nodes.has(name)) warnings.add("缺少中转或落地节点 · " + name);
  }
  const sources = new Set(state.sources.map(s => s.id));
  for (const options of [...Object.values(state.proxyGroupAdvanced), ...state.customProxyGroups.map(g => g.advanced)]) {
    if (!options) continue;
    for (const id of options.sourceIds ?? []) if (!sources.has(id)) warnings.add("找不到筛选来源 · " + id);
    for (const member of [...options.extraMembers ?? [], ...options.memberOrder ?? []]) {
      if (member.kind === "node" && !nodes.has(member.name)) warnings.add("缺少组成员 · " + member.name);
      if ((member.kind === "custom" || member.kind === "module") && !groups.has(member.kind + ":" + member.id)) {
        warnings.add("缺少成员组 · " + member.id);
      }
    }
  }
  return [...warnings];
}
