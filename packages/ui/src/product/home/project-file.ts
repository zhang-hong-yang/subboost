import { buildDefaultSubBoostTemplateConfig } from "@subboost/core/config/defaults";
import { loadMihomoYaml, dumpMihomoYaml } from "@subboost/core/config/yaml-schema";
import { safeParseJsonObject } from "@subboost/core/json";
import { getNodeEndpointError } from "@subboost/core/node-endpoint";
import { stableJsonStringify } from "@subboost/core/node-identity";
import { normalizeGroupListeners, normalizeListenerPorts } from "@subboost/core/subscription/config-utils";
import { stripImportedNodeControlFieldsFromList } from "@subboost/core/subscription/imported-node-controls";
import { parseNodeNameFilterConfig } from "@subboost/core/subscription/node-name-filter";
import { validateSubBoostTemplateConfig } from "@subboost/core/templates/config-template";
import { sourceArray } from "@subboost/ui/store/config-store/auth-handoff";
import type { ConfigState } from "@subboost/ui/store/config-store/definitions";
import { computeGeneratedYamlResult } from "@subboost/ui/store/config-store/generated-yaml";
import { projectChanges, referenceWarnings } from "./project-diff";
import { mergeProject, type MergeChoice } from "./project-merge";

const schema = "subboost-project/v1";
export const maxProjectBytes = 16 * 1024 * 1024;
export const sectionNames = {
  groups: "代理组", providers: "规则集", rules: "规则", base: "基础配置", dns: "DNS",
  nodes: "节点", sources: "订阅源",
};
export type Section = keyof typeof sectionNames;
export const sections = Object.keys(sectionNames) as Section[];
export const defaults = sections.filter(key => key !== "nodes" && key !== "sources");

type Data = Record<string, unknown>;
export type Project = Partial<Record<Section, Data>>;
const fields = {
  groups: ["template", "enabledProxyGroups", "hiddenProxyGroups", "customProxyGroups", "proxyGroupAdvanced",
    "proxyGroupAdvancedModeEnabled", "dialerProxyGroups", "proxyGroupNameOverrides", "proxyGroupOrder", "groupListeners"],
  providers: ["customRuleSets", "ruleProviderBaseUrl"],
  rules: ["customRules", "builtinRuleEdits", "ruleOrder", "lockedRuleKeys", "cnIpNoResolve", "experimentalCnUseCnRuleSet"],
  base: ["mixedPort", "allowLan", "testUrl", "testInterval", "testLazy", "testTolerance", "testTimeout", "testExpectedStatus", "sharedHealthChecks"],
  dns: [],
  nodes: ["nodes", "nodeNameFilter", "listenerPorts"],
  sources: ["sources"],
} as const satisfies Record<Section, readonly (keyof ConfigState)[]>;

function record(x: unknown): x is Data {
  return !!x && typeof x === "object" && !Array.isArray(x);
}

// Never move generated sections, controller credentials or embedded provider definitions through base settings.
const localKeys = new Set(["proxies", "proxy-providers", "proxy-groups", "rule-providers", "rules", "secret",
  "authentication", "listeners", "tls", "tunnels", "__proto__", "constructor", "prototype"]);
function yamlSection(key: string) {
  if (localKeys.has(key)) return "local";
  return ["dns", "nameserver-policy", "hosts"].includes(key) ? "dns" : "base";
}

function readYaml(text: string) {
  const data = text.trim() ? loadMihomoYaml(text) : {};
  if (!record(data)) throw new Error("请先修正当前的基础与 DNS 配置。");
  return data;
}

function selectFields(keys: readonly string[], data: object): Data {
  return Object.fromEntries(keys.map(key => [key, (data as Data)[key]]));
}

function snapshot(state: ConfigState, selected: Section[]): Project {
  const result: Project = {};
  const yaml = selected.some(key => key === "base" || key === "dns") ? readYaml(state.dnsYaml) : {};
  for (const key of selected) {
    const part = selectFields(fields[key], state);
    if (key === "base" || key === "dns") {
      part.settings = Object.fromEntries(Object.entries(yaml).filter(([k]) => yamlSection(k) === key));
    }
    if (key === "sources") part.sources = sourceArray(state.sources, false);
    result[key] = part;
  }
  return result;
}

export function exportProject(state: ConfigState, selected: Section[]) {
  if (!selected.length) throw new Error("请选择要导出的内容。");
  const text = JSON.stringify({ schema, sections: snapshot(state, selected) }, null, 2);
  if (new Blob([text]).size > maxProjectBytes) throw new Error("文件超过 16 MB，请分开导出。");
  return text;
}

export function readProject(text: string): Project {
  const doc = safeParseJsonObject(text.replace(/^\uFEFF/, ""));
  if (doc?.schema !== schema || !record(doc.sections) || !Object.keys(doc.sections).length) {
    throw new Error("请选择 SubBoost 导出的项目 JSON 文件。客户端 YAML 请在「导入」页使用。");
  }
  for (const [key, part] of Object.entries(doc.sections)) {
    if (!Object.hasOwn(fields, key) || !record(part)) throw new Error("无法识别项目分区，请检查文件版本。");
  }
  return doc.sections;
}

function unique(items: unknown, field = "id") {
  if (!Array.isArray(items)) throw new Error("列表格式不正确。");
  const seen = new Set<string>();
  for (const item of items) {
    const id = item?.[field];
    if (typeof id !== "string" || !id.trim() || seen.has(id.trim())) throw new Error("列表中存在空白或重复的标识，请检查项目文件。");
    seen.add(id.trim());
  }
}

function validatePart(key: Section, part: Data) {
  for (const field of fields[key]) {
    if (!Object.hasOwn(part, field) && !["testLazy", "testTolerance", "testTimeout", "testExpectedStatus"].includes(field)) {
      throw new Error(`${sectionNames[key]}缺少 ${field}，已停止导入。`);
    }
  }
  for (const name of ["customProxyGroups", "dialerProxyGroups", "customRules", "customRuleSets", "groupListeners", "sources"]) {
    if (Object.hasOwn(part, name)) unique(part[name]);
  }
}

function connections(input: Data, patch: Partial<ConfigState>) {
  if (input.nodes !== undefined) {
    unique(input.nodes, "name");
    const nodes = input.nodes as ConfigState["nodes"];
    if (nodes.some(node => typeof node.type !== "string" || !node.type.trim() || getNodeEndpointError(node))) {
      throw new Error("节点类型或地址无效。");
    }
    const ports = normalizeListenerPorts(input.listenerPorts) ?? {};
    if (!record(input.listenerPorts) || Object.keys(ports).length !== Object.keys(input.listenerPorts).length) {
      throw new Error("节点监听端口无效。");
    }
    patch.nodes = stripImportedNodeControlFieldsFromList(nodes);
    patch.nodeNameFilter = parseNodeNameFilterConfig(input.nodeNameFilter);
    patch.listenerPorts = ports;
    patch.deletedNodes = [];
    patch.deletedNodeNames = [];
  }
  if (input.sources !== undefined) {
    const sources = sourceArray(input.sources, false);
    if (!sources || sources.some(s => s.type === "url" && s.content &&
      (!URL.canParse(s.content) || !/^https?:\/\//i.test(s.content.trim())))) {
      throw new Error("订阅源格式或地址无效。");
    }
    patch.sources = sources;
  }
}

export function previewProject(state: ConfigState, file: Project, selected: Section[], decisions?: ReadonlyMap<string, boolean>) {
  const input: Data = {};
  const localYaml = selected.some(key => key === "base" || key === "dns") ? readYaml(state.dnsYaml) : {};
  let yaml = { ...localYaml };
  for (const key of selected) {
    const part = file[key];
    if (!part) throw new Error("项目缺少所选分区。");
    validatePart(key, part);
    Object.assign(input, selectFields(fields[key], part));
    if (key === "base" || key === "dns") {
      if (!record(part.settings) || Object.keys(part.settings).some(k => yamlSection(k) !== key)) {
        throw new Error(`${sectionNames[key]}中存在不属于该分区的字段。`);
      }
      if (part.settings.dns !== undefined && !record(part.settings.dns)) throw new Error("DNS 配置必须为对象。");
      for (const k of Object.keys(yaml)) if (yamlSection(k) === key) delete yaml[k];
      Object.assign(yaml, part.settings);
    }
  }

  // Validate against the resulting group/rule context. Only copy fields the user selected.
  const context = buildDefaultSubBoostTemplateConfig("minimal");
  for (const key of ["groups", "providers", "rules"] as const) {
    Object.assign(context, selectFields(fields[key], state));
  }
  const checked = validateSubBoostTemplateConfig({ ...context, ...input }, "project");
  if (!checked.ok) throw new Error(checked.error);
  const patch: Partial<ConfigState> = {};
  for (const key of selected) {
    if (key !== "nodes" && key !== "sources") Object.assign(patch, selectFields(fields[key], checked.config));
  }
  if (selected.includes("groups")) {
    patch.groupListeners = normalizeGroupListeners(input.groupListeners);
    if (patch.groupListeners.length !== (input.groupListeners as unknown[]).length) throw new Error("代理组监听设置无效或重复。");
  }
  connections(input, patch);
  let choices: MergeChoice[] = [];
  if (decisions) {
    ({ choices, yaml } = mergeProject(state, patch, decisions, localYaml, yaml, fields));
  }
  if (stableJsonStringify(yaml) !== stableJsonStringify(localYaml)) {
    patch.dnsYaml = dumpMihomoYaml(yaml);
  }
  const next = { ...state, ...patch };
  const generated = computeGeneratedYamlResult(next);
  if (generated.error) throw new Error(generated.error);
  const changes = projectChanges(snapshot(state, selected), snapshot(next, selected));
  return {
    changes,
    choices,
    warnings: referenceWarnings(next),
    patch: { ...patch, generatedYaml: generated.yaml, generatedYamlError: null, draftRevision: state.draftRevision + 1 },
  };
}
