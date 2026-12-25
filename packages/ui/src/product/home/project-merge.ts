import { buildModuleNameMap } from "@subboost/core/generator/rules";
import { normalizeProxyGroupRuleTarget, resolveProxyGroupTargetName } from "@subboost/core/proxy-group-targets";
import { normalizeGroupListeners } from "@subboost/core/subscription/config-utils";
import { sourceArray } from "@subboost/ui/store/config-store/auth-handoff";
import { stableJsonStringify } from "@subboost/core/node-identity";
import type { ProxyGroupAdvancedConfig, ProxyGroupRuleTarget } from "@subboost/core/types/config";
import type { ConfigState } from "@subboost/ui/store/config-store/definitions";
import { labels } from "./project-diff";
import type { Section } from "./project-file";

export type MergeChoice = { key: string; section: Section; name: string; conflict: boolean; useFile: boolean };
type Data = Record<string, unknown>;

// When the same entry was independently created in both projects, retain its local ID and references.
function aliases<T extends { id: string }>(local: T[], file: T[], identity: (item: T) => string) {
  const existing = new Set(local.map(item => item.id));
  const reserved = new Set(file.map(item => item.id));
  const byName = new Map<string, string>();
  const remap = new Map<string, string>();
  const incoming = new Set<string>();
  for (const item of local) {
    const name = identity(item);
    byName.set(name, byName.has(name) ? "" : item.id);
  }
  for (const item of file) {
    const name = identity(item);
    if (incoming.has(name)) byName.delete(name);
    incoming.add(name);
  }
  for (const item of file) {
    const id = byName.get(identity(item));
    if (!existing.has(item.id) && id && !reserved.has(id)) {
      remap.set(item.id, id);
    }
  }
  return remap;
}

function matchReferences(state: ConfigState, patch: Partial<ConfigState>) {
  const custom = aliases(state.customProxyGroups, patch.customProxyGroups ?? [], g => g.name);
  const dialer = aliases(state.dialerProxyGroups, patch.dialerProxyGroups ?? [], g => g.name);
  const providers = aliases(state.customRuleSets, patch.customRuleSets ?? [], p => p.name);
  const rules = aliases(state.customRules, patch.customRules ?? [], r => r.type + "," + r.value);

  const names = {
    moduleNames: buildModuleNameMap(patch.proxyGroupNameOverrides),
    customProxyGroups: patch.customProxyGroups,
    literalTargetNames: (patch.nodes ?? state.nodes).map(n => n.name),
  };
  function target(value: ProxyGroupRuleTarget): ProxyGroupRuleTarget {
    const ref = normalizeProxyGroupRuleTarget(value, names);
    if (!ref || typeof ref === "string" || ref.kind !== "custom" || !custom.has(ref.id)) return value;
    return { ...ref, id: custom.get(ref.id)! };
  }
  function advanced(options: ProxyGroupAdvancedConfig) {
    for (const members of [options.extraMembers, options.excludedMembers, options.memberOrder]) {
      for (const member of members ?? []) if (member.kind === "custom") member.id = custom.get(member.id) ?? member.id;
    }
  }
  for (const group of patch.customProxyGroups ?? []) {
    group.id = custom.get(group.id) ?? group.id;
    if (group.advanced) advanced(group.advanced);
  }
  for (const group of patch.dialerProxyGroups ?? []) group.id = dialer.get(group.id) ?? group.id;
  for (const options of Object.values(patch.proxyGroupAdvanced ?? {})) advanced(options);
  for (const listener of patch.groupListeners ?? []) {
    const ref = listener.target;
    if (ref.kind === "custom") ref.id = custom.get(ref.id) ?? ref.id;
    if (ref.kind === "dialer") ref.id = dialer.get(ref.id) ?? ref.id;
  }
  for (const rule of patch.customRuleSets ?? []) {
    rule.id = providers.get(rule.id) ?? rule.id;
    rule.target = target(rule.target);
  }
  for (const rule of patch.customRules ?? []) {
    rule.id = rules.get(rule.id) ?? rule.id;
    rule.target = target(rule.target);
  }
  for (const edit of Object.values(patch.builtinRuleEdits ?? {})) if (edit.target) edit.target = target(edit.target);
  if (patch.lockedRuleKeys) {
    const keys = new Map<string, string>();
    for (const [from, to] of providers) keys.set("custom-rule-set:" + from, "custom-rule-set:" + to);
    for (const [from, to] of rules) keys.set("custom-rule:" + from, "custom-rule:" + to);
    patch.lockedRuleKeys = patch.lockedRuleKeys.map(key => keys.get(key) ?? key);
  }
}

// Only the validated import patch is changed. Neither the original file nor the draft is edited.
export function mergeProject(state: ConfigState, patch: Partial<ConfigState>, decisions: ReadonlyMap<string, boolean>,
  localYaml: Data, yaml: Data, fields: Record<Section, readonly (keyof ConfigState)[]>) {
  const choices: MergeChoice[] = [];
  matchReferences(state, patch);
  function take(section: Section, field: string, id: string, name: string, local: unknown, incoming: unknown) {
    if (incoming === undefined || stableJsonStringify(local) === stableJsonStringify(incoming)) return false;
    const key = JSON.stringify([section, field, id]);
    const conflict = local !== undefined;
    const useFile = decisions.get(key) ?? !conflict;
    choices.push({ key, section, name, conflict, useFile });
    return useFile;
  }

  function list<T>(section: Section, field: string, local: T[], incoming: T[], id: (row: T) => string, label: (row: T) => string) {
    const rows = new Map(local.map(row => [id(row), row]));
    if (rows.size !== local.length) throw new Error(labels[field] + "存在重复标识，请先检查本地配置。");
    for (const row of incoming) {
      const key = id(row);
      const old = rows.get(key);
      const display = old && label(old) !== label(row) ? label(old) + " → " + label(row) : label(row);
      const saved = field === "sources" && old ? sourceArray([old], false)?.[0] : old;
      if (take(section, field, key, labels[field] + " · " + display, saved, row)) rows.set(key, row);
    }
    return [...rows.values()];
  }

  function settings(section: Section, field: string, local: Data, incoming: Data) {
    const result = new Map(Object.entries(local));
    for (const [id, value] of Object.entries(incoming)) {
      const old = result.get(id);
      const label = field === "settings" ? id : (labels[field] ?? field) + " · " + id;
      const detail = typeof value === "number" && typeof old === "number" ? ` · ${old} → ${value}` : "";
      if (take(section, field, id, label + detail, old, value)) result.set(id, value);
    }
    return Object.fromEntries(result);
  }

  if (patch.customProxyGroups) {
    patch.customProxyGroups = list("groups", "customProxyGroups", state.customProxyGroups, patch.customProxyGroups,
      g => g.id, g => g.name + " (" + g.groupType + ")");
    patch.dialerProxyGroups = list("groups", "dialerProxyGroups", state.dialerProxyGroups, patch.dialerProxyGroups!,
      g => g.id, g => g.name);
    const listenerKey = (l: ConfigState["groupListeners"][number]) => l.target.kind + ":" + l.target.id;
    const localIds = new Map(state.groupListeners.map(l => [listenerKey(l), l.id]));
    for (const l of patch.groupListeners!) l.id = localIds.get(listenerKey(l)) ?? l.id;
    patch.groupListeners = normalizeGroupListeners(list("groups", "groupListeners", state.groupListeners,
      patch.groupListeners!, listenerKey, l => l.target.id + " · " + l.port));
    patch.enabledProxyGroups = list("groups", "enabledProxyGroups", state.enabledProxyGroups,
      patch.enabledProxyGroups!.filter(id => !state.hiddenProxyGroups.includes(id)), id => id, id => id);
    delete patch.hiddenProxyGroups;
    delete patch.template;
    delete patch.proxyGroupOrder;
  }
  if (patch.customRuleSets) patch.customRuleSets = list("providers", "customRuleSets", state.customRuleSets,
    patch.customRuleSets, r => r.id, r => r.name);
  if (patch.customRules) {
    const names = {
      moduleNames: buildModuleNameMap(state.proxyGroupNameOverrides),
      customProxyGroups: patch.customProxyGroups ?? state.customProxyGroups,
      fallbackTarget: "未找到目标组",
    };
    patch.customRules = list("rules", "customRules", state.customRules, patch.customRules, r => r.id,
      r => r.type + "," + r.value + " → " + resolveProxyGroupTargetName(r.target, names));
    delete patch.ruleOrder;
    const keys = new Set([
      ...patch.customRules.map(r => "custom-rule:" + r.id),
      ...(patch.customRuleSets ?? state.customRuleSets).map(r => "custom-rule-set:" + r.id),
    ]);
    patch.lockedRuleKeys = list("rules", "lockedRuleKeys", state.lockedRuleKeys,
      patch.lockedRuleKeys!.filter(key => !key.startsWith("custom-") || keys.has(key)), id => id, id => id);
  }
  if (patch.nodes) {
    patch.nodes = list("nodes", "nodes", state.nodes, patch.nodes, n => n.name, n => n.name);
    delete patch.deletedNodes;
    delete patch.deletedNodeNames;
  }
  if (patch.sources) patch.sources = list("sources", "sources", state.sources, patch.sources, s => s.id, s => s.name || s.id);

  for (const section of Object.keys(fields) as Section[]) {
    for (const field of fields[section]) {
      const value = patch[field];
      if (Array.isArray(value)) continue;
      if (value && typeof value === "object" && field !== "nodeNameFilter") {
        Object.assign(patch, { [field]: settings(section, field, state[field] as Data, value as Data) });
      } else if (!take(section, field, "", labels[field] ?? field, state[field], value)) delete patch[field];
    }
  }

  const { dns, hosts, "nameserver-policy": policy, ...base } = yaml;
  const result = settings("base", "settings", localYaml, base);
  for (const [key, value] of Object.entries({ dns, hosts, "nameserver-policy": policy })) {
    const old = localYaml[key];
    if (value === undefined || value === old) continue;
    const record = (v: unknown): v is Data => !!v && typeof v === "object" && !Array.isArray(v);
    if (record(value) && (old === undefined || record(old))) {
      const merged = settings("dns", key, old ?? {}, value);
      if (Object.keys(merged).length) result[key] = merged;
    } else if (take("dns", "settings", key, key, old, value)) result[key] = value;
  }
  return { choices, yaml: result };
}
