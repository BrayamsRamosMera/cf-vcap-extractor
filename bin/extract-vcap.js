#!/usr/bin/env node

import { execFile } from "node:child_process";
import path from "node:path";
import { parseArgs, promisify } from "node:util";
import { extractVcapServices } from "../src/parse.js";
import { detectTargets, resolveExplicitTargets } from "../src/targets.js";
import { isGitIgnored, updateDefaultEnv } from "../src/writer.js";

const execFileAsync = promisify(execFile);

const USAGE = `Usage: cf-vcap <cf_app_name> [options]

Extracts VCAP_SERVICES from 'cf env <app>'. Without output options it is copied to the clipboard.

Options:
  -w, --write            Update VCAP_SERVICES in the default-env.json files found under the
                         current directory (project root, local router, ...). Creates
                         ./default-env.json if none exists. Other keys are preserved.
  -t, --target <path>    Write only to this file or directory (repeatable). Implies --write.
  -c, --clipboard        Copy to clipboard (default when no other output is selected).
  -m, --minify           Minify the clipboard/stdout output.
  -s, --stdout           Print the JSON to stdout.
  -n, --dry-run          Show what would be written without touching any file.
  -h, --help             Show this help.`;

function fail(message) {
  console.error(message);
  process.exit(1);
}

function parseCli(argv) {
  try {
    return parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        write: { type: "boolean", short: "w" },
        target: { type: "string", short: "t", multiple: true },
        clipboard: { type: "boolean", short: "c" },
        minify: { type: "boolean", short: "m" },
        stdout: { type: "boolean", short: "s" },
        "dry-run": { type: "boolean", short: "n" },
        help: { type: "boolean", short: "h" },
      },
    });
  } catch (err) {
    return fail(`${err.message}\n\n${USAGE}`);
  }
}

async function cfEnv(appName) {
  try {
    const { stdout } = await execFileAsync("cf", ["env", appName], { maxBuffer: 16 * 1024 * 1024 });
    return stdout;
  } catch (err) {
    if (err.code === "ENOENT") throw new Error("cf CLI not found in PATH.");
    throw new Error((err.stderr || err.stdout || err.message).trim());
  }
}

// Legacy behaviour: strips literal "\n" escapes so the one-liner can be pasted as a single line.
const toText = (json, minify) => (minify ? JSON.stringify(json).replace(/\\n/g, "") : JSON.stringify(json, null, 2));

async function writeTargets(vcapServices, { target, "dry-run": dryRun }) {
  const cwd = process.cwd();
  const files = target?.length ? await resolveExplicitTargets(target, cwd) : await detectTargets(cwd);

  for (const file of files) {
    const { created } = await updateDefaultEnv(file, vcapServices, { dryRun });
    const rel = path.relative(cwd, file) || file;
    const verb = dryRun ? (created ? "would create" : "would update") : created ? "created" : "updated";
    console.log(`✅ ${verb}: ${rel}`);

    if (!dryRun && (await isGitIgnored(file)) === false) {
      console.warn(`⚠️  ${rel} contains credentials and is not git-ignored. Add 'default-env.json' to .gitignore.`);
    }
  }
}

const { values, positionals } = parseCli(process.argv.slice(2));

if (values.help) {
  console.log(USAGE);
  process.exit(0);
}
if (positionals.length !== 1) fail(USAGE);

const write = values.write || Boolean(values.target?.length);
const clipboard = values.clipboard || (!write && !values.stdout);

try {
  const vcapServices = extractVcapServices(await cfEnv(positionals[0]));

  if (write) await writeTargets(vcapServices, values);

  if (values.stdout) console.log(toText(vcapServices, values.minify));

  if (clipboard) {
    const { default: clipboardy } = await import("clipboardy");
    await clipboardy.write(toText(vcapServices, values.minify));
    console.log("✅ VCAP_SERVICES copied to clipboard successfully!");
  }
} catch (err) {
  fail(`❌ Error: ${err.message || err}`);
}
