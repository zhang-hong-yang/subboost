"use client";

import * as React from "react";
import { ChevronDown, ChevronRight, RotateCcw } from "lucide-react";
import { Badge } from "@subboost/ui/components/ui/badge";
import { Button } from "@subboost/ui/components/ui/button";
import { confirmDialog } from "@subboost/ui/components/ui/confirm-dialog";
import { Switch } from "@subboost/ui/components/ui/switch";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@subboost/ui/components/ui/dropdown-menu";
import { toast } from "@subboost/ui/components/ui/toaster";
import {
  DEFAULT_LOAD_BALANCE_STRATEGY,
  type ProxyGroupGroupType,
} from "@subboost/core/types/config";
import {
  CATEGORY_INFO,
  PROXY_GROUP_MODULES,
  generateProxyGroups,
} from "@subboost/core/generator/proxy-groups";
import { resolveProxyGroupModuleName } from "@subboost/core/proxy-group-name";
import { resolveNodeNameFilter } from "@subboost/core/subscription/node-name-filter";
import { useConfigStore, type RuleSetDraft } from "@subboost/ui/store/config-store";
import { GroupOrderList } from "../../group-order-list";
import { RevealRow } from "../../row-locator";
import { reorderRuleSlots } from "../../use-rule-ordering";
import { getGeneratedConfigPreview } from "@subboost/ui/store/config-store/generated-policy-targets";
import {
  buildManualRuleTargets,
  listCustomRulesForTarget,
} from "./proxy-group-rule-targets";
import { ProxyGroupsCustomGroupsPanel } from "./proxy-groups-custom-groups-panel";
import { ProxyGroupsCustomRoutingRules } from "./proxy-groups-custom-routing-rules";
import { ProxyGroupMemberEditor } from "./proxy-group-member-editor";
import { buildProxyGroupName, parseProxyGroupNameDraft, type ProxyGroupNameDraft } from "./proxy-group-name-editor";
import { ProxyGroupsModuleCard } from "./proxy-groups-module-card";
import { GroupAdvancedSettingsDialog } from "./group-advanced-settings-dialog";
import { buildTargetRuleView } from "./proxy-group-rule-projection";
import { findGroupListenerBinding } from "./group-listener-settings";

const PROXY_GROUP_SECTION_LABEL_ROW_CLASS = "flex min-h-7 items-center gap-2";
const PROXY_GROUP_SECTION_LABEL_CLASS = "text-xs text-fg-50";
const CUSTOM_CATEGORY_ID = "custom";

export function ProxyGroupsCategories({ matchingNames }: { matchingNames?: Set<string> }) {
  const {
    ruleProviderBaseUrl,
    nodes = [],
    nodeNameFilter,
    testUrl,
    testInterval,
    cnIpNoResolve,
    setCnIpNoResolve,
    experimentalCnUseCnRuleSet,
    setExperimentalCnUseCnRuleSet,
    enabledProxyGroups,
    hiddenProxyGroups,
    toggleProxyGroup,
    hideProxyGroup,
    restoreHiddenProxyGroup,
    customRuleSets = [],
    builtinRuleEdits = {},
    moduleRuleEditWarningAccepted,
    customRules = [],
    updateCustomRule,
    removeCustomRule,
    addModuleRules,
    removeModuleRule,
    moveModuleRule,
    restoreModuleRule,
    resetModuleRuleTarget,
    acceptModuleRuleEditWarning,
    proxyGroupNameOverrides = {},
    setProxyGroupNameOverride,
    clearProxyGroupNameOverride,
    customProxyGroups = [],
    proxyGroupAdvanced = {},
    proxyGroupAdvancedModeEnabled,
    setProxyGroupAdvancedModeEnabled,
    updateProxyGroupAdvanced,
    dialerProxyGroups = [],
    groupListeners = [],
    setGroupListener,
    dnsYaml,
    mixedPort,
    listenerPorts = {},
    generatedYaml,
    setProxyGroupOrder,
  } = useConfigStore();
  const [expandedCategories, setExpandedCategories] = React.useState<
    Set<string>
  >(new Set(customProxyGroups.length > 0 ? [CUSTOM_CATEGORY_ID] : []));
  const didApplyCustomCategoryDefault = React.useRef(customProxyGroups.length > 0);
  const effectiveNodes = React.useMemo(
    () => resolveNodeNameFilter(nodes, nodeNameFilter).effectiveNodes,
    [nodeNameFilter, nodes],
  );
  const preview = React.useMemo(() => getGeneratedConfigPreview(generatedYaml), [generatedYaml]);
  const policyContext = preview?.policyContext;
  const literalTargetNames = React.useMemo(() => [...customProxyGroups.map((group) => group.name), ...(policyContext?.availablePolicyTargets || [])], [customProxyGroups, policyContext]);
  const [editingModuleId, setEditingModuleId] = React.useState<string | null>(
    null,
  );
  const [editingModuleName, setEditingModuleName] = React.useState<ProxyGroupNameDraft | null>(null);
  const [expandedModuleRules, setExpandedModuleRules] = React.useState<
    Set<string>
  >(new Set());
  const [settingsModuleId, setSettingsModuleId] = React.useState<string | null>(null);
  const [byCategory, setByCategory] = React.useState(false);
  const listenerConflictState = React.useMemo(
    () => ({ dnsYaml, mixedPort, listenerPorts, groupListeners }),
    [dnsYaml, mixedPort, listenerPorts, groupListeners]
  );
  React.useEffect(() => {
    if (didApplyCustomCategoryDefault.current || customProxyGroups.length === 0) return;
    didApplyCustomCategoryDefault.current = true;
    setExpandedCategories((prev) => {
      if (prev.has(CUSTOM_CATEGORY_ID)) return prev;
      const next = new Set(prev);
      next.add(CUSTOM_CATEGORY_ID);
      return next;
    });
  }, [customProxyGroups.length]);

  const toggleCategory = (category: string) => {
    setExpandedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(category)) next.delete(category);
      else next.add(category);
      return next;
    });
  };

  const toggleModuleRules = (moduleId: string) => {
    const id = (moduleId || "").trim();
    if (!id) return;
    setExpandedModuleRules((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const resolveModuleDisplayName = React.useCallback(
    (module: (typeof PROXY_GROUP_MODULES)[number]) => {
      return {
        full: resolveProxyGroupModuleName(
          module,
          proxyGroupNameOverrides?.[module.id],
        ),
      };
    },
    [proxyGroupNameOverrides],
  );

  const getAllGroupNamesForUniqCheck = React.useCallback(() => {
    const names: string[] = [];
    for (const m of PROXY_GROUP_MODULES)
      names.push(resolveModuleDisplayName(m).full);
    for (const g of customProxyGroups) names.push(g.name);
    for (const g of dialerProxyGroups) {
      const name = g && typeof g.name === "string" ? g.name.trim() : "";
      if (name) names.push(name);
    }
    return names;
  }, [
    customProxyGroups,
    dialerProxyGroups,
    resolveModuleDisplayName,
  ]);

  const modulesByCategory = React.useMemo(() => {
    const hidden = new Set(hiddenProxyGroups);
    const grouped: Record<string, typeof PROXY_GROUP_MODULES> = {};
    for (const proxyMod of PROXY_GROUP_MODULES) {
      if (hidden.has(proxyMod.id)) continue;
      if (!grouped[proxyMod.category]) grouped[proxyMod.category] = [];
      grouped[proxyMod.category].push(proxyMod);
    }
    return grouped;
  }, [hiddenProxyGroups]);
  const generatedProxyGroupNodeCounts = React.useMemo(() => {
    if (effectiveNodes.length === 0) return new Map<string, number>();
    const generated = generateProxyGroups({
      nodes: effectiveNodes,
      enabledModules: enabledProxyGroups,
      ruleProviderBaseUrl,
      testUrl,
      testInterval,
      customProxyGroups,
      customRuleSets,
      proxyGroupAdvanced,
      builtinRuleEdits,
      proxyGroupNameOverrides,
    });
    const nodeNameSet = new Set(effectiveNodes.map((node) => node.name));
    return new Map(
      generated.map((group) => [
        group.name,
        // 生成后的成员里除了真实节点，还会掺入策略组引用与 DIRECT/REJECT 兜底，
        // 节点数只统计真实节点，避免把兜底策略和引用组算进来导致数字虚高。
        Array.isArray(group.proxies)
          ? group.proxies.filter(
              (proxyName): proxyName is string =>
                typeof proxyName === "string" && nodeNameSet.has(proxyName),
            ).length
          : 0,
      ]),
    );
  }, [
    effectiveNodes,
    enabledProxyGroups,
    ruleProviderBaseUrl,
    testUrl,
    testInterval,
    customProxyGroups,
    customRuleSets,
    proxyGroupAdvanced,
    builtinRuleEdits,
    proxyGroupNameOverrides,
  ]);
  const targetRuleView = React.useMemo(() => buildTargetRuleView({
    modules: PROXY_GROUP_MODULES, enabledModules: enabledProxyGroups, customProxyGroups, customRuleSets,
    builtinRuleEdits, proxyGroupNameOverrides, cnIpNoResolve, literalTargetNames,
    availablePolicyTargets: policyContext?.availablePolicyTargets,
  }), [builtinRuleEdits, cnIpNoResolve, customRuleSets, customProxyGroups, enabledProxyGroups,
    policyContext, literalTargetNames, proxyGroupNameOverrides]);

  const hiddenModules = React.useMemo(() => {
    const hidden = new Set(hiddenProxyGroups);
    return PROXY_GROUP_MODULES.filter((module) => hidden.has(module.id));
  }, [hiddenProxyGroups]);
  const manualRuleTargets = React.useMemo(
    () =>
      buildManualRuleTargets({
        enabledProxyGroups,
        hiddenProxyGroups,
        customProxyGroups,
        proxyGroupNameOverrides,
      }),
    [customProxyGroups, enabledProxyGroups, hiddenProxyGroups, proxyGroupNameOverrides],
  );

  const getCategoryStats = (category: string) => {
    if (category === "custom") return `${customProxyGroups.length}`;
    const modules = modulesByCategory[category] || [];
    const enabled = modules.filter((m) =>
      enabledProxyGroups.includes(m.id),
    ).length;
    return `${enabled}/${modules.length}`;
  };

  const renderModule = (module: (typeof PROXY_GROUP_MODULES)[number]) => {
    const display = resolveModuleDisplayName(module);
    const isCore = module.category === "core";
    const isEnabled = enabledProxyGroups.includes(
      module.id,
    );
    const isEditing = editingModuleId === module.id;
    const extraRules =
      targetRuleView.ruleSetsByTarget?.[module.id] || [];
    const manualRules = listCustomRulesForTarget(
      customRules,
      display.full,
      {
        literalTargetNames,
        enabledModules: enabledProxyGroups,
        availablePolicyTargets: policyContext?.availablePolicyTargets,
        container: { kind: "module", id: module.id },
        moduleNames: Object.fromEntries(
          PROXY_GROUP_MODULES.map((item) => [
            item.id,
            resolveModuleDisplayName(item).full,
          ]),
        ),
        customProxyGroups,
      },
    );
    const isRulesExpanded = expandedModuleRules.has(
      module.id,
    );
    const advancedConfig = proxyGroupAdvanced[module.id] || {};
    const effectiveGroupType = advancedConfig.groupType ?? module.groupType;
    const handleHideModule = async () => {
      const ok = await confirmDialog(
        isCore
          ? {
              title: `确认删除「${display.full}」？`,
              description: (
                <span className="block pt-2">
                  <span className="block rounded-xl border border-amber-500/20 bg-amber-500/10 px-3 py-2 leading-6 text-amber-100/90">
                    <span className="font-medium text-amber-200">
                      警告：
                    </span>
                    「{display.full}
                    」属于核心分流组。删除后会从列表隐藏，并从生成配置中移除，可能导致生成的订阅不可用或分流异常。
                  </span>
                  <span className="mt-3 block leading-6 text-fg-65">
                    之后可以通过“已隐藏”菜单恢复该分组。
                  </span>
                </span>
              ),
              cancelText: "保留",
              confirmText: "删除",
              variant: "warning" as const,
            }
          : {
              title: `确认删除「${display.full}」？`,
              description:
                "删除后会从列表隐藏，并从生成配置中移除；之后可以通过“已隐藏”菜单恢复。",
              cancelText: "取消",
              confirmText: "删除",
              variant: "default" as const,
            },
      );
      if (!ok) return;
      hideProxyGroup(module.id);
      setExpandedModuleRules((prev) => {
        const next = new Set(prev);
        next.delete(module.id);
        return next;
      });
    };

    const commitRename = () => {
      const raw = buildProxyGroupName(editingModuleName);
      const nextFull = raw
        ? resolveProxyGroupModuleName(module, raw)
        : module.name;
      const currentFull = display.full;

      if (raw) {
        const all = new Set(
          getAllGroupNamesForUniqCheck(),
        );
        all.delete(currentFull);
        if (all.has(nextFull)) {
          toast({
            title: "代理组名称已存在，请换一个名称。",
            variant: "warning",
          });
          return;
        }
      }

      if (!raw || nextFull === module.name)
        clearProxyGroupNameOverride(module.id);
      else setProxyGroupNameOverride(module.id, raw);

      setEditingModuleId(null);
      setEditingModuleName(null);
    };

    const handleToggleEnabled = async () => {
      if (!isCore || !isEnabled) {
        toggleProxyGroup(module.id);
        return;
      }

      const ok = await confirmDialog({
        title: `确认关闭「${display.full}」？`,
        description: (
          <span className="block pt-2">
            <span className="block rounded-xl border border-amber-500/20 bg-amber-500/10 px-3 py-2 leading-6 text-amber-100/90">
              <span className="font-medium text-amber-200">
                警告：
              </span>
              「{display.full}
              」属于核心分流组。关闭后，生成的订阅可能无法正常使用，或出现分流异常。
            </span>
            <span className="mt-3 block leading-6 text-fg-65">
              除非你打算之后手动修改配置文件，否则不建议取消勾选。
            </span>
          </span>
        ),
        cancelText: "保持开启",
        confirmText: "继续取消",
        variant: "warning",
      });
      if (!ok) return;
      toggleProxyGroup(module.id);
    };

    return (
      <ProxyGroupsModuleCard
        key={module.id}
        hidden={matchingNames && !matchingNames.has(display.full)}
        module={module}
        display={display}
        isCore={isCore}
        isEnabled={isEnabled}
        onToggleEnabled={handleToggleEnabled}
        isEditing={isEditing}
        editingName={editingModuleName}
        onChangeEditingName={setEditingModuleName}
        onStartEditing={() => {
          setEditingModuleId(module.id);
          setEditingModuleName(parseProxyGroupNameDraft(display.full, module.emoji));
        }}
        onCancelEditing={() => {
          setEditingModuleId(null);
          setEditingModuleName(null);
        }}
        onCommitEditing={commitRename}
        onHide={handleHideModule}
        extraRules={extraRules}
        ruleSetsByTarget={targetRuleView.ruleSetsByTarget}
        hiddenPresetRuleIds={targetRuleView.hiddenPresetRuleIds}
        customProxyGroups={customProxyGroups}
        manualRules={manualRules}
        manualRuleTargets={manualRuleTargets}
        enabledProxyGroups={enabledProxyGroups}
        hiddenProxyGroups={hiddenProxyGroups}
        proxyGroupNameOverrides={proxyGroupNameOverrides}
        moduleRuleEditWarningAccepted={
          moduleRuleEditWarningAccepted
        }
        acceptModuleRuleEditWarning={
          acceptModuleRuleEditWarning
        }
        isRulesExpanded={isRulesExpanded}
        onToggleRulesExpanded={() =>
          toggleModuleRules(module.id)
        }
        onAddRules={(rules) =>
          addModuleRules({ kind: "module", id: module.id }, rules)
        }
        onAddRulesToModule={(moduleId, rules) => {
          addModuleRules({ kind: "module", id: moduleId }, rules);
          if (!enabledProxyGroups.includes(moduleId)) {
            toggleProxyGroup(moduleId);
          }
        }}
        onAddRuleToCustomGroup={(groupId, rule) => {
          addModuleRules({ kind: "custom", id: groupId }, [rule]);
        }}
        onRemoveExtraRule={(ruleId) =>
          removeModuleRule({ kind: "module", id: module.id }, ruleId)
        }
        onMoveRule={(ruleId, target) =>
          moveModuleRule({ kind: "module", id: module.id }, ruleId, target)
        }
        onMoveManualRule={(ruleId, target) =>
          updateCustomRule(ruleId, { target: { kind: target.kind, id: target.id } })
        }
        onRemoveManualRule={removeCustomRule}
        onRestoreRule={(ruleId) => {
          if (customRuleSets.some((rule) => rule.id === ruleId)) {
            toast({ title: "规则集已在其他分流组中", description: "请先移除同名规则集，再恢复预设。", variant: "warning" });
            return;
          }
          restoreModuleRule(module.id, ruleId);
        }}
        onResetRuleTarget={(ruleId) =>
          resetModuleRuleTarget(module.id, ruleId)
        }
        cnIpNoResolve={cnIpNoResolve}
        onChangeCnIpNoResolve={setCnIpNoResolve}
        experimentalCnUseCnRuleSet={
          experimentalCnUseCnRuleSet
        }
        onChangeExperimentalCnUseCnRuleSet={
          setExperimentalCnUseCnRuleSet
        }
        groupType={effectiveGroupType}
        strategy={advancedConfig.strategy}
        onOpenAdvancedSettings={() => setSettingsModuleId(module.id)}
        advancedSettingsActive={
          effectiveGroupType !== module.groupType ||
          Boolean(findGroupListenerBinding(groupListeners, { kind: "module", id: module.id }))
        }
        advancedMode={proxyGroupAdvancedModeEnabled}
        nodeCount={generatedProxyGroupNodeCounts.get(display.full) ?? 0}
        memberEditor={
          <ProxyGroupMemberEditor
            target={{ kind: "module", id: module.id, name: display.full }}
            advanced={advancedConfig}
            onChange={(patch) => updateProxyGroupAdvanced(module.id, patch)}
          />
        }
      />
    );
  };

  const output = React.useMemo(() => {
    if (!preview?.proxyGroups.length) return [];
    const ids = new Map<string, string>();
    for (const mod of PROXY_GROUP_MODULES) ids.set(resolveModuleDisplayName(mod).full, `module:${mod.id}`);
    for (const group of customProxyGroups) if (group.enabled !== false) ids.set(group.name.trim(), `custom:${group.id}`);
    for (const group of dialerProxyGroups) {
      if (group && group.enabled !== false && typeof group.name === "string") ids.set(group.name.trim(), `dialer:${group.id}`);
    }
    return preview.proxyGroups.map(({ name }, index) => ({
      name, id: ids.get(name) ?? `name:${name}`, position: index + 1,
    }));
  }, [customProxyGroups, dialerProxyGroups, preview, resolveModuleDisplayName]);
  const showOutput = output.length > 0 && !byCategory;
  const renderCards = (cards: React.ReactElement<{ display: { full: string } }>[]) => {
    if (!output.length) return cards;
    const byName = new Map(cards.map((card) => [card.props.display.full, card]));
    if (showOutput) {
      for (const mod of Object.values(modulesByCategory).flat()) {
        const name = resolveModuleDisplayName(mod).full;
        if (enabledProxyGroups.includes(mod.id) || matchingNames?.has(name)) byName.set(name, renderModule(mod));
      }
    }
    const rows = output.flatMap((group) => {
      const card = byName.get(group.name);
      if (!card && !showOutput) return [];
      byName.delete(group.name);
      return [{
        ...group,
        hidden: matchingNames && !matchingNames.has(group.name),
        content: card ?? (
          <div className="flex min-h-11 items-center justify-between gap-2 rounded border border-ink/10 bg-ink/5 px-2 text-sm">
            <span className="min-w-0 truncate">{group.name}</span>
            <span className="shrink-0 text-xs text-fg-50">在「中转」中编辑</span>
          </div>
        ),
      }];
    });
    const order = output.map((group) => group.id);
    return (
      <>
        <GroupOrderList
          rows={rows}
          kind="代理组"
          onMove={(keys, from, to) => setProxyGroupOrder(reorderRuleSlots(order, new Set(keys), from, to))}
        />
        {(!showOutput || matchingNames) && Array.from(byName.values())}
      </>
    );
  };

  return (
    <>
      <RevealRow side="editor" onReveal={({ kind, group }) => {
        if (!group) return;
        setByCategory(false);
        if (kind !== "组内规则") return;
        const mod = PROXY_GROUP_MODULES.find((item) => resolveModuleDisplayName(item).full === group);
        if (mod) setExpandedModuleRules((prev) => new Set(prev).add(mod.id));
      }} />
      <div hidden={Boolean(matchingNames)} className="grid grid-cols-[minmax(0,1fr)_96px] gap-3">
        <div className="min-w-0 space-y-1">
          <div className={PROXY_GROUP_SECTION_LABEL_ROW_CLASS}>
            <p className={PROXY_GROUP_SECTION_LABEL_CLASS}>规则集 URL</p>
          </div>
          <div
            className="min-w-0 rounded-md border border-ink/10 bg-ink/5 px-3 py-2 font-mono text-xs text-fg-65"
            title={ruleProviderBaseUrl}
          >
            <span className="block truncate">{ruleProviderBaseUrl}</span>
          </div>
        </div>
        <div className="min-w-0 space-y-1">
          <div className={PROXY_GROUP_SECTION_LABEL_ROW_CLASS}>
            <p className="text-xs text-amber-300" title="开启后，可在各代理组中管理成员和筛选条件">成员编辑</p>
          </div>
          <div className="flex h-9 w-full items-center justify-center gap-1 rounded-md border border-ink/10 bg-ink/5 px-2">
            <span className="text-[10px] text-fg-65">
              {proxyGroupAdvancedModeEnabled ? "已开启" : "未开启"}
            </span>
            <Switch checked={proxyGroupAdvancedModeEnabled} onCheckedChange={setProxyGroupAdvancedModeEnabled} aria-label="成员编辑" />
          </div>
        </div>
      </div>

      <div className="space-y-1">
        <div className={PROXY_GROUP_SECTION_LABEL_ROW_CLASS}>
          {output.length ? (
            <div role="group" aria-label="代理组视图" className="inline-flex rounded-lg bg-ink/5 p-0.5">
              {[false, true].map((category) => (
                <button
                  key={String(category)}
                  type="button"
                  aria-pressed={byCategory === category}
                  onClick={() => setByCategory(category)}
                  className="rounded-md px-2.5 py-1 text-xs text-fg-60 hover:text-fg aria-pressed:bg-ink/10 aria-pressed:text-fg"
                >
                  {category ? "全部分类" : `已启用 ${output.length}`}
                </button>
              ))}
            </div>
          ) : <p className={PROXY_GROUP_SECTION_LABEL_CLASS}>分流规则组</p>}
          {hiddenModules.length > 0 && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="ml-auto h-6 gap-1 rounded-md px-2 text-[10px] text-fg-60 hover:bg-ink/10 hover:text-fg-85"
                  title="恢复隐藏分组"
                >
                  <RotateCcw className="h-3 w-3" />
                  已隐藏 {hiddenModules.length}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="text-xs">恢复隐藏分组</DropdownMenuLabel>
                {hiddenModules.map((module) => {
                  const display = resolveModuleDisplayName(module);
                  return (
                    <DropdownMenuItem
                      key={module.id}
                      className="text-xs"
                      onClick={() => {
                        restoreHiddenProxyGroup(module.id);
                        setExpandedCategories((prev) => {
                          const next = new Set(prev);
                          next.add(module.category);
                          return next;
                        });
                      }}
                    >
                      {display.full}
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
        <div className="space-y-2">
          {output.length > 0 && (
            <p className="text-[11px] text-fg-60">
              {showOutput ? "拖动整组调整客户端显示顺序。要调整跨组的匹配优先级，请切换到「规则」。" : "当前按分类浏览，切换到「已启用」可查看客户端显示顺序。"}
            </p>
          )}
          {Object.entries(CATEGORY_INFO)
            .filter(([id]) => !showOutput || id === CUSTOM_CATEGORY_ID)
            .sort(([, a], [, b]) => a.order - b.order)
            .map(([categoryId, categoryInfo]) => {
              const modules = modulesByCategory[categoryId] || [];
              const isCustomCategory = categoryId === "custom";
              if (!isCustomCategory && modules.length === 0) return null;
              const hasMatch = matchingNames && (isCustomCategory
                ? customProxyGroups.some((group) => matchingNames.has(group.name))
                : modules.some((module) => matchingNames.has(resolveModuleDisplayName(module).full)));

              return (
                <div
                  key={categoryId}
                  hidden={!showOutput && matchingNames && !hasMatch}
                  className={showOutput ? undefined : "border border-ink/10 rounded-lg overflow-hidden"}
                >
                  <button
                    hidden={showOutput || Boolean(matchingNames)}
                    aria-expanded={expandedCategories.has(categoryId)}
                    onClick={() => toggleCategory(categoryId)}
                    className="w-full flex items-center gap-2 px-2 py-1.5 bg-ink/5 hover:bg-ink/10 transition-colors"
                  >
                    {expandedCategories.has(categoryId) ? (
                      <ChevronDown className="h-3.5 w-3.5 text-fg-50" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5 text-fg-50" />
                    )}
                    <span className="text-xs text-fg font-medium">
                      {categoryInfo.name}
                    </span>
                    <Badge variant="secondary" className="ml-auto text-[10px]">
                      {getCategoryStats(categoryId)}
                    </Badge>
                  </button>

                  {(showOutput || expandedCategories.has(categoryId) || hasMatch) && (
                    <div className={showOutput ? "space-y-1" : "p-2 space-y-1"}>
                      {!isCustomCategory ? (
                        renderCards(modules.map(renderModule))
                      ) : (
                        <ProxyGroupsCustomGroupsPanel
                          matchingNames={matchingNames}
                          renderCards={renderCards}
                          showOutput={showOutput}
                          advancedMode={proxyGroupAdvancedModeEnabled}
                          nodeCounts={generatedProxyGroupNodeCounts}
                        />
                      )}
                    </div>
                  )}
                </div>
              );
            })}
        </div>
      </div>

      {(() => {
        const settingsModule = settingsModuleId
          ? PROXY_GROUP_MODULES.find((m) => m.id === settingsModuleId)
          : undefined;
        if (!settingsModule) return null;
        const advancedConfig = proxyGroupAdvanced[settingsModule.id] || {};
        const target = { kind: "module" as const, id: settingsModule.id };
        return (
          <GroupAdvancedSettingsDialog
            open
            onOpenChange={(open) => {
              if (!open) setSettingsModuleId(null);
            }}
            groupName={resolveModuleDisplayName(settingsModule).full}
            groupType={(advancedConfig.groupType ?? settingsModule.groupType) as ProxyGroupGroupType}
            strategy={advancedConfig.strategy}
            healthOptions={proxyGroupAdvanced[settingsModule.id]}
            listenerTarget={target}
            listenerBinding={findGroupListenerBinding(groupListeners, target)}
            conflictState={listenerConflictState}
            onSave={({ groupType, strategy, listener, ...health }) => {
              updateProxyGroupAdvanced(settingsModule.id, {
                ...health,
                groupType,
                ...(groupType === "load-balance"
                  ? { strategy: strategy ?? DEFAULT_LOAD_BALANCE_STRATEGY }
                  : { strategy: undefined }),
              });
              setGroupListener(target, listener);
            }}
          />
        );
      })()}

      <div hidden={Boolean(matchingNames)}>
        <ProxyGroupsCustomRoutingRules />
      </div>
    </>
  );
}
