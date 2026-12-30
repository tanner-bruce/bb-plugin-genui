import { Fragment, useContext, useDeferredValue, useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import type { Fields } from "../../core/perf-units";
import { field, fieldText, reportColumns, reportNode, reportView } from "../../core/report";
import { sourceCaption } from "../../core/source";
import { RenderNode } from "../render";
import { NodeKeyContext } from "../runtime";
import { formatNumber, type Props } from "../values";
import { OpenFileButton, ReportPathsContext, Segmented, useWorkspaceRoot } from "./codeHealthKit";
import { FOCUS_RING } from "./inputs";
import { Json } from "./Json";
import { SourceLine } from "./source";

const PAGE = 20;
const WIDTH = 10;
const action = cn(
  "cursor-pointer rounded px-1.5 py-1 text-xs hover:bg-state-hover disabled:cursor-default disabled:opacity-40",
  FOCUS_RING,
);
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
type Sort = { column: string; descending: boolean };

export function Report({ props }: { props: Props }) {
  const key = useContext(NodeKeyContext);
  const detected = useMemo(() => reportView(props), [props]);
  const [raw, setRaw] = useState(false);
  const caption = sourceCaption(props);
  const view = raw ? "Json" : detected;
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        {caption && <SourceLine caption={caption} />}
        {detected !== "Json" && (
          <Segmented
            label="Report view"
            value={view}
            onChange={(next) => setRaw(next === "Json")}
            options={[
              { value: detected, label: detected },
              { value: "Json", label: "Raw data" },
            ]}
          />
        )}
      </div>
      <div hidden={raw && detected !== "Json"} className="min-w-0">
        {detected === "Rows" ? (
          <Records rows={props.value as readonly Fields[]} />
        ) : (
          <RenderNode node={reportNode(detected, props.value ?? null, key)} />
        )}
      </div>
      {raw && detected !== "Json" && <Json props={{ value: props.value ?? null }} />}
    </div>
  );
}

// Show all keys in the detail, but keep the DOM bounded even for sparse data.
function Records({ rows }: { rows: readonly Fields[] }) {
  const [query, setQuery] = useState("");
  const search = useDeferredValue(query.trim().toLowerCase());
  const [sort, setSort] = useState<Sort | null>(null);
  const [page, setPage] = useState(0);
  const [columnPage, setColumnPage] = useState(0);
  const [expanded, setExpanded] = useState<number | null>(null);
  const columns = useMemo(() => reportColumns(rows), [rows]);
  const offset = Math.min(columnPage, Math.max(0, Math.ceil(columns.length / WIDTH) - 1)) * WIDTH;
  const visible = columns.slice(offset, offset + WIDTH);
  const matched = useMemo(() => {
    const indices: number[] = [];
    rows.forEach((row, i) => {
      if (!search || Object.values(row).some((v) => fieldText(v).toLowerCase().includes(search))) indices.push(i);
    });
    return indices;
  }, [rows, search]);
  const ordered = useMemo(() => {
    if (!sort) return matched;
    // Prepare each sort key once. Missing values sort last in both directions.
    const keys = matched.map((index) => {
      const v = field(rows[index]!, sort.column);
      return { index, v: typeof v === "object" && v !== null ? fieldText(v) : v };
    });
    return keys
      .sort(({ v: a }, { v: b }) => {
        if (a === null || b === null) return Number(a === null) - Number(b === null);
        const result = typeof a === "number" && typeof b === "number" ? a - b : collator.compare(String(a), String(b));
        return sort.descending ? -result : result;
      })
      .map((item) => item.index);
  }, [rows, matched, sort]);
  // Each non-negative numeric column uses its own zero-based scale across
  // all rows, never just the current page or search matches.
  const scales = useMemo(
    () =>
      columns.slice(offset, offset + WIDTH).map((key) => {
        let max = 0;
        for (const row of rows) {
          const value = field(row, key);
          if (value === null) continue;
          if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return null;
          max = Math.max(max, value);
        }
        return max || null;
      }),
    [rows, columns, offset],
  );
  const start = Math.min(page, Math.max(0, Math.ceil(ordered.length / PAGE) - 1)) * PAGE;
  if (!rows.length) return <p className="m-0 text-sm text-muted-foreground">No rows in this report.</p>;
  return (
    <div className="flex min-w-0 flex-col gap-2 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          aria-label="Filter rows"
          placeholder="Filter all fields…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(0);
            setExpanded(null);
          }}
          className={cn("h-8 min-w-0 flex-1 rounded-md border border-border bg-background px-2", FOCUS_RING)}
        />
        <span role="status" className="tabular-nums text-muted-foreground">
          {formatNumber(ordered.length)} of {formatNumber(rows.length)} rows
        </span>
        {query && (
          <button
            type="button"
            className={action}
            onClick={() => {
              setQuery("");
              setPage(0);
            }}
          >
            Clear
          </button>
        )}
      </div>
      {columns.length > WIDTH && (
        <div className="flex items-center gap-2">
          <button type="button" className={action} disabled={!offset} onClick={() => setColumnPage(offset / WIDTH - 1)}>
            Previous columns
          </button>
          {offset + 1}–{offset + visible.length} of {columns.length}
          <button
            type="button"
            className={action}
            disabled={offset + WIDTH >= columns.length}
            onClick={() => setColumnPage(offset / WIDTH + 1)}
          >
            Next columns
          </button>
        </div>
      )}
      {ordered.length === 0 ? (
        <p className="m-0 text-muted-foreground">No matching rows. Try another filter.</p>
      ) : (
        <div className="min-w-0 overflow-x-auto">
          <table aria-label="Report rows" className="w-full border-collapse text-left tabular-nums">
            <thead>
              <tr>
                <th scope="col" className="font-normal text-muted-foreground">
                  Row
                </th>
                {visible.map((key, i) => {
                  const active = sort?.column === key;
                  return (
                    <th
                      key={key}
                      scope="col"
                      aria-sort={!active ? "none" : sort.descending ? "descending" : "ascending"}
                      className={cn("whitespace-nowrap font-medium", scales[i] && "text-right")}
                    >
                      <button
                        type="button"
                        className={action}
                        title={scales[i] ? `Sort by ${key}. Bars: 0 to ${scales[i]} across this column` : `Sort by ${key}`}
                        onClick={() => {
                          setSort(active && sort.descending ? null : { column: key, descending: active });
                          setPage(0);
                        }}
                      >
                        {key || "(blank)"}
                        <span aria-hidden>{active ? (sort.descending ? " ↓" : " ↑") : " ↕"}</span>
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {ordered.slice(start, start + PAGE).map((index) => {
                const row = rows[index]!;
                const open = expanded === index;
                return (
                  <Fragment key={index}>
                    <tr className="border-t border-border/60 hover:bg-state-hover">
                      <td>
                        <button
                          type="button"
                          aria-expanded={open}
                          aria-label={`Inspect row ${index + 1}`}
                          className={action}
                          onClick={() => setExpanded(open ? null : index)}
                        >
                          {open ? "▾" : "▸"} {index + 1}
                        </button>
                      </td>
                      {visible.map((key, i) => {
                        const value = field(row, key);
                        const max = scales[i];
                        const text = fieldText(value);
                        return (
                          <td key={key} className={cn("relative px-2 py-2", typeof value === "number" && "text-right")}>
                            {max && typeof value === "number" ? (
                              <span aria-hidden className="absolute inset-x-2 bottom-0 h-0.5">
                                <span
                                  className="block h-full bg-[#0f62fe] dark:bg-[#78a9ff]"
                                  style={{ width: `${(value / max) * 100}%` }}
                                />
                              </span>
                            ) : null}
                            <div className="max-w-52 truncate" title={text.slice(0, 512)}>
                              {value === null ? "—" : text.slice(0, 512)}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                    {open && (
                      <tr>
                        <td colSpan={visible.length + 1} className="bg-surface-recessed p-2">
                          <RecordDetail row={row} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {ordered.length > PAGE && (
        <div className="flex items-center justify-end gap-2 tabular-nums">
          <button type="button" className={action} disabled={!start} onClick={() => setPage(start / PAGE - 1)}>
            Previous
          </button>
          {start + 1}–{Math.min(start + PAGE, ordered.length)}
          <button type="button" className={action} disabled={start + PAGE >= ordered.length} onClick={() => setPage(start / PAGE + 1)}>
            Next
          </button>
        </div>
      )}
    </div>
  );
}

function RecordDetail({ row }: { row: Fields }) {
  const path = row.file ?? row.path ?? row.filePath ?? row.filename;
  const line = typeof row.line === "string" || typeof row.line === "number" ? Number(row.line) : NaN;
  const root = useWorkspaceRoot(typeof path === "string" && path.startsWith("/"));
  return (
    <>
      {typeof path === "string" && (
        <ReportPathsContext value={{ root, common: "" }}>
          <OpenFileButton path={path} line={Number.isSafeInteger(line) && line > 0 ? line : null} />
        </ReportPathsContext>
      )}
      <Json props={{ value: row }} />
    </>
  );
}
