import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import { Router } from 'express';
import { type AuthedRequest, requireAuth } from '../auth.ts';
import type { AppContext } from '../context.ts';
import { HttpError } from '../http.ts';
import { rateLimit } from '../services/guards.ts';

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/**
 * Issues short-lived Vercel Blob client tokens so the browser uploads images
 * straight to Blob storage (function bodies are capped at 4.5 MB).
 * Creators upload article images; any signed-in user can upload an avatar.
 */
export function createUploadsRouter(ctx: AppContext): Router {
  const router = Router();

  router.post('/uploads/image', requireAuth, async (req: AuthedRequest, res) => {
    if (!ctx.config.blobToken) {
      throw new HttpError(503, 'Image uploads are not configured yet. Paste an image URL instead.');
    }
    const user = req.authUser!;
    const body = req.body as HandleUploadBody;
    if (body?.type !== 'blob.generate-client-token') {
      throw new HttpError(400, 'Unsupported upload request.');
    }
    await rateLimit(ctx.db, `upload:${user.id}`, 40, 60 * 60);

    const result = await handleUpload({
      token: ctx.config.blobToken,
      request: req,
      body,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        const kind = clientPayload === 'avatar' ? 'avatars' : 'articles';
        if (kind === 'articles' && !['creator', 'publisher', 'admin'].includes(user.role)) {
          throw new HttpError(403, 'Only creator accounts can upload article images.');
        }
        // Keep every upload inside the user's own folder.
        const expectedPrefix = `${kind}/${user.id}/`;
        if (!pathname.startsWith(expectedPrefix) || pathname.includes('..')) {
          throw new HttpError(400, `Uploads must go under ${expectedPrefix}`);
        }
        return {
          allowedContentTypes: IMAGE_TYPES,
          maximumSizeInBytes: MAX_IMAGE_BYTES,
          addRandomSuffix: true,
          cacheControlMaxAge: 60 * 60 * 24 * 365,
          validUntil: Date.now() + 10 * 60 * 1000,
        };
      },
    });
    res.json(result);
  });

  return router;
}
