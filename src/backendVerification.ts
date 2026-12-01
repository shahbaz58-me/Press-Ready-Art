import {
  canDownloadFinalFiles,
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

const BLOCKED_PRIVATE_IPV4_CIDR_CHECKS = [
  /^10\./,
  /^127\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^192\.168\./,
  /^0\./,
];

export function isSafePublicHttpsDownloadUrl(rawUrl: unknown): rawUrl is string {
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
    if (BLOCKED_PRIVATE_IPV4_CIDR_CHECKS.some((rx) => rx.test(host))) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function evaluateFinalFilesAccess(params: {
  briefId: string;
  briefDoc: Record<string, unknown> | null | undefined;
  deliverableDocs: Array<{ id: string; data: Record<string, unknown> }>;
  caller: VerifiedCallerIdentity | null | undefined;
}): BackendFinalFilesDecision {
  const { briefId, briefDoc, deliverableDocs, caller } = params;

  if (!caller || !caller.uid) {
    return {
      allowed: false,
      statusCode: 401,
      reason: 'unauthenticated',
      error: 'Authentication required.',
      briefId,
      files: [],
      hasDirectFinalLink: false,
      directDownloadEndpoint: '',
    };
  }

  if (!isVerifiedClientIdentity(caller)) {
    return {
      allowed: false,
      statusCode: 403,
      reason: 'unverified_email',
      error: 'A verified email account is required.',
      briefId,
      files: [],
      hasDirectFinalLink: false,
      directDownloadEndpoint: '',
    };
  }

  if (!briefDoc) {
    return {
      allowed: false,
      statusCode: 404,
      reason: 'not_found',
      error: 'Order not found.',
      briefId,
      files: [],
      hasDirectFinalLink: false,
      directDownloadEndpoint: '',
    };
  }

  if (!isClientRecordOwner(briefDoc, caller)) {
    return {
      allowed: false,
      statusCode: 403,
      reason: 'forbidden_not_owner',
      error: 'You do not have permission to access deliverables for this order.',
      briefId,
      files: [],
      hasDirectFinalLink: false,
      directDownloadEndpoint: '',
    };
  }

  if (briefDoc.clientDeletedAt) {
    return {
      allowed: false,
      statusCode: 403,
      reason: 'order_deleted',
      error: 'Order is archived.',
      briefId,
      files: [],
      hasDirectFinalLink: false,
      directDownloadEndpoint: '',
    };
  }

  if (!isOrderPaymentVerified(briefDoc)) {
    return {
      allowed: false,
      statusCode: 403,
      reason: 'payment_required',
      error: 'Payment must be verified by an admin before final files unlock.',
      briefId,
      files: [],
      hasDirectFinalLink: false,
      directDownloadEndpoint: '',
    };
  }

  if (!isDeliveryAccepted(briefDoc) || !canDownloadFinalFiles(briefDoc)) {
    return {
      allowed: false,
      statusCode: 403,
      reason: 'acceptance_required',
      error: 'Final files remain locked until you explicitly accept delivery.',
      briefId,
      files: [],
      hasDirectFinalLink: false,
      directDownloadEndpoint: '',
    };
  }

  const publicFiles: VerifiedDeliverableFileDescriptor[] = [];
  const resolvedFiles: Array<VerifiedDeliverableFileDescriptor & { sourceUrl: string }> = [];

  for (const row of deliverableDocs) {
    const cleaned = stripSensitiveInternalFields(row.data);
    if (row.data.is_preview === true) continue;
    const rawSource = typeof row.data.storage_path === 'string' ? row.data.storage_path : '';
    const descriptor: VerifiedDeliverableFileDescriptor = {
      id: row.id,
      briefId,
      name: typeof cleaned.name === 'string' && cleaned.name ? cleaned.name : 'Deliverable',
      sizeBytes: typeof cleaned.size_bytes === 'number' ? cleaned.size_bytes : 0,
      contentType:
        typeof cleaned.content_type === 'string' && cleaned.content_type
          ? cleaned.content_type
          : 'application/octet-stream',
      downloadEndpoint: rawSource,
    };
    publicFiles.push(descriptor);
    resolvedFiles.push({ ...descriptor, sourceUrl: rawSource });
  }

  return {
    allowed: true,
    statusCode: 200,
    reason: 'ok',
    briefId,
    files: publicFiles,
    hasDirectFinalLink: false,
    directDownloadEndpoint: '',
    resolvedFiles,
  };
}
