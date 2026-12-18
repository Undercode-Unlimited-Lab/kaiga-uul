import assert from "node:assert/strict";
import test from "node:test";
import { sealSession, unsealSession } from "../src/lib/session-crypto.ts";
import { cleanAttributes } from "../src/lib/utils.ts";

test("sealSession and unsealSession round-trip valid session", () => {
  const sealed = sealSession({ authToken: "jwt.token.value", userId: 3715 });
  const unsealed = unsealSession(sealed);
  assert.deepEqual(unsealed, { authToken: "jwt.token.value", userId: 3715 });
});

test("unsealSession rejects tampered or invalid tokens", () => {
  const sealed = sealSession({ authToken: "jwt.token.value", userId: 3715 });
  assert.equal(unsealSession(sealed.slice(0, -4) + "AAAA"), null);
  assert.equal(unsealSession("invalid"), null);
});

test("cleanAttributes removes empty values and keeps valid primitives", () => {
  assert.deepEqual(
    cleanAttributes({ "5747": "2026-12-18", "5748": "", "5749": 120, "5746": false }),
    { "5747": "2026-12-18", "5749": 120, "5746": false }
  );
});
