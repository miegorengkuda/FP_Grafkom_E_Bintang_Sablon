import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const frontendRoot = resolve(import.meta.dirname, "..");
const sourceRoot = join(frontendRoot, "src");

function collectSourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      return collectSourceFiles(path);
    }
    return entry.isFile() && /\.(ts|tsx)$/.test(entry.name) ? [path] : [];
  });
}

const sourceFiles = collectSourceFiles(sourceRoot);

describe("browser bundle guard", () => {
  it("finds the browser sources", () => {
    expect(sourceFiles.length).toBeGreaterThan(0);
  });

  it("keeps the model out of the browser sources", () => {
    for (const file of sourceFiles) {
      const content = readFileSync(file, "utf8");
      expect(content, file).not.toContain("flux-2-klein");
    }
  });

  it("keeps the worker bindings out of the browser sources", () => {
    const forbidden = [
      "env.AI",
      "env.IMAGES",
      "env.LOGO_RATE_LIMITER",
      "wrangler",
      "workers-types",
    ];
    for (const file of sourceFiles) {
      const content = readFileSync(file, "utf8");
      for (const needle of forbidden) {
        expect(content, `${file} must not mention ${needle}`).not.toContain(
          needle,
        );
      }
    }
  });

  it("keeps the worker sources out of the browser sources", () => {
    for (const file of sourceFiles) {
      const content = readFileSync(file, "utf8");
      expect(content, file).not.toMatch(/from\s+["'][^"']*\/api\//);
    }
  });

  it("keeps credentials out of the browser sources", () => {
    const forbidden = ["API_TOKEN", "API_KEY", "SECRET", "Bearer ", "account_id"];
    for (const file of sourceFiles) {
      const content = readFileSync(file, "utf8");
      for (const needle of forbidden) {
        expect(content, `${file} must not mention ${needle}`).not.toContain(
          needle,
        );
      }
    }
  });
});
