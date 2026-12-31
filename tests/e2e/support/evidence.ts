import type { Page } from "@playwright/test";

export async function assertPublicCopy(page: Page, name: string) {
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
