# Adopt standard Material 3 for Intro

**Status:** Visual direction accepted. Library acceptance remains conditional on the Tauri/WebKit verification.

**Date:** 2026-10-16

**Item:** U-F0-1, Intro’s Material 3 migration plan §§0.1–0.2 (effort estimates from v3.8)

**Companions:** [Branding](../reference/branding.md) · [Stack](../design/STACK.md) · [ADR 004](./004-checkpoint-fase-0.md) · [Original decision record](https://github.com/JordyNicholas/Intro/blob/4d7c7c162ccffa3974ee5221b192420a27fe8525/docs/decisions/003-material-3-padrao.md)

PRs #74 and #79 record the decisions and verification conditions as they stood at the time. They changed documentation.

| Decision                                                                                 | At review | At merge              | Tauri/WebKit verification                                                           |
| ---------------------------------------------------------------------------------------- | --------- | --------------------- | ----------------------------------------------------------------------------------- |
| Standard Material 3 visual roles, sans-serif Roboto Flex, and Intro’s existing blue seed | Proposed  | **Accepted** by Jordy | Visual decision stays accepted                                                      |
| Path A, Bits UI plus Intro components and Material Color Utilities                       | Proposed  | **Proposed**          | Accept after the gate passes, or record the unverified status in a short ADR update |

## Context

Intro is an MIT-licensed open-source application. Its original ink-on-vellum UI used 2px corners, sparse cards, and Newsreader for the brand and interface. Material 3 gives contributors familiar control, elevation, and typography conventions. This ADR records the visual decision and the component-library spike. [Stack](../design/STACK.md)

## Decision

Jordy chose standard Material 3 on October 16, 2026. Use the Material 3 shape scale, tonal containers, elevation, error containers, cards, and floating action buttons where the interaction calls for them. Use self-hosted Roboto Flex under OFL-1.1 for UI typography. Derive tonal roles from Intro’s steel blue seed, `#1e4d6b`. The generated primary role is a tonal output of that seed. Branding rules 1, 2, 3, and 5 continue to apply. [Branding](../reference/branding.md)

Jordy chose **Path A** at about 16:51 BRT that day, accepting an estimated 8.2 additional workdays to avoid licensing concerns. The formal license opinion was still pending. Path A’s technical gate is Q-F0-T. Wordmark and favicon typography, document typography, and the final license opinion were open questions at the decision date. [Review criteria](#review-criteria)

## Alternatives considered

| Path                                                  | Treatment                                                                  | Decision                                                       |
| ----------------------------------------------------- | -------------------------------------------------------------------------- | -------------------------------------------------------------- |
| A, Material 3 roles with the original visual identity | 2px corners, sparse cards, Newsreader UI, and the original error treatment | Jordy rejected this visual option on October 16                |
| B, standard Material 3 visuals                        | Standard roles and Roboto Flex, with the Intro color seed                  | Accepted                                                       |
| Original kit                                          | Retain ink-on-vellum styling throughout                                    | Superseded by visual option B                                  |
| SMUI or `@material/web`                               | SMUI uses Material 2, and `@material/web` is in maintenance mode           | Dropped before the spike                                       |
| B′, `m3-svelte`                                       | Ready-made Material 3 component library                                    | Structural Tabs accessibility failure in the spike             |
| Hybrid                                                | Vendor visual components and use Bits UI or Intro components where needed  | Dropped due to dependency, maintenance, and accessibility risk |

### Estimated effort

The v3.8 plan estimated 290.7–323.85 workdays overall for Path A (196.55 UX days) and about 283–316 for B′ (188.35 UX days). These were planning estimates. Jordy accepted risk R3, reduced visual differentiation, in favor of an easier open-source contribution path.

| Path U-F2-4 through U-F2-18 | Estimated workdays | Scope                                                                                                                                                                                           |
| --------------------------- | -----------------: | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A                           |               22.0 | 8–12 Intro components, with Bits UI Dialog and Tabs. Includes Button, TextField, chips, dialogs, tabs, progress, snackbar, stepper, alert, picker, navigation, cards, FAB, **Menu**, and table. |
| B′                          |         About 13.8 | About two days of integration plus Intro stepper, alert, picker, table, and snackbar.                                                                                                           |
| Difference                  |          About 8.2 | From the spike’s 22.0 and 13.8 estimates. The later Phase 2 line items sum to 23.0 days for A.                                                                                                  |
| Hybrid                      |        About 15–18 | Interpolation between the two spike estimates, about four to seven days below A.                                                                                                                |

Plan §0.2 proposed keeping three existing constraints until the later implementation PRs: explicit theme selection, no backdrop blur, and landing-only gradients. Those were proposals in this decision record.

## Consequences for the visual kit

| Previous practice                                                        | Material 3 decision                                                                                                                          |
| ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Ink and paper defined the interface                                      | Keep the document desk as the product framing. Use generated tonal surface roles in the UI and preserve a light paper surface for documents. |
| Ink, accent, canvas, and border aliases                                  | Map to the Material 3 roles. `--ink` maps to `on-surface`, and the steel blue accent is the color-generation seed.                           |
| Hairline borders, few cards, and sharp buttons                           | Use tonal containers, decorative `outline-variant`, the Material 3 shape scale and button variants, and cards or FAB where useful.           |
| Display serif for brand and UI                                           | Use Roboto Flex in the UI. The spike left the wordmark, glyph, lockup, and tile open.                                                        |
| Grain and ink washes                                                     | Optional on the landing page.                                                                                                                |
| Mostly static work screens                                               | Allow standard Material 3 container and state transitions, with short durations and reduced-motion support.                                  |
| No filled danger bars                                                    | Use `error-container` and `on-error-container`.                                                                                              |
| Floating mobile navigation and 44px tap targets in the branding document | Use a compact navigation bar and a rail on larger layouts. Aim for the 48px control target recorded in the contract tests.                   |

At the time of the decision, the code and tests still described the v1 kit. U-F2-2 was responsible for the token migration and the contract changes in `task-screens.test.ts`, `desk-chrome.test.ts`, and `shared-controls.test.ts`. The 48px target carried forward. The related notices and interaction work belonged to later implementation PRs. [Original kit at `67af644`](https://github.com/JordyNicholas/Intro/blob/67af644/docs/reference/branding.md)

## U-F0-2 spike outcome

The spike ran in an isolated directory on `ux/spike-u-f0-2-bitsui-vs-m3svelte`. Commit `5670c92` supersedes `2ca8889`. The spike had no PR and left Intro’s app source untouched. [Spike report](https://github.com/JordyNicholas/Intro/blob/5670c92/spike/u-f0-2/RELATORIO.md) · [Evidence](https://github.com/JordyNicholas/Intro/tree/5670c92/spike/u-f0-2/evidence)

| #   | Criterion                      | Path A, Bits UI and Intro components                                                                           | Path B′, `m3-svelte`                                                                                                                                                                                                                 |
| --- | ------------------------------ | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Vite 8 install and build       | Pass with Bun and npm, Vite 8.3.4, Bits UI 2.19.5                                                              | Pass with Bun and Vite build, and npm with a peer override. Bun reported Vite 7 peer compatibility.                                                                                                                                  |
| 2   | SSR and SvelteKit              | Pass                                                                                                           | Pass                                                                                                                                                                                                                                 |
| 3   | WebKit and native WebViews     | Playwright WebKit 27.2 passed 8/8. The older native engines remained unverified.                               | Playwright WebKit passed 7/8, with Tabs failing. The bundle contained eight `linear()`, 23 relative `oklch()`, and one `calc(infinity)` use. The library source also used `light-dark()`, `@starting-style`, and anchor positioning. |
| 4   | License and maintainer opinion | Bits UI MIT, MCU Apache-2.0. Final opinion and NOTICE were pending at the spike.                               | Apache-2.0 or GPL-3.0-only in the source, with GitHub API `NOASSERTION`. Final opinion was pending.                                                                                                                                  |
| 5   | Keyboard and axe               | Pass on the exercised script, eight WebKit tests and zero serious or critical axe findings with Dialog closed. | Structural Tabs semantics failure. TextField passed after correcting the test. The Snackbar lacked `role="status"` or `aria-live`, recorded separately.                                                                              |
| 6   | Tokens and font                | `#1e4d6b` seed, Roboto Flex, primary `#276389` light / `#96cdf8` dark                                          | `--m3c-*` and `--m3-density`, with Roboto Flex                                                                                                                                                                                       |
| 7   | UnoCSS                         | Pass                                                                                                           | Pass with the official preset and `state-layer` shortcut                                                                                                                                                                             |
| 8   | Maintenance and vendoring      | Pass using the MIT package. Vendoring its 977 distribution files was deemed impractical.                       | 54 Svelte files could be vendored. The setup depended on `vite-plugin-functions-mixins` with a Vite 7 peer and a single maintainer.                                                                                                  |
| 9   | U-F2-15 bundle budget          | No budget set. Harness JS/CSS was 54,079 B gzip.                                                               | No budget set. Harness JS/CSS was 47,596 B gzip.                                                                                                                                                                                     |

Plan §2.1 required criteria 1–4 to pass and no structural accessibility failure in criterion 5 for B′ to win. The spike recommended Path A because of the Tabs failure and the remaining native WebView and license questions. Stepper, Alert/Banner, and Snackbar remain Intro-owned in either path. The component scope for A includes Menu.

### Harness limitations

- Path A used Bits UI for Dialog and Tabs, with minimal handwritten Button, TextField, and Snackbar specimens. It received a Tabs contrast correction to 3.57:1. The B′ specimens used the library defaults. Treat the measured Path A bundle as a floor.
- The corrected Tabs test selects by `role="tab"`. The structural B′ failure survived removal of the test-ID fallback.
- The Dialog test covered open, Esc, and focus return. Tab and Shift+Tab trapping, open Dialog/Snackbar axe, Menu, dark mode, forced colors, reduced motion, and screen readers still required checks.
- Both isolated `vite dev` runs hit the same Rolldown resolution error for `node:module`. The recorded logs are in the spike evidence.

## Review criteria

The visual merge confirmed option B. Library acceptance required **Q-F0-T** with QA ownership. The native WebView floor, final license opinion, U-F2-15 bundle budget, wordmark, and PDF/DOCX typography remained open at that point. The estimate for the Tauri verification was 0.5–1 QA day.

1. Package the Path A harness with Tauri 2 for Ubuntu 22.04 (WebKitGTK 2.36), the oldest supported macOS WKWebView, and Windows WebView2.
2. Run the light and dark script. Check token rendering, Dialog open and Esc, Tab and Shift+Tab containment, focus return, Tabs keyboard behavior including Home and End, field label behavior, Snackbar copy and dismissal, Menu, reduced motion, and forced colors where supported. Capture each screen and verify the screen-reader experience.
3. Audit the bundle against the Safari 16.0 CSS floor. Safari gained `color-mix()` in 16.2. The spike’s WebKitGTK 2.36 support remained unverified. Preserve a working fallback.
4. Record platform observations and outstanding limitations in a short ADR PR. Include axe on open surfaces.

## Verification at the decision date

The October 16, 2026 review confirmed the MIT license and `JordyNicholas` copyright text after #71, the original light accent `#1e4d6b` and dark accent `#7eb0cc`, and unchanged app CSS, Uno config, and three contract tests since `67af644`. #74 added the ADR and small updates to branding and stack. #79 recorded QA reservations. The spike evidence files were checked with Git and the harness results were carried forward from the recorded run.
