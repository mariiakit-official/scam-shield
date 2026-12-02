import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";

const alias = { "@": path.resolve(import.meta.dirname, "web/src"), "@shared": path.resolve(import.meta.dirname, "shared") };

// Two passes over the service tests: on the in-memory repo and on SqlRepo + the real SQL schema (SQLite).
// tests/db/sqlserver.test.ts only runs when SQLSERVER_TESTS=1 (npm run test:sqlserver on your PC).
export default defineConfig({
  resolve: { alias },
  test: {
    reporters: ["default", "junit"],
    outputFile: { junit: "test-results/junit.xml" },
    projects: [
      {
        resolve: { alias },
        test: { name: "unit", include: ["tests/unit/**/*.test.ts", "tests/ai/**/*.test.ts", "tests/db/schema.test.ts", "tests/server/**/*.test.ts"], environment: "node" },
      },
      {
        resolve: { alias },
        test: { name: "authz-memory", include: ["tests/authz/**/*.test.ts"], environment: "node", env: { REPO: "memory" } },
      },
      {
        resolve: { alias },
        test: { name: "authz-sql", include: ["tests/authz/**/*.test.ts"], environment: "node", env: { REPO: "sqlite" } },
      },
      {
        resolve: { alias },
        plugins: [react()],
        test: { name: "ui", include: ["tests/ui/**/*.test.tsx"], environment: "jsdom", setupFiles: ["tests/ui/setup.ts"] },
      },
      {
        resolve: { alias },
        test: { name: "sqlserver", include: ["tests/db/sqlserver.test.ts"], environment: "node" },
      },
    ],
  },
});
