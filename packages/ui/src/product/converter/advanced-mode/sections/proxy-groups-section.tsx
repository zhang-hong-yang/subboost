"use client";

import { Fragment, useState } from "react";
import { GroupRuleOrderProvider } from "../../group-rule-order-provider";
import { RevealRow } from "../../row-locator";
import { Layers, Search } from "lucide-react";
import { Badge } from "@subboost/ui/components/ui/badge";
import { Input } from "@subboost/ui/components/ui/input";
import { PROXY_GROUP_MODULES } from "@subboost/core/generator/proxy-groups";
import { resolveProxyGroupModuleName } from "@subboost/core/proxy-group-name";
import { useConfigStore } from "@subboost/ui/store/config-store";
import { SectionHeader } from "../section-header";
import { ProxyGroupsCategories } from "./proxy-groups-categories";
import { GlobalHealthSettings } from "./global-health-settings";

export function ProxyGroupsSection() {
  const { enabledProxyGroups, hiddenProxyGroups, proxyGroupNameOverrides, customProxyGroups, dialerProxyGroups = [], generatedYaml } = useConfigStore();
  const RuleOrderProvider = generatedYaml ? GroupRuleOrderProvider : Fragment;
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const hiddenIds = new Set(hiddenProxyGroups);
  const modules = PROXY_GROUP_MODULES.filter((module) => !hiddenIds.has(module.id));
  const enabledCount = enabledProxyGroups.filter((id) => !hiddenIds.has(id)).length;
  const matchingNames = query ? new Set([
    ...modules.map((module) => resolveProxyGroupModuleName(module, proxyGroupNameOverrides[module.id])),
    ...customProxyGroups.map((group) => group.name),
    ...dialerProxyGroups.filter((group) => group && group.enabled !== false && typeof group.name === "string").map((group) => group.name),
  ].filter((name) => name.toLowerCase().includes(query))) : undefined;

  return (
    <div>
      <RevealRow side="editor" onReveal={({ group }) => {
        if (group && matchingNames && !matchingNames.has(group)) setSearch("");
      }} />
      <SectionHeader
        icon={Layers}
        title="分流代理组"
        badge={
          <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
            <Badge variant="outline" className="border-blue-500/50 bg-blue-500/10 text-blue-300">
              预设 {enabledCount}/{modules.length} · 自定义 {customProxyGroups.length}
            </Badge>
            <GlobalHealthSettings />
          </div>
        }
      />

      <div className="mt-2 space-y-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-50" />
          <Input
            type="search"
            aria-label="搜索代理组"
            placeholder="按名称查找预设或自定义代理组"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="h-9 rounded-lg pl-8 text-xs"
          />
        </div>
        {matchingNames?.size === 0 && (
          <p role="status" className="py-6 text-center text-xs text-fg-60">没有匹配的代理组</p>
        )}
        <RuleOrderProvider>
          <ProxyGroupsCategories matchingNames={matchingNames} />
        </RuleOrderProvider>
      </div>
    </div>
  );
}
