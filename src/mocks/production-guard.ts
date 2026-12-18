/**
 * Everything under `src/mocks/` is development/test-only runtime EXCEPT these two small files,
 * which hold the enablement rule and this guard itself and contain no fixtures or MSW code.
 */
const SAFE_MOCK_FILES = new Set(["config.ts", "production-guard.ts"]);

export function isMockRuntimeModule(moduleId: string): boolean {
  const normalized = moduleId.replaceAll("\\", "/").split("?")[0] ?? "";
  if (/(?:^|\/)node_modules\/(?:msw|@mswjs)\//i.test(normalized)) return true;
  const marker = "/src/mocks/";
  const index = normalized.lastIndexOf(marker);
  if (index === -1) return false;
  const rest = normalized.slice(index + marker.length);
  return !SAFE_MOCK_FILES.has(rest);
}

export function findProductionMswModules(moduleIds: readonly string[]): string[] {
  return moduleIds.filter(isMockRuntimeModule);
}
