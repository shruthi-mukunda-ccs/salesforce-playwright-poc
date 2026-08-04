import { SoapSession } from '../salesforce-api';
import { deleteSObjectRecord, soqlQuery } from './rest-client';

/** Deletes a Contact record via the REST API. */
export async function deleteContact(session: SoapSession, contactId: string): Promise<void> {
  await deleteSObjectRecord(session, 'Contact', contactId);
}


