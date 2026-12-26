import { Router } from 'express';
import { z } from 'zod';
import type { MediaAssetDto } from '../../src/types/mms.ts';
import { type AuthedRequest, requireAuth } from '../auth.ts';
import type { AppContext } from '../context.ts';
import type { Queryable } from '../db/index.ts';
import { HttpError, makeId, parse } from '../http.ts';
import { rateLimit } from '../services/guards.ts';
import { deliveryUrl, loadAsset, type MediaAssetRow, verifyMediaSignature } from '../services/media.ts';
import { hasPermission } from '../services/roles.ts';

/** Articles that use an asset, as cover video, captions or report file. */
const USED_IN_SQL = `SELECT id, title, status, author_id, access_type FROM articles
  WHERE attachment_asset_id = $1 OR video->>'assetId' = $1 OR video->>'captionsAssetId' = $1`;

export async function loadAssetDto(q: Queryable, id: string | null | undefined): Promise<MediaAssetDto | null> {
  const a = await loadAsset(q, id);
  if (!a) return null;
  const used = await q.query<{ id: string; title: string; status: MediaAssetDto['usedIn'][number]['status'] }>(USED_IN_SQL, [a.id]);
  return toAssetDto(a, used);
}

function toAssetDto(a: MediaAssetRow, usedIn: MediaAssetDto['usedIn']): MediaAssetDto {
  return {
    id: a.id,
    kind: a.kind,
    access: a.access,
    name: a.original_name,
    contentType: a.content_type,
    sizeBytes: Number(a.size_bytes),
    durationSeconds: a.duration_seconds,
    processingStatus: a.processing_status,
    moderationStatus: a.moderation_status,
    createdAt: a.created_at,
    usedIn: usedIn.map((u) => ({ id: u.id, title: u.title, status: u.status })),
  };
}

/** Media of an approved story is approved with it. */
export async function publishMedia(q: Queryable, articleId: string): Promise<void> {
  await q.query(
    `UPDATE media_assets SET moderation_status = 'approved'
     WHERE moderation_status = 'pending' AND id IN (
       SELECT unnest(ARRAY[attachment_asset_id, video->>'assetId', video->>'captionsAssetId']) FROM articles WHERE id = $1)`,
    [articleId]
  );
}

const KIND_BY_TYPE: Array<[RegExp, MediaAssetRow['kind']]> = [
  [/^video\/(mp4|webm|quicktime)$/, 'video'],
  [/^application\/pdf$/, 'document'],
  [/^text\/vtt$/, 'captions'],
  [/^image\//, 'image'],
];

export function createMediaRouter(ctx: AppContext): Router {
  const router = Router();

  /** Records a file the browser has just uploaded straight to Blob storage. */
  router.post('/media', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    await rateLimit(ctx.db, `media-register:${user.id}`, 60, 60 * 60);
    const body = parse(
      z.object({
        url: z.url().max(1000),
        pathname: z.string().min(3).max(500),
        contentType: z.string().max(100),
        sizeBytes: z.coerce.number().int().min(0).max(10 * 1024 ** 3),
        name: z.string().trim().max(200).default(''),
        access: z.enum(['public', 'private']),
        durationSeconds: z.coerce.number().int().min(0).max(24 * 3600).nullable().optional(),
      }),
      req.body
    );
    const host = new URL(body.url).hostname;
    if (!host.endsWith('.blob.vercel-storage.com')) throw new HttpError(400, 'Only files uploaded to MMS PLUS storage can be added.');
    if (!body.pathname.startsWith(`media/${user.id}/`) || body.pathname.includes('..')) throw new HttpError(403, 'That file belongs to another account.');
    const kind = KIND_BY_TYPE.find(([re]) => re.test(body.contentType))?.[1];
    if (!kind) throw new HttpError(400, 'Unsupported file type.');
    const id = makeId('med');
    await ctx.db.query(
      `INSERT INTO media_assets (id, owner_id, kind, access, url, pathname, content_type, size_bytes, original_name, duration_seconds)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [id, user.id, kind, body.access, body.url, body.pathname, body.contentType, body.sizeBytes, body.name, body.durationSeconds ?? null]
    );
    res.status(201).json({ asset: await loadAssetDto(ctx.db, id) });
  });

  router.get('/creator/media', requireAuth, async (req: AuthedRequest, res) => {
    const rows = await ctx.db.query<MediaAssetRow>('SELECT * FROM media_assets WHERE owner_id = $1 ORDER BY created_at DESC LIMIT 200', [req.authUser!.id]);
    const assets: MediaAssetDto[] = [];
    for (const r of rows) assets.push(toAssetDto(r, await ctx.db.query(USED_IN_SQL, [r.id])));
    res.json({ assets });
  });

  router.delete('/creator/media/:id', requireAuth, async (req: AuthedRequest, res) => {
    const asset = await loadAsset(ctx.db, String(req.params.id));
    if (!asset || asset.owner_id !== req.authUser!.id) throw new HttpError(404, 'File not found.');
    const used = await ctx.db.query(USED_IN_SQL, [asset.id]);
    if (used.length) throw new HttpError(409, 'This file is used in a story. Remove it from the story first.');
    await ctx.db.query('DELETE FROM media_assets WHERE id = $1', [asset.id]);
    res.json({ ok: true });
  });

  /**
   * Premium media. The link is signed for one viewer and expires; entitlement is
   * checked again here, so a refunded or taken-down story stops playing.
   */
  router.get('/media/:id', async (req: AuthedRequest, res) => {
    const id = String(req.params.id);
    const viewer = String(req.query.v ?? '');
    const exp = Number(req.query.exp);
    const sig = String(req.query.sig ?? '');
    if (!verifyMediaSignature(ctx, id, viewer, exp, sig)) throw new HttpError(403, 'This media link has expired. Reload the story.');
    if (viewer !== (req.authUser?.id ?? 'anon')) throw new HttpError(403, 'This media link belongs to another session.');

    const asset = await loadAsset(ctx.db, id);
    if (!asset || asset.moderation_status === 'removed') throw new HttpError(404, 'Media not found.');
    const userId = req.authUser?.id ?? null;
    let allowed = userId === asset.owner_id || hasPermission(req, 'moderation');
    if (!allowed) {
      const articles = await ctx.db.query<{ id: string; status: string; access_type: string }>(USED_IN_SQL, [id]);
      for (const a of articles) {
        if (a.status !== 'published') continue;
        if (a.access_type === 'free') allowed = true;
        else if (userId) {
          allowed = Boolean(
            await ctx.db.one("SELECT 1 FROM article_unlocks WHERE user_id = $1 AND article_id = $2 AND status = 'unlocked'", [userId, a.id])
          );
        }
        if (allowed) break;
      }
    }
    if (!allowed) throw new HttpError(403, 'Unlock the story to open this media.');
    res.setHeader('Cache-Control', 'private, no-store');
    res.redirect(302, await deliveryUrl(ctx, asset, req.header('x-vercel-oidc-token') ?? undefined));
  });

  return router;
}
