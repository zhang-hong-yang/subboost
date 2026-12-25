"use client";

import * as React from "react";
import { buildGeneratedRuleEntries, hasFullRuleOrderKeys } from "@subboost/core/generator/rules";
import { useConfigStore } from "@subboost/ui/store/config-store";
import { getGeneratedConfigPreview } from "@subboost/ui/store/config-store/generated-policy-targets";

/** Permute only the selected slots. Locked and unrelated rules keep their exact positions. */
export function reorderRuleSlots(order: string[], movable: ReadonlySet<string>, from: string, to: string) {
  if (from === to || !movable.has(from) || !movable.has(to)) return order;
  const subset = order.filter((key) => movable.has(key));
  const start = subset.indexOf(from);
  const end = subset.indexOf(to);
  if (start < 0 || end < 0) return order;
  subset.splice(start, 1);
  subset.splice(end, 0, from);
  let cursor = 0;
  return order.map((key) => movable.has(key) ? subset[cursor++] : key);
}

export function useRuleOrdering() {
  const {
    enabledProxyGroups,
    customRules,
    customProxyGroups,
    customRuleSets,
    builtinRuleEdits,
    proxyGroupNameOverrides,
    cnIpNoResolve,
    experimentalCnUseCnRuleSet,
    ruleProviderBaseUrl,
    ruleOrder = [],
    lockedRuleKeys = [],
    toggleRuleLock,
    generatedYaml,
    setRuleOrder,
  } = useConfigStore();
  const allRulesMode = ruleOrder.length === 0 || hasFullRuleOrderKeys(ruleOrder);

  const preview = React.useMemo(() => getGeneratedConfigPreview(generatedYaml), [generatedYaml]);
  const entries = React.useMemo(
    () =>
      buildGeneratedRuleEntries({
        enabledModules: enabledProxyGroups,
        customRules,
        customProxyGroups,
        customRuleSets,
        builtinRuleEdits,
        proxyGroupNameOverrides,
        cnIpNoResolve,
        experimentalCnUseCnRuleSet,
        ruleProviderBaseUrl,
        ruleOrder,
        ...preview?.policyContext,
      }),
    [
      cnIpNoResolve,
      customProxyGroups,
      customRuleSets,
      customRules,
      enabledProxyGroups,
      experimentalCnUseCnRuleSet,
      builtinRuleEdits,
      proxyGroupNameOverrides,
      ruleProviderBaseUrl,
      ruleOrder,
      preview,
    ]
  );

  const preMatchKeys = entries.filter((entry) => entry.key !== "special:match").map((entry) => entry.key);
  const editableKeys = entries.filter((entry) => entry.editable).map((entry) => entry.key);
  const order = allRulesMode ? preMatchKeys : editableKeys;
  const locked = new Set(lockedRuleKeys);
  const isLocked = (key: string) => key === "special:match" || locked.has(key);
  const movable = new Set(order.filter((key) => !isLocked(key)));
  const isMovable = (key: string) => movable.has(key);

  function moveWithin(keys: string[], from: string, to: string) {
    const slots = keys === order ? movable : new Set(keys.filter(isMovable));
    const next = reorderRuleSlots(order, slots, from, to);
    if (next !== order) setRuleOrder(next);
  }

  return {
    entries, preview, allRulesMode, preMatchKeys, editableKeys, order,
    movableKeys: Array.from(movable), isMovable, isLocked, toggleRuleLock, setRuleOrder,
    moveWithin, moveToKey: (from: string, to: string) => moveWithin(order, from, to),
  };
}
