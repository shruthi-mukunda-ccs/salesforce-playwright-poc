import { test as setup, expect } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';
import { config } from '../utils/env-config';
import { LoginPage } from '../pages/login.page';
import { getSoapSession } from '../utils/salesforce-api';

// Prefer the API-based session path whenever OAuth credentials are available,
// because Salesforce can redirect interactive logins to MFA/verification pages.
const AUTH_STRATEGY = process.env.AUTH_STRATEGY || (config.clientId && config.clientSecret ? 'api' : 'ui'); // 'ui' | 'api'

/**
 * Runs once before the main test project (see playwright.config.ts "dependencies").
 * Persists an authenticated session (cookies + localStorage) so individual tests
 * don't need to log in again.
 */
setup('authenticate', async ({ page, context }) => {
  const storageDir = path.dirname(config.storageStatePath);
  if (!fs.existsSync(storageDir)) {
    fs.mkdirSync(storageDir, { recursive: true });
  }

  if (AUTH_STRATEGY === 'api') {
    // The OAuth username-password flow may return a JWT token that isn't
    // valid as a browser session cookie.  Instead we use the Salesforce
    // SOAP API login() which returns a real sessionId that works as the
    // "sid" cookie.
    const soapSession = await getSoapSession();
    const orgDomain = new URL(config.baseURL).hostname;
    const instanceDomain = new URL(soapSession.serverUrl).hostname;

    // Set the sid cookie for the parent .salesforce.com domain so it's
    // sent to all subdomains (instance pods, My Domain, etc.).
    // Also set it for the specific instance pod as a fallback.
    const cookieDomains = [...new Set([
      '.salesforce.com',
      orgDomain,
      instanceDomain,
    ].filter(Boolean))];

    await context.addCookies(
      cookieDomains.map((d) => ({
        name: 'sid',
        value: soapSession.sessionId,
        domain: d,
        path: '/',
        httpOnly: true,
        secure: true,
        sameSite: 'Lax',
      })),
    );

    // Navigate to the target Lightning page. The sid cookie should be
    // sent and recognised, establishing the authenticated session.
    await page.goto(`${config.baseURL}/lightning/page/home`, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => undefined);
    await page.waitForTimeout(3000);

    // If we got redirected to a login page, try via frontdoor.jsp as a
    // secondary path (some orgs need the server-side session handshake).
    if (/login/i.test(page.url())) {
      const fdUrl = `${config.authOrigin}/secur/frontdoor.jsp?sid=${encodeURIComponent(soapSession.sessionId)}&retURL=${encodeURIComponent('/lightning/page/home')}`;
      await page.goto(fdUrl, { waitUntil: 'domcontentloaded', timeout: 20000 }).catch(() => undefined);
      await page.waitForTimeout(3000);

      // Navigate back to the org domain so storage state is for the
      // correct domain.
      if (new URL(page.url()).hostname !== orgDomain) {
        await page.goto(`${config.baseURL}/lightning/page/home`, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => undefined);
        await page.waitForTimeout(3000);
      }
    }

    await page.waitForLoadState('domcontentloaded', { timeout: 10000 }).catch(() => undefined);
  } else {
    // --- Standard UI login flow ---
    const loginPage = new LoginPage(page);
    await loginPage.goto();
    await loginPage.login(config.username, config.password);

    // Confirm we actually landed in Lightning, not stuck on an MFA/verification screen
    await expect(page).toHaveURL(/lightning\/(page\/home|o\/[A-Za-z]+\/list)?/, { timeout: 30000 });
  }

  await page.context().storageState({ path: config.storageStatePath });
});
