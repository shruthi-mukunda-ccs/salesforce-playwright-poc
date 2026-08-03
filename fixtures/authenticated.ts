import { test as base } from '@playwright/test';
import { config } from '../utils/env-config';
import { getSoapSession } from '../utils/salesforce-api';

export const test = base.extend({
  page: async ({ context, page }, use) => {
    const soapSession = await getSoapSession();
    const orgDomain = new URL(config.baseURL).hostname;
    const instanceDomain = new URL(soapSession.serverUrl).hostname;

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

    await use(page);
  },
});

export const expect = base.expect;
