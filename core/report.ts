// Prefer distinctive shapes over trying each permissive parser in turn.
// Both the interactive renderer and plain markdown use this selection.
import { COMPONENTS } from "./catalog";
import { isCoveragePy, isGoProfile, isIstanbulSummary, isLcov } from "./coverage";
import { isEslintResults, isRuff, isTscText } from "./findings";
import { objectFields, type Fields } from "./perf-units";
import type { UiNode, Value } from "./types";

const first = (value: Value | undefined) => (Array.isArray(value) ? objectFields(value[0]) : null);

function detect(value: Value, path: string) {
  if (typeof value === "string") {
    if (isGoProfile(value) || isLcov(value)) return "Coverage";
    if (/^diff --git |^@@ -\d+(?:,\d+)? \+\d+(?:,\d+)? @@/m.test(value)) return "Diff";
    if (/TS\d+:/.test(value) && isTscText(value)) return "Findings";
    if (
      /^\d+\t\S/.test(value) &&
      value
        .trim()
        .split("\n", 5)
        .every((line) => /^\d+\t/.test(line))
    )
      return "Treemap";
    if (/^Traceback \(most recent call last\):|^[ \t]+at .+:\d+:\d+\)?$/m.test(value)) return "StackTrace";
    return "Logs";
  }
  if (Array.isArray(value)) {
    // .xml is parsed by Load exclusively as JUnit, including empty suites.
    if (/\.xml$/i.test(path)) return "Tests";
    const row = first(value);
    if (!row) return value.length ? "Json" : "Rows";
    if (isEslintResults(value as Value) || isRuff(value) || (row.severity && row.title)) return "Findings";
    if (row.name && row.bucket && row.state) return "Pipeline";
    if (row.name && (row.latest_version || (row.current && row.latest))) return "Dependencies";
    if (row.name && typeof row.before === "number" && typeof row.after === "number") return "Benchmark";
    if (
      row.name &&
      typeof row.status === "string" &&
      /^(passed|failed|skipped|todo|error)$/.test(row.status) &&
      ("suite" in row || "ms" in row || "file" in row)
    )
      return "Tests";
    if (("level" in row || "severity" in row) && ("msg" in row || "message" in row)) return "Logs";
    return value.every((item) => objectFields(item) !== null) ? "Rows" : "Json";
  }
  const obj = objectFields(value);
  if (!obj) return "Json";
  if (Array.isArray(obj.testResults)) return "Tests";
  if (isIstanbulSummary(obj) || isCoveragePy(obj)) return "Coverage";
  if (
    Array.isArray(obj.diagnostics) ||
    Array.isArray(obj.findings) ||
    isEslintResults(obj.results) ||
    (Array.isArray(obj.runs) && (first(obj.runs)?.tool || (typeof obj.$schema === "string" && obj.$schema.includes("sarif"))))
  )
    return "Findings";
  if (Array.isArray(obj.jobs) && ("conclusion" in obj || "status" in obj)) return "Pipeline";
  if (Array.isArray(obj.traceEvents) || Array.isArray(objectFields(obj.log)?.entries)) return "Waterfall";
  if (objectFields(obj.inputs) && objectFields(obj.outputs)) return "Treemap";
  if (
    (first(obj.results)?.command && typeof first(obj.results)?.mean === "number") ||
    first(obj.files)?.groups ||
    (obj.metrics && Array.isArray(obj.runs))
  )
    return "Benchmark";
  if (obj.auditReportVersion || (obj.vulnerabilities && obj.metadata)) return "Dependencies";
  const packages = Object.values(obj);
  if (
    packages.length &&
    packages.every((item) => {
      const pkg = objectFields(item);
      return pkg && ("current" in pkg || "wanted" in pkg) && "latest" in pkg;
    })
  )
    return "Dependencies";
  return "Json";
}

export type ReportView = ReturnType<typeof detect>;

export function reportView(props: Fields): ReportView {
  const value = props.value ?? null;
  if (props.view === "json") return "Json";
  if (props.view === "rows") return Array.isArray(value) && value.every((item) => objectFields(item)) ? "Rows" : "Json";
  const paths = props.loadedFrom;
  return detect(value, Array.isArray(paths) && paths.length === 1 ? String(paths[0]) : "");
}

// Existing components own parsing, interactions and fallback formatting.
// Only the catalog can name the renderer and its first parameter.
export function reportNode(type: Exclude<ReportView, "Rows">, value: Value, key: string): UiNode {
  return { kind: "node", type, key, props: { [COMPONENTS[type].params[0].name]: value } };
}

export function reportColumns(rows: readonly Fields[]): string[] {
  const columns = new Set<string>();
  for (const row of rows) for (const key of Object.keys(row)) columns.add(key);
  return [...columns];
}

export function field(row: Fields, key: string): Value {
  return Object.hasOwn(row, key) ? row[key]! : null;
}

export function fieldText(value: Value): string {
  return value === null ? "" : typeof value === "object" ? JSON.stringify(value) : String(value);
}
