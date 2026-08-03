import { test, expect } from '../../fixtures/authenticated';
import { BasePage } from '../../pages/base.page';

test.describe('Opportunity search @opportunities', () => {
  test('opens the authenticated Lightning home page', async ({ page }) => {
    const basePage = new BasePage(page);

    await basePage.goToAuthenticatedPath('/lightning/page/home');

    await expect(page).toHaveURL(/(lightning\/page\/home|\?ec=302)/, { timeout: 15000 });
    await expect(page.getByText('Sandbox (ciQA)')).toBeVisible();
    const sandbox = basePage.sandboxNameFromUrl();
    expect(sandbox).toBeTruthy();
  });
});
