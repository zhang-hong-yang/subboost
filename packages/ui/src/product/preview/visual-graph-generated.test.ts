import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { parseSubscription } from "@subboost/core/parser";
import { resolveNodeNameFilter } from "@subboost/core/subscription/node-name-filter";
import { prepareSourceParsedNodes } from "@subboost/core/subscription/source-node-refresh";
import { withNodeSourceId } from "@subboost/core/subscription/node-source-state";
import { initialState, type ConfigState } from "@subboost/ui/store/config-store/definitions";
import { computeGeneratedYaml } from "@subboost/ui/store/config-store/generated-yaml";
import { VisualGraph } from "./visual-graph";

const store = vi.hoisted(() => ({ state: {} as ConfigState }));
vi.mock("@subboost/ui/store/config-store", () => ({
  useConfigStore: (selector: (state: ConfigState) => unknown) => selector(store.state),
}));

describe("generated visual preview", () => {
  it("shows only the emitted occurrence when a restored preset overlaps a saved custom rule set", () => {
    const nodes = parseSubscription("trojan://fixture@local.subboost.test:443#Proxy").nodes;
    const target = { kind: "module", id: "select" } as const;
    const config: ConfigState = {
      ...initialState,
      nodes,
      enabledProxyGroups: ["select", "auto", "final"],
      builtinRuleEdits: { "module:payment:wise": { target } },
      customRules: [{ id: "first", type: "DOMAIN", value: "local.subboost.test", target: "DIRECT" }],
      customRuleSets: [{ id: "wise", name: "Saved Wise", behavior: "domain", path: "geosite/wise.mrs", target }],
    };
    store.state = { ...config, generatedYaml: computeGeneratedYaml(config) };
    const rule = "RULE-SET,wise,🚀 节点选择";
    expect(store.state.generatedYaml.split("\nrules:\n")[1].split("\n")[1]).toBe(`  - ${rule}`);
    const html = renderToStaticMarkup(createElement(VisualGraph));
    expect(html.split(`title="${rule}"`)).toHaveLength(2);
    expect(html).toMatch(/#2<\/span>.*?Saved Wise/);
    expect(html).not.toContain("拖动");
    expect(html).toContain("组内编号对应 YAML 的全局规则顺序");
  });

  it("shows only the emitted dialer path and handles missing output or targets", () => {
    const config: ConfigState = {
      ...initialState,
      enabledProxyGroups: ["select", "auto", "final"],
      nodes: ["Relay", "Exit"].map((name, i) => ({ name, type: "http", server: "192.0.2." + (i + 1), port: 8080 })),
      dialerProxyGroups: [{ id: "chain", name: "Relay group", type: "select", relayNodes: ["Relay"], targetNodes: ["Exit"] }],
    };
    const render = () => renderToStaticMarkup(createElement(VisualGraph, { chainOnly: true }));
    store.state = config;
    expect(render()).toContain("暂无中转路径");
    store.state = { ...config, generatedYaml: computeGeneratedYaml(config) };
    const html = render();
    expect(html.match(/data-proxy-group-card/g)).toHaveLength(1);
    expect(html).toContain(">Relay</div>");
    expect(html).toContain(">Exit</div>");
    expect(html).toContain("目标服务");
    expect(html).not.toMatch(/节点列表|调整代理组顺序|拖动/);
    const noTarget = { ...config, dialerProxyGroups: [{ ...config.dialerProxyGroups[0], targetNodes: [] }] };
    store.state = { ...noTarget, generatedYaml: computeGeneratedYaml(noTarget) };
    expect(render()).toContain("暂无中转路径");
  });

  it("renders the exported nodes and group defaults while keeping all management candidates", () => {
    const content = [
      "trojan://fixture@local.subboost.test:443#HK%2001",
      "trojan://fixture@local.subboost.test:443#HK%2002",
    ].join("\n");
    const nodes = prepareSourceParsedNodes(parseSubscription(content).nodes, {})
      .map((node) => withNodeSourceId(node, "source"));
    const state = { ...initialState, nodes };
    expect(resolveNodeNameFilter(nodes, state.nodeNameFilter).effectiveNodes.map(({ name }) => name))
      .toEqual(["HK 01", "HK 02"]);

    const configurations = [
      { config: state, included: "01", omitted: "02" },
      {
        config: { ...state, nodeNameFilter: { enabled: true, excludeRegexes: ["^HK 01$"] } },
        included: "02",
        omitted: "01",
      },
    ];
    for (const { config, included, omitted } of configurations) {
      store.state = { ...config, generatedYaml: computeGeneratedYaml(config) };
      expect(store.state.generatedYaml).toContain(`HK ${included}`);
      expect(store.state.generatedYaml).not.toContain(`HK ${omitted}`);
      const html = renderToStaticMarkup(createElement(VisualGraph));
      expect(html).toContain("共 1 个");
      expect(html).toContain(`title="HK ${included}"`);
      expect(html).not.toContain(`HK ${omitted}`);
      expect(html).toContain(`默认：HK ${included}`);
    }
  });
});
