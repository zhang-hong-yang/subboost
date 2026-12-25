import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { initialState } from "@subboost/ui/store/config-store/definitions";
import { exportProject, maxProjectBytes, sections } from "./project-file";
import { ProjectDialog } from "./project-dialog";

const ui = vi.hoisted(() => ({
  close: vi.fn(), focus: vi.fn(),
  hook: 0, state: [] as any[], ref: { current: 0 }, draft: {} as any, apply: vi.fn(), toast: vi.fn(),
}));
vi.mock("react", async (original) => ({
  ...await original<typeof React>(),
  useState: (initial: unknown) => {
    const i = ui.hook++;
    return [ui.state[i] ?? initial, (value: unknown) => { ui.state[i] = value; }];
  },
  useMemo: (fn: () => unknown) => fn(),
  useRef: () => ui.ref,
}));
vi.mock("@subboost/ui/store/config-store", () => ({
  useConfigStore: Object.assign(() => ui.draft, { getState: () => ui.draft, setState: ui.apply }),
}));
vi.mock("@subboost/ui/components/ui/toaster", () => ({ toast: ui.toast }));

function render() {
  ui.hook = 0;
  const elements: any[] = [];
  function collect(children: React.ReactNode) {
    React.Children.forEach(children, child => {
      if (!React.isValidElement<{ children?: React.ReactNode }>(child)) return;
      elements.push(child);
      collect(child.props.children);
    });
  }
  const root = ProjectDialog({ close: ui.close, trigger: { current: { focus: ui.focus } as unknown as HTMLButtonElement } });
  collect(root);
  return {
    restoreFocus: root.props.children.props.onCloseAutoFocus,
    button: (name: string) => elements.find(el => el.props.children === name).props,
    check: (name: string) => elements.find(el => el.props["aria-label"] === name).props,
    change: (file?: Partial<File>) => elements.find(el => el.props.type === "file").props.onChange({ target: { files: [file] } }),
    rows: elements.filter(el => el.props.type === "checkbox" && !el.props["aria-label"]).map(el => el.props),
    alert: elements.find(el => el.props.role === "alert")?.props.children,
    diff: () => renderToStaticMarkup(elements.find(el => el.props.changes)),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  ui.state = [];
  ui.draft = initialState;
});
afterEach(() => vi.unstubAllGlobals());

it("defaults to non-sensitive fields, handles download errors and revokes the file URL", async () => {
  const click = vi.fn();
  vi.stubGlobal("document", { createElement: () => ({ click }) });
  const revoke = vi.spyOn(URL, "revokeObjectURL");
  vi.useFakeTimers();
  try {
    ui.draft = { ...initialState, sources: [{ parsing: true }] };
    expect(render().button("导出 JSON").disabled).toBe(true);
    ui.draft = initialState;
    expect(render().check("节点").checked).toBe(false);
    render().check("订阅源").onChange();
    expect(render().check("订阅源").checked).toBe(true);
    render().check("订阅源").onChange();
    ui.draft = { ...initialState, dnsYaml: "[]" };
    render().button("导出 JSON").onClick();
    expect(render().alert).toContain("DNS");
    ui.draft = initialState;
    render().button("导出 JSON").onClick();
    await vi.runAllTimersAsync();
    expect(click).toHaveBeenCalledOnce();
    expect(revoke).toHaveBeenCalledOnce();
    expect(ui.close).toHaveBeenCalledOnce();
  } finally {
    revoke.mockRestore();
    vi.useRealTimers();
  }
});

it("previews only selected sections and applies the displayed patch once, never on cancellation", async () => {
  const text = exportProject({ ...initialState, mixedPort: 9111,
    customRules: Array.from({ length: 51 }, (_, i) => ({ id: String(i), type: "DOMAIN", value: i + ".test", target: "gone" + i })),
  }, sections);
  const file = new File([text], "fixture.json");
  render().button("导入项目").onClick();
  render().button("导入项目").onClick();
  render().change();
  render().change(file);
  await vi.waitFor(() => expect(render().check("规则").checked).toBe(true));
  expect(render().check("订阅源").checked).toBe(false);
  expect(render().diff()).toMatch(/仅展示前 50 项.*找不到规则目标/);
  render().button("取消").onClick();
  expect(ui.close).toHaveBeenCalledOnce();
  render().restoreFocus({ preventDefault: vi.fn() });
  expect(ui.focus).toHaveBeenCalledOnce();
  expect(ui.apply).not.toHaveBeenCalled();
  ui.state = [];
  render().button("导入项目").onClick();
  render().change(file);
  await vi.waitFor(() => expect(render().check("规则").checked).toBe(true));
  render().check("规则").onChange();
  expect(render().diff()).not.toContain("找不到规则目标");
  const confirm = render().button("确认替换并应用");
  expect(confirm.disabled).toBe(false);
  confirm.onClick();
  expect(ui.apply).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ mixedPort: 9111 }));
  const patch = ui.apply.mock.calls[0][0];
  for (const key of ["nodes", "sources", "customRules"]) expect(patch).not.toHaveProperty(key);
  expect(ui.toast).toHaveBeenCalledOnce();
});

it("rejects oversize, stale, malformed, incomplete and unchanged uploads", async () => {
  render().button("导入项目").onClick();
  render().change({ size: maxProjectBytes + 1 });
  expect(render().alert).toContain("16 MB");
  const file = new File([exportProject(initialState, ["rules"])], "same.json");
  render().change(file);
  render().change(new File(["{"], "broken.json"));
  await vi.waitFor(() => expect(render().alert).toContain("JSON"));
  render().change(new File(['{"schema":"subboost-project/v1","sections":{"rules":{}}}'], "partial.json"));
  await vi.waitFor(() => expect(render().alert).toContain("缺少"));
  render().change(file);
  await vi.waitFor(() => expect(render().check("规则").checked).toBe(true));
  const confirm = render().button("确认替换并应用");
  expect(confirm.disabled).toBe(true);
  confirm.onClick();
  expect(ui.apply).not.toHaveBeenCalled();
  render().button("导出项目").onClick();
  expect(render().check("基础配置").checked).toBe(true);
});

it("filters and pages merge choices and applies only opted-in replacements and additions", async () => {
  const file = new File([exportProject({ ...initialState, mixedPort: 9111,
    customRules: Array.from({ length: 45 }, (_, i) => ({ id: String(i), type: "DOMAIN", value: i + ".test", target: "DIRECT" })),
  }, ["base", "rules"])], "merge.json");
  render().button("导入项目").onClick();
  render().change(file);
  await vi.waitFor(() => expect(render().check("规则").checked).toBe(true));
  render().button("逐项合并").onClick();
  expect(render().rows).toHaveLength(40);
  render().button("显示更多条目").onClick();
  expect(render().rows).toHaveLength(46);
  const search = (value: string) => render().check("筛选合并条目").onChange({ target: { value } });
  search("mixedPort");
  expect(render().rows[0].checked).toBe(false);
  render().check("规则").onChange();
  expect(render().button("确认合并并应用").disabled).toBe(true);
  render().button("整区替换").onClick();
  expect(render().button("确认替换并应用").disabled).toBe(false);
  render().button("逐项合并").onClick();
  expect(render().check("筛选合并条目").value).toBe("");
  render().rows[0].onChange();
  render().check("规则").onChange();
  search("44.test");
  expect(render().rows[0].checked).toBe(true);
  render().rows[0].onChange();
  search("nothing");
  expect(render().rows).toHaveLength(0);
  expect(ui.apply).not.toHaveBeenCalled();
  render().button("确认合并并应用").onClick();
  const patch = ui.apply.mock.calls[0][0];
  expect(patch.mixedPort).toBe(9111);
  expect(patch.customRules).toHaveLength(44);
  expect(patch.customRules.at(-1).id).toBe("43");
});
