import { describe, expect, it } from "vitest";
import { loadMihomoYaml } from "@subboost/core/config/yaml-schema";
import { initialState, type ConfigState } from "@subboost/ui/store/config-store/definitions";
import { defaults, exportProject, maxProjectBytes, previewProject, readProject, sections, type Section } from "./project-file";
import { referenceWarnings } from "./project-diff";

const fixture: ConfigState = {
  ...initialState,
  nodes: [{ name: "HK", type: "http", server: "192.0.2.5", port: 80, password: "fixture-password" }],
  sources: [{ id: "a", type: "url", content: "https://source.test/private", parsed: true }],
  listenerPorts: { HK: 8000 },
  enabledProxyGroups: ["auto", "select", "final"],
  customProxyGroups: [{ id: "broker", name: "券商", emoji: "", groupType: "select", advanced: {} }],
  proxyGroupOrder: ["custom:broker", "module:select", "module:auto"],
  proxyGroupAdvanced: { auto: { testLazy: false, memberOrder: [{ kind: "node", name: "HK" }] } },
  customRuleSets: [{ id: "test", name: "测试", path: "geosite/test.mrs", behavior: "domain", target: { kind: "custom", id: "broker" } }],
  customRules: [{ id: "one", type: "DOMAIN", value: "one.example.org", target: "DIRECT" }],
  lockedRuleKeys: ["custom-rule:one"],
  dnsYaml: "mixed-port: 7890\nsecret: fixture-secret\nauthentication: [user:pass]\ndns: {enable: true}\nhosts: {a: test}",
};
const project = (selected: Section[] = sections) => readProject(exportProject(fixture, selected));

describe("selective project files", () => {
  it("exports only the requested sections and never includes the full YAML or local credentials by default", () => {
    const text = exportProject({ ...fixture, generatedYaml: "generated-secret", dnsYaml: fixture.dnsYaml +
      "\nproxy-providers: {test: {url: private-provider}}\nlisteners: [{password: private-listener}]" }, defaults);
    expect(text).not.toMatch(/fixture-password|source.test|fixture-secret|user:pass|generated-secret|private-provider|private-listener|192\.0\.2/);
    expect(Object.keys(readProject(text))).toEqual(["groups", "providers", "rules", "base", "dns"]);
    for (const key of sections) expect(Object.keys(project([key]))).toEqual([key]);
    expect(() => exportProject(fixture, [])).toThrow("选择");
    expect(() => exportProject({ ...fixture, sources: [{ type: "yaml", content: "a".repeat(maxProjectBytes), id: "a" }] }, ["sources"])).toThrow("16 MB");
  });

  it("keeps previews pure and restores only selected fields, including order and locks", () => {
    const file = project();
    const before = structuredClone(initialState);
    const preview = previewProject(before, file, defaults);
    expect(before).toEqual(initialState);
    expect(preview.patch).toMatchObject({
      proxyGroupOrder: fixture.proxyGroupOrder, customRules: fixture.customRules, lockedRuleKeys: fixture.lockedRuleKeys,
      proxyGroupAdvanced: fixture.proxyGroupAdvanced, customRuleSets: fixture.customRuleSets,
    });
    expect(preview.patch).not.toHaveProperty("sources");
    expect(preview.patch).not.toHaveProperty("nodes");
    expect(preview.warnings).toContain("缺少组成员 · HK");
    const providers = previewProject(before, file, ["providers"]);
    expect(providers.warnings).toContain("找不到规则目标 · custom:broker");
    expect(providers.patch).not.toHaveProperty("customProxyGroups");
    expect(providers.patch).not.toHaveProperty("ruleOrder");
    expect(providers.patch).not.toHaveProperty("dnsYaml");
    const full = previewProject(before, file, sections);
    expect(full.patch).toMatchObject({ nodes: fixture.nodes, sources: fixture.sources, listenerPorts: fixture.listenerPorts });
    expect(full.patch.generatedYaml).toContain("192.0.2.5");
    expect(full.warnings).toEqual([]);
    const identical = previewProject(fixture, file, sections);
    expect(identical.patch.dnsYaml).toBeUndefined();
    for (const change of identical.changes) expect(change).toMatchObject({ added: [], modified: [], removed: [] });
  });

  it("preserves the unselected half of base YAML and local secrets, and reports only the intended changes", () => {
    const state = { ...fixture, dnsYaml: "mixed-port: 8111\nsecret: local\ndns: {enable: false}" };
    const dns = previewProject(state, project(), ["dns"]);
    expect(loadMihomoYaml(dns.patch.dnsYaml!)).toEqual({ "mixed-port": 8111, secret: "local", dns: { enable: true }, hosts: { a: "test" } });
    const base = previewProject(state, project(), ["base"]);
    expect(loadMihomoYaml(base.patch.dnsYaml!)).toEqual({ "mixed-port": 7890, secret: "local", dns: { enable: false } });
    expect(base.changes[0].modified).toContain("mixed-port · 8111 → 7890");
    expect(previewProject(fixture, readProject(exportProject({ ...fixture, dnsYaml: "" }, ["dns"])), ["dns"]).changes[0].removed).toContain("dns.enable");
  });

  it("handles reordered items, duplicate names, missing references and groups without presets", () => {
    const file = project();
    file.providers!.customRuleSets = [{ ...fixture.customRuleSets[0], name: "更新" }];
    expect(previewProject(fixture, file, ["providers"]).changes[0].modified[0]).toMatch(/测试.*改为.*更新/);
    file.groups!.proxyGroupOrder = [...fixture.proxyGroupOrder].reverse();
    file.groups!.enabledProxyGroups = [];
    file.groups!.proxyGroupAdvanced = {};
    const { patch, changes } = previewProject(fixture, file, ["groups"]);
    expect(patch.enabledProxyGroups).toEqual([]);
    expect(changes[0].modified.join()).toContain("#1 → #3");
    const warnings = referenceWarnings({
      ...fixture, customProxyGroups: [...fixture.customProxyGroups,
        { id: "dupe", name: "HK", emoji: "", groupType: "select" },
        { id: "off", name: "Off", emoji: "", groupType: "select", enabled: false }],
      builtinRuleEdits: { a: { enabled: false }, b: { target: "missing" } },
      dialerProxyGroups: [{ id: "r", type: "select", name: "Relay", relayNodes: ["absent"], targetNodes: ["HK"] }],
      proxyGroupAdvanced: { auto: { sourceIds: ["gone", "a"], extraMembers: [{ kind: "custom", id: "off" }, { kind: "module", id: "select" }, { kind: "direct" }] } },
    });
    expect(warnings.join()).toMatch(/目标重名.*missing.*absent.*gone.*off/);
  });

  it("blocks invalid files, invalid YAML and cross-section writes", () => {
    for (const text of ["bad", "{}", '{"schema":"subboost-project/v1","sections":{}}',
      '{"schema":"subboost-project/v1","sections":{"other":{}}}']) expect(() => readProject(text)).toThrow();
    expect(() => exportProject({ ...fixture, dnsYaml: "[]" }, ["base"])).toThrow();
    expect(() => previewProject(fixture, {}, ["providers"])).toThrow();
    expect(() => previewProject({ ...fixture, dnsYaml: "[" }, project(), ["providers"])).toThrow();
    const bad = (key: Section, part: Record<string, unknown>) =>
      expect(() => previewProject(fixture, { [key]: { ...project()[key], ...part } }, [key])).toThrow();
    expect(() => previewProject(fixture, { rules: {} }, ["rules"])).toThrow();
    bad("dns", { settings: { dns: false } });
    bad("dns", { settings: { rules: [] } });
    bad("base", { settings: { secret: "bad" } });
    bad("groups", { groupListeners: [{ id: "x", port: -1 }] });
    bad("groups", { enabledProxyGroups: ["no-such-module"] });
    bad("rules", { customRules: {} });
    bad("providers", { customRuleSets: [{ id: "x" }, { id: "x" }] });
    bad("nodes", { nodes: [{ name: "x", type: "http" }] });
    bad("nodes", { listenerPorts: { HK: -1 } });
    bad("sources", { sources: [{ id: "x", type: "url", content: "file:///tmp/test" }] });
    const safe = previewProject(fixture, { dns: { settings: {}, nodes: [], generatedYaml: "bad" } }, ["dns"]);
    expect(safe.patch).not.toHaveProperty("nodes");
    expect(safe.patch.generatedYaml).not.toEqual("bad");
  });
});
