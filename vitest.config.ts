import path from "path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
    },
  },
  test: {
    environment: "node",
    include: [
      "tests/unit/**/*.test.ts",
      "tests/components/**/*.test.tsx",
      "tests/integration/**/*.test.ts",
    ],
    reporters: ["default", "json"],
    outputFile: {
      json: "test-results/vitest-results.json",
    },
    coverage: {
      provider: "v8",
      reporter: ["text", "html", "json-summary"],
      reportsDirectory: "coverage",
      include: [
        "lib/**/*.ts",
        "components/customer/**/*.tsx",
        "components/modals/RoomTypeModal.tsx",
        "components/modals/RoomModal.tsx",
        "components/modals/ServiceModal.tsx",
        "components/modals/TourModal.tsx",
        "components/modals/FeatureModal.tsx",
        "components/staff/StatusBadge.tsx",
        "components/staff/Pagination.tsx",
        "components/staff/FilterBar.tsx",
        "components/staff/ErrorBanner.tsx",
        "components/staff/EmptyState.tsx",
        "components/staff/SectionCard.tsx",
        "components/staff/usePagination.ts",
        "components/shared/DeleteDialog.tsx",
        "app/api/**/*.ts",
      ],
      exclude: ["**/*.d.ts", "lib/supabaseClient.ts"],
      thresholds: {
        statements: 70,
        branches: 70,
        functions: 70,
        lines: 70,
      },
    },
  },
});
