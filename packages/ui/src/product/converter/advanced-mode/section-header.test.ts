import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { SectionHeader } from "./section-header";

it("shows the active section and count without another disclosure button", () => {
  const html = renderToStaticMarkup(React.createElement(SectionHeader, {
    icon: () => React.createElement("span", null, "test-icon"),
    title: "节点管理",
    badge: React.createElement("span", null, "10 个节点"),
  }));
  expect(html).toContain("test-icon");
  expect(html).toContain("节点管理</h3>");
  expect(html).toContain("10 个节点");
  expect(html).not.toContain("<button");
});
