"use client";

import { GroupOrderList } from "../converter/group-order-list";
import { useRuleOrdering } from "../converter/use-rule-ordering";

export function RulePriorityPreview() {
  const { entries, preview, isMovable, moveWithin } = useRuleOrdering();
  if (!preview?.rules?.length) {
    return <p className="p-5 text-center text-sm text-fg-60">生成有效配置后可查看规则匹配顺序。</p>;
  }

  const rows = entries.map((entry, index) => {
    const [type, provider] = entry.text.split(",", 2);
    const fallback = entry.key === "special:match";
    return {
      id: entry.key,
      name: entry.summary,
      position: index + 1,
      locked: !isMovable(entry.key),
      content: (
        <div title={entry.text} className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2 gap-y-1 py-2 pr-2 text-xs @sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,36%)]">
          <div className="col-span-2 min-w-0 break-all @sm:col-span-1">
            <div className="font-medium text-fg">{fallback ? "兜底" : entry.summary}</div>
            <div className="mt-0.5 font-mono text-[11px] text-fg-55">
              {type}{type === "RULE-SET" && ` · ${provider}`}{entry.noResolve && " · no-resolve"}
            </div>
          </div>
          <span className="text-fg-40" aria-hidden="true">→</span>
          <span className="min-w-0 break-all text-fg-85 @sm:justify-self-end @sm:text-right">{entry.target}</span>
        </div>
      ),
    };
  });

  return (
    <div className="@container flex h-full flex-col text-xs">
      <div className="flex items-center gap-2 border-b border-ink/10 bg-ink/5 px-3 py-2 text-fg-65">
        <span>优先级</span>
        <span className="ml-2">匹配条件 · {rows.length} 条</span>
        <span className="ml-auto hidden @sm:inline">命中后使用</span>
      </div>
      <div className="min-h-0 flex-1 divide-y divide-ink/10 overflow-y-auto overscroll-y-contain px-1 custom-scrollbar">
        <GroupOrderList kind="规则" rows={rows} onMove={moveWithin} />
      </div>
    </div>
  );
}
