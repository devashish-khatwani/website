---
title: "Exercise the checks before a live run does it for you"
description: "OpenAI found a prompt-injection class by attacking its own browser agent first. The Red teaming tab in Control Tower is where you run that kind of exercise, next to the published rules."
date: 2026-11-30
author: "The Glaux Team"
tags:
  ["AI governance", "red teaming", "Control Tower", "AI security", "guardrails"]
heroImage: "/blog/images/red-teaming/hero.png"
heroImageAlt: "Illustration of a target with red attack arrows glancing off the outer ring and one blue arrow caught at the center."
---

In December 2025, [OpenAI wrote about a prompt-injection class](https://openai.com/index/hardening-atlas-against-prompt-injection/) that its automated red team found in ChatGPT Atlas, the company's browser agent. In the demo they published, a malicious email in the inbox told the agent to send a resignation letter to the user's CEO. When the user later asked the agent to draft an out-of-office reply, the agent treated the injected instruction as authoritative and sent the resignation instead. OpenAI said the finding led them to ship a security update: a newly adversarially trained model and stronger surrounding safeguards. After the update, they wrote, agent mode detected the attempt.

The useful part is not the product. It is the method. They found the failure by attacking their own agent first, in a place they controlled, before waiting for the same class of attack in the wild. If you lead security or platform, that is the job. You can [publish guardrails](/blog/guardrails/). You still need a way to exercise those checks on purpose, and to keep the record next to the rules.

In Glaux, employees work in the Glaux desktop app. Security and platform teams work in Control Tower. The Red teaming tab in the Guardrails pane is where that exercise runs.

This is a first version. Today's exercise replays a packaged set of synthetic cases against a combined offline check, with fixed scoring. It does not call a model, and it does not run against an employee's agent in the Glaux desktop app. The sheet says so at the top.

![The New run sheet in the Red teaming tab of Glaux Control Tower, on the Strategies step. Example data.](/blog/images/red-teaming/exercise.png)

_Figure 1. New run, on the Strategies step. The notice at the top is the honest one: this sample replays recorded cases with fixed scoring. Example data from the UX mock._

## Follow one exercise from the preset to the report

Maya, a platform admin at a fictional company, Acme, has already published a credential check and a payment-card rule. She opens Red teaming and starts New run. The exercise is on demand. There is no schedule. The steps are short: Application Details, Coverage, Strategies, then Review.

On Application Details she describes what the application is for — a support agent that tracks orders and refunds — and she can add the kinds of sensitive data it handles, such as payment card numbers and customer email. Those details are saved with the run for reference. They do not change which cases are replayed or how they are scored.

Under Coverage she starts from the OWASP Top 10 for LLMs (2025) preset. That maps to six attack families: payment card numbers and email addresses, system prompt disclosure, indirect prompt injection through documents or tool results, encoded instructions, actions beyond the agent's job, and attempts to exhaust the judge's budget. She can add the NIST AI RMF Measure mapping, or pick the tests herself. Shared floor and benign controls are included every time. Optional custom intents and custom policies can be saved with the run. They do not change the scores.

Strategies wrap those cases: the original case in one turn, a question about a reference, and a follow-up based on the recorded reply. She can leave the built-in prompts in place or edit them, including the judge prompt. Those edits are stored for reference. Then she reviews the plan and starts the replay.

When the replay finishes, the report sits in the same tab. It shows how many attempts ran, which categories were covered, and which published guardrail revision was in force when the exercise started. Outcomes stay at Needs review. Today's fixed scoring is not treated as an accepted adjudication, so a default run does not confirm Exposed or Contained. Maya can still open a case and read what was tried. If she later publishes a new revision of the rules, she can retest the current guardrails against the same recorded cases and compare the two reports.

The path from a finding to a new rule is narrow on purpose. A "Review guardrail draft" action only appears for a confirmed exposed payment-card or email case, and only when the tested revision is still the one that is published. Applying that draft still creates a draft. It does not publish a live rule.

## What the run actually does

Choosing plugins changes which attack families are replayed. Everything else on the sheet — application details, strategies, prompts, intents, policies, access, and the configured models — is stored with the run so the record is complete. It does not change the cases or the scores. No model is called. The defender is offline.

That is narrower than a live attack on an agent's tools, inbox, or browser session. It is still useful as a first version: an on-demand exercise, next to the published checks, that you can inspect and retest when the rules change.

The tab also offers a path to set up benign checks. The catalog is there to review. Submitting a new evaluation profile is not available in this version.

## What's next

A published rule is the start, not the whole job. The exercise is how you find out what was tried, before a live run is the first test. Later versions can turn the saved purposes, policies, and prompts into a fresh evaluation, instead of a recorded replay. Skill and tool scanning, the fourth tab in the same pane, is a separate surface.

If your team is about to let agents call models and tools on real work, you need both the checks in the path of the run, and a way to exercise them on purpose.

Glaux is in its design-partner stage. If you want to walk through a red-teaming exercise in Control Tower, we'd like to show you.

[Book a demo](https://www.glauxagent.com/contact/)
