import { SoapSession } from '../salesforce-api';
import { deleteSObjectRecord, soqlQuery } from './rest-client';

/** Deletes a Contact record via the REST API. */
export async function deleteContact(session: SoapSession, contactId: string): Promise<void> {
  await deleteSObjectRecord(session, 'Contact', contactId);
}

/**
 * Deletes every Contact whose LastName matches. Used for robust teardown that
 * runs even when the UI save navigation fails, so repeated runs don't leave
 * leftover records that trigger "Duplicates Found - Insert Blocked".
 */
export async function deleteContactsByLastName(
  session: SoapSession,
  lastName: string
): Promise<void> {
  const records = await soqlQuery(
    session,
    `SELECT Id FROM Contact WHERE LastName = ${soqlLiteral(lastName)}`
  );
  for (const record of records) {
    await deleteContact(session, record.Id as string);
  }
}

/** Escapes a string for safe embedding in a SOQL literal. */
function soqlLiteral(value: string): string {
  return `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}
