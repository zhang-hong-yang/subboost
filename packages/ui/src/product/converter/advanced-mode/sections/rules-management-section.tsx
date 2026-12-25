"use client";

import * as React from "react";
import { ArrowDown, ArrowUp, FileCode2, GripVertical, ListOrdered, Lock, LockOpen, Pencil, Search } from "lucide-react";
import { Badge } from "@subboost/ui/components/ui/badge";
import { confirmDialog } from "@subboost/ui/components/ui/confirm-dialog";
import { Input } from "@subboost/ui/components/ui/input";
import { IconButton } from "@subboost/ui/components/ui/icon-button";
import { Switch } from "@subboost/ui/components/ui/switch";
import type { GeneratedRuleEntry } from "@subboost/core/generator/rules";
import { useRowDrag } from "@subboost/ui/product/converter/use-row-drag";
import { useRuleOrdering } from "@subboost/ui/product/converter/use-rule-ordering";
import { LocateButton, RevealRow } from "../../row-locator";
import { RuleSetPreviewButton } from "./rule-set-preview";
import { CustomRuleDialog } from "./custom-rule-dialog";
import { SectionHeader } from "../section-header";

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function stripTrailingSegment(value: string, segment: string): string {
  return segment && value.endsWith(segment)
    ? value.slice(0, -segment.length)
    : value;
}

function getRuleDisplayDetail(entry: GeneratedRuleEntry): string {
  let detail = entry.text;
  if (entry.noResolve) {
    detail = stripTrailingSegment(detail, ",no-resolve");
  }
  detail = stripTrailingSegment(detail, `,${entry.target.trim()}`);
  return detail || entry.text;
}

export function RulesManagementSection({ onLocateRule }: { onLocateRule: (index: number) => void }) {
  const {
    entries, preview, allRulesMode, preMatchKeys, editableKeys, order,
    movableKeys, isMovable, isLocked, toggleRuleLock, setRuleOrder, moveToKey,
  } = useRuleOrdering();
  const [orderDrafts, setOrderDrafts] = React.useState<Record<string, string>>({});
  const [search, setSearch] = React.useState("");
  const [editingKey, setEditingKey] = React.useState<string | null>(null);
  const drag = useRowDrag(moveToKey);
  const hasLocks = preMatchKeys.some(isLocked);
  const movableIndexByKey = new Map(movableKeys.map((key, index) => [key, index]));
  const orderIndexByKey = new Map(order.map((key, index) => [key, index]));
  const query = search.trim().toLowerCase();
  const visibleRules = entries.map((entry, index) => ({ entry, index })).filter(({ entry }) =>
    !query || [entry.summary, entry.text, entry.sourceLabel, entry.target].some((value) =>
      value.toLowerCase().includes(query)
    )
  );

  const moveRule = (key: string, direction: "up" | "down") => {
    const from = movableIndexByKey.get(key);
    if (from === undefined) return;
    const to = movableKeys[from + (direction === "up" ? -1 : 1)];
    if (to) moveToKey(key, to);
  };

  const finishOrder = (key: string, cancel = false) => {
    const value = Number.parseInt(orderDrafts[key] ?? "", 10);
    if (!cancel && Number.isFinite(value)) {
      const target = order[clamp(value - 1, 0, order.length - 1)];
      if (target) moveToKey(key, target);
    }
    setOrderDrafts({});
  };

  const handleToggleAllRulesMode = React.useCallback(
    async (checked: boolean) => {
      if (hasLocks) return;
      setOrderDrafts({});
      if (!checked) {
        setRuleOrder(editableKeys, false);
        return;
      }

      const ok = await confirmDialog({
        title: "开启“调整所有规则顺序”？",
        description: (
          <span className="block pt-2">
            <span className="block rounded-xl border border-amber-500/20 bg-amber-500/10 px-3 py-2 leading-6 text-amber-100/90">
              <span className="font-medium text-amber-200">警告：</span>
              开启后，你可以移动任意规则到任意位置，这会改变分流优先级与命中结果。
            </span>
            <span className="mt-3 block leading-6 text-fg-65">
              如果你不知道调整规则顺序的影响，请不要动它。
            </span>
          </span>
        ),
        cancelText: "保持默认",
        confirmText: "继续开启",
        variant: "warning",
      });
      if (!ok) return;
      setRuleOrder(preMatchKeys);
    },
    [hasLocks, setRuleOrder, editableKeys, preMatchKeys]
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <RevealRow side="editor" onReveal={({ kind, id }) => {
        if (kind === "规则" && query && !visibleRules.some(({ entry }) => entry.key === id)) setSearch("");
      }} />
      {editingKey && <CustomRuleDialog ruleKey={editingKey} onClose={() => setEditingKey(null)} />}
      <SectionHeader
        icon={ListOrdered}
        title="规则优先级"
        badge={
          <Badge variant="outline" className="ml-auto shrink-0 border-emerald-500/40 bg-emerald-500/10 text-emerald-300">
            可调 {movableKeys.length} / 全部 {entries.length}
          </Badge>
        }
      />

      <div className="mt-1 flex min-h-0 flex-1 flex-col gap-2">
        <div className="space-y-2">
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
            <div className="min-w-0 flex-[1_1_13rem] text-xs leading-5 text-fg-65">
              {allRulesMode
                ? "拖动规则调整匹配优先级，代理组显示顺序不变。MATCH 固定在最后。"
                : "编号为全局序号，仅调整自定义规则之间的顺序。"}
            </div>
            <div className="ml-auto flex shrink-0 items-center gap-2">
              <span className="text-[11px] whitespace-nowrap text-fg-55">调整所有规则顺序</span>
              <Switch
                aria-label="调整所有规则顺序"
                checked={allRulesMode}
                onCheckedChange={handleToggleAllRulesMode}
                disabled={hasLocks || preMatchKeys.length <= 1}
              />
            </div>
          </div>
          {hasLocks && (
            <p className="text-xs text-amber-500">调序会跳过已锁定的位置。切换排序模式前，请先解锁。</p>
          )}
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-50" />
            <Input
              type="search"
              aria-label="搜索规则"
              placeholder="搜索规则、来源或目标组"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className={query ? "h-9 rounded-lg pl-8 pr-16 text-xs" : "h-9 rounded-lg pl-8 text-xs"}
            />
            <span role="status" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs tabular-nums text-fg-60">
              {query && `${visibleRules.length} 条`}
            </span>
          </div>
          {query && (
            <p className="text-xs text-fg-60">调序时也会计入未显示的规则。</p>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain overflow-x-hidden rounded-lg border border-ink/10 bg-shade/10 custom-scrollbar">
          {visibleRules.length === 0 && (
            <p className="py-8 text-center text-xs text-fg-60">没有匹配的规则</p>
          )}
          {visibleRules.map(({ entry, index }) => {
            const movableIndex = movableIndexByKey.get(entry.key) ?? -1;
            const canEditOrder = isMovable(entry.key);
            const locked = isLocked(entry.key);
            const match = entry.key === "special:match";
            const providerId = entry.text.startsWith("RULE-SET,") ? entry.text.split(",")[1] : undefined;
            const canMoveUp = canEditOrder && movableIndex > 0;
            const canMoveDown = canEditOrder && movableIndex >= 0 && movableIndex < movableKeys.length - 1;
            const absoluteOrder = (orderIndexByKey.get(entry.key) ?? index) + 1;
            const canLocate = preview?.rules?.[index] === entry.text;
            const displayDetail = getRuleDisplayDetail(entry);
            const displayTarget = entry.target.trim() || "目标分流组不可用";
            const shouldShowSourceLabel =
              entry.sourceLabel.trim() !== entry.target.trim() &&
              entry.sourceLabel.trim() !== "系统规则";

            return (
              <div
                key={entry.key}
                {...(canEditOrder ? drag.rowProps(entry.key) : {})}
                data-rule-key={entry.key}
                className="data-[dragging=true]:opacity-50 data-[drop-target=true]:ring-2 data-[drop-target=true]:ring-inset data-[drop-target=true]:ring-indigo-400 border-b border-ink/10 bg-ink/5 px-2 py-1.5 last:border-b-0 hover:bg-ink/10 focus-within:bg-indigo-500/10"
              >
                <div className="grid grid-cols-1 items-center gap-1 @sm:grid-cols-[minmax(0,1fr)_auto] @sm:gap-2">
                  <div className="flex min-w-0 items-start gap-1.5">
                    <div className="flex w-8 shrink-0 flex-col items-center font-mono text-[11px] tabular-nums text-fg-55">
                      <span>#{index + 1}</span>
                      {canEditOrder && (
                        <IconButton
                          {...drag.handleProps(entry.key)}
                          label={`拖动第 ${index + 1} 条规则排序`}
                          title="拖动排序，或按上下方向键移动"
                          variant="ghost"
                          className="h-6 w-7 cursor-grab rounded-md text-fg-45 hover:text-indigo-300 active:cursor-grabbing"
                          onKeyDown={(event) => {
                            if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
                            event.preventDefault();
                            moveRule(entry.key, event.key === "ArrowUp" ? "up" : "down");
                          }}
                        >
                          <GripVertical className="h-4 w-4" />
                        </IconButton>
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="min-w-0 max-w-full break-words text-xs font-medium leading-5 text-fg">{entry.summary}</span>
                        {shouldShowSourceLabel && (
                          <Badge variant="outline" className="max-w-full shrink-0 break-all border-ink/10 bg-ink/5 text-fg-60">
                            {entry.sourceLabel}
                          </Badge>
                        )}
                        <Badge variant="outline" className="max-w-full shrink-0 break-all border-indigo-500/30 bg-indigo-500/10 text-indigo-200">
                          {displayTarget}
                        </Badge>
                        {entry.noResolve && (
                          <Badge variant="outline" className="shrink-0 border-amber-500/30 bg-amber-500/10 text-amber-200">
                            no-resolve
                          </Badge>
                        )}
                      </div>

                      <div className="rule-management-entry-detail font-mono text-[11px] break-all text-fg-45" title={entry.text}>
                        {displayDetail}
                      </div>
                    </div>
                  </div>

                  <div className="flex min-h-8 shrink-0 flex-wrap items-center justify-end gap-1 @sm:flex-nowrap">
                    <LocateButton kind="规则" id={entry.key} to="preview" label={`第 ${index + 1} 条规则`} />
                    {entry.kind === "custom-rule" && (
                      <IconButton
                        label={`编辑自定义规则 ${entry.summary}`}
                        variant="ghost"
                        className="h-8 w-8 rounded-lg text-fg-60 hover:text-indigo-300"
                        onClick={() => setEditingKey(entry.key)}
                      >
                        <Pencil className="h-4 w-4" />
                      </IconButton>
                    )}
                    {providerId && (
                      <RuleSetPreviewButton id={providerId} provider={preview?.ruleProviders?.[providerId]} custom={entry.kind === "custom-rule-set"} />
                    )}
                    <IconButton
                      label={`在 YAML 中定位第 ${index + 1} 条规则`}
                      title={canLocate ? "定位到 YAML" : "需要有效的 YAML 预览"}
                      variant="ghost"
                      disabled={!canLocate}
                      onClick={() => onLocateRule(index)}
                      className="mr-auto h-8 w-7 gap-1 rounded-lg text-[11px] text-fg-60 hover:text-indigo-300 @lg:w-auto @lg:px-2"
                    >
                      <FileCode2 className="h-4 w-4" />
                      <span className="hidden @lg:inline">YAML</span>
                    </IconButton>
                    <IconButton
                      label={match ? "MATCH 固定在最后" : `${locked ? "解锁" : "锁定"}第 ${index + 1} 条规则的位置`}
                      variant="ghost"
                      aria-pressed={locked}
                      disabled={match || (!canEditOrder && !locked)}
                      onClick={() => toggleRuleLock(entry.key)}
                      className={locked
                        ? "h-8 w-7 rounded-lg text-amber-400 disabled:opacity-80"
                        : "h-8 w-7 rounded-lg text-fg-45 hover:text-amber-400 disabled:opacity-30"}
                    >
                      {locked ? <Lock className="h-3.5 w-3.5" /> : <LockOpen className="h-3.5 w-3.5" />}
                    </IconButton>
                    <Input
                      value={
                        Object.prototype.hasOwnProperty.call(orderDrafts, entry.key)
                          ? orderDrafts[entry.key]
                          : String(absoluteOrder)
                      }
                      onChange={(e) => {
                        if (!canEditOrder) return;
                        setOrderDrafts((prev) => ({ ...prev, [entry.key]: e.target.value }));
                      }}
                      onBlur={() => { if (canEditOrder) finishOrder(entry.key); }}
                      onKeyDown={(e) => {
                        if (!canEditOrder) return;
                        if (e.key === "Escape" || e.key === "Enter") finishOrder(entry.key, e.key === "Escape");
                      }}
                      inputMode="numeric"
                      aria-label={`${entry.summary} 的${allRulesMode || !canEditOrder ? "全局序号" : "自定义顺序"}`}
                      title={allRulesMode || !canEditOrder ? "全局序号（1=最前）" : "自定义规则顺序（1=最前）"}
                      disabled={!canEditOrder}
                      className="h-8 w-10 shrink-0 rounded-lg border-ink/10 bg-ink/10 px-1 text-center text-xs disabled:cursor-not-allowed disabled:opacity-50 @sm:w-12"
                    />
                    <div className="flex @sm:flex-col">
                      <IconButton
                        label="上移规则"
                        variant="ghost"
                        onClick={() => moveRule(entry.key, "up")}
                        disabled={!canMoveUp}
                        className="h-8 w-6 rounded-md text-fg-60 hover:text-emerald-300 disabled:opacity-30 @sm:h-6"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </IconButton>
                      <IconButton
                        label="下移规则"
                        variant="ghost"
                        onClick={() => moveRule(entry.key, "down")}
                        disabled={!canMoveDown}
                        className="h-8 w-6 rounded-md text-fg-60 hover:text-emerald-300 disabled:opacity-30 @sm:h-6"
                      >
                        <ArrowDown className="h-3 w-3" />
                      </IconButton>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
