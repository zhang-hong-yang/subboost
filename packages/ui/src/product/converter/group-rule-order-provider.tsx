"use client";

import type { ReactNode } from "react";
import { useRuleOrdering } from "./use-rule-ordering";
import { GroupRuleOrder } from "./group-order-list";

export function GroupRuleOrderProvider({ children }: { children: ReactNode }) {
  const ordering = useRuleOrdering();
  return <GroupRuleOrder.Provider value={ordering}>{children}</GroupRuleOrder.Provider>;
}
