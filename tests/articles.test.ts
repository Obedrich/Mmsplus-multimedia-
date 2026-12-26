import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { startTestServer, type TestServer } from './helpers.ts';

let srv: TestServer;
before(async () => {
  srv = await startTestServer();
});
after(async () => {
  await srv.close();
});

describe('catalog and reading', () => {
  test('lists published stories with search', async () => {
    const all = await srv.client().get('/api/articles');
    assert.equal(all.status, 200);
    assert.equal(all.json.total, 11, 'eight original stories plus the free, photo and video samples');
    const hits = await srv.client().get('/api/articles?q=lekki');
    assert.ok(hits.json.articles.length >= 1);
    assert.ok(hits.json.articles.some((a: { id: string }) => a.id === 'art-lekki-corridor'));
    assert.ok(hits.json.total < 11, 'search narrows the list');
    const photos = await srv.client().get('/api/articles?type=photo');
    assert.deepEqual(photos.json.articles.map((a: { id: string }) => a.id), ['art-photo-lagos-quays']);
    const tagged = await srv.client().get('/api/articles?tag=rail');
    assert.ok(tagged.json.articles.length >= 2 && tagged.json.articles.every((a: { tags: string[] }) => a.tags.includes('rail')));
    const byAuthor = await srv.client().get('/api/articles?author=usr-creator-zainab');
    assert.ok(byAuthor.json.articles.every((a: { authorId: string }) => a.authorId === 'usr-creator-zainab'));
  });

  test('locked articles show only the preview', async () => {
    const res = await srv.client().get('/api/articles/art-aviation-cargo-hubs');
    assert.equal(res.status, 200);
    assert.equal(res.json.article.access, 'locked');
    assert.equal(res.json.article.fullContent, null);
  });

  test('articles open by slug as well as id', async () => {
    const list = await srv.client().get('/api/articles');
    const slug = list.json.articles[0].slug;
    assert.equal((await srv.client().get(`/api/articles/${slug}`)).status, 200);
  });

  test('unlocking charges once; a second unlock is free', async () => {
    const c = srv.client();
    await c.login('reader@mmsplus.ng');
    const before = (await c.get('/api/auth/me')).json.wallet.totalCredits;
    const first = await c.post('/api/articles/art-aviation-cargo-hubs/unlock');
    assert.equal(first.status, 200);
    const charged = before - first.json.wallet.totalCredits;
    assert.ok(charged > 0);
    const second = await c.post('/api/articles/art-aviation-cargo-hubs/unlock');
    assert.equal(second.status, 200);
    assert.equal(second.json.wallet.totalCredits, first.json.wallet.totalCredits);
    const open = await c.get('/api/articles/art-aviation-cargo-hubs');
    assert.equal(open.json.article.access, 'unlocked');
    assert.ok(open.json.article.fullContent.length > 100);
  });

  test('parallel unlock requests only charge once', async () => {
    const c = srv.client();
    await c.login('grace@calabarfreight.ng');
    const before = (await c.get('/api/auth/me')).json.wallet.totalCredits;
    const results = await Promise.all([1, 2, 3, 4].map(() => c.post('/api/articles/art-special-railway-intermodal/unlock')));
    assert.ok(results.every((r) => r.status === 200));
    const afterCredits = (await c.get('/api/auth/me')).json.wallet.totalCredits;
    assert.equal(before - afterCredits, 20);
  });

  test('not enough credits returns 402 with the shortfall', async () => {
    const c = srv.client();
    await c.login('exhausted@mmsplus.ng');
    // Tunde only has his 10 referral welcome credits.
    const res = await c.post('/api/articles/art-conference-port-decarbonization/unlock');
    assert.equal(res.status, 402);
    assert.ok(res.json.shortfallCredits > 0);
    assert.equal(res.json.requiredCredits, 50);
  });
});

describe('refund requests (no more self-service refunds)', () => {
  test('reader asks, admin approves, credits come back and the creator share is reversed', async () => {
    const reader = srv.client();
    await reader.login('reader@mmsplus.ng');
    const art = await reader.get('/api/articles/art-aviation-cargo-hubs');
    assert.equal(art.json.article.canRequestRefund, true);

    assert.equal((await reader.post('/api/articles/art-aviation-cargo-hubs/refund-request', { reason: 'short' })).status, 400);
    const ask = await reader.post('/api/articles/art-aviation-cargo-hubs/refund-request', { reason: 'The full text stopped loading halfway through.' });
    assert.equal(ask.status, 201);
    assert.equal((await reader.post('/api/articles/art-aviation-cargo-hubs/refund-request', { reason: 'Asking again for the same story.' })).status, 409);

    // Access is unchanged until an admin decides.
    const before = (await reader.get('/api/auth/me')).json.wallet.totalCredits;

    const admin = srv.client();
    await admin.login('admin@mmsplus.ng');
    const queue = await admin.get('/api/admin/refund-requests');
    const request = queue.json.requests.find((r: { articleId: string }) => r.articleId === 'art-aviation-cargo-hubs');
    assert.ok(request);
    const approve = await admin.post(`/api/admin/refund-requests/${request.id}/approve`, { note: 'Confirmed rendering bug.' });
    assert.equal(approve.status, 200);
    assert.equal((await reader.get('/api/auth/me')).json.wallet.totalCredits, before + approve.json.restoredCredits);
    assert.equal(srv.email.last('refund_resolved')?.to, 'reader@mmsplus.ng');

    const earning = await srv.db.one<{ status: string }>(
      `SELECT e.status FROM creator_earnings e JOIN article_unlocks u ON u.reading_tx_id = e.reading_tx_id
       WHERE u.user_id = 'usr-reader-active' AND u.article_id = 'art-aviation-cargo-hubs'`
    );
    assert.equal(earning?.status, 'reversed');
    const audit = await srv.db.one('SELECT 1 FROM admin_audit_log WHERE action = $1', ['refund_request.approve']);
    assert.ok(audit);
  });

  test('the old self-refund endpoint is gone', async () => {
    const c = srv.client();
    await c.login('reader@mmsplus.ng');
    const res = await c.post('/api/articles/art-lekki-corridor/restore-on-error', {});
    assert.equal(res.status, 404);
  });
});

describe('bookmarks and comments', () => {
  test('bookmark a story and list bookmarks', async () => {
    const c = srv.client();
    await c.login('nnamdi@enugucapital.ng');
    assert.equal((await c.put('/api/bookmarks/art-lekki-corridor')).status, 200);
    const list = await c.get('/api/bookmarks');
    assert.equal(list.json.articles[0].id, 'art-lekki-corridor');
    assert.equal(list.json.articles[0].isBookmarked, true);
    assert.equal((await c.delete('/api/bookmarks/art-lekki-corridor')).status, 200);
    assert.equal((await c.get('/api/bookmarks')).json.articles.length, 0);
  });

  test('only readers who unlocked can comment; admins can hide comments', async () => {
    const outsider = srv.client();
    await outsider.login('exhausted@mmsplus.ng');
    assert.equal((await outsider.post('/api/articles/art-lekki-corridor/comments', { body: 'First!' })).status, 403);

    const reader = srv.client();
    await reader.login('halima@kanodryport.ng');
    const posted = await reader.post('/api/articles/art-lekki-corridor/comments', { body: 'Very useful breakdown of dwell times.' });
    assert.equal(posted.status, 201);

    const admin = srv.client();
    await admin.login('admin@mmsplus.ng');
    assert.equal((await admin.patch(`/api/admin/comments/${posted.json.comment.id}`, { status: 'hidden' })).status, 200);
    const visible = await srv.client().get('/api/articles/art-lekki-corridor/comments');
    assert.ok(!visible.json.comments.some((x: { id: string }) => x.id === posted.json.comment.id));
  });
});

describe('author pages and SEO', () => {
  test('author profile lists their stories', async () => {
    const res = await srv.client().get('/api/authors/usr-creator-chidi');
    assert.equal(res.status, 200);
    assert.equal(res.json.author.name, 'Chidi Okafor');
    assert.ok(res.json.articles.length >= 5);
  });

  test('shared article links get title and description tags', async () => {
    const list = await srv.client().get('/api/articles');
    const a = list.json.articles[0];
    const page = await srv.client().get(`/articles/${a.slug}`);
    assert.equal(page.status, 200);
    assert.ok(page.text.includes('<meta property="og:title" content="'));
    assert.ok(page.text.includes(`/articles/${a.slug}`));
    assert.ok(page.text.includes('application/ld+json'));
    assert.ok(!page.text.includes(a.fullContent ?? '@@none@@'));
  });

  test('sitemap lists published stories', async () => {
    const res = await srv.client().get('/sitemap.xml');
    assert.equal(res.status, 200);
    assert.ok(res.text.includes('/articles/'));
  });
});
