import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Restoring covers only vi.spyOn; resetting also clears the calls and implementations of every vi.fn.
    mockReset: true,
    restoreMocks: true,
    unstubGlobals: true,
    unstubEnvs: true,
    projects: [
      { extends: true, test: { name: "unit", include: ["packages/*/test/unit/**/*.test.ts"] } },
      { extends: true, test: { name: "integration", include: ["packages/*/test/integration/**/*.test.ts"] } },
      // Needs the running, seeded test CCU, so CI doesn't run it.
      { extends: true, test: { name: "e2e", include: ["packages/*/test/e2e/**/*.test.ts"] } },
    ],
    coverage: {
      include: ["packages/*/src/**/*.ts"],
      thresholds: {
        lines: 95,
        functions: 95,
        branches: 95,
        statements: 95,
      },
    },
  },
});
