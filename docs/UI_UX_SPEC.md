# Toothwallet: UI/UX Specification

Screens, navigation and behavior of the web app. Visual rules and components are in [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md), journeys in [USER_FLOWS.md](USER_FLOWS.md). Wireframes show structure and order, not proportions or styling.

## 1. Navigation

```mermaid
flowchart LR
    Nav((Navigation)) --> O["Overview /"]
    Nav --> H["Dental History /history"]
    Nav --> E["Expenses /expenses"]
    Nav --> C["Clinics /clinics"]
    Nav --> F["Family /family"]
    Nav --> S["Settings /settings"]
    H --> HT["Teeth /history/teeth"]
    H --> HF["Files /history/files"]
    HT --> TH["Tooth history /history/teeth/:toothNumber"]
    H --> V["Visit details /visits/:id"]
    V --> VE["Edit visit /visits/:id/edit"]
    E --> EE["Edit expense /expenses/:id/edit"]
    C --> CE["Edit clinic /clinics/:id/edit"]
    F --> FN["Add member /family/new"]
    F --> FM["Member details /family/:id"]
    FM --> FE["Edit member /family/:id/edit"]
    S --> X["Export dialog /settings/export"]
    Add((Add new)) --> VN["/visits/new"]
    Add --> EN["/expenses/new"]
    Add --> CN["/clinics/new"]
```

| Type | Screens |
|---|---|
| Full page | Overview, Dental History, Tooth history, Visit details, Visit form, Expenses, Clinics, Family, Member details, Settings |
| Dialog on desktop, full-screen sheet on mobile, with its own address | Expense form, Clinic form, Member form, Family name, Export |

The visit form is a page because it holds treatments, a tooth chart and files. The other forms are short, so the list stays visible behind them. Opening a dialog's address directly shows it over its list.

**Teeth** and **Files** are tabs of Dental History rather than main navigation items, which keeps navigation to six entries, the most that fit on a phone.

**Landing page** (`/`, only while signed out) explains Toothwallet to visitors and is where everyone signs in: Google's own "Continue with Google" button is in the navigation, at the top and at the end. Everyone who is not signed in lands there, and returns to the page they asked for. After signing in, `/` is the Overview. There is no registration. Its parts, in order: a small overview to try with an example family, features, how it works, three views of the app, for families, expenses, use cases, privacy, FAQ, and a last call to sign in. All example numbers are added up from one list, `features/landing/demo-data.ts`. The privacy section says only what Toothwallet really does.

**Language.** English or Ukrainian. The first time, the browser's language decides, and Ukrainian readers start with hryvnias as preferred currency. It is changed in Settings, and before signing in at the top or bottom of the landing page. Records stay as they were typed.

**Privacy, Terms and Contact** (`/privacy`, `/terms`, `/contact`) need no sign-in. They say that their text is not written yet. The account is a section of Settings; the owner's own profile is in Family.

## 2. Layout

### Desktop, from 1,024 px

```text
┌──────────────────┬──────────────────────────────────────────────┐
│ Toothwallet      │ Page title                    [Main action]  │
│                  │ Subtitle                                     │
│ [+ Add new]      │                                              │
│                  │ Content, up to 1,120 px wide                 │
│ Overview         │                                              │
│ Dental History   │                                              │
│ Expenses         │                                              │
│ Clinics          │                                              │
│ Family           │                                              │
│ Settings         │                                              │
└──────────────────┴──────────────────────────────────────────────┘
```

The sidebar is 240 px wide and stays in place. At its bottom are the name and role of whoever is signed in, which open their profile, and **Sign out**. On phones, the account section of Settings has the same.

### Mobile, below 768 px

```text
┌────────────────────────────────────────────────┐
│ Toothwallet                             [+ Add]│
├────────────────────────────────────────────────┤
│ Page title                                     │
│ Subtitle                                       │
│                                                │
│ Content, full width                            │
│                                                │
├────────────────────────────────────────────────┤
│Overview History Expenses Clinics Family Settings│
└────────────────────────────────────────────────┘
```

- Bottom navigation has an icon and label per item. "Dental History" is labelled "History" on screen and "Dental History" for screen readers.
- "Add" sits in the header and opens a sheet from the bottom. A floating button was rejected because it would cover amounts at the right edge of lists.
- On form pages and sheets, bottom navigation is replaced by a bar with the form's buttons.
- On detail pages the header shows a back arrow and the page title.

### Tablet, 768–1,023 px

The sidebar narrows to 72 px with icons and small labels. Content follows the desktop layout, with two columns where desktop has three.

### Responsive summary

| Element | Mobile | Tablet | Desktop |
|---|---|---|---|
| Navigation | Header and bottom bar | Narrow sidebar | Full sidebar |
| Summary cards | The two totals full width, the other two side by side | Two rows of two | Four in a row; the totals are twice as wide |
| Visit list | Cards, one column | One column | One column |
| Visit details | One column | One column | Main column and side panel |
| Expenses | Cards | Table | Table |
| Clinics, family | One column | Two columns | Three columns |
| Filters | "Filters" button and sheet | Row | Row |
| Tooth chart | Four rows of 8 | Two rows of 16 when it fits | Two rows of 16 when it fits |
| Expense, clinic, member and export forms | Full-screen sheet | Dialog | Dialog |

Nothing scrolls sideways at 360 px. Long names wrap; long file names are shortened in the middle, keeping the extension.

### Add new

`AddNewMenu` offers **Add dental visit**, **Add expense** and **Add clinic**, in that order. It is available on every page except forms.

## 3. Overview

**Purpose:** see the overall picture at a glance and start adding.
**Title:** "Overview". **Subtitle:** "Your dental health, organized in one place."

```text
Overview
Your dental health, organized in one place.
[Add dental visit]  [Add expense]  View history

[Family member v]  [Dates v]

┌────────────────┬────────────────┬───────────┬───────────┐
│ Total spent    │ Spent in 2026  │ Dental    │ Clinics   │
│ $2,450.00 USD  │ $850.00 USD    │ visits    │           │
│ €320.00 EUR    │                │ 12 visits │ 3 clinics │
└────────────────┴────────────────┴───────────┴───────────┘

Spending by person
Ann Novak                                  $2,000.00 USD
Tom Novak                                    $450.00 USD
                                             €320.00 EUR

Spending over time                    [ USD | EUR ]
$800 ┤             █
$400 ┤   █         █     █           █
   0 └───────────────────────────────────
      Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec
                                      Show as table

Recent activity                          View history
21 Dec 2026   SmileClinic                €400.00 EUR
              Crown · 16
 3 Dec 2026   Medication (expense)        $24.50 USD
14 Nov 2026   City Dental                $150.00 USD
              Cleaning
```

| Part | Details |
|---|---|
| Quick actions | "Add dental visit" is the primary button. On mobile the two add buttons share a row and "View history" sits beside "Recent activity" |
| Filters | Family member (only if there are several) and dates. Kept in the address and passed on to Expenses and Dental History |
| Total spent | All time, stacked by currency. Opens Expenses. With filters: "Total for these filters" |
| Spent in 2026 | The current year, for the chosen person. Left out while a period is chosen |
| Spending by person | Only for a family without a chosen person. Everyone in the order of the family, never by amount, each with one line per currency. Archived people only if they have expenses. Opens that person's expenses |
| Dental visits, Clinics | Singular for one: "1 visit", "1 clinic". Open their pages |
| Chart | Last 12 months, or up to 12 months of the chosen period. See SpendingChart in the [design system](DESIGN_SYSTEM.md#spendingchart) |
| Recent activity | The 8 newest entries. A visit shows date, clinic, treatments, teeth and the totals of its linked expenses. An expense without a visit is its own entry. Linked expenses are not repeated |

A visit opens its details; an expense opens its form. Missing clinic: "No clinic". No treatments: "Visit without treatments". No expense: the amount is left blank, not zero.

**Empty and partial states**

| Situation | Shown |
|---|---|
| No visits and no expenses | Welcome only: no cards, chart or activity |
| Filters without a result | "Nothing is recorded for these filters." |
| Visits but no expenses | Total spent says "No expenses". The chart is replaced by "Add an expense to see your spending over time." with a button |
| Expenses but no visits | "0 visits", chart and activity shown |
| Chosen currency has none in the last 12 months | "No EUR expenses in the last 12 months." The selector stays |

```text
Welcome to Toothwallet

Keep your dental visits, treatments and costs in one place.
Start with your latest visit. You can fill in older ones any time.

[Add first visit]   [Add first expense]
```

## 4. Dental History

**Purpose:** find what was done, when and where.
**Title:** "Dental History". **Subtitle:** "Your complete treatment timeline."
**Tabs:** Timeline, Teeth, Files.

### Timeline

```text
Dental History                                     [Add visit]
Your complete treatment timeline.
Timeline   Teeth   Files
────────────────────────────────────────────────────────────
[Dates v] [Clinic v] [Treatment v] [Tooth v]
Clinic: SmileClinic ×    Clear all              4 visits

2026
┌──────────────────────────────────────────────────────────┐
│ 21 Dec 2026                                  €400.00 EUR │
│ SmileClinic · Dr. Novak                                  │
│ Crown, Cleaning          16                  1 file   ⋯  │
└──────────────────────────────────────────────────────────┘
```

- Newest first, grouped by year.
- The whole card opens details. The menu (⋯) offers View details, Edit visit and Delete visit, and is a separate button for keyboard and screen-reader users.
- Treatments appear in the order entered, up to three and then "+2 more". Teeth are combined, without repeats.
- Amounts show the visit's totals by currency.
- Loads 20 at a time with "Show more".

**Filters**

| Filter | Control | Notes |
|---|---|---|
| Date range | This year, last year, last 12 months, custom | Custom checks that "from" is not after "to" |
| Clinic | Select | |
| Treatment type | Select | |
| Tooth | Select grouped by quadrant, with names. Baby teeth last | Combined with a treatment type, both must be true of the same treatment |

Filters apply immediately on desktop and with "Show results" in the mobile sheet. No results: "No visits match these filters." with "Clear filters". No visits at all: "Your timeline starts with your first visit." with "Add visit".

**Family members.** While there is only one person, no screen mentions members. As soon as there is a second one, active or archived:

- Lists, visit details and recent activity name the person, with "(archived)" if needed.
- Visits, expenses and files have the filter "Family member". The tabs of Dental History keep it.
- Teeth, tooth history and export always show exactly one person, at first the owner.
- Forms ask for the family member and choose nobody silently. An expense of a visit shows "Tom Novak (from the visit)" instead.
- Changing the person of a visit says that its expenses and files move along.
- On a visit of an archived person, adding is not offered, and a sentence says why.

### Teeth

`ToothChart` in `overview` mode, with "Choose a tooth to see its history." Below it, treated teeth are listed with name, number of treatments and last date, which is easier to use on a phone or with a screen reader.

Every tooth can be opened. **Tooth history** has the title "16, upper right first molar" and lists that tooth's treatments newest first, each with date, type, description, clinic and dentist, linking to the visit. Empty: "No treatments recorded for this tooth." Costs are not shown, because expenses are not divided between teeth.

If no visit has a tooth recorded, the chart is still shown, with a short explanation. Unlike an empty graph, it teaches how the page works.

### Files

All files, newest first: thumbnail or PDF icon, name, kind, size, date added and what it is linked to. Filter by kind or "Not linked". Selecting a name opens the file in a new tab. The menu (⋯) offers Open, Download, Edit file (kind and associated visit) and Delete file. "Add file" opens a dialog that uploads files without a link.

Empty: "Keep X-rays, receipts and treatment plans here." with "Add file".

## 5. Visit details

**Purpose:** see everything about one visit.
**Title:** the date. **Below it:** clinic and dentist.

```text
← Dental History
21 Dec 2026                          [Edit visit] [Delete]
SmileClinic · Dr. Novak

Treatments                           │ Expenses
Crown                                │ €400.00 EUR
Ceramic                              │ Crown · 21 Dec 2026
16, upper right first molar          │ [Add expense]
──────────────────────────           │
Cleaning                             │ Files
No specific tooth                    │ receipt-december.pdf
                                     │ Receipt · 178 KB
Treated teeth                        │ [Add file]
[read-only tooth chart]              │
                                     │
Notes                                │
Check again in six months            │
```

- **Visit information:** date, clinic with address and phone, dentist with specialty, and "Added by AI agent" where it applies.
- **Expenses:** totals by currency first, then each expense. Selecting one opens its form.
- **Files:** those linked to the visit and to its expenses. The latter are marked "From expense". "Add file" opens the same dialog as in the Files tab and links the files to the visit.
- **Mobile order:** visit information, treatments, treated teeth, expenses, notes, files.
- Edit is a secondary button; Delete is quieter still. On mobile both are in the ⋯ menu.

Sections with nothing in them: treatments, "No treatments recorded."; expenses and files show only their add button; notes and the tooth chart are hidden.

## 6. Add and edit visit

**Purpose:** record a visit quickly, with detail where wanted.
**Titles:** "Add visit", "Edit visit".

```text
Visit information
Visit date                 Clinic (optional)
[2026-12-21      ]         [Search or add a clinic    v]
Dentist (optional)
[Dr. Novak       ]
Notes (optional)
[                                                     ]

Treatments
Treatment 1                                    [Remove]
Type [Crown              v]
Teeth (optional)
[ToothChart, select mode]
16, upper right first molar ×              Clear all
Description (optional)
[Ceramic                                              ]
[+ Add treatment]

Files (optional)
[Choose files]  or drop them here. PDF, JPEG, PNG or WebP, up to 20 MB each
xray-left.png     [X-ray v]     Ready         ×

                                   [Cancel] [Save visit]
```

| Field | Behavior |
|---|---|
| Visit date | Today by default. Native date field limited to today |
| Clinic | `ClinicCombobox`, with "Create '…'" when nothing matches exactly, and "No clinic" |
| Dentist | Text with suggestions from earlier visits. "Specialty (optional)" appears once a name is entered |
| Treatment type | Select with 11 types. "Other" makes the description required |
| Teeth | `ToothChart`. None selected means the treatment is general |
| File kind | Images start as "Photo", PDFs as "Other". The user can change it. Toothwallet does not guess that a file is an X-ray or receipt |

**Treatment types:** Consultation, Diagnostics, Cleaning, Filling, Root canal, Extraction, Crown, Implant, Orthodontics, Surgery, Other.

- With several treatments, only the active one shows its chart. The others collapse to one line, such as "Crown · 16", and open when selected.
- Removing a treatment that has content asks for no confirmation but offers "Undo" in a toast. Nothing is stored until the visit is saved.
- "Save visit" stays visible at the bottom of the screen on mobile.

## 7. Expenses

**Purpose:** understand spending and find a payment.
**Title:** "Expenses". **Subtitle:** "Understand how much you spend on dental care."

```text
Expenses                                         [Add expense]
Understand how much you spend on dental care.

Total spent
$2,450.00 USD
€320.00 EUR

[Dates v] [Currency v] [Category v] [Clinic v] [Visit v]

Date         Category    Description     Clinic or visit             Amount  Currency
21 Dec 2026  Crown       Final payment   SmileClinic, 21 Dec visit  €400.00  EUR   ⋯
 3 Dec 2026  Medication  Pain relief     –                           $24.50  USD   ⋯
```

Mobile card:

```text
┌───────────────────────────────┐
│ Crown             €400.00 EUR │
│ Final payment                 │
│ 21 Dec 2026 · SmileClinic   ⋯ │
└───────────────────────────────┘
```

- **Summary** follows the filters. With filters active its label becomes "Total for these filters".
- **By category:** a "Show by category" button under the summary opens a list of categories and amounts for one currency at a time.
- **Table:** newest first. Sorting by amount is not offered, because it would rank different currencies against each other.
- Selecting a row opens the form. The menu offers Edit expense, Delete expense and, when linked, View visit.
- Loads 20 at a time with "Show more".

| Filter | Options |
|---|---|
| Date range | Same as Timeline |
| Currency | Only currencies in use |
| Category | 12 categories |
| Clinic | Includes expenses linked through a visit |
| Linked visit | Any, linked, not linked |

**Categories:** Consultation, Diagnostics, Cleaning, Filling, Root canal, Extraction, Crown, Implant, Orthodontics, Surgery, Medication, Other.

Empty: "Add your first expense to see what dental care costs you." with "Add expense". No results: "No expenses match these filters." with "Clear filters".

### Expense form

```text
Add expense                                        ×
Amount                    Currency
[400,00          ]        [EUR, Euro            v]
€400.00 EUR
Payment date              Category
[2026-12-21      ]        [Crown                v]
Description (optional)
[Final payment                                   ]
Associated visit (optional)
[21 Dec 2026, SmileClinic                       v]
Clinic
SmileClinic (from the visit)
Receipt (optional)
[Choose files]
                              [Cancel] [Save expense]
```

| Field | Behavior |
|---|---|
| Amount | Text field with a numeric keypad. The formatted amount below confirms what will be saved |
| Currency | Searchable by code or name. Preferred currency first, then others in use, then all. Changing it never converts the amount |
| Payment date | Today by default, or the visit's date when opened from a visit |
| Category | Not preselected |
| Associated visit | `VisitCombobox`, showing date, clinic and treatments. It searches the 100 newest visits; for an older one, use "Add expense" on its visit page |
| Clinic | A choice only when no visit is linked. Otherwise it shows the visit's clinic as text, or "No clinic on this visit" |
| Receipt | Uploaded after saving, with kind "Receipt". When editing, existing files are listed |

## 8. Clinics

**Purpose:** keep clinic contact details and compare use.
**Title:** "Clinics". **Subtitle:** none.

```text
┌───────────────────────────┐
│ SmileClinic            ⋯  │
│ 12 Main Street, Prague    │
│ +420 555 010 010          │
│                           │
│ 4 visits                  │
│ €1,250.00 EUR             │
│ $90.00 USD                │
│ View visits               │
└───────────────────────────┘
```

- Sorted by name. A search field appears from 10 clinics.
- The phone number is a call link. Missing address or phone is left out.
- Spending includes expenses linked through visits and those linked directly to the clinic. None: "No expenses".
- "View visits" opens the timeline filtered by this clinic. There is no separate clinic page.
- The menu offers Edit clinic and Delete clinic. For a clinic in use, Delete explains why it is not possible.

**Clinic form:** Name, Address (optional, several lines), Phone (optional), Notes (optional).

Empty: "Add the clinics you visit to link them to visits and expenses." with "Add clinic".

### Family

**Purpose:** keep the people whose dental records you look after.
**Title:** "Family". **Subtitle:** the family name.

| Section | Content |
|---|---|
| You | The owner's own profile, marked "Account owner" |
| Family members | Everyone else, in the order they were added. Each with initials, name, relationship and age |
| Archived | Only if there are any: name, relationship and "Restore" |

- Actions: "Rename family" and "Add family member". The menu of a person offers "Edit family member" and "Archive". The owner's offers only "Edit your profile".
- **Member details:** name, relationship, date of birth with age, and the same actions. "Records" links to this person's visits, teeth, files, expenses and export.
- **Member form:** First name, Last name (optional), Relationship (Spouse, Child, Other), Date of birth (optional). The owner's form has no relationship.
- There are no pictures. Initials are decorative, because the name stands next to them.
- Archiving asks first and says that nothing is deleted. Restoring does not ask.
- Empty: "Add your spouse, children or anyone else whose dental records you look after. They do not need an account."

## 9. Settings

**Purpose:** adjust display and export data.
**Title:** "Settings". One column, changes apply immediately.

| Setting | Control | Default |
|---|---|---|
| Account | Name, email address, "Sign out" without a question | |
| Preferred display currency | Searchable select | USD |
| Language | English, Ukrainian | The language of the browser |
| Date format | Radio group with examples | 21 Dec 2026 |
| Theme | Light, dark, device setting | Device setting |
| Export dental history | Button, opens the export dialog | |
| About Toothwallet | Tagline, version, "Toothwallet is a personal record. It does not give medical advice." | |

Text below the currency: "Shown first and used for new expenses. Your saved expenses keep their own currency. Nothing is converted."

Currency, date format and theme are stored in this browser, not in the database. They contain no dental data. If the browser clears them, the defaults return.

**Export dialog:** period, "Include expenses" (on), "Include notes" (off), format (PDF or JSON), "Name on the document (optional)" with "Not stored." for PDF, and "Create PDF" or "Create JSON file".

## 10. Form validation

| Moment | Behavior |
|---|---|
| While typing for the first time | No errors |
| Leaving a field | That field is checked. An empty required field is not marked until saving |
| After an error appears | Checked on every change, so it disappears as soon as it is fixed |
| Saving with errors | Focus moves to the first error. With two or more, a summary above the buttons links to each |
| Server error for a field | Shown at that field |
| Other server error | Shown above the buttons. Input is kept |

The save button is never disabled because of errors; pressing it explains what is missing.

| Field | Rule | Message |
|---|---|---|
| Visit date | Required | Enter the visit date. |
| Visit or payment date | Not in the future | The date can't be in the future. |
| Visit or payment date | From 1900 | Enter a date from 1900 onwards. |
| Payment date | Required | Enter the payment date. |
| Treatment type | Required in a started treatment | Choose a treatment type. |
| Treatment description | Required for "Other" | Describe the treatment. |
| Amount | Required | Enter an amount. |
| Amount | Above zero | Enter an amount above zero. |
| Amount | Decimals allowed by currency | EUR amounts can have up to 2 decimals. / JPY amounts can't have decimals. |
| Amount | One separator at most | Enter the amount without thousands separators, for example 1234.50. |
| Category | Required | Choose a category. |
| Clinic name | Required | Enter the clinic name. |
| Text length | Limits in the [data model](DATA_MODEL.md) | Use 500 characters or fewer. |
| File | Type | This file type isn't supported. Use PDF, JPEG, PNG or WebP. |
| File | Content fits its name | The content of this file doesn't match its name. It may be damaged or renamed. |
| File | Size | This file is larger than 20 MB. / This file is empty. |

A comma or a point can be the decimal separator. Because "1,234" could mean two things, separators for thousands are never guessed: in EUR it is an error (three decimals), and in a three-decimal currency such as KWD the formatted amount below the field shows how it was read.

A character counter appears once 80% of a limit is used. Leaving a form with unsaved changes asks for confirmation, including on browser Back and page close.

## 11. States

| State | Rule |
|---|---|
| Loading | Skeletons in the final layout. Existing content stays visible while refreshing |
| Error | In the affected section, with "Try again" |
| Empty | One sentence and one action, using `EmptyState` |
| No results | Different from empty: offers to clear filters |
| Not found | "This visit no longer exists." with a link to the list |
| Not connected | Banner across the page. Data already shown stays readable |

## 12. Accessibility

Target: WCAG 2.2 AA.

- Everything works by keyboard. The first Tab stop is "Skip to content".
- After navigation, focus moves to the page title. After a dialog closes, focus returns to what opened it. If that item was deleted, focus goes to the list heading.
- One `h1` per page, sections in order, landmarks for navigation and main content.
- Fields have visible labels. Errors are linked to fields and announced.
- Toasts and upload progress are announced politely, without moving focus.
- The page works at 200% zoom and reflows at 400%.
- Amounts are read with their currency, tooth numbers with their name.
- No single-key shortcuts, which can conflict with assistive technology.

## 13. Screen acceptance checks

1. Every screen at 360, 768 and 1,280 px without sideways scrolling, in both themes.
2. A visit with two treatments and teeth can be added by keyboard alone.
3. No screen shows a sum or ranking across currencies.
4. Each screen has working loading, error, empty and no-results states where they apply.
5. Changing the preferred currency changes no stored expense and no amount.
6. The tooth chart shows 32 permanent or 20 baby teeth in the documented order in both layouts.
