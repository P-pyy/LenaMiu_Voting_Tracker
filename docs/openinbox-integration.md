# OpenInbox Test Inbox Integration

## Scope and architecture

**Bulk Inbox Generator** is an admin-only page at `/dashboard/admin/bulk-inbox-generator`. It is separate from voter accounts, voting-account records, vote history, and leaderboard features. It creates test inboxes and loads the current 20-inbox page on demand. Inbox message panels stay closed until the administrator opens one. Automatic polling is disabled; the administrator can use the inbox and message refresh controls when needed. Message summaries, detected codes, and requested plain-text bodies stay in page memory and are not written to the voting app's database or browser storage.

The React page calls the `openinbox-admin` Supabase Edge Function. The function independently verifies the Supabase bearer token and checks that the associated `profiles.role` is `admin` before making any provider request. It reads `OPENINBOX_API_KEY` from the Edge Function environment and sends it only as OpenInbox's `X-API-Key` header. The key is never sent to or stored in browser code.

The function uses these documented OpenInbox operations:

- `GET /v1/account` for the provider-reported tier, daily request limit, remaining requests, and inbox capacity.
- `GET /v1/inboxes?limit=…&offset=…` for inbox management and pagination.
- `POST /v1/inboxes` for one inbox at a time.
- `GET /v1/inboxes/:inboxId` to refresh status.
- `emailCount` from the inbox list response to detect new messages without polling each inbox individually.
- `GET /v1/inboxes/:inboxId/emails?page=…&limit=10` to list the newest messages in an opened inbox.
- `GET /v1/emails/:emailId` to retrieve plain-text content when an administrator selects a message.
- `DELETE /v1/inboxes/:inboxId` to remove an inbox and its emails.

The API key is only required by the server function. The backend returns only message fields needed by the viewer; HTML bodies and headers are not forwarded, and message content is not persisted.

## Setup and deployment

1. Create an OpenInbox API key on a plan with API access.
2. Set the key as a Supabase Edge Function secret through the Supabase Dashboard (**Project Settings → Edge Functions → Secrets**) or the Supabase CLI:

   ```sh
   supabase secrets set OPENINBOX_API_KEY=replace_with_your_provider_key
   ```

   Do not place the real key in `.env.local`, any `VITE_*` variable, source control, browser storage, or a request body. `.env.example` includes a placeholder only.

3. Deploy the function:

   ```sh
   supabase functions deploy openinbox-admin
   ```

4. Use the page from the authenticated admin sidebar. A missing or invalid provider secret is reported as a configuration/authentication error; it is not returned to the browser.

`supabase/config.toml` disables gateway JWT verification for this function so the handler can return explicit authorization errors. The handler itself verifies the bearer token with Supabase Auth and checks the admin profile role on every call.

## Generation, limits, and cancellation

- The page and Edge Function validate a batch quantity of 5–100 in steps of 5. The page creates up to 10 inboxes concurrently, with separate server requests, to shorten batch time while preserving progress and partial-failure reporting.
- The custom email name is limited to 3–30 letters and numbers and is normalized to lowercase. For one inbox, the entered name is used exactly as the local part before `@`. Bulk batches add a random alphanumeric suffix to make each requested name distinct; if the field is blank, the app generates an alphanumeric `test` name. The Edge Function applies the same validation and supplies a safe alphanumeric name when a direct request omits one.
- OpenInbox documents 3,000 requests/day for the 7-Day Pass and Pro, and 10,000 requests/day for Business and Premium. The page displays the account's live provider-reported remaining requests and daily limit. The provider remains authoritative: the UI stops the batch on `429`, avoids automatic retries, and does not attempt remaining inboxes after a rate-limit response.
- OpenInbox's account response supplies the current active-inbox count and plan capacity. A positive finite capacity is checked before starting; the provider also validates each creation.
- Cancellation aborts the active Edge Function request and prevents the next request from starting. If the provider accepted a creation just before cancellation, the page refreshes the list afterward to reconcile confirmed inboxes.
- No inbox-count polling runs in the background. Opening the page loads account usage and the first 20 inboxes; pagination and the refresh control fetch only the requested inbox page. Message summaries are fetched only after the administrator opens an inbox, at 10 messages per page, with previews capped at 160 characters. Full plain-text content is fetched only when the administrator selects a message.
- TBO messages with detected verification codes are hidden from the viewer five minutes after their provider-reported receipt time; OpenInbox retains them because the current API integration supports deleting whole inboxes, not individual messages. The provider's documented daily API limit remains authoritative, and manual refreshes, inbox generation, and message opens still make requests.
- Provider errors are mapped to safe messages. API keys and provider response bodies are not logged or returned.

The deployed Edge Function must include the `emails` and `email` operations. If the page reports that it needs the latest `openinbox-admin` function, deploy the current `supabase/functions/openinbox-admin` source using the setup command above.

## Domains

The generator keeps the platform-domain choices available in the UI, but platform domains are not sent as custom `domain` values. OpenInbox's create API requires `domain` only for a verified custom domain added to the account. Omit it for a platform inbox.

## Testing

The handler tests use mocked provider responses and cover:

- CORS preflight success.
- Confirmed inbox creation and API-key secrecy.
- Message-list pagination, plain-text detail retrieval, and removal of provider-only fields.
- Invalid per-request quantities.
- Provider rate limiting and API-key authentication failures.
- Unauthorized requests not reaching OpenInbox.
- Cancellation of an active provider request.

The client service also reports a clear deployment/CORS diagnostic when Supabase cannot reach the function. The page tests cover successful batches, invalid batch quantities, partial failure/rate-limit behavior, cancellation, and non-admin route access.

Run the repository checks:

```sh
npm run format
npm run format:check
npm run typecheck
npm run lint
npm run test
npm run build
```
