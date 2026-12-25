"use client";

import { useState } from "react";
import { DEFAULT_SUBBOOST_CONFIG } from "@subboost/core/config/defaults";
import { Button } from "@subboost/ui/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@subboost/ui/components/ui/dialog";
import { useConfigStore } from "@subboost/ui/store/config-store";
import { useUnappliedInputGuard } from "@subboost/ui/store/ui-store";
import { createHealthDraft, HealthCheckFields, parseHealthDraft } from "./health-check-fields";

function GlobalHealthForm({ close }: { close: () => void }) {
  const [draft, setDraft] = useState(() => createHealthDraft(useConfigStore.getState()));
  useUnappliedInputGuard(true);
  const { value, valid } = parseHealthDraft(draft);
  const apply = () => {
    if (!valid) return;
    useConfigStore.getState().setHealthCheckOptions({
      ...value,
      testUrl: value.testUrl ?? DEFAULT_SUBBOOST_CONFIG.testUrl,
      testInterval: value.testInterval ?? DEFAULT_SUBBOOST_CONFIG.testInterval,
    });
    close();
  };

  return (
    <>
      <DialogHeader className="pr-6">
        <DialogTitle>全局健康检查</DialogTitle>
        <DialogDescription>
          仅影响当前订阅。自动测速、故障切换和负载均衡组共用这些设置，组内单独设置的参数优先。留空恢复默认值。
        </DialogDescription>
      </DialogHeader>
      <DialogBody className="overscroll-contain">
        <HealthCheckFields draft={draft} onChange={setDraft} />
      </DialogBody>
      <DialogFooter className="flex-row flex-wrap items-center gap-2">
        <Button type="button" variant="ghost" size="sm" className="mr-auto" onClick={() => setDraft(createHealthDraft(DEFAULT_SUBBOOST_CONFIG))}>恢复默认</Button>
        <Button type="button" variant="outline" size="sm" onClick={close}>取消</Button>
        <Button type="button" size="sm" disabled={!valid} onClick={apply}>应用</Button>
      </DialogFooter>
    </>
  );
}

export function GlobalHealthSettings() {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm" className="h-7 px-2 text-xs">全局健康检查</Button>
      </DialogTrigger>
      <DialogContent className="flex flex-col overflow-hidden">
        <GlobalHealthForm close={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}
