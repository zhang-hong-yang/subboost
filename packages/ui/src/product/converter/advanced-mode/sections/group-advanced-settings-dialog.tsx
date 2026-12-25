"use client";

import * as React from "react";
import { Button } from "@subboost/ui/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@subboost/ui/components/ui/dialog";
import { FormField } from "@subboost/ui/components/ui/form-field";
import { Input } from "@subboost/ui/components/ui/input";
import { SwitchField } from "@subboost/ui/components/ui/switch-field";
import { useConfigStore } from "@subboost/ui/store/config-store";
import {
  DEFAULT_LOAD_BALANCE_STRATEGY,
  type GroupListenerBinding,
  type GroupListenerTarget,
  type HealthCheckOptions,
  type LoadBalanceStrategy,
  type ProxyGroupGroupType,
} from "@subboost/core/types/config";
import { ProxyGroupTypeMenu } from "./proxy-group-type-menu";
import { createHealthDraft, HealthCheckFields, parseHealthDraft } from "./health-check-fields";
import { useUnappliedInputGuard } from "@subboost/ui/store/ui-store";
import {
  validateGroupListenerPort,
  type GroupListenerConflictState,
} from "./group-listener-settings";

export interface GroupAdvancedSettingsValue extends HealthCheckOptions {
  groupType: ProxyGroupGroupType;
  strategy?: LoadBalanceStrategy;
  listener: { port: number; enabled: boolean; allowLan: boolean } | null;
}

interface GroupAdvancedSettingsDialogProps {
  healthOptions?: HealthCheckOptions;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groupName: string;
  groupType: ProxyGroupGroupType;
  strategy?: LoadBalanceStrategy;
  listenerTarget: GroupListenerTarget;
  listenerBinding?: GroupListenerBinding;
  conflictState: GroupListenerConflictState;
  onSave: (value: GroupAdvancedSettingsValue) => void;
}

/**
 * 策略组统一高级设置弹窗：组类型、健康检查、负载均衡策略（仅 load-balance）、监听端口。
 * 保存/取消语义：所有修改保存前只存在于本地 state，取消不落任何变更。
 */
export function GroupAdvancedSettingsDialog({
  open,
  onOpenChange,
  groupName,
  groupType,
  strategy,
  healthOptions,
  listenerTarget,
  listenerBinding,
  conflictState,
  onSave,
}: GroupAdvancedSettingsDialogProps) {
  // The draft is rebuilt on every open, so an open dialog may hold edits not yet applied.
  useUnappliedInputGuard(open);
  const [draftType, setDraftType] = React.useState<ProxyGroupGroupType>(groupType);
  const [draftStrategy, setDraftStrategy] = React.useState<LoadBalanceStrategy>(
    strategy ?? DEFAULT_LOAD_BALANCE_STRATEGY
  );
  const [listenerOn, setListenerOn] = React.useState(false);
  const [portInput, setPortInput] = React.useState("");
  const [allowLan, setAllowLan] = React.useState(false);
  const [healthDraft, setHealthDraft] = React.useState(() => createHealthDraft(healthOptions ?? {}));
  const sharedHealthChecks = useConfigStore((state) => state.sharedHealthChecks);
  const [draftSharedHealthChecks, setDraftSharedHealthChecks] = React.useState(sharedHealthChecks);

  // 每次打开时从当前配置重建草稿，丢弃上次未保存的修改
  React.useEffect(() => {
    if (!open) return;
    setDraftType(groupType);
    setHealthDraft(createHealthDraft(healthOptions ?? {}));
    setDraftSharedHealthChecks(sharedHealthChecks);
    setDraftStrategy(strategy ?? DEFAULT_LOAD_BALANCE_STRATEGY);
    setListenerOn(Boolean(listenerBinding && listenerBinding.enabled !== false));
    setPortInput(listenerBinding ? String(listenerBinding.port) : "");
    setAllowLan(listenerBinding?.allowLan === true);
  }, [open, groupType, strategy, healthOptions, listenerBinding, sharedHealthChecks]);

  // 开关关闭=暂停（保留配置不生成），端口只需格式合法、无需无冲突（与生成器一致）
  const portCheck = React.useMemo(
    () => validateGroupListenerPort(portInput, conflictState, listenerTarget, { checkConflict: listenerOn }),
    [portInput, conflictState, listenerTarget, listenerOn]
  );
  // 仅当监听开启，或关闭但保留了端口值时才需要端口合法（允许清空端口来彻底移除配置）
  const portRequired = listenerOn || portInput.trim() !== "";
  const portError = portRequired ? portCheck.error : null;
  const usesHealthChecks = draftType === "url-test" || draftType === "fallback" || draftType === "load-balance";
  const health = parseHealthDraft(healthDraft, draftType);
  const canSave = !portError && (!usesHealthChecks || health.valid);

  const handleSave = () => {
    if (!canSave) return;
    onSave({
      groupType: draftType,
      ...(health.valid ? health.value : {}),
      ...(draftType === "load-balance" ? { strategy: draftStrategy } : {}),
      listener: portRequired && portCheck.port !== null
        ? { port: portCheck.port, enabled: listenerOn, allowLan }
        : null,
    });
    if (draftType === "url-test") useConfigStore.getState().setSharedHealthChecks(draftSharedHealthChecks);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex flex-col overflow-hidden w-[calc(100vw-2rem)] sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="break-words pr-6 text-fg">{groupName} · 高级设置</DialogTitle>
        </DialogHeader>

        <DialogBody className="space-y-5 overscroll-contain">
          <FormField label="代理组类型">
            <ProxyGroupTypeMenu
              value={draftType}
              strategy={draftStrategy}
              showStrategyLabel
              onChange={(next) => {
                setDraftType(next.groupType);
                if (next.strategy) setDraftStrategy(next.strategy);
              }}
            />
          </FormField>

          {usesHealthChecks && (
            <div className="space-y-3 rounded-xl border border-ink/10 bg-ink/[0.025] p-3">
              <HealthCheckFields
                draft={healthDraft}
                onChange={setHealthDraft}
                groupType={draftType}
                isDialer={listenerTarget.kind === "dialer"}
              />
              {draftType === "url-test" && (
                <SwitchField
                  label="共享健康检查"
                  description="对整个订阅生效。设为「始终定时检测」且成员、顺序和检测参数相同的自动测速组可共用检测结果。"
                  checked={draftSharedHealthChecks}
                  onCheckedChange={setDraftSharedHealthChecks}
                  appearance="plain"
                  density="compact"
                />
              )}
            </div>
          )}

          <div className="space-y-3 rounded-xl border border-ink/10 bg-ink/[0.025] p-3">
            <SwitchField
              label="监听端口"
              appearance="plain"
              description="为该策略组打开一个 mixed 入站端口，流量固定走此组"
              checked={listenerOn}
              onCheckedChange={setListenerOn}
              density="compact"
            />

            {(listenerOn || portInput.trim() !== "") && (
              <div className="space-y-3">
                <FormField label="端口" error={portError}>
                  <Input
                    value={portInput}
                    inputMode="numeric"
                    placeholder="例如 7891"
                    className="h-8 border-ink/10 bg-ink/5 text-xs"
                    onChange={(event) => setPortInput(event.target.value)}
                  />
                </FormField>

                <SwitchField
                  label="允许其他设备访问"
                  checked={allowLan}
                  onCheckedChange={setAllowLan}
                  density="compact"
                />
                {allowLan && (
                  <div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-2 text-[10px] leading-relaxed text-amber-200">
                    开启后监听 0.0.0.0，如果你的端口能从公网访问，任何人都可以使用你的节点。
                  </div>
                )}
              </div>
            )}
          </div>
        </DialogBody>

        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 px-3 text-xs text-fg-65 hover:text-fg"
            onClick={() => onOpenChange(false)}
          >
            取消
          </Button>
          <Button
            type="button"
            size="sm"
            className="h-8 px-3 text-xs"
            disabled={!canSave}
            onClick={handleSave}
          >
            保存
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
