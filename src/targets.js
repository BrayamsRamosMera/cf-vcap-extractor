import { readdir, stat } from "node:fs/promises";
import path from "node:path";

export const TARGET_FILE = "default-env.json";
const IGNORED_DIRS = new Set(["node_modules", ".git", "gen", "dist", "mta_archives", "resources"]);
const MAX_DEPTH = 3;

async function walk(dir, depth, found) {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (entry.isFile() && entry.name === TARGET_FILE) {
      found.push(path.join(dir, entry.name));
    } else if (entry.isDirectory() && depth < MAX_DEPTH && !IGNORED_DIRS.has(entry.name)) {
      await walk(path.join(dir, entry.name), depth + 1, found);
    }
  }
}

// Existing default-env.json files under root (project root, local router, etc.).
// If none exists, the project root one is returned so it gets created.
export async function detectTargets(root) {
  const found = [];
  await walk(root, 0, found);
  return found.length ? found.sort() : [path.join(root, TARGET_FILE)];
}

export async function resolveExplicitTargets(paths, cwd) {
  return Promise.all(
    paths.map(async (p) => {
      const abs = path.resolve(cwd, p);
      const isDir = await stat(abs).then((s) => s.isDirectory(), () => p.endsWith("/") || p.endsWith(path.sep));
      return isDir ? path.join(abs, TARGET_FILE) : abs;
    })
  );
}
