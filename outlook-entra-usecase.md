# Use Case: Microsoft Outlook & Entra Integration with CSG Advisory CRM

**Prepared for:** Vipin Sir (Microsoft Entra / IT Admin)
**Prepared by:** CSG Advisory Tech Team
**Date:** 31 December 2026
**Purpose:** This document explains what we need, why we need it, and where it will be used — so that you can grant the appropriate access in your Microsoft tenant.

---

## 1. What Is CSG CRM?

CSG Advisory CRM is a web application used by CSG Advisory's sales and advisory agents to manage leads, send quotations, and communicate with clients. It is hosted at `https://crm.csgadvisory.com`.

---

## 2. What We Are Asking For

We are asking you to register one **Microsoft Entra application** (also called an Azure AD app) in your tenant.

This app will allow our CRM server to connect to the Microsoft Graph API on behalf of each agent, so the CRM can:

| Capability | What the agent sees in CRM |
|---|---|
| Read & send emails | A built-in mailbox inside the CRM — no need to switch to Outlook |
| Send quotation PDFs | "Send via Outlook" button in the quotation editor |
| Compose and reply | Write emails, reply to clients, all from within CRM |
| Download attachments | View client documents attached to emails |

---

## 3. How It Works (Simple Flow)

```
Agent opens CRM  →  clicks "Connect Outlook"
         ↓
CRM redirects to Microsoft login (your tenant)
         ↓
Agent logs in with their @csgadvisory.com account
         ↓
Microsoft asks: "Allow CSG CRM to read and send your mail?"
         ↓
Agent clicks Allow
         ↓
CRM receives a secure token and stores it on the server
         ↓
Agent can now read, write, and send emails from inside CRM
```

The agent can disconnect at any time from the CRM settings page. No passwords are stored — only the secure OAuth token that Microsoft issues.

---

## 4. Permissions Required and Why

We need **delegated permissions** only (meaning the app acts as the signed-in agent, not as an admin or background service).

| Permission | Why We Need It |
|---|---|
| `Mail.ReadWrite` | Read the agent's inbox, sent items, and folders inside CRM; mark emails read/unread |
| `Mail.Send` | Send quotation emails and client replies from the agent's mailbox |
| `User.Read` | Display the agent's name and email address in the CRM header |
| `offline_access` | Keep the connection alive so the agent does not have to re-authorise every hour |

**We do NOT need:**
- Admin consent (each user authorises individually)
- Access to any other user's mailbox
- Calendar, files, Teams, SharePoint, or any other Microsoft service
- Any write access to directory/user accounts

---

## 5. What You Need to Create in Entra

1. **New App Registration** in your Entra tenant (Azure AD)
   - Name: `CSG CRM` (or any name you prefer)
   - Supported account type: **Accounts in this organizational directory only** (single-tenant)

2. **Redirect URI** (must be exact):
   ```
   https://crm.csgadvisory.com/outlook
   ```
   Platform type: **Web**

3. **API Permissions** (all delegated, not application):
   - `Mail.ReadWrite`
   - `Mail.Send`
   - `User.Read`
   - `offline_access`

4. **Client Secret** — one secret for the CRM server (we store it securely, never in front-end code)

5. Please share with us:
   - **Tenant ID**
   - **Client ID** (Application ID)
   - **Client Secret value**

---

## 6. The Outlook Add-In (Separate, Already Working)

In addition to the mailbox inside the CRM, we also have an **Outlook Add-In** — a small panel that appears inside Outlook itself (web or desktop). This add-in:

- Shows the agent their pending quotations while composing an email
- Lets them attach a quotation PDF and populate the email body in one click
- Shows lead details when reading a client's email

This add-in is **already built and deployed**. Installing it only requires the agent to load a manifest file — no Entra setup is needed for the add-in itself. We mention it here so you have the full picture.

---

## 7. Scope of Access — What We Will NOT Do

- We will not access any mailbox other than the agent who explicitly authorises
- We will not access tenant-level admin data
- We will not store email content in any third-party system (emails remain in Microsoft 365; we store only references and PDFs on our own server)
- We will not share credentials outside the CSG tech team

---

## 8. Summary

| Item | Detail |
|---|---|
| App type | Microsoft Entra (Azure AD) single-tenant app registration |
| Who authorises | Each agent individually (delegated, not admin) |
| Redirect URL | `https://crm.csgadvisory.com/outlook` |
| Permissions | `Mail.ReadWrite`, `Mail.Send`, `User.Read`, `offline_access` |
| Data stored | OAuth token on CSG's server; no passwords |
| CRM URL | `https://crm.csgadvisory.com` |

Please share the **Tenant ID**, **Client ID**, and **Client Secret** once the app is registered, and our backend team will complete the setup.

Thank you for your time and support, Vipin Sir.

---

*CSG Advisory Tech Team — tech.support@fundsmama.com*
