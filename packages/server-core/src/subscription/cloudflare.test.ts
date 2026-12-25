import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ClashConfig } from "@subboost/core/types/config";
import type { VLESSNode } from "@subboost/core/types/node";
import { readCloudflareSettings, type CloudflareSettings } from "@subboost/core/subscription/cloudflare";
import { configToYaml, generateClashConfig, generateClashYaml } from "@subboost/core/generator";
import { loadMihomoYaml } from "@subboost/core/config/yaml-schema";
import { cloudflareCandidates, withCloudflareNodes } from "./cloudflare";

const ws: VLESSNode = {
  name: "Edge", type: "vless", uuid: "00000000-0000-4000-8000-000000000001", server: "192.0.2.10", port: 8443,
  network: "ws", tls: true, "skip-cert-verify": true, "ws-opts": { path: "/test", headers: { HOST: "Ws.Example.org.", Foo: "bar" } },
};
const xhttp: VLESSNode = {
  name: "X", type: "vless", uuid: ws.uuid, server: "x.example.org", port: 443, tls: true, network: "xhttp",
  "xhttp-opts": { host: "x.example.org", path: "/up", mode: "auto", "reuse-settings": { "max-connections": "1-2" } },
};
const config: ClashConfig = {
  proxies: [ws, xhttp], rules: ["MATCH,DIRECT"],
  "proxy-groups": [
    ...["select", "url-test", "fallback", "load-balance", "relay"].map(type => ({ name: type, type, proxies: ["Edge", "DIRECT", "X"] })),
    { name: "Edge · CF 1.1.1.1", type: "select", "include-all": true, proxies: ["Edge"] },
    { name: "all", type: "select", "include-all-proxies": true, proxies: ["Edge"] },
    { name: "remote", type: "select", use: ["remote"] },
  ],
};
const settings: CloudflareSettings = { enabled: true, count: 2, nodes: cloudflareCandidates(config) };
const request = vi.fn();
beforeEach(() => {
  vi.stubGlobal("fetch", request.mockReset());
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-01-01"));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("rejects invalid settings and strips extra keys from saved selections", () => {
  for (const value of [null, "yes", {}, { ...settings, enabled: 1 }, { ...settings, nodes: null },
    ...[0, 1.5, 6].map(count => ({ ...settings, count })),
    ...[[], [null], [{}], [ws], [{ ...ws, host: "https://a.test" }], [{...ws, host: "a.test", network: "tcp"}],
      [settings.nodes[0], settings.nodes[0]], Array(21).fill(ws)].map(nodes => ({ ...settings, nodes }))]) {
    expect(readCloudflareSettings(value)).toBeUndefined();
  }
  expect(readCloudflareSettings({ ...settings, nodes: settings.nodes.map(n => ({ ...n, uuid: "secret" })) })).toEqual(settings);
  expect(readCloudflareSettings({ enabled: false, count: 1, nodes: [] })?.enabled).toBe(false);
});

it("previews only compatible templates without credentials or network requests", async () => {
  expect(settings.nodes).toEqual([{ name: "Edge", host: "ws.example.org", network: "ws" },
    { name: "X", host: "x.example.org", network: "xhttp" }]);
  expect(cloudflareCandidates({})).toEqual([]);
  expect(cloudflareCandidates({ proxies: [
    { ...ws, tls: false }, { ...ws, network: "grpc" }, { ...ws, "reality-opts": {} },
    { ...ws, uuid: "" }, { ...ws, "ws-opts": undefined },
    { ...ws, "ws-opts": undefined, servername: "sni.example.org" },
    { type: "http", name: "http", server: "http.test", port: 80 },
  ] })).toEqual([{ name: "Edge", network: "ws", host: "sni.example.org" }]);
  expect(await withCloudflareNodes(config, { ...settings, enabled: false })).toBe(config);
  expect(await withCloudflareNodes({}, settings)).toBeTruthy();
  for (const change of [{ name: "other" }, { host: "other.example.org" }, { network: "xhttp" as const }]) {
    expect(await withCloudflareNodes(config, { ...settings, nodes: [{ ...settings.nodes[0], ...change }] })).toBe(config);
  }
  expect(request).not.toHaveBeenCalled();
});

it("falls back on feed failures, coalesces concurrent requests and never shares selected nodes between subscriptions", async () => {
  const original = structuredClone(config);
  request.mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce(new Response("127.0.0.1 ::1 10.0.0.2 192.0.2.1 not-an-ip fe80::1%eth0"))
    .mockResolvedValueOnce(new Response("x".repeat(33 * 1024)))
    .mockResolvedValueOnce(new Response("error", { status: 502 }))
    .mockResolvedValueOnce(new Response("\ufeff1.1.1.1,1.1.1.1 127.0.0.1\n2606:4700:4700::1111 1.0.0.1 8.8.8.8 9.9.9.9 8.8.4.4"));
  for (let i = 0; i < 4; i++) {
    expect(await withCloudflareNodes(config, settings)).toBe(config);
    expect(await withCloudflareNodes(config, settings)).toBe(config);
    expect(request).toHaveBeenCalledTimes(i+1);
    vi.advanceTimersByTime(30_000);
  }
  const [both, one] = await Promise.all([withCloudflareNodes(config, settings),
    withCloudflareNodes({ proxies: [xhttp] }, { ...settings, count: 1, nodes: [settings.nodes[1]] })]);
  expect(request).toHaveBeenCalledTimes(5);
  expect(request).toHaveBeenLastCalledWith("https://ip.164746.xyz/ipTop.html",
    expect.objectContaining({ redirect: "error", headers: {}, cache: "no-store" }));
  expect(config).toEqual(original);
  expect(one.proxies).toHaveLength(2);
  expect(both.proxies).toHaveLength(6);
  expect(both.proxies?.[2]).toMatchObject({ name: "Edge · CF 1.1.1.1 #2", port: 443, server: "1.1.1.1",
    uuid: ws.uuid, servername: "ws.example.org", "skip-cert-verify": false });
  expect(both.proxies?.[2]["ws-opts"]).toEqual({ path: "/test", headers: { Host: "ws.example.org", Foo: "bar" } });
  expect(both.proxies?.[5]).toMatchObject({ server: "2606:4700:4700::1111", "xhttp-opts": xhttp["xhttp-opts"] });
  for (const group of both["proxy-groups"]!.slice(0,4)) {
    expect(group.proxies).toEqual(["Edge", "Edge · CF 1.1.1.1 #2", "Edge · CF 2606:4700:4700::1111",
      "DIRECT", "X", "X · CF 1.1.1.1", "X · CF 2606:4700:4700::1111"]);
  }
  expect(both["proxy-groups"]!.slice(4)).toEqual(config["proxy-groups"]!.slice(4));
  const options = { nodes: [ws, xhttp] };
  const output = generateClashConfig(options);
  const expanded = await withCloudflareNodes(output, settings);
  const roundtrip = loadMihomoYaml(configToYaml(expanded)) as ClashConfig;
  expect(roundtrip.proxies).toHaveLength(6);
  expect(roundtrip.rules).toEqual(output.rules);
  expect(configToYaml(output)).toBe(generateClashYaml(options));
  expect(request).toHaveBeenCalledTimes(5);
  vi.advanceTimersByTime(300_001);
  request.mockRejectedValue(new Error("no feed"));
  expect(await withCloudflareNodes(config, settings)).toEqual(both);
  vi.advanceTimersByTime(1_500_000);
  expect(await withCloudflareNodes(config, settings)).toBe(config);
});
