import { Page } from '@playwright/test';
import { BasePage } from './base.page';

export interface LeadData {
  firstName: string;
  lastName: string;
  company: string;
  email?: string;
  phone?: string;
}

export class LeadPage extends BasePage {
  constructor(page: Page) {
    super(page);
  }

  async gotoListView(): Promise<void> {
    await this.goToAuthenticatedPath('/lightning/o/Lead/list');
  }

  async openNewLeadModal(): Promise<void> {
    await this.button('New').click();
    // Lightning modals animate in; wait for the modal header text to be visible before typing
    await this.page.getByText('New Lead', { exact: true }).waitFor({ state: 'visible' });
  }

  async fillLeadForm(data: LeadData): Promise<void> {
    await this.fieldByLabel('First Name').fill(data.firstName);
    await this.fieldByLabel('Last Name').fill(data.lastName);
    await this.fieldByLabel('Company').fill(data.company);

    if (data.email) {
      await this.fieldByLabel('Email').fill(data.email);
    }
    if (data.phone) {
      await this.fieldByLabel('Phone').fill(data.phone);
    }
  }

  async save(): Promise<void> {
    await this.button('Save').click();
    await this.waitForRecordPage('Lead');
  }

  async createLead(data: LeadData): Promise<void> {
    await this.openNewLeadModal();
    await this.fillLeadForm(data);
    await this.save();
  }

  async searchLeadByName(name: string): Promise<void> {
    await this.globalSearch(name);
  }
}
