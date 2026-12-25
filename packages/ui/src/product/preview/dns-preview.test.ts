import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DnsPreview } from "./dns-preview";

const render = (yaml: string) => renderToStaticMarkup(createElement(DnsPreview, { yaml }));

describe("base and DNS preview", () => {
  it("shows only the output settings and resolver counts, preserving false and zero", () => {
    const html = render([
      "mixed-port: 0", "allow-lan: false", "secret: confidential", "dns:",
      "  enable: true", "  enhanced-mode: fake-ip", "  fallback: []",
      "  nameserver: [192.0.2.1, https://resolver.example.org/confidential]",
      "proxy-groups: []", "proxies: []",
    ].join("\n"));
    for (const value of [">0<", "关闭", "开启", "fake-ip", "未配置", "2 个", "0 个"]) expect(html).toContain(value);
    expect(html).not.toMatch(/confidential|192\.0\.2|resolver\.example/);
  });

  it("distinguishes absent output from omitted fields", () => {
    expect(render("")).toContain("生成有效配置");
    expect(render("proxy-groups: []\nproxies: []")).toContain("未配置");
  });
});
