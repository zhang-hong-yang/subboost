"use client";

import * as React from "react";
import { LocateFixed } from "lucide-react";
import { IconButton } from "@subboost/ui/components/ui/icon-button";

type Side = "editor" | "preview";
export type RowTarget = {
  kind: "代理组" | "规则" | "组内规则";
  id: string;
  group?: string;
  to: Side;
};

export const RowLocator = React.createContext<{
  target?: RowTarget;
  locate: (target: RowTarget) => void;
} | null>(null);

// Only reveal on a new request, so subsequent searches and manual collapses still work.
export function RevealRow({ side, onReveal }: { side: Side; onReveal: (target: RowTarget) => void }) {
  const target = React.useContext(RowLocator)?.target;
  const reveal = React.useEffectEvent(onReveal);
  React.useLayoutEffect(() => {
    if (target?.to === side) reveal(target);
  }, [target, side]);
  return null;
}

export function LocateButton({ kind, id, group, to, label }: RowTarget & { label: string }) {
  const locator = React.useContext(RowLocator);
  const ref = React.useRef<HTMLButtonElement>(null);
  const target = locator?.target;
  const active = target?.kind === kind && target.id === id;
  React.useLayoutEffect(() => {
    const button = ref.current;
    if (!active || !button) return;
    const row = button.closest<HTMLElement>("[data-order-item], [data-rule-key], [data-proxy-group-card]");
    if (!row) return;
    row.dataset.located = "true";
    const frame = target.to !== to ? requestAnimationFrame(() => {
      const panel = button.closest<HTMLElement>(".overflow-y-auto, .overflow-auto");
      if (!panel || !button.getClientRects().length) return;
      const rect = button.getBoundingClientRect();
      panel.scrollTop += rect.top + rect.height / 2 - panel.getBoundingClientRect().top - panel.clientHeight / 2;
      button.focus({ preventScroll: true });
      if (window.matchMedia("(max-width: 1023px)").matches) button.scrollIntoView({ block: "center", inline: "nearest" });
    }) : undefined;
    return () => {
      delete row.dataset.located;
      if (frame !== undefined) cancelAnimationFrame(frame);
    };
  }, [active, target, to]);
  if (!locator) return null;
  return (
    <IconButton ref={ref} label={`在${to === "editor" ? "编辑区" : "预览区"}定位${label}`}
      variant="ghost" aria-current={active || undefined}
      className="h-7 w-7 shrink-0 rounded-md text-fg-55 hover:text-indigo-300 aria-current:bg-indigo-500/20 aria-current:text-indigo-300"
      onClick={() => locator.locate({ kind, id, group, to })}>
      <LocateFixed aria-hidden="true" className="size-4" />
    </IconButton>
  );
}
