---
name: next-milestone
description: Pick up the next unfinished milestone in docs/ROADMAP.md (or the one named in the arguments), plan it, build it, verify it and tick it off.
disable-model-invocation: true
---

Work on ATLAS/BENCH's roadmap. Target: $ARGUMENTS (if empty, the first milestone in `docs/ROADMAP.md` with unchecked items).

1. **Load context.** Read `CLAUDE.md`, `docs/ROADMAP.md`, and the docs the milestone relies on (`docs/PRD.md` for UI, `docs/DATA.md` for data, `docs/ARCHITECTURE.md` for structure). For UI milestones, read the relevant parts of `docs/reference/prototype.html`, which is the behavioural and visual reference.
2. **Check for owner decisions.** If any item in the milestone is marked ❓, stop and ask the owner the question in plain language, with 2–3 concrete options and your recommendation. Build the other items meanwhile only if they don't depend on the answer.
3. **Plan.** List the files you will add or change, the tests you will add, and any new dependency (with why). Show the plan before starting a large change.
4. **Build in slices.** Keep each slice small enough to verify. All statistics come from `src/domain`; if a new calculation is needed, add it there with a test first.
5. **Verify.** Run `npm run check` and fix failures. For UI work, run `npm run dev`, exercise every interaction the milestone lists, and compare with the prototype side by side. Check the browser console is clean.
6. **Record.** Tick the finished checkboxes in `docs/ROADMAP.md`; add a dated line to its Decisions log for each judgment call or deliberate deviation from the prototype.
7. **Commit** with a clear message per slice.
8. **Report** to the owner in plain language: what now works, what to try, anything left open.
