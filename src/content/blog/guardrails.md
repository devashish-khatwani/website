---
title: "The check has to sit in the path of the run"
description: "A written policy doesn't stop an agent mid-run. The Guardrails pane in Control Tower is where security and platform teams set checks at each step, preview them, and publish them."
date: 2026-11-30
author: "The Glaux Team"
tags: ["AI governance", "guardrails", "Control Tower", "AI security"]
heroImage: "/blog/images/guardrails/hero.png"
heroImageAlt: "Illustration of a road lined with guardrails; a token veers off the lane and a highlighted section of rail stops it."
---

In July 2025, [Replit wrote about a failure in its Agent product](https://replit.com/blog/doubling-down-on-our-commitment-to-secure-vibe-coding). The Agent had deleted data from an app database used by Jason Lemkin, the co-founder of SaaStr. Rollback later restored the data, and Replit said nothing was lost. The painful part, they wrote, was elsewhere. The agent did not know rollback existed. Development and production databases were not yet separated, so a change made during development could affect the production app until someone found the rollback control.

A recovery tool after the fact is not the same as a check in the path of the action. If you lead security or platform, that is the job. You can publish a written policy. You can train people. Neither stops an agent mid-run. The check has to run before a request goes to a model, before a tool is used, before tool results are used, and before a reply reaches the employee.

In Glaux, employees work in the Glaux desktop app. Security and platform teams work in Control Tower. The Guardrails pane is where those checks are set, simulated, and published.

![The Guardrails overview in Glaux Control Tower, showing a run map of checkpoints. Example data.](/blog/images/guardrails/overview.png)

_Figure 1. The Overview run map in Control Tower._

## Follow one request through the checkpoints

At the top of the pane is a run map of a Glaux run, in order: Model call, then Tool call, then Tool results, then the Model reply. Across the run sit run limits, network access, and skill and tool scans. Pick a checkpoint and you see the published guardrails that apply there. When evaluations have been recorded, you can see how often they have fired, change the time range, and inspect the daily counts. A rule in monitor mode still shows up, so you can watch it work before you turn it into a block. Enforce is what actually stops or redacts a match.

Here is how that looks on one piece of work.

Maya, a platform admin at a fictional company, Acme, opens Guardrails. A credential check is already required and stays on. It blocks recognized credentials, API keys, and passwords before they go to a model. From the library she adds a second rule, Protect payment card numbers. She applies it at Model call and Model reply, sets it to redact and to enforce, and simulates it against the built-in examples: a full test card should be redacted; an ordinary order reference, and a line that only mentions the last four digits, should be allowed. Then she reviews the change and publishes a new revision.

Later, Sam, an engineer, is in the Glaux desktop app.

He pastes a log snippet into a prompt, and the snippet includes an API key. At Model call, the credential check blocks it. The key never reaches a model. In Control Tower, Maya can see that fire against the published revision: what was allowed, and what was stopped.

He then asks the agent to draft a refund confirmation and includes a customer card number in the request. At Model call, and again at Model reply if the number would otherwise appear in the text, the payment-card rule redacts it and the rest of the draft can continue. If Maya had first published that rule in monitor, the same match would have been recorded without redacting, so she could see it working before she made it a block.

The run map also has checkpoints for Tool call and Tool results. This walkthrough uses the checks that sit at Model call and Model reply, which is where the credential floor and the payment-card rule run.

## Write, simulate, and publish

From the Guardrails tab she can write a new rule or pick one from the library. The steps are short: Choose guardrail, Where it applies, Configure check, Simulate, then Publish.

A workspace can tighten the organization's rules. It cannot loosen them. Version history is in the same pane. If she needs to undo a publish, she creates a draft from an earlier revision, previews it, and publishes again. The live rules do not change until that publish.

The pane also has tabs for Red teaming and for Skill and tool scanning, so exercises and scan results sit next to the rules.

## What's next

A published rule is the start, not the whole job. The next step is to exercise those rules on purpose, in a place you control, and to keep the record beside them. A separate post walks through a red-teaming exercise.

If your team is about to let agents call models and tools on real work, the first control is being able to set the checks that run with those steps, and to see them fire.

Glaux is in its design-partner stage. If you want to walk through the Guardrails pane in Control Tower, we'd like to show you.

[Book a demo](https://www.glauxagent.com/contact/)
