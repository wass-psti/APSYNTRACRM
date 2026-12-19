import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const source = readFileSync(new URL("../apps/FundTracker/react-ui/RequestWizard.tsx", import.meta.url), "utf8");
test("React wizard retains native service markers and distinct row identity", () => {
  for (const marker of ["data-frt-saved-recipient","data-frt-qr-file","data-frt-po-expense","data-frt-draft-status","defaultValue={props.row.amount}","key={row.identity}","number: index + 1","number > 1"]) assert.ok(source.includes(marker), marker);
  assert.doesNotMatch(source, /from ["']solid-js|\brpc\(|localStorage|fetch\(/);
});
