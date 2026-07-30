import { APIRequestContext, request as playwrightRequest } from '@playwright/test';
import { config } from './env-config';

export interface SalesforceSession {
  accessToken: string;
  instanceUrl: string;
}

export interface SoapSession {
  sessionId: string;
  serverUrl: string;
}

/** Minimal XML escaping for SOAP request bodies. */
function escapeXml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

/**
 * Authenticates against Salesforce using the SOAP API login() call.
 * Returns a real Salesforce session ID that can be used as the "sid"
 * browser cookie — unlike the OAuth username-password flow which may
 * return a JWT token that isn't a valid browser session.
 *
 * This is the most reliable way to get a session cookie for browser
 * automation, and it does NOT trigger MFA/verification flows.
 */
export async function getSoapSession(): Promise<SoapSession> {
  const apiContext = await playwrightRequest.newContext();
  const soapEndpoint = `${config.authOrigin}/services/Soap/u/${config.apiVersion}`;
  const passwordWithToken = `${config.password}${config.securityToken}`;

  const soapBody = `<?xml version="1.0" encoding="utf-8"?>
<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"
                  xmlns:urn="urn:partner.soap.sforce.com">
  <soapenv:Header>
    <urn:CallOptions>
      <urn:client>PlaywrightFramework/1.0</urn:client>
    </urn:CallOptions>
  </soapenv:Header>
  <soapenv:Body>
    <urn:login>
      <urn:username>${escapeXml(config.username)}</urn:username>
      <urn:password>${escapeXml(passwordWithToken)}</urn:password>
    </urn:login>
  </soapenv:Body>
</soapenv:Envelope>`;

  const response = await apiContext.post(soapEndpoint, {
    headers: {
      'Content-Type': 'text/xml; charset=utf-8',
      SOAPAction: 'login',
    },
    data: soapBody,
  });

  if (!response.ok()) {
    throw new Error(
      `[salesforce-api] SOAP login failed (${response.status()}): ${await response.text()}`
    );
  }

  const body = await response.text();
  await apiContext.dispose();

  const sessionIdMatch = body.match(/<sessionId>([^<]+)<\/sessionId>/);
  if (!sessionIdMatch) {
    throw new Error('[salesforce-api] SOAP login succeeded but response contained no sessionId');
  }

  const serverUrlMatch = body.match(/<serverUrl>([^<]+)<\/serverUrl>/);
  return {
    sessionId: sessionIdMatch[1],
    serverUrl: serverUrlMatch ? serverUrlMatch[1] : config.authOrigin,
  };
}

/**
 * Authenticates against Salesforce using the OAuth 2.0 Username-Password flow.
 * This is used to:
 *   1. Quickly obtain a session for API-based test data setup/teardown.
 *   2. Optionally inject a session cookie into the browser context to skip UI login.
 *
 * Requires a Connected App configured with the "Username-Password" OAuth flow enabled,
 * and SF_CLIENT_ID / SF_CLIENT_SECRET set for the target environment.
 */
export async function getSalesforceSession(): Promise<SalesforceSession> {
  const apiContext: APIRequestContext = await playwrightRequest.newContext();

  const passwordWithToken = `${config.password}${config.securityToken}`;
  const tokenUrl = config.loginUrl.endsWith('/services/oauth2/token')
    ? config.loginUrl
    : `${config.loginUrl.replace(/\/+$/, '')}/services/oauth2/token`;

  const response = await apiContext.post(tokenUrl, {
    form: {
      grant_type: 'password',
      client_id: config.clientId,
      client_secret: config.clientSecret,
      username: config.username,
      password: passwordWithToken,
    },
  });

  if (!response.ok()) {
    throw new Error(
      `[salesforce-api] OAuth login failed (${response.status()}): ${await response.text()}`
    );
  }

  const body = await response.json();
  await apiContext.dispose();

  return {
    accessToken: body.access_token,
    instanceUrl: body.instance_url,
  };
}

/**
 * Generic sObject creation helper — use this for test data setup instead of
 * clicking through the UI. Much faster and avoids coupling UI tests to data creation.
 */
export async function createRecord(
  session: SalesforceSession,
  sObjectType: string,
  fields: Record<string, unknown>
): Promise<{ id: string }> {
  const apiContext = await playwrightRequest.newContext({
    baseURL: session.instanceUrl,
    extraHTTPHeaders: {
      Authorization: `Bearer ${session.accessToken}`,
      'Content-Type': 'application/json',
    },
  });

  const res = await apiContext.post(
    `/services/data/${config.apiVersion}/sobjects/${sObjectType}`,
    { data: fields }
  );

  if (!res.ok()) {
    throw new Error(`[salesforce-api] Failed to create ${sObjectType}: ${await res.text()}`);
  }

  const result = await res.json();
  await apiContext.dispose();
  return { id: result.id };
}

/**
 * Deletes a record by Id — use in test teardown (afterEach/afterAll) to keep
 * environments clean across repeated runs.
 */
export async function deleteRecord(
  session: SalesforceSession,
  sObjectType: string,
  recordId: string
): Promise<void> {
  const apiContext = await playwrightRequest.newContext({
    baseURL: session.instanceUrl,
    extraHTTPHeaders: { Authorization: `Bearer ${session.accessToken}` },
  });

  const res = await apiContext.delete(
    `/services/data/${config.apiVersion}/sobjects/${sObjectType}/${recordId}`
  );

  if (!res.ok() && res.status() !== 404) {
    throw new Error(`[salesforce-api] Failed to delete ${sObjectType}/${recordId}: ${await res.text()}`);
  }

  await apiContext.dispose();
}

/**
 * Runs a SOQL query — useful for assertions/validation without going through the UI.
 */
export async function runSoqlQuery(session: SalesforceSession, soql: string): Promise<any> {
  const apiContext = await playwrightRequest.newContext({
    baseURL: session.instanceUrl,
    extraHTTPHeaders: { Authorization: `Bearer ${session.accessToken}` },
  });

  const res = await apiContext.get(
    `/services/data/${config.apiVersion}/query?q=${encodeURIComponent(soql)}`
  );

  if (!res.ok()) {
    throw new Error(`[salesforce-api] SOQL query failed: ${await res.text()}`);
  }

  const result = await res.json();
  await apiContext.dispose();
  return result;
}
