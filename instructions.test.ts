import { createFakePluginHost, makePluginAgentConfigurationContext } from "@get-bb/plugin-sdk/testing";
import { describe, expect, it } from "vitest";
import { ACTIONS, COMPONENTS } from "./core/catalog";
import { compile, evaluate, formatDiagnostics, initialState } from "./core";
import { listGallery } from "./data-source";
import { examplesReport } from "./examples";
import { AGENT_INSTRUCTIONS, AGENT_INSTRUCTIONS_WEB_OFF, SYNTAX, WEB_LOOKUPS_OFF } from "./instructions";
import plugin from "./server";

function checkExamples(text: string) {
  const examples = [...text.matchAll(/```ui\n([\s\S]*?)\n```/g)];
  expect(examples, text).toHaveLength(1);
  const compiled = compile(examples[0]![1]!);
  expect(formatDiagnostics(compiled.diagnostics.filter(d => d.severity === "error")), text).toBe("");
  return compiled.program!;
}

describe("agent context", () => {
  it("budgets the human session and leaves workers alone", async () => {
    const host = createFakePluginHost({ pluginId: "genui" });
    await plugin(host.bb);
    const config = (parentThreadId: string | null, audience = "") =>
      host.harness.resolveAgentConfiguration(makePluginAgentConfigurationContext({
        thread: { parentThreadId }, pluginMetadata: { audience }, origin: { pluginId: null },
      }));
    const human = await config(null);
    expect(human.instructions).toBe(AGENT_INSTRUCTIONS);
    expect(human.tools.map(t => t.name)).toEqual(["render_ui", "ui_examples"]);
    for (const tool of human.tools) expect(tool.instructions).toBeNull();
    expect(AGENT_INSTRUCTIONS_WEB_OFF.length + human.tools.map(t => t.description).join("").length).toBeLessThan(2500);
    expect(AGENT_INSTRUCTIONS_WEB_OFF).toContain(WEB_LOOKUPS_OFF);
    expect((await config("thr_parent", "person")).instructions).toBe(AGENT_INSTRUCTIONS);
    const worker = await config("thr_parent");
    expect(worker.tools).toEqual([]);
    expect(worker.instructions).toBeFalsy();
  });

  it("keeps syntax and actions on demand", async () => {
    for (const help of [AGENT_INSTRUCTIONS, SYNTAX]) {
      const program = checkExamples(help);
      expect(evaluate(program, initialState(program)).diagnostics).toEqual([]);
    }
    expect((await examplesReport(["syntax"])).text).toBe(SYNTAX);
    for (const name of Object.keys(ACTIONS)) expect(SYNTAX).toContain(name + "(");
  });

  it("discovers every component and compiles its default example", async () => {
    const index = (await examplesReport(["index"])).text.split(/\s+/);
    for (const name of Object.keys(COMPONENTS)) {
      expect(index).toContain(name);
      const { ok, text } = await examplesReport([name]);
      expect(ok, name).toBe(true);
      expect(text).toContain("## " + name + "(");
      checkExamples(text);
    }
  });

  it("can request each gallery variant directly through the tool's name limit", async () => {
    for (const file of await listGallery()) {
      if (!file.includes("-")) continue;
      const variant = file.slice(0, -3);
      expect(variant.length).toBeLessThanOrEqual(40);
      const result = await examplesReport([variant]);
      expect(result.ok, variant).toBe(true);
      checkExamples(result.text);
    }
  });

  it("offers targeted variants without dumping fixtures, duplicates or whole apps", async () => {
    const reports = await examplesReport(["Tests", "Findings", "Tests"]);
    expect(reports.text).toContain('Load("$BB_THREAD_STORAGE/vitest.json")');
    expect(reports.text).toContain("Findings-eslint");
    expect(reports.text.match(/## Tests\(/g)).toHaveLength(1);
    expect(reports.text.length).toBeLessThan(1600);
    expect((await examplesReport(["Findings-eslint"])).text).toContain('Load("data/eslint.json")');
    expect((await examplesReport(["Tests-gallery"])).text).toContain("Unit tests");
    expect((await examplesReport(["Chart-madeup", "../bad"])).ok).toBe(false);
    const guide = (await examplesReport(["app"])).text;
    expect(guide).toContain("app-cache");
    expect(guide).not.toMatch(/<!doctype/i);
    expect((await examplesReport(["app-cache"])).text).toContain("```app\n");
  });
});
