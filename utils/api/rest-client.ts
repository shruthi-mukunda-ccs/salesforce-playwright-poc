import { request } from '@playwright/test';
import { config } from '../env-config';
import { SoapSession } from '../salesforce-api';

/** Resolves the instance origin (e.g. https://crowncommercial--ciqa.sandbox.my.salesforce.com) from a SOAP session. */
export function instanceOrigin(session: SoapSession): string {
  return new URL(session.serverUrl).origin;
}

/** Runs a SOQL query via the REST API using the SOAP session token. */
export async function soqlQuery(
  session: SoapSession,
  soql: string
): Promise<Array<Record<string, unknown>>> {
  const apiContext = await request.newContext({
    baseURL: instanceOrigin(session),
    extraHTTPHeaders: { Authorization: `Bearer ${session.sessionId}` },
  });

  const res = await apiContext.get(
    `/services/data/${config.apiVersion}/query?q=${encodeURIComponent(soql)}`
  );

  if (!res.ok()) {
    await apiContext.dispose();
    throw new Error(`[salesforce-api] SOQL query failed: ${await res.text()}`);
  }

  const body = await res.json();
  await apiContext.dispose();
  return body.records ?? [];
}

/**
 * Deletes a record via the REST API using the same session token used for the
 * initial browser authentication (SOAP login sessionId works as a Bearer token).
 */
export async function deleteSObjectRecord(
  session: SoapSession,
  sObjectApiName: string,
  recordId: string
): Promise<void> {
  const apiContext = await request.newContext({
    baseURL: instanceOrigin(session),
    extraHTTPHeaders: { Authorization: `Bearer ${session.sessionId}` },
  });

  const res = await apiContext.delete(
    `/services/data/${config.apiVersion}/sobjects/${sObjectApiName}/${recordId}`
  );

  if (!res.ok() && res.status() !== 404) {
    throw new Error(
      `[salesforce-api] Failed to delete ${sObjectApiName}/${recordId}: ${await res.text()}`
    );
  }

  await apiContext.dispose();
}
