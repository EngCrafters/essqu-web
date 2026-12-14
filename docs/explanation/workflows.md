# Workflows

How each user-facing action travels from the UI to Core or Supabase and back. Core is the
authority for every rule mentioned here. The website validates input only to help the visitor
and validates Core's answers before rendering them. Endpoint details are in Core's
[API reference](https://github.com/EngCrafters/engsoc-platform/blob/main/docs/reference/api.md).
Core's side of the same flows is in its
[workflows](https://github.com/EngCrafters/engsoc-platform/blob/main/docs/explanation/workflows.md).

## Reading events

```mermaid
sequenceDiagram
  participant B as Browser
  participant W as Website server
  participant C as Core API
  B->>W: GET /events
  W->>W: getEventsTimeline() → listCoreEvents('all')
  W->>C: GET /events?period=upcoming (Bearer key), then follow nextCursor
  W->>C: GET /events?period=past (Bearer key), then follow nextCursor
  C-->>W: data (events) and meta.nextCursor
  W->>W: validate (schemas.ts), drop invalid events, adapt (adapter.ts)
  W-->>B: timeline HTML (or the error state when unavailable)
```

- **Paging.** Up to five pages of 20 per period. A list still truncated after five pages is
  logged (`truncatedAfterPages`). An event that moved from upcoming to past between two cached
  pages appears once.
- **Unavailable.** A Core failure, a missing configuration or an invalid envelope makes the
  result `unavailable`. The page shows an error state with a retry link and the rest of the site
  keeps rendering. No sample events are substituted.
- **Languages.** Core sends each event's English and Arabic title and description (Core ADR 0050);
  every event surface (homepage cards, the timeline, the event page, its registration form, the
  member's events, page titles and search descriptions) shows the visitor's language and falls back
  to the other, with `dir="auto"` so text in the other script lays out correctly. An event dated in
  the past (Core ADR 0049) appears under Past events with registration closed. An event with an end
  time (Core ADR 0051) shows its time range, stays among upcoming events with registration closed
  while it is under way, and moves to Past events once it ends. Registration follows Core's
  `availability`, which stays `closed` when an organizer moved a finished event to a future date.
- **Fields.** Core does not publish an event type, end time, capacity counts, programme or
  disciplines, so those parts of the design stay hidden
  ([`lib/core-api/adapter.ts`](../../lib/core-api/adapter.ts)). `availability` (`open`,
  `waitlist`, `closed`), `coverImageUrl` and `phoneRequired` drive the registration panel.
- **Descriptions** render plain text with safe HTTP(S) links, without evaluating HTML
  ([`lib/event-description.ts`](../../lib/event-description.ts)).

## Event registration

Each event registers in one of four ways (Core ADR 0053), shown in the card beside the event's
title and on its cards in lists:

| Method     | The card shows                                                                                                                                                                       |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `internal` | The ESSQU registration below: the simple dialog, or **Open the registration form**, which scrolls to the form under the description, clear of the sticky navigation bar            |
| `external` | **Register now** to the organizer's link, in a new tab (`rel="noopener noreferrer"`), naming where it leads (Google Forms, Microsoft Forms… otherwise the site's address)       |
| `email`    | **Register by email**: a `mailto:` link with the subject "Registration for <title>" ("التسجيل في <title>"), and the address with a copy button for devices without an email app |
| `none`     | That no registration is needed                                                                                                                                                       |

The state comes from Core: open, waitlist, full, not open yet (with the opening date), closed, or
none. A link or address is shown only while registration is open; a past event says it has ended
([`RegistrationElsewhere.tsx`](../../components/pages/events/RegistrationElsewhere.tsx)). The
registration panel is [`components/pages/events/RegistrationPanel.tsx`](../../components/pages/events/RegistrationPanel.tsx);
for the ESSQU form it picks one of two paths.

### Guest (no member session)

1. The visitor enters a name (1–200 characters, no control characters) and an email (at most
   254 characters). `validateRegistration` mirrors Core's limits.
2. If the event has `phoneRequired`, a phone in international format is required
   (`+` followed by 7 to 15 digits; `normalizePhone`).
3. The browser sends `POST {CORE_API_BASE_URL}/events/{id}/registrations` with
   `{attendeeName, attendeeEmail, intent, attendeePhone?}`, `credentials: 'omit'`, a 15-second
   timeout and a fresh `X-Request-Id` ([`lib/core-api/registration.ts`](../../lib/core-api/registration.ts)).
4. Core's answer becomes an outcome:

| Core answer                               | Outcome shown                                                                                                                                                                                                                            |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 201 `{data:{status:"confirmed"}}`         | Confirmed                                                                                                                                                                                                                                |
| 201 `{data:{status:"waitlisted"}}`        | On the waitlist                                                                                                                                                                                                                          |
| 409 with `reason`                         | `event-full` turns the dialog into the waitlist dialog (joined only by a second explicit submit); `registration-available` returns to registering; `registration-closed`, `already-registered` and `already-waitlisted` are said plainly |
| 422 naming `attendeePhone`                | Phone required                                                                                                                                                                                                                           |
| 422 naming other fields                   | Field errors                                                                                                                                                                                                                             |
| 404                                       | The event is no longer public                                                                                                                                                                                                            |
| 429 with `Retry-After`                    | Rate limited. A resubmit inside the window is answered locally without sending.                                                                                                                                                          |
| 503, timeout, CORS refusal, anything else | "Can't be done right now"                                                                                                                                                                                                                |

A registration is never retried automatically: a second POST would be a duplicate.

### Signed-in member

The panel loads `GET /me/events/{id}/attendance` with the member's access token to get the
verified profile and any existing registration.

1. If the event needs a phone and the profile has none, the member enters one. The panel saves it
   first with `PATCH /me/profile {phone}`.
2. The browser sends `POST /me/events/{id}/registrations {intent}`. There is no name or email in
   the body, because Core takes identity from the token.
3. Core answers 201 with `confirmed` or `waitlisted`, or a problem whose `errors[0].code` is a
   domain code. The panel maps the codes `ALREADY_REGISTERED`, `ALREADY_WAITLISTED`, `EVENT_FULL`,
   `REGISTRATION_CLOSED`, `REGISTRATION_AVAILABLE` and `PHONE_REQUIRED` to the same messages as
   the guest path.
4. **Approval during a session.** If Core answers `403 MEMBER_REQUIRED` while the person was
   approved during a long-lived session, `fetchMemberEvent` calls `GET /me/membership` once. That
   call completes Core's activation, and the panel retries
   ([`lib/core-api/member-events.ts`](../../lib/core-api/member-events.ts)).

A signed-in person who is not a member can still choose the guest path explicitly. The website
never switches to guest mode silently when membership infrastructure is missing.

### An event with its own questions

Core's event detail names the event's registration form (`registrationForm: { id, custom }`, Core
ADR 0046). When `custom` is true the form asks more than name, email and phone, or has its own
title, introduction or confirmation: the event page shows the form in a full-width section below
the description, with the form's own title (when it differs from the event's) and introduction
beside it, and the panel's button (**Open the registration form**) leads there. After the form is
sent, the card above shows the result too. If Core refuses the plain registration with 409
`form-required` (a form changed since the page was read), the panel offers the same link.

## Registration forms (Core ADR 0046)

[`components/pages/forms/RegistrationForm.tsx`](../../components/pages/forms/RegistrationForm.tsx)
renders any published form: an event's (on its page and at `/forms/{id}`), a project's (listed on
the project page) or a standalone one (`/forms/{id}`, the link organizers share).

1. **Who registers.** With a member session the component asks Core for the member's profile and
   own registration (`GET /me/profile`, `GET /me/forms/{id}/registration`). A member registers
   from the profile; a guest enters a name, an email and, when the form asks, a phone. A
   members-only form asks guests to sign in (`/login?next=/forms/{id}`, an allowed return); a
   signed-in account without a membership registers as a guest on other forms.
2. **Answering.** The questions render by type (text, email, phone, number, date, dropdown,
   single and multiple choice, yes/no, consent, file) with sections, descriptions and page
   breaks; labels appear in the page's language, or the other one when missing. Conditions are
   evaluated as the visitor answers, with a copy of Core's rules
   ([`lib/forms/rules.ts`](../../lib/forms/rules.ts)); hidden answers are never sent. **Next**
   checks the page, **Submit** everything, and the first problem takes the focus.
3. **Teams.** On forms that take teams the visitor chooses individual or team (when both are
   allowed), names the team and lists teammates (name and email) within the form's sizes. A team
   leader can **Copy required details** (نسخ البيانات المطلوبة): a plain-text message in the page's
   language for WhatsApp or any app, with each teammate's name and email and the form's questions
   about teammates (`teammateQuestions` from Core), grouped under their sections, choices listed,
   optional and conditional questions marked. Labels only, never answers
   ([`lib/forms/teammates.ts`](../../lib/forms/teammates.ts); Core tests the same example,
   `tests/fixtures/teammate-message.json`). Not shown to someone registering alone.
4. **Files** upload as soon as they are chosen (`POST /forms/{id}/uploads`, PDF, JPEG or PNG up
   to 4 MB, checked again by content in Core); the answer is the upload's id.
5. **Sending.** One `POST`, never retried. Core answers `confirmed`, `waitlisted` or `pending`
   (reviewed forms), shown with the form's confirmation message; a full form offers its waitlist
   (joined by a second explicit submit); field problems return to their page; conflicts, rate
   limits and failures are said plainly.
6. **Afterwards (members).** The form's page shows the member's registration, its status and
   answers, and, when the form allows, **Edit my answers** (`PATCH`) and **Withdraw my
   registration** (`DELETE`, after a confirmation). A withdrawn or rejected registration leaves
   the form open to register again.

## Membership application and account

```mermaid
sequenceDiagram
  participant B as Browser (/register)
  participant C as Core API
  participant A as Supabase Auth
  Note over B: the page was rendered with GET /membership-options (server, never cached: settings and committees)
  Note over B: step 1 the details (Continue sends nothing), step 2 a committee and team, or the Society only
  B->>C: POST /membership-applications (multipart text fields, optional committee and team, no file, no credential)
  C-->>B: 201 status (approved under Core's automatic policy, else pending_review) with statusToken
  B->>B: store statusToken in localStorage
  opt Supabase configured and a password was chosen
    B->>A: signUp(email, password, emailRedirectTo = site /login)
    A-->>B: ok (a confirmation email is sent)
  end
  Note over B,C: Later visits
  B->>C: POST /membership-applications/status (statusToken in body)
  C-->>B: status, submittedAt, decidedAt, activated, accountActivation, enrollment
```

- **Two steps** (Core ADR 0036). The first is the form below, unchanged; Continue runs its checks
  and slides to the second ([`CommitteeStep.tsx`](../../components/pages/register/CommitteeStep.tsx)):
  every live committee as a card with its English and Arabic name and description, its active
  teams and whether each accepts applications, then a searchable committee choice, a dependent
  team choice and "Join the Society only". A committee closed itself but with an open team is
  chosen through that team; one closed throughout cannot be chosen. Both steps share one state
  (Back loses nothing), the slide follows the reading direction and respects reduced motion, and
  the registration is sent once, from the second step. A committee or team Core finds closed at
  submission is reported there and the committees are read again; a first-step field Core refuses
  sends the applicant back to it. Since Core ADR 0038 the choice needs no approval: the result says
  the registrant joins the committee when their membership starts (or is on it already, with an
  immediate account), and members change it later from their profile.
- **Truthful messages.** The page note
  ([`RegistrationNote.tsx`](../../components/pages/register/RegistrationNote.tsx)) describes the
  settings in force, read fresh (`getFreshMembershipOptions`, `no-store`), but only the step the
  member takes themselves: confirming the email (email-confirmation accounts) or setting a password
  from the invitation (no website sign-in, reviewed applications). With an immediate account there
  is no note; the page does not explain approval or activation. It steps aside once an application
  is sent (or a returning
  visitor's status is shown), and the result screen then states the membership, the account
  (including when immediate activation fell back to email confirmation) and the committee
  separately. A stale cached copy of the settings once made the note and the result disagree.
- **Form** ([`components/pages/register/RegisterForm.tsx`](../../components/pages/register/RegisterForm.tsx),
  [`lib/core-api/membership.ts`](../../lib/core-api/membership.ts)):
  - full name, any valid email address, a category, up to four interests and consent (version
    `2026-11-v2`). No discipline (Core ADR 0037): members set it in their profile;
  - by category (Core's `GET /membership-options` decides):
    - a University Student gives a university (listed, or "Other" with its name) and an
      academic year;
    - a Graduate may give an alma mater;
    - other categories give neither;
    - fields of a previous category are cleared when the category changes and never sent
      (`membershipFormData`);
  - no student ID and no ID card (Core ADR 0025). SQU students verify later, from `/profile`;
  - one request through `XMLHttpRequest` with a 90-second timeout, never retried. Without Core's
    options no form is shown: the page says it couldn’t be loaded and offers Try again, which
    reads `GET /membership-options` again from the browser.
- **Outcomes:**
  - 201 with `status: approved` (Core's `automatic` policy, Core ADR 0029) shows "Welcome to the
    society": the membership is approved and becomes active when the email is confirmed;
  - 201 with `status: pending_review` shows "Application received" with next steps;
  - 409 `already-applied` or `already-member` shows a notice;
  - 422 maps field errors onto the form;
  - 429 shows the rate limit (Core allows five per client address per hour);
  - anything else shows "couldn't be sent just now, nothing was saved".
- **Password.** When `SUPABASE_URL` and `SUPABASE_ANON_KEY` are set, the form asks for a password
  (8 characters to 72 bytes; [`lib/member-auth/password.ts`](../../lib/member-auth/password.ts)).
  The password goes only to Supabase Auth, after Core accepted the application. If sign-up fails,
  the application stays and the confirmation screen offers "Set up sign-in" to retry. Without the
  Supabase variables, the form has no password fields and the applicant gets Core's invitation
  after approval.
- **Status.** The 256-bit status token is the applicant's only handle. It is sent in a request
  body, never a URL. Returning visitors see "under review" or "approved", or a short note above a
  fresh form after a rejection.
- **Wording follows Core's policy.** `GET /membership-options` says `approval: automatic` or
  `review`; the note above the form ("Membership starts when you register." or "Every application
  is reviewed.") and the duplicate notice follow it. Only wording: Core decides at submission.
- **Membership starts in Core.** Under the automatic policy Core approves a valid application at
  submission, and the member record is created at the first confirmed sign-in (the confirmation
  link lands on `/login`, which calls `GET /v1/me/membership`). Otherwise it follows review and
  activation. Being signed in grants nothing by itself.
- **Account activation** (Core ADR 0030), a separate Core setting the 201 reports as
  `accountActivation`. `email_confirmation` (the default): Supabase sign-up and its confirmation
  email, as above. `immediate`: no email; the browser sends its status token to
  `POST /membership-applications/account`, Core creates the account and returns a one-time sign-in
  token, and the browser signs in with it (`verifyOtp`) and sets the chosen password with Supabase
  Auth (`updateUser`) ([`lib/member-auth/client.ts`](../../lib/member-auth/client.ts)
  `signInWithAccountToken`). The page then shows "You're signed in" and Open your profile. An
  address that already has an account gets "sign in with its password"; if Core cannot create
  accounts (`409 confirmation-required` or `503 not-configured`), the page falls back to email
  confirmation.

## Sign-in, confirmation and sign-out

[`components/pages/account/LoginView.tsx`](../../components/pages/account/LoginView.tsx):

1. The server passes `getMemberAuthConfig()`. **If it is `null`, the page shows "Sign-in isn't
   available right now. Please try again later." and renders no form.** This is the only place
   that message appears. It happens before anything is submitted, and only when `SUPABASE_URL` or
   `SUPABASE_ANON_KEY` is missing or invalid on the server (see
   [Configuration](../reference/configuration.md#supabase_url-and-supabase_anon_key)).
2. Otherwise the page starts in a "checking" state. It reads any Auth link in the address:
   `?token_hash=…&type=…`, a `#access_token=…` fragment or a Supabase error. It removes the link
   from the address bar and history, then verifies it (`verifyOtp` or `setSession`).
3. Without a link, it uses the stored session. With no session, it shows the form.
4. **Submit.** `signInWithPassword` runs in the browser.
   - Failures are classified without telling "no account" from "wrong password":
     invalid credentials, email not confirmed (with a "resend confirmation" action), disabled,
     rate limited, or "Sign-in couldn't be completed. Check your connection and try again."
   - "Keep me signed in" chooses `localStorage` over `sessionStorage`.
5. **Membership status.** After sign-in the page calls `GET /me/membership` with the access token.
   - It shows member, applicant stage, unconfirmed or none.
   - A `401` signs the browser out locally and shows the form again.
   - With a valid `?next=` and an approved member, it navigates there.
   - A temporary failure (no connection, a timeout, Core or Supabase briefly unavailable) is tried
     again up to three times within 20 seconds; the page and the account menu share one request.
   - If Core still cannot answer, it shows "Your membership status couldn't be loaded right now.
     Check your connection and try again", a reference code (matching the request ID in Core's
     logs), and **Try again**. It asks again by itself when the browser comes back online. The
     visitor stays signed in.
6. **Sign-out** (account menu or status view) calls `signOut({ scope: 'local' })` and clears the
   cached summary.

The account menu ([`lib/member-auth/account.tsx`](../../lib/member-auth/account.tsx)) draws its
state from the stored session first, then confirms with Supabase and Core. It follows sign-in,
token refresh, sign-out and other tabs.

## Password reset

1. `/forgot-password` calls `resetPasswordForEmail(email, { redirectTo: <site>/reset-password })`.
   The answer is the same for every address. Rate limits and outages have their own messages.
2. The email link must use Core's documented token-hash template:
   `{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=recovery`.
3. `/reset-password` shows the form only after it has verified a **recovery** link in this page
   load (`verifyOtp` or `setSession`). An ordinary session, or an email or user ID in the URL,
   cannot change a password.
4. `updateUser({ password })`, then `signOut({ scope: 'global' })` (falling back to local), then
   a link back to sign-in.

`/profile` settings also offer "send reset email" and an email change
(`updateUser({ email }, { emailRedirectTo: <site>/login })`)
([`components/pages/profile/AccountSettings.tsx`](../../components/pages/profile/AccountSettings.tsx)).
Core adopts a confirmed new sign-in email as the member's email if no other member uses it (any
valid address since Core ADR 0025; previously only SQU addresses).

## Member profile

[`components/pages/profile/MemberProfile.tsx`](../../components/pages/profile/MemberProfile.tsx)
loads, in parallel:

- `GET /me/profile`;
- `GET /me/events`;
- when projects are active, `GET /me/projects`.

| Action                                  | Request                                                          | Rules (website check; Core checks again)                                                                                                                                          |
| ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Edit phone, category, university, year, discipline, interests | `PATCH /me/profile {phone, category, institution, institutionName, academicYear, discipline, interests}` | The registration rules for the category (`draftProblems`, `editOf`); year 1–5 for students only; an optional discipline (one of the seven, or "No discipline" to clear it, Core ADR 0037); at most 4 distinct known interests; phone empty or international. Hidden unless both the site switch and Core's `features.profileEditing` allow it. |
| Upload or replace photo                 | `PUT /me/profile/photo` with the positioned square, JPEG or PNG  | Choose a JPEG, PNG or WebP up to 10 MB, then drag, use the arrow keys (Shift for larger steps) or zoom to position it in the square, with a guide of the portrait shape and a live preview. The square (1024 px) is sent; Core makes a 512 px WebP and the page shows what it became ("Profile photo optimized · 4032 × 3024 → 512 × 512 · 6.8 MB → 38 KB"). Hidden unless both switches allow it.                                                                                                             |
| Remove photo                            | `DELETE /me/profile/photo`                                       | Always allowed                                                                                                                                                                    |
| Correct name (or a legacy student ID)                         | `POST /me/profile/changes {field, value}`                        | `full_name` 2–200 characters; `university_id` 6–10 digits, offered only to members whose record has one (the earlier SQU-only form). A membership reviewer decides it in Core's dashboard.                                                                  |

Results are validated before rendering: `toOwnProfile` drops unknown disciplines and interests.
`401` sends the visitor to sign in, `403 MEMBER_REQUIRED` shows the non-member state, and `503`
shows a retry.

### Committee & team (Core ADR 0038)

[`CommitteeMembershipCard.tsx`](../../components/pages/profile/CommitteeMembershipCard.tsx) loads
`GET /me/committees` ([`member-committees.ts`](../../lib/core-api/member-committees.ts)) and shows
each committee the member is on, with the team. With no approval, the member joins a committee
(when on none), changes or leaves the team, moves to another committee, or leaves, through
`PATCH /me/committees {from, committee, team}`; Core answers with the new state, which replaces
what is shown. Only what is open now is offered (`choicesFor`): a committee itself when open,
otherwise through its open teams; the member's own committee and current team stay selectable.
A member who leads there sees why the change waits for an administrator (`LEADERSHIP_HELD`), and
an archived committee cannot be changed. A refusal that means the choices changed (`CLOSED`,
`NOT_FOUND`…) reads them again. English and Arabic.

### SQU verification and committee leadership (Core ADR 0025)

Two independent cards on `/profile`, each with its own loading, error (Core's request reference
and Try again) and empty state:

- [`SquVerificationCard.tsx`](../../components/pages/profile/SquVerificationCard.tsx)
  (`#squ-verification`) loads `GET /me/verification`;
- [`LeadershipCard.tsx`](../../components/pages/profile/LeadershipCard.tsx) (`#leadership`) loads
  `GET /me/leadership`; when Core reports `dashboardAccess`, it shows an "Open the dashboard"
  button to Core's `/admin`, and otherwise nothing about the dashboard.

| Action                        | Request                                                                                                                           | Rules (website check; Core checks again)                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Submit SQU verification       | `POST /me/verification/squ` (multipart `studentNumber`, `document`)                                                               | Number of 6–10 digits; a JPEG, PNG, WebP or PDF prepared by `prepareDocument` (photos re-encoded without metadata). Offered while Core's `canSubmit` is true; otherwise the next date is shown.                                                                                                                                                                                                                                                               |
| Request a leadership position | `GET /me/leadership/options`, then `POST /me/leadership/requests {committeeId, teamId (null for committee leadership), position}` | A committee; the assignment level (Committee leadership, or Team leadership when the committee has active teams); a team for team leadership only; then Chief or Assistant Chief. Changing the committee clears the level and team; changing the level clears the team. Hidden, with a "requests are closed" note, while Core reports `requestsOpen: false`. Core re-checks the switch, the path, duplicates and limits (`REQUESTS_CLOSED` 409 and the rest). |

`toSquState`, `toOwnLeadership` and `toLeadershipOptions` drop anything malformed. The cards never receive a
reviewer note, a reviewer's identity, a document key or the full student number. Decisions
appear on the next visit; no email is sent. A Chief or Assistant Chief appointment gives
dashboard access only through the permissions assigned to its committee or team (Core ADR 0027).
The profile does not explain permissions: the button appears only for a member who holds one, and
the dashboard checks every permission again.

**Email announcements** (Core ADR 0028). The profile's Account settings include an "Email
announcements" switch (`EmailPreferences.tsx`): `GET /me/email-preferences` loads the choice and
`PATCH /me/email-preferences {announcements}` saves it. Unsubscribe links in the society's emails
change the same setting in Core. Membership is unaffected either way.

## Project submission

[`components/pages/projects/ProjectSubmission.tsx`](../../components/pages/projects/ProjectSubmission.tsx)
and [`lib/core-api/member-projects.ts`](../../lib/core-api/member-projects.ts):

The Projects page links to the editor (`/projects/submit#project-editor`) and to the member's list
(`/projects/submit#my-projects`). Both appear only once the list has loaded, so the page scrolls to
the linked one then, after the webfonts load (their arrival changes the height above it). Until
then (signed out, not yet a member, or Core unavailable) the page shows an access panel beside its
introduction, and the same links bring that panel into view. Its Sign in button goes to
`/login?next=` with the page and the anchor, so a member returns to the list or the editor they
asked for.

1. List own projects: `GET /me/projects?offset=n`, 30 per page.
2. Create: `POST /me/projects {operation:"create", content}`. Save:
   `PATCH /me/projects/{id} {operation:"save", revision, content}`. Submit:
   `PATCH … {operation:"submit", revision}`. A stale revision returns 409.
3. Images: `POST /me/projects/{id}/media` with a JPEG, PNG or WebP of at most 10 MB (a file over
   3.5 MB is drawn smaller in the browser first, because Vercel refuses larger requests; Core
   optimizes it to WebP within 1 MB and the form shows the result), and
   `DELETE /me/projects/{id}/media/{media}`. The working revision selects up to 6 images
   (`content.mediaIds`).
4. A project is editable when the member is the author and it is a draft, rejected, changes
   requested, or the approved and published revision (`canEditProject`). Submitted and
   under-review revisions are locked.
5. Review, approval and publication happen in Core's dashboard. The member follows decisions in
   the project's history.

Content is validated against a strict schema on both sides
([`lib/core-api/projects.ts`](../../lib/core-api/projects.ts), `isProjectContent`). Either
language completes a text field.

## Attendance check-in

1. Organizers show a QR code in Core's dashboard. It opens
   `<PUBLIC_WEBSITE_ORIGIN>/events/{id}/attendance#checkin=<64 hex>`.
2. [`AttendanceConfirmation.tsx`](../../components/pages/events/AttendanceConfirmation.tsx) reads
   the fragment and removes it from history. It keeps the code in `sessionStorage` for at most
   three minutes, so it survives a sign-in round trip.
3. Not signed in: it goes to `/login?next=/events/{id}/attendance` and comes back.
4. It loads `GET /me/events/{id}/attendance` (profile, registration, `checkinOpen`, `closesAt`,
   and from Core's ADR 0032 `checkinState`, `mode` and `opensAt`). An older Core without `mode`
   is treated as registration-required.
5. Who may confirm: a confirmed registration, or any signed-in member when the event's attendance
   is **open** (Core records them as a walk-in). The page says when check-in is paused or has not
   started yet, and shows the opening time.
6. Only an explicit button press sends `POST /me/events/{id}/attendance {challenge}`. Loading the
   page never records attendance.
7. Core answers with `checkedInAt` and `walkIn`, or `NOT_REGISTERED`, `WAITLISTED`,
   `PENDING_REVIEW` (the organizers have not accepted the registration yet),
   `CHECKIN_CLOSED`, `CHECKIN_PAUSED`, `CHECKIN_NOT_STARTED`, `CHALLENGE_EXPIRED` or
   `INVALID_CHALLENGE`. Repeating the request returns the original time.
8. A registration form without an event (Core ADR 0047) checks in the same way at
   `/forms/{id}/attendance`, with `GET` and `POST /me/forms/{id}/attendance` and the form’s own date
   and place. The form’s page links to it while the form takes attendance, and so does the member’s
   profile (“My registrations”) until they have checked in.

### Check-in pass

A member can instead show their own pass to an organizer: "Show my check-in pass" on the profile
(events section) and on the attendance page.
[`MemberPass.tsx`](../../components/pages/events/MemberPass.tsx) loads
`GET /me/attendance-pass` and shows the QR Core rendered (an inline PNG; `toMemberPass` refuses
anything else). The code changes every minute and works for three, so the component fetches the
next one at `refreshAt`; nothing is stored in the browser. The organizer scans it in Core's
dashboard, and Core records the attendance.

## Leadership

`/leadership` draws the society's tree from Core (`GET /leadership`, Core ADR 0034), read on every
visit ([`leadership.server.ts`](../../lib/core-api/leadership.server.ts)); Core shares its answer for
30 seconds, so an appointment, a change or a revocation in the dashboard appears within about a
minute.

1. **The Board.** The Board Administration's leaders fill the first two rows (the first position's
   holder above, the others below), without the committee's name, through the homepage's
   [`LeadershipTree`](../../components/sections/LeadershipTree.tsx).
2. **Committees and teams.** Each live committee follows with its Chief and Assistant Chief and its
   active teams' leaders ([`LeadershipChart`](../../components/pages/leadership/LeadershipChart.tsx)).
   Every position is shown, so an empty seat reads "Vacant". Arabic committee names come from a
   translation by Core slug; teams carry their own Arabic names.
3. **Photos and profiles.** A leader's photo comes through `/media/leaders/{id}` while they lead; a
   leader without one shows the leaf frame's line drawing. Each name and photo links to
   `/leadership/{id}`, their current positions; anyone not leading now is not found there.
4. **Failure.** If Core is unavailable or its answer has any unexpected field, the page says the
   tree is unavailable instead of showing a partial or private one.
5. **Home and About** (Core ADR 0039). Both pages' leadership sections show the Board
   Administration's appointed leaders from the same answer
   ([`board.ts`](../../components/pages/leadership/board.ts)) through the same `LeadershipTree`,
   drawn smaller on About (`size="compact"`): the highest-ranked leader of the committee itself
   above, every other Board and Board-team leader below, titled with their position (and team), in
   rows of up to four with the last row centred. With nobody appointed, or Core unavailable, the
   sections say no leaders are appointed yet and name nobody.

## Public statistics (Core ADR 0039)

The home page's figures, the About page's figures and its annual record come from
`GET /statistics` ([`statistics.server.ts`](../../lib/core-api/statistics.server.ts)), read on every
visit and shared by Core for 30 seconds: a publish in the dashboard's Statistics Management shows
within about a minute, with no redeployment.

- **Figures.** [`StatsStrip`](../../components/sections/StatsStrip.tsx) renders each page's figures
  in Core's order, with the dashboard's label when it set one, else the website's wording, and its
  count-up. Hidden figures are not in the answer, so no card or gap is left; with none, or Core
  unavailable, the strip is not rendered.
- **Annual record.** [`RecordChart`](../../components/pages/about/RecordChart.tsx) shows each year
  from the foundation; an unknown figure is a dashed marker that reads "Unknown", never zero, and a
  figure hidden for a year has no column. With the chart off or Core unavailable it is not shown.
- **Visits.** [`VisitBeacon`](../../components/analytics/VisitBeacon.tsx) reports a visit once a
  day per browser (`POST /visits`, no body; remembered in `localStorage`). Automated browsers
  send nothing; a failed report is dropped.

## Certificates

Core issues certificates from its dashboard (Core ADR 0033); the website shows and verifies them.
[`lib/core-api/certificates.ts`](../../lib/core-api/certificates.ts) validates every answer
(`toOwnCertificates`, `toVerification`) and treats anything else as unavailable.

1. **Library.** `/certificates` and the profile's Certificates card
   ([`CertificatesCenter.tsx`](../../components/pages/certificates/CertificatesCenter.tsx),
   [`CertificatesCard.tsx`](../../components/pages/profile/CertificatesCard.tsx)) load
   `GET /me/certificates` for a signed-in member. Certificates are valid, being prepared or
   revoked (with the replacement's number); the page searches and filters by type and status in the
   browser. Signed out, it asks the visitor to sign in and comes back to `/certificates`.
2. **Download.** "Download PDF" fetches `GET /me/certificates/{id}/pdf` with the session's token
   and saves the file; Core renders it from the certificate's record each time.
3. **Verify.** Anyone types a number on `/certificates` or opens
   `/certificates/verify/{number}` (the QR printed on every certificate). Core answers with what the
   certificate shows and whether it is valid, revoked or replaced, never an email; too many checks
   from one connection are refused for a few minutes.
4. **External recipients.** Someone outside the Society receives an email link to
   `/certificates/download#token=…`. [`LinkDownload.tsx`](../../components/pages/certificates/LinkDownload.tsx)
   reads the token from the fragment (it never reaches a server log), checks it with
   `POST /certificates/download` (`check: true`), and downloads the PDF with the same request
   without `check`. Expired links and revoked certificates say so.

## Loading, validation and error conventions

- **Loading.** `app/(platform)/loading.tsx` shows a skeleton during navigation. Client flows show
  a "checking" state until Supabase and Core answer.
- **Validation.** Client checks mirror Core's limits. Core's 422 `errors[]` are mapped onto fields.
  Unknown answers are treated as unavailable.
- **Errors never reveal internals.** No provider message, status or token is shown. Messages exist
  in English and Arabic (`lib/i18n/dictionaries/pages/*.ts`).
- **Authorization.** `401` means the session is missing or expired. The UI signs out locally or
  offers sign-in. `403 MEMBER_REQUIRED` or `EMAIL_UNCONFIRMED` means the account is not an active
  member. Hiding a control is never the security boundary.
