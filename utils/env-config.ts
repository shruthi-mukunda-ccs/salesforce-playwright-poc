import * as dotenv from 'dotenv';
import * as path from 'path';
import * as fs from 'fs';

// TEST_ENV selects which .env.<env> file to load, e.g. dev | qa | uat | prod-sandbox
const env = process.env.TEST_ENV || 'qa';
const envFile = path.resolve(__dirname, '..', `env/.env.${env}`);

if (fs.existsSync(envFile)) {
  dotenv.config({ path: envFile });
} else {
  console.warn(`[env-config] No .env.${env} file found at ${envFile}. Falling back to process.env only.`);
  dotenv.config();
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`[env-config] Missing required environment variable: ${name} (env=${env})`);
  }
  return value;
}

function normalizeBaseUrl(url: string): string {
  return new URL(url).origin;
}

// Priority for the browsing URL (where tests navigate):
//   1. SF_LIGHTNING_URL  — explicit Lightning domain (e.g. *.lightning.force.com)
//   2. SF_LOGIN_URL       — origin of the OAuth endpoint (original default)
//   3. SF_BASE_URL        — general org URL (fallback)
const preferredBaseUrl =
  process.env.SF_LIGHTNING_URL ||
  (process.env.SF_LOGIN_URL ? normalizeBaseUrl(process.env.SF_LOGIN_URL) : undefined) ||
  process.env.SF_BASE_URL ||
  required('SF_BASE_URL');

// The origin where the OAuth / frontdoor.jsp lives — this may differ from
// baseURL when the org uses a separate Lightning domain (lightning.force.com).
const loginOrigin = process.env.SF_LOGIN_URL
  ? normalizeBaseUrl(process.env.SF_LOGIN_URL)
  : normalizeBaseUrl(process.env.SF_BASE_URL || required('SF_BASE_URL'));

export const config = {
  env,
  baseURL: normalizeBaseUrl(preferredBaseUrl),
  authOrigin: loginOrigin,
  username: required('SF_USERNAME'),
  password: required('SF_PASSWORD'),
  securityToken: process.env.SF_SECURITY_TOKEN || '',
  apiVersion: process.env.SF_API_VERSION || 'v62.0',
  clientId: process.env.SF_CLIENT_ID || '',
  clientSecret: process.env.SF_CLIENT_SECRET || '',
  loginUrl: process.env.SF_LOGIN_URL || normalizeBaseUrl(process.env.SF_BASE_URL || required('SF_BASE_URL')),
  storageStatePath: path.resolve(__dirname, '..', 'auth', 'storageState', `${env}.json`),
};

export type SalesforceEnvConfig = typeof config;
