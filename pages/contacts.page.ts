import { Page, FrameLocator } from '@playwright/test';
import { BasePage } from './base.page';
import { expect } from '@fixtures/authenticated';
import { buildTestContact } from '../fixtures/test-data/contact-factory';

export interface ContactsData {
  firstName: string;
  lastName: string;
  company: string;
  salutation?: string;
  email?: string;
  phone?: string;
}

export class ContactsPage extends BasePage {
  constructor(page: Page) {
    super(page);
  }

  /** The New Contact form is served by the Koala Visualforce host inside an iframe. */
  private koalaFrame(): FrameLocator {
    return this.page
      .frameLocator(
        'iframe[class*="koalaHostFrame"], iframe[src*="rv2koalahost" i]'
      )
      .first();
  }

  /** Opens the Contacts app and asserts the user lands on the Contacts page. */
  async openContactsApp(): Promise<void> {
    await this.openApp('Contacts');
    await expect(this.page.getByRole('heading', { name: 'Contacts', exact: true })).toBeVisible();
  }

  async openNewContactModal(): Promise<void> {
    await this.button('New').click();
    await this.koalaFrame().getByText('New Contact', { exact: true }).waitFor({ state: 'visible' });
  }

  async fillContactForm(data: ContactsData): Promise<void> {
    const frame = this.koalaFrame();
    if (data.salutation) {
      await this.selectSalutation(data.salutation);
    }
    await frame.locator('#FirstName input').fill(data.firstName);
    await frame.locator('#LastName input').fill(data.lastName);
    await this.selectOrganisation(data.company);

    if (data.email) {
      await frame.locator('#Email input').fill(data.email);
    }
    if (data.phone) {
      await frame.locator('#Phone input').fill(data.phone);
    }
  }

  /**
   * Selects a salutation from the Koala combobox. Uses the dropdown's search
   * box to filter (the option list is virtualized — only the visible window
   * is in the DOM), then matches the filtered item by accessible name rather
   * than a brittle `li[title=...]` attribute.
   */
  async selectSalutation(salutation: string): Promise<void> {
    const frame = this.koalaFrame();
    const combobox = frame.locator('#Salutation');
    await combobox.locator('button').click();
    await combobox.getByPlaceholder('Search options...').fill(salutation);
    await combobox.getByRole('listitem', { name: salutation, exact: true }).click();
  }

  async selectOrganisation(name: string): Promise<void> {
    const frame = this.koalaFrame();
    await frame.locator('#AccountId input').fill(name);
    const listbox = frame.locator('#AccountId [role="listbox"]');
    const option = listbox.getByRole('option', { name, exact: true }).first();
    if (await option.isVisible({ timeout: 3000 }).catch(() => false)) {
      await option.click();
    } else {
      await listbox.locator('> div', { hasText: name }).first().click();
    }
    await listbox.waitFor({ state: 'hidden' });
  }

  async save(): Promise<void> {
    const frame = this.koalaFrame();
    const recordUrl = new RegExp('lightning/r/Contact/[A-Za-z0-9]+/view');
    const duplicateDialog = frame.getByText(/Duplicates Found|not allowed to insert a duplicate/i).first();

    await frame.getByRole('button', { name: 'Save', exact: true }).click();

    const deadline = Date.now() + 120000;
    while (Date.now() < deadline) {
      if (recordUrl.test(this.page.url())) {
        await this.waitForLightningLoad();
        return;
      }
      if (await duplicateDialog.isVisible().catch(() => false)) {
        await frame
          .locator('button[aria-label="close"]')
          .click({ force: true, timeout: 5000 })
          .catch(() => undefined);
      }
      await this.page.waitForTimeout(750);
    }

    await this.page.waitForURL(recordUrl, { timeout: 5000 });
    await this.waitForLightningLoad();
  }

  async ignoreAndSave(): Promise<void> {
    await this.koalaFrame().getByRole('button', { name: 'Ignore and Save', exact: true }).click();
    await this.waitForRecordPage('Contact');
  }

  /**
   * Asserts the contact's Owner field on the record page shows the expected user
   * and is not assigned to the default contact owner.
   */
  async assertContactOwner(
    expectedOwner: string,
    unexpectedOwner = 'Default Contact Owner'
  ): Promise<void> {
    if (expectedOwner === unexpectedOwner) {
      throw new Error(
        `[assertContactOwner] expectedOwner and unexpectedOwner must differ (both were "${expectedOwner}")`
      );
    }
    const ownerField = this.page.getByRole('listitem').filter({ hasText: 'Contact Owner' }).first();
    await expect(ownerField).toContainText(expectedOwner);
    await expect(ownerField).not.toContainText(unexpectedOwner);
  }

  /**
   * Creates a contact end-to-end with randomized test data and validates the
   * created record is displayed. Returns the data used so callers can assert
   * further if needed.
   */
  async createCustomerContact(overrides: Partial<ContactsData> = {}): Promise<ContactsData> {
    const contact = buildTestContact(overrides);

    await this.openNewContactModal();
    await this.fillContactForm(contact);
    await this.save();

    await expect(this.page.getByRole('heading', { name: contact.lastName })).toBeVisible();
    return contact;
  }

}

