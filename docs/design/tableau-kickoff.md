# Tableau kickoff prompt

Paste everything below the line into a new Claude Code chat in the XO project folder.

---

We're building Tableau, the desktop layer of the Ribbon 2 kit. It applies when the kit is Ribbon and the screen is a desktop with a mouse (60rem or wider, fine pointer, hover). On desktop, Tableau relaxes three XO rules:

- Tap targets are no longer a floor. Control sizes come from density dials.
- Shadows and CSS effects are allowed, built from the colour tokens only.
- Shortcut hints sit on the controls they trigger.

It adds 13 density dials with four presets (Roomy, Regular, Compact, Dense), stepped with Alt+- and Alt+=. The phone and the xo, daisy and wa kits must not change.

1. Get the plan. It is `docs/design/tableau-plan.md` on branch `cow/great-heisenberg-742udl`, which isn't merged into `main`. Run `git fetch origin cow/great-heisenberg-742udl` and `git show FETCH_HEAD:docs/design/tableau-plan.md`, then copy it into your working tree at the same path. Commit it with your first phase. Don't merge that branch: its other commits are older Appearance work that `main` has already replaced.
2. Read `CLAUDE.md`, `HANDOFF.md`, `docs/layout.md`, `docs/components.md`, `docs/voice.md` and the last few entries of `docs/decisions.md`. Work from the latest `main`. If `main` has moved past 2.173.0 or D-129, renumber the plan's versions and decisions to follow on from what is there.
3. The design board is "Tableau, components" on the "react components" page of the canvas at https://claude.ai/artifact/J2iLB3ihrfAR9WKHreftAr. It is interactive, so press Play and drag the dials. Treat the plan as the spec, and the board as the picture of what it should look like.
4. Work through phases T1 to T7 in order, committing once per phase. Each phase needs:
   - its tests green;
   - a minor version bump in `app/version.py`;
   - a row in `docs/version-history.md`;
   - its decision in `docs/decisions.md`;
   - its wording in `content/text/*.yaml`, staged before you run the browser tests. Never stage the owner's unstaged edits; use `git add -p` on shared files.
5. Points in the plan that are easy to get wrong:
   - Every Tableau rule is scoped `:root[data-kit="ribbon"][data-desk="tableau"]`.
   - Effects use only the `--tb-*` tokens.
   - Ochre stays attention-only plus the focus ring.
   - Match Alt+- and Alt+= on `e.code` (`Minus`, `Equal`), because Option on a Mac types other characters.
   - The `[data-gal-example]` wrappers must not change (`tests/e2e_r.py` parity).
   - Tableau's dials are separate from `space` and `btnH`.
   - No em or en dashes anywhere. Australian English.
6. Tests:
   - Add `tests/e2e_tableau.py` as described in section 8 of the plan.
   - After each front-end phase, run `make test-api`, `make lint` and `make test-e2e`.
   - Run one lane at a time on the `xo-test` compose project.
   - Check each phase at 1280, 1440, 1920 and 5120 wide, in light and dark, in foliage and space-dark, at Roomy, Regular and Dense, with Effects full and flat.
   - Confirm the phone at 390 is unchanged.
7. Stop and ask me before:
   - changing anything outside the plan's scope;
   - adding a security control;
   - changing a default listed in the plan's "Defaults worth vetoing".
8. When T7 is done, update `HANDOFF.md`. Use the plan's "Defaults worth vetoing" and a short to-do for me (which URLs to open and what to look at). Then report back with:
   - the commits per phase;
   - the test results, including any flaky tests and their reruns;
   - anything you couldn't check by eye.

Start with T1. Before writing code, tell me in a few lines how you'll wire `desk`, `deskFx` and `tb` through `boot.js` `cleanLook()` and `apply()`, and through `web/src/xo/look.ts`.
