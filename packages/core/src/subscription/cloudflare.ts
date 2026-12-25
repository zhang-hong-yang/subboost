export type CloudflareNode = { name: string; network: "ws" | "xhttp"; host: string };
export type CloudflareSettings = { enabled: boolean; count: number; nodes: CloudflareNode[] };
export const MAX_CF_NODES = 20;
export const MAX_CF_IPS = 5;

export function matchesCloudflareNode(a: CloudflareNode, b: CloudflareNode) {
  return a.name === b.name && a.network === b.network && a.host === b.host;
}

export function isCloudflareHost(host: unknown): host is string {
  return typeof host === "string" && host.length <= 253 && /[a-z]/i.test(host) &&
    /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(host);
}

export function readCloudflareSettings(value: unknown): CloudflareSettings | undefined {
  if (!value || typeof value !== "object") return;
  const { enabled, count, nodes } = value as CloudflareSettings;
  if (typeof enabled !== "boolean" || !Number.isInteger(count) || count < 1 || count > MAX_CF_IPS ||
    !Array.isArray(nodes) || nodes.length > MAX_CF_NODES || (enabled && !nodes.length)) return;
  const selected: CloudflareNode[] = [];
  for (const node of nodes) {
    if (typeof node?.name !== "string" || !node.name.trim() || node.name.length > 512 ||
      !isCloudflareHost(node.host) || (node.network !== "ws" && node.network !== "xhttp") ||
      selected.some(n => n.name === node.name)) return;
    selected.push({ name: node.name, network: node.network, host: node.host });
  }
  return { enabled, count, nodes: selected };
}
