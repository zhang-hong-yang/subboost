import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { NodeOutputPreview } from "./node-output-preview";

const ui = vi.hoisted(() => ({
  row: null as unknown,
  panel: { scrollTop: 0, getBoundingClientRect: () => ({ top: 0, bottom: 100, height: 100 }), querySelector: vi.fn() },
  pager: vi.fn(),
}));
vi.mock("react", async (original) => ({
  ...(await original<typeof React>()),
  useEffect: (fn: () => void) => fn(),
  useRef: () => ({ current: ui.panel }),
}));
vi.mock("@subboost/ui/components/ui/page-pager", () => ({
  PagePager: (props: unknown) => { ui.pager(props); return null; },
}));

const yaml = [
  "proxies:",
  ...Array.from({ length: 51 }, (_, i) => "  - {name: Node" + (i + 1) + ", type: http, password: confidential}"),
  "proxy-groups:",
  "  - {name: DirectGroup, proxies: [Node51, Node2]}",
  "  - {name: IndirectGroup, proxies: [DirectGroup]}",
  "  - {name: OtherGroup, proxies: [Node51]}",
  "  - {name: ProviderGroup, use: [remote]}",
  "proxy-providers: {remote: {url: 'https://source.example.org/confidential'}}",
].join("\n");

describe("node output", () => {
  it("follows the selected output page and includes only direct references, with no credentials or handles", () => {
    const onSelectNode = vi.fn();
    const render = (selectedNode?: string) =>
      renderToStaticMarkup(React.createElement(NodeOutputPreview, { yaml, selectedNode, onSelectNode }));
    const first = render();
    expect(first).toContain("无直接引用");
    expect(first).not.toContain("Node51");
    expect(first).toContain("1 个远程节点源");
    expect(render("Removed")).toContain("未出现在当前 YAML");
    ui.panel.querySelector.mockReturnValueOnce({ getBoundingClientRect: () => ({ top: 200, bottom: 220, height: 20 }) });
    const selected = render("Node51");
    expect(ui.panel.scrollTop).toBe(160);
    expect(selected).toContain("#51");
    expect(selected).toContain('aria-current="true"');
    expect(selected).toContain("DirectGroup、OtherGroup");
    expect(selected).not.toMatch(/confidential|IndirectGroup|draggable|Node50/);
    expect(ui.pager).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2, totalPages: 2 }));
    expect(onSelectNode).not.toHaveBeenCalled();
  });

  it("handles missing output and provider-only subscriptions", () => {
    const render = (yaml: string) => renderToStaticMarkup(React.createElement(NodeOutputPreview, { yaml, onSelectNode: vi.fn() }));
    expect(render("")).toContain("生成有效配置");
    expect(render("proxies:\nproxy-groups:\nproxy-providers: {remote: {}}")).toContain("由客户端拉取");
  });
});
