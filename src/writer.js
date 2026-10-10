import { execFile } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const KEY = "VCAP_SERVICES";

async function readJsonIfExists(file) {
  let raw;
  try {
    raw = await readFile(file, "utf8");
  } catch (err) {
    if (err.code === "ENOENT") return { content: {}, existed: false };
    throw err;
  }
  if (!raw.trim()) return { content: {}, existed: true };
  try {
    return { content: JSON.parse(raw), existed: true };
  } catch (err) {
    throw new Error(`${file} is not valid JSON, refusing to overwrite it (${err.message})`);
  }
}

// Replaces only the VCAP_SERVICES key; any other entry (destinations, PORT, ...) is preserved.
export async function updateDefaultEnv(file, vcapServices, { dryRun = false } = {}) {
  const { content, existed } = await readJsonIfExists(file);
  const key = Object.keys(content).find((k) => k.toUpperCase() === KEY) ?? KEY;
  content[key] = vcapServices;

  if (!dryRun) {
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify(content, null, 2) + "\n", { mode: 0o600 });
  }
  return { file, created: !existed };
}

// true = ignored, false = not ignored, null = not in a git repo / git unavailable
export function isGitIgnored(file) {
  return new Promise((resolve) => {
    execFile("git", ["check-ignore", "-q", path.basename(file)], { cwd: path.dirname(file) }, (err) => {
      if (!err) return resolve(true);
      resolve(err.code === 1 ? false : null);
    });
  });
}
