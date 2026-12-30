export interface Hunk {
  readonly line: number;
  readonly title: string;
  readonly offset: number;
}

// Only count +/- inside hunks. A line starting with "++" in the code
// appears as "+++" in a patch and is not a new file header.
export function parsePatch(patch: string, knownPath?: string) {
  const hunks: Hunk[] = [];
  let path = knownPath;
  let deleted = false;
  let added = 0;
  let removed = 0;
  let next = 0;
  let changed = false;
  let offset = 0;
  for (const line of patch.split("\n")) {
    const header = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@(.*)/.exec(line);
    if (header) {
      next = Number(header[1]);
      changed = false;
      hunks.push({ line: Math.max(1, next), title: header[2]!.trim(), offset });
    } else if (!hunks.length) {
      if (!path && line.startsWith("--- a/")) path = line.slice(6).split("\t")[0]!.trim();
      if (line.startsWith("+++ ")) {
        const target = line.slice(4).split("\t")[0]!.trim();
        deleted = target === "/dev/null";
        if (!knownPath && !deleted) path = target.replace(/^b\//, "");
      } else if (line.startsWith("deleted file mode ")) deleted = true;
      else if (!knownPath && line.startsWith("rename to ")) path = line.slice(10);
      else if (!path) path = /^diff --git a\/.+? b\/(.+)$/.exec(line)?.[1];
    } else if (line.startsWith(" ")) {
      next++;
    } else if (line.startsWith("+") || line.startsWith("-")) {
      if (!changed) {
        const last = hunks.length - 1;
        hunks[last] = { ...hunks[last]!, line: Math.max(1, next) };
        changed = true;
      }
      if (line.startsWith("+")) {
        added++;
        next++;
      } else removed++;
    }
    offset += line.length + 1;
  }
  return { path, deleted, added, removed, hunks };
}
