import { Plus, RotateCcw, X } from "lucide-react";
import { Button } from "@subboost/ui/components/ui/button";

export function ProxyGroupMemberSectionHeader({
  mode,
  filtered,
  nodeCount,
  proxyGroupCount,
  onNodeAction,
  onProxyGroupAction,
  nodeActionDisabled,
  proxyGroupActionDisabled,
  onRestore,
  restoreDisabled = false,
}: {
  mode: "included" | "excluded";
  filtered: boolean;
  nodeCount: number;
  proxyGroupCount: number;
  onNodeAction: () => void;
  onProxyGroupAction: () => void;
  nodeActionDisabled: boolean;
  proxyGroupActionDisabled: boolean;
  onRestore?: () => void;
  restoreDisabled?: boolean;
}) {
  const included = mode === "included";
  const verb = included ? "移除" : "添加";
  const ActionIcon = included ? X : Plus;
  const action = (label: string, count: number, disabled: boolean, onClick: () => void) => {
    const title = verb + (filtered ? "匹配的" : "全部") + label;
    return (
      <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={onClick}
        title={title} aria-label={title} className="h-7 gap-1 px-2 text-xs">
        <ActionIcon className="size-3" />
        {title}
        <span className="ml-1 tabular-nums text-fg-60">{count}</span>
      </Button>
    );
  };

  return (
    <div className="mb-2 space-y-2">
      <div className="flex h-6 items-center justify-between gap-1">
        <h3 className="text-sm font-medium text-fg">{included ? "已启用成员" : "未启用成员"}</h3>
        {onRestore && !filtered && (
          <Button type="button" variant="ghost" size="sm" disabled={restoreDisabled} onClick={onRestore}
            title="恢复默认成员" className="h-6 gap-1 px-1 text-xs text-fg-60">
            <RotateCcw className="size-3" />恢复默认成员
          </Button>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {action("节点", nodeCount, nodeActionDisabled, onNodeAction)}
        {action("代理组", proxyGroupCount, proxyGroupActionDisabled, onProxyGroupAction)}
      </div>
    </div>
  );
}
