import { buildGeneratedRuleEntries, hasFullRuleOrderKeys, type RulesGenerateOptions } from "@subboost/core/generator/rules";
import { getCustomRuleOrderKey, getCustomRuleSetOrderKey } from "@subboost/core/rules/custom-rule-utils";
import type { CustomRule, ProxyGroupRuleTarget } from "@subboost/core/types/config";
import { reorderRuleSlots } from "../../use-rule-ordering";

type DraftType = CustomRule["type"] | "RULE-SET";

// Saved rules always have an ID. An empty one marks the draft without reserving a real ID or fetching a URL.
export function previewRuleInsertion(options: RulesGenerateOptions, type: DraftType, target: ProxyGroupRuleTarget) {
  const id = "";
  const entries = buildGeneratedRuleEntries(type === "RULE-SET"
    ? { ...options, customRuleSets: [...(options.customRuleSets ?? []), { id, target, name: "", path: "", behavior: "domain" }] }
    : { ...options, customRules: [...options.customRules, { id, target, type, value: "" }] });
  const key = type === "RULE-SET" ? getCustomRuleSetOrderKey(id) : getCustomRuleOrderKey(id);
  const index = entries.findIndex((entry) => entry.key === key);
  return { entries, index };
}

export function findEarlierDomainRule(
  { entries, index }: ReturnType<typeof previewRuleInsertion>,
  type: DraftType,
  value: string,
) {
  if (index <= 0 || (type !== "DOMAIN" && type !== "DOMAIN-SUFFIX")) return;
  const domain = value.trim().toLowerCase();
  for (let i = 0; i < index; i++) {
    const entry = entries[i];
    if (entry.kind !== "custom-rule") continue;
    const pattern = entry.summary.toLowerCase();
    const covers =
      (entry.text.startsWith("DOMAIN,") && type === "DOMAIN" && domain === pattern) ||
      (entry.text.startsWith("DOMAIN-SUFFIX,") && (domain === pattern || domain.endsWith(`.${pattern}`))) ||
      (entry.text.startsWith("DOMAIN-KEYWORD,") && domain.includes(pattern));
    if (covers) return entry.target !== entries[index].target ? { entry, position: i + 1 } : undefined;
  }
}

export function orderBeforeConflict(
  { entries, index }: ReturnType<typeof previewRuleInsertion>,
  before: string,
  id: string,
  ruleOrder: string[],
  lockedRuleKeys: string[],
) {
  const all = ruleOrder.length === 0 || hasFullRuleOrderKeys(ruleOrder);
  const key = getCustomRuleOrderKey(id);
  const order = entries.filter((entry) => all ? entry.key !== "special:match" : entry.editable)
    .map((entry) => entry === entries[index] ? key : entry.key);
  const movable = new Set(order);
  for (const locked of lockedRuleKeys) movable.delete(locked);
  return reorderRuleSlots(order, movable, key, before);
}
