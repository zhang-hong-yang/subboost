"use client";

import * as React from "react";
import { GripVertical, LockKeyhole } from "lucide-react";
import { useRowDrag } from "./use-row-drag";
import type { useRuleOrdering } from "./use-rule-ordering";

type Row = {
  id: string;
  name: string;
  position?: number;
  content: React.ReactNode;
  locked?: boolean;
  hidden?: boolean;
};

export function GroupOrderList({ rows, kind, onMove }: {
  rows: Row[];
  kind: "代理组" | "组内规则" | "规则";
  onMove: (keys: string[], from: string, to: string) => void;
}) {
  const keys = rows.filter((row) => !row.locked && !row.hidden).map((row) => row.id);
  const drag = useRowDrag((from, to) => onMove(keys, from, to));
  return rows.map(({ id, name, position, content, locked, hidden }) => {
    const movable = !locked && keys.length > 1;
    return (
      <div
        key={id}
        hidden={hidden}
        data-order-item={id}
        {...movable && drag.rowProps(id)}
        className={`grid grid-cols-[auto_minmax(0,1fr)] gap-1 rounded-md data-[dragging=true]:opacity-50 data-[drop-target=true]:ring-2 data-[drop-target=true]:ring-inset data-[drop-target=true]:ring-indigo-400 ${kind === "规则" ? "items-center hover:bg-ink/5 focus-within:bg-ink/5" : "items-start"}`}
      >
        <button
          type="button"
          disabled={!movable}
          aria-label={`${locked ? "已固定" : "调整"}${kind}顺序 ${name}`}
          title={locked ? "当前规则不可移动" : `拖动或按 ↑ ↓ 调整${kind}顺序`}
          {...movable && drag.handleProps(id)}
          onKeyDown={(event) => {
            if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
            event.preventDefault();
            const next = keys[keys.indexOf(id) + (event.key === "ArrowUp" ? -1 : 1)];
            if (next) onMove(keys, id, next);
          }}
          className={`flex shrink-0 items-center justify-center rounded text-fg-50 hover:bg-ink/5 hover:text-indigo-400 enabled:cursor-grab enabled:active:cursor-grabbing disabled:opacity-65 ${kind === "代理组" ? "min-h-11 w-7 flex-col" : kind === "规则" ? "h-10 w-14 gap-1" : "h-6 gap-0.5"}`}
        >
          {locked ? <LockKeyhole className="size-3" /> : <GripVertical className="size-3.5" />}
          {position && <span className="font-mono text-[11px] tabular-nums">{kind !== "代理组" && "#"}{position}</span>}
        </button>
        {content}
      </div>
    );
  });
}

type RuleOrdering = Pick<ReturnType<typeof useRuleOrdering>, "entries" | "moveWithin" | "isMovable">;
export const GroupRuleOrder = React.createContext<RuleOrdering | null>(null);

/** Match editor rows to emitted rules. Unused presets stay below the active rules. */
export function GroupRuleList({ target, children, preview }: { target: string; children: React.ReactNode; preview?: boolean }) {
  const order = React.useContext(GroupRuleOrder);
  if (!order) return children;
  const cards = new Map<string, React.ReactElement>();
  React.Children.forEach(children, (child) => {
    if (React.isValidElement(child) && child.key != null) cards.set(String(child.key), child);
  });
  const rows: Row[] = [];
  order.entries.forEach((entry, index) => {
    if (entry.target !== target) return;
    const provider = /^RULE-SET,([^,]+),/.exec(entry.text)?.[1];
    const key = preview ? `order:${index + 1}` : cards.has(entry.key) ? entry.key : `provider:${provider}`;
    const content = cards.get(key);
    if (!content) return;
    cards.delete(key);
    rows.push({ id: entry.key, name: entry.summary, content, position: preview ? undefined : index + 1, locked: !order.isMovable(entry.key) });
  });

  return (
    <>
      <GroupOrderList kind="组内规则" rows={rows} onMove={order.moveWithin} />
      {Array.from(cards.values())}
    </>
  );
}
