"use client";

import * as React from "react";
import { ProxyGroupsCustomRules } from "./proxy-groups-custom-rules";
import { ProxyGroupsRulesLibrary } from "./proxy-groups-rules-library";

export function ProxyGroupsCustomRoutingRules() {
  return (
    <div className="space-y-1">
      <div className="flex min-h-7 flex-wrap items-center gap-x-2 gap-y-1">
        <h3 className="text-xs font-medium text-fg-80">添加分流规则</h3>
        <p className="text-[11px] text-fg-60">两种方式添加的规则都在「规则」中调整匹配顺序。</p>
      </div>
      <div className="overflow-hidden rounded-lg border border-ink/10 bg-ink/[0.03]">
        <div className="p-2">
          <ProxyGroupsRulesLibrary />
        </div>
        <div className="border-t border-ink/10" />
        <div className="p-2">
          <ProxyGroupsCustomRules />
        </div>
      </div>
    </div>
  );
}
