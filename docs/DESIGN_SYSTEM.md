# Toothwallet: Design System

How Toothwallet looks and how its shared components behave. Screens are in [UI_UX_SPEC.md](UI_UX_SPEC.md), journeys in [USER_FLOWS.md](USER_FLOWS.md).

## 1. Direction

A calm personal finance product that happens to hold a health record. The two things people come for, **amounts and teeth**, get the visual weight. Everything else stays quiet.

| Do | Avoid |
|---|---|
| Separate content with space and alignment first, a surface second, a border last | Cards inside cards |
| Use the accent for actions, selection and chart bars | Accent as decoration, gradients, neon |
| Let numbers be large and labels small | Icons in colored circles beside every number |
| Write plainly: "Save visit" | Clinical or administrative wording: "Submit patient record" |
| Show a small icon where it speeds up recognition | Illustrations, smiling-tooth mascots, medical crosses |

**One-level rule:** a surface never sits on another surface of the same kind. Inside a card, separate items with space or a divider line.

## 2. Color

Tokens are CSS variables using shadcn/ui names, exposed to Tailwind through `@theme`. Components use tokens only, never raw hex values.

| Token | Light | Dark | Use |
|---|---|---|---|
| `background` | `#FBFAF7` | `#191B1C` | Page |
| `card` | `#F3F2EE` | `#222526` | Cards, sidebar, grouped areas |
| `accent` | `#E8E6E0` | `#2E3233` | Hover, skeletons, untouched teeth |
| `popover` | `#FFFFFF` | `#1D2021` | Dialogs, menus, form fields |
| `foreground` | `#25282B` | `#ECEBE7` | Main text |
| `muted-foreground` | `#5C6064` | `#A9ADAF` | Labels, secondary text |
| `border` | `#DEDBD4` | `#383C3D` | Dividers only. Never the only sign of a control |
| `input` | `#85827A` | `#7D8386` | Field and control outlines |
| `primary` | `#1F6F73` | `#6DB8B8` | Main buttons, links, selection, bars |
| `primary-hover` | `#185A5D` | `#86C7C7` | Hover and pressed |
| `primary-foreground` | `#FFFFFF` | `#10292A` | Text on primary |
| `primary-soft` | `#DCEBEA` | `#1F3D3E` | Active navigation, treated teeth |
| `success` | `#2B6E4B` | `#7CC29B` | Saved, uploaded |
| `success-soft` | `#E3F0E8` | `#1E3529` | Success background |
| `destructive` | `#B03A34` | `#F0918A` | Delete, errors, warnings |
| `destructive-foreground` | `#FFFFFF` | `#3A110E` | Text on destructive |
| `destructive-soft` | `#FAE8E6` | `#442321` | Error background |
| `ring` | same as `primary` | same as `primary` | Focus outline |

**Contrast.** Calculated for every text and control pair above, in both themes. The lowest text pair is 4.78:1 (`primary` on `primary-soft`, light) and the lowest control outline is 3.43:1 (`input` on `card`, light). WCAG AA requires 4.5:1 and 3:1. Recheck when a value changes.

**Use of green.** Toothwallet records money spent, so no amount is "good" or "bad". Expenses are shown in `foreground`, never red. Green is for completed actions, such as a saved expense or an uploaded receipt.

**Color is never the only signal.** Errors have an icon and text, selected teeth have a check mark, active navigation has a weight change.

## 3. Typography

**Inter** (variable), hosted with the app so that no request goes to a font service. It covers Latin, Cyrillic and Greek. Fallback: `system-ui, sans-serif`.

| Style | Size / line | Weight | Use |
|---|---|---|---|
| Amount large | 28 / 34 | 600 | Totals in summary cards |
| Page title | 28 / 34, mobile 24 / 30 | 600 | One `h1` per page |
| Section title | 18 / 26 | 600 | `h2` |
| Item title | 16 / 24 | 600 | Visit or clinic name |
| Body | 16 / 24 | 400 | Text and form fields |
| Small | 14 / 20 | 400 or 500 | Labels, metadata, table cells |
| Caption | 12 / 16 | 500 | Chart axes, tooth numbers, bottom navigation |

- Amounts use tabular figures and are right-aligned in tables.
- Fields are 16 px on mobile, which also prevents iOS from zooming in.
- Sentence case everywhere except screen names. No all-caps labels.

## 4. Space, shape and depth

| Item | Values |
|---|---|
| Spacing | 4, 8, 12, 16, 24, 32, 48 px |
| Page margin | 16 px mobile, 24 px tablet, 40 px desktop |
| Between sections | 32 px mobile, 48 px desktop |
| Card padding | 16 px mobile, 24 px desktop |
| Radius | 8 px controls, 12 px cards, 16 px dialogs and sheets |
| Shadow | One soft shadow, for menus, dialogs and toasts only. Cards have none |
| Control height | 44 px mobile, 40 px desktop |
| Touch target | At least 44 × 44 px, except teeth (see ToothChart) |
| Content width | 1,120 px maximum; forms 720 px; notes 65 characters |

**Breakpoints:** mobile below 768 px, tablet 768–1,023 px, desktop from 1,024 px. The smallest supported width is 360 px.

**Motion:** 150 ms for hover, 200 ms for sheets and dialogs, ease-out. No looping or decorative motion. With `prefers-reduced-motion`, transitions become instant.

**Icons:** Lucide, 20 px, 1.75 stroke, always with text except for well-known actions in tight spaces, which then have an accessible name and tooltip.

## 5. Formatting

### Money

The symbol and the code are both shown, because `$` alone could be US, Canadian or Australian dollars.

| Stored | Shown |
|---|---|
| `2450.00`, `USD` | $2,450.00 USD |
| `320.00`, `EUR` | €320.00 EUR |
| `12000`, `JPY` | ¥12,000 JPY |
| `12.500`, `KWD` | 12.500 KWD |

- If a currency has no symbol, only the code is shown, once.
- `Intl.NumberFormat` receives the decimal **string**, so nothing passes through a JavaScript number.
- Set the number of decimals from the amount itself. For some currencies, such as HUF and COP, `Intl` shows none by default and would round.
- Where the currency has its own column, the amount column omits the code.
- Several currencies are stacked one per line: the preferred display currency first, the rest alphabetically. They are never joined with a plus sign, and there is no "total" line below them.

### Dates

| Setting | Example |
|---|---|
| Day month year (default) | 21 Dec 2026 |
| DD/MM/YYYY | 21/12/2026 |
| MM/DD/YYYY | 12/21/2026 |
| YYYY-MM-DD | 2026-12-21 |

The default uses a month name because it cannot be misread internationally. No relative dates such as "3 days ago": this is a record. Native date fields follow the device's own format.

### Teeth

Short form: a number tag, `16`. Full form: "16, upper right first molar". Use the full form in selection, details, tooltips and screen-reader text. Lists may use tags with the name as tooltip and accessible name. More than four tags in a list become "16, 17, 26, 27 +3".

## 6. Component inventory

### shadcn/ui primitives

`Button`, `Input`, `Textarea`, `Select`, `Command` with `Popover` (combobox), `Checkbox`, `RadioGroup`, `ToggleGroup`, `Dialog`, `AlertDialog`, `Sheet`, `DropdownMenu`, `Tabs`, `Tooltip`, `Skeleton`, `Sonner` (toasts), `Badge`.

Restyle them through tokens. Do not fork them unless a behavior is missing.

### Application components

| Component | Purpose | Main props |
|---|---|---|
| `AppLayout` | Navigation, page area, toasts, "not connected" banner | `children` |
| `Sidebar` | Desktop navigation with AddNewMenu, the owner's profile and signing out | none |
| `MobileNavigation` | Bottom navigation with five items | none |
| `AddNewMenu` | "Add new" button with three choices | none |
| `PageHeader` | Title, subtitle, main action, optional back link | `title`, `subtitle?`, `action?`, `backTo?` |
| `SummaryCard` | One fact with a label | `label`, `value` or `totals`, `href?`, `isLoading` |
| `SpendingChart` | Monthly bars for one currency | `months`, `series`, `currency`, `onCurrencyChange` |
| `ActivityList` | Recent visits and unlinked expenses | `items`, `isLoading` |
| `VisitCard` | Visit summary in the timeline | `visit`, `onDelete` |
| `ExpenseTable` | Expense list from 768 px | `expenses`, `onEdit`, `onDelete` |
| `ExpenseCard` | Expense list below 768 px | `expense`, `onEdit`, `onDelete` |
| `ToothChart` | Select or show teeth | See section 7 |
| `VisitForm` | Add and edit a visit | `visit?`, `onSaved` |
| `ExpenseForm` | Add and edit an expense | `expense?`, `initialVisitId?`, `onSaved` |
| `ClinicForm` | Add and edit a clinic | `clinic?`, `initialName?`, `onSaved` |
| `EmptyState` | Title, one sentence, up to two actions | `title`, `description`, `actions` |
| `ConfirmDialog` | Confirms a destructive action | `title`, `description`, `confirmLabel`, `onConfirm` |

Supporting components:

| Component | Purpose |
|---|---|
| `MoneyText` | The only component that formats a single amount |
| `CurrencyTotals` | Stacked totals; the only component that lists several currencies |
| `ToothTag` | Tooth number with its name |
| `FilterBar` | Filters in a row on desktop, in a sheet on mobile, with removable chips |
| `CurrencyCombobox` | Search and select a currency |
| `ClinicCombobox` | Search, select or create a clinic |
| `VisitCombobox` | Search and select a visit |
| `FileUploader` | File picker, drop area, kind, status and progress per file |
| `FileList` | Stored files with thumbnail, open, download, edit and delete |
| `FileName` | One line, shortened in the middle |
| `ErrorState` | What failed, with "Try again" |
| `FormDialog` | Dialog on desktop, full-screen on mobile |
| `CurrencySwitch` | Shows its content for one currency at a time |
| `Form`, `FormField` | Frame of every form; label, help and error of a field |

### Common behavior

| Component | Rules |
|---|---|
| Choices that are loaded | Until they are there, show "Loading" or the error with "Try again", never "Nothing found", and do not offer to create one. A saved value keeps its name |
| Button | One primary button per view. Label is verb plus noun. While saving, it keeps its width, shows a spinner and ignores repeat clicks |
| Field | Label above, help below, error replaces help. Placeholders never replace labels. Optional fields are marked "optional"; required ones are unmarked |
| ConfirmDialog | Names the item and the consequence. Focus starts on "Cancel". The confirm label repeats the action: "Delete visit" |
| Toast | Confirms completed actions for 5 seconds, bottom right, above the navigation on mobile. Never the only place an error appears |
| Skeleton | Matches the final layout, appears after 200 ms. No full-page spinners |
| SummaryCard | Up to three currencies, then a link such as "2 more currencies". Never shrinks an amount to fit; it wraps |

### SpendingChart

- Vertical bars, one per month, last 12 months, all in `primary`.
- Shows **one currency at a time**. The selector appears only when there are two or more currencies and starts with the preferred currency if it has expenses.
- Horizontal grid lines only, `border` color. Y axis has 3 to 4 short labels such as "$500"; X axis has month initials on mobile and "Dec" style on desktop, with the year at January and at the first bar.
- The current month is labelled "so far" in its tooltip.
- The tooltip gives month, year and exact amount from the original string: "December 2026, $1,250.00 USD". It opens on hover, tap and keyboard focus; arrow keys move between months.
- A "Show as table" button gives the same data as a table for screen readers and anyone who prefers it.
- Height: 240 px desktop, 200 px mobile. The chart fits the width and never scrolls sideways.

## 7. ToothChart

The most distinctive component. One component serves three modes.

| Mode | Used in | Behavior |
|---|---|---|
| `select` | VisitForm | Each tooth toggles. Multiple selection |
| `overview` | Dental History, Teeth tab | Treated teeth are marked. Choosing a tooth opens its history |
| `readonly` | Visit details | Shows treated teeth. Not interactive |

```ts
interface ToothChartProps {
  mode: 'select' | 'overview' | 'readonly';
  selected?: number[];                          // FDI numbers
  onSelectedChange?: (teeth: number[]) => void; // select mode
  treatmentCounts?: Record<number, number>;     // overview mode
  onToothOpen?: (tooth: number) => void;        // overview mode
  label: string;
}
```

### Anatomical layout

The chart is seen from the front, as a dentist sees the patient. The **patient's right is on the left of the screen**, and both sides are labelled.

```text
 Patient's right                                      Patient's left
                            Upper jaw
 18  17  16  15  14  13  12  11 │ 21  22  23  24  25  26  27  28
 M   M   M   P   P   C   I   I  │ I   I   C   P   P   M   M   M
────────────────────────────────┼────────────────────────────────
 M   M   M   P   P   C   I   I  │ I   I   C   P   P   M   M   M
 48  47  46  45  44  43  42  41 │ 31  32  33  34  35  36  37  38
                            Lower jaw

 I incisor   C canine   P premolar   M molar
```

There are 32 permanent teeth, 8 per quadrant: 2 incisors, 1 canine, 2 premolars, 3 molars. The third molar (8) is outermost. Third molars are always shown, although not everyone has them.

### Baby teeth

A switch above the chart shows either the permanent teeth or the 20 baby teeth, never both at once. Each button says how many teeth of its kind are marked, for example "Baby teeth (1)", so nothing is hidden unnoticed.

```text
 55  54  53  52  51 │ 61  62  63  64  65
 M   M   C   I   I  │ I   I   C   M   M
────────────────────┼────────────────────
 M   M   C   I   I  │ I   I   C   M   M
 85  84  83  82  81 │ 71  72  73  74  75
```

- They stand next to the middle, where the teeth that follow them will be.
- The chart starts with the kind that is marked. Without any, it starts with baby teeth for children under six with a date of birth, otherwise with permanent teeth. Both can always be chosen, because many children have both kinds.
- The read-only chart of a visit shows every kind that was treated.
- Names always contain "baby" ("upper right second baby molar"), because a child of eight has both a first molar and a first baby molar on the same side.

### Drawing

- Each tooth is a simple outline of its **biting surface**: incisors narrow and flat, canines pointed oval, premolars rounded with two cusps (one groove), molars broad and squarish with four or more cusps (crossed grooves).
- Upper molars are wider from cheek to tongue; lower molars are longer from front to back. Lower incisors are the narrowest teeth.
- Shapes on the left are mirror images of those on the right.
- No roots, gums, surfaces or conditions. The chart shows where work was recorded, not the state of a tooth.
- Shapes are original SVG paths in one file, keyed by tooth. They must be checked against a dental anatomy reference before release.
- Every tooth has the same size of touch area. Only the drawing inside varies.

### Responsive layout

| Width of the chart | Layout | Touch area per tooth |
|---|---|---|
| 660 px and more | Two rows of 16, as above | 40 × 60 px |
| Below 660 px | Four rows of 8, grouped by jaw | At least 40 × 56 px at a 360 px screen |

```text
 Upper jaw
 Right   18 17 16 15 14 13 12 11
 Left    21 22 23 24 25 26 27 28
 Lower jaw
 Right   48 47 46 45 44 43 42 41
 Left    31 32 33 34 35 36 37 38
```

The four-row layout avoids sideways scrolling and tiny targets. The row label sits above its row on narrow screens so that all eight teeth fit. Teeth are smaller than the 44 px guideline in one direction but well above the 24 px required by WCAG 2.2 AA.

The layout depends on the component's own width (a container query), because the chart also appears in narrow desktop panels.

### States

| State | Appearance |
|---|---|
| Default | `accent` fill, `input` outline, number in `foreground` |
| Hover | Outline in `primary` |
| Focus | 2 px `ring` with a 2 px gap |
| Selected | `primary` fill, check mark, number in bold |
| Has history (overview) | `primary-soft` fill, `primary` outline, treatment count below the number |
| Read-only, not treated | Outline only |

The number is outside the tooth shape, so it stays readable in every state.

### Interaction and accessibility

- Click, tap, Space or Enter toggles a tooth.
- The chart is one Tab stop. Left and Right move along the row and across the midline; Up and Down move between jaws; Home and End go to the ends of the row. In the four-row layout, arrow keys follow what is on screen.
- In `select` mode each tooth is a button with `aria-pressed`. Its name is "16, upper right first molar". In `overview` mode it is a link: "16, upper right first molar, 2 treatments".
- In `readonly` mode the chart is one image with a text description listing the treated teeth.
- Below the chart, selected teeth appear in full form with a remove button each, plus "Clear all". This confirms the choice in words and prevents confusion with US numbering.
- Hovering or focusing a tooth shows its name.

## 8. Theme

Light, dark, or the device setting (default). The theme is applied before first paint to prevent a flash. Charts and teeth use the same tokens, so they need no separate dark version. PDF export always uses light colors.

## 9. Writing

- Use "you" and "your". Use everyday words: "visit", "dentist", "files".
- Errors say what happened and what to do: "Enter an amount above zero."
- Never comment on oral health or spending. No "Great, no treatments this year!" and no "You spent more than usual".
- Buttons keep the same words through a flow: "Save visit" leads to "Visit saved".
- All text goes through the translation file. Allow 40% extra length.

## 10. Public pages

The landing page and the Privacy, Terms and Contact pages speak to visitors, so they are friendlier than the app. They use the app's own tokens, plus those in `apps/web/src/styles/landing.css`.

| Token | Color | Use |
|---|---|---|
| `ink` | `#16343A` | Headings, hair in the drawings |
| `mint`, `lilac`, `peach`, `sky` | `#2B8F8A`, `#8069C4`, `#E58A5B`, `#4F86CC` | One person of the example family each: Alex, Sarah, Emma, Noah. Never text |
| The same with `-soft` | `#D8EFEB`, `#E8E2F7`, `#FDE5D8`, `#DCEAF9` | Backgrounds |

- **Type:** headings in Gabarito, everything else in Inter. Gabarito has no Cyrillic letters, so Ukrainian headings are in Rubik. Heading sizes: 44 to 76 px at the top, 34 to 48 px for sections, 22 to 36 px inside them.
- **Shape:** 32 px corners for large panels, 24 px for cards, 12 to 16 px for pictures of the app, pills for buttons.
- **Shadow:** `shadow-window`, only below pictures of the app.
- **Always light.** The chosen theme comes back after signing in.
- **Drawings** are code (`features/landing/portrait.tsx`, `components/logo.tsx`), so there are no image files.
- **Motion:** pictures settle while they scroll into view. Not with "reduce motion", and not in browsers without scroll timelines.
- **Sizes checked:** 360, 390, 768, 1,280 and 1,440 px.
