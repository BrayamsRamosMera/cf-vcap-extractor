const MARKER = /"?VCAP_SERVICES"?\s*:\s*(?=\{)/;

function findBalancedObjectEnd(text, start) {
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) return i + 1;
  }
  return -1;
}

export function extractVcapServices(cfEnvOutput) {
  const marker = MARKER.exec(cfEnvOutput);
  if (!marker) throw new Error("VCAP_SERVICES not found in 'cf env' output.");

  const start = marker.index + marker[0].length;
  const end = findBalancedObjectEnd(cfEnvOutput, start);
  if (end === -1) throw new Error("VCAP_SERVICES block is incomplete or malformed.");

  return JSON.parse(cfEnvOutput.slice(start, end));
}
