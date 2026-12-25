import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AdvancedMode } from "./root";

vi.mock("./sections/input-section", () => ({ InputSection: () => "input-editor" }));
vi.mock("./sections/node-management-section", () => ({ NodeManagementSection: () => "node-editor" }));
vi.mock("./sections/dialer-proxy-groups-section", () => ({ DialerProxyGroupsSection: () => "chain-editor" }));
vi.mock("./sections/proxy-groups-section", () => ({ ProxyGroupsSection: () => "group-editor" }));
vi.mock("./sections/rules-management-section", () => ({ RulesManagementSection: () => "rule-editor" }));
vi.mock("./sections/dns-section", () => ({ DnsSection: () => "dns-editor" }));

describe("AdvancedMode", () => {
  it("opens import and keeps all six editors mounted while hiding inactive panels", () => {
    const html = renderToStaticMarkup(React.createElement(AdvancedMode, { onLocateRule: vi.fn() }));
    expect(html.match(/role="tab"/g)).toHaveLength(6);
    expect(html.match(/role="tabpanel"/g)).toHaveLength(6);
    expect(html.match(/data-state="inactive"[^>]*role="tabpanel"/g)).toHaveLength(5);
    expect(html).toMatch(/aria-selected="true"[^>]*>.*?导入<\/button>/);
    expect(html).toContain("data-[state=inactive]:hidden");
    for (const name of ["input", "node", "chain", "group", "rule", "dns"]) {
      expect(html).toContain(name + "-editor");
    }
  });
});
