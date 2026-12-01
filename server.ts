import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import {
  decodeFirestoreDocumentFields,
  evaluateFinalFilesBackendAccess,
  isSafePublicHttpsDownloadUrl,
  verifyFirebaseIdTokenString,
  type BackendFinalFilesDecision,
} from './src/backendVerification.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface FirebaseClientConfig {
  projectId: string;
  firestoreDatabaseId?: string;
}

function loadFirebaseConfig(): FirebaseClientConfig {
  const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
  const raw = fs.readFileSync(configPath, 'utf8');
  return JSON.parse(raw) as FirebaseClientConfig;
}

const firebaseConfig = loadFirebaseConfig();
const PORT = 3000;

function extractBearerToken(req: Request): string {
  const authHeader = req.headers.authorization;
  if (typeof authHeader !== 'string') return '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : '';
}

function isValidOrderIdParam(orderId: string): boolean {
  return typeof orderId === 'string' && orderId.length >= 1 && orderId.length <= 128 && /^[a-zA-Z0-9_.\-:]+$/.test(orderId);
}

async function fetchOrderAndDeliverablesFromFirestore(
  orderId: string,
  bearerIdToken: string,
  fetchImpl: typeof fetch = fetch
): Promise<{
  briefDoc: Record<string, unknown> | null;
  deliverableDocs: Array<{ id: string; data: Record<string, unknown> }>;
  httpStatus: number;
}> {
  const projectId = firebaseConfig.projectId;
  const databaseId = firebaseConfig.firestoreDatabaseId || '(default)';
  const baseDocPath = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents/briefs/${encodeURIComponent(orderId)}`;

  const briefRes = await fetchImpl(baseDocPath, {
    headers: {
      Authorization: `Bearer ${bearerIdToken}`,
    },
  });

  if (briefRes.status === 404) {
    return { briefDoc: null, deliverableDocs: [], httpStatus: 404 };
  }
  if (briefRes.status === 401 || briefRes.status === 403) {
    return { briefDoc: null, deliverableDocs: [], httpStatus: briefRes.status };
  }
  if (!briefRes.ok) {
    throw new Error(`Firestore brief fetch failed (${briefRes.status})`);
  }

  const briefJson = (await briefRes.json()) as { fields?: Record<string, unknown> };
  const briefDoc = decodeFirestoreDocumentFields(briefJson.fields);

  const filesUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents/briefs/${encodeURIComponent(orderId)}:runQuery`;

  const queryRes = await fetchImpl(filesUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${bearerIdToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: 'files' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'category' },
            op: 'EQUAL',
            value: { stringValue: 'deliverable' },
          },
        },
        limit: 50,
      },
    }),
  });

  const deliverableDocs: Array<{ id: string; data: Record<string, unknown> }> = [];
  if (queryRes.ok) {
    const rows = (await queryRes.json()) as Array<{
      document?: { name?: string; fields?: Record<string, unknown> };
    }>;
    for (const row of rows) {
      if (!row.document?.name) continue;
      const docId = row.document.name.split('/').pop() || '';
      if (!docId) continue;
      deliverableDocs.push({
        id: docId,
        data: decodeFirestoreDocumentFields(row.document.fields),
      });
    }
  }

  return { briefDoc, deliverableDocs, httpStatus: 200 };
}

export interface CreateAppDeps {
  fetchImpl?: typeof fetch;
  certsOverride?: Record<string, string>;
  nowSec?: () => number;
}

async function resolveVerifiedFinalFilesRequest(
  req: Request,
  deps: CreateAppDeps = {}
): Promise<BackendFinalFilesDecision> {
  const fetchImpl = deps.fetchImpl || fetch;
  const orderId = String(req.params.orderId || '').trim();
  if (!isValidOrderIdParam(orderId)) {
    return {
      allowed: false,
      statusCode: 400,
      reason: 'not_found',
      error: 'Invalid order identifier.',
      briefId: orderId,
      files: [],
      hasDirectFinalLink: false,
      directDownloadEndpoint: '',
    };
  }

  const idToken = extractBearerToken(req);
  if (!idToken) {
    return {
      allowed: false,
      statusCode: 401,
      reason: 'unauthenticated',
      error: 'Missing Bearer authentication token.',
      briefId: orderId,
      files: [],
      hasDirectFinalLink: false,
      directDownloadEndpoint: '',
    };
  }

  let caller;
  try {
    caller = await verifyFirebaseIdTokenString(idToken, firebaseConfig.projectId, {
      fetchImpl,
      certsOverride: deps.certsOverride,
      nowSec: deps.nowSec ? deps.nowSec() : undefined,
    });
  } catch (authErr) {
    const msg = authErr instanceof Error ? authErr.message : 'Invalid authentication token.';
    const isUnverifiedEmail = msg.toLowerCase().includes('verified email');
    return {
      allowed: false,
      statusCode: isUnverifiedEmail ? 403 : 401,
      reason: isUnverifiedEmail ? 'unverified_email' : 'unauthenticated',
      error: msg,
      briefId: orderId,
      files: [],
      hasDirectFinalLink: false,
      directDownloadEndpoint: '',
    };
  }

  const { briefDoc, deliverableDocs, httpStatus } = await fetchOrderAndDeliverablesFromFirestore(
    orderId,
    idToken,
    fetchImpl
  );
  if (httpStatus === 401 || httpStatus === 403) {
    return {
      allowed: false,
      statusCode: 403,
      reason: 'forbidden_not_owner',
      error: 'Access denied for this order.',
      briefId: orderId,
      files: [],
      hasDirectFinalLink: false,
      directDownloadEndpoint: '',
    };
  }

  return evaluateFinalFilesBackendAccess({
    briefId: orderId,
    briefDoc,
    deliverableDocs,
    caller,
  });
}

export function createApp(deps: CreateAppDeps = {}) {
  const app = express();
  const fetchImpl = deps.fetchImpl || fetch;
  app.disable('x-powered-by');

  async function handleVerifyFinalFiles(req: Request, res: Response): Promise<void> {
    try {
      const decision = await resolveVerifiedFinalFilesRequest(req, deps);
      if (!decision.allowed) {
        res.status(decision.statusCode).json({
          unlocked: false,
          reason: decision.reason,
          error: decision.error || 'Final files remain locked.',
          briefId: decision.briefId,
          files: [],
          hasDirectFinalLink: false,
          directDownloadEndpoint: '',
        });
        return;
      }

      res.status(200).json({
        unlocked: true,
        reason: 'ok',
        briefId: decision.briefId,
        files: decision.files,
        hasDirectFinalLink: decision.hasDirectFinalLink,
        directDownloadEndpoint: decision.directDownloadEndpoint,
      });
    } catch (err) {
      console.error('Final files verification error:', err);
      res.status(502).json({
        unlocked: false,
        reason: 'verification_unavailable',
        error: 'Unable to verify final file entitlement with Firestore right now.',
      });
    }
  }

  app.get('/api/orders/:orderId/final-files/verify', handleVerifyFinalFiles);
  app.post('/api/orders/:orderId/final-files/verify', handleVerifyFinalFiles);

  app.get('/api/orders/:orderId/final-files/download', async (req: Request, res: Response) => {
    try {
      const decision = await resolveVerifiedFinalFilesRequest(req, deps);
      if (!decision.allowed) {
        res.status(decision.statusCode).json({
          unlocked: false,
          reason: decision.reason,
          error: decision.error || 'Unauthorized download attempt.',
        });
        return;
      }

      const fileId = typeof req.query.fileId === 'string' ? req.query.fileId.trim() : '';
      const wantsDirect = req.query.direct === '1';
      let targetUrl = '';
      let targetName = 'final-deliverable';

      if (fileId) {
        const matched = decision.resolvedFiles?.find((f) => f.id === fileId);
        if (!matched || !isSafePublicHttpsDownloadUrl(matched.sourceUrl)) {
          res.status(404).json({ error: 'Requested deliverable file not found.' });
          return;
        }
        targetUrl = matched.sourceUrl;
        targetName = matched.name;
      } else if (wantsDirect && decision.resolvedDirectUrl && isSafePublicHttpsDownloadUrl(decision.resolvedDirectUrl)) {
        targetUrl = decision.resolvedDirectUrl;
        targetName = `${decision.briefId}-final-files`;
      } else {
        res.status(400).json({ error: 'Specify a valid fileId or direct=1.' });
        return;
      }

      const upstream = await fetchImpl(targetUrl, { redirect: 'manual' });
      if (upstream.status >= 300 && upstream.status < 400) {
        const location = upstream.headers.get('location') || '';
        if (!isSafePublicHttpsDownloadUrl(location)) {
          res.status(403).json({ error: 'Unsafe download redirect blocked.' });
          return;
        }
        res.json({ verifiedUrl: location, fileName: targetName });
        return;
      }

      if (!upstream.ok) {
        res.status(502).json({ error: `Deliverable upstream returned ${upstream.status}.` });
        return;
      }

      const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
      const safeDownloadName = targetName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 180) || 'deliverable';
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'private, no-store, max-age=0');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Disposition', `attachment; filename="${safeDownloadName}"`);

      const arrayBuf = await upstream.arrayBuffer();
      res.send(Buffer.from(arrayBuf));
    } catch (err) {
      console.error('Verified final file download error:', err);
      res.status(502).json({ error: 'Unable to retrieve verified final deliverable.' });
    }
  });

  return app;
}

async function startServer(): Promise<void> {
  const app = createApp();
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'mpa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

const isMainEntry =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isMainEntry) {
  void startServer();
}
