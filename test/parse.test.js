import assert from "node:assert/strict";
import { test } from "node:test";
import { extractVcapServices } from "../src/parse.js";

const CF_ENV = `Getting env variables for app my-app in org o / space s as me...
System-Provided:
VCAP_SERVICES: {
  "xsuaa": [
    {
      "name": "my-xsuaa",
      "credentials": { "url": "https://x", "key": "-----BEGIN-----\\nabc\\n-----END-----", "weird": "}{ \\" }" }
    }
  ]
}

VCAP_APPLICATION: {
  "application_name": "my-app"
}

User-Provided:
FOO: bar
`;

test("extracts VCAP_SERVICES, ignoring braces inside strings", () => {
  const vcap = extractVcapServices(CF_ENV);
  assert.equal(vcap.xsuaa[0].name, "my-xsuaa");
  assert.equal(vcap.xsuaa[0].credentials.weird, '}{ " }');
});

test("works when VCAP_SERVICES is the last block", () => {
  assert.deepEqual(extractVcapServices('VCAP_SERVICES: {"a": []}'), { a: [] });
});

test("supports the JSON document layout", () => {
  assert.deepEqual(extractVcapServices('{ "VCAP_SERVICES": {"a": []}, "VCAP_APPLICATION": {} }'), { a: [] });
});

test("fails when the marker is missing", () => {
  assert.throws(() => extractVcapServices("nothing here"), /not found/);
});

test("fails on truncated output", () => {
  assert.throws(() => extractVcapServices('VCAP_SERVICES: {"a": ['), /malformed/);
});
