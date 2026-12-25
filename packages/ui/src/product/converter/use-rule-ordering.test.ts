import { describe, expect, it } from "vitest";
import { reorderRuleSlots } from "./use-rule-ordering";

describe("rule slots", () => {
  const order = ["first", "locked", "other", "second", "third", "special:match"];
  const group = new Set(["first", "second", "third"]);

  it("only permutes the selected group's unlocked slots, in either direction", () => {
    const moved = reorderRuleSlots(order, group, "first", "third");
    expect(moved).toEqual(["second", "locked", "other", "third", "first", "special:match"]);
    expect(reorderRuleSlots(moved, group, "first", "second")).toEqual(order);
  });

  it("ignores locked, missing and unchanged targets", () => {
    for (const to of ["locked", "special:match", "first", "gone"]) {
      expect(reorderRuleSlots(order, group, "first", to)).toBe(order);
    }
    expect(reorderRuleSlots(order, group, "locked", "third")).toBe(order);
    const staleGroup = new Set([...group, "removed"]);
    expect(reorderRuleSlots(order, staleGroup, "first", "removed")).toBe(order);
    expect(reorderRuleSlots(order, staleGroup, "removed", "third")).toBe(order);
  });
});
