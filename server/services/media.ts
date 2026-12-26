import crypto from 'node:crypto';
import { issueSignedToken, presignUrl } from '@vercel/blob';
import type { AppContext } from '../context.ts';
import type { Queryable } from '../db/index.ts';

/**
 * Premium media delivery. The page never carries a storage URL for paid media:
 * it gets a short-lived link to /api/media/:id that is signed for one viewer.
 * The media route checks the signature and entitlement, then redirects to a
 * presigned Blob URL (private store) or the stored URL.
 */
export interface MediaAssetRow {
  id: string;
  owner_id: string;
  kind: 'image' | 'video' | 'document' | 'captions';
  access: 'public' | 'private';
  url: string;
  pathname: string;
  content_type: string;
  size_bytes: number | string;
  original_name: string;
  duration_seconds: number | null;
  processing_status: 'processing' | 'ready' | 'failed';
  moderation_status: 'pending' | 'approved' | 'removed';
  created_at: string;
}

const LINK_TTL_SECONDS = 60 * 30;

function signature(secret: string, assetId: string, viewer: string, exp: number): string {
  return crypto.createHmac('sha256', secret).update(`media:${assetId}:${viewer}:${exp}`).digest('base64url');
}

/** A link to one asset for one viewer (`anon` for free content), valid for 30 minutes. */
export function signedMediaPath(ctx: AppContext, assetId: string, viewerId: string | null, ttlSeconds = LINK_TTL_SECONDS): string {
  const viewer = viewerId ?? 'anon';
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  return `/api/media/${encodeURIComponent(assetId)}?v=${encodeURIComponent(viewer)}&exp=${exp}&sig=${signature(ctx.config.sessionSecret, assetId, viewer, exp)}`;
}

export function verifyMediaSignature(ctx: AppContext, assetId: string, viewer: string, exp: number, sig: string): boolean {
  if (!Number.isFinite(exp) || exp < Date.now() / 1000) return false;
  const expected = Buffer.from(signature(ctx.config.sessionSecret, assetId, viewer, exp));
  const given = Buffer.from(sig);
  return expected.length === given.length && crypto.timingSafeEqual(expected, given);
}

/**
 * How the private store is reached: with a read-write token, or (the way Vercel now connects
 * stores) with its store id and the deployment's OIDC token. Null when there is no private store.
 */
export function privateStoreMode(ctx: AppContext): 'token' | 'oidc' | null {
  if (ctx.config.blobPrivateToken) return 'token';
  if (ctx.config.blobPrivateStoreId) return 'oidc';
  return null;
}

/** Credentials for @vercel/blob calls against the private store. */
export function privateStoreAuth(ctx: AppContext, oidcToken?: string): { token: string } | { storeId: string; oidcToken?: string } {
  if (ctx.config.blobPrivateToken) return { token: ctx.config.blobPrivateToken };
  if (!ctx.config.blobPrivateStoreId) throw new Error('No private Blob store is configured.');
  return oidcToken ? { storeId: ctx.config.blobPrivateStoreId, oidcToken } : { storeId: ctx.config.blobPrivateStoreId };
}

/** Where to send the browser for an asset: a presigned private-store URL, or the stored public URL. */
export async function deliveryUrl(ctx: AppContext, asset: MediaAssetRow, oidcToken?: string): Promise<string> {
  if (asset.access === 'private' && privateStoreMode(ctx)) {
    const validUntil = Date.now() + 10 * 60 * 1000;
    const signed = await issueSignedToken({ ...privateStoreAuth(ctx, oidcToken), pathname: asset.pathname, operations: ['get'], validUntil });
    const { presignedUrl } = await presignUrl(signed, { operation: 'get', pathname: asset.pathname, access: 'private', validUntil });
    return presignedUrl;
  }
  return asset.url;
}

export async function loadAsset(q: Queryable, id: string | null | undefined): Promise<MediaAssetRow | undefined> {
  if (!id) return undefined;
  return q.one<MediaAssetRow>('SELECT * FROM media_assets WHERE id = $1', [id]);
}
