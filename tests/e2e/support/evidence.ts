import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";
import type { Page, TestInfo } from "@playwright/test";

async function assertPublicCopy(page: Page, name: string) {
  for (const frame of page.frames()) {
    const term = await frame.evaluate(() => {
      const labels = [
        "aria-label",
        "aria-description",
        "aria-placeholder",
        "title",
        "alt",
        "placeholder",
        "label",
      ];
      const text = [document.title, document.body.innerText];
      for (const attr of labels) {
        for (const element of document.querySelectorAll(`[${attr}]`)) {
          text.push(element.getAttribute(attr) ?? "");
        }
      }
      return text
        .join("\n")
        .match(/\b(Hermes|LiteLLM|ToolHive|SkillHub|Laminar|WorkOS)\b/i)?.[0];
    });
    if (term) {
      throw new Error(
        `UI CODENAME: "${term}" is shown on ${new URL(page.url()).pathname} (capture "${name}"). Glaux screens may say Control Tower or AI Gateway, never an internal codename; fix the product copy that renders it.`,
      );
    }
  }
}

export async function captureEvidence(
  page: Page,
  testInfo: TestInfo,
  name: string,
) {
  const run = process.env.GLAUX_EVIDENCE_RUN;
  if (!run) throw new Error("Missing GLAUX_EVIDENCE_RUN");
  await assertPublicCopy(page, name);
  const problems = await page.evaluate(() => {
    const issues: string[] = [];
    if (matchMedia("(prefers-color-scheme: dark)").matches)
      issues.push("prefers-color-scheme is dark");
    for (const element of [document.documentElement, document.body]) {
      if (element.classList.contains("dark"))
        issues.push(`${element.localName} has class "dark"`);
      if (element.dataset.theme === "dark")
        issues.push(`${element.localName} has data-theme="dark"`);
    }
    return issues;
  });
  if (problems.length) {
    throw new Error(
      `EVIDENCE REFUSED (${name}): ${problems.join(", ")}. Website evidence must be Light theme (glaux-design).`,
    );
  }

  const commit = execFileSync("git", ["rev-parse", "HEAD"], {
    encoding: "utf8",
  }).trim();
  const image = testInfo.outputPath(`${name}.png`);
  const sidecar = testInfo.outputPath(`${name}.json`);
  const png = await page.screenshot({ path: image });
  const record = {
    run,
    test: testInfo.titlePath.join(" › "),
    name,
    commit,
    viewport: page.viewportSize(),
    theme: "light",
    sha256: createHash("sha256").update(png).digest("hex"),
  };
  await writeFile(sidecar, JSON.stringify(record, null, 2));
  await testInfo.attach(`${name}.png`, {
    path: image,
    contentType: "image/png",
  });
  await testInfo.attach(`${name}.json`, {
    path: sidecar,
    contentType: "application/json",
  });
}
