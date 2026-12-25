import { beforeEach, describe, expect, it, vi } from "vitest";
import { YamlHighlight } from "./diff-highlight";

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

  it("allows forced highlighting for large content", () => {
    reactMocks.useState.mockImplementationOnce(() => [true, vi.fn()]);
    const content = `${"x".repeat(4001)}\nname: value`;

    const rendered = YamlHighlight({ content });

    const text = collectText(rendered);
    expect(text).toContain("恢复纯文本");
    expect(collectHtml(rendered).join("\n")).toContain("text-cyan-400");
  });

  it("focuses the active top-level section without adding text in large YAML files", () => {
    const content = ["proxy-groups:", "  - name: Group", "#".repeat(4001), "rules:", "  - MATCH,Group"].join("\n");
    for (const focusSection of ["proxy-groups", "rules"] as const) {
      const rendered = YamlHighlight({ content, focusSection });
      expect(collectText(rendered).endsWith(content)).toBe(true);
      const marks: string[] = [];
      visit(rendered, (node) => {
        if ((node as { type?: string }).type === "mark") marks.push(collectText(node));
      });
      expect(marks).toEqual([focusSection + ":"]);
    }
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
      const current: string[] = [];
      visit(YamlHighlight({ content, focusRule, focusSection: "rules" }), (node) => {
        const props = (node as { props?: Record<string, unknown> }).props;
        if (props?.["aria-current"] === "true") current.push(collectText(node));
      });
      expect(current).toEqual(expected ? [String(expected)] : []);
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
      expect(target.scrollIntoView).not.toHaveBeenCalled();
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
    const marks: string[] = [];
    visit(rendered, (node) => {
      if ((node as { type?: string }).type === "mark") marks.push(collectText(node));
    });
    expect(marks).toEqual([line]);
  });
});
