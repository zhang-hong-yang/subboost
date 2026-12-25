"use client";

import * as React from "react";
import Link from "next/link";
import {
  Download,
  AlertTriangle,
  Ellipsis,
  ExternalLink,
  Eye,
  FileJson,
  Loader2,
  RefreshCw,
  Save,
  Settings2,
  Upload,
  X,
  Zap,
} from "lucide-react";
import { Button } from "@subboost/ui/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@subboost/ui/components/ui/card";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@subboost/ui/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@subboost/ui/components/ui/tabs";
import { QuickMode } from "@subboost/ui/product/converter/quick-mode";
import { AdvancedMode } from "@subboost/ui/product/converter/advanced-mode";
import { RowLocator, type RowTarget } from "@subboost/ui/product/converter/row-locator";
import { ProjectDialog } from "./project-dialog";
import { DraftStatus, UnsavedPrompt } from "@subboost/ui/product/home/unsaved-prompt";
import { VisualGraph } from "@subboost/ui/product/preview/visual-graph";
import { NodeOutputPreview } from "@subboost/ui/product/preview/node-output-preview";
import { DnsPreview } from "@subboost/ui/product/preview/dns-preview";
import { RulePriorityPreview } from "@subboost/ui/product/preview/rule-priority-preview";
import { YamlHighlight, type YamlRuleFocus } from "@subboost/ui/product/preview/diff-highlight";
import { SubscriptionLinkDialog } from "@subboost/ui/product/home/subscription-link-dialog";
import { artisticTabsIconClassName, artisticTabsListClassName, artisticTabsTriggerClassName } from "@subboost/ui/components/ui/artistic-nav";
import { useProductInteractionAdapter, type ProductMode } from "@subboost/ui/product/interactions";
import { cn } from "@subboost/ui/lib/utils";
import type { User } from "@subboost/ui/store/user-store";
import type { AutoUpdateIntervalPolicy } from "@subboost/core/subscription/auto-update-interval";

type EditingSubscription = {
  id: string;
  token: string;
  name: string;
  autoUpdateInterval: number | null;
  smartNodeMatchingEnabled: boolean;
};

type SubscriptionLinkState = {
  subscriptionDialog: boolean;
  setSubscriptionDialog: (open: boolean) => void;
  subscriptionName: string;
  setSubscriptionName: (value: string) => void;
  subscriptionUrl: string;
  autoUpdateEnabled: boolean;
  setAutoUpdateEnabled: (value: boolean) => void;
  autoUpdateHours: number;
  setAutoUpdateHours: (value: number) => void;
  autoUpdatePolicy: AutoUpdateIntervalPolicy;
  smartNodeMatchingEnabled: boolean;
  setSmartNodeMatchingEnabled: (value: boolean) => void;
  isCreatingSubscription: boolean;
  copied: boolean;
  saveRequirementDialog: boolean;
  setSaveRequirementDialog: (open: boolean) => void;
  isEditingExistingSubscription: boolean;
  handleGenerateSubscription: (mode: ProductMode) => void;
  handleAcceptSaveRequirement: () => void;
  handleCreateSubscription: () => void;
  handleCopyUrl: () => void;
};

type Props = {
  showAiColumn: boolean;
  user: User | null;
  authChecked: boolean;

  editingSubscription: EditingSubscription | null;
  isLoadingEditingSubscription: boolean;
  editSubscriptionId: string | null;

  generatedYaml: string;
  generatedYamlError: string | null;
  configLoading: boolean;
  firstImport: boolean;
  canGenerate: boolean;

  handleGenerate: (mode: ProductMode) => void;
  handleDownload: (mode: ProductMode) => void;

  subscription: SubscriptionLinkState;
  noticeSlot?: React.ReactNode;
  renderAnnouncement?: (context: {
    placement: "home" | "advanced";
    authChecked: boolean;
    user: User | null;
  }) => React.ReactNode;
  saveRequirementSlot?: React.ReactNode;
  templateUploadHref?: string | null;
  onTemplateUploadOpen?: () => void;
};

const DESKTOP_PANEL_MIN_HEIGHT_CLASS = "lg:min-h-[26rem]";
const DESKTOP_PANEL_CONTENT_MIN_HEIGHT_CLASS = "lg:min-h-[18rem]";

const PREVIEWS = {
  input: { title: "配置总览", focus: "overview" },
  nodes: { title: "节点输出顺序", focus: "proxies" },
  chain: { title: "中转路径", focus: "chain" },
  proxy: { title: "代理组显示顺序", focus: "proxy-groups" },
  rules: { title: "规则匹配顺序", focus: "rules" },
  dns: { title: "基础与 DNS", focus: "dns" },
} as const;

type PreviewState = {
  tab: string;
  section?: keyof typeof PREVIEWS;
  focus?: YamlRuleFocus;
  target?: RowTarget;
  node?: string;
  nodeRequest?: number;
};

export function HomeLayout({
  showAiColumn,
  user,
  authChecked,
  editingSubscription,
  isLoadingEditingSubscription,
  editSubscriptionId,
  generatedYaml,
  generatedYamlError,
  configLoading,
  firstImport,
  canGenerate,
  handleGenerate,
  handleDownload,
  subscription,
  noticeSlot,
  renderAnnouncement,
  saveRequirementSlot,
  templateUploadHref = "/templates?upload=1",
  onTemplateUploadOpen,
}: Props) {
  const [configTab, setConfigTab] = React.useState<"quick" | "advanced">(editSubscriptionId ? "advanced" : "quick");
  const [preview, setPreview] = React.useState<PreviewState>({ tab: "visual" });
  const [projectOpen, setProjectOpen] = React.useState(false);
  const moreButton = React.useRef<HTMLButtonElement>(null);
  const activeSection = React.useRef<HTMLButtonElement>(null);
  const interactions = useProductInteractionAdapter();
  const section = preview.section ?? "input";
  const { title, focus } = PREVIEWS[section];
  const showGroups = section === "proxy";
  const showRules = section === "rules";
  const editable = preview.tab === "visual" && !generatedYamlError && (showGroups || showRules);
  const locator = generatedYaml && !generatedYamlError && (showGroups || showRules) ? {
    target: preview.target,
    locate: (target: RowTarget) => setPreview({
      tab: "visual", section: target.kind === "规则" ? "rules" : "proxy", node: preview.node, target,
    }),
  } : null;
  const handleSectionChange = (section: string) => {
    setPreview(({ tab, node }) => ({ tab, node, section: section as keyof typeof PREVIEWS }));
  };
  const selectNode = React.useCallback((node: string, view?: "yaml") => {
    setPreview((current) => ({
      ...current, node: node || undefined, tab: view ?? current.tab,
      nodeRequest: view === "yaml" ? (current.nodeRequest ?? 0) + 1 : undefined,
    }));
  }, []);

  const locateRule = (index: number) => {
    // 生成器将 rules 放在最后，每条规则独占一行。保留原文以便调序后继续定位。
    const lines = generatedYaml.split("\n");
    const start = lines.lastIndexOf("rules:");
    const line = lines[start + 1 + index];
    if (start >= 0 && line) setPreview({ tab: "yaml", section: "rules", node: preview.node, focus: { index, line } });
  };

  React.useEffect(() => {
    setPreview(({ tab }) => ({ tab }));
    if (!editSubscriptionId) return;
    setConfigTab("advanced");
  }, [editSubscriptionId]);

  const handleConfigTabChange = React.useCallback((value: string) => {
    const nextMode: ProductMode = value === "advanced" ? "advanced" : "quick";
    setConfigTab(nextMode);
    setPreview(({ tab }) => ({ tab }));
    interactions.modeChanged?.({ mode: nextMode });
  }, [interactions]);

  const goTo = (next: keyof typeof PREVIEWS, label: string) => (
    <Button type="button" size="sm" variant="link" className="h-7 rounded-md bg-indigo-500/10 px-2"
      onClick={() => {
        if (configTab === "quick") handleConfigTabChange("advanced");
        handleSectionChange(next);
        requestAnimationFrame(() => activeSection.current?.focus());
      }}>
      {label}
    </Button>
  );

  function renderVisualPreview() {
    if (generatedYamlError) return (
      <div role="alert" className="flex flex-wrap items-center justify-center gap-2 p-5 text-sm">
        基础与 DNS 配置有错误，请修正后再预览。
        {section !== "dns" && goTo("dns", "去基础与 DNS")}
      </div>
    );
    if (section === "nodes") return <NodeOutputPreview yaml={generatedYaml} selectedNode={preview.node} onSelectNode={selectNode} />;
    if (section === "dns") return <DnsPreview yaml={generatedYaml} />;
    if (section === "input" || section === "chain") return <VisualGraph key={section} chainOnly={section === "chain"} />;
    // 组与规则之间来回核对时保留已展开的组。
    return (
      <>
        <div hidden={showRules} className="h-full"><VisualGraph groupsOnly /></div>
        {showRules && <RulePriorityPreview />}
      </>
    );
  }

  const handleTemplateUploadOpen = React.useCallback(() => {
    onTemplateUploadOpen?.();
    interactions.templateUploadOpened?.({ entry: "home" });
  }, [interactions, onTemplateUploadOpen]);
  const generateDisabled = configLoading || isLoadingEditingSubscription || !canGenerate;
  const download = {
    disabled: !generatedYaml || Boolean(generatedYamlError),
    onClick: () => handleDownload(configTab),
    children: <><Download />下载 YAML</>,
  };
  const templateUpload = user && templateUploadHref
    ? { href: templateUploadHref, onOpen: handleTemplateUploadOpen }
    : null;

  return (
    <div className="w-full max-w-[clamp(1200px,95vw,2400px)] mx-auto px-4 sm:px-6 lg:px-8 xl:px-12 py-3 lg:py-5 [@media(max-height:1000px)]:py-3 min-h-[calc(100vh-64px)] flex flex-col">
      {renderAnnouncement?.({
        placement: configTab === "advanced" ? "advanced" : "home",
        authChecked,
        user,
      })}

      {noticeSlot}

      <div role="group" aria-label="配置操作"
        className="mb-3 flex shrink-0 items-center justify-between gap-2 max-lg:sticky max-lg:top-16 max-lg:z-30 max-lg:-mx-4 max-lg:bg-page max-lg:px-4 max-lg:py-2 max-lg:border-b max-lg:border-ink/10">
        <div className="flex min-w-0 items-center gap-2 md:gap-3">
          {subscription.isEditingExistingSubscription && (
            <>
              <Button
                variant="ghost"
                className="-ml-2 h-9 px-2 max-md:text-xs"
                aria-label="取消编辑"
                // A full reload discards the mounted editor before starting a new subscription.
                // eslint-disable-next-line @next/next/no-location-assign-relative-destination
                onClick={() => (window.location.href = "/?newSubscription=1")}
              >
                <X className="max-md:hidden" /><span>取消<span className="max-md:hidden">编辑</span></span>
              </Button>
              <span className="h-4 border-l border-ink/15" />
            </>
          )}
          <h1 className="truncate font-semibold text-fg md:text-lg" title={editingSubscription?.name}>
            {isLoadingEditingSubscription && editSubscriptionId ? "加载订阅中…" : editingSubscription?.name ?? "新建订阅"}
          </h1>
          {editingSubscription && !isLoadingEditingSubscription && <DraftStatus />}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button ref={moreButton} variant="ghost" aria-label="更多" className="h-9 px-3 max-md:w-9 max-md:px-0 max-md:bg-ink/5">
                <Ellipsis /><span className="max-md:hidden">更多</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-40 [&_[role=menuitem]]:gap-2 [&_svg]:size-4 max-md:[&_[role=menuitem]]:py-3">
              {!firstImport && (
                <DropdownMenuItem disabled={generateDisabled} onSelect={() => handleGenerate(configTab)}>
                  <RefreshCw />重新生成 YAML
                </DropdownMenuItem>
              )}
              <DropdownMenuItem className="md:hidden" {...download} />
              <DropdownMenuItem disabled={configLoading || isLoadingEditingSubscription} onSelect={() => setProjectOpen(true)}>
                <FileJson />配置迁移
              </DropdownMenuItem>
              {templateUpload && (
                <DropdownMenuItem asChild>
                  <Link href={templateUpload.href} onClick={templateUpload.onOpen}>
                    <Upload />上传模板
                  </Link>
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
          <Button className="hidden h-9 px-3 md:inline-flex" variant="outline" {...download} />
          <Button
            className="h-9 bg-primary-600 px-3 text-white hover:bg-primary-700 max-md:px-2 max-md:text-xs"
            disabled={firstImport ? generateDisabled : download.disabled || !authChecked}
            onClick={() => firstImport ? handleGenerate(configTab) : subscription.handleGenerateSubscription(configTab)}
          >
            {firstImport ? (
              configLoading ? <><Loader2 className="animate-spin" />导入中…</> : <><Zap />导入并生成</>
            ) : user && subscription.isEditingExistingSubscription ? (
              <><Save />保存订阅</>
            ) : (
              <><ExternalLink />生成订阅链接</>
            )}
          </Button>
        </div>
      </div>
      {projectOpen && <ProjectDialog trigger={moreButton} close={() => setProjectOpen(false)} />}

      {/* Main Content - Three Column Layout */}
      <RowLocator.Provider value={locator}>
      <div className={`grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 lg:flex-1 ${DESKTOP_PANEL_MIN_HEIGHT_CLASS}`}>
        {/* Left Column - Configuration */}
        <div
          id="config"
          className={`${
            showAiColumn ? "lg:col-span-4 xl:col-span-4" : "lg:col-span-6 xl:col-span-6"
          } flex flex-col gap-3 min-h-0 ${DESKTOP_PANEL_MIN_HEIGHT_CLASS}`}
        >
          <Tabs
            value={configTab}
            onValueChange={handleConfigTabChange}
            className={`flex flex-col lg:flex-1 ${DESKTOP_PANEL_MIN_HEIGHT_CLASS}`}
          >
            <Card className={`w-full flex flex-col overflow-visible lg:flex-1 lg:overflow-hidden lg:overscroll-y-contain ${DESKTOP_PANEL_MIN_HEIGHT_CLASS}`}>
              <CardHeader className="pb-3 flex-shrink-0">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <CardTitle className="text-base lg:text-lg flex items-center gap-2 min-w-0">
                    <Settings2 className="h-5 w-5 text-indigo-400" />
                    <span className="shrink-0">配置生成器</span>
                  </CardTitle>
                  <TabsList className={cn(artisticTabsListClassName, "self-start")}>
                    <TabsTrigger value="quick" className={cn(artisticTabsTriggerClassName, "min-w-[7rem]")}>
                      <Zap className={artisticTabsIconClassName} />
                      快捷模式
                    </TabsTrigger>
                    <TabsTrigger value="advanced" className={cn(artisticTabsTriggerClassName, "min-w-[7rem]")}>
                      <Settings2 className={artisticTabsIconClassName} />
                      高级模式
                    </TabsTrigger>
                  </TabsList>
                </div>
              </CardHeader>
              <CardContent className={`pt-0 relative lg:flex-1 lg:overflow-clip lg:-mx-1 lg:-my-0.5 ${DESKTOP_PANEL_CONTENT_MIN_HEIGHT_CLASS}`}>
                <TabsContent
                  value="quick"
                  className="mt-0 flex flex-col data-[state=inactive]:hidden lg:absolute lg:inset-0 lg:overflow-y-auto lg:overscroll-y-contain custom-scrollbar lg:px-1 lg:py-0.5"
                >
                  <QuickMode templateUpload={templateUpload} />
                </TabsContent>
                <TabsContent
                  value="advanced"
                  className="mt-0 data-[state=inactive]:hidden lg:absolute lg:inset-0 lg:px-1 lg:py-0.5"
                >
                  <AdvancedMode key={editSubscriptionId} section={section} activeSectionRef={activeSection} onLocateRule={locateRule}
                    onSectionChange={handleSectionChange} selectedNode={preview.node} onSelectNode={selectNode} />
                </TabsContent>
              </CardContent>
            </Card>
          </Tabs>
        </div>

        {/* Middle Column - Preview */}
        <div
          id="preview"
          className={`${
            showAiColumn ? "lg:col-span-4 xl:col-span-4" : "lg:col-span-6 xl:col-span-6"
          } flex flex-col gap-3 min-h-0 ${DESKTOP_PANEL_MIN_HEIGHT_CLASS}`}
        >
          <Tabs
            value={preview.tab}
            onValueChange={(tab) => setPreview({ tab, section, node: preview.node })}
            className={`w-full flex flex-col lg:flex-1 ${DESKTOP_PANEL_MIN_HEIGHT_CLASS}`}
          >
            <Card className={`w-full flex flex-col lg:flex-1 ${DESKTOP_PANEL_MIN_HEIGHT_CLASS}`}>
              <CardHeader className="pb-3 flex-shrink-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2" aria-live="polite">
                    <CardTitle className="text-base lg:text-lg flex items-center gap-2">
                      <Eye className="h-5 w-5 text-indigo-400" />
                      {title}
                    </CardTitle>
                    <span className={cn("rounded-md px-1.5 py-0.5 text-[11px] font-medium",
                      editable ? "bg-emerald-500/10 text-emerald-300" : "bg-ink/5 text-fg-65")}>
                      {editable ? "可调序" : "只读"}
                    </span>
                  </div>
                  <TabsList className="h-8">
                    <TabsTrigger value="yaml" className="text-xs px-3 h-6">
                      YAML
                    </TabsTrigger>
                    <TabsTrigger value="visual" className="text-xs px-3 h-6">
                      可视化
                    </TabsTrigger>
                  </TabsList>
                </div>
                <div className="flex flex-wrap items-center gap-1 text-xs leading-5 text-fg-65">
                  {section !== "input" && <code className="mr-1 rounded bg-ink/5 px-1.5 py-0.5 text-fg-85">{section === "chain" ? "dialer-proxy" : focus}</code>}
                  {section === "input" && <>
                    <span className="mr-1">{configTab === "quick" ? "前往高级模式编辑" : "前往对应页编辑"}</span>
                    {goTo("nodes", "去节点")}{goTo("proxy", "去代理组")}{goTo("rules", "去规则")}
                  </>}
                  {section === "nodes" && <>
                    <span>点协议定位，点名称看详情，点文件图标查看 YAML。</span>
                    {goTo("proxy", "去代理组")}
                  </>}
                  {section === "chain" && "在「中转」中调整中转节点和落地节点。这里只显示已生成的路径。"}
                  {section === "dns" && "在「基础与 DNS」中修改端口、运行模式和解析设置。"}
                  {showGroups && <span>调整整组的显示顺序不会改变规则优先级。{editable && "展开后，拖动带 # 的规则会改变匹配顺序。"}</span>}
                  {showRules && "从上往下匹配，首条命中的规则决定流量去向。都未命中时，使用末尾的 MATCH。"}
                </div>
              </CardHeader>
              <CardContent className={`pt-0 relative lg:flex-1 lg:overflow-hidden ${DESKTOP_PANEL_CONTENT_MIN_HEIGHT_CLASS}`}>
                <TabsContent value="yaml" className="mt-0 data-[state=inactive]:hidden lg:absolute lg:inset-0">
                  <div className="h-[clamp(420px,70vh,820px)] lg:h-full rounded-xl bg-code-panel border border-code-panel-border overflow-auto overscroll-contain custom-scrollbar">
                    {/* 代码面板在浅色主题下也保持深色，内部按深色变量取色 */}
                    <div data-theme="dark" className="contents">
                    {generatedYamlError ? (
                      <div className="h-full p-4 text-sm text-rose-200">
                        <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3">
                          <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0 text-rose-300" />
                          <div>
                            <div className="font-medium text-rose-100">基础和 DNS 配置有错误</div>
                            <pre className="mt-2 whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-rose-100/90">
                              {generatedYamlError}
                            </pre>
                          </div>
                        </div>
                      </div>
                    ) : generatedYaml ? (
                      <YamlHighlight content={generatedYaml} className="h-full" focusRule={preview.focus}
                        focusSection={focus} focusNode={section === "nodes" ? preview.node : undefined} nodeRequest={preview.nodeRequest} />
                    ) : (
                      <pre className="p-4 font-mono text-xs text-fg-60 whitespace-pre">
                        {`# 请先添加订阅或节点
# 配置将在此处预览

# 示例配置结构:
# proxies:
#   - name: "节点名称"
#     type: vmess
#     ...
#
# proxy-groups:
#   - name: "🚀 节点选择"
#     type: select
#     ...
#
# rules:
#   - RULE-SET,xxx,代理组
#   ...`}
                      </pre>
                    )}
                    </div>
                  </div>
                </TabsContent>
                <TabsContent value="visual" className="mt-0 data-[state=inactive]:hidden lg:absolute lg:inset-0">
                  <div className="h-[clamp(420px,70vh,820px)] lg:h-full rounded-xl bg-ink/5 border border-ink/10 overflow-hidden">
                    {renderVisualPreview()}
                  </div>
                </TabsContent>
              </CardContent>
            </Card>
          </Tabs>
        </div>

        {/* Right Column - AI (施工中占位) */}
        {showAiColumn && (
          <div id="ai" className={`lg:col-span-4 xl:col-span-4 flex flex-col gap-3 min-h-0 ${DESKTOP_PANEL_MIN_HEIGHT_CLASS}`}>
            <Card className={`w-full flex-1 flex flex-col overflow-hidden min-h-0 ${DESKTOP_PANEL_MIN_HEIGHT_CLASS}`}>
              <CardHeader className="pb-3 flex-shrink-0">
                <CardTitle className="text-base lg:text-lg text-fg">AI 助手</CardTitle>
              </CardHeader>
              <CardContent className={`flex-1 min-h-0 flex items-center justify-center ${DESKTOP_PANEL_CONTENT_MIN_HEIGHT_CLASS}`}>
                <p className="text-sm text-fg-60">AI 助手施工中</p>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
      </RowLocator.Provider>

      {/* 未保存提醒 */}
      <UnsavedPrompt />

      {saveRequirementSlot}

      {/* 订阅链接对话框 */}
      <SubscriptionLinkDialog
        open={subscription.subscriptionDialog}
        onOpenChange={subscription.setSubscriptionDialog}
        subscriptionUrl={subscription.subscriptionUrl}
        subscriptionName={subscription.subscriptionName}
        setSubscriptionName={subscription.setSubscriptionName}
        autoUpdateEnabled={subscription.autoUpdateEnabled}
        setAutoUpdateEnabled={subscription.setAutoUpdateEnabled}
        autoUpdateHours={subscription.autoUpdateHours}
        setAutoUpdateHours={subscription.setAutoUpdateHours}
        autoUpdatePolicy={subscription.autoUpdatePolicy}
        smartNodeMatchingEnabled={subscription.smartNodeMatchingEnabled}
        setSmartNodeMatchingEnabled={subscription.setSmartNodeMatchingEnabled}
        isCreatingSubscription={subscription.isCreatingSubscription}
        copied={subscription.copied}
        isEditingExistingSubscription={subscription.isEditingExistingSubscription}
        handleCopyUrl={subscription.handleCopyUrl}
        handleCreateSubscription={subscription.handleCreateSubscription}
      />
    </div>
  );
}
