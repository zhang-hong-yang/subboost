import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  captures: {} as Record<string, any[]>,
}));

const stateMock = vi.hoisted(() => ({
  enabled: false,
  callIndex: 0,
  overrides: {} as Record<number, unknown>,
  setters: [] as Array<ReturnType<typeof vi.fn>>,
}));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useState: (initial: unknown) => {
      if (!stateMock.enabled) return actual.useState(initial);
      const index = stateMock.callIndex++;
      const value = Object.prototype.hasOwnProperty.call(stateMock.overrides, index)
        ? stateMock.overrides[index]
        : typeof initial === "function"
          ? (initial as () => unknown)()
          : initial;
      const setter = vi.fn();
      stateMock.setters[index] = setter;
      return [value, setter];
    },
    useEffect: () => undefined,
  };
});

vi.mock("@subboost/ui/components/ui/button", () => ({
  Button: (props: any) => {
    mocks.captures.buttons.push(props);
    return React.createElement("button", { className: props.className }, props.children);
  },
}));
vi.mock("@subboost/ui/components/ui/dialog", () => ({
  Dialog: (props: any) => props.children,
  DialogContent: (props: any) => {
    mocks.captures.dialogContents.push(props);
    return React.createElement("section", { className: props.className }, props.children);
  },
  DialogBody: (props: any) => React.createElement("div", null, props.children),
  DialogHeader: (props: any) => React.createElement("header", null, props.children),
  DialogTitle: (props: any) => React.createElement("h2", { className: props.className }, props.children),
  DialogFooter: (props: any) => React.createElement("footer", null, props.children),
}));
vi.mock("@subboost/ui/components/ui/form-field", () => ({
  FormField: (props: any) => {
    mocks.captures.formFields.push(props);
    return React.createElement("div", null, props.label, props.children, props.error ?? null);
  },
}));
vi.mock("@subboost/ui/components/ui/input", () => ({
  Input: (props: any) => {
    mocks.captures.inputs.push(props);
    return null;
  },
}));
vi.mock("@subboost/ui/components/ui/switch-field", () => ({
  SwitchField: (props: any) => {
    mocks.captures.switchFields.push(props);
    return React.createElement("div", null, props.label, props.description ?? null);
  },
}));
vi.mock("./proxy-group-type-menu", () => ({
  ProxyGroupTypeMenu: (props: any) => {
    mocks.captures.typeMenus.push(props);
    return React.createElement("div", null, "代理组类型选单");
  },
}));

vi.mock("@subboost/ui/store/config-store", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@subboost/ui/store/config-store")>();
  return { ...actual, useConfigStore: Object.assign(
    (selector?: (state: ReturnType<typeof actual.useConfigStore.getState>) => unknown) => {
      const state = actual.useConfigStore.getState();
      return selector ? selector(state) : state;
    },
    actual.useConfigStore
  ) };
});

import { GroupAdvancedSettingsDialog } from "./group-advanced-settings-dialog";
import { createHealthDraft } from "./health-check-fields";
import { useConfigStore } from "@subboost/ui/store/config-store";

const TARGET = { kind: "module" as const, id: "auto" };
const CONFLICT_STATE = {
  dnsYaml: "",
  mixedPort: 7890,
  listenerPorts: { Node: 9200 },
  groupListeners: [{ id: "gl-other", target: { kind: "custom" as const, id: "c1" }, port: 9300 }],
};

// state 索引：0=draftType 1=draftStrategy 2=listenerOn 3=portInput 4=allowLan 5=healthDraft 6=draftSharedHealthChecks
function renderDialog(overrides: Record<number, unknown> = {}, props: Record<string, unknown> = {}) {
  stateMock.enabled = true;
  stateMock.callIndex = 0;
  stateMock.overrides = overrides;
  stateMock.setters = [];
  mocks.captures = {
    buttons: [],
    dialogContents: [],
    formFields: [],
    inputs: [],
    switchFields: [],
    typeMenus: [],
  };
  try {
    const html = renderToStaticMarkup(
      React.createElement(GroupAdvancedSettingsDialog, {
        open: true,
        onOpenChange: vi.fn(),
        groupName: "⚡ 自动选择",
        groupType: "select",
        listenerTarget: TARGET,
        conflictState: CONFLICT_STATE,
        onSave: vi.fn(),
        ...props,
      } as any)
    );
    return { html, setters: stateMock.setters };
  } finally {
    stateMock.enabled = false;
  }
}

describe("GroupAdvancedSettingsDialog", () => {
  it("shares one saved switch value across automatic groups and cancels drafts", () => {
    useConfigStore.setState({ sharedHealthChecks: false });
    renderDialog({ 0: "url-test", 6: true });
    const toggle = mocks.captures.switchFields.find((field) => field.label === "共享健康检查");
    expect(toggle.checked).toBe(true);
    expect(toggle.description).toContain("整个订阅");
    mocks.captures.buttons.find((button) => button.children === "取消").onClick();
    expect(useConfigStore.getState().sharedHealthChecks).toBe(false);
    mocks.captures.buttons.find((button) => button.children === "保存").onClick();
    expect(useConfigStore.getState().sharedHealthChecks).toBe(true);
    renderDialog({ 0: "url-test" }, { groupName: "另一组" });
    expect(mocks.captures.switchFields.find((field) => field.label === "共享健康检查").checked).toBe(true);
    renderDialog({ 0: "select" });
    expect(mocks.captures.switchFields.some((field) => field.label === "共享健康检查")).toBe(false);
    useConfigStore.setState({ sharedHealthChecks: false });
  });
  it.each(["url-test", "fallback", "load-balance"])("edits a %s group's probes and rejects invalid input", (groupType) => {
    const onSave = vi.fn();
    const healthOptions = {
      testUrl: "https://local.subboost.test/204",
      testInterval: 90,
      testTimeout: 1800,
      testExpectedStatus: "204",
      testLazy: false,
      ...(groupType === "url-test" ? { testTolerance: 50 } : {}),
    };
    renderDialog({}, { groupType, healthOptions, onSave });
    expect(mocks.captures.formFields.some((field) => field.label === "测速地址")).toBe(true);
    expect(mocks.captures.formFields.some((field) => field.label === "切换容差（毫秒）")).toBe(groupType === "url-test");
    expect(mocks.captures.switchFields.some((field) => field.label === "共享健康检查")).toBe(groupType === "url-test");
    mocks.captures.buttons.find((button) => button.children === "保存").onClick();
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining(healthOptions));
    const draft = createHealthDraft(healthOptions);
    renderDialog({ 5: { ...draft, testUrl: "ftp://local.subboost.test/204" } }, { groupType, healthOptions, onSave });
    const save = mocks.captures.buttons.find((button) => button.children === "保存");
    expect(save.disabled).toBe(true);
    save.onClick();
    expect(onSave).toHaveBeenCalledTimes(1);
    mocks.captures.buttons.find((button) => button.children === "全部跟随全局").onClick();
    expect(stateMock.setters[5]).toHaveBeenCalledWith(createHealthDraft({}));
    renderDialog({ 5: createHealthDraft({}) }, { groupType, healthOptions, onSave });
    mocks.captures.buttons.find((button) => button.children === "保存").onClick();
    expect(onSave).toHaveBeenLastCalledWith(expect.objectContaining({
      testUrl: undefined, testInterval: undefined, testTimeout: undefined, testExpectedStatus: undefined,
      testTolerance: undefined, testLazy: undefined,
    }));
  });

  it("validates tolerance only for automatic groups and preserves zero", () => {
    const onSave = vi.fn();
    const draft = createHealthDraft({ testTolerance: 0 });
    const invalid = { ...draft, testTolerance: "-1" };
    renderDialog({ 5: invalid }, { groupType: "url-test", onSave });
    expect(mocks.captures.buttons.find((button) => button.children === "保存").disabled).toBe(true);
    renderDialog({ 5: invalid }, { groupType: "fallback", onSave });
    expect(mocks.captures.buttons.find((button) => button.children === "保存").disabled).toBe(false);
    renderDialog({ 5: draft }, { groupType: "url-test", onSave });
    mocks.captures.buttons.find((button) => button.children === "保存").onClick();
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ testTolerance: 0 }));
  });

  it("hides health settings for a manual group and keeps its previous URL", () => {
    const onSave = vi.fn();
    renderDialog({}, { healthOptions: { testUrl: "https://local.subboost.test/204" }, onSave });
    expect(mocks.captures.formFields.some((field) => field.label === "测速地址")).toBe(false);
    mocks.captures.buttons.find((button) => button.children === "保存").onClick();
    expect(onSave).toHaveBeenLastCalledWith(expect.objectContaining({ testUrl: "https://local.subboost.test/204" }));
  });
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("reuses the nested proxy-group type menu for load-balance strategies", () => {
    renderDialog();
    expect(mocks.captures.formFields.map((f: any) => f.label)).toEqual(["代理组类型"]);
    expect(mocks.captures.typeMenus[0]).toEqual(
      expect.objectContaining({
        value: "select",
        strategy: "consistent-hashing",
        showStrategyLabel: true,
      })
    );

    mocks.captures.typeMenus[0].onChange({
      groupType: "load-balance",
      strategy: "round-robin",
    });
    expect(stateMock.setters[0]).toHaveBeenCalledWith("load-balance");
    expect(stateMock.setters[1]).toHaveBeenCalledWith("round-robin");
  });

  it("delegates field spacing to the shared FormField default", () => {
    renderDialog({ 2: true, 3: "7891" });
    expect(
      mocks.captures.formFields.map((field: any) => ({
        label: field.label,
        className: field.className,
      }))
    ).toEqual([
      { label: "代理组类型", className: undefined },
      { label: "端口", className: undefined },
    ]);
  });

  it("saves only on the save button and passes the full draft", () => {
    const onSave = vi.fn();
    const onOpenChange = vi.fn();
    renderDialog(
      { 0: "load-balance", 1: "round-robin", 2: true, 3: "7891", 4: true },
      { onSave, onOpenChange }
    );

    const saveButton = mocks.captures.buttons.find((props: any) => props.children === "保存");
    expect(saveButton.disabled).toBe(false);
    saveButton.onClick();
    expect(onSave).toHaveBeenCalledWith({
      groupType: "load-balance",
      strategy: "round-robin",
      listener: { port: 7891, enabled: true, allowLan: true },
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("cancels without leaking partial edits", () => {
    const onSave = vi.fn();
    const onOpenChange = vi.fn();
    renderDialog({ 0: "url-test", 2: true, 3: "7891" }, { onSave, onOpenChange });

    mocks.captures.buttons.find((props: any) => props.children === "取消").onClick();
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onSave).not.toHaveBeenCalled();
  });

  it("blocks saving on port conflicts with an inline error", () => {
    const onSave = vi.fn();
    renderDialog({ 2: true, 3: "9200" }, { onSave });

    const portField = mocks.captures.formFields.find((f: any) => f.label === "端口");
    expect(String(portField.error)).toMatch(/节点监听端口/);
    const saveButton = mocks.captures.buttons.find((props: any) => props.children === "保存");
    expect(saveButton.disabled).toBe(true);
    saveButton.onClick?.();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("removes the listener when the port field is cleared", () => {
    const onSave = vi.fn();
    renderDialog(
      { 2: false, 3: "" },
      { onSave, listenerBinding: { id: "gl-1", target: TARGET, port: 7891 } }
    );

    mocks.captures.buttons.find((props: any) => props.children === "保存").onClick();
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ listener: null }));
  });

  it("keeps a disabled listener configuration on save", () => {
    const onSave = vi.fn();
    renderDialog({ 2: false, 3: "7891" }, { onSave });

    mocks.captures.buttons.find((props: any) => props.children === "保存").onClick();
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ listener: { port: 7891, enabled: false, allowLan: false } })
    );
  });

  it("saves a paused listener even when its port conflicts elsewhere", () => {
    const onSave = vi.fn();
    // 关闭开关=暂停：端口 9200 与节点监听冲突，但停用绑定不参与生成，应可保存
    renderDialog({ 2: false, 3: "9200" }, { onSave });

    const portField = mocks.captures.formFields.find((f: any) => f.label === "端口");
    expect(portField.error).toBeNull();
    const saveButton = mocks.captures.buttons.find((props: any) => props.children === "保存");
    expect(saveButton.disabled).toBe(false);
    saveButton.onClick();
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ listener: { port: 9200, enabled: false, allowLan: false } })
    );
  });

  it("still rejects malformed ports while the listener is paused", () => {
    const onSave = vi.fn();
    renderDialog({ 2: false, 3: "abc" }, { onSave });

    const portField = mocks.captures.formFields.find((f: any) => f.label === "端口");
    expect(String(portField.error)).toMatch(/1-65535/);
    const saveButton = mocks.captures.buttons.find((props: any) => props.children === "保存");
    expect(saveButton.disabled).toBe(true);
    saveButton.onClick?.();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("shows the amber security hint only when allowLan is enabled", () => {
    const withLan = renderDialog({ 2: true, 3: "7891", 4: true });
    expect(withLan.html).toContain(
      "开启后监听 0.0.0.0，如果你的端口能从公网访问，任何人都可以使用你的节点。"
    );
    expect(withLan.html).toContain("amber");
    expect(mocks.captures.switchFields.map((field: any) => field.label)).toEqual([
      "监听端口",
      "允许其他设备访问",
    ]);

    const withoutLan = renderDialog({ 2: true, 3: "7891", 4: false });
    expect(withoutLan.html).not.toContain("amber");
  });

  it("stays within the viewport width on narrow screens", () => {
    renderDialog();
    // w-[calc(100vw-2rem)]：窄屏下弹窗不超过视口宽度，不产生横向滚动
    expect(mocks.captures.dialogContents[0].className).toContain("w-[calc(100vw-2rem)]");
  });
});
