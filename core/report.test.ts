import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseDataFile } from "./data";
import { toMarkdown } from "./markdown";
import { parsePatch } from "./patch";
import { reportNode, reportView, type ReportView } from "./report";
import type { Value } from "./types";

const fixtures: Partial<Record<ReportView, string[]>> = {
  Tests: ["vitest-report.json", "pytest-junit.xml", "vitest-junit.xml"],
  Findings: ["eslint.json", "eslint.sarif", "tsc.txt", "ruff.json", "oxlint.json", "biome.json", "findings-review.json"],
  Benchmark: ["hyperfine-startup.json", "vitest-bench.json", "device-runs.json"],
  Coverage: ["lcov.info", "coverage.out", "coverage-summary.json", "coverage-py.json"],
  Pipeline: ["gh-run-failed.json", "gh-pr-checks.json"],
  Dependencies: ["npm-audit.json", "npm-outdated.json", "pip-outdated.json", "pnpm-outdated.json"],
  Waterfall: ["python-org.har", "python-org-trace.json"],
  Treemap: ["esbuild-meta.json", "du-node-modules.txt"],
  Logs: ["logs/vitest-run.log", "logs/thumbnailer.jsonl"],
  StackTrace: ["traces/python-chain.txt", "traces/node-cause.txt"],
  Json: ["github-release.json"],
  Rows: ["deploys.json"],
};

describe("Report", () => {
  for (const [view, files] of Object.entries(fixtures)) {
    it.each(files)("routes %s to " + view, (file) => {
      const data = parseDataFile(file, readFileSync(new URL("../gallery/data/" + file, import.meta.url), "utf8"));
      if (!data.ok) throw new Error(data.error);
      const props = { value: data.value, loadedFrom: [file] };
      const type = reportView(props);
      expect(type).toBe(view);
      const markdown = toMarkdown([{ kind: "node", key: "r", type: "Report", props }]);
      expect(markdown).toContain(file.split("/").at(-1));
      if (type !== "Rows") {
        const direct = toMarkdown([reportNode(type, data.value, "r")]);
        expect(direct).not.toBe("");
        expect(markdown).toContain(direct);
      }
    });
  }
  it("handles unknown, mixed and empty data without inventing test outcomes", () => {
    for (const value of [null, {}, { results: [{ id: 2 }] }, [1, 2], [{ a: 1 }, null]]) {
      expect(reportView({ value: value as Value })).toBe("Json");
    }
    for (const value of [[], [{ name: "rollout", status: "failed" }]]) expect(reportView({ value })).toBe("Rows");
    expect(reportView({ value: [{ severity: "low", title: "x" }], view: "rows" })).toBe("Rows");
    expect(reportView({ value: "text", view: "json" })).toBe("Json");
  });
  it("previews rows without dropping later columns or dumping the whole dataset", () => {
    const value = Array.from({ length: 24 }, (_, i): Value => (i === 23 ? { extra: true } : { n: i }));
    const text = toMarkdown([{ kind: "node", type: "Report", key: "r", props: { value } }]);
    expect(text).toContain("first 20 rows");
    expect(text).toContain("extra");
    expect(text).not.toContain("| 22 |");
  });
});

describe("patch navigation", () => {
  it("uses the renamed destination, skips context and counts header-like code", () => {
    const patch = "--- a/old.ts\n+++ b/new file.ts\n@@ -4,2 +8,2 @@ foo\n same\n---old\n+++new\n@@ -20 +24,0 @@ gone\n-gone";
    expect(reportView({ value: patch })).toBe("Diff");
    expect(parsePatch(patch)).toMatchObject({ path: "new file.ts", added: 1, removed: 2, hunks: [{ line: 9 }, { line: 24 }] });
  });
  it("distinguishes deletions and knows the path of a headerless hunk", () => {
    expect(parsePatch("--- a/t\n+++ /dev/null\n@@ -1 +0,0 @@\n-x").deleted).toBe(true);
    expect(parsePatch("@@ -1 +1 @@\n-a\n+b", "src/t.ts").path).toBe("src/t.ts");
  });
});
