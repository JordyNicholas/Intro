# Material 3 contrast (generated)

Source: `scripts/gen-m3-tokens.mjs` (`bun run gen:m3-tokens`).
Seed: `#1e4d6b`. Library: @material/material-color-utilities@0.4.0. SchemeTonalSpot, contrast 0.
Formula: WCAG 2.x, relative sRGB luminance (threshold 0.04045).

`outline-variant` is decorative only (WCAG 1.4.11). In the dark theme, avoid
`outline` as a functional border on `surface-variant`.

## Text (≥ 4.5:1)

| Pair | Light | Dark | Floor | Result |
| --- | ---: | ---: | --- | --- |
| `on-primary` / `primary` | 6.497 | 7.735 | 4.5 | pass |
| `on-primary-container` / `primary-container` | 7.264 | 7.264 | 4.5 | pass |
| `on-primary-fixed` / `primary-fixed` | 13.266 | 13.266 | 4.5 | pass |
| `on-primary-fixed-variant` / `primary-fixed` | 7.264 | 7.264 | 4.5 | pass |
| `on-secondary` / `secondary` | 6.483 | 7.751 | 4.5 | pass |
| `on-secondary-container` / `secondary-container` | 7.225 | 7.225 | 4.5 | pass |
| `on-secondary-fixed` / `secondary-fixed` | 13.320 | 13.320 | 4.5 | pass |
| `on-secondary-fixed-variant` / `secondary-fixed` | 7.225 | 7.225 | 4.5 | pass |
| `on-tertiary` / `tertiary` | 6.425 | 7.705 | 4.5 | pass |
| `on-tertiary-container` / `tertiary-container` | 7.286 | 7.286 | 4.5 | pass |
| `on-tertiary-fixed` / `tertiary-fixed` | 13.313 | 13.313 | 4.5 | pass |
| `on-tertiary-fixed-variant` / `tertiary-fixed` | 7.286 | 7.286 | 4.5 | pass |
| `on-error` / `error` | 6.461 | 7.717 | 4.5 | pass |
| `on-error-container` / `error-container` | 7.239 | 7.239 | 4.5 | pass |
| `on-surface` / `surface` | 16.274 | 14.388 | 4.5 | pass |
| `on-surface` / `surface-container` | 14.730 | 12.737 | 4.5 | pass |
| `on-background` / `background` | 16.274 | 14.388 | 4.5 | pass |
| `on-surface-variant` / `surface-variant` | 7.277 | 5.520 | 4.5 | pass |
| `on-surface-variant` / `surface` | 8.933 | 10.867 | 4.5 | pass |
| `on-surface-variant` / `surface-container` | 8.085 | 9.620 | 4.5 | pass |
| `error` / `surface` | 6.137 | 10.903 | 4.5 | pass |
| `inverse-on-surface` / `inverse-surface` | 11.576 | 10.187 | 4.5 | pass |

## Outline and focus (≥ 3:1)

| Pair | Light | Dark | Floor | Result |
| --- | ---: | ---: | --- | --- |
| `outline` / `surface` | 4.241 | 5.819 | 3 | pass |
| `outline` / `surface-container-lowest` | 4.465 | 6.049 | 3 | pass |
| `outline` / `surface-container-low` | 4.050 | 5.385 | 3 | pass |
| `outline` / `surface-container` | 3.839 | 5.151 | 3 | pass |
| `outline` / `surface-container-high` | 3.635 | 4.543 | 3 | pass |
| `outline` / `surface-container-highest` | 3.470 | 3.886 | 3 | pass |
| `outline` / `surface-variant` | 3.455 | 2.956 | 3 | exception (dark) |
| `primary` / `surface` | 6.172 | 10.917 | 3 | pass |
| `inverse-primary` / `inverse-surface` | 7.729 | 5.050 | 3 | pass |

## Decorative (exempt from 3:1)

| Pair | Light | Dark | Floor | Result |
| --- | ---: | ---: | --- | --- |
| `outline-variant` / `surface` | 1.618 | 1.969 | 3 | decorative only |
