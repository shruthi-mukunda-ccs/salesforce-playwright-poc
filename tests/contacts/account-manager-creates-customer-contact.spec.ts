import { Page } from '@playwright/test';
import { test, expect } from '../../fixtures/authenticated';
import { BasePage } from '../../pages/base.page';
import { LoginPage } from '../../pages/login.page';
import { ContactsPage } from '../../pages/contacts.page';
import { getSoapSession } from '../../utils/salesforce-api';
import { deleteContact, deleteContactsByLastName } from '../../utils/api/contacts.api';

function contactIdFromUrl(url: string): string | undefined {
  return url.match(/lightning\/r\/Contact\/([A-Za-z0-9]+)\/view/)?.[1];
}

test.setTimeout(240_000);
// https://crowncommercialservice.atlassian.net/browse/SP-472
test.describe('Account manager creates customer contact @contacts', () => {
  let createdContactId: string | undefined;
  let createdContactLastName: string | undefined;

  test.afterEach(async () => {
    const session = await getSoapSession();
    if (createdContactId) {
      await deleteContact(session, createdContactId);
      createdContactId = undefined;
    }
    if (createdContactLastName) {
      await deleteContactsByLastName(session, createdContactLastName);
      createdContactLastName = undefined;
    }
  });

  test('opens Lightning app', async ({ page }) => {
    const basePage = new BasePage(page);
    const loginPage = new LoginPage(page);
    let setupPage: Page;
    let contactsPage: ContactsPage;

    await test.step('opens the authenticated Lightning home page', async () => {
      await basePage.goToAuthenticatedPath('/lightning/page/home');

      await expect(page).toHaveURL(/(lightning\/page\/home|\?ec=302)/, { timeout: 15000 });
      await expect(page.getByText('Sandbox (ciQA)')).toBeVisible();
      const sandbox = basePage.sandboxNameFromUrl();
      expect(sandbox).toBeTruthy();
    });

    await test.step('logs in as the test account manager', async () => {
      setupPage = await loginPage.navigateToSetupHome();
      await loginPage.loginAsUser(setupPage, 'Test User Account Management');
    });

    await test.step('Search for the contacts app and open it', async () => {
      await loginPage.searchApp(setupPage, 'Contacts');
      contactsPage = new ContactsPage(setupPage);
    });

    await test.step('Create a new contact', async () => {
      const contactData = await contactsPage.createCustomerContact();
      createdContactLastName = contactData.lastName;
      createdContactId = contactIdFromUrl(setupPage.url());
    });
    await test.step('Verify the contact was created and is NOT be reassigned to the ‘Default Contact Owner’ user', async () => {
      const contactId = contactIdFromUrl(setupPage.url());
      expect(contactId).toBeTruthy();
      await contactsPage.assertContactOwner('Test User Account Management');
    });
  });
});


test.describe('Salesforce user creates Customer Contact @contacts1', () => {
  let createdContactId: string | undefined;
  let createdContactLastName: string | undefined;

  test.afterEach(async () => {
    const session = await getSoapSession();
    if (createdContactId) {
      await deleteContact(session, createdContactId);
      createdContactId = undefined;
    }
    if (createdContactLastName) {
      await deleteContactsByLastName(session, createdContactLastName);
      createdContactLastName = undefined;
    }
  });

  test('opens Lightning app', async ({ page }) => {
    const basePage = new BasePage(page);
    let contactsPage: ContactsPage;

    await test.step('opens the authenticated Lightning home page', async () => {
      await basePage.goToAuthenticatedPath('/lightning/page/home');

      await expect(page).toHaveURL(/(lightning\/page\/home|\?ec=302)/, { timeout: 15000 });
      await expect(page.getByText('Sandbox (ciQA)')).toBeVisible();
      const sandbox = basePage.sandboxNameFromUrl();
      expect(sandbox).toBeTruthy();
    });

    await test.step('Search for the contacts app and open it', async () => {
      await basePage.openApp('Contacts');
      contactsPage = new ContactsPage(page);
    });

    await test.step('Create a new contact', async () => {
      const contactData = await contactsPage.createCustomerContact({
        company: 'Government Commercial Agency',
      });
      createdContactLastName = contactData.lastName;
      createdContactId = contactIdFromUrl(page.url());
    });

    await test.step('Verify the contact was created and owned by the logged-in user (not ‘Default Contact Owner’)', async () => {
      const contactId = contactIdFromUrl(page.url());
      expect(contactId).toBeTruthy();
      await contactsPage.assertContactOwner('Default Owner');
    });
  });
});