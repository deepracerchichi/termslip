# Design: AI Proposal Application

Status: draft for review. Source requirements: [PRD](../PRD.md).

## 1. Problem and principle

Proposals take too long to write and their quality depends on the author. This app drafts them with Claude while people stay in control.

**Principle: nothing unverified reaches a client.**

## 2. Users

| Role | Can | Cannot |
| --- | --- | --- |
| Salesperson | Create, generate, edit, regenerate, submit, send an approved proposal | Approve anything |
| Sales Director | Review, approve, return with comments | Approve a proposal they created |
| Client (no login) | View the sent proposal through a private link, download the PDF | See drafts, notes or history |

Public sign-up is off. Accounts are created by a seed script.

### Authentication and authorization

| Topic | Design |
| --- | --- |
| Sign-in | Supabase Auth with email and password |
| Sign-up | Disabled in Supabase itself, not only hidden in the app |
| Roles | Stored in `profiles`, writable only by an admin script. Never taken from user-editable metadata |
| Sessions | Secure, HttpOnly cookies. Sign-in and data access go through the server |
| Checks | Every server action verifies the user with Supabase and checks role and ownership. Route redirects are convenience only |
| Database | Row level security as a second barrier |
| Visibility | A salesperson sees their own proposals; the director sees all |
| Guessing | The same error for unknown email and wrong password, plus Supabase rate limits. Because sign-in goes through our server, those limits see the server's address and are shared by all users. A per-account limit in the app is a next step |
| Leavers | An `active` flag, checked on every request |
| Password reset | Admin script. Self-service reset is a later addition |
| Second factor | Not enabled, so reviewers can use demo accounts. A real deployment would require it for directors, or use company single sign-on |
| Demo accounts | Passwords go in the submission, never in the repository |
| Client link | No login: anyone holding the link can view. It expires after 30 days and can be revoked |
| Cron endpoint | Requires `CRON_SECRET` |

Tests must show that a salesperson cannot approve, cannot read a colleague's proposal and cannot change their own role, including by calling the API directly.

### Data and operations

- Client details and supporting material are sent to the Claude API. The form says so, and test data is fictional.
- Logs hold identifiers and errors, not proposal text or secrets.
- Database changes are versioned migration files in the repository.
- Free tier has limited backup protection, so demo data is reproducible from a seed script.

## 3. Scope

**Core (the seven PRD tests)**

- Intake form based on [the intake fields](../assets/intake-form-fields.md), plus supporting material (pasted text or an uploaded text file)
- Sectioned generation, editing and single-section regeneration
- Director approval
- PDF, email with private link, event log
- Visible failures with retry

**Standout**

1. Grounding check on generated text
2. Document types as configuration: proposal, statement of work, quote
3. Director review screen: flags, changes since last review, history
4. Automated tests and AI evaluation samples

**Also in (built with the core, small)**

| Feature | Behaviour |
| --- | --- |
| Notifications | Directors are emailed on submission; the owner on approval or return. A failed notification is logged and never blocks the action |
| Validity date | Required, shown in the email and PDF, 30 days by default. Part of the approved hash |
| Currency and amount | Separate fields, with optional pricing notes, formatted by code |
| Standard terms | Fixed wording per document type, inserted by code, never written by Claude |
| Generation record | Model, prompt version, tokens and cost saved with each generated section |
| Automated checks | Lint, type check and tests run on every push (GitHub Actions) |

**Extras, in this order, only once the seven scenarios pass**

1. Daily reminder to directors about proposals waiting more than 24 hours
2. Duplicate an earlier proposal as a starting point
3. Email alert to an administrator when a delivery or generation fails
4. Delete a client's proposals and materials on request, keeping an anonymous event record
5. Client accepts or requests changes from the link, refused after the validity date

A director stand-in needs no extra work: any user with the director role can approve.

**Out of scope, documented as next steps:** company single sign-on and second factor, approval levels by deal value, a price list and discount limits, CRM integration, payments, e-signature, bounce tracking, a company email domain, multiple companies, a template editor, a staging environment, real-time co-editing.

## 4. States

```
draft ──submit──> pending_approval ──approve──> approved ──send──> sent
  ^                     │                          │
  │                     └──return──> changes_requested
  │                                      │         │
  └──────────────── any edit ────────────┴─────────┘
```

- Approval belongs to one exact version, identified by a hash of its content and recipient.
- Any edit after approval, including the client's email address, returns the proposal to `draft`.
- A sent version is frozen. Changes start a new version that needs approval again.
- A failed send leaves the proposal `approved`. It never shows as `sent`.
- If the mail server times out and delivery is uncertain, the attempt is marked `unknown` and a person must check before retrying.

## 5. Data

| Table | Holds |
| --- | --- |
| `profiles` | User and role |
| `proposals` | Intake fields, document type, status, owner |
| `supporting_materials` | Notes and extracted file text |
| `sections` | Current text of each section |
| `section_versions` | Every earlier text, with author and source (AI or human); for AI text, the model and prompt version. Tokens and cost are logged per call in `events` |
| `flags` | Missing or unsupported items, and how each was resolved |
| `approvals` | Decision, director, comment, content hash |
| `deliveries` | Each send attempt, frozen content, hashed link token, result |
| `events` | Append-only log of actions and failures |

Row level security is on for every table. State changes happen only through server code and database functions.

## 6. Generation

- **Code owns the facts.** Names, dates, price and timeline are inserted from the form. Claude writes the narrative sections.
- **Structured output.** Claude returns sections and a list of information gaps against a schema.
- **Untrusted input.** Supporting material is passed as reference data, not as instructions.
- **Traceability.** Each section records which supporting material it used.
- **Grounding check.** Code finds amounts, percentages, dates and durations in the narrative and checks each against the inputs. A second Claude pass looks for unsupported promises. Findings become flags.
- **Flags block approval.** The salesperson fixes the issue and records what they did, or the director accepts the flag with a written reason. Both notes are visible at review.
- **Failures.** Timeouts, rate limits, refusals, truncated or invalid output are logged and shown. Existing sections are never overwritten by a failed call.
- **Models.** `claude-haiku-5-5` writes and reviews. Writing and review models are separate environment variables. Before submission, about five sample inputs are compared against `claude-sonnet-5-6`; the writing model changes only if the difference is visible. Project API budget: $10.

### Cost controls

- Claude is called only when a user asks for it, never on page load or autosave.
- Regenerating a section generates that section only.
- Each call has an output limit and an explicit effort level.
- Token counts and estimated cost are logged per call and shown per proposal.
- Automated tests use recorded responses. Only the AI evaluation calls the real API.
- Per-user rate limits and a daily cap in the app, plus a spend limit on the API account.

## 7. Risks

| Risk | Control |
| --- | --- |
| Unapproved proposal sent | Server and database both check the approved hash at send time |
| Invented price or promise | Facts inserted by code, grounding check, director review. The check reduces the risk but cannot remove it |
| Email sent twice | One active send per version, enforced by the database |
| Silent failure | Every external call writes its result to `events` |
| Public app abused | Login, per-user rate limits, daily send cap |
| Client link guessed | Long random token, stored hashed, revocable |
| Database paused when idle | Daily scheduled ping |
| Secrets leaked | `.env` ignored by git, secret keys used only on the server |

### Edge cases

| Case | Handling |
| --- | --- |
| Generate or Send clicked twice | Button disabled, and the server rejects a second request in progress |
| Two people edit the same section | A stale save is refused and the user is asked to reload |
| Director approves while the text is changing | Approval names the version reviewed; if it changed, it is refused |
| No director available | Proposal stays pending; approval never happens automatically |
| Mistyped client email | Format is validated and the address is shown again before sending |
| Email bounces after being accepted | Not detected with Gmail SMTP. `sent` means accepted for delivery; documented as a limitation |
| Very large or unreadable supporting file | Size and type limits with a clear message; nothing is silently cut |
| Currency symbols such as ₦ in the PDF | Embed a font that has them, and test it |
| Very long company names or sections | PDF wraps and breaks pages correctly |
| Client link for an older version | Shows that a newer version exists, or that the link was revoked |
| Call date in the future | Rejected by the form |
| Proposal date and time zone | Issue date uses one configured time zone |

## 8. Acceptance criteria

| # | Scenario | Passes when |
| --- | --- | --- |
| 1 | Normal generation | A complete form produces every section of the chosen type, with price and timeline identical to the input |
| 2 | Missing information | Empty required fields block generation; thin inputs raise flags; no price or date is invented |
| 3 | Supporting material | A distinctive requirement in the notes appears in the relevant section and is attributed to them |
| 4 | Section regeneration | Only the chosen section changes, and the previous text can be restored |
| 5 | Human approval | Sending before approval is refused by the server, including by direct API call; editing after approval cancels it |
| 6 | Delivery and logging | The recipient gets the email, the link and PDF match the approved version, and the event log shows each step |
| 7 | Failure handling | Broken generation, PDF, email and logging each show a clear error with step and time, and can be retried |

## 9. Decisions

| Decision | Chosen | Rejected, and why |
| --- | --- | --- |
| App | Next.js with TypeScript | FastAPI with React: two deployments in a four-day build |
| Data and login | Supabase (Postgres) | Own auth: avoidable security risk |
| Hosting | Vercel | Render free tier: blocks SMTP and sleeps. Vercel's free plan is for non-commercial use only |
| Email | Gmail SMTP with an app password | Resend: needs a domain to reach others. Gmail's low daily limit is acceptable for a demo |
| PDF | Generated in code from the frozen version | Headless browser: heavy on serverless hosting |
| Workflow | State machine in the app | n8n or queues: more parts than the problem needs |

## 10. Plan

| Day | Goal |
| --- | --- |
| Tue 29 Dec | One proposal end to end, deployed |
| Wed 30 Dec | All seven scenarios passing |
| Thu 31 Dec | Standout features and extras until midday, then evidence, documentation, video |
| Fri 1 Jan | Buffer and submission |
