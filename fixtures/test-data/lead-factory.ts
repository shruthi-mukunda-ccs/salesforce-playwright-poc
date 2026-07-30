import { LeadData } from '../../pages/lead.page';

/**
 * Generates unique test data per run so repeated executions across
 * environments don't collide on duplicate rules or unique field constraints.
 */
export function buildTestLead(overrides: Partial<LeadData> = {}): LeadData {
  const runId = Date.now();
  return {
    firstName: 'Auto',
    lastName: `TestLead-${runId}`,
    company: `Playwright QA Co ${runId}`,
    email: `auto.testlead.${runId}@example-test.com`,
    phone: '555-0100',
    ...overrides,
  };
}
