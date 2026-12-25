"use client";

import { useMemo, useState, type ComponentProps } from "react";
import { Button } from "@subboost/ui/components/ui/button";
import {
  Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@subboost/ui/components/ui/dialog";
import { Input } from "@subboost/ui/components/ui/input";
import { useUnappliedInputGuard } from "@subboost/ui/store/ui-store";
import { ProxyGroupAdvancedPanel } from "./proxy-group-advanced-panel";

type Props = Omit<ComponentProps<typeof ProxyGroupAdvancedPanel>, "query">;

function MemberForm({ target, advanced, onChange, close }: Props & { close: () => void }) {
  const [patch, setPatch] = useState<Props["advanced"] | null>(null);
  const [query, setQuery] = useState("");
  const draft = useMemo(() => ({ ...advanced, ...patch }), [advanced, patch]);
  useUnappliedInputGuard(Boolean(patch));
  return (
    <>
      <DialogHeader className="pr-6">
        <DialogTitle className="break-words">{target.name} · 编辑成员</DialogTitle>
        <DialogDescription>拖动或按 ↑ ↓ 调整成员顺序。应用后请保存订阅。</DialogDescription>
      </DialogHeader>
      <DialogBody className="space-y-3 overscroll-contain">
        <Input type="search" aria-label="搜索成员" placeholder="搜索节点或代理组名称"
          value={query} onChange={(event) => setQuery(event.target.value)} className="h-9 text-sm" />
        <ProxyGroupAdvancedPanel target={target} advanced={draft} query={query.trim().toLowerCase()}
          onChange={(edit) => setPatch((current) => ({ ...current, ...edit }))} />
      </DialogBody>
      <DialogFooter className="flex-row items-center gap-2">
        <p className="mr-auto text-xs text-fg-60">{query.trim() ? "批量操作只影响搜索结果" : "移除成员会保留原节点和代理组"}</p>
        <Button type="button" variant="outline" size="sm" onClick={close}>取消</Button>
        <Button type="button" size="sm" disabled={!patch} onClick={() => { if (patch) onChange(patch); close(); }}>应用</Button>
      </DialogFooter>
    </>
  );
}

export function ProxyGroupMemberEditor(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm" className="pointer-events-auto h-7 px-2 text-xs"
          title="编辑成员与节点筛选条件" aria-label={`编辑 ${props.target.name} 成员`}>成员</Button>
      </DialogTrigger>
      <DialogContent className="flex flex-col gap-3 overflow-hidden sm:max-w-4xl">
        <MemberForm {...props} close={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}
