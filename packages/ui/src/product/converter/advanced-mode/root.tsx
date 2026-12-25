"use client";

import { Globe, Layers, Link, List, ListOrdered, Server } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@subboost/ui/components/ui/tabs";
import { DialerProxyGroupsSection } from "./sections/dialer-proxy-groups-section";
import { DnsSection } from "./sections/dns-section";
import { InputSection } from "./sections/input-section";
import { NodeManagementSection } from "./sections/node-management-section";
import { ProxyGroupsSection } from "./sections/proxy-groups-section";
import { RulesManagementSection } from "./sections/rules-management-section";

export function AdvancedMode({ section, activeSectionRef, onLocateRule, onSectionChange, selectedNode, onSelectNode }: {
  section?: string;
  activeSectionRef?: React.Ref<HTMLButtonElement>;
  onLocateRule: (index: number) => void;
  onSectionChange?: (section: string) => void;
  selectedNode?: string;
  onSelectNode?: (name: string, view?: "yaml") => void;
}) {
  const sections = [
    { id: "input", label: "导入", icon: Server, content: <InputSection /> },
    { id: "nodes", label: "节点", icon: List, content: <NodeManagementSection selectedNode={selectedNode} onSelectNode={onSelectNode} /> },
    { id: "chain", label: "中转", icon: Link, content: <DialerProxyGroupsSection /> },
    { id: "proxy", label: "代理组", icon: Layers, content: <ProxyGroupsSection /> },
    { id: "rules", label: "规则", icon: ListOrdered, content: <RulesManagementSection onLocateRule={onLocateRule} /> },
    { id: "dns", label: "基础与 DNS", icon: Globe, content: <DnsSection /> },
  ];

  return (
    <Tabs value={section} defaultValue="input" onValueChange={onSectionChange} className="@container flex h-full min-w-0 flex-col">
      <TabsList
        aria-label="高级配置"
        className="grid h-auto shrink-0 grid-cols-[1fr_1fr_1fr_1.3fr_1fr_1fr] gap-0.5 rounded-lg p-1 @xs:grid-cols-[repeat(5,1fr)_1.55fr]"
      >
        {sections.map(({ id, label, icon: Icon }) => (
          <TabsTrigger
            key={id}
            ref={id === section ? activeSectionRef : undefined}
            value={id}
            aria-label={label}
            className="gap-1 rounded-md px-0 py-2 text-xs text-fg-65 hover:text-fg data-[state=active]:text-indigo-300"
          >
            <Icon className="hidden h-3.5 w-3.5 @md:block" />
            {id === "dns" ? <span><span className="hidden @xs:inline">基础与 </span>DNS</span> : label}
          </TabsTrigger>
        ))}
      </TabsList>
      {/* 保留每个模块的草稿与滚动位置。 */}
      {sections.map(({ id, content }) => (
        <TabsContent
          key={id}
          value={id}
          forceMount
          className="flex min-h-0 max-h-[65dvh] flex-col overflow-y-auto overscroll-y-contain px-1 pb-1 custom-scrollbar data-[state=inactive]:hidden lg:max-h-none lg:flex-1"
        >
          {content}
        </TabsContent>
      ))}
    </Tabs>
  );
}
