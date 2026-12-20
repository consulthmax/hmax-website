import assert from "node:assert/strict";
import test from "node:test";
import { parseStudentOffset, STUDENT_MAX_OFFSET, STUDENT_PAGE_SIZE } from "./student-pagination.mjs";

test("normalizes student offsets to page boundaries", () => {
  assert.equal(parseStudentOffset("0"), 0);
  assert.equal(parseStudentOffset("99"), 0);
  assert.equal(parseStudentOffset("100"), 100);
  assert.equal(parseStudentOffset("249"), 200);
});

test("bounds invalid and very large student offsets", () => {
  assert.equal(parseStudentOffset("-100"), 0);
  assert.equal(parseStudentOffset("abc"), 0);
  assert.equal(parseStudentOffset("9007199254740992"), 0);
  assert.equal(parseStudentOffset("999999"), STUDENT_MAX_OFFSET);
  assert.equal(STUDENT_PAGE_SIZE, 100);
});
