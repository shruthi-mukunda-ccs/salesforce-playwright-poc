import { ContactsData } from '../../pages/contacts.page';

/**
 * Generates unique test data per run so repeated executions across
 * environments don't collide on duplicate rules or unique field constraints.
 */
export function buildTestContact(overrides: Partial<ContactsData> = {}): ContactsData {
  const runId = Date.now();
  return {
    firstName: 'Auto',
    lastName: `TestContact-${runId}`,
    company: 'QA Test Supplier Organisation',
    // email: `testcontact_${runId}@gmail.com`,
    phone: '3456789238',
    salutation: 'Admiral',
    ...overrides,
  };
}
