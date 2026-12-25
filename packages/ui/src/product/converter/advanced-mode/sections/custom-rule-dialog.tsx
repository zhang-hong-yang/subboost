"use client";

import { getCustomRuleOrderKey } from "@subboost/core/rules/custom-rule-utils";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@subboost/ui/components/ui/dialog";
import { useConfigStore } from "@subboost/ui/store/config-store";
import { ProxyGroupsCustomRules } from "./proxy-groups-custom-rules";

export function CustomRuleDialog({ ruleKey, onClose }: { ruleKey: string; onClose: () => void }) {
  const rule = useConfigStore((state) => state.customRules.find((item) => getCustomRuleOrderKey(item.id) === ruleKey));
  if (!rule) return null;
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="w-[calc(100vw-2rem)] sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>编辑自定义规则</DialogTitle>
          <DialogDescription>修改会同步到代理组和 YAML。编辑完成后，请在主页面保存订阅。</DialogDescription>
        </DialogHeader>
        <ProxyGroupsCustomRules editRule={rule} onClose={onClose} />
      </DialogContent>
    </Dialog>
  );
}
