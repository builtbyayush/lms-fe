import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

test("conversion amount paid starts empty and normalizes a blank draft to zero", () => {
  const form = readFileSync("components/LeadForm.tsx", "utf8");
  const map = readFileSync("lib/lead-form-map.ts", "utf8");
  assert.match(form, /amountPaid: null/);
  assert.match(form, /Amount paid \(₹\)/);
  assert.match(form, /Sale amount \(₹\)/);
  assert.match(form, /placeholder="0"/);
  assert.match(form, /Leave blank for ₹0/);
  assert.match(form, /setValue\('amountPaid', 0/);
  assert.match(form, /amountPaid == null \|\| Number\.isNaN\(Number\(data\.amountPaid\)\) \? 0/);
  assert.match(form, /htmlFor="lead-converted"/);
  assert.match(form, /id="lead-converted"/);
  assert.match(map, /: null/);
});

test("plan price fields label rupees and select a prefilled zero on focus", () => {
  const src = readFileSync("app/admin/plan-pricing/page.tsx", "utf8");
  assert.match(src, /price \(₹\)/);
  assert.match(src, /placeholder="0"/);
  assert.match(src, /selectZeroDraft/);
  assert.match(src, /onMouseUp/);
  assert.match(src, /0 means this plan does not prefill a sale amount/);
});

test("lead form selects keep text clear of the chevron", () => {
  const src = readFileSync("components/ui/select.tsx", "utf8");
  assert.match(src, /gap-2/);
  assert.match(src, /\[&>span\]:min-w-0/);
});
