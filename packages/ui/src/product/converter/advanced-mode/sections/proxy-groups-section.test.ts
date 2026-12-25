import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  store: {} as Record<string, unknown>,
}));

vi.mock("@subboost/core/config/defaults", () => ({
  DEFAULT_SUBBOOST_CONFIG: { testUrl: "https://test.example/204", testInterval: 300 },
}));
vi.mock("@subboost/core/generator/proxy-groups", () => ({
  PROXY_GROUP_MODULES: [
    { id: "select" },
    { id: "auto" },
    { id: "cn" },
  ],
}));

vi.mock("@subboost/ui/components/ui/badge", () => ({
  Badge: (props: any) => React.createElement("span", props, props.children),
}));

vi.mock("@subboost/ui/store/config-store", () => ({
  useConfigStore: () => mocks.store,
}));

vi.mock("./proxy-groups-categories", () => ({
  ProxyGroupsCategories: () => React.createElement("div", null, "categories-content"),
}));

import { ProxyGroupsSection } from "./proxy-groups-section";

describe("ProxyGroupsSection", () => {
  beforeEach(() => {
    mocks.store = {
      enabledProxyGroups: ["select", "auto", "cn"],
      hiddenProxyGroups: ["cn"],
      customProxyGroups: [{ name: "Regional" }],
    };
  });

  it("renders enabled/visible group counts and categories", () => {
    const html = renderToStaticMarkup(React.createElement(ProxyGroupsSection));

    expect(html).toContain("分流代理组");
    expect(html).toContain("全局健康检查");
    expect(html).toContain("预设 2/2 · 自定义 1");
    expect(html).toContain('aria-label="搜索代理组"');
    expect(html).toContain("categories-content");
  });
});
