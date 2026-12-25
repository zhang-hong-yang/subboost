import * as React from "react";
import { beforeEach, expect, it, vi } from "vitest";
import type { CloudflareNode, CloudflareSettings } from "@subboost/core/subscription/cloudflare";
import { CloudflareNodes } from "./cloudflare-nodes";

const ui = vi.hoisted(() => ({ values: [] as any[], hook: 0, cleanup: () => {}, effect: true }));
vi.mock("react", async original => ({
  ...await original<typeof React>(),
  useState: (initial: unknown) => {
    const i = ui.hook++;
    return [ui.values[i] ?? initial, (value: unknown) => { ui.values[i] = value; }];
  },
  useEffect: (fn: () => () => void) => {
    if (ui.effect) ui.cleanup = fn();
    ui.effect = false;
  },
}));

const candidates: CloudflareNode[] = Array.from({ length: 45 }, (_, i) => ({
  name: "Node " + i, host: "n" + i + ".example.org", network: "ws",
}));
const load = vi.fn();
const change = vi.fn();

function render(nodes: CloudflareNode[] = []) {
  ui.hook = 0;
  const settings: CloudflareSettings = { enabled: true, nodes, count: 2 };
  const panel = CloudflareNodes({ id: "one", load, disabled: false, settings, change });
  const elements: any[] = [];
  function walk(children: React.ReactNode) {
    React.Children.forEach(children, el => {
      if (!React.isValidElement<{ children?: React.ReactNode }>(el)) return;
      elements.push(el);
      walk(el.props.children);
    });
  }
  walk(typeof panel.type === "function" ? panel.type(panel.props) : panel);
  return {
    rows: elements.filter(e => e.props.type === "checkbox").map(e => e.props),
    button: (name: string) => elements.find(e => e.props.children === name).props,
    search: (value: string) => elements.find(e => e.props.type === "search").props.onChange({ target: { value } }),
    count: (value: string) => elements.find(e => e.props.onValueChange).props.onValueChange(value),
    message: elements.find(e => e.type === "p")?.props.children,
  };
}

beforeEach(() => {
  ui.values = [];
  ui.effect = true;
  load.mockReset();
  change.mockReset();
});

it("filters, pages, handles renamed nodes, caps selection and previews the node count", async () => {
  load.mockResolvedValue(candidates);
  expect(render().message).toContain("读取");
  await vi.waitFor(() => expect(render().rows).toHaveLength(40));
  render().button("显示更多节点").onClick();
  expect(render().rows).toHaveLength(45);
  render().search("no-match");
  expect(render().rows).toHaveLength(0);
  render().search("n44");
  expect(render().rows).toHaveLength(1);
  expect(render(candidates.slice(0,20)).rows[0].disabled).toBe(true);
  const stale = { ...candidates[44], network: "xhttp" as const };
  render([stale, candidates[3]]).button("清除失效项").onClick();
  expect(change).toHaveBeenLastCalledWith(expect.objectContaining({ nodes: [candidates[3]] }));
  render([stale]).rows[0].onChange();
  expect(change).toHaveBeenLastCalledWith(expect.objectContaining({ nodes: [candidates[44]] }));
  render([candidates[44]]).rows[0].onChange();
  expect(change).toHaveBeenLastCalledWith(expect.objectContaining({ nodes: [] }));
  render().count("5");
  expect(change).toHaveBeenLastCalledWith(expect.objectContaining({ count: 5 }));
  ui.cleanup();
});

it("handles empty results and a failed preview", async () => {
  load.mockResolvedValueOnce([]);
  render();
  await vi.waitFor(() => expect(render().rows).toHaveLength(0));
  await Promise.resolve();
  expect(render().button("当前订阅没有符合条件的节点")).toBeDefined();
  ui.effect = true;
  load.mockRejectedValueOnce(new Error("offline"));
  render();
  await vi.waitFor(() => expect(render().message).toContain("无法读取"));
});

it("ignores late success and failure after the dialog closes", async () => {
  for (const value of [Promise.resolve(candidates), Promise.reject(new Error("aborted"))]) {
    ui.effect = true;
    load.mockReturnValueOnce(value);
    render();
    ui.cleanup();
  }
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(render().message).toContain("正在读取");
});
