import { expect, it } from "vitest";
import { loadMihomoYaml } from "@subboost/core/config/yaml-schema";
import { initialState, type ConfigState } from "@subboost/ui/store/config-store/definitions";
import { exportProject, previewProject, readProject, sections } from "./project-file";

const local: ConfigState = {
  ...initialState, enabledProxyGroups: ["select"], hiddenProxyGroups: ["github"],
  customProxyGroups: [{ id: "broker", name: "券商", emoji: "", groupType: "select", advanced: {} }],
  proxyGroupOrder: ["custom:broker", "module:select"],
  dialerProxyGroups: [{ id: "relay", name: "Relay", type: "select", relayNodes: [], targetNodes: [] }],
  groupListeners: [{ id: "l", port: 8100, target: { kind: "custom", id: "broker" } }],
  customRuleSets: [{ id: "p", name: "券商域名", path: "geosite/test.mrs", behavior: "domain", target: "DIRECT" }],
  customRules: [{ id: "a", type: "DOMAIN", value: "one.example.org", target: "DIRECT" }],
  ruleOrder: ["custom-rule-set:p", "custom-rule:a"],
};
const target = { kind: "custom", id: "other" } as const;
const remote: ConfigState = {
  ...initialState, enabledProxyGroups: ["auto", "select", "github"],
  customProxyGroups: [{ ...local.customProxyGroups[0], id: "other", groupType: "fallback" },
    { id: "new", name: "新组", emoji: "", groupType: "select", advanced: { extraMembers: [target, { kind: "direct" }] } }],
  proxyGroupAdvanced: { auto: { memberOrder: [target, { kind: "custom", id: "new" }] } },
  dialerProxyGroups: [{ ...local.dialerProxyGroups[0], id: "relay2" }],
  groupListeners: [{ id: "x", port: 8101, target }, { id: "l", port: 8102, target: { kind: "dialer", id: "relay2" } }],
  customRuleSets: [{ ...local.customRuleSets[0], id: "q", target, path: "geosite/other.mrs" }],
  customRules: [{ ...local.customRules[0], id: "b", target },
    { id: "c", type: "DOMAIN", value: "two.example.org", target: "custom:other" }],
  builtinRuleEdits: { "module:ai:anthropic": { target }, "module:ai:openai": { enabled: false } },
  lockedRuleKeys: ["custom-rule:b", "custom-rule-set:q", "custom-rule:c", "module:ai:anthropic"],
};
const file = readProject(exportProject(remote, sections));

it("matches unique names and rule conditions, retains local priority and remaps references without mutating the file", () => {
  const before = structuredClone(file);
  const state = structuredClone(local);
  const preview = previewProject(state, file, sections, new Map());
  const { patch, choices } = preview;
  expect(choices.some(c => c.conflict && c.name.includes("券商"))).toBe(true);
  expect(choices.every(c => c.conflict !== c.useFile)).toBe(true);
  expect(patch.enabledProxyGroups).toEqual(["select", "auto"]);
  expect(patch.customProxyGroups?.[0]).toEqual(local.customProxyGroups[0]);
  expect(patch.customRules?.[0]).toEqual(local.customRules[0]);
  expect(patch.customRuleSets).toEqual(local.customRuleSets);
  expect(patch).not.toHaveProperty("ruleOrder");
  expect(patch).not.toHaveProperty("proxyGroupOrder");
  const ref = { kind: "custom", id: "broker" };
  expect(patch.customRules?.[1].target).toEqual(ref);
  expect(patch.customProxyGroups?.[1].advanced?.extraMembers?.[0]).toEqual(ref);
  expect(patch.proxyGroupAdvanced?.auto.memberOrder?.[0]).toEqual(ref);
  expect(patch.builtinRuleEdits?.["module:ai:anthropic"].target).toEqual(ref);
  expect(patch.lockedRuleKeys).toEqual(["custom-rule:a", "custom-rule-set:p", "custom-rule:c", "module:ai:anthropic"]);
  expect(patch.groupListeners?.[1].target.id).toBe("relay");
  expect(patch.groupListeners?.[1].id).not.toBe("l");
  const accept = previewProject(state, file, sections, new Map(choices.map(c => [c.key, true]))).patch;
  expect(accept.customProxyGroups?.[0]).toMatchObject({ id: "broker", groupType: "fallback" });
  expect(accept.customRules?.[0]).toMatchObject({ id: "a", target: ref });
  expect(accept.customRuleSets?.[0]).toMatchObject({ id: "p", target: ref });
  expect(accept.groupListeners?.[0]).toEqual({ id: "l", port: 8101, target: ref });
  const skip = previewProject(state, file, sections, new Map(choices.map(c => [c.key, false])));
  for (const change of skip.changes) expect(change).toMatchObject({ added: [], modified: [], removed: [] });
  expect(state).toEqual(local);
  expect(file).toEqual(before);
});

it("keeps unselected settings, local secrets and local-only DNS keys, even if additions are skipped", () => {
  const state = { ...local, dnsYaml: "secret: local\nmixed-port: 8000\nhosts: {a: x}" };
  const input = readProject(exportProject({ ...remote, mixedPort: 9111,
    dnsYaml: "mixed-port: 9111\ndns: {enable: true}\nhosts: {b: y}\nnameserver-policy: {test: 192.0.2.2}" }, ["base", "dns"]));
  const { patch, choices } = previewProject(state, input, ["base", "dns"], new Map());
  expect(loadMihomoYaml(patch.dnsYaml!)).toEqual({ secret: "local", "mixed-port": 8000, dns: { enable: true },
    hosts: { a: "x", b: "y" }, "nameserver-policy": { test: "192.0.2.2" } });
  expect(patch.mixedPort).toBeUndefined();
  const legacy = { ...state, dnsYaml: "hosts: [legacy]" };
  expect(previewProject(legacy, input, ["base"], new Map()).choices.every(c => c.section === "base")).toBe(true);
  const { choices: legacyChoices, patch: legacyPatch } = previewProject(legacy, input, ["dns"], new Map());
  expect(loadMihomoYaml(legacyPatch.dnsYaml!)).toMatchObject({ hosts: ["legacy"] });
  const accepted = previewProject(legacy, input, ["dns"], new Map(legacyChoices.map(c => [c.key, true])));
  expect(loadMihomoYaml(accepted.patch.dnsYaml!)).toMatchObject({ hosts: { b: "y" } });
  expect(previewProject(state, input, ["dns"], new Map(choices.map(c => [c.key, false]))).patch.dnsYaml).toBeUndefined();
  expect(previewProject(state, input, ["base"], new Map(choices.map(c => [c.key, true]))).patch.mixedPort).toBe(9111);
});

it("merges nodes by name and sources by ID without publishing credentials or clearing the recycle bin", () => {
  const node = { name: "HK", server: "192.0.2.1", port: 80, type: "http" } as const;
  const state = { ...local, nodes: [node], deletedNodeNames: ["old"], listenerPorts: { HK: 8000 } };
  const input = readProject(exportProject({ ...remote, nodes: [{ ...node, password: "fixture" }, { ...node, name: "JP" }],
    listenerPorts: { HK: 8001, JP: 8002 }, nodeNameFilter: { enabled: true, excludeRegexes: ["abc"] },
    sources: [{ id: "1", type: "url", content: "https://fixture.test" }, { id: "3", type: "yaml", name: "New", content: "" }],
  }, ["nodes", "sources"]));
  const { patch, choices } = previewProject(state, input, ["nodes", "sources"], new Map());
  expect(patch.nodes).toEqual([node, { ...node, name: "JP" }]);
  expect(patch.listenerPorts).toEqual({ HK: 8000, JP: 8002 });
  expect(patch.sources?.[0]).toEqual(state.sources[0]);
  expect(patch.sources?.at(-1)?.name).toBe("New");
  expect(patch).not.toHaveProperty("deletedNodeNames");
  expect(JSON.stringify(choices)).not.toContain("fixture");
  expect(() => previewProject({ ...state, nodes: [node, node] }, input, ["nodes"], new Map())).toThrow("重复标识");
});

it("does not guess when local group names repeat or a file already contains the local ID", () => {
  const group = local.customProxyGroups[0];
  const state = { ...local, customProxyGroups: [group, { ...group, id: "dup" }] };
  expect(previewProject(state, file, ["groups"], new Map()).patch.customProxyGroups).toHaveLength(4);
  const input = readProject(exportProject({ ...remote, customProxyGroups: [...remote.customProxyGroups, group] }, ["groups"]));
  expect(previewProject(local, input, ["groups"], new Map()).patch.customProxyGroups).toHaveLength(3);
  const repeated = readProject(exportProject({ ...remote, customProxyGroups: [remote.customProxyGroups[0], { ...group, id: "dup" }] }, ["groups"]));
  expect(previewProject(local, repeated, ["groups"], new Map()).patch.customProxyGroups).toHaveLength(3);
});
