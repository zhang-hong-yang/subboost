"use client";

import { useEffect, useState } from "react";
import { Button } from "@subboost/ui/components/ui/button";
import { Input } from "@subboost/ui/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@subboost/ui/components/ui/select";
import {
  matchesCloudflareNode, MAX_CF_IPS, MAX_CF_NODES, type CloudflareNode, type CloudflareSettings,
} from "@subboost/core/subscription/cloudflare";

export type FetchCandidates = (id: string, signal: AbortSignal) => Promise<CloudflareNode[]>;

type Props = {
  id: string;
  settings: CloudflareSettings;
  disabled: boolean;
  load: FetchCandidates;
  change: (value: CloudflareSettings) => void;
};

export function CloudflareNodes({ id, settings, disabled, load, change }: Props) {
  const [candidates, setCandidates] = useState<CloudflareNode[]>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    load(id, controller.signal).then(nodes => {
      if (!controller.signal.aborted) setCandidates(nodes);
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [id, load]);

  if (failed) return <p role="alert" className="text-xs text-amber-500">无法读取节点，请检查订阅配置后重新打开设置。</p>;
  if (!candidates) return <p role="status" className="text-xs text-fg-60">正在读取订阅节点…</p>;
  return <CandidateList settings={settings} change={change} disabled={disabled} candidates={candidates} />;
}

export function CandidateList({ settings, change, disabled, candidates }: Pick<Props, "settings" | "disabled" | "change"> & {
  candidates: CloudflareNode[];
}) {
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(40);
  const { nodes, count } = settings;
  const stale = nodes.filter(n => !candidates.some(c => matchesCloudflareNode(n, c)));
  const matched = nodes.length - stale.length;
  const query = search.trim().toLowerCase();
  const rows = candidates.filter(n => (n.name + " " + n.host + " " + n.network).toLowerCase().includes(query));
  return (
    <div className="space-y-3 text-xs">
      <p className="leading-relaxed text-fg-65">
        仅勾选已接入 Cloudflare 的域名。支持 VLESS + TLS 的 WS 和 XHTTP，排除 Reality 和远程节点提供方。
      </p>
      <div className="flex flex-wrap items-center justify-between gap-1">
        <div className="flex items-center gap-2">每个节点的 IP 数
          <Select value={String(count)} disabled={disabled} onValueChange={value => change({ ...settings, count: Number(value) })}>
            <SelectTrigger aria-label="每个节点的 IP 数" className="h-8 w-16 rounded-lg px-2 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="min-w-16 rounded-lg">
              {Array.from({ length: MAX_CF_IPS }, (_, i) => <SelectItem key={i} value={String(i + 1)}>{i + 1}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <span aria-live="polite" className="font-medium text-primary-500">已匹配 {matched} 个 · 最多新增 {matched * count} 个</span>
      </div>
      {stale.length > 0 && <div className="space-y-1 text-amber-500">
        <p className="break-all">已跳过失效的选择 · {stale.map(n => n.name).join("、")}</p>
        <button type="button" className="underline" disabled={disabled}
          onClick={() => change({ ...settings, nodes: nodes.filter(n => !stale.includes(n)) })}>清除失效项</button>
      </div>}
      {candidates.length > 6 && <Input type="search" aria-label="筛选优选节点" placeholder="搜索节点、域名或传输方式"
        value={search} onChange={e => { setSearch(e.target.value); setLimit(40); }} />}
      <div className="custom-scrollbar max-h-48 divide-y divide-ink/10 overflow-y-auto overscroll-contain rounded-lg border border-ink/10">
        {rows.slice(0, limit).map(n => {
          const checked = nodes.some(s => matchesCloudflareNode(n, s));
          return (
            <label key={n.name} className="flex cursor-pointer items-center gap-2 px-3 py-2.5 hover:bg-ink/5 has-checked:bg-primary-500/10">
              <input type="checkbox" className="size-4 shrink-0 accent-indigo-500" checked={checked}
                disabled={disabled || (!checked && nodes.length >= MAX_CF_NODES)}
                onChange={() => change({ ...settings, nodes: checked ? nodes.filter(s => !matchesCloudflareNode(n, s))
                  : [...nodes.filter(s => s.name !== n.name), n] })} />
              <span className="min-w-0 flex-1 break-all"><span className="block font-medium">{n.name}</span>
                <span className="text-fg-60">{n.host}</span></span>
              <span className="font-mono uppercase text-fg-60">{n.network}</span>
            </label>
          );
        })}
        {!rows.length && <p className="p-3 text-fg-60">{query ? "没有匹配的节点" : "当前订阅没有符合条件的节点"}</p>}
        {rows.length > limit && <Button variant="ghost" size="sm" onClick={() => setLimit(limit + 40)}>显示更多节点</Button>}
      </div>
      <p className="leading-relaxed text-fg-60">
        最多选择 {MAX_CF_NODES} 个节点。保存后由服务器从 ip.164746.xyz 获取优选 IP，使用 443 端口。无可用 IP 时返回原配置。
      </p>
    </div>
  );
}
