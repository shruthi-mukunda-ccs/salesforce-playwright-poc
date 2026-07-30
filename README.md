# Salesforce Playwright Framework

A Playwright + TypeScript test automation framework purpose-built for testing
Salesforce Lightning Experience across multiple orgs/environments (dev sandbox,
QA sandbox, UAT, etc).

## Why this structure

Salesforce Lightning has a few quirks that generic Playwright setups don't
account for:

- **Shadow DOM everywhere** — Lightning Web Components render inside shadow
  roots. Playwright pierces shadow DOM automatically with `getByRole`,
  `getByLabel`, `getByText`, so the page objects here avoid brittle CSS/ID
  selectors in favor of accessible locators.
- **Dynamic IDs** — record IDs and generated element IDs change per org/run.
  Waits and navigation checks use regex URL patterns instead of hardcoded IDs.
- **Slow transitions & spinners** — `waitForLightningLoad()` in `pages/base.page.ts`
  waits out the `.slds-spinner` before continuing.
- **iframes** — Visualforce/older Aura content loads in iframes;
  `visualforceFrame()` wraps `page.frameLocator()` for this.
- **Multiple orgs** — one `.env.<environment>` file per org, selected via the
  `TEST_ENV` variable, so the same test suite runs unmodified against dev, QA,
  UAT, or any sandbox/production-like org.

## Project layout

```
├── playwright.config.ts       # Multi-environment project config
├── .env.<env>                 # One per environment (gitignored)
├── tests/
│   ├── auth.setup.ts          # Logs in once per env, saves session state
│   ├── leads/
│   └── opportunities/
├── pages/                     # Page Object Model
│   ├── base.page.ts           # Shared Lightning waits + sandbox helpers
│   ├── login.page.ts
│   └── lead.page.ts
├── fixtures/test-data/        # Test data factories (unique data per run)
├── utils/
│   ├── env-config.ts          # Loads the right .env file based on TEST_ENV
│   └── salesforce-api.ts      # REST / SOAP / OAuth helpers
└── auth/storageState/         # Saved login sessions per environment (gitignored)
```

## Setup

1. Install dependencies:
   ```bash
   npm install
   npm run install:browsers
   ```

2. Create an env file per Salesforce org you test against:
   ```bash
   cp .env.dev.example .env.dev
   cp .env.qa.example .env.qa
   cp .env.uat.example .env.uat
   ```
   Fill in the real username/password/URLs for each org. **Never commit these
   files** — they're already in `.gitignore`.

   Available environment variables:

   | Variable | Required | Purpose |
   |---|---|---|
   | `SF_BASE_URL` | Yes | Org browsing URL (e.g. `https://yourorg.my.salesforce.com`) |
   | `SF_USERNAME` | Yes | Automation user email |
   | `SF_PASSWORD` | Yes | Automation user password |
   | `SF_LOGIN_URL` | No | OAuth/SOAP endpoint (defaults to `SF_BASE_URL` origin) |
   | `SF_LIGHTNING_URL` | No | Separate Lightning domain if org uses `*.lightning.force.com` |
   | `SF_SECURITY_TOKEN` | No | Required if IP ranges aren't whitelisted |
   | `SF_CLIENT_ID` / `SF_CLIENT_SECRET` | For API data setup | Connected App credentials for REST API calls |
   | `SF_API_VERSION` | No | Defaults to `v60.0` |

3. (Optional) Create a Connected App in each org (Setup → App Manager →
   New Connected App) with the **Username-Password OAuth flow** enabled,
   and set `SF_CLIENT_ID` / `SF_CLIENT_SECRET`. This enables
   `utils/salesforce-api.ts` to create/delete test data via REST API instead
   of the UI — much faster and more reliable for setup/teardown. Not required
   for auth session injection (the SOAP API path uses username + password).

## Running tests

```bash
# Run against a specific environment
TEST_ENV=dev npx playwright test
TEST_ENV=qa npx playwright test
TEST_ENV=uat npx playwright test

# Or use the npm scripts
npm run test:dev
npm run test:qa
npm run test:uat

# Headed / debug / UI modes
npm run test:headed
npm run test:debug
npm run test:ui

# View the last HTML report
npm run report
```

The `setup` project (`tests/auth.setup.ts`) runs first, authenticates via the
SOAP API (bypassing MFA), injects the session cookie into the browser, and
saves the storage state to `auth/storageState/<env>.json`. The main `chromium`
project reuses that session, so individual specs don't re-authenticate.

Auth flow (`AUTH_STRATEGY=api`):
1. `getSoapSession()` logs in via `{authOrigin}/services/Soap/u/{version}` and
   returns a real Salesforce `sessionId`.
2. The `sid` cookie is set on `.salesforce.com`, the org domain, and the
   instance pod domain so it's sent on every request.
3. The browser navigates to `{baseURL}/lightning/page/home` — the cookie
   authenticates the request silently.
4. `waitForLightningLoad()` waits for the spinner to disappear, then the page
   is saved as the storage state.

## Handling MFA / SSO

Salesforce enforces MFA on **interactive browser logins** — the login form
that `tests/auth.setup.ts` drives by default. There are two ways around this,
and you don't need to actually solve the MFA challenge in the browser:

### Option A — Exempt the automation user (do this if you're an org admin)

1. Create a dedicated **API/automation user** — not a real person's login.
2. In Setup → session/MFA policies, put that user's profile or permission set
   in a group that's **excluded** from the MFA requirement (Salesforce lets
   you scope MFA policies by permission set).
3. Optionally also add your CI runner's IP range under
   **Setup → Network Access** — some orgs only prompt for
   verification/MFA on logins from unrecognized IPs, so whitelisting can
   remove the prompt even without a full MFA exemption.

This keeps `AUTH_STRATEGY=ui` (the default) working as-is.

### Option B — Bypass the login form entirely via API session injection

The Salesforce **SOAP API `login()` call** is a separate auth path from the
web login page and is never gated by MFA. It returns a real Salesforce
session ID (not an OAuth JWT) that works as the `sid` browser cookie.
`tests/auth.setup.ts` uses this when `AUTH_STRATEGY=api` (the default when
OAuth credentials are present):

```bash
AUTH_STRATEGY=api TEST_ENV=qa npx playwright test
```

**How it works:**

1. `getSoapSession()` (`utils/salesforce-api.ts`) calls
   `{authOrigin}/services/Soap/u/{version}` with the automation user's
   credentials and extracts a real `sessionId` from the XML response.
2. The `sid` cookie is set for the parent domain `.salesforce.com` (so it's
   shared across all subdomains — instance pods, My Domain, etc.) as well as
   for the org domain and the instance pod domain.
3. Playwright navigates directly to `{baseURL}/lightning/page/home` — the
   cookie authenticates the request; no login form is ever loaded.

**No Connected App is required** — the SOAP API authenticates with the same
username + password + security token that the UI login form uses, but because
it's an API call (not a browser interaction) it bypasses MFA/verification
flows entirely.

If your org uses a separate Lightning domain (`lightning.force.com`), set
`SF_LIGHTNING_URL` in your `.env.<env>` so `baseURL` resolves to the
Lightning domain while `authOrigin` stays on the OAuth domain:

```
SF_LIGHTNING_URL=https://yourorg--sandbox.sandbox.lightning.force.com
SF_LOGIN_URL=https://yourorg--sandbox.sandbox.my.salesforce.com/services/oauth2/token
```

### What not to do

Don't try to script past an actual MFA challenge (SMS code, authenticator
app, email verification link) by scraping codes or automating the
authenticator — that's fragile, and in SSO-federated orgs it may violate
your identity provider's terms. Getting the automation user properly
exempted (Option A) or using the separate OAuth path (Option B) are the
approaches Salesforce's own architecture supports.

## Writing new tests

1. Add a page object in `pages/` for the object/screen you're testing,
   extending `BasePage` for the shared Lightning waits.
2. Use `sandboxIndicator` (e.g. `ciQA` or `Dev`) in assertions to verify
   you're in the correct org — see `opportunity-search.spec.ts` for an example.
3. Add a data factory in `fixtures/test-data/` if the object needs test data
   (keeps records unique per run to avoid duplicate-rule collisions).
3. Write the spec in the relevant `tests/<module>/` folder.
4. Prefer creating/deleting test data via `utils/salesforce-api.ts` in
   `beforeEach`/`afterEach` rather than the UI, and reserve UI automation for
   the actual behavior under test.
5. Video is recorded for **all** test runs (not just failures) — check
   `test-results/` for playback to debug auth/session issues.

## CI

`.github/workflows/playwright.yml` runs the suite across a `dev`/`qa`/`uat`
matrix on every push/PR, reading credentials from GitHub Secrets
(e.g. `SF_USERNAME_QA`, `SF_PASSWORD_QA`, ...) and uploading the HTML report
as a build artifact for each environment.

## Extending

- **New object type**: add a page object + spec following the `LeadPage`
  pattern in `pages/lead.page.ts` / `tests/leads/create-lead.spec.ts`.
- **New browser**: uncomment/add a project block in `playwright.config.ts`.
- **Visualforce/iframe content**: use `basePage.visualforceFrame('title-or-url-fragment')`
  to scope locators inside the iframe.
- **Custom Lightning components**: standard `getByRole`/`getByLabel`/`getByText`
  locators pierce shadow DOM automatically in Playwright — avoid raw CSS
  selectors tied to auto-generated LWC element IDs.
