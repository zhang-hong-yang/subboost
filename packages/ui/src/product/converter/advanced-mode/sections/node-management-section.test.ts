import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  captures: {} as Record<string, any>,
  store: {} as Record<string, any>,
  interactions: {
    listenerPortConfigured: vi.fn(),
  },
  confirmDialog: vi.fn(),
  toast: vi.fn(),
}));

const stateMock = vi.hoisted(() => ({
  enabled: false,
  callIndex: 0,
  overrides: {} as Record<number, unknown>,
  runEffects: false,
  setters: [] as Array<ReturnType<typeof vi.fn>>,
}));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useEffect: (effect: () => void | (() => void), deps?: React.DependencyList) => {
      if (!stateMock.runEffects) return actual.useEffect(effect, deps);
      return effect();
    },
    useState: (initial: unknown) => {
      if (!stateMock.enabled) return actual.useState(initial);
      const index = stateMock.callIndex++;
      const value = Object.prototype.hasOwnProperty.call(stateMock.overrides, index) ? stateMock.overrides[index] : initial;
      const setter = vi.fn((next: unknown) => {
        const resolved = typeof next === "function" ? (next as (prev: unknown) => unknown)(value) : next;
        (setter as any).lastValue = resolved;
        return resolved;
      });
      stateMock.setters[index] = setter;
      return [value, setter];
    },
  };
});

vi.mock("lucide-react", () => ({
  List: () => null,
  Search: () => null,
}));
vi.mock("@subboost/ui/components/ui/badge", () => ({ Badge: () => null }));
vi.mock("@subboost/ui/components/ui/button", () => ({
  Button: (props: any) => {
    mocks.captures.buttons = [...(mocks.captures.buttons || []), props];
    if (props.children === "批量编辑") mocks.captures.button = props;
    return null;
  },
}));
vi.mock("@subboost/ui/components/ui/dialog", () => {
  const passthrough = ({ children }: React.PropsWithChildren) => children;
  return {
    Dialog: (props: any) => { mocks.captures.close = props.onOpenChange; return props.children; },
    DialogContent: (props: any) => { mocks.captures.restoreFocus = props.onCloseAutoFocus; return props.children; },
    DialogHeader: passthrough,
    DialogBody: passthrough,
    DialogTitle: passthrough,
    DialogDescription: passthrough,
  };
});
vi.mock("@subboost/ui/components/ui/confirm-dialog", () => ({ confirmDialog: mocks.confirmDialog }));
vi.mock("@subboost/ui/components/ui/input", () => ({
  Input: (props: any) => {
    mocks.captures.input = props;
    return null;
  },
}));
vi.mock("@subboost/ui/components/ui/switch", () => ({
  Switch: (props: any) => {
    mocks.captures.switch = props;
    return null;
  },
}));
vi.mock("@subboost/ui/components/ui/toaster", () => ({ toast: mocks.toast }));
vi.mock("@subboost/core/node-name-template", () => ({ DEFAULT_NODE_NAME_TEMPLATE: "[{tag}] {name}" }));
vi.mock("@subboost/ui/store/config-store", () => ({
  useConfigStore: Object.assign(() => mocks.store, { getState: () => mocks.store }),
}));
vi.mock("@subboost/ui/product/interactions", () => ({ useProductInteractionAdapter: () => mocks.interactions }));
vi.mock("../section-header", () => ({
  SectionHeader: (props: any) => {
    mocks.captures.header = props;
    return null;
  },
}));
vi.mock("./node-management/bulk-edit-dialog", () => ({
  NodeManagementBulkEditDialog: (props: any) => {
    mocks.captures.bulkDialog = props;
    return null;
  },
}));
vi.mock("./node-management/auto-processing-dialog", () => ({
  NodeManagementAutoProcessingDialog: (props: any) => {
    mocks.captures.autoProcessingDialog = props;
    return null;
  },
}));
vi.mock("./node-management/node-list", () => ({
  NodeManagementNodeList: (props: any) => {
    mocks.captures.nodeList = props;
    return null;
  },
}));

import { NodeManagementSection } from "./node-management-section";

const nodes = [
  {
    name: "[HK] Alpha",
    type: "ss",
    server: "alpha.test",
    port: 443,
    _sourceIds: ["s1", " s1 ", "", "s2"],
    _originName: "Alpha",
  },
  {
    name: "Beta",
    type: "vless",
    server: "beta.test",
    port: 8443,
    _sourceIds: ["missing"],
    _originName: "Beta",
  },
];

function renderSection(overrides: Record<number, unknown> = {}, props: React.ComponentProps<typeof NodeManagementSection> = {}) {
  stateMock.enabled = true;
  stateMock.callIndex = 0;
  stateMock.overrides = overrides;
  stateMock.setters = [];
  try {
    const html = renderToStaticMarkup(React.createElement(NodeManagementSection, props));
    return { html, setters: stateMock.setters };
  } finally {
    stateMock.enabled = false;
  }
}

describe("NodeManagementSection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllGlobals();
    mocks.captures = {};
    mocks.confirmDialog.mockResolvedValue(true);
    stateMock.runEffects = false;
    mocks.store = {
      sources: [
        {
          id: "s1",
          tag: "HK",
          lastParsedTag: "HK",
          nameTemplate: "[{tag}] {name}",
          lastParsedNameTemplate: "[{tag}] {name}",
        },
        {
          id: "s2",
          tag: "JP",
          nameTemplate: "{tag}-{name}",
        },
      ],
      nodes,
      nodeNameFilter: { enabled: false, excludeRegexes: [] },
      deletedNodeNames: [" Gone ", "Deleted", ""],
      deletedNodes: [
        { originName: "Deleted", name: "[HK] Deleted" },
        { originName: "Alpha", name: "[HK] Alpha" },
        null,
      ],
      removeNode: vi.fn(),
      restoreDeletedNode: vi.fn(),
      renameNode: vi.fn(),
      restoreNodeName: vi.fn(),
      bulkRenameNodes: vi.fn(),
      moveNode: vi.fn(),
      setNodeOrder: vi.fn(),
      listenerPorts: { "[HK] Alpha": 7891, Beta: 7892 },
      setListenerPort: vi.fn(),
      bulkSetListenerPorts: vi.fn(),
      setNodeNameFilter: vi.fn(),
    };
  });

  it("summarizes active, deleted, and searched nodes for child sections", () => {
    renderSection({ 3: "gone" });

    expect(mocks.captures.header).toEqual(
      expect.objectContaining({
        title: "节点管理",
      })
    );
    expect(mocks.captures.input).toEqual(expect.objectContaining({ value: "gone", disabled: false }));
    expect(mocks.captures.nodeList.visibleNodes).toEqual([]);
    expect(mocks.captures.nodeList.visibleDeletedMarkedNodes).toEqual([{ originName: "Gone", name: "Gone" }]);
    expect(mocks.captures.nodeList.nodeIndexByName.get("[HK] Alpha")).toBe(0);
    expect(mocks.captures.nodeList.nodeIndexByName.get("Beta")).toBe(1);
  });

  it("reveals the selected row only within its visible scroll panel", () => {
    const panel = { clientHeight: 150, scrollTop: 60, getBoundingClientRect: () => ({ top: 50, bottom: 200 }) };
    const row = { parentElement: panel, getBoundingClientRect: vi.fn() };
    vi.spyOn(React, "useRef").mockReturnValue({ current: row });
    stateMock.runEffects = true;
    const props = { selectedNode: nodes[0].name };
    row.getBoundingClientRect.mockReturnValue({ top: 185, bottom: 225 });
    renderSection({}, props);
    expect(panel.scrollTop).toBe(85);
    row.getBoundingClientRect.mockReturnValue({ top: 45, bottom: 85 });
    renderSection({}, props);
    expect(panel.scrollTop).toBe(80);
    panel.clientHeight = 0;
    renderSection({}, props);
    expect(row.getBoundingClientRect).toHaveBeenCalledTimes(2);
  });

  it("follows renamed nodes using the final unique name and clears only a deleted selection", () => {
    const onSelectNode = vi.fn();
    const selectedNode = nodes[0].name;
    renderSection({}, { selectedNode, onSelectNode });
    const list = mocks.captures.nodeList;
    expect(list.selectedNode).toBe(selectedNode);
    expect(list.onSelectNode).toBe(onSelectNode);
    list.onInspect(nodes[1].name, {});
    expect(onSelectNode).toHaveBeenLastCalledWith(nodes[1].name);
    mocks.store.renameNode.mockImplementation(() => {
      mocks.store.nodes = [{ ...nodes[0], name: "Beta 2" }, nodes[1]];
    });
    list.renameNode(selectedNode, "Beta");
    expect(onSelectNode).toHaveBeenLastCalledWith("Beta 2");
    mocks.store.nodes = nodes;
    list.restoreNodeName(selectedNode);
    expect(onSelectNode).toHaveBeenLastCalledWith(selectedNode);
    mocks.store.nodes = [{ ...nodes[0], name: "Gamma" }, nodes[1]];
    mocks.captures.bulkDialog.bulkRenameNodes([{ oldName: selectedNode, newName: "Gamma" }]);
    expect(onSelectNode).toHaveBeenLastCalledWith("Gamma");
    onSelectNode.mockClear();
    list.removeNode(nodes[1].name);
    expect(onSelectNode).not.toHaveBeenCalled();
    list.removeNode(selectedNode);
    expect(onSelectNode).toHaveBeenCalledWith("");
  });

  it("opens read-only details using direct memberships from the preview and hides credentials", () => {
    const alpha = { ...nodes[0], password: "secret-password", uuid: "secret-uuid" };
    mocks.store.nodes = [alpha];
    mocks.store.sources[0].content = "https://example.test/sub?key=secret-link";
    mocks.store.generatedYaml = JSON.stringify({
      proxies: [alpha],
      "proxy-groups": [
        { name: "Direct group", proxies: [alpha.name] },
        { name: "Indirect group", proxies: ["Direct group"] },
        { name: "Provider group", use: ["outside"] },
      ],
    });
    const trigger = { focus: vi.fn() };
    const { setters } = renderSection();
    mocks.captures.nodeList.onInspect(alpha.name, trigger);
    const { html } = renderSection({ 11: setters[11].mock.calls[0][0] });
    for (const text of ["节点详情", alpha.name, "原始名称", "HK、JP", "alpha.test", "443", "Direct group"]) {
      expect(html).toContain(text);
    }
    expect(html).not.toMatch(/secret-|Indirect group|Provider group/);
    mocks.captures.close(false);
    expect(stateMock.setters[11]).toHaveBeenCalledWith(null);
    mocks.captures.restoreFocus({ preventDefault: vi.fn() });
    expect(trigger.focus).toHaveBeenCalled();
    expect(mocks.store.renameNode).not.toHaveBeenCalled();
  });

  it("distinguishes missing previews from no direct membership and accepts endpointless nodes", () => {
    mocks.store.nodes = [{ name: "Local", type: "direct" }];
    const inspect = { 11: { name: "Local", trigger: {} } };
    expect(renderSection(inspect).html).toContain("暂无可用的 YAML 预览");
    mocks.store.generatedYaml = "proxy-groups: []\nproxies: []";
    const { html } = renderSection(inspect);
    expect(html).toContain("没有代理组直接引用");
    expect(html).not.toMatch(/来源标签|原始名称|undefined/);
    expect(renderSection({ 11: { name: "Removed" } }).html).not.toContain("节点详情");
  });

  it("resolves source tags, base names, duplicates, and deleted origin rows", () => {
    renderSection();

    expect(mocks.captures.nodeList.deletedMarkedNodes).toEqual([
      { originName: "Deleted", name: "[HK] Deleted" },
      { originName: "Gone", name: "Gone" },
    ]);

    expect(mocks.captures.nodeList.resolveNodeNameParts(nodes[0])).toEqual({
      tags: ["HK", "JP"],
      tag: "HK",
      template: "[{tag}] {name}",
      baseName: "Alpha",
      canEditBase: true,
    });
    expect(mocks.captures.nodeList.resolveNodeNameParts(nodes[1])).toEqual({
      tags: [],
      tag: "",
      template: undefined,
      baseName: "Beta",
      canEditBase: true,
    });

    mocks.store.sources = [{ id: "s3", tag: "NO", nameTemplate: "literal", lastParsedNameTemplate: "literal" }];
    mocks.store.nodes = [{ name: "NO", _sourceIds: ["s3"] }];
    renderSection();
    expect(mocks.captures.nodeList.resolveNodeNameParts(mocks.store.nodes[0])).toEqual(
      expect.objectContaining({
        tag: "NO",
        baseName: "NO",
        canEditBase: false,
      })
    );
  });

  it("protects listener-port enabling and validates listener-port commits", async () => {
    const { setters } = renderSection();

    await mocks.captures.switch.onCheckedChange(false);
    expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: "已有监听端口配置", variant: "warning" }));

    await mocks.captures.switch.onCheckedChange(true);
    expect(mocks.confirmDialog).toHaveBeenCalledWith(expect.objectContaining({ confirmText: "我已了解，开启" }));
    expect(setters[4]).toHaveBeenCalledWith(true);

    renderSection({ 5: { Beta: "" } });
    mocks.captures.nodeList.commitListenerPort("Beta");
    expect(mocks.store.setListenerPort).toHaveBeenCalledWith("Beta", null);

    renderSection({ 5: { Beta: "70000" } });
    mocks.captures.nodeList.commitListenerPort("Beta");
    expect(stateMock.setters[6]).toHaveBeenCalledWith(expect.any(Function));

    renderSection({ 5: { Beta: "7891" } });
    mocks.captures.nodeList.commitListenerPort("Beta");
    expect(stateMock.setters[6]).toHaveBeenCalledWith(expect.any(Function));

    renderSection({ 5: { Beta: "7893" }, 6: { Beta: "old" } });
    mocks.captures.nodeList.commitListenerPort("Beta");
    expect(mocks.store.setListenerPort).toHaveBeenCalledWith("Beta", 7893);
    expect(mocks.interactions.listenerPortConfigured).toHaveBeenCalledWith({ mode: "advanced" });

    mocks.store.listenerPorts = {};
    renderSection({ 5: {}, 6: {} });
    mocks.captures.nodeList.commitListenerPort("NoPort");
    expect(mocks.store.setListenerPort).toHaveBeenCalledWith("NoPort", null);

    mocks.captures.bulkDialog.onClearListenerPortUiState([" Beta ", "Beta", "", "[HK] Alpha"]);
    expect(stateMock.setters[5]).toHaveBeenCalledWith(expect.any(Function));
    expect(stateMock.setters[6]).toHaveBeenCalledWith(expect.any(Function));
  });

  it("covers listener-port warning storage and switch edge cases", async () => {
    stateMock.runEffects = true;
    let result = renderSection();
    expect(result.setters[4]).toHaveBeenCalledWith(true);
    stateMock.runEffects = false;

    vi.stubGlobal("window", {
      localStorage: {
        getItem: vi.fn(() => "1"),
        setItem: vi.fn(),
      },
    });
    result = renderSection();
    await mocks.captures.switch.onCheckedChange(true);
    expect(mocks.confirmDialog).not.toHaveBeenCalled();
    expect(result.setters[4]).toHaveBeenCalledWith(true);

    vi.stubGlobal("window", {
      localStorage: {
        getItem: vi.fn(() => {
          throw new Error("read denied");
        }),
        setItem: vi.fn(() => {
          throw new Error("write denied");
        }),
      },
    });
    result = renderSection();
    await mocks.captures.switch.onCheckedChange(true);
    expect(mocks.confirmDialog).toHaveBeenCalled();
    expect(result.setters[4]).toHaveBeenCalledWith(true);

    mocks.confirmDialog.mockResolvedValueOnce(false);
    result = renderSection();
    await mocks.captures.switch.onCheckedChange(true);
    expect(result.setters[4]).not.toHaveBeenCalledWith(true);

    mocks.store.listenerPorts = { Beta: 70000 };
    result = renderSection({ 4: true, 5: { Beta: "7890" }, 6: { Beta: "bad" } });
    await mocks.captures.switch.onCheckedChange(false);
    expect(result.setters[4]).toHaveBeenCalledWith(false);
    expect(result.setters[5]).toHaveBeenCalledWith({});
    expect(result.setters[6]).toHaveBeenCalledWith({});
  });

  it("covers search, bulk dialog opening, and extra name parsing edges", () => {
    const { setters } = renderSection();

    mocks.captures.input.onChange({ target: { value: "alpha" } });
    expect(setters[3]).toHaveBeenCalledWith("alpha");
    mocks.captures.button.onClick();
    expect(setters[2]).toHaveBeenCalledWith(true);

    expect(mocks.captures.nodeList.resolveNodeNameParts(null)).toEqual({
      tags: [],
      tag: "",
      template: undefined,
      baseName: "",
      canEditBase: true,
    });
    expect(mocks.captures.nodeList.resolveNodeNameParts({ name: "Gamma", _sourceIds: "s1" })).toEqual({
      tags: [],
      tag: "",
      template: undefined,
      baseName: "Gamma",
      canEditBase: true,
    });

    mocks.store.sources = [
      {
        id: "s3",
        tag: "Current",
        lastParsedTag: "Old",
        nameTemplate: "{tag}:{name}",
        lastParsedNameTemplate: "",
      },
    ];
    mocks.store.nodes = [{ name: "Current:Delta", _sourceIds: [123, "s3", "s3"] }];
    renderSection();
    expect(mocks.captures.nodeList.resolveNodeNameParts(mocks.store.nodes[0])).toEqual({
      tags: ["Current"],
      tag: "Current",
      template: "{tag}:{name}",
      baseName: "Delta",
      canEditBase: true,
    });

    mocks.store.sources = [{ id: "s4", tag: "HK" }];
    mocks.store.nodes = [{ name: "[HK] Default", _sourceIds: ["s4"] }];
    renderSection();
    expect(mocks.captures.nodeList.resolveNodeNameParts(mocks.store.nodes[0])).toEqual({
      tags: ["HK"],
      tag: "HK",
      template: undefined,
      baseName: "Default",
      canEditBase: true,
    });

    mocks.store.nodes = [{ name: "[HK]", _sourceIds: ["s4"] }];
    renderSection();
    expect(mocks.captures.nodeList.resolveNodeNameParts(mocks.store.nodes[0])).toEqual({
      tags: ["HK"],
      tag: "HK",
      template: undefined,
      baseName: "[HK]",
      canEditBase: false,
    });

    mocks.store.sources = [{ id: "s5", tag: 123 }];
    mocks.store.nodes = [{ name: "Numeric Tag", _sourceIds: ["s5"] }];
    renderSection();
    expect(mocks.captures.nodeList.resolveNodeNameParts(mocks.store.nodes[0])).toEqual({
      tags: [],
      tag: "",
      template: undefined,
      baseName: "Numeric Tag",
      canEditBase: true,
    });
  });

  it("uses effective nodes for the list, search, and bulk edit while keeping the raw snapshot for auto processing", () => {
    mocks.store.nodeNameFilter = { enabled: true, excludeRegexes: ["beta"] };
    const { setters } = renderSection();

    expect(mocks.captures.nodeList.nodes).toEqual([nodes[0]]);
    expect(mocks.captures.nodeList.visibleNodes).toEqual([nodes[0]]);
    expect(mocks.captures.bulkDialog.nodes).toEqual([nodes[0]]);
    expect(mocks.captures.autoProcessingDialog).toEqual(
      expect.objectContaining({
        nodes,
        config: { enabled: true, excludeRegexes: ["beta"] },
        hasProxyProviders: false,
      })
    );

    const autoProcessingButton = mocks.captures.buttons.find(
      (props: any) => Array.isArray(props.children) && props.children[0] === "自动处理"
    );
    expect(autoProcessingButton.disabled).not.toBe(true);
    autoProcessingButton.onClick();
    expect(setters[8]).toHaveBeenCalledWith(true);

    mocks.captures.autoProcessingDialog.onSave({
      enabled: true,
      excludeRegexes: ["beta"],
    });
    expect(mocks.store.setNodeNameFilter).toHaveBeenCalledWith({
      enabled: true,
      excludeRegexes: ["beta"],
    });
  });

  it("keeps automatic processing available before nodes are imported", () => {
    mocks.store.nodes = [];
    renderSection();

    const autoProcessingButton = mocks.captures.buttons.find(
      (props: any) => Array.isArray(props.children) && props.children[0] === "自动处理"
    );
    expect(autoProcessingButton.disabled).not.toBe(true);
  });

  it.each([true, false])("counts only enabled keep/exclude rules in the automatic-processing badge (%s)", (includeEnabled) => {
    mocks.store.nodeNameFilter = { enabled: true, includeEnabled, excludeEnabled: false, includeRegexes: ["Alpha"], excludeRegexes: ["beta"] };
    renderSection();
    const button = mocks.captures.buttons.find((props: any) => Array.isArray(props.children) && props.children[0] === "自动处理");
    expect(button.children[1]?.props?.children ?? null).toBe(includeEnabled ? 1 : null);
  });

  it("orders only effective node slots when filtered nodes are hidden", () => {
    const gamma = {
      name: "Gamma",
      type: "trojan",
      server: "gamma.test",
      port: 443,
      password: "secret",
      _originName: "Gamma",
    };
    mocks.store.nodes = [nodes[0], nodes[1], gamma];
    mocks.store.nodeNameFilter = { enabled: true, excludeRegexes: ["beta"] };
    renderSection();

    mocks.captures.nodeList.moveNode(nodes[0].name, "down");
    expect(mocks.store.setNodeOrder).toHaveBeenCalledWith(
      nodes[0].name,
      2,
      [nodes[0].name, gamma.name]
    );

    mocks.captures.nodeList.setNodeOrder(gamma.name, 1);
    expect(mocks.store.setNodeOrder).toHaveBeenCalledWith(
      gamma.name,
      1,
      [nodes[0].name, gamma.name]
    );
  });

  it("keeps search-hidden slots in place when dragging and moving with arrows", () => {
    const last = { ...nodes[0], name: "[HK] Gamma" };
    mocks.store.nodes = [...nodes, last];
    const onSelectNode = vi.fn();
    renderSection({ 3: "HK", 9: last.name }, { onSelectNode });
    const { drag, moveNode, setNodeOrder } = mocks.captures.nodeList;
    const event = { preventDefault: vi.fn(), stopPropagation: vi.fn() };
    drag.rowProps(nodes[0].name).onDrop(event);
    expect(mocks.store.setNodeOrder).toHaveBeenCalledWith(last.name, 1, [nodes[0].name, last.name]);
    moveNode(nodes[0].name, "down");
    expect(mocks.store.setNodeOrder).toHaveBeenCalledWith(nodes[0].name, 2, [nodes[0].name, last.name]);
    setNodeOrder(last.name, 2);
    expect(mocks.store.setNodeOrder).toHaveBeenCalledWith(last.name, 2, [nodes[0].name, nodes[1].name, last.name]);
    expect(onSelectNode.mock.calls).toEqual([[last.name], [nodes[0].name], [last.name]]);
  });

  it("only treats a usable http(s) source as a proxy-provider output", () => {
    for (const content of ["", "not a url", "ftp://example.com/provider"]) {
      mocks.store.sources = [
        {
          id: "provider",
          type: "url",
          content,
          useProxyProviders: true,
        },
      ];
      renderSection();
      expect(mocks.captures.autoProcessingDialog.hasProxyProviders).toBe(false);
    }

    mocks.store.sources = [
      {
        id: "provider",
        type: "url",
        content: " https://example.com/provider ",
        useProxyProviders: true,
      },
    ];
    renderSection();
    expect(mocks.captures.autoProcessingDialog.hasProxyProviders).toBe(true);
  });

  it("ignores empty listener-port cleanup requests and keeps unchanged cleanup state", () => {
    renderSection({ 5: { Beta: "7890" }, 6: { Beta: "bad" } });

    mocks.captures.bulkDialog.onClearListenerPortUiState([]);
    mocks.captures.bulkDialog.onClearListenerPortUiState(["", "  "]);
    expect(stateMock.setters[5]).not.toHaveBeenCalled();
    expect(stateMock.setters[6]).not.toHaveBeenCalled();

    mocks.captures.bulkDialog.onClearListenerPortUiState(["Unknown"]);
    const unchangedDrafts = stateMock.setters[5].mock.calls.at(-1)?.[0]({ Beta: "7890" });
    const unchangedErrors = stateMock.setters[6].mock.calls.at(-1)?.[0]({ Beta: "bad" });
    expect(unchangedDrafts).toEqual({ Beta: "7890" });
    expect(unchangedErrors).toEqual({ Beta: "bad" });
  });

  it("renders empty states without node-list children", () => {
    mocks.store.nodes = [];
    mocks.store.deletedNodeNames = [];
    mocks.store.deletedNodes = [];
    mocks.store.listenerPorts = {};
    renderSection();
    expect(mocks.captures.input).toEqual(expect.objectContaining({ disabled: true }));
    expect(mocks.captures.switch).toEqual(expect.objectContaining({ disabled: true, checked: false }));
  });
});
