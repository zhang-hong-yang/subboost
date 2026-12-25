import type { SubBoostTemplateConfig } from "@subboost/core/types/template-config";
import { confirmDialog } from "@subboost/ui/components/ui/confirm-dialog";

export function confirmTemplateApply(name: string, config?: SubBoostTemplateConfig) {
  const changes = config
    ? `将替换代理组、规则、基础与 DNS、中转和健康检查设置。模板含 ${config.customProxyGroups?.length ?? 0} 个自定义组、${config.customRuleSets?.length ?? 0} 个自定义规则集和 ${config.customRules?.length ?? 0} 条手动规则。`
    : "将切换启用的预设组，清空自定义规则集、手动规则、预设规则修改、规则排序和锁定。自定义代理组及 DNS 设置会保留。";
  return confirmDialog({
    title: `使用「${name}」？`,
    description: `${changes}\n\n保留当前节点和订阅源。只修改编辑器草稿，已保存的订阅不会自动更新。`,
    variant: "warning",
    confirmText: "应用到草稿",
  });
}
