#!/usr/bin/env node

import { exec } from "child_process";
import clipboardy from "clipboardy";
import { promisify } from "util";

const execAsync = promisify(exec);
const appName = process.argv[2];
const minifyFlag = process.argv[3]; // New flag argument to indicate if minification is needed

if (!appName) {
  console.error("Usage: cf-vcap <cf_app_name>");
  process.exit(1);
}

if (minifyFlag && minifyFlag !== '-m') {
  console.error("Usage: cf-vcap <cf_app_name> [-m]");
  process.exit(1);
}

try {
  const { stdout } = await execAsync(`cf env ${appName}`);
  const match = stdout.match(/VCAP_SERVICES:\s*({[\s\S]+?})\s*VCAP_APPLICATION:/);

  if (!match) {
    console.error("VCAP_SERVICES not found.");
    process.exit(1);
  }

  const json = JSON.parse(match[1]);
  if (minifyFlag) {
    const minified = JSON.stringify(json).replace(/\\n/g, '');
    await clipboardy.write(minified);
  } else {
    await clipboardy.write(JSON.stringify(json, null, 2));
  }
  console.log("✅ VCAP_SERVICES copied to clipboard successfully!");
} catch (err) {
  console.error("❌ Error:", err.message || err);
}
