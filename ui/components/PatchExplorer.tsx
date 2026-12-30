import { useMemo, useState } from "react";
import { experimental_Diff as HostDiff } from "@get-bb/plugin-sdk/app";
import { parsePatch } from "../../core/patch";
import { OpenFileButton, Segmented } from "./codeHealthKit";

const select = "h-7 min-w-0 max-w-full rounded border border-border bg-background px-1 text-xs";

// BB's diff renderer accepts exactly one file. Split only at git headers,
// never at +++/--- lines, which also occur in source code.
export function PatchExplorer({ patch, path, deleted = false }: { patch: string; path?: string; deleted?: boolean }) {
  const files = useMemo(() => {
    const parts = path ? [patch] : patch.split(/(?=^diff --git )/m);
    if (parts.length > 1 && !parts[0]!.startsWith("diff --git ")) parts.shift();
    return parts.map((text) => ({ text, ...parsePatch(text, path) }));
  }, [patch, path]);
  const [index, setIndex] = useState(0);
  const [focus, setFocus] = useState(-1);
  const [view, setView] = useState<"unified" | "split">("unified");
  const file = files[index] ?? files[0]!;
  const hunk = file.hunks[focus];
  const line = (hunk ?? file.hunks[0])?.line;
  const shown = hunk ? file.text.slice(0, file.hunks[0]!.offset) + file.text.slice(hunk.offset, file.hunks[focus + 1]?.offset) : file.text;
  return (
    <div className="min-w-0 border border-border/60 rounded-md">
      <div className="flex min-w-0 flex-wrap items-center gap-2 bg-surface-recessed px-2 py-1 text-xs">
        {files.length > 1 ? (
          <select
            aria-label="Diff file"
            value={files[index] ? index : 0}
            className={select}
            onChange={(e) => {
              setIndex(Number(e.target.value));
              setFocus(-1);
            }}
          >
            {files.map((entry, i) => (
              <option key={i} value={i}>
                {entry.path ?? `File ${i + 1}`}
              </option>
            ))}
          </select>
        ) : (
          !path && <span className="min-w-0 truncate font-mono">{file.path ?? "diff"}</span>
        )}
        {!path && (
          <span className="tabular-nums">
            <span className="text-success">+{file.added}</span> <span className="text-destructive">−{file.removed}</span>
          </span>
        )}
        {file.hunks.length > 1 && (
          <select aria-label="Focus hunk" className={select} value={hunk ? focus : -1} onChange={(e) => setFocus(Number(e.target.value))}>
            <option value={-1}>All {file.hunks.length} hunks</option>
            {file.hunks.map((item, i) => (
              <option key={item.offset} value={i}>
                L{item.line} {item.title.slice(0, 60)}
              </option>
            ))}
          </select>
        )}
        <Segmented
          label="Diff layout"
          value={view}
          onChange={setView}
          options={[
            { value: "unified", label: "Unified" },
            { value: "split", label: "Split" },
          ]}
        />
        {!deleted && !file.deleted && file.path && !file.path.startsWith('"') && (
          <OpenFileButton
            path={file.path}
            line={line && Number.isSafeInteger(line) ? line : null}
            label={`Open current ${file.path}${line ? " at line " + line : ""}`}
          />
        )}
      </div>
      <div key={`${index}:${focus}`} className="min-w-0 max-h-96 overflow-auto text-xs">
        <HostDiff patch={shown} path={file.path ?? "file"} view={view} overflow="scroll" />
      </div>
    </div>
  );
}
