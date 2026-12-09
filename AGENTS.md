---
description: Mandatory programming skills and engineering standards for the Talta Crumbs project.
---

# Talta Crumbs — Project Agent Rules

In this project, you **MUST** always use and read the relevant installed programming skills (`SKILL.md`) before planning, writing, editing, debugging, or reviewing code. Never skip reading a required skill.

## 1. Always-On Programming Standards (Load Before Coding)

- **`antislop`** — Core filter. Always load and apply to avoid generic AI slop.
- **`antislop-code`** — Always apply when writing or editing code so comments stay clean and useful (no obvious/AI-slop comments).
- **`ponytail`** — Always apply on coding tasks: prefer the smallest, cleanest change that fully solves the task without over-engineering or bloat.

## 2. UI, Frontend & Copywriting (Load When Touching UI/Pages/Text)

- **`antislop-ui`** — Visual hierarchy, color, components, motion, and page performance.
- **`antislop-layoutmobile`** — Responsive layouts across mobile and desktop (grids, overflow, tap targets).
- **`antislop-human`** — Accessibility, contrast, keyboard navigation, focus states, and interaction affordances.
- **`antislop-copywriting`** — Headlines, microcopy, CTAs, and natural non-AI tone.
- **`modern-web-guidance`** — Modern web platform standards and best practices.

## 3. Engineering Workflow (Superpowers — Load by Phase)

- **Before building new features/components:** load **`brainstorming`**.
- **Before multi-step implementation:** load **`writing-plans`** (and **`executing-plans`** when executing).
- **Before writing feature or bugfix code:** load **`test-driven-development`**.
- **When investigating bugs or test failures:** load **`systematic-debugging`** before proposing fixes.
- **When reviewing or auditing code:** load **`ponytail-review`** / **`ponytail-audit`** or **`requesting-code-review`**.
- **Before claiming work is complete or fixed:** load **`verification-before-completion`** and verify with real command/test output.

## 4. Debugging & Stack-Specific Skills (Load When Applicable)

- **Browser / Web debugging:** `chrome-devtools`, `a11y-debugging`, `debug-optimize-lcp`, `cookie-debugging`, `memory-leak-debugging`.
- **Firebase (if used):** `firebase-basics`, `firebase-auth-basics`, `firebase-firestore`, `firebase-hosting-basics`, `firebase-app-hosting-basics`.
- **Flutter / Dart / Android (if used):** relevant `flutter-*`, `dart-*`, and `android-cli` skills.

## Enforcement

1. At the start of any coding, UI, or debugging task in this workspace, read the matching `SKILL.md` files from your available skills list before making changes.
2. If two skills overlap (for example `ponytail` minimalism vs `superpowers` thoroughness), keep the implementation minimal and clean while still verifying correctness before finishing.
