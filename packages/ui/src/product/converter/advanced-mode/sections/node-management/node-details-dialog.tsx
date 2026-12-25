"use client";

import { getNodeOriginName } from "@subboost/core/subscription/node-source-state";
import type { ParsedNode } from "@subboost/core/types/node";
import {
  Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from "@subboost/ui/components/ui/dialog";
import { getGeneratedConfigPreview } from "@subboost/ui/store/config-store/generated-policy-targets";

export function NodeDetailsDialog({ node, tags, yaml, trigger, onClose }: {
  node: ParsedNode;
  tags: string[];
  yaml: string;
  trigger: HTMLButtonElement;
  onClose: () => void;
}) {
  const origin = getNodeOriginName(node);
  const groups = getGeneratedConfigPreview(yaml)?.proxyGroups.filter(
    (group) => Array.isArray(group.proxies) && group.proxies.includes(node.name),
  );

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent
        className="overscroll-contain"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          trigger.focus();
        }}
      >
        <DialogHeader className="min-w-0 pr-6 text-left">
          <DialogTitle>节点详情</DialogTitle>
          <DialogDescription className="break-all text-fg-75">{node.name}</DialogDescription>
        </DialogHeader>
        <DialogBody className="min-w-0 space-y-4 text-sm">
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-2 break-all">
            <dt className="text-fg-60">协议</dt><dd className="uppercase">{node.type}</dd>
            <dt className="text-fg-60">服务器</dt><dd className="select-all font-mono">{node.server || "—"}</dd>
            <dt className="text-fg-60">端口</dt><dd className="font-mono">{node.port ?? "—"}</dd>
            {origin !== node.name && <><dt className="text-fg-60">原始名称</dt><dd>{origin}</dd></>}
            {tags.length > 0 && <><dt className="text-fg-60">来源标签</dt><dd>{tags.join("、")}</dd></>}
          </dl>
          <div className="space-y-2 border-t border-ink/10 pt-3">
            <h3 className="font-medium">直接引用的代理组</h3>
            {groups?.length ? (
              <ul className="flex flex-wrap gap-1.5">
                {groups.map(({ name }) => (
                  <li key={name} className="break-all rounded-md bg-ink/5 px-2 py-1 text-xs">{name}</li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-fg-60">{groups ? "当前 YAML 中没有代理组直接引用该节点" : "暂无可用的 YAML 预览"}</p>
            )}
          </div>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
