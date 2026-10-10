import assert from "node:assert/strict";
import { chmod, mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";
import { detectTargets } from "../src/targets.js";
import { updateDefaultEnv } from "../src/writer.js";

const run = promisify(execFile);
const CLI = path.resolve("bin/extract-vcap.js");
const tmp = () => mkdtemp(path.join(os.tmpdir(), "cf-vcap-"));
const readJson = async (file) => JSON.parse(await readFile(file, "utf8"));

test("updateDefaultEnv replaces only VCAP_SERVICES and keeps other keys", async () => {
  const dir = await tmp();
  const file = path.join(dir, "default-env.json");
  await writeFile(file, JSON.stringify({ PORT: 3000, destinations: [{ name: "x" }], VCAP_SERVICES: { old: [] } }));

  const result = await updateDefaultEnv(file, { new: [1] });

  assert.equal(result.created, false);
  assert.deepEqual(await readJson(file), { PORT: 3000, destinations: [{ name: "x" }], VCAP_SERVICES: { new: [1] } });
});

test("updateDefaultEnv creates the file and honours dryRun", async () => {
  const dir = await tmp();
  const file = path.join(dir, "sub", "default-env.json");

  assert.equal((await updateDefaultEnv(file, { a: 1 }, { dryRun: true })).created, true);
  await assert.rejects(readFile(file));

  await updateDefaultEnv(file, { a: 1 });
  assert.deepEqual(await readJson(file), { VCAP_SERVICES: { a: 1 } });
});

test("updateDefaultEnv refuses to overwrite invalid JSON", async () => {
  const dir = await tmp();
  const file = path.join(dir, "default-env.json");
  await writeFile(file, "{ not json");

  await assert.rejects(updateDefaultEnv(file, {}), /not valid JSON/);
  assert.equal(await readFile(file, "utf8"), "{ not json");
});

test("detectTargets finds root and router files, skipping node_modules", async () => {
  const dir = await tmp();
  await mkdir(path.join(dir, "app/router"), { recursive: true });
  await mkdir(path.join(dir, "node_modules/pkg"), { recursive: true });
  for (const f of ["default-env.json", "app/router/default-env.json", "node_modules/pkg/default-env.json"]) {
    await writeFile(path.join(dir, f), "{}");
  }

  const found = (await detectTargets(dir)).map((f) => path.relative(dir, f));
  assert.deepEqual(found, ["app/router/default-env.json", "default-env.json"]);
});

test("detectTargets falls back to the root file when none exists", async () => {
  const dir = await tmp();
  assert.deepEqual(await detectTargets(dir), [path.join(dir, "default-env.json")]);
});

test("CLI --write updates root and router using a fake cf binary", async () => {
  const dir = await tmp();
  const bin = path.join(dir, "bin");
  await mkdir(bin);
  const fakeCf = path.join(bin, "cf");
  await writeFile(fakeCf, `#!/bin/sh\necho 'VCAP_SERVICES: {"xsuaa": [{"name": "'"$2"'"}]}'\necho\necho 'VCAP_APPLICATION: {}'\n`);
  await chmod(fakeCf, 0o755);

  const project = path.join(dir, "project");
  await mkdir(path.join(project, "router"), { recursive: true });
  await writeFile(path.join(project, "default-env.json"), '{"PORT": 4004}');
  await writeFile(path.join(project, "router/default-env.json"), "{}");

  const env = { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}` };
  await run(process.execPath, [CLI, "my-app", "--write"], { cwd: project, env });

  assert.deepEqual(await readJson(path.join(project, "default-env.json")), {
    PORT: 4004,
    VCAP_SERVICES: { xsuaa: [{ name: "my-app" }] },
  });
  assert.deepEqual(await readJson(path.join(project, "router/default-env.json")), {
    VCAP_SERVICES: { xsuaa: [{ name: "my-app" }] },
  });

  const { stdout } = await run(process.execPath, [CLI, "my-app", "-s", "-m"], { cwd: project, env });
  assert.equal(stdout.trim(), '{"xsuaa":[{"name":"my-app"}]}');
});
