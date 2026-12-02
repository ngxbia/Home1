---
name: preflight
description: Run ATLAS/BENCH's full check (typecheck, unit tests, production build), fix what fails, and report.
disable-model-invocation: true
allowed-tools: Bash(npm run *)
---

1. Run `npm run check` (TypeScript + Vitest). If anything fails, find the root cause and fix it. Never weaken a statistics test in `src/domain` to make it pass: those tests encode the product's honesty rules (no summing intensive data, Σ÷Σ ratios, missing ≠ zero).
2. Run `npm run build` and fix any errors.
3. Report: pass/fail for each step, what you changed, and anything that still needs the owner's attention.
