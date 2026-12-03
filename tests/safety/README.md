# Parcel declarations and handover safety

This release shows upcoming travellers without requiring dates, records private
brief contents declarations with optional photos, and requires both parties to confirm
the same declaration before pickup. Traveller identity verification is checked
again by the database at handover. These records document the process; they do
not certify the legality of contents or replace airline/customs checks.

## Deployment

Apply the `parcel_declarations_and_inspections` migration to the existing
Supabase project before deploying the frontend. It adds three RLS-protected
tables, a private `parcel-evidence` bucket and authenticated RPCs. Public listing
queries never include item lists, values or evidence paths. No new secrets or
environment variables are required.

Apply `optional_parcel_photos` after the initial migration for the simplified
flow. Contents and handover photos are optional; each person ticks one checkbox
confirming the full inspection. Both confirmations, the contents declaration,
traveller verification and the existing refusal safeguards remain required.
Uploaded photos retain the same private access and validation rules.

Apply `simplify_parcel_declarations` next for the short posting form. The listing
description is reused as the confirmed contents; quantities and goods values
are optional and omitted values stay NULL. Existing detailed declarations and
version history are preserved. Categories and photos are under optional details.

Existing parcels can add their first declaration from the expanded match in
the dashboard. Every match still awaiting pickup must pass the new checks.
Deliveries already picked up or in transit can finish without invented,
retroactive inspection records. Old delivery shortcuts cannot bypass the guard
on a pre-pickup match. Accepted declarations, evidence and journey details are
locked; cancel and amend an uncollected parcel before making a new arrangement.

Safety refusal is available to the matched traveller before pickup. It records
the reason, cancels pending/accepted matches for that parcel, releases reserved
capacity, closes the parcel under a safety hold, and creates a severe incident
in the existing support queue. It creates no rating or platform penalty.
Refusal after pickup must go through the existing support process.

Support must review the incident and declaration before resolving a hold.
There is deliberately no client-side override. An authorised operator can use
the existing privileged support/database tools to clear `safety_hold`, then
reopen the parcel in a separate statement, recording the resolution in the
incident. Neither the sender nor traveller can clear a hold. Evidence is
append-only for clients; support handles retention and orphan-upload cleanup.

Apply `optional_request_weight` for requests with unknown or negotiable weight.
Blank or zero entered in the app is stored as NULL and displayed as “Weight to
agree”. Requests above the available kilos can open a conversation. The sender
can edit the open parcel from the pending match. Apply `accept_unknown_parcel_weight`
to allow acceptance with an unknown weight and discuss it in Messages. Recorded
weights still reserve capacity and known over-capacity acceptance remains blocked.
Unknown weights remain NULL and are not included in booked kilos; the delivery
details remind both people to confirm the kilos and space before handover.
Accepted parcel details remain locked and all
inspection, refusal, ownership, route and date checks are unchanged.

Apply `negotiable_weight_estimates` before the app update to retain positive
estimates below 0.1 kg or above 46 kg. Requests do not enforce a luggage limit.
Parcel weight and calculated trip capacity retain decimal precision so light
envelopes reserve their actual weight when accepted. The remaining-space column
is regenerated from the existing space and bookings, with no booking changes.

The two existing listing email functions also display unknown weight correctly;
deploy `new-listing-alerts` and `listing-nudges` with their existing hook-secret
authentication configuration. Deploy the database and functions before the app.

## Verification

Run application validation and discovery tests with:

```sh
node --test tests/*.test.cjs
npm run build
```

The SQL suite is for a **fresh, disposable local PostgreSQL database only**.
It supplies minimal Supabase auth/storage schemas, applies the app's historical
state-machine migrations and the new migration, and uses fake users and photos.
It never connects to real email, identity verification, billing or incident
webhooks. Fixtures are rolled back after each test file.

From the repository root, substitute your local test database name:

```sh
psql -v ON_ERROR_STOP=1 -d kifurushi_safety_test \
  -f tests/safety/bootstrap.sql \
  -f tests/safety/inspection.test.sql \
  -f tests/safety/refusal.test.sql \
  -f tests/safety/optional-photos.test.sql \
  -f tests/safety/brief-declaration.test.sql \
  -f tests/safety/request-weight.test.sql
```

Coverage includes anonymous/unrelated-user denial, own-upload validation,
declaration versions, separate sender/traveller confirmations, verified-traveller
requirements, all delivery shortcuts, immutable records, frozen journey details,
capacity release, refusal retries, support holds and legacy delivery completion.
No production customer records are changed by this suite.

## Booking engagement and agreed dates

Apply `20261130111750_delivery_engagement.sql` before the frontend, then redeploy
`listing-nudges` with its existing hook-secret authentication. No new secrets,
cron jobs or messaging providers are required. Existing offer calls still work:
the collection and delivery date arguments default to NULL. Dates are optional
and become agreed only when the other participant accepts the offer.

The compact booking card reuses existing confirmation and safety actions.
WhatsApp stays available after acceptance; a prompt offers to record the terms
first. Links return to the specific booking through password or email sign-in.
The existing email reminder worker uses agreed dates when present, otherwise
listing dates, and skips completed actions, holds, restricted accounts and
recent agreement conversations. The existing per-recipient cooldown and
per-booking/stage deduplication still apply. This does not send WhatsApp messages.

The admin activity panel requires administrator status and AAL2 on the server.
Its delivery funnel uses requests created in the last 30 days; needs-help counts
include older active bookings. WhatsApp clicks/returns count distinct bookings,
not messages or deliveries. No WhatsApp message contents, phone numbers, IPs or
tracking cookies are collected. Older records can have missing intermediate
steps; a received parcel with a stale status must not be asked to agree again.

Use a separate fresh local database for the combined schema and regression suite:

```sh
psql -v ON_ERROR_STOP=1 -d kifurushi_engagement_test \
  -f tests/safety/engagement-bootstrap.sql \
  -f tests/safety/delivery-engagement.test.sql \
  -f tests/safety/delivery-feedback.test.sql \
  -f tests/safety/parcel-contents.test.sql
```

`tests/browser/delivery-return.cjs` exercises a production build on port 3119,
with all customer API responses replaced by synthetic data. It covers mobile
and desktop layouts, the WhatsApp prompt, optional dates, failed/retried offers,
counteroffers, authenticated return links, explicit receipt confirmation,
holds, wrong accounts, and the administrator panel. It sends no real emails or
WhatsApp messages. Set `PLAYWRIGHT_MODULE` to the installed Playwright package
when it is not available on the normal module path.

The `parcel_bag_packaging` migration adds `bag` to the existing packaging check.
Apply it before publishing the parcel form with selectable packaging cards.
It does not reclassify existing parcels or change declaration snapshots.
`parcel-contents.test.sql` covers bag saving, snapshots and accepted-parcel locks.
The parcel browser test also covers editable examples, manual packaging changes,
the public preview, and traveller-specific item restrictions in quick requests.

Trip capacity can be revised from delivery details or My listings. This uses the
existing owner-only `space_kg` update; no migration is required. The request-weight
SQL test checks that capacity edits preserve reservations, cannot go below them,
and cannot be made by another member. `tests/browser/trip-capacity.cjs` covers a
full trip, failed-save retry, adding space, accepting a 50 g request and continuing
to show matching parcels after a booking. All browser writes are mocked.

Apply `accept_with_extra_capacity` before publishing the acceptance confirmation.
Travellers with a known capacity shortfall can tap Accept request and confirm a
new total capacity. The authenticated RPC changes capacity and invokes normal
acceptance in one transaction; failed acceptance rolls back both operations.
Only the trip owner can use it, and they cannot answer their own proposal. It
retains all existing acceptance guards and the 0.5–46 kg total-capacity range.
Suggested totals round up to the stored 0.1 kg precision; parcel reservations
retain their actual weight. No existing capacity or booking is changed by the
migration. Run `accept-capacity.test.sql` after `engagement-bootstrap.sql` to
check permissions, invalid totals, rollback, duplicate bookings and cancellation.
The capacity browser test covers the confirmation, cancellation without writes,
failed-action retry and mobile/desktop layouts.

Open upcoming trips remain discoverable and requestable even at zero recorded
space. Their cards say “Space to confirm”; a proposal does not reserve capacity.
Acceptance still uses the normal capacity checks or the traveller's explicit
extra-capacity confirmation. Route, date, ownership and item restrictions remain.

An accepted booking without any price-offer history shows “Parcel accepted”.
Fee and handover details can be added optionally; dates and arrangements are
collapsed until requested. A fee-only offer explicitly records that handover is
still to be arranged, and remains subject to the other participant's agreement.
“Check parcel at handover” uses the existing `advance_match` transition for
bookings with no offers. It does not collect payment or confirm collection.
Identity and inspection checks still guard physical collection. No new migration
is needed for these UI changes. `accept-capacity.test.sql` covers a full-trip
proposal and the no-offer path, including the identity/inspection guards;
`tests/browser/parcel-contents.cjs` and `tests/browser/delivery-return.cjs` cover
requesting a full trip and optional booking details with mocked writes only.

## Pending requests for already-booked parcels

Apply `20261109104216_match_listing_context.sql` before deploying the app. It
extends the existing participant-only `my_delivery_feedback` response with the
saved parcel weight, trip space and pending-request availability. A parcel hidden
by listing RLS is no longer mistaken for an unspecified weight. Requests for a
parcel booked elsewhere show that reason and stop contributing action badges.
The migration does not alter customer bookings, table policies or acceptance guards.

After `trust-bootstrap.sql` and
`20261019080415_delivery_feedback_and_reviews.sql`, apply the context migration
and run `tests/safety/match-listing-context.test.sql`. It reproduces two requests
for one parcel, checks visibility for both parties, denies unrelated/anonymous
access and confirms that unknown weight is allowed while duplicate acceptance remains blocked.
UI and mapping regressions are covered by `node --test tests/*.test.cjs`.

## Online shopping deliveries

Apply `20261201175948_online_shopping_deliveries.sql` and
`20261201182454_shopping_order_product_context.sql`, then deploy
`new-listing-alerts` (including `_shared/shopping.ts`) with its existing
hook-secret authentication and `verify_jwt=false`, then publish the frontend.
Existing listings default to ordinary parcels and travellers are not opted in
automatically. No new secrets or payment provider are required.

An online purchase is a parcel with a product-page URL and item quantity.
Travellers opt in and set a receiving deadline before their flight. Discovery,
notifications, requests and acceptance check eligibility. The accepted booking
gets a participant-only order record: the traveller shares an address, the buyer
records an expected arrival and optional tracking, and the traveller records
actual packed weight, a private photo and contents confirmation on arrival.
The buyer pays the shop directly; the carrying fee is separate.

Receipt from the shop does not advance the match or change its reserved estimate.
Different actual weight is displayed for the participants to agree any fee or
space adjustment. Existing identity, handover, reports and final receipt checks
remain. Addresses and tracking never appear in public listings or notification
message bodies. Cancellation removes participant access to the private order.

Run against a fresh disposable local database:

```sh
psql -v ON_ERROR_STOP=1 -d kifurushi_shopping_test \
  -f tests/safety/shopping-bootstrap.sql \
  -f tests/safety/shopping.test.sql \
  -f tests/safety/accept-capacity.test.sql \
  -f tests/safety/parcel-contents.test.sql \
  -f tests/safety/delivery-engagement.test.sql
node --test tests/*.test.cjs
npm run build
```

The SQL checks cover participant roles, anonymous and outsider denial, deadline
validation, private evidence, immutability, retry deduplication and receipt
remaining separate from final delivery. All fixtures roll back. Browser review
uses local mocked order records, never real customer purchases or messages.

## Simple platform feedback

Apply `20261202124925_simple_platform_reviews.sql` before publishing `/review`.
Reviews of Kifurushi are private to the author and MFA-authenticated administrators;
member/delivery ratings remain separate. One row per account supports later edits
and withdrawal of optional testimonial permission. Nothing is auto-published.

New delivery completions create one invitation per member. The existing hourly
`listing-nudges` worker sends one platform-feedback reminder after three days,
within a fourteen-day window, unless feedback has already been submitted, a
reminder has already been sent, or the delivery/account is under review. Existing
reminder cooldowns apply. Historical completions are not enrolled. Deploy
`match-emails` and `listing-nudges` with their shared helper files after `/review`
is live; keep their existing hook-secret authentication and JWT configuration.

Test on a fresh isolated database after `engagement-bootstrap.sql` and the new
migration with `tests/safety/platform-reviews.test.sql`. Worker tests mock email
sending and cover preview mode, changed eligibility, failures, retries and
participant deduplication. No customer data or real emails are used.

## Parcel journey email updates

Deploy `parcel-journey-emails` with its shared notification, incident and email
copy helpers (`verify_jwt=false`; the existing DELIVERY_HOOK_SECRET authenticates
the worker). Apply `20261203064129_parcel_journey_emails.sql` afterwards. The
migration securely copies the existing database hook credential into Vault; no
new email provider or secret is needed. It schedules a once-per-minute dispatcher.

New traveller reports and guarded picked_up/in_transit/delivered transitions queue
one sender email per match and milestone. Historical journeys are not enrolled.
The old one-shot milestone webhook is disabled atomically with the new triggers;
other match/message emails remain unchanged. Collection does not claim inspection,
and arrival does not claim confirmed receipt. Emails link to the exact journey
and chat, in the sender's saved language (English, French or Swahili).

The private queue freezes email contents, leases each item and keeps stage order.
Existing notification accounting and provider idempotency handle retries. Failed
sends retry after five minutes; interrupted workers after eleven minutes. After
12 attempts or 23 hours since the first attempt, an uncertain send is retained as
failed rather than resending outside the provider's 24-hour idempotency window.
Cancelled, held and receipt-confirmed deliveries suppress outdated queued updates.
Only the service role can process the queue; members cannot read recipient emails.

Use a new disposable local database with `journey-email-bootstrap.sql`, then run
`journey-emails.test.sql`. Vault, scheduler and network requests are local stubs.
Run `node --test tests/*.test.cjs` for templates, recipients, auth and retry tests.
No test invokes a real customer's shipment update or sends a real email.

## Close conversations and cancel unused bookings

Apply `20261203113712_close_conversations.sql` before publishing the chat actions.
Closing a conversation saves a per-member preference across devices; it moves to
History without deleting messages or changing the delivery. Reopen is explicit,
and a new message also reopens it. Tracking and booking obligations remain visible.

Cancellation records the actor and reason, releases reserved capacity, preserves
the conversation in History, and adds a cancellation message. A traveller can
correct an accidental Collected report only by explicitly confirming they do not
have the parcel. The original report and a correction remain as evidence. Actual
guarded collection, transit/arrival reports, placed online orders, receipt feedback
and open safety issues require resolution instead. The old cancellation RPC uses
the same guards, so an older client cannot skip the confirmation.

Run `close-conversations.test.sql` after `journey-email-bootstrap.sql` and the new
migration in a disposable local database. Also run the acceptance, tracking and
journey email SQL regressions. `tests/browser/close-conversations.cjs` exercises
close/reopen, History persistence, failure retry, accidental collection correction
and the transit guard on mobile/desktop with all external requests intercepted.


### Receipt only after traveller arrival

In a fresh disposable local database, apply `journey-email-bootstrap.sql`, then
`20261203170859_require_arrival_before_receipt.sql`. Run
`receipt-arrival.test.sql`, `parcel-tracking.test.sql`, and
`journey-emails.test.sql`. These fixtures roll back and use fake email delivery.

The regression checks both sender confirmation APIs before and after arrival,
participant permissions, wrong-author arrival evidence, holds, cancellation,
idempotency, and complaints before arrival. It also checks the legacy guarded
arrival status. No existing receipt or customer booking is modified by the migration.

`node --test tests/receipt-arrival-ui.test.cjs tests/delivery-return.test.cjs`
checks the rendered receipt controls in English, French and Swahili, including a
missing eligibility response (locked by default) and dashboard action selection.
