"use client";

import * as React from "react";
import { PagePager } from "@subboost/ui/components/ui/page-pager";
import { ProtocolBadge } from "@subboost/ui/components/ui/protocol-badge";
import { getGeneratedConfigPreview } from "@subboost/ui/store/config-store/generated-policy-targets";

const PAGE_SIZE = 50;

export function NodeOutputPreview({ yaml, selectedNode, onSelectNode }: {
  yaml: string;
  selectedNode?: string;
  onSelectNode: (name: string) => void;
}) {
  const preview = React.useMemo(() => getGeneratedConfigPreview(yaml), [yaml]);
  const references = React.useMemo(() => {
    const groups = new Map<string, string[]>();
    for (const group of preview?.proxyGroups ?? []) {
      if (!Array.isArray(group.proxies)) continue;
      for (const member of group.proxies) {
        const names = groups.get(member) ?? [];
        names.push(group.name);
        groups.set(member, names);
      }
    }
    return groups;
  }, [preview]);

  const nodes = preview?.nodes ?? [];
  const selectedIndex = nodes.findIndex((node) => node.name === selectedNode);
  const [page, setPage] = React.useState(1);
  const pages = Math.ceil(nodes.length / PAGE_SIZE);
  const current = selectedIndex >= 0 ? Math.floor(selectedIndex / PAGE_SIZE) + 1 : Math.min(page, pages || 1);
  const start = (current - 1) * PAGE_SIZE;
  const list = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const panel = list.current;
    const row = panel?.querySelector('[aria-current="true"]');
    if (!panel || !row) return;
    const item = row.getBoundingClientRect();
    const box = panel.getBoundingClientRect();
    if (item.top < box.top || item.bottom > box.bottom) {
      panel.scrollTop += item.top - box.top - Math.max(0, (box.height - item.height) / 2);
    }
  }, [selectedNode, selectedIndex, current]);

  if (!preview) return <p className="p-5 text-center text-sm text-fg-60">生成有效配置后可查看节点输出顺序。</p>;
  const providers = Object.keys(preview.config["proxy-providers"] ?? {}).length;
  return (
    <div className="flex h-full flex-col text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/10 px-3 py-2 text-fg-65">
        <span>节点 · {nodes.length} 个</span>
        <span>直接引用的代理组</span>
      </div>
      {providers > 0 && <p className="border-b border-ink/10 p-3 text-fg-65">另有 {providers} 个远程节点源，由客户端拉取，不在此列表中。</p>}
      {selectedNode && selectedIndex < 0 && (
        <p role="status" className="break-all p-3 text-warning-detail-fg">「{selectedNode}」未出现在当前 YAML 的节点列表中。</p>
      )}
      <div ref={list} key={current} className="min-h-0 flex-1 divide-y divide-ink/10 overflow-y-auto overscroll-contain custom-scrollbar">
        {nodes.slice(start, start + PAGE_SIZE).map((node, index) => {
          const names = references.get(node.name) ?? [];
          const active = selectedNode === node.name;
          return (
            <button key={node.name} type="button" aria-current={active} onClick={() => onSelectNode(node.name)}
              className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-ink/5 aria-current:bg-indigo-500/15 focus-visible:-outline-offset-2">
              <span className="min-w-8 text-right font-mono tabular-nums text-fg-55">#{start + index + 1}</span>
              <span className="min-w-0 flex-1 space-y-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="break-all text-sm font-medium">{node.name}</span>
                  <ProtocolBadge type={node.type} />
                </span>
                <span className={active ? "block break-all leading-5 text-fg-75" : "block truncate text-fg-60"}>
                  {names.join("、") || "无直接引用"}
                </span>
              </span>
              <span className="shrink-0 text-fg-60">{names.length} 个组</span>
            </button>
          );
        })}
      </div>
      {pages > 1 && (
        <PagePager page={current} totalPages={pages} className="justify-center border-t border-ink/10 py-2"
          onPageChange={(next) => { setPage(next); onSelectNode(""); }} />
      )}
    </div>
  );
}
