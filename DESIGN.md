# Evo Lab: Design

Design method: Impeccable principles applied by hand (typeset, layout,
colorize with intent, distill, clarify). Impeccable is not installed in this
repo and nothing here depends on it. This file records the decisions so the
next change stays consistent. See PRODUCT.md for who and why.

Mode: **Operate.** A research tool used for long stretches. Density is
welcome, decoration is not. The existing identity stays: deep indigo night,
amber, teal, the orbit mark.

## Color tokens

Defined as CSS variables in `src/style.css`. `--bg`, `--amber`, and `--teal`
must match the canvas painting in `src/viz.ts`; change them together or not
at all.

| Token | Value | Meaning |
|---|---|---|
| `--bg` | `#070a1c` | Stage and page background |
| `--surface` | `#0c1129` | Header and side panels |
| `--surface-raised` | `#121839` | Quiet buttons |
| `--inset` | `#090d24` | Inputs, code, chart well |
| `--overlay` | `rgba(9,13,36,0.92)` | Readouts floating over the landscape |
| `--border` / `--border-strong` | indigo at 20% / 42% | Rules and control edges |
| `--text` / `--muted` / `--faint` | `#eef1ff` / `#aab4e4` / `#8b96c9` | Primary, secondary, labels |
| `--amber` | `#fbbf24` | Best fitness and the one primary action (Run) |
| `--teal` | `#2dd4bf` | Live state, diversity, code, secondary commit |
| `--danger` | `#fb8fa5` | Errors only |

Color carries meaning, never decoration: amber is "best / go", teal is
"live / secondary", rose is "something failed". No gradients, no glass blur,
no beige. Overlays on the canvas are near-solid so text stays legible over
bright landscape regions.

## Type

System font stack (SF Pro / Segoe UI / Inter fallbacks); monospace stack for
code and inline code. Five sizes only, no fractional values:

- 20px wordmark, weight 700, tight tracking. "Lab" in amber.
- 15px stat values and the Run button.
- 13px base: labels, inputs, buttons.
- 12px hints, notes, chips, status.
- 11px uppercase section labels, letter-spaced, in `--faint`.

All numbers use tabular figures. Prose notes cap at about 42 characters per
line so the narrow panels stay readable.

## Layout

- Full viewport, no page scroll on desktop: header 56px, then a three-column
  grid (controls 296px, stage flexible, readout 348px). Panels scroll
  independently; the stage never does.
- Sections inside a panel are separated by a hairline rule, not boxed into
  cards. Stats are a ruled two-column table, not five equal cards.
- Spacing on a 4px rhythm (`--space-1` to `--space-6`). Panel padding 20px,
  section padding 20px vertical.
- Two radii only: 8px controls, 10px surfaces. Pills are reserved for
  nothing; readouts over the canvas use the control radius.
- Transport: Run owns a full-width 44px row. Pause, Step, Reset share one
  quiet row beneath it. There is exactly one amber button in the app.
- Minimum targets: 38px buttons (34px for small), 36px inputs, 32px slider.
- Focus is always visible: 2px teal outline, offset on buttons, inset ring
  on fields.

## Responsive

- At 1280px and below: panels narrow to 264px / 312px, tagline hides.
- At 1024px and below: single column, landscape first (58dvh), then
  controls, then readout and authoring. Page scrolls; panels do not.
- At 560px and below: status and legend hide rather than crowd the stage.

## Do and do not

Do:

- Keep the landscape the largest, brightest thing on screen.
- Add a control to the panel section it belongs to, on the spacing rhythm.
- Use amber only for best-so-far and Run; teal only for live or secondary.
- Keep every readout tabular and fixed-width friendly while a run is live.

Do not:

- Add a second primary-colored button. If a new action feels primary,
  something else has to step down first.
- Wrap sections or stats in cards, shadows, gradients, or glass.
- Introduce a new font size, radius, or spacing value off the scales above.
- Use em dashes in UI copy. Periods, commas, and colons only.
