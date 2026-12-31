import js from "@eslint/js";
import astro from "eslint-plugin-astro";
import tseslint from "typescript-eslint";

const CODENAME = "/hermes|litellm|toolhive|skillhub|laminar|workos/i";
const LABEL =
  "/^(aria-label|aria-description|aria-placeholder|title|alt|placeholder|label)$/";
const CODENAME_MESSAGE =
  "UI text names an internal codename (Hermes, LiteLLM, ToolHive, SkillHub, Laminar, WorkOS). " +
  "Use the Glaux product name (Glaux, Control Tower, AI Gateway); visible copy changes need the owner’s OK.";
const CODENAME_SELECTORS = [
  `JSXText[value=${CODENAME}]`,
  `JSXAttribute[name.name=${LABEL}] > Literal[value=${CODENAME}]`,
  `JSXAttribute[name.name=${LABEL}] > JSXExpressionContainer > Literal[value=${CODENAME}]`,
  `JSXAttribute[name.name=${LABEL}] > JSXExpressionContainer > TemplateLiteral > TemplateElement[value.raw=${CODENAME}]`,
  `JSXAttribute[name.name=${LABEL}] > JSXExpressionContainer > ConditionalExpression > Literal[value=${CODENAME}]`,
  `JSXElement > JSXExpressionContainer > Literal[value=${CODENAME}]`,
  `JSXElement > JSXExpressionContainer > TemplateLiteral > TemplateElement[value.raw=${CODENAME}]`,
  `JSXElement > JSXExpressionContainer > ConditionalExpression > Literal[value=${CODENAME}]`,
  `JSXElement > JSXExpressionContainer > LogicalExpression > Literal.right[value=${CODENAME}]`,
].map((selector) => ({ selector, message: CODENAME_MESSAGE }));

export default [
  js.configs.recommended,
  ...tseslint.configs.strict,
  ...astro.configs["flat/recommended"],
  {
    ignores: [
      "dist/",
      ".astro/",
      "node_modules/",
      "playwright-report/",
      "test-results/",
    ],
  },
  {
    files: ["src/**/*.{astro,ts,tsx,jsx}"],
    ignores: ["src/**/*.{test,spec}.*", "src/**/{tests,__tests__}/**"],
    rules: { "no-restricted-syntax": ["error", ...CODENAME_SELECTORS] },
  },
  {
    files: ["tests/**/*.ts"],
    ignores: ["tests/e2e/support/evidence.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            'CallExpression[callee.property.name="screenshot"], CallExpression[callee.property.value="screenshot"]',
          message:
            "Call captureEvidence() from tests/e2e/support/evidence.ts instead of .screenshot(); it checks Light theme and records the run, test and commit.",
        },
      ],
    },
  },
];
