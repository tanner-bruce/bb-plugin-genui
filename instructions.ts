import { ACTIONS, callSignature, COMPONENTS, type ComponentName } from "./core/catalog";

// Keep frequent, composable components cheap to use. The complete catalog
// remains available through ui_examples, not attached to either tool.
const COMMON = [
  "Table", "Steps", "Badge", "Row", "Metric", "Diagram", "Callout", "Text",
  "Tabs", "Stack", "Details", "KeyValue", "List", "Chart", "Divider", "SegmentedBar",
  "Changes", "Snippet", "Findings", "Tests", "PullRequest", "Acceptance", "Threads",
  "Code", "File", "Sources", "Commits", "Tree", "Image", "Logs", "Provenance",
  "Plan", "Timeline", "Decision", "Status", "Button", "Choice", "Slider", "Select",
] as const satisfies readonly ComponentName[];

const signatures = COMMON.map((name) => callSignature(name, COMPONENTS[name])).join(" · ");

export const AGENT_INSTRUCTIONS = `# BB inline UI
Answer first. In final replies prefer a \`\`\`ui block for comparisons, flows, code or results worth inspecting. Plain prose for simple answers and passing checks. Don't repeat the card.
One statement per line; JS expressions; $n = 5 declares state. One Card:
\`\`\`ui
Card("Review", [Changes(), Steps([{title: "Check diff", status: "current"}])])
\`\`\`
${signatures}
? optional; tone: good|warn|bad|info|neutral. Table rows are arrays. Changes() reads this checkout. Snippet lines start at 1.
Use render_ui for files, inputs or sandboxed HTML apps; put its directive alone on a line instead of the spec. Load("$BB_THREAD_STORAGE/report.json") reads saved output; don't retype it. Label sample data with source: "illustrative".
ui_examples: "index" for all components, "syntax" for inputs/actions, or a name for an example and report capture commands.`;

export const WEB_LOOKUPS_OFF = "Web lookups off: avoid Map, ImageSearch, Gallery searches and remote images.";
export const AGENT_INSTRUCTIONS_WEB_OFF = `${AGENT_INSTRUCTIONS}\n${WEB_LOOKUPS_OFF}`;

export const SYNTAX = `One statement per line. Bare expressions render. Use one Card(title, children).
$x = 8 declares state; name = expr defines a value; f = (a,b) => expr defines a function.
JS expressions incl. ** ?: ?? template strings, arrays, objects, x.y, map/filter/find/join/length; round/fmt(x,d), sum, min, max, abs, entries, sqrt, floor, ceil, clamp, range(a,b,step?).
Named args last. Actions: ${Object.entries(ACTIONS).map(([name, spec]) => callSignature(name, spec)).join(" · ")}. Lists run in order. Send puts text in the user's message.
\`\`\`ui
$n = 5
Card("Estimate", [Slider($n, 1, 10, label: "Seats"), Metric("Monthly", "$" + fmt($n * 12))])
\`\`\`
Load(path) parses JSON/CSV/TSV/JSONL, else text. Load, Snippet and Image read workspace, $BB_THREAD_STORAGE or /tmp. Table/Chart/Metric outside Load: source: "illustrative"|"user-provided"|URL.`;
