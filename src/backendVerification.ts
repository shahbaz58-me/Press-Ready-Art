import crypto from 'node:crypto';
import net from 'node:net';
import {
  isClientRecordOwner,
  isDeliveryAccepted,
  isOrderPaymentVerified,
  isValidExternalHttpsUrl,
  isVerifiedClientIdentity,
  stripSensitiveInternalFields,
} from './clientWorkflow.ts';

export interface VerifiedCallerIdentity {
  uid: string;
  email: string;
  emailVerified: boolean;
}

export interface VerifiedDeliverableFileDescriptor {
  id: string;
  briefId: string;
  name: string;
  sizeBytes: number;
  contentType: string;
  downloadEndpoint: string;
}

export interface BackendFinalFilesDecision {
  allowed: boolean;
  statusCode: number;
  reason:
    | 'ok'
    | 'unauthenticated'
    | 'unverified_email'
    | 'not_found'
    | 'forbidden_not_owner'
    | 'order_deleted'
    | 'payment_required'
    | 'acceptance_required';
  error?: string;
  briefId: string;
  files: VerifiedDeliverableFileDescriptor[];
  hasDirectFinalLink: boolean;
  directDownloadEndpoint: string;
  resolvedDirectUrl?: string;
  resolvedFiles?: Array<VerifiedDeliverableFileDescriptor & { sourceUrl: string }>;
}

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts: Record<string, string> = {};
let cachedCertsExpiresAtMs = 0;

function parseCacheMaxAgeMs(cacheControlHeader: string | null): number {
  if (!cacheControlHeader) return 5 * 60 * 1000;
  const match = cacheControlHeader.match(/max-age=(\d+)/i);
  if (!match) return 5 * 60 * 1000;
  const sec = Number(match[1]);
  return Number.isFinite(sec) && sec > 0 ? sec * 1000 : 5 * 60 * 1000;
}

export async function fetchFirebaseSigningCerts(
  fetchImpl: typeof fetch = fetch
): Promise<Record<string, string>> {
  const now = Date.now();
  if (now < cachedCertsExpiresAtMs && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }
  const resp = await fetchImpl(GOOGLE_CERTS_URL);
  if (!resp.ok) {
    throw new Error(`Unable to fetch Firebase signing certificates (${resp.status})`);
  }
  const certs = (await resp.json()) as Record<string, string>;
  cachedCerts = certs;
  cachedCertsExpiresAtMs = now + parseCacheMaxAgeMs(resp.headers.get('cache-control'));
  return certs;
}

function decodeBase64UrlToBuffer(segment: string): Buffer {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + '='.repeat(padLen), 'base64');
}

export async function verifyFirebaseIdTokenString(
  idToken: string,
  expectedProjectId: string,
  options: {
    nowSec?: number;
    certsOverride?: Record<string, string>;
    fetchImpl?: typeof fetch;
  } = {}
): Promise<VerifiedCallerIdentity> {
  const trimmed = (idToken || '').trim();
  const parts = trimmed.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid Firebase ID token format.');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  let header: Record<string, unknown>;
  let payload: Record<string, unknown>;
  try {
    header = JSON.parse(decodeBase64UrlToBuffer(headerB64).toString('utf8')) as Record<string, unknown>;
    payload = JSON.parse(decodeBase64UrlToBuffer(payloadB64).toString('utf8')) as Record<string, unknown>;
  } catch {
    throw new Error('Malformed Firebase ID token.');
  }

  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    throw new Error('Unsupported Firebase ID token signing header.');
  }

  const certs = options.certsOverride || (await fetchFirebaseSigningCerts(options.fetchImpl));
  const pem = certs[header.kid];
  if (!pem) {
    throw new Error('Unknown Firebase ID token signing key.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const signatureValid = verifier.verify(pem, decodeBase64UrlToBuffer(signatureB64));
  if (!signatureValid) {
    throw new Error('Invalid Firebase ID token signature.');
  }

  const nowSec = options.nowSec ?? Math.floor(Date.now() / 1000);
  const exp = typeof payload.exp === 'number' ? payload.exp : 0;
  const iat = typeof payload.iat === 'number' ? payload.iat : 0;
  const authTime = typeof payload.auth_time === 'number' ? payload.auth_time : 0;
  if (!exp || exp <= nowSec) {
    throw new Error('Firebase ID token has expired.');
  }
  if (!iat || iat > nowSec + 300 || (authTime && authTime > nowSec + 300)) {
    throw new Error('Firebase ID token issue time is invalid.');
  }

  const expectedIssuer = `https://securetoken.google.com/${expectedProjectId}`;
  if (payload.iss !== expectedIssuer || payload.aud !== expectedProjectId) {
    throw new Error('Firebase ID token project mismatch.');
  }

  const uid = typeof payload.sub === 'string' ? payload.sub.trim() : '';
  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  const emailVerified = payload.email_verified === true || payload.email_verified === 'true';

  if (!uid || !email || !email.includes('@')) {
    throw new Error('Firebase ID token is missing required user claims.');
  }
  if (!emailVerified) {
    throw new Error('Verified email address is required.');
  }

  return {
    uid,
    email,
    emailVerified: true,
  };
}

export function decodeFirestoreValue(rawVal: unknown): unknown {
  if (!rawVal || typeof rawVal !== 'object') return undefined;
  const v = rawVal as Record<string, unknown>;
  if ('stringValue' in v) return String(v.stringValue ?? '');
  if ('booleanValue' in v) return Boolean(v.booleanValue);
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('timestampValue' in v) return String(v.timestampValue ?? '');
  if ('nullValue' in v) return null;
  if ('arrayValue' in v) {
    const arrObj = v.arrayValue as { values?: unknown[] } | undefined;
    return Array.isArray(arrObj?.values) ? arrObj.values.map(decodeFirestoreValue) : [];
  }
  if ('mapValue' in v) {
    const mapObj = v.mapValue as { fields?: Record<string, unknown> } | undefined;
    return decodeFirestoreDocumentFields(mapObj?.fields);
  }
  return undefined;
}

export function decodeFirestoreDocumentFields(
  fields: Record<string, unknown> | undefined
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  if (!fields || typeof fields !== 'object') return result;
  for (const [key, rawVal] of Object.entries(fields)) {
    result[key] = decodeFirestoreValue(rawVal);
  }
  return result;
}

export function isSafePublicHttpsDownloadUrl(rawUrl: string): boolean {
  if (!isValidExternalHttpsUrl(rawUrl)) return false;
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host === 'metadata.google.internal'
    ) {
      return false;
    }
    const ipVersion = net.isIP(host.replace(/^\[|\]$/g, ''));
    if (ipVersion === 4) {
      const octets = host.split('.').map(Number);
      if (octets.length === 4) {
        const [a, b] = octets;
        if (
          a === 10 ||
          a === 127 ||
          a === 0 ||
          (a === 169 && b === 254) ||
          (a === 172 && b >= 16 && b <= 31) ||
          (a === 192 && b === 168)
        ) {
          return false;
        }
      }
    } else if (ipVersion === 6) {
      const stripped = host.replace(/^\[|\]$/g, '').toLowerCase();
      if (stripped === '::1' || stripped.startsWith('fc') || stripped.startsWith('fd') || stripped.startsWith('fe80:')) {
        return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}

export function evaluateFinalFilesBackendAccess(params: {
  briefId: string;
  briefDoc: Record<string, unknown> | null | undefined;
  deliverableDocs: Array<{ id: string; data: Record<string, unknown> }>;
  caller: VerifiedCallerIdentity | null | undefined;
}): BackendFinalFilesDecision {
  const briefId = (params.briefId || '').trim();
  const baseDenied = (
    statusCode: number,
    reason: BackendFinalFilesDecision['reason'],
    error: string
  ): BackendFinalFilesDecision => ({
    allowed: false,
    statusCode,
    reason,
    error,
    briefId,
    files: [],
    hasDirectFinalLink: false,
    directDownloadEndpoint: '',
  });

  if (!params.caller) {
    return baseDenied(401, 'unauthenticated', 'Authentication is required to verify final file downloads.');
  }
  if (!isVerifiedClientIdentity(params.caller)) {
    return baseDenied(403, 'unverified_email', 'A verified email account is required to access order files.');
  }
  if (!params.briefDoc || typeof params.briefDoc !== 'object') {
    return baseDenied(404, 'not_found', 'Order record could not be found.');
  }
  if (params.briefDoc.clientDeletedAt) {
    return baseDenied(403, 'order_deleted', 'Deleted orders cannot be downloaded.');
  }
  if (!isClientRecordOwner(params.briefDoc, params.caller)) {
    return baseDenied(403, 'forbidden_not_owner', 'You are not authorized to access this order.');
  }
  if (!isOrderPaymentVerified(params.briefDoc)) {
    return baseDenied(
      403,
      'payment_required',
      'Final files remain locked until studio admin manually verifies payment.'
    );
  }
  if (!isDeliveryAccepted(params.briefDoc)) {
    return baseDenied(
      403,
      'acceptance_required',
      'Final files remain locked until you explicitly accept delivery.'
    );
  }

  const resolvedFiles: Array<VerifiedDeliverableFileDescriptor & { sourceUrl: string }> = [];
  for (const entry of params.deliverableDocs) {
    const safeData = stripSensitiveInternalFields(entry.data);
    if (safeData.category !== 'deliverable') continue;
    const rawUrl = typeof safeData.downloadUrl === 'string' ? safeData.downloadUrl.trim() : '';
    if (!isSafePublicHttpsDownloadUrl(rawUrl)) continue;
    const name =
      typeof safeData.name === 'string' && safeData.name.trim()
        ? safeData.name.trim().slice(0, 200)
        : 'Deliverable';
    const contentType =
      typeof safeData.contentType === 'string' && safeData.contentType.trim()
        ? safeData.contentType.trim().slice(0, 120)
        : 'application/octet-stream';
    const sizeBytes =
      typeof safeData.sizeBytes === 'number' && Number.isFinite(safeData.sizeBytes)
        ? Math.max(0, Math.floor(safeData.sizeBytes))
        : 0;
    resolvedFiles.push({
      id: entry.id,
      briefId,
      name,
      sizeBytes,
      contentType,
      downloadEndpoint: `/api/orders/${encodeURIComponent(briefId)}/final-files/download?fileId=${encodeURIComponent(
        entry.id
      )}`,
      sourceUrl: rawUrl,
    });
  }

  const candidateDirect =
    typeof params.briefDoc.finalFilesUrl === 'string' && isSafePublicHttpsDownloadUrl(params.briefDoc.finalFilesUrl.trim())
      ? params.briefDoc.finalFilesUrl.trim()
      : typeof params.briefDoc.finalFileUrl === 'string' &&
        isSafePublicHttpsDownloadUrl(params.briefDoc.finalFileUrl.trim())
      ? params.briefDoc.finalFileUrl.trim()
      : '';

  return {
    allowed: true,
    statusCode: 200,
    reason: 'ok',
    briefId,
    files: resolvedFiles.map(({ sourceUrl: _omit, ...publicItem }) => publicItem),
    hasDirectFinalLink: Boolean(candidateDirect),
    directDownloadEndpoint: candidateDirect
      ? `/api/orders/${encodeURIComponent(briefId)}/final-files/download?direct=1`
      : '',
    resolvedDirectUrl: candidateDirect || undefined,
    resolvedFiles,
  };
}
