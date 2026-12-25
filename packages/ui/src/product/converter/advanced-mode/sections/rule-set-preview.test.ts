import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RuleSetPreviewButton, RuleSetPreviewItems } from "./rule-set-preview";

const ui = vi.hoisted(() => ({
  open: false, index: 0, state: [] as unknown[], effect: vi.fn(), supported: true,
  buttons: new Map<string, () => void>(), search: vi.fn(), load: vi.fn(),
}));
vi.mock("react", async (original) => ({
  ...(await original<typeof React>()),
  useEffect: ui.effect,
  useState: (initial: unknown) => {
    const i = ui.index++;
    if (!(i in ui.state)) ui.state[i] = initial;
    return [ui.state[i], (value: unknown) => { ui.state[i] = value; }];
  },
}));
vi.mock("@subboost/ui/components/ui/dialog", async (original) => ({
  ...(await original<typeof import("@subboost/ui/components/ui/dialog")>()),
  DialogContent: ({ children }: React.PropsWithChildren) => ui.open ? children : null,
}));
vi.mock("@subboost/ui/product/api-adapter", () => ({
  useProductApiAdapter: () => ({ rules: ui.supported ? { previewRuleSet: ui.load } : undefined }),
}));
vi.mock("@subboost/ui/components/ui/button", async (original) => {
  const { Button } = await original<typeof import("@subboost/ui/components/ui/button")>();
  return { Button: (props: any) => {
    if (typeof props.children === "string") ui.buttons.set(props.children, props.onClick);
    return React.createElement(Button, props);
  } };
});
vi.mock("@subboost/ui/components/ui/input", () => ({
  Input: (props: any) => { ui.search = props.onChange; return React.createElement("input", props); },
}));

function openPreview() {
  ui.open = true;
  ui.index = 0;
  return renderToStaticMarkup(React.createElement(RuleSetPreviewButton, {
    id: "example", custom: true, provider: { type: "http", behavior: "domain", url: "https://example.test/list" },
  }));
}

describe("rule preview controls", () => {
  afterEach(() => {
    ui.open = false;
    ui.supported = true;
    ui.index = 0;
    ui.state = [];
    ui.buttons.clear();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it.each([false, true])("explains an unavailable or failing provider (supported: %s)", async (supported) => {
    vi.stubGlobal("window", globalThis);
    ui.supported = supported;
    if (supported) ui.load.mockRejectedValueOnce("offline");
    openPreview();
    ui.effect.mock.lastCall![0]();
    await Promise.resolve();
    expect(openPreview()).toContain(supported ? "读取规则集失败" : "当前服务不支持预览规则集");
  });

  it("retries a malformed preview and searches the entire sample from the last page", async () => {
    vi.stubGlobal("window", globalThis);
    const items = Array.from({ length: 51 }, (_, i) => "example.org/" + i);
    ui.load.mockResolvedValueOnce({}).mockResolvedValueOnce({ items, format: "text", behavior: "classical" });
    expect(openPreview()).toContain("正在读取规则集");
    const close = ui.effect.mock.lastCall![0]();
    await Promise.resolve();
    expect(openPreview()).toContain("规则集预览数据无效");
    ui.buttons.get("重试")!();
    close();
    expect(openPreview()).toContain("正在读取规则集");
    ui.effect.mock.lastCall![0]();
    await Promise.resolve();
    expect(openPreview()).toContain("混合规则");
    ui.buttons.get("下一页")!();
    expect(openPreview()).toContain("2 / 2");
    ui.buttons.get("上一页")!();
    expect(openPreview()).toContain("1 / 2");
    ui.buttons.get("下一页")!();
    ui.search({ target: { value: " EXAMPLE.ORG/0 " } });
    expect(openPreview()).toContain("example.org/0");
    ui.search({ target: { value: "missing" } });
    expect(openPreview()).toContain("预览中没有匹配的规则");
    expect(ui.load).toHaveBeenCalledTimes(2);
  });

  it.each(["close", "timeout"])("aborts on %s and ignores late results", async (reason) => {
    vi.useFakeTimers();
    vi.stubGlobal("window", globalThis);
    const pending = Promise.withResolvers<unknown>();
    ui.load.mockReturnValueOnce(pending.promise);
    openPreview();
    const close = ui.effect.mock.lastCall![0]();
    if (reason === "close") {
      close();
      pending.reject(new Error("late rejection"));
    } else {
      vi.advanceTimersByTime(20_000);
      pending.resolve({ items: ["late result"] });
    }
    await Promise.resolve();
    expect(ui.load.mock.calls[0][0].signal.aborted).toBe(true);
    const html = openPreview();
    expect(html).not.toContain("late");
    expect(html.includes("读取规则集超时")).toBe(reason === "timeout");
  });

  it("keeps private provider URLs out of the row and omits unusable actions", () => {
    expect(renderToStaticMarkup(React.createElement(RuleSetPreviewButton, { id: "missing" }))).toBe("");
    const html = renderToStaticMarkup(React.createElement(RuleSetPreviewButton, {
      id: "broker", provider: { type: "http", behavior: "domain", url: "https://example.test/geo?token=private" },
    }));
    expect(html).toContain("预览规则集 broker");
    expect(html).not.toContain("private");
    expect(html).not.toContain("正在读取规则集");
  });

  it("renders one 50-row page and discloses the search scope for a partial result", () => {
    const items = Array.from({ length: 10_000 }, (_, index) => `node-${index}.test`);
    const html = renderToStaticMarkup(React.createElement(RuleSetPreviewItems, {
      preview: { items, format: "mrs", behavior: "domain", truncated: true },
    }));
    expect(html).toContain("仅预览部分内容");
    expect(html).toContain("在已加载的规则中搜索");
    expect(html).toContain("1 / 200");
    expect(html.match(/node-\d+\.test/g)).toHaveLength(50);
    expect(html).not.toContain("node-50.test");
  });

  it("labels IP ranges and counts the entire returned list", () => {
    const html = renderToStaticMarkup(React.createElement(RuleSetPreviewItems, {
      preview: { items: ["192.0.2.0/24"], format: "mrs", behavior: "ipcidr", truncated: false },
    }));
    expect(html).toContain("IP 范围");
    expect(html).toContain("共 1 条");
  });
});
