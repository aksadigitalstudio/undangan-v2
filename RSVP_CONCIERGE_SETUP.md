# AKSA RSVP Concierge

Production checkpoint (2026-12-09): migration applied with approval to `aksa-undangan` (`mgddtwnezrnigxrwbliw`) and verified: 6 RLS-enabled private tables, 0 anon/authenticated table grants or helper execution grants, 4 service-role helpers, 3 guest contact fields and 2 duplicate-prevention indexes. Do not rerun the migration on this database. Frontend/server deployment and WhatsApp configuration are still pending; no guest messages were sent during setup.

## Deployment

1. Apply `supabase/migrations/20261209_rsvp_concierge.sql` once in Supabase SQL Editor. This creates six private RLS-enabled tables, three guest contact fields, and service-role-only helper functions. No existing RSVP or wishes are deleted.
2. Keep `AKSA_ADMIN_EMAILS` limited to trusted **Owners**. Do not add operators there: use **Tim Admin** instead. Operators must first register/verify an AKSA account. Owners grant/revoke operator membership and assign individual events.
3. Server routes require the existing valid `SUPABASE_SERVICE_ROLE_KEY`. It must never have a `NEXT_PUBLIC_` prefix. Production configuration is managed in Vercel; local `.env.local` currently contains a placeholder service-role value, so authenticated Concierge data cannot be validated against production from local code with that placeholder.
4. Build/deploy the source. Admin route: `/concierge`. Client approval route: `/dashboard/concierge-services` (menu **Bantuan RSVP**). Unauthenticated visitors must log in; API requests independently check identity and event scope.

The migration is intentionally not idempotent: run it once. If any statement fails, the transaction rolls back. Do not rerun older guest-capacity migrations, as their order can replace newer functions.

## Client service workflow

- A client signs in to their own account and approves the event. The app records user, time and consent version; this action does not take payment.
- Owner agrees the scope/fee with the client separately, chooses the end date (23:59:59 WIB), activates the service and assigns operators. Operators lose guest-list access outside the active consent period; Owner retains existing administrative access.
- Client may revoke consent at any time. Server checks consent/active period again before preparation, import, updates, and each API send. An already submitted external request cannot be recalled.
- Import `.xlsx` via preview; required headers: `Nama Tamu`, `Nomor WhatsApp` (or `Nomor HP`), `Maksimal Kehadiran`. Up to 500 rows, 5 MB per upload, capacity 1–10. Phone normalization supports `08...`, `+62...` and international numbers. Duplicates are skipped by normalized phone **within the same event**, including a second check in the database transaction. Existing guests, links and responses are preserved.
- Guest opt-in must be recorded separately, with evidence/source and date. Client service approval alone does not opt in all recipients. **Jangan hubungi** removes eligibility and cancels prepared/opened messages.
- Select up to 100 eligible pending guests, choose Formal/Hangat/Pengingat RSVP, preview personalized messages and approve the queue. One active outreach record per guest prevents accidental repeat campaigns. Cancel a prepared/opened entry to prepare a replacement. Sent/uncertain entries cannot be automatically resent.
- RSVP confirmation via personal link continues using the current public RSVP functions. Operator may record an actual reply with a source note; the transaction validates party size, preserves public wishes, records previous/new RSVP values and cancels remaining prepared entries.

## Manual sending (works without a WhatsApp API subscription)

In **Pengiriman**, review a message and click **Buka WhatsApp**. The server rechecks guest eligibility before providing the WhatsApp URL. Use the AKSA sender account in the WhatsApp app. The web app cannot verify which account is logged in.

Opening the app is only recorded as **WhatsApp dibuka**. After pressing Send in WhatsApp, the operator clicks **Saya sudah kirim**, recorded explicitly as an operator report. Manual mode has no delivered/read tracking or automatic reply inbox; replies are handled in WhatsApp, then recorded using **Catat jawaban**.

## Optional official WhatsApp Business Platform

No account creation, billing subscription, WhatsApp credential configuration or real guest messaging was performed during implementation. These require your actual Meta account/number and agreement on costs.

Set these **server-only** Vercel environment variables after official onboarding:

```text
AKSA_WA_ENABLE_SEND=false
AKSA_WA_ACCESS_TOKEN=<system-user access token>
AKSA_WA_PHONE_NUMBER_ID=<AKSA sender phone-number ID>
AKSA_WA_API_VERSION=<supported Graph API version, such as vNN.0>
AKSA_WA_APP_SECRET=<Meta app secret>
AKSA_WA_VERIFY_TOKEN=<unique webhook verification secret>
AKSA_WA_TEMPLATE_LANGUAGE=id
AKSA_WA_TEMPLATE_FORMAL=<approved template name>
AKSA_WA_TEMPLATE_WARM=<approved template name>
AKSA_WA_TEMPLATE_REMINDER=<approved template name>
```

Use the version currently supported by your Meta app. Configure callback `/api/concierge/webhook` and subscribe to `messages`. Signatures are verified using the app secret, and payloads must match the configured sender ID.

### Approved template contract

Create three Indonesian templates with **four positional body variables**, in order:

1. `{{1}}`: guest name
2. `{{2}}`: couple's display names
3. `{{3}}`: localized event date
4. `{{4}}`: complete personal invitation URL

Body text must exactly match the respective message wording in `lib/concierge.ts`. No header variables or dynamic button variables are sent. Use the complete URL as body variable 4. Meta decides template category/approval and applicable pricing; do not assume reminders are automatically free or classified as utility.

**Formal**

```text
Yth. {{1}},

Kami tim AKSA Digital Studio yang membantu {{2}} mengonfirmasi kehadiran tamu untuk acara pada {{3}}.

Mohon kesediaan Bapak/Ibu untuk mengonfirmasi kehadiran beserta jumlah orang yang hadir melalui tautan berikut:
{{4}}

Terima kasih. Jika tidak berkenan menerima pengingat, silakan balas BERHENTI.
```

**Hangat**: replace the greeting with `Halo {{1}},` and the request paragraph with:

```text
Kami berharap Anda dapat hadir di hari bahagia mereka. Boleh bantu mengisi konfirmasi beserta jumlah orang yang hadir melalui tautan berikut?
```

**Pengingat RSVP**: use `Halo {{1}},` and replace the request paragraph with:

```text
Kami ingin mengingatkan pengisian RSVP Anda. Jika belum sempat, mohon konfirmasi kehadiran dan jumlah orang melalui tautan berikut:
```

The remaining paragraphs and variable order stay the same. After templates are approved and the webhook is tested, set `AKSA_WA_ENABLE_SEND=true` and redeploy. The UI will expose the API batch button only when every required setting exists.

### Sending and responses

- Admin-approved batch only, maximum 10 API requests per click. There is no unattended scheduler. Remaining queue entries stay unsent.
- Conditional claims prevent simultaneous operators from sending the same queue entry. Eligibility, consent, contact number and event scope are rechecked before each request.
- A timeout/unknown outcome is **Perlu cek pengiriman**, never automatically retried. Investigate it in Meta before deciding any further action. A process terminated mid-request may leave **Sedang dikirim**, also requiring investigation.
- API acknowledgement is **Diterima API**, not proof of delivery. Signed callbacks advance status to Tersampaikan/Dibaca or mark failure. Out-of-order statuses do not downgrade a delivered/read message.
- Replies linked to a known outbound message are attached to the correct event. Unlinked replies appear to Owner only and can be assigned to an event/guest with the same normalized phone. Replies are never interpreted as attendance automatically.
- Exact replies `BERHENTI`, `STOP`, or `UNSUBSCRIBE` suppress further contact for matching normalized phone numbers and cancel prepared/opened messages. Phone-less WhatsApp username/BSUID messages are currently ignored; support requires a separate identity mapping before enabling that sender workflow.
- No private contact list, API token, role setting or service-role write helper is available to anon/authenticated roles directly. All staff operations use server-side identity and assignment checks.

## Verification

```powershell
npx tsc --noEmit --pretty false
node --test tests/concierge.test.cjs
node tests/concierge-ui.cjs
# Optional: install @electric-sql/pglite in a temporary test directory, then:
node tests/concierge-database.cjs <absolute-path-to-pglite>
```

The SQL test uses a disposable PostgreSQL database. It tests RLS/privileges, client consent gate, import deduplication, unique message queue, capacity limits, RSVP synchronization, opt-out and service revocation. It never uses the live database.
