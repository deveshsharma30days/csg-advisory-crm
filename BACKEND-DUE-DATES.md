# Due dates of filings (INC-20A) and reminders to clients

Asked by Devesh on 29 Dec 2026: a reminder to clients directly 30 days before
a due date, and the INC-20A due date and filing date.

## Update, 29 Dec 2026: a second form, ADT-1

Asked by Himanshu (CSG): Form ADT-1, appointment of the first auditor, for
private limited and OPC companies (he confirmed both forms are for these two
types only). The first auditor is appointed within 30 days of
incorporation (section 139(6)); ADT-1 is filed within 15 days of the
appointment. The CRM tracks the 30-day date. His reminder wording is used.

So the answer to question 7 below is yes: more forms follow. The front end now
keeps a list of forms (`FORMS` in `src/lib/complianceApi.js`): id, days from
incorporation, how many days before to remind, company types. Please make the
server's filings general in the same way, keyed by a form id (`inc_20a`,
`adt_1`), not fields for one form.

| Form id | Due | Company types | Reminder starts |
| --- | --- | --- | --- |
| `inc_20a` | incorporation + 180 days | private_limited, opc (incorporated from 2 Nov 2018) | 30 days before |
| `adt_1` | incorporation + 30 days (auditor's consent within the first 15) | private_limited, opc | from incorporation |

| `adt_1_consent` | incorporation + 15 days: the auditor's consent ADT-1 needs, "received" not "filed", no SRN | private_limited, opc | from incorporation |

One more question: should the list of forms (days, company types, reminder
wording) live on the server, so CSG can add a form without a front-end change?

## What the front end does today, without any new server work

- Works out the INC-20A due date for each lead: incorporation date + 180 days,
  for Private Limited and OPC leads incorporated on or after 2 Nov 2018.
- "Due dates" page: due in 30 days, overdue (last 180 days), not due yet,
  filed. It reads the real `GET /leads` with `incorporated_from` and
  `incorporated_to`, 100 at a time.
- "Remind the client": a ready email (company, CIN, due date, what we need),
  which the agent can change, opens in the agent's own Outlook addressed to
  the client. Afterwards a note is added to the lead with the real
  `POST /leads/{id}/notes`.
- Lead page, Company details: an INC-20A card with the same actions.

## What is a placeholder (one file: `src/lib/complianceApi.js`)

Kept in the browser, so each person sees only their own:
- the date INC-20A was filed, and the SRN;
- when the client was last reminded.

## Questions for the backend

1. Can each lead store filings? We need, per lead and per form:
   `filed_on` (date), `srn` (text, optional), and the server's own `due_on`.
2. Is "incorporation date + 180 days" the rule you want on the server for
   INC-20A, or should the due date be a stored date an admin can correct?
3. Company types: today a lead is `private_limited`, `opc`, `llp` or `other`.
   Should `other` (for example a public limited company) also get INC-20A?
4. Can the server send an email to a client by itself on a schedule (not
   through an agent's Outlook)? The wish is: 30 days before the due date, to
   the lead's main contact, once, and again when it is overdue if you agree.
5. Which sender address would those emails come from, and should the
   assigned agent get a copy?
6. Should a client who was reminded appear in the lead's timeline as its own
   entry (like `quotation_reminder_sent`) instead of a note?
7. Will other forms follow (for example annual filings)? If yes, a general
   "filings" list is better than fields only for INC-20A.

## What the front end would call (names are a suggestion)

    GET  /leads/{id}/filings
    200: { "data": [ Filing ] }

    PUT  /leads/{id}/filings/inc_20a      { "filed_on": "2027-01-04", "srn": "AA1234567" }
    200: Filing.   filed_on null = not filed after all.
    422 with fields.filed_on for a date in the future or before incorporation.

    GET  /filings?form=inc_20a&status=due_soon|overdue|later|filed&limit=&offset=
    200: { "data": [ Filing + lead: { id, reference, company, contacts } ], "total", "limit", "offset" }
    Sorted by due_on. This replaces reading the leads page by page.

    PUT  /leads/{id}/filings/inc_20a/reminders   { "enabled": true }
    Turns the automatic reminder to the client on or off for one lead.

    Filing: {
      "form": "inc_20a", "due_on": "2027-01-06", "filed_on": null, "srn": "",
      "status": "due_soon",            due_soon | overdue | later | filed | not_needed
      "days_left": 8,
      "reminders": { "enabled": true, "last_sent_at": null, "sent": 0, "next_on": "2026-12-07" }
    }
