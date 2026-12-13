// Unit tests: pure logic (mapping, import rules), no network. Run with `pnpm test`.
import { defineConfig } from "vitest/config";

export default defineConfig({ test: { include: ["tests/**/*.test.ts"] } });
