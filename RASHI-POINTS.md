# Points raised by Rashi ma'am on the CSG CRM

From the FundsMama app WhatsApp group, 29 Dec 2026. Status as of 29 Dec 2026.
"Done locally" means built and checked on the demo on Devesh's Mac, not pushed
and not on the live site.

| # | What she said | Status |
|---|---|---|
| 1 | She cannot log in to the CSG CRM, even after changing the password several times. | Still open. The reason is not known. Someone has to look at her user on the live CRM (is it active, which email, was the last reset used) or Shreyan has to check the server. |
| 2 | Add "forgot password" on the login screen. | Screen done locally, not live. Works only after the server can send the reset email (Shreyan). |
| 3 | Add login by OTP (a code). | Screen done locally, not live. Works only after the server can send the code (Shreyan). |
| 4 | She cannot see whether she is typing the right password. | Done locally, not live. An eye button in the password box shows or hides it. Needs no server work. |
| 5 | "Assigned to" is still not fixed (lead assigning). | Partly done locally, not live. See below. |
| 6 | Write down all her points, send her the list, and work on them. | This list. |

## Point 5, lead assigning

It is not yet clear which part she finds broken. What exists and what changed:

- On a lead's own page, an admin can pick who it is assigned to. Already live.
- In the leads table, an admin can tick several leads and press "Assign to".
  Already live.
- In the side panel of the leads list (board or table), "Assigned to" was only
  text. Now an admin can change it there too. Done locally, not live.
- An agent cannot assign leads. That is the server's rule, not a fault.

Devesh, 29 Dec: he thinks she means assigning many leads at once. That
existed only for the 25 leads on one page of the table, and ticks were lost
when turning the page. Done locally, not live:

- Ticks stay while turning pages.
- "Select all N leads that match" picks every lead of the current filters
  (up to 5000), so one Excel import can be handed over in one go.
- More than 500 leads are sent in batches of 500, the server's limit.
- On the board, admins see a line that leads to the table for this.

Found on 29 Dec: the live site runs an older build. It does not have the fix
of 28 Dec for the lead page, where on a medium-width window the right panel
(which holds "Assigned to") was squeezed and cut off. That fix is on GitHub
and waits for a deploy. This is the most likely reason it still looks unfixed
to her. The live server itself has both assigning routes.

One question for her: when she assigns a lead, what happens? Is the option
missing, does it show an error, or does the name not stay?

## Needed from Shreyan

- Check why her sign-in fails (point 1).
- Email sending on the server and the endpoints in BACKEND-LOGIN-HELP.md
  (points 2 and 3).

## Note

A temporary password and one person's login details were typed into the
WhatsApp group on 29 Dec. They are not copied anywhere here. Both passwords
should be changed, since everyone in the group can read them.
