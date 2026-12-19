import assert from "node:assert/strict";
import test from "node:test";
import { mutationRequestError } from "./request-guards.mjs";

function postRequest({ origin = "https://hmax.example", contentType = "application/json", url = "https://hmax.example/api/payments" } = {}) {
  return new Request(url, {
    method: "POST",
    headers: {
      ...(origin === null ? {} : { Origin: origin }),
      ...(contentType === null ? {} : { "Content-Type": contentType }),
    },
  });
}

test("allows same-origin JSON with a charset", () => {
  assert.equal(mutationRequestError(postRequest({ contentType: "Application/JSON; charset=utf-8" })), null);
});

test("rejects a missing origin", () => {
  assert.deepEqual(mutationRequestError(postRequest({ origin: null })), {
    status: 403,
    error: "Cross-origin requests are not allowed.",
  });
});

test("rejects an invalid or different origin", () => {
  for (const origin of ["not-a-url", "https://attacker.example", "https://hmax.example:8443"]) {
    assert.equal(mutationRequestError(postRequest({ origin }))?.status, 403);
  }
});

test("rejects missing and non-JSON content types", () => {
  for (const contentType of [null, "text/plain", "application/jsonp", "application/problem+json"]) {
    assert.equal(mutationRequestError(postRequest({ contentType }))?.status, 415);
  }
});
