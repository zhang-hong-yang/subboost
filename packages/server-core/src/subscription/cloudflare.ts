import { isIP } from "node:net";
import type { ClashConfig } from "@subboost/core/types/config";
import type { ParsedNode, VLESSNode } from "@subboost/core/types/node";
import {
  isCloudflareHost, matchesCloudflareNode, MAX_CF_IPS, type CloudflareNode, type CloudflareSettings,
} from "@subboost/core/subscription/cloudflare";
import { fetchRuleText } from "../rules/transport";
import { isPrivateOrReservedIp } from "./ssrf-ip";

const feed = "https://ip.164746.xyz/ipTop.html";
let cached: string[] = [];
let lastSuccess = 0;
let nextAttempt = 0;
let pending: Promise<void> | undefined;

async function refresh() {
  try {
    const text = await fetchRuleText((url, init) => fetch(url, { ...init, redirect: "error", cache: "no-store" }),
      feed, {}, 32 * 1024, status => "IP feed HTTP " + status, 4000);
    const ips = new Set<string>();
    for (const ip of text.split(/[,\s]+/)) {
      if (!isIP(ip) || ip.includes("%") || isPrivateOrReservedIp(ip)) continue;
      ips.add(ip);
      if (ips.size === MAX_CF_IPS) break;
    }
    if (!ips.size) throw new Error("Empty IP feed");
    cached = [...ips];
    lastSuccess = Date.now();
    nextAttempt = lastSuccess + 300_000;
  } catch {
    nextAttempt = Date.now() + 30_000;
  }
}

async function preferredIPs(count: number) {
  if (Date.now() >= nextAttempt) {
    pending ??= refresh().finally(() => { pending = undefined; });
    await pending;
  }
  return Date.now() - lastSuccess <= 1_800_000 ? cached.slice(0, count) : [];
}

function isVless(node: ParsedNode): node is VLESSNode {
  return node.type === "vless" && typeof node.uuid === "string" && !!node.uuid;
}

function templates(nodes: ParsedNode[]) {
  const result: { node: VLESSNode; candidate: CloudflareNode }[] = [];
  for (const node of nodes) {
    if (!isVless(node) || node.tls !== true || "reality-opts" in node ||
      (node.network !== "ws" && node.network !== "xhttp")) continue;
    const network = node.network;
    const opts = network === "ws" ? node["ws-opts"] : node["xhttp-opts"];
    const header = Object.entries(opts?.headers ?? {}).find(([key]) => key.toLowerCase() === "host")?.[1];
    const values = [network === "xhttp" && node["xhttp-opts"]?.host, header, node.servername, node.server];
    const host = values.map(v => typeof v === "string" ? v.trim().replace(/\.$/, "").toLowerCase() : "").find(isCloudflareHost);
    if (host) result.push({ node, candidate: { name: node.name, network, host } });
  }
  return result;
}

export function cloudflareCandidates(config: ClashConfig) {
  return templates(config.proxies ?? []).map(t => t.candidate);
}

function variant(node: VLESSNode, { network, host }: CloudflareNode, name: string, server: string): VLESSNode {
  const key = network === "ws" ? "ws-opts" : "xhttp-opts";
  const options = { ...(network === "ws" ? node["ws-opts"] : node["xhttp-opts"]) };
  const headers = { ...options.headers };
  const hostKeys = Object.keys(headers).filter(h => h.toLowerCase() === "host");
  for (const h of hostKeys) delete headers[h];
  if (network === "ws" || hostKeys.length) options.headers = { ...headers, Host: host };
  return {
    ...node, name, server, port: 443, servername: host, "skip-cert-verify": false,
    [key]: network === "ws" ? options : { ...options, host },
  };
}

// Expand the final output only. Saved nodes, dialer chains and group selection rules stay intact.
export async function withCloudflareNodes(config: ClashConfig, settings: CloudflareSettings): Promise<ClashConfig> {
  if (!settings.enabled) return config;
  const proxies = config.proxies ?? [];
  const selected = templates(proxies).filter(({ candidate }) => settings.nodes.some(n => matchesCloudflareNode(n, candidate)));
  if (!selected.length) return config;
  const ips = await preferredIPs(settings.count);
  if (!ips.length) return config;

  const groups = config["proxy-groups"] ?? [];
  const reserved = new Set([...proxies, ...groups].map(item => item.name));
  const variants: VLESSNode[] = [];
  const members = new Map<string, string[]>();
  for (const { node, candidate } of selected) {
    const names: string[] = [];
    for (const ip of ips) {
      const base = node.name + " · CF " + ip;
      let name = base;
      for (let i = 2; reserved.has(name); i++) name = base + " #" + i;
      reserved.add(name);
      variants.push(variant(node, candidate, name, ip));
      names.push(name);
    }
    members.set(node.name, names);
  }
  return {
    ...config,
    proxies: [...proxies, ...variants],
    "proxy-groups": groups.map(group => {
      if (!group.proxies || group["include-all"] || group["include-all-proxies"] ||
        !["select", "url-test", "fallback", "load-balance"].includes(group.type)) return group;
      return { ...group, proxies: group.proxies.flatMap(name => [name, ...members.get(name) ?? []]) };
    }),
  };
}
