import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { captureEvidence } from "./support/evidence";

test("runtime copy includes generated text and accessible labels", async ({
  page,
}, testInfo) => {
  await page.setContent(
    '<p title="AI Gateway" aria-label="Control Tower">Control Tower</p><img alt="AI Gateway"><input placeholder="Control Tower">',
  );
  await captureEvidence(page, testInfo, "products");
  await page.setContent(
    "<div id=x></div><script>x.textContent=['Work','OS'].join('')</script>",
  );
  await expect(captureEvidence(page, testInfo, "generated")).rejects.toThrow(
    /UI CODENAME: "WorkOS"/,
  );
  await page.setContent('<button aria-label="open litellm">Glaux</button>');
  await expect(captureEvidence(page, testInfo, "label")).rejects.toThrow(
    /UI CODENAME: "litellm"/,
  );
});

test("Light homepage evidence records the attached PNG", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  await captureEvidence(page, testInfo, "home");
  const [image, record] = testInfo.attachments;
  expect(image?.name).toBe("home.png");
  expect(record?.name).toBe("home.json");
  if (!image?.path || !record?.path) throw new Error("Missing evidence files");
  const png = readFileSync(image.path);
  expect(png.subarray(1, 4).toString()).toBe("PNG");
  expect(process.env.GLAUX_EVIDENCE_RUN).toBeTruthy();
  expect(JSON.parse(readFileSync(record.path, "utf8"))).toEqual({
    run: process.env.GLAUX_EVIDENCE_RUN,
    test: testInfo.titlePath.join(" › "),
    name: "home",
    commit: execFileSync("git", ["rev-parse", "HEAD"], {
      encoding: "utf8",
    }).trim(),
    viewport: page.viewportSize(),
    theme: "light",
    sha256: createHash("sha256").update(png).digest("hex"),
  });
});

for (const [name, problem] of [
  ["media", "prefers-color-scheme is dark"],
  ["class", 'html has class "dark"'],
  ["theme", 'body has data-theme="dark"'],
] as const) {
  test(`refuses dark ${name} before writing evidence`, async ({
    page,
  }, testInfo) => {
    if (name === "media") await page.emulateMedia({ colorScheme: "dark" });
    if (name === "class")
      await page.evaluate(() => document.documentElement.classList.add("dark"));
    if (name === "theme")
      await page.evaluate(() => (document.body.dataset.theme = "dark"));
    await expect(captureEvidence(page, testInfo, name)).rejects.toThrow(
      `EVIDENCE REFUSED (${name}): ${problem}`,
    );
    expect(existsSync(testInfo.outputPath(`${name}.png`))).toBe(false);
    expect(testInfo.attachments).toHaveLength(0);
  });
}
