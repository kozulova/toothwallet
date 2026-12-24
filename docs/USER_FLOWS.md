# Toothwallet: User Flows

The main journeys, including what happens when something goes wrong. Screens are described in [UI_UX_SPEC.md](UI_UX_SPEC.md). Flows through an AI agent are in [VOICE_AGENT_FLOW.md](VOICE_AGENT_FLOW.md).

## 1. First use

```mermaid
flowchart TD
    A[Open Toothwallet] --> L{Signed in?}
    L -->|No| M[Landing page: Continue with Google]
    L -->|Yes| B{Any visits or expenses?}
    M --> B
    B -->|No| C[Welcome on Overview]
    B -->|Yes| D[Overview with data]
    C -->|Add first visit| E[Add visit]
    C -->|Add first expense| F[Add expense]
    E --> G[Visit details]
    F --> H[Expenses]
    G --> D
    H --> D
```

There is no registration: the first sign-in creates the account and the family. There is no tour or setup. Currency, date format and theme have usable defaults.

## 2. Add a visit

The most important flow. Goal: a visit with two treatments, one expense and one receipt in under two minutes.

```mermaid
flowchart TD
    A[Add new, Add dental visit] --> B[Date is today, change if needed]
    B --> C{Clinic in the list?}
    C -->|Yes| D[Select clinic]
    C -->|No| E["Create clinic from typed name"]
    E --> D
    D --> F[Add treatment: type, teeth, description]
    F -->|Another| F
    F --> G[Choose files, optional]
    G --> H[Save visit]
    H --> I{Valid?}
    I -->|No| J[Focus first error] --> H
    I -->|Yes| K{Saved?}
    K -->|No| L[Message above buttons, input kept] --> H
    K -->|Yes| M[Upload files one by one]
    M --> N[Visit details]
    N --> O[Add expense, already linked]
```

| Moment | Behavior |
|---|---|
| Quickest path | Only the date is required, and it is already filled in |
| Unknown clinic | Typing "Smile" offers "Create 'Smile'". It opens ClinicForm in a dialog with the name filled in. After saving, the clinic is selected and focus returns to the visit form |
| Similar clinic name | A note appears: "You already have 'SmileClinic'." Saving is still allowed |
| First treatment | One empty treatment row is shown. If left untouched, it is ignored when saving |
| Expense | Added after saving, from visit details. The form opens with the visit linked and the date copied |
| Leaving with changes | "Discard changes?" with "Keep editing" and "Discard changes" |

### File uploads

Files need an existing visit, so they are uploaded after it is saved.

```mermaid
stateDiagram-v2
    [*] --> Ready: file chosen and accepted
    [*] --> Rejected: wrong type, over 20 MB, empty or renamed
    Ready --> Uploading: visit saved
    Uploading --> Uploaded
    Uploading --> Failed
    Failed --> Uploading: Try again
    Rejected --> [*]: Remove
    Uploaded --> [*]
```

- A failed upload never undoes the visit. Visit details opens with "Visit saved" and a message that stays: "1 file was not uploaded.", with the file name and "Try again".
- Retrying works while the page stays open. After a reload, the user chooses the file again.
- When editing a visit, new files also upload on save. Deleting an existing file happens immediately after confirmation, without saving the visit.

## 3. Add an expense

```mermaid
flowchart TD
    A{Start from} -->|Add new or Expenses| B[Empty form]
    A -->|Visit details| C[Visit linked, date copied]
    B --> D[Amount and currency]
    C --> D
    D --> E[Formatted amount shown below field]
    E --> F[Date and category]
    F --> G{Linked to a visit?}
    G -->|Yes| H[Clinic comes from the visit]
    G -->|No| I[Choose a clinic, optional]
    H --> J[Save expense]
    I --> J
    J --> K[Return to the starting page]
```

- Currency starts as the preferred display currency.
- "1234,5" is accepted and shown as "€1,234.50 EUR" before saving.
- Linking a visit replaces the chosen clinic with the visit's clinic, shown as text.
- After saving from Expenses, a new expense hidden by active filters triggers the toast "Expense saved. It is hidden by your filters." with "Clear filters".

## 4. Find something

| Question | Path |
|---|---|
| "What was done to tooth 36?" | Dental History, Teeth, tooth 36 |
| "When was that crown placed?" | Dental History, filter by treatment type "Crown" |
| "What did I pay in 2026?" | Expenses, date range "This year" |
| "How much have I spent at SmileClinic?" | Clinics |
| "Where is that X-ray?" | Dental History, Files |

Filters are kept in the URL, so Back returns to the same results and a filtered page can be bookmarked.

## 5. Edit and delete

```mermaid
flowchart TD
    A[Choose Delete] --> B[ConfirmDialog names the item and effect]
    B -->|Cancel| C[Nothing changes, focus returns]
    B -->|Confirm| D{Deleted?}
    D -->|Yes| E[Toast, list updates]
    D -->|No| F[Error inside the dialog, Try again]
```

| Item | Dialog text |
|---|---|
| Visit | "Delete visit on 21 Dec 2026? Its 2 expenses and 1 file will be kept but no longer linked to a visit. This cannot be undone." |
| Expense | "Delete expense of €400.00 EUR? Its 1 file will be kept. This cannot be undone." |
| Clinic, unused | "Delete SmileClinic? This cannot be undone." |
| Clinic, in use | "SmileClinic can't be deleted. It is used by 3 visits and 1 expense." with "View visits" and "Close" |
| File | "Delete receipt-december.pdf? This cannot be undone." |
| Family member | "Archive Tom Novak? Nothing is deleted. You can restore this person at any time." |

The sentence about linked items is omitted when there are none. Nothing that is deleted can be brought back, so the dialog is the only safeguard and must be specific.

If a record was already deleted elsewhere, for example in another tab, the user sees "This visit no longer exists" with a link back to the list.

## 6. Export the history

1. Settings, "Export dental history".
2. Choose a period (default: everything), whether to include expenses (on) and notes (off), PDF or JSON, and optionally a name for the PDF.
3. "Create PDF". The button shows progress, then the file downloads.
4. If the period contains no visits: "There are no visits in this period." No file is created.

The dialog states that files are listed but not included, and that the name is not stored.

## 7. Records added by an AI agent

1. The agent prepares a visit. Its app shows Toothwallet's question with the details, and the user chooses "Save it".
2. When the user returns to the browser window, lists refresh automatically.
3. The record carries the label "Added by AI agent" on its details page or form.
4. It can be edited or deleted like any other. Unconfirmed drafts never appear in the web app.

## 8. Problems

| Situation | What the user sees |
|---|---|
| API not running | Banner: "Toothwallet can't reach its local server. Check that it is running." It disappears when the connection returns. Forms keep their content |
| API not running when the app opens | "Toothwallet can't reach its server". The page continues by itself, and nobody has to sign in again |
| Signed out for 7 days without use, or in another tab | The landing page. After signing in, the page they were on |
| Google sign-in fails | A sentence below the button that says what to do. No technical details |
| Signing out fails | "You are still signed in", because the cookie is still there |
| One section fails | An error in that section only, with "Try again". Other sections still work |
| Server rejects a field | The message appears at that field, as with local validation |
| Unknown address | "Page not found" with a link to Overview |
| Slow response | Skeletons after 200 ms |
