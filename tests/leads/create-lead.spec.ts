import { test, expect } from '../../fixtures/authenticated';
import { LeadPage } from '../../pages/lead.page';
import { buildTestLead } from '../../fixtures/test-data/lead-factory';
import { getSalesforceSession, deleteRecord, runSoqlQuery } from '../../utils/salesforce-api';

test.describe('Lead creation @leads', () => {
  let createdLeadId: string | undefined;

  test.afterEach(async () => {
    // Clean up via API regardless of environment, so orgs don't accumulate test data
    if (createdLeadId) {
      const session = await getSalesforceSession();
      await deleteRecord(session, 'Lead', createdLeadId);
      createdLeadId = undefined;
    }
  });

  test('creates a new Lead with required fields', async ({ page }) => {
    const leadPage = new LeadPage(page);
    const testLead = buildTestLead();

    await leadPage.goToAuthenticatedPath('/lightning/page/home');
    await leadPage.gotoListView();
    await leadPage.createLead(testLead);

    // Assert we landed on the new record's detail page
    await expect(page.getByRole('heading', { name: testLead.lastName })).toBeVisible();

    // Cross-check via API that the record actually persisted correctly
    const session = await getSalesforceSession();
    const result = await runSoqlQuery(
      session,
      `SELECT Id, Company FROM Lead WHERE LastName = '${testLead.lastName}' LIMIT 1`
    );

    expect(result.totalSize).toBe(1);
    expect(result.records[0].Company).toBe(testLead.company);
    createdLeadId = result.records[0].Id;
  });

  test('shows validation error when required Company field is missing', async ({ page }) => {
    const leadPage = new LeadPage(page);
    const testLead = buildTestLead({ company: '' });

    await leadPage.goToAuthenticatedPath('/lightning/page/home');
    await leadPage.gotoListView();
    await leadPage.openNewLeadModal();
    await leadPage.fillLeadForm(testLead);
    await leadPage.button('Save').click();

    await expect(page.getByText('Complete this field.')).toBeVisible();
  });
});
