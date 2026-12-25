import type { HealthCheckOptions } from "../types/config";

// An explicit undefined clears an override when applying a patch to an existing group.
export const EMPTY_HEALTH_CHECK = {
  testUrl: undefined,
  testInterval: undefined,
  testTimeout: undefined,
  testTolerance: undefined,
  testExpectedStatus: undefined,
  testLazy: undefined,
} satisfies HealthCheckOptions;

export function normalizeGroupTestUrl(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const text = value.trim();
  if (!/^https?:\/\//i.test(text) || /\s/.test(text)) return undefined;
  try {
    const url = new URL(text);
    return url.hostname && !url.username && !url.password ? text : undefined;
  } catch {
    return undefined;
  }
}

function validStatus(value: string) {
  return value === "*" || value.split("/").every((part) => {
    const match = /^([1-5]\d\d)(?:-([1-5]\d\d))?$/.exec(part);
    return match && (!match[2] || match[1] <= match[2]);
  });
}

function integer(value: unknown, min: number, max = 2_147_483_647): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
}

export function normalizeHealthCheckOptions(value: unknown): HealthCheckOptions {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const { testUrl, testInterval, testTimeout, testTolerance, testExpectedStatus, testLazy } = value as Record<string, unknown>;
  const url = normalizeGroupTestUrl(testUrl);
  const status = typeof testExpectedStatus === "string" ? testExpectedStatus.trim() : "";
  return {
    ...(url && { testUrl: url }),
    ...(integer(testInterval, 0) && { testInterval }),
    ...(integer(testTimeout, 1) && { testTimeout }),
    ...(integer(testTolerance, 0, 65535) && { testTolerance }),
    ...(status && validStatus(status) && { testExpectedStatus: status }),
    ...(typeof testLazy === "boolean" && { testLazy }),
  };
}
