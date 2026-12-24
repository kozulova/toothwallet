# Toothwallet: Voice Agent Flow

How a person adds and finds records by speaking to their AI agent, with example conversations. The tools are described in [MCP_SPEC.md](MCP_SPEC.md). The text to give an agent is in [TOOTHWALLET_AGENT_INSTRUCTIONS.md](TOOTHWALLET_AGENT_INSTRUCTIONS.md).

## 1. Who does what

| Step | Responsible |
|---|---|
| Listening, speech recognition, speaking | AI agent |
| Understanding, extracting values, asking questions | AI agent |
| Turning "yesterday" into a date, with the **user's** date and time zone | AI agent. Toothwallet's `get_status` tells the date on the user's computer |
| Checking values, finding clinics, noticing missing fields and duplicates | Toothwallet |
| Presenting the draft and asking whether to save | AI agent |
| Making sure that the user agreed | Toothwallet, through the agent's app. See [MCP_SPEC.md](MCP_SPEC.md#6-who-confirms) |
| Saving | Toothwallet |

Toothwallet never receives audio or a transcript, contains no speech recognition and calls no AI provider. A typed conversation uses the same tools, and any agent that supports MCP can use them.

## 2. The contract

For everything that is saved:

```mermaid
flowchart TD
    A[User speaks] --> B[Extract what was said, nothing else]
    B --> C{Is an amount or a date<br/>only a guess?}
    C -->|Yes| Q[Ask one question]
    C -->|No| D[prepare_*]
    Q --> B
    D --> E{Missing fields<br/>or open questions?}
    E -->|Yes| Q
    E -->|No| F[Read out the preview and warnings<br/>Should I save it?]
    F -->|Correction| B
    F -->|No| X[cancel_dental_entry]
    F -->|Clear yes| G[confirm_*]
    G --> H[Toothwallet's own question in the app]
    H -->|Save it| I[Say: saved]
    H -->|Do not save| Q
```

1. Understand the request and extract what was said.
2. Call the matching prepare tool.
3. Look at `missingFields` and `warnings` in the answer, and ask about them.
4. Present a clear summary: person, date, clinic, treatments with tooth names, every amount with its currency.
5. Ask for confirmation. Only a clear yes **after** the summary counts.
6. Call the confirm tool.
7. Report success only when it returns `"status": "confirmed"`.

## 3. Example conversations

It is Wednesday, 23 December 2026, for the user. One clinic is saved so far: SmileClinic. The conversations follow one another.

The payloads are real: `apps/mcp/src/voice-flow.test.ts` reads them from this document, sends every call to the server in this order and compares the results. Results are shortened. `<...>` stands for a value that is different every time.

### A. Everything in one sentence

> **User:** I had a tooth extraction today on tooth 26. I paid 250 dollars.

The agent takes "today" from the user's calendar and "dollars" as US dollars. No clinic was mentioned, so none is sent.

**Call** `prepare_dental_entry`

```json
{
  "visitDate": "2026-12-23",
  "treatments": [{ "type": "extraction", "toothNumbers": [26] }],
  "expenses": [{ "amount": "250.00", "currency": "USD", "category": "extraction" }]
}
```

**Result**

```json
{
  "draftId": "<draft A>",
  "status": "pending",
  "missingFields": [],
  "warnings": [],
  "preview": {
    "type": "visit",
    "visitDate": "2026-12-23",
    "clinic": null,
    "treatments": [
      { "type": "extraction", "description": null, "teeth": [{ "toothNumber": 26, "name": "upper left first molar" }] }
    ],
    "expenses": [
      { "paymentDate": "2026-12-23", "amount": "250.00", "currency": "USD", "category": "extraction", "description": null }
    ]
  }
}
```

> **Agent:** A visit today, Wednesday the 23rd: an extraction of tooth 26, the upper left first molar, and a payment of 250 US dollars, also today. Should I save it?
>
> **User:** Yes.

**Call** `confirm_dental_entry`

```json
{ "draftId": "<draft A>" }
```

The app shows Toothwallet's question, and the user chooses "Save it".

**Result**

```json
{
  "status": "confirmed",
  "alreadyConfirmed": false,
  "visit": {
    "id": "<visit A>",
    "visitDate": "2026-12-23",
    "totalsByCurrency": [{ "currency": "USD", "total": "250.00", "count": 1 }]
  }
}
```

> **Agent:** Saved.

### B. An uncertain amount

> **User:** I paid around 300, maybe 350 dollars.
>
> **Agent:** What was the exact amount? Your receipt or bank statement would show it.
>
> **User:** Let me see. 320, yesterday, for a filling.

The agent chooses no amount and calls no tool until it has the exact one. If it tried anyway, Toothwallet would refuse:

**Call** `prepare_expense_entry`

```json
{ "amount": "300-350", "currency": "USD" }
```

**Result**

```json
{
  "code": "VALIDATION_ERROR",
  "message": "One or more fields are invalid.",
  "errors": [
    { "path": "amount", "code": "INVALID_AMOUNT", "message": "Must be one exact amount, such as \"120.50\"." }
  ]
}
```

With the exact amount:

**Call** `prepare_expense_entry`

```json
{ "amount": "320.00", "currency": "USD", "category": "filling", "paymentDate": "2026-12-22" }
```

**Result**

```json
{
  "draftId": "<draft B>",
  "missingFields": [],
  "warnings": [],
  "preview": { "type": "expense", "amount": "320.00", "currency": "USD", "category": "filling", "paymentDate": "2026-12-22" }
}
```

> **Agent:** 320 US dollars for a filling, paid yesterday, Tuesday the 22nd. Should I save it?
>
> **User:** Yes, please.

**Call** `confirm_expense_entry`

```json
{ "draftId": "<draft B>" }
```

**Result**

```json
{ "status": "confirmed", "expense": { "amount": "320.00", "currency": "USD", "visit": null } }
```

### C. An unknown tooth

> **User:** I had a root canal, but I don't remember which tooth.
>
> **Agent:** No problem, I can leave the tooth out. Which day was it?
>
> **User:** The tenth of December.

The tooth is left out. It is not asked for again and not guessed.

**Call** `prepare_dental_entry`

```json
{ "visitDate": "2026-12-10", "treatments": [{ "type": "root_canal" }] }
```

**Result**

```json
{
  "draftId": "<draft C>",
  "missingFields": [],
  "warnings": [],
  "preview": { "treatments": [{ "type": "root_canal", "description": null, "teeth": [] }] }
}
```

> **Agent:** A root canal on Thursday, 10 December, without a tooth. Should I save it?
>
> **User:** Yes.

**Call** `confirm_dental_entry`

```json
{ "draftId": "<draft C>" }
```

**Result**

```json
{ "status": "confirmed", "visit": { "visitDate": "2026-12-10", "clinic": null, "expenses": [] } }
```

### D. Too little information

> **User:** I visited my dentist yesterday.

**Call** `prepare_dental_entry`

```json
{ "visitDate": "2026-12-22" }
```

**Result**

```json
{
  "draftId": "<draft D1>",
  "missingFields": [],
  "warnings": [{ "code": "NO_TREATMENTS", "related": [] }],
  "preview": { "visitDate": "2026-12-22", "clinic": null, "dentist": null, "treatments": [], "expenses": [] }
}
```

> **Agent:** Yesterday was Tuesday, 22 December. What was done?
>
> **User:** Just a cleaning. At Smile Clinic.

The agent prepares everything again and replaces the first draft. Toothwallet finds the clinic although it is spelled differently. The agent does not mention a payment, because the user did not.

**Call** `prepare_dental_entry`

```json
{
  "visitDate": "2026-12-22",
  "clinicName": "Smile Clinic",
  "treatments": [{ "type": "cleaning" }],
  "replacesDraftId": "<draft D1>"
}
```

**Result**

```json
{
  "draftId": "<draft D2>",
  "missingFields": [],
  "warnings": [],
  "preview": { "clinic": { "id": "<SmileClinic>", "name": "SmileClinic", "isNew": false } }
}
```

> **Agent:** A cleaning at SmileClinic yesterday, Tuesday the 22nd. Should I save it?
>
> **User:** Yes.

**Call** `confirm_dental_entry`

```json
{ "draftId": "<draft D2>" }
```

**Result**

```json
{ "status": "confirmed", "visit": { "clinic": { "name": "SmileClinic" }, "treatments": [{ "type": "cleaning" }] } }
```

### E. A correction

> **User:** I paid 400 euros for a crown on the first of December.

**Call** `prepare_expense_entry`

```json
{ "amount": "400", "currency": "EUR", "category": "crown", "paymentDate": "2026-12-01" }
```

**Result**

```json
{ "draftId": "<draft E1>", "missingFields": [], "preview": { "amount": "400.00" } }
```

> **Agent:** 400 euros for a crown, paid on Tuesday, 1 December. Should I save it?
>
> **User:** No, it was four hundred and fifty.

"No, it was..." is a correction, not a yes.

**Call** `prepare_expense_entry`

```json
{ "amount": "450", "currency": "EUR", "category": "crown", "paymentDate": "2026-12-01", "replacesDraftId": "<draft E1>" }
```

**Result**

```json
{ "draftId": "<draft E2>", "missingFields": [], "preview": { "amount": "450.00" } }
```

> **Agent:** 450 euros for a crown, paid on 1 December. Should I save it?
>
> **User:** Yes.

**Call** `confirm_expense_entry`

```json
{ "draftId": "<draft E2>" }
```

**Result**

```json
{ "status": "confirmed", "expense": { "amount": "450.00", "currency": "EUR" } }
```

The first draft can no longer be saved, even by mistake:

**Call** `confirm_expense_entry`

```json
{ "draftId": "<draft E1>" }
```

**Result**

```json
{ "code": "DRAFT_CANCELLED", "message": "This draft was cancelled or replaced. Nothing was saved." }
```

### F. A clinic that is not known

> **User:** On November 5th I had an X-ray at Lakeside Dental.

**Call** `prepare_dental_entry`

```json
{ "visitDate": "2026-11-05", "clinicName": "Lakeside Dental", "treatments": [{ "type": "diagnostics", "description": "X-ray" }] }
```

**Result**

```json
{
  "draftId": "<draft F1>",
  "missingFields": ["clinicId"],
  "warnings": [{ "code": "CLINIC_NOT_FOUND", "related": [] }],
  "preview": { "clinic": null }
}
```

> **Agent:** I don't have Lakeside Dental yet. Is it a new clinic?
>
> **User:** Yes, it's new.

**Call** `prepare_dental_entry`

```json
{
  "visitDate": "2026-11-05",
  "newClinic": { "name": "Lakeside Dental" },
  "treatments": [{ "type": "diagnostics", "description": "X-ray" }],
  "replacesDraftId": "<draft F1>"
}
```

**Result**

```json
{
  "draftId": "<draft F2>",
  "missingFields": [],
  "warnings": [],
  "preview": { "clinic": { "id": null, "name": "Lakeside Dental", "isNew": true } }
}
```

> **Agent:** An X-ray on Thursday, 5 November, at Lakeside Dental, which I would add as a new clinic. Should I save it?
>
> **User:** Yes.

**Call** `confirm_dental_entry`

```json
{ "draftId": "<draft F2>" }
```

**Result**

```json
{ "status": "confirmed", "clinic": { "name": "Lakeside Dental", "visitCount": 1 } }
```

### G. No currency

> **User:** And I paid 80 for the check-up this morning.

**Call** `prepare_expense_entry`

```json
{ "amount": "80", "category": "consultation", "paymentDate": "2026-12-23" }
```

**Result**

```json
{ "draftId": "<draft G1>", "missingFields": ["currency"], "preview": { "amount": "80", "currency": null } }
```

> **Agent:** 80 in which currency?
>
> **User:** Swiss francs.

**Call** `prepare_expense_entry`

```json
{ "amount": "80", "currency": "CHF", "category": "consultation", "paymentDate": "2026-12-23", "replacesDraftId": "<draft G1>" }
```

**Result**

```json
{ "draftId": "<draft G2>", "missingFields": [], "preview": { "amount": "80.00", "currency": "CHF" } }
```

> **Agent:** 80 Swiss francs for a consultation, paid today. Should I save it?
>
> **User:** Actually, leave it.

**Call** `cancel_dental_entry`

```json
{ "draftId": "<draft G2>" }
```

**Result**

```json
{ "status": "cancelled" }
```

> **Agent:** All right, nothing was saved.

If the user simply stops responding, the draft expires after an hour and nothing is saved.

### H. The same visit twice

> **User:** Add my extraction today, tooth 26.

**Call** `prepare_dental_entry`

```json
{ "visitDate": "2026-12-23", "treatments": [{ "type": "extraction", "toothNumbers": [26] }] }
```

**Result**

```json
{
  "draftId": "<draft H>",
  "warnings": [
    { "code": "POSSIBLE_DUPLICATE_VISIT", "related": [{ "id": "<visit A>", "name": "Visit on 2026-12-23" }] }
  ]
}
```

> **Agent:** You already have a visit today. Is this another one?
>
> **User:** No, that's the same one.

**Call** `cancel_dental_entry`

```json
{ "draftId": "<draft H>" }
```

**Result**

```json
{ "status": "cancelled" }
```

### I. Questions

> **User:** How much did I spend on dental care this year?

**Call** `get_expense_summary`

```json
{ "from": "2026-01-01", "to": "2026-12-31" }
```

**Result**

```json
{
  "totalsByCurrency": [
    { "currency": "EUR", "total": "450.00", "count": 1 },
    { "currency": "USD", "total": "570.00", "count": 2 }
  ]
}
```

> **Agent:** 450 euros and 570 US dollars.

It neither adds nor converts them.

> **User:** What was done to my upper left first molar?

**Call** `get_tooth_history`

```json
{ "toothNumber": 26 }
```

**Result**

```json
{
  "name": "upper left first molar",
  "totalItems": 1,
  "items": [{ "visitDate": "2026-12-23", "treatments": [{ "type": "extraction" }] }]
}
```

> **Agent:** It was extracted today. That is the only treatment I have for it.
>
> **User:** When was I last at the dentist?

**Call** `list_dental_visits`

```json
{ "pageSize": 1 }
```

**Result**

```json
{ "totalItems": 4, "items": [{ "id": "<visit A>", "visitDate": "2026-12-23" }] }
```

### J. For someone else in the family

The user has added their son Tom in the web app since. From now on, every entry must say whom it is about.

> **User:** My son had a filling today.

**Call** `list_family_members`

```json
{}
```

**Result**

```json
{
  "items": [
    { "id": "<user>", "relationship": "self", "isArchived": false },
    { "id": "<Tom>", "firstName": "Tom", "relationship": "child", "isArchived": false }
  ]
}
```

There is one child, so it is clear who is meant.

**Call** `prepare_dental_entry`

```json
{
  "familyMemberId": "<Tom>",
  "visitDate": "2026-12-23",
  "treatments": [{ "type": "filling" }]
}
```

**Result**

```json
{
  "draftId": "<draft Tom>",
  "missingFields": [],
  "warnings": [],
  "preview": { "type": "visit", "member": { "id": "<Tom>", "name": "Tom" }, "visitDate": "2026-12-23" }
}
```

> **Agent:** A filling for Tom, today, without a clinic or tooth. Should I save it?
>
> **User:** Yes.

**Call** `confirm_dental_entry`

```json
{ "draftId": "<draft Tom>" }
```

**Result**

```json
{ "status": "confirmed", "visit": { "member": { "id": "<Tom>", "firstName": "Tom" } } }
```

> **Agent:** Saved for Tom.
>
> **User:** And there was a cleaning yesterday.

It is not clear whose. The agent asks, or finds out from the answer:

**Call** `prepare_dental_entry`

```json
{ "visitDate": "2026-12-22", "treatments": [{ "type": "cleaning" }] }
```

**Result**

```json
{
  "missingFields": ["familyMemberId"],
  "warnings": [{ "code": "MEMBER_UNCLEAR", "related": [{ "id": "<user>" }, { "id": "<Tom>" }] }]
}
```

> **Agent:** Was that cleaning yours or Tom's?

## 4. Unclear speech

| Situation | What the agent does |
|---|---|
| Similar-sounding numbers (fifteen, fifty) | Reads the amount back in the summary |
| No currency | Asks. It is not guessed from language or location |
| "Dollars" | US dollars, unless the conversation shows that another dollar is meant. The summary says "US dollars", so the user can object |
| "Today", "yesterday" near midnight, or while travelling | Uses the user's date. The clock of the agent's own server can be a day off. `get_status` returns `today` and `timeZone` of the user's computer |
| "Last month", "a while ago" | Asks for the day |
| Appointment in the future | Explains that Toothwallet records past visits only |
| "My daughter's back tooth", or a "molar" of a child | Asks whether it was a baby tooth, unless that is clear |
| "Tooth 14" | Reads back the name. 14 is an upper right premolar in FDI and an upper left molar in US numbering |
| "Left", "right" | The patient's own left and right |
| "The back tooth" | Asks which one, or leaves the tooth out if the user does not know |
| Bridge, veneer, whitening, or an unclear treatment | Uses `other` with the user's words as the description |
| Several clinics match | Asks which one |
| Nobody is named, and the family has several members | Asks who it was for. "I" is the user |
| "Is this normal?", "Do I need a root canal?" | Gives no medical advice and suggests asking a dentist |

## 5. When something goes wrong

| Answer | What the agent does |
|---|---|
| `VALIDATION_ERROR` | Asks about the named field, then prepares again |
| `DRAFT_EXPIRED` | Prepares again and asks for confirmation again |
| `REFERENCE_NOT_FOUND` | Looks the clinic or visit up again |
| `CONFIRMATION_DECLINED` | Asks what should be different. Nothing was saved |
| `CONFIRMATION_UNANSWERED` | Asks whether to try again. Nothing was saved |
| `CONFIRMATION_UNAVAILABLE` | Says that this app cannot show Toothwallet's question and that nothing was saved |
| No answer from a confirm tool, or `INTERNAL_ERROR` | Calls it again with the same `draftId`. This cannot create a duplicate |
| The database is not running | Says that Toothwallet needs to be started |

## 6. Hands-free use

By default the last step needs a tap or click: the app shows Toothwallet's question. That is deliberate, because speech is easily misheard and a model's claim that the user agreed proves nothing.

`MCP_CONFIRMATION=agent` leaves the question to the agent. It is needed for apps that cannot show the question, and for saving by voice alone. The app may still ask for approval of the confirm tool, which then is the only safeguard outside the agent.

## 7. What is tested

| Checked automatically | Not checked automatically |
|---|---|
| Every call and result in section 3, in order | Whether a certain agent extracts the right values |
| Nothing is saved by a prepare or cancel call | Whether it asks the right questions |
| The instructions name only tools and errors that exist | Speech recognition |

The right side depends on the agent and model, and testing it automatically would need an AI provider. Try it by hand with your own agent: say the user's lines of section 3 and compare.
