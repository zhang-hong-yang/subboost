import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { User } from "@subboost/ui/store/user-store";

const mocks = vi.hoisted(() => ({
  buttons: [] as any[],
  menuItems: [] as any[],
  jumps: new Map<string, () => void>(),
  tabs: [] as any[],
  links: [] as any[],
  quickMode: undefined as any,
  advancedMode: undefined as any,
  preview: undefined as any,
  resetPreview: () => {},
  subscriptionDialog: undefined as any,
  yamlHighlight: undefined as any,
  interactions: {
    modeChanged: vi.fn(),
    templateUploadOpened: vi.fn(),
  },
}));

const baseUser: User = {
  id: "user-1",
  username: "alice",
  name: "Alice",
  avatarUrl: null,
  trustLevel: 1,
  aiAssistantEnabled: true,
  isAdmin: false,
  isBanned: false,
  active: true,
  silenced: false,
  saveRequirementSatisfied: true,
  saveRequirementSatisfiedAt: "2026-01-01T00:00:00.000Z",
  createdAt: "2026-01-01T00:00:00.000Z",
  subscriptionCount: 1,
  templateCount: 0,
  quota: {
    maxSubscriptions: 5,
    maxNodesPerSubscription: 100,
    maxCustomTemplates: 3,
    maxImportSourcesPerType: 2,
    canUseSubscriptionLink: true,
  },
};

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useEffect: (effect: () => void) => { mocks.resetPreview = effect; },
    useState: (initial: any) => {
      if (!initial?.tab) return actual.useState(initial);
      return [mocks.preview ??= initial, (next: any) => {
        mocks.preview = typeof next === "function" ? next(mocks.preview) : next;
      }];
    },
  };
});

vi.mock("./project-dialog", () => ({ ProjectDialog: () => null }));
vi.mock("next/link", () => ({
  default: (props: any) => {
    mocks.links.push(props);
    return React.createElement("a", { href: props.href }, props.children);
  },
}));

vi.mock("lucide-react", () => ({
  AlertTriangle: () => React.createElement("span", null, "alert-icon"),
  Download: () => React.createElement("span", null, "download-icon"),
  Ellipsis: () => null,
  FileJson: () => null,
  RefreshCw: () => null,
  Save: () => null,
  X: () => null,
  ExternalLink: () => React.createElement("span", null, "external-icon"),
  Eye: () => React.createElement("span", null, "eye-icon"),
  Loader2: () => React.createElement("span", null, "loader-icon"),
  Settings2: () => React.createElement("span", null, "settings-icon"),
  Upload: () => React.createElement("span", null, "upload-icon"),
  Zap: () => React.createElement("span", null, "zap-icon"),
}));

vi.mock("@subboost/ui/components/ui/dropdown-menu", () => ({
  DropdownMenu: "div",
  DropdownMenuTrigger: ({ children }: any) => children,
  DropdownMenuContent: "div",
  DropdownMenuItem: (props: any) => {
    mocks.menuItems.push(props);
    return props.children;
  },
}));

vi.mock("@subboost/ui/components/ui/button", () => ({
  Button: (props: any) => {
    if (props.variant === "link") mocks.jumps.set(props.children, props.onClick);
    else mocks.buttons.push(props);
    return React.createElement("button", props, props.children);
  },
}));

vi.mock("@subboost/ui/components/ui/card", () => ({
  Card: (props: any) => React.createElement("section", props, props.children),
  CardContent: (props: any) => React.createElement("div", props, props.children),
  CardFooter: (props: any) => React.createElement("footer", props, props.children),
  CardHeader: (props: any) => React.createElement("header", props, props.children),
  CardTitle: (props: any) => React.createElement("h2", props, props.children),
}));

vi.mock("@subboost/ui/components/ui/tabs", () => ({
  Tabs: (props: any) => {
    mocks.tabs.push(props);
    return React.createElement("div", { "data-tabs-value": props.value ?? props.defaultValue }, props.children);
  },
  TabsContent: (props: any) =>
    React.createElement("div", { "data-tabs-content": props.value, className: props.className }, props.children),
  TabsList: (props: any) => React.createElement("div", props, props.children),
  TabsTrigger: (props: any) => React.createElement("button", props, props.children),
}));

vi.mock("@subboost/ui/product/converter/quick-mode", () => ({
  QuickMode: (props: any) => {
    mocks.quickMode = props;
    return React.createElement("div", null, "quick-mode");
  },
}));

vi.mock("@subboost/ui/product/converter/advanced-mode", () => ({
  AdvancedMode: (props: any) => {
    mocks.advancedMode = props;
    return React.createElement("div", null, "advanced-mode");
  },
}));

vi.mock("@subboost/ui/product/preview/rule-priority-preview", () => ({
  RulePriorityPreview: () => React.createElement("div", null, "ordered-rules"),
}));

vi.mock("@subboost/ui/product/home/unsaved-prompt", () => ({
  DraftStatus: () => "已保存",
  UnsavedPrompt: () => React.createElement("div", null, "unsaved-prompt"),
}));

vi.mock("@subboost/ui/product/preview/visual-graph", () => ({
  VisualGraph: (props: any) => React.createElement("div", null, props.chainOnly ? "chain-preview" : "visual-graph"),
}));

vi.mock("@subboost/ui/product/preview/diff-highlight", () => ({
  YamlHighlight: (props: any) => {
    mocks.yamlHighlight = props;
    return React.createElement("pre", null, props.content);
  },
}));

vi.mock("@subboost/ui/product/home/subscription-link-dialog", () => ({
  SubscriptionLinkDialog: (props: any) => {
    mocks.subscriptionDialog = props;
    return React.createElement("div", null, "subscription-dialog");
  },
}));

vi.mock("@subboost/ui/product/interactions", () => ({
  useProductInteractionAdapter: () => mocks.interactions,
}));

import { HomeLayout } from "./home-layout";

function toolbarButton(name: string) {
  return mocks.buttons.find(button => button["aria-label"] === name || renderToStaticMarkup(button.children).includes(name));
}

function createSubscription(overrides: Record<string, unknown> = {}) {
  return {
    subscriptionDialog: false,
    setSubscriptionDialog: vi.fn(),
    subscriptionName: "Primary",
    setSubscriptionName: vi.fn(),
    subscriptionUrl: "",
    autoUpdateEnabled: false,
    setAutoUpdateEnabled: vi.fn(),
    autoUpdateHours: 24,
    setAutoUpdateHours: vi.fn(),
    autoUpdatePolicy: {
      defaultHours: 24,
      minHours: 12,
      stepHours: 1,
      requireIntegerHours: true,
    },
    smartNodeMatchingEnabled: true,
    setSmartNodeMatchingEnabled: vi.fn(),
    isCreatingSubscription: false,
    copied: false,
    saveRequirementDialog: false,
    setSaveRequirementDialog: vi.fn(),
    isEditingExistingSubscription: false,
    handleGenerateSubscription: vi.fn(),
    handleAcceptSaveRequirement: vi.fn(),
    handleCreateSubscription: vi.fn(),
    handleCopyUrl: vi.fn(),
    ...overrides,
  };
}

const baseProps = {
  showAiColumn: false,
  user: null,
  authChecked: false,
  editingSubscription: null,
  isLoadingEditingSubscription: false,
  editSubscriptionId: null,
  generatedYaml: "",
  generatedYamlError: null,
  configLoading: false,
  canGenerate: false,
  firstImport: false,
  handleGenerate: vi.fn(),
  handleDownload: vi.fn(),
  subscription: createSubscription(),
};

describe("HomeLayout", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.buttons = [];
    mocks.menuItems = [];
    mocks.jumps.clear();
    mocks.tabs = [];
    mocks.links = [];
    mocks.quickMode = undefined;
    mocks.preview = undefined;
    mocks.subscriptionDialog = undefined;
    mocks.yamlHighlight = undefined;
  });

  it("renders the empty preview state and disabled primary actions", () => {
    const renderAnnouncement = vi.fn(() => "announcement-home");
    const subscription = createSubscription();
    const html = renderToStaticMarkup(
      React.createElement(HomeLayout, {
        ...baseProps,
        showAiColumn: true,
        firstImport: true,
        subscription,
        noticeSlot: "notice-slot",
        renderAnnouncement,
        saveRequirementSlot: "save-requirement-slot",
      })
    );

    expect(renderAnnouncement).toHaveBeenCalledWith({
      placement: "home",
      authChecked: false,
      user: null,
    });
    expect(html).toContain("新建订阅");
    expect(html).not.toContain("取消编辑");
    expect(html).toContain("quick-mode");
    expect(html).toContain("advanced-mode");
    expect(html).toContain("visual-graph");
    expect(html).toContain("# 请先添加订阅或节点");
    expect(html).toContain("AI 助手施工中");
    const toolbar = html.slice(html.indexOf('role="group" aria-label="配置操作"'), html.indexOf('id="config"'));
    for (const action of ["更多", "配置迁移", "导入并生成", "下载 YAML"]) expect(toolbar).toContain(action);
    expect(toolbar).not.toContain("上传模板");
    expect(toolbar).not.toContain("重新生成 YAML");
    expect(toolbar).not.toContain("生成订阅链接");
    expect(html).not.toContain("<footer");
    expect(html).toContain("notice-slot");
    expect(html).toContain("save-requirement-slot");
    expect(html).toContain("subscription-dialog");
    for (const name of ["导入并生成", "下载 YAML"]) expect(toolbarButton(name)).toMatchObject({ disabled: true });
    expect(mocks.quickMode.templateUpload).toBeNull();
    expect(mocks.subscriptionDialog).toMatchObject({
      open: false,
      subscriptionName: "Primary",
      autoUpdatePolicy: {
        defaultHours: 24,
        minHours: 12,
        stepHours: 1,
        requireIntegerHours: true,
      },
      smartNodeMatchingEnabled: true,
    });
  });

  it("switches the primary action from import to creating a link once the draft is ready", () => {
    const props = { ...baseProps, firstImport: true, canGenerate: true };
    const render = (options: Partial<React.ComponentProps<typeof HomeLayout>>) => renderToStaticMarkup(React.createElement(HomeLayout, { ...props, ...options }));
    render({});
    expect(toolbarButton("导入并生成").disabled).toBe(false);
    toolbarButton("导入并生成").onClick();
    expect(props.handleGenerate).toHaveBeenCalledWith("quick");
    render({ configLoading: true });
    expect(toolbarButton("导入中").disabled).toBe(true);

    const html = render({ firstImport: false, authChecked: true, generatedYaml: "mode: rule" });
    expect(html).not.toContain("导入并生成");
    expect(html).toContain("重新生成 YAML");
    toolbarButton("生成订阅链接").onClick();
    expect(props.subscription.handleGenerateSubscription).toHaveBeenCalledWith("quick");
    expect(render({ firstImport: false, isLoadingEditingSubscription: true, editSubscriptionId: "sub-1" })).toContain("加载订阅中");
  });

  it("wires advanced edit actions, upload tracking, and YAML preview", () => {
    const handleGenerate = vi.fn();
    const handleDownload = vi.fn();
    const onTemplateUploadOpen = vi.fn();
    const subscription = createSubscription({
      subscriptionDialog: true,
      subscriptionUrl: "https://example.com/sub",
      isEditingExistingSubscription: true,
    });
    const user = baseUser;

    const html = renderToStaticMarkup(
      React.createElement(HomeLayout, {
        ...baseProps,
        user,
        authChecked: true,
        editingSubscription: {
          id: "sub-1",
          token: "token-1",
          name: "Existing subscription",
          autoUpdateInterval: 86400,
          smartNodeMatchingEnabled: true,
        },
        isLoadingEditingSubscription: false,
        editSubscriptionId: "sub-1",
        generatedYaml: "mixed-port: 7890",
        generatedYamlError: null,
        configLoading: false,
        canGenerate: true,
        handleGenerate,
        handleDownload,
        subscription,
        onTemplateUploadOpen,
        templateUploadHref: "/templates?upload=1",
      })
    );

    expect(mocks.tabs[0]).toMatchObject({ value: "advanced" });
    mocks.tabs[0].onValueChange("quick");
    expect(mocks.interactions.modeChanged).toHaveBeenCalledWith({ mode: "quick" });
    expect(mocks.yamlHighlight).toMatchObject({ content: "mixed-port: 7890" });

    expect(toolbarButton("重新生成 YAML")).toBeUndefined();
    const refresh = mocks.menuItems.find(item => renderToStaticMarkup(item.children).includes("重新生成 YAML"));
    expect(refresh.disabled).toBe(false);
    refresh.onSelect();
    toolbarButton("下载 YAML").onClick();
    toolbarButton("保存订阅").onClick();
    mocks.links[0].onClick();

    expect(html).toContain('aria-label="取消编辑"');
    expect(html).toContain("Existing subscription");
    expect(html).toContain("保存订阅");
    expect(handleGenerate).toHaveBeenCalledWith("advanced");
    expect(onTemplateUploadOpen).toHaveBeenCalled();
    expect(mocks.interactions.templateUploadOpened).toHaveBeenCalledWith({ entry: "home" });
    expect(mocks.links[0]).toMatchObject({ href: "/templates?upload=1" });
    expect(mocks.quickMode.templateUpload).toMatchObject({ href: "/templates?upload=1" });
    mocks.quickMode.templateUpload.onOpen();
    expect(onTemplateUploadOpen).toHaveBeenCalledTimes(2);
    expect(mocks.interactions.templateUploadOpened).toHaveBeenCalledTimes(2);
    expect(handleDownload).toHaveBeenCalledWith("advanced");
    expect(subscription.handleGenerateSubscription).toHaveBeenCalledWith("advanced");
    expect(mocks.subscriptionDialog).toMatchObject({
      open: true,
      subscriptionUrl: "https://example.com/sub",
      isEditingExistingSubscription: true,
      autoUpdatePolicy: {
        defaultHours: 24,
        minHours: 12,
        stepHours: 1,
        requireIntegerHours: true,
      },
    });
  });

  it("keeps cancel next to the loaded subscription and exits without saving", () => {
    const subscription = createSubscription({ isEditingExistingSubscription: true });
    const html = renderToStaticMarkup(React.createElement(HomeLayout, {
      ...baseProps, subscription, user: baseUser, authChecked: true, editSubscriptionId: "sub-1",
      editingSubscription: {
        id: "sub-1", token: "test", name: "我的示例", autoUpdateInterval: null, smartNodeMatchingEnabled: true,
      },
    }));
    expect(html).toMatch(/取消编辑.*我的示例.*已保存.*更多.*保存订阅/);
    vi.stubGlobal("window", { location: { href: "" } });
    try {
      toolbarButton("取消编辑").onClick();
      expect(window.location.href).toBe("/?newSubscription=1");
      expect(subscription.handleGenerateSubscription).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("follows editor navigation and locates a rule without retaining a stale selection", () => {
    const line = "  - MATCH,DIRECT";
    const generatedYaml = ["proxy-groups:", "rules:", "  - DOMAIN,example.org,Proxy", line].join("\n");
    const render = (editSubscriptionId: string | null = "sub-1") => {
      mocks.tabs = [];
      return renderToStaticMarkup(React.createElement(HomeLayout, {
        ...baseProps, editSubscriptionId, generatedYaml, renderAnnouncement: () => null,
      }));
    };
    render();
    mocks.advancedMode.onSectionChange("proxy");
    expect(render()).toContain("代理组显示顺序");
    mocks.tabs[1].onValueChange("yaml");
    expect(render()).not.toContain("拖动带 #");
    expect(mocks.yamlHighlight.focusSection).toBe("proxy-groups");
    mocks.tabs[1].onValueChange("visual");
    mocks.advancedMode.onSectionChange("rules");
    expect(render()).toContain("ordered-rules");
    mocks.advancedMode.onLocateRule(9);
    render();
    expect(mocks.tabs[1].value).toBe("visual");
    mocks.advancedMode.onLocateRule(1);
    expect(render()).toContain("规则匹配顺序");
    expect(mocks.tabs[1].value).toBe("yaml");
    expect(mocks.yamlHighlight.focusRule).toEqual({ index: 1, line });

    render("sub-2");
    mocks.resetPreview();
    render("sub-2");
    expect(mocks.yamlHighlight.focusRule).toBeUndefined();
    mocks.advancedMode.onSectionChange("input");
    mocks.tabs[0].onValueChange("advanced");
    render(null);
    mocks.resetPreview();
    expect(mocks.yamlHighlight.focusSection).toBe("overview");
  });

  it("opens the requested editor from overview and limits sorting to the group and rule visual views", () => {
    const generatedYaml = "proxies: [{name: Alpha, type: http}]\nproxy-groups: []\ndns: {enable: true}";
    const render = (editSubscriptionId: string | null = "sub") => {
      mocks.tabs = [];
      return renderToStaticMarkup(React.createElement(HomeLayout, { ...baseProps, generatedYaml, editSubscriptionId }));
    };
    vi.stubGlobal("requestAnimationFrame", (callback: () => void) => callback());
    try {
      expect(render(null)).toContain("配置总览");
      mocks.jumps.get("去节点")!();
      expect(mocks.interactions.modeChanged).toHaveBeenCalledWith({ mode: "advanced" });
      expect(render()).toContain("节点输出顺序");
      expect(mocks.advancedMode.section).toBe("nodes");
      mocks.advancedMode.onSelectNode("Alpha");
      expect(render()).toContain('aria-current="true"');
      expect(mocks.tabs[1].value).toBe("visual");
      mocks.advancedMode.onSelectNode("Alpha", "yaml");
      render();
      expect(mocks.tabs[1].value).toBe("yaml");
      expect(mocks.yamlHighlight.nodeRequest).toBe(1);
      mocks.advancedMode.onSelectNode("Alpha", "yaml");
      render();
      expect(mocks.yamlHighlight.nodeRequest).toBe(2);
      mocks.tabs[1].onValueChange("yaml");
      expect(render()).toContain("只读");
      expect(mocks.yamlHighlight).toMatchObject({ focusSection: "proxies", focusNode: "Alpha" });
      mocks.jumps.get("去代理组")!();
      expect(render()).toContain("只读");
      expect(mocks.yamlHighlight.focusNode).toBeUndefined();
      expect(mocks.tabs[1].value).toBe("yaml");
      mocks.tabs[1].onValueChange("visual");
      expect(render()).toContain("可调序");
      mocks.advancedMode.onSectionChange("chain");
      expect(render()).toContain("chain-preview");
      expect(mocks.yamlHighlight.focusSection).toBe("chain");
      mocks.advancedMode.onSectionChange("dns");
      expect(render()).toContain("启用 DNS");
      expect(mocks.yamlHighlight.focusSection).toBe("dns");
      mocks.advancedMode.onSectionChange("nodes");
      mocks.advancedMode.onSelectNode("");
      expect(render()).not.toContain('aria-current="true"');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("renders generated YAML errors instead of the preview highlighter", () => {
    const html = renderToStaticMarkup(
      React.createElement(HomeLayout, {
        ...baseProps,
        generatedYaml: "bad yaml",
        generatedYamlError: "dns is invalid",
        canGenerate: true,
      })
    );

    expect(html).toContain("基础和 DNS 配置有错误");
    expect(html).toContain("dns is invalid");
    expect(html).toContain("去基础与 DNS");
    expect(mocks.yamlHighlight).toBeUndefined();
  });

  it("pads the configuration scroll panes inside negative card gutters so focus rings are not clipped", () => {
    const html = renderToStaticMarkup(React.createElement(HomeLayout, baseProps));
    const configSection = html.slice(html.indexOf('id="config"'), html.indexOf('id="preview"'));
    const quickPane = configSection.match(/<div[^>]*data-tabs-content="quick"[^>]*>/)?.[0];
    const advancedPane = configSection.match(/<div[^>]*data-tabs-content="advanced"[^>]*>/)?.[0];

    expect(configSection).toMatch(/class="[^"]*lg:-mx-1[^"]*lg:-my-0\.5[^"]*"/);
    expect(quickPane).toMatch(/class="[^"]*lg:px-1[^"]*lg:py-0\.5[^"]*"/);
    expect(advancedPane).toMatch(/class="[^"]*lg:px-1[^"]*lg:py-0\.5[^"]*"/);
    expect(configSection).not.toContain("lg:pr-1");
  });
});
