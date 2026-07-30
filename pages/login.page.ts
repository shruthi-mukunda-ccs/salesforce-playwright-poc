import { Page } from '@playwright/test';
import { BasePage } from './base.page';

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
}
