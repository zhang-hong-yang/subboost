import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { initialState, type ConfigState } from "@subboost/ui/store/config-store/definitions";
import { computeGeneratedYaml } from "@subboost/ui/store/config-store/generated-yaml";
import { ProxyGroupsSection } from "./advanced-mode/sections/proxy-groups-section";
import { GroupRuleList } from "./group-order-list";
import { GroupRuleOrderProvider } from "./group-rule-order-provider";
import { VisualGraph } from "../preview/visual-graph";
import { RulePriorityPreview } from "../preview/rule-priority-preview";

const store = vi.hoisted(() => ({ state: {} as ConfigState }));
vi.mock("@subboost/ui/store/config-store", () => ({
  useConfigStore: (selector?: (state: ConfigState) => unknown) => selector ? selector(store.state) : store.state,
}));

describe("proxy group editor order", () => {
  it("uses the generated group sequence including a custom group between presets", () => {
    const config: ConfigState = {
      ...initialState,
      nodes: [{ name: "Sample", type: "http", server: "192.0.2.1", port: 8080 }],
      enabledProxyGroups: ["select", "auto", "final"],
      customProxyGroups: [{ id: "new", name: "My Group", emoji: "🌐", groupType: "select" }],
      proxyGroupOrder: ["module:auto", "custom:new", "module:select"],
    };
    store.state = Object.assign({ setRuleOrder: vi.fn() }, config, { generatedYaml: computeGeneratedYaml(config) });
    const html = renderToStaticMarkup(h(ProxyGroupsSection));
    expect(Array.from(html.matchAll(/data-order-item="([^"]+)"/g), (match) => match[1]))
      .toEqual(["module:auto", "custom:new", "module:select", "module:final"]);
    expect(html).toContain("全部分类");
    const groups = renderToStaticMarkup(h(VisualGraph, { groupsOnly: true }));
    expect(groups.match(/data-proxy-group-card/g)).toHaveLength(4);
    expect(groups).toContain(">My Group</span>");
    expect(groups).toContain("调整代理组顺序");
    expect(groups).not.toContain("节点列表");
    expect(groups).not.toContain('aria-expanded="true"');
  });

  it("matches rule order and locks on both sides without moving other groups", () => {
    const config: ConfigState = {
      ...initialState,
      nodes: [{ name: "Sample", type: "http", server: "192.0.2.1", port: 8080 }],
      enabledProxyGroups: ["select", "auto", "final"],
      customRuleSets: ["first", "second", "third"].map((id) => ({
        id, name: id, path: "geosite/" + id + ".mrs", behavior: "domain", target: { kind: "module", id: "select" },
      })),
      customRules: [{ id: "manual", type: "DOMAIN", value: "manual.test", target: { kind: "module", id: "select" } }],
      ruleOrder: ["custom-rule-set:third", "custom-rule:manual", "custom-rule-set:second", "custom-rule-set:first"],
      lockedRuleKeys: ["custom-rule-set:second"],
    };
    store.state = Object.assign({ setRuleOrder: vi.fn() }, config, { generatedYaml: computeGeneratedYaml(config) });
    const left = renderToStaticMarkup(h(GroupRuleOrderProvider, {
      children: h(GroupRuleList, { target: "🚀 节点选择",
        children: [h("div", { key: "custom-rule:manual" }), ...config.customRuleSets.map(({ id }) => h("div", { key: "custom-rule-set:" + id }, id))] }),
    }));
    const subset = renderToStaticMarkup(h(GroupRuleOrderProvider, {
      children: h(GroupRuleList, { target: "🚀 节点选择", children: [
        null, h("div", { key: "provider:first" }, "First"), h("div", { key: "provider:third" }, "Third"),
        h("div", { key: "provider:missing" }, "Inactive"),
      ] }),
    }));
    expect(Array.from(subset.matchAll(/data-order-item="([^"]+)"/g), (match) => match[1]))
      .toEqual(["custom-rule-set:third", "custom-rule-set:first"]);
    expect(subset.indexOf("Inactive")).toBeGreaterThan(subset.indexOf("First"));
    const overview = renderToStaticMarkup(h(VisualGraph));
    expect(overview).not.toMatch(/调整代理组顺序|组内规则顺序|draggable=/);
    expect(overview).toMatch(/#1<.*?third.*?#2<.*?manual.test.*?#3<.*?second.*?#4<.*?first/);
    const right = renderToStaticMarkup(h(GroupRuleOrderProvider, {
      children: h(GroupRuleList, { target: "🚀 节点选择", locateIn: "组内规则",
        children: config.ruleOrder.map((id, i) => h("div", { key: "order:" + (i + 1) }, id)) }),
    }));
    const rules = renderToStaticMarkup(h(RulePriorityPreview));
    expect(Array.from(rules.matchAll(/data-order-item="([^"]+)"/g), (m) => m[1]))
      .toEqual([...config.ruleOrder, "special:match"]);
    expect(rules).toContain("已固定规则顺序 second");
    expect(rules).toContain("已固定规则顺序 MATCH");
    expect(rules).not.toContain("data-proxy-group-card");
    for (const html of [left, right]) {
      expect(Array.from(html.matchAll(/data-order-item="custom-rule(?:-set)?:([^"]+)"/g), (match) => match[1]))
        .toEqual(["third", "manual", "second", "first"]);
      expect(html).toContain("已固定组内规则顺序 second");
    }
  });
});
