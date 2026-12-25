import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SUBBOOST_CONFIG } from "@subboost/core/config/defaults";
import { GlobalHealthSettings } from "./global-health-settings";

const ui = vi.hoisted(() => ({
  draft: undefined as unknown, save: vi.fn(), select: vi.fn(),
  controls: new Map<string, any>(),
}));
vi.mock("react", async (original) => {
  const react = await original<typeof React>();
  return {
    ...react,
    useState: (initial: unknown) => typeof initial === "function"
      ? [ui.draft ??= initial(), (draft: unknown) => { ui.draft = draft; }]
      : react.useState(initial),
  };
});
vi.mock("@subboost/ui/store/config-store", () => {
  const store = () => ({ testUrl: "https://example.org/probe", testInterval: 90, testLazy: true, setHealthCheckOptions: ui.save });
  return { useConfigStore: Object.assign(store, { getState: store }) };
});
vi.mock("@subboost/ui/components/ui/dialog", async (original) => ({
  ...(await original<typeof import("@subboost/ui/components/ui/dialog")>()),
  DialogContent: ({ children }: React.PropsWithChildren) => children,
}));
vi.mock("@subboost/ui/components/ui/button", () => ({
  Button: (props: any) => { ui.controls.set(props.children, props); return props.children; },
}));
vi.mock("@subboost/ui/components/ui/form-field", () => ({
  FormField: ({ label, labelAction, children }: any) => {
    ui.controls.set(label, children.props);
    return labelAction ?? null;
  },
}));
vi.mock("@subboost/ui/components/ui/select", async (original) => ({
  ...(await original<typeof import("@subboost/ui/components/ui/select")>()),
  Select: (props: any) => { ui.select = props.onValueChange; return null; },
}));

const render = () => renderToStaticMarkup(React.createElement(GlobalHealthSettings));
function fill(label: string, value: string) {
  ui.controls.get(label).onChange({ target: { value } });
  render();
}

describe("global health settings", () => {
  beforeEach(() => {
    ui.draft = undefined;
    ui.save.mockClear();
    render();
  });

  it("keeps invalid edits local and applies the selected probe and schedule together", () => {
    fill("检测间隔（秒）", "0");
    expect(ui.controls.get("应用").disabled).toBe(true);
    ui.controls.get("应用").onClick();
    expect(ui.save).not.toHaveBeenCalled();
    fill("检测间隔（秒）", "60");
    fill("期望状态码", "204");
    ui.controls.get("Cloudflare").onClick();
    render();
    ui.select("false");
    render();
    ui.controls.get("应用").onClick();
    expect(ui.save).toHaveBeenCalledWith(expect.objectContaining({
      testUrl: "https://cp.cloudflare.com/generate_204", testInterval: 60, testExpectedStatus: "204", testLazy: false,
    }));
  });

  it("restores a draft without saving and resolves cleared fields on apply", () => {
    ui.controls.get("恢复默认").onClick();
    render();
    expect(ui.controls.get("检测间隔（秒）").value).toBe(String(DEFAULT_SUBBOOST_CONFIG.testInterval));
    ui.controls.get("Google").onClick();
    render();
    expect(ui.controls.get("测速地址").value).toBe(DEFAULT_SUBBOOST_CONFIG.testUrl);
    fill("测速地址", "");
    fill("检测间隔（秒）", "");
    expect(ui.save).not.toHaveBeenCalled();
    ui.controls.get("应用").onClick();
    expect(ui.save).toHaveBeenCalledWith(expect.objectContaining({
      testUrl: DEFAULT_SUBBOOST_CONFIG.testUrl, testInterval: DEFAULT_SUBBOOST_CONFIG.testInterval, testLazy: undefined,
    }));
  });
});
