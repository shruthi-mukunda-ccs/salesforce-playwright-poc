import { Page } from '@playwright/test';
import { BasePage } from './base.page';
import { expect } from '@fixtures/authenticated';

export class LoginPage extends BasePage {
  constructor(page: Page) {
    super(page);
  }

  async goto(): Promise<void> {
    await this.page.goto('/');
  }

  async login(username: string, password: string): Promise<void> {
    await this.page.locator('#username').fill(username);
    await this.page.getByText('Log In to Sandbox').click();
    await this.page.locator('#password').fill(password);
    await this.page.getByText('Log In to Sandbox').click();
    // Handle the optional "Remember this device" / verification prompt if it appears
    const notNowButton = this.page.getByRole('button', { name: /not now/i });
    if (await notNowButton.isVisible({ timeout: 5000 }).catch(() => false)) {
      await notNowButton.click();
    }
  }

  async navigateToSetupHome(): Promise<Page> {
    await this.button('Setup').click();

    const setupMenu = this.page.getByLabel('Setup', { exact: true }).last();
    await setupMenu.waitFor({ state: 'visible' });

    const [newPage] = await Promise.all([
      this.page.context().waitForEvent('page'),
      setupMenu.getByText('Setup', { exact: true }).first().click(),
    ]);

    await newPage.waitForLoadState('domcontentloaded');
    await newPage.waitForURL(/SetupOneHome\/home/, { timeout: 30000 });
    return newPage;
  }

  async loginAsUser(setupPage: Page, username: string, userDisplayName?: string): Promise<Page> {
    const searchBox = setupPage.getByPlaceholder('Search Setup');
    await searchBox.click();
    await searchBox.fill(username);
    await setupPage.keyboard.press('Enter');

    const resultLink = setupPage.getByText(userDisplayName ?? username, { exact: true }).last();
    await resultLink.waitFor({ state: 'visible', timeout: 30000 });
    await resultLink.click({ timeout: 30000 });
    await setupPage.waitForLoadState('domcontentloaded');

    await setupPage.context().clearCookies({ name: 'sid', domain: '.salesforce.com' });
    const loginButton = setupPage
      .frameLocator('iframe[title*="User:"]')
      .locator('input[title="Login"]')
      .last();
    await loginButton.waitFor({ state: 'attached', timeout: 30000 });
    await loginButton.evaluate((el) => (el as HTMLInputElement).click());

    await setupPage.waitForURL(/\.lightning\.force\.com\/(one\/one\.app|lightning\/)/, { timeout: 30000 });

    const banner = setupPage.getByText(/Logged in as/, { exact: false });
    await expect(banner).toContainText(new RegExp(`Logged in as ${userDisplayName ?? username}`), {
      timeout: 60000,
    });
    return setupPage;
  }


  async searchApp(setupPage: Page, appName: string): Promise<void> {
    await setupPage.getByRole('button', { name: 'App Launcher' }).click();
    const appSearchInput = setupPage.getByPlaceholder('Search apps and items...');
    await appSearchInput.waitFor({ state: 'visible', timeout: 15000 });
    await appSearchInput.fill(appName);
    await setupPage.getByRole('option', { name: appName, exact: true }).click({ timeout: 30000 });
    await expect(setupPage.getByRole('heading', { name: appName, exact: true })).toBeVisible({ timeout: 30000 });
  }
}
