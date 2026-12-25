import { beforeEach, describe, expect, it, vi } from "vitest";
import { configToYaml } from "@subboost/core/generator/yaml";
import { YamlHighlight, type YamlFocusSection } from "./diff-highlight";

const reactMocks = vi.hoisted(() => ({
  code: null as unknown,
  useMemo: vi.fn((factory: () => unknown) => factory()),
  useEffect: vi.fn((effect: () => void | (() => void)) => effect()),
  useState: vi.fn((initial: unknown) => [initial, vi.fn()]),
}));

vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  useMemo: reactMocks.useMemo,
  useEffect: reactMocks.useEffect,
  useState: reactMocks.useState,
  useRef: () => ({ current: reactMocks.code }),
}));

function visit(value: unknown, visitor: (value: unknown) => void) {
  if (value === null || value === undefined || typeof value === "boolean") return;
  visitor(value);
  if (typeof value !== "object") return;

  const record = value as Record<string, unknown>;
  const props = record.props as Record<string, unknown> | undefined;
  if (props) {
    if (props.dangerouslySetInnerHTML) visitor(props.dangerouslySetInnerHTML);
    visit(props.children, visitor);
    return;
  }

  if (Array.isArray(value)) {
    for (const item of value) visit(item, visitor);
  }
}

function collectText(value: unknown): string {
  const parts: string[] = [];
  visit(value, (item) => {
    if (typeof item === "string" || typeof item === "number") {
      parts.push(String(item));
    }
  });
  return parts.join("");
}

function collectHtml(value: unknown): string[] {
  const html: string[] = [];
  visit(value, (item) => {
    if (!item || typeof item !== "object") return;
    const raw = (item as { __html?: unknown }).__html;
    if (typeof raw === "string") html.push(raw);
  });
  return html;
}

function collectCurrent(rendered: unknown) {
  const marked: string[] = [];
  visit(rendered, (node) => {
    if ((node as { props?: Record<string, unknown> }).props?.["aria-current"] === "true") marked.push(collectText(node));
  });
  return marked;
}

describe("YamlHighlight", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    reactMocks.useState.mockImplementation((initial: unknown) => [initial, vi.fn()]);
  });

  it("highlights comments, arrays, scalars, inline objects, and escaped HTML", () => {
    const rendered = YamlHighlight({
      content: [
        "# comment",
        "name: \"SubBoost\"",
        "port: 7890",
        "enabled: true",
        "missing: null",
        "type: ss",
        "browser: chrome",
        "escaped: <tag>&\"'",
        "- {name: node, type: vmess, tls: true, dialer-proxy: relay}",
        "list: [DIRECT, REJECT, {name: nested, port: 443}]",
      ].join("\n"),
    });

    const html = collectHtml(rendered).join("\n");
    expect(html).toContain("text-fg-50");
    expect(html).toContain("text-green-400");
    expect(html).toContain("text-orange-400");
    expect(html).toContain("text-emerald-400");
    expect(html).toContain("text-red-400");
    expect(html).toContain("text-pink-400");
    expect(html).toContain("text-sky-400");
    expect(html).toContain("&lt;tag&gt;&amp;&quot;&#039;");
    expect(html).toContain("text-amber-400 font-medium");
    expect(html).toContain("text-rose-400 font-medium");
  });

  it("switches very large YAML content to plain mode", () => {
    const content = Array.from({ length: 2502 }, (_, index) => `line-${index}`).join("\n");

    const rendered = YamlHighlight({ content });

    const text = collectText(rendered);
    expect(text).toContain("YAML 内容较大，已切换纯文本模式以避免卡顿");
    expect(text).toContain("强制语法高亮");
    expect(text).toContain("line-2501");
    expect(collectHtml(rendered)).toEqual([]);
  });

  it.each([true, false])("preserves the marked section when switching large YAML formatting (%s)", (forced) => {
    const setHighlight = vi.fn();
    reactMocks.useState.mockImplementationOnce(() => [forced, setHighlight]);
    const content = "#".repeat(4001) + "\nproxies:";
    const rendered = YamlHighlight({ content, focusSection: "proxies" });
    expect(collectText(rendered)).toContain(forced ? "恢复纯文本" : "强制语法高亮");
    expect(collectCurrent(rendered)).toEqual([forced ? "2" : "proxies:"]);
    visit(rendered, (node) => (node as { props?: { onClick?: () => void } }).props?.onClick?.());
    expect(setHighlight).toHaveBeenLastCalledWith(!forced);
  });

  it("focuses the active top-level section without adding text in large YAML files", () => {
    const content = ["proxy-groups:", "  - name: Group", "#".repeat(4001), "rules:", "  - MATCH,Group"].join("\n");
    for (const focusSection of ["proxy-groups", "rules"] as const) {
      const rendered = YamlHighlight({ content, focusSection });
      expect(collectText(rendered).endsWith(content)).toBe(true);
      expect(collectCurrent(rendered)).toEqual([focusSection + ":"]);
    }
  });

  it("locates the selected output node, first chain and DNS without matching names in other sections", () => {
    const name = 'HK "01", \u2028';
    const content = configToYaml({
      "mixed-port": 7890,
      dns: { enable: true },
      listeners: [{ name, type: "mixed", port: 7891 }],
      proxies: [
        { name: "HK, dialer-proxy: Foo", type: "direct" },
        { name, type: "http", server: "example.org", port: 80, "dialer-proxy": 'Via "Japan"' },
        { name: "US", type: "http", server: "example.net", port: 80, "dialer-proxy": "Relay" },
      ],
    });
    const current = (yaml: string, focusSection: YamlFocusSection, focusNode?: string) =>
      collectCurrent(YamlHighlight({ content: yaml, focusSection, focusNode }));
    const proxies = content.split("\n").indexOf("proxies:") + 1;
    expect(current(content, "proxies", name)).toEqual([String(proxies + 2)]);
    expect(current(content, "proxies", "HK")).toEqual([String(proxies)]);
    expect(collectText(YamlHighlight({ content, focusSection: "proxies", focusNode: "HK", nodeRequest: 1 }))).toContain("未出现在当前 YAML");
    expect(current(content, "proxies")).toEqual([String(proxies)]);
    expect(current(content, "chain")).toEqual([String(proxies + 2)]);
    expect(current(content, "dns")).toEqual(["2"]);
    expect(current(content, "overview")).toEqual([]);
    const fallback = "# base\nmode: rule\nproxies:\n\nproxy-groups:";
    expect(current(fallback, "chain")).toEqual(["5"]);
    expect(current(fallback, "dns")).toEqual(["2"]);
    const plain = content + "\n" + "#".repeat(4001);
    expect(current(plain, "proxies", name)).toEqual([content.split("\n")[proxies + 1]]);
    expect(current(plain, "overview")).toEqual([]);
  });

  it("locates the selected occurrence under rules and follows a moved rule", () => {
    const line = '  - "DOMAIN,example.org,group #1"';
    const focusRule = { index: 1, line };
    for (const [rules, expected] of [
      [[line, line], 5],
      [[line, "  - MATCH,DIRECT"], 4],
      [["  - MATCH,DIRECT"], undefined],
    ] as const) {
      const content = ["proxies:", line, "rules:", ...rules].join("\n");
      const rendered = YamlHighlight({ content, focusRule, focusSection: "rules" });
      expect(collectCurrent(rendered)).toEqual(expected ? [String(expected)] : []);
    }
  });

  it("scrolls the YAML pane but only scrolls the page for off-screen rule requests", () => {
    const line = "  - MATCH,DIRECT";
    const content = "rules:\n" + line;
    const panel = { scrollLeft: 24, scrollTop: 0, clientHeight: 200, getBoundingClientRect: () => ({ top: 20 }) };
    const target = { getBoundingClientRect: () => ({ top: 380, bottom: 400 }), scrollIntoView: vi.fn() };
    reactMocks.code = { parentElement: panel, querySelector: () => target };
    vi.stubGlobal("window", { innerHeight: 360 });
    try {
      YamlHighlight({ content, focusSection: "rules" });
      expect(panel.scrollLeft).toBe(0);
      YamlHighlight({ content, focusSection: "overview" });
      expect(panel.scrollTop).toBe(0);
      expect(target.scrollIntoView).not.toHaveBeenCalled();
      YamlHighlight({ content: 'proxies:\n  - {name: "HK", type: http}', focusSection: "proxies", focusNode: "HK", nodeRequest: 1 });
      expect(target.scrollIntoView).toHaveBeenCalledWith({ block: "center", inline: "nearest" });
      target.scrollIntoView.mockClear();
      const focusRule = { index: 0, line };
      panel.scrollTop = 0;
      YamlHighlight({ content, focusRule });
      expect(panel.scrollTop).toBe(260);
      expect(target.scrollIntoView).toHaveBeenCalledWith({ block: "center", inline: "nearest" });
      window.innerHeight = 600;
      YamlHighlight({ content, focusRule });
      expect(target.scrollIntoView).toHaveBeenCalledTimes(1);
    } finally {
      reactMocks.code = null;
      vi.unstubAllGlobals();
    }
  });

  it("keeps a large plain-text preview intact when marking a rule", () => {
    const line = "  - DOMAIN,example.org,DIRECT";
    const content = ["#".repeat(4001), "rules:", line, "  - MATCH,DIRECT"].join("\n");
    const rendered = YamlHighlight({ content, focusRule: { index: 0, line } });
    expect(collectText(rendered)).toContain(content);
    expect(collectHtml(rendered)).toEqual([]);
    expect(collectCurrent(rendered)).toEqual([line]);
  });
});
