import { Page, Locator, FrameLocator } from '@playwright/test';
import { getSalesforceSession } from '../utils/salesforce-api';
import { expect } from '@fixtures/authenticated';

/**
 * Shared helpers for interacting with Salesforce Lightning Experience.
 * Playwright pierces shadow DOM automatically for standard locators
 * (getByRole, getByLabel, getByText, locator with CSS), so most Lightning
 * web components can be targeted without manual shadowRoot traversal.
 */
export class BasePage {
  constructor(protected page: Page) {}

  /** Waits for the Lightning spinner to disappear and network to settle. */
  async waitForLightningLoad(): Promise<void> {
    // Only wait for the spinner if we're actually on a Lightning page
    if (/\/lightning\//.test(this.page.url())) {
      await this.page
        .locator('.slds-spinner_container')
        .waitFor({ state: 'hidden', timeout: 15000 })
        .catch(() => {
          /* spinner may not appear for fast transitions — ignore timeout */
        });
    }
    await this.page.waitForLoadState('domcontentloaded', { timeout: 5000 }).catch(() => undefined);
  }

  /** Uses the existing browser session to navigate directly to a Lightning page. */
  async goToAuthenticatedPath(pathname: string): Promise<void> {
    const currentUrl = this.page.url();
    if (!currentUrl || currentUrl.includes('/lightning/') || currentUrl.includes('/one/')) {
      await this.page.goto(pathname.startsWith('/') ? pathname : `/${pathname}`);
    } else {
      await this.page.goto(pathname.startsWith('/') ? pathname : `/${pathname}`);
    }

    await this.page.waitForLoadState('domcontentloaded', { timeout: 10000 }).catch(() => undefined);
    await this.waitForLightningLoad();
  }

  /** Waits for and returns the text of a Lightning toast notification. */
  async waitForToast(): Promise<string> {
    const toast = this.page.locator('.slds-notify--toast, .slds-notify_toast').first();
    await toast.waitFor({ state: 'visible', timeout: 15000 });
    return (await toast.innerText()).trim();
  }

  /** Waits for navigation to a record's detail page, tolerant of dynamic record Ids. */
  async waitForRecordPage(objectApiName: string): Promise<void> {
    await this.page.waitForURL(new RegExp(`lightning/r/${objectApiName}/[A-Za-z0-9]+/view`), {
      timeout: 20000,
    });
    await this.waitForLightningLoad();
  }

  /** Finds a lightning-input/textarea/combobox by its visible label text. */
  fieldByLabel(label: string): Locator {
    return this.page.getByLabel(label, { exact: false });
  }

  /** Locates a button by accessible role/name — works across Lightning button variants. */
  button(name: string): Locator {
    return this.page.getByRole('button', { name, exact: true });
  }

  /** Locates a tab by accessible role/name (e.g. Related, Details tabs on record pages). */
  tab(name: string): Locator {
    return this.page.getByRole('tab', { name });
  }

  /** Helper for legacy Visualforce/Aura content rendered inside iframes. */
  visualforceFrame(titleOrUrlPart: string): FrameLocator {
    return this.page.frameLocator(`iframe[title*="${titleOrUrlPart}" i], iframe[src*="${titleOrUrlPart}"]`);
  }

  /** Opens the App Launcher and navigates to a named app. */
  async openApp(appName: string): Promise<void> {
    await this.page.getByRole('button', { name: 'App Launcher' }).click();
    await this.page.getByPlaceholder('Search apps and items...').fill(appName);
    await this.selectAppLauncherResult(appName);
    await this.waitForLightningLoad();
    await expect(this.page.getByRole('heading', { name: appName, exact: true })).toBeVisible({ timeout: 30000 });
  }

  /**
   * Clicks the App Launcher search result. Lightning renders results as
   * role=option in some releases and as plain links in others, so fall back
   * to the link when no option appears. Accepts a target page because the
   * login-as-user flow drives a second browser page.
   */
  protected async selectAppLauncherResult(appName: string, target: Page = this.page): Promise<void> {
    const option = target.getByRole('option', { name: appName, exact: true }).first();
    try {
      await option.click({ timeout: 15000 });
    } catch {
      await target.getByRole('link', { name: appName, exact: true }).first().click();
    }
  }

  /** Uses the global search bar at the top of Lightning. */
  async globalSearch(term: string): Promise<void> {
    await this.page.getByPlaceholder('Search...').fill(term);
    await this.page.keyboard.press('Enter');
    await this.waitForLightningLoad();
  }

  sandboxNameFromUrl(): string {
    const parts = this.page.url().split('/')[2]?.split('.') ?? [];
    const match = parts[0]?.match(/--(.+)/);
    return match ? match[1].toLowerCase() : '';
  }

  sandboxIndicator(): Locator {
    return this.page.locator(
      '[data-aura-class~="oneHeader"] [class*="sandbox"], ' +
      'button[class*="sandbox"], ' +
      '[class*="sandboxIndicator"], ' +
      '[class*="sandbox"] >> text=Sandbox',
    ).first();
  }
}
