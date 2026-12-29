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
| `--border` / `--border-strong` | indigo at 20% / 42% | Rules and scrollbars |
| `--control-edge` / `--control-edge-hover` | `#6570aa` / `#818cc4` | Interactive outlines |
| `--text` / `--muted` / `--faint` | `#eef1ff` / `#aab4e4` / `#8b96c9` | Primary, secondary, labels |
| `--amber` | `#fbbf24` | Best fitness and the one primary action (Run) |
| `--teal` | `#2dd4bf` | Live state, diversity, code, secondary commit |
| `--danger` | `#fb8fa5` | Errors only |

Color carries meaning, never decoration: amber is "best / go", teal is
"live / secondary", rose is "something failed". Convergence also uses
line patterns: best is solid and mean is dashed. No gradients, no glass
blur, no beige. Overlays on the canvas are near-solid so text stays
legible over bright landscape regions.

## Type

System font stack (SF Pro / Segoe UI / Inter fallbacks); monospace for code,
coordinate lists, and canvas labels. Five sizes, expressed in rem so they
follow the browser's text size:

- 20px wordmark, weight 700, tight tracking. "Lab" in amber.
- 15px stat values and the Run button.
- 13px base: labels, inputs, buttons, prose, and coordinate lists.
- 12px section headings, hints, chips, status, and the code editor.
- 11px stat captions and canvas labels.

Section headings are bold and letter-spaced; stat captions stay quieter.
Numbers use tabular figures. Prose notes cap at 50ch, with 1.55 line height.

## Layout

- Full viewport, no page scroll on desktop: header 56px, then a three-column
  grid (controls 296px, stage flexible, readout 348px). Panels scroll
  independently; the stage never does.
- Sections inside a panel are separated by a hairline rule, not boxed into
  cards. Stats are a ruled two-column table, not five equal cards.
- AI Author and Ollama Settings start collapsed so the readout stays in
  focus. Selecting or restoring a custom algorithm opens AI Author.
- Spacing on a 4px rhythm (`--space-1` to `--space-6`). Panel padding 20px,
  section padding 20px vertical.
- Two radii only: 8px controls, 10px surfaces. Pills are reserved for
  nothing; readouts over the canvas use the control radius.
- Transport: Run owns a full-width row, at least 44px high. Pause, Step,
  and Reset share a quiet row when their labels fit, and wrap at larger
  text sizes. There is exactly one amber button in the app.
- Minimum targets: 38px buttons (34px for small), 36px inputs, 32px slider.
- Focus is always visible: 2px teal outline, offset on buttons, inset ring
  on fields.

## Responsive

- At 1280px and below: panels narrow to 264px / 312px.
- At 1024px and below: the landscape spans the first row (58dvh).
  Controls and readout share the next row, with more width for the chart
  and editor. The page scrolls; panels do not.
- At 720px and below: stack the landscape, controls, and readout in that
  order. At 560px and below, use 16px panel insets and section spacing.
- At 560px and below: status wraps below the wordmark and the landscape
  legend hides. At wider sizes, the landscape caption and legend wrap onto
  separate rows when they cannot share one.
- On coarse pointers, buttons and the speed slider have 44px targets.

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
