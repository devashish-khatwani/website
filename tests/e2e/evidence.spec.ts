import { expect, test } from "@playwright/test";
import { assertPublicCopy } from "./support/evidence";

test("runtime copy includes generated text and accessible labels", async ({
  page,
}) => {
  await page.setContent(
    '<p title="AI Gateway" aria-label="Control Tower">Control Tower</p><img alt="AI Gateway"><input placeholder="Control Tower">',
  );
  await assertPublicCopy(page, "products");
  await page.setContent(
    "<div id=x></div><script>x.textContent=['Work','OS'].join('')</script>",
  );
  await expect(assertPublicCopy(page, "generated")).rejects.toThrow(
    /UI CODENAME: "WorkOS"/,
  );
  await page.setContent('<button aria-label="open litellm">Glaux</button>');
  await expect(assertPublicCopy(page, "label")).rejects.toThrow(
    /UI CODENAME: "litellm"/,
  );
});
