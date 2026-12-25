import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LocateButton, RevealRow, RowLocator, type RowTarget } from "./row-locator";

const ui = vi.hoisted(() => ({
  button: null as unknown, click: vi.fn(), cleanup: () => {},
}));
vi.mock("react", async (original) => ({
  ...(await original<typeof React>()),
  useRef: () => ({ current: ui.button }),
  useEffectEvent: (fn: () => void) => fn,
  useLayoutEffect: (fn: React.EffectCallback) => { ui.cleanup = fn() || vi.fn(); },
}));
vi.mock("@subboost/ui/components/ui/icon-button", () => ({
  IconButton: (props: any) => {
    ui.click = props.onClick;
    return React.createElement("button", { "aria-current": props["aria-current"] }, props.label);
  },
}));

const row = { kind: "规则", id: "special:match", to: "preview" } as const;
const locate = vi.fn();
function render(target: RowTarget, child: React.ReactNode) {
  return renderToStaticMarkup(React.createElement(RowLocator.Provider, { value: { target, locate } }, child));
}

describe("linked row navigation", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    ui.button = null;
  });

  it("reveals only the destination and distinguishes group rows from the same global rule", () => {
    const onReveal = vi.fn();
    for (const side of ["editor", "preview"] as const) {
      render(row, React.createElement(RevealRow, { side, onReveal }));
    }
    expect(onReveal).toHaveBeenCalledExactlyOnceWith(row);
    const button = React.createElement(LocateButton, { ...row, label: "第 12 条规则" });
    expect(renderToStaticMarkup(button)).toBe("");
    expect(render({ ...row, kind: "组内规则" }, button)).not.toContain("aria-current");
    expect(render({ ...row, id: "other" }, button)).not.toContain("aria-current");
    expect(render(row, button)).toContain("在预览区定位第 12 条规则");
    ui.click();
    expect(locate).toHaveBeenCalledWith(row);
  });

  it.each([false, true])("marks both ends, scrolling and focusing only the destination (mobile %s)", (mobile) => {
    const panel = { scrollTop: 0, clientHeight: 100, getBoundingClientRect: () => ({ top: 20 }) };
    const element = { dataset: {} };
    const button = {
      closest: (selector: string) => selector.includes("overflow") ? panel : element,
      getClientRects: () => [{}], getBoundingClientRect: () => ({ top: 400, height: 20 }),
      focus: vi.fn(), scrollIntoView: vi.fn(),
    };
    ui.button = button;
    vi.stubGlobal("window", { matchMedia: () => ({ matches: mobile }) });
    vi.stubGlobal("requestAnimationFrame", (run: () => void) => { run(); return 1; });
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    for (const to of ["preview", "editor"] as const) {
      const html = render(row, React.createElement(LocateButton, { ...row, to, label: "MATCH" }));
      expect(html).toContain('aria-current="true"');
      expect(element.dataset).toEqual({ located: "true" });
      expect(panel.scrollTop).toBe(to === "editor" ? 340 : 0);
      ui.cleanup();
      expect(element.dataset).toEqual({});
    }
    expect(button.focus).toHaveBeenCalledExactlyOnceWith({ preventScroll: true });
    expect(button.scrollIntoView).toHaveBeenCalledTimes(mobile ? 1 : 0);
  });
});
