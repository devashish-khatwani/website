import assert from "node:assert/strict";
import test from "node:test";
import { ESLint } from "eslint";

test("only the evidence helper may take screenshots", async () => {
  const eslint = new ESLint();
  for (const filePath of [
    "tests/e2e/example.spec.ts",
    "tests/e2e/support/evidence.ts",
  ]) {
    const [result] = await eslint.lintText(
      "async function capture(page: Page) { await page.screenshot(); } export { capture };",
      { filePath },
    );
    if (filePath.endsWith(".spec.ts")) {
      assert.equal(result.messages.length, 1);
      assert.match(result.messages[0].message, /Call captureEvidence\(\)/);
    } else assert.deepEqual(result.messages, []);
  }
  const [result] = await eslint.lintText(
    "async function capture(page) { await page.screenshot(); } export { capture };",
    { filePath: "tests/e2e/example.spec.js" },
  );
  assert.equal(result.messages.length, 1);
  assert.match(result.messages[0].message, /Call captureEvidence\(\)/);
});
