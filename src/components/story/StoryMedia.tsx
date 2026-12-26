import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, FileText, Lock, Play } from 'lucide-react';
import { api } from '../../lib/api.ts';
import type { ArticleDetail, GalleryItem } from '../../types/mms.ts';
import { formatBytes, formatDuration } from '../MediaUpload.tsx';

/**
 * The video for a video story. Readers with access get the player (a signed,
 * short-lived file link, or the privacy-enhanced YouTube/Vimeo player); everyone
 * else sees the poster with a lock. Uploaded video reports starts and
 * 10-second qualified views for the creator's analytics.
 */
export function StoryVideo({ article, onLockedClick }: { article: ArticleDetail; onLockedClick: () => void }) {
  const v = article.video!;
  const ref = useRef<HTMLVideoElement>(null);
  const sent = useRef({ start: false, qualified: false, max: 0 });
  const poster = v.thumbnailUrl ?? article.coverImageUrl ?? undefined;

  useEffect(() => {
    sent.current = { start: false, qualified: false, max: 0 };
  }, [article.id]);

  const onPlay = () => {
    if (sent.current.start) return;
    sent.current.start = true;
    api.track({ kind: 'video_start', articleId: article.id });
  };
  const onTime = () => {
    const el = ref.current;
    if (!el) return;
    const t = Math.floor(el.currentTime);
    if (t > sent.current.max) sent.current.max = t;
    // A view counts after 10 seconds of watching (or the whole clip, if shorter).
    const threshold = Math.min(10, Math.max(1, Math.floor((el.duration || 10) * 0.9)));
    if (!sent.current.qualified && t >= threshold) {
      sent.current.qualified = true;
      api.track({ kind: 'video_qualified', articleId: article.id, watchSeconds: t });
    }
  };
  const onPause = () => {
    if (sent.current.qualified) api.track({ kind: 'video_qualified', articleId: article.id, watchSeconds: sent.current.max });
  };

  const open = Boolean(v.playUrl || v.embedUrl);
  return (
    <figure className="max-w-[1080px] mx-auto px-5 sm:px-8 mt-10">
      <div className="relative overflow-hidden rounded-xl ring-1 ring-line bg-midnight aspect-video">
        {v.playUrl ? (
          <video
            ref={ref}
            className="w-full h-full bg-black"
            controls
            playsInline
            preload="metadata"
            poster={poster}
            controlsList="nodownload"
            onPlay={onPlay}
            onTimeUpdate={onTime}
            onPause={onPause}
            onEnded={onPause}
          >
            <source src={v.playUrl} />
            {v.captionsUrl && <track kind="captions" src={v.captionsUrl} srcLang="en" label="English" default />}
            Your browser cannot play this video.
          </video>
        ) : v.embedUrl ? (
          <iframe
            src={v.embedUrl}
            title={article.title}
            className="w-full h-full"
            allow="encrypted-media; picture-in-picture; fullscreen"
            referrerPolicy="strict-origin-when-cross-origin"
            loading="lazy"
            onLoad={onPlay}
          />
        ) : (
          <button type="button" onClick={onLockedClick} className="group absolute inset-0 w-full h-full cursor-pointer" aria-label="Unlock to watch">
            {poster && <img src={poster} alt="" className="absolute inset-0 w-full h-full object-cover opacity-70" />}
            <span className="absolute inset-0 bg-gradient-to-t from-midnight/90 via-midnight/30 to-transparent" />
            <span className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-paper">
              <span className="w-16 h-16 rounded-full bg-gold text-midnight flex items-center justify-center shadow-lg group-hover:scale-105 transition-transform">
                <Lock className="w-6 h-6" />
              </span>
              <span className="text-[15px] font-medium">Unlock to watch{v.durationSeconds ? ` · ${formatDuration(v.durationSeconds)}` : ''}</span>
            </span>
          </button>
        )}
      </div>
      {open && v.durationSeconds && (
        <figcaption className="mt-2.5 flex items-center gap-2 text-[13px] text-ink-3">
          <Play className="w-3.5 h-3.5" /> {formatDuration(v.durationSeconds)}
          {v.captionsUrl && ' · captions available'}
        </figcaption>
      )}
    </figure>
  );
}

/** A photo story: a large stage with thumbnails. Locked readers see the first photo and a count. */
export function StoryGallery({ article, onLockedClick }: { article: ArticleDetail; onLockedClick: () => void }) {
  const [i, setI] = useState(0);
  const items: GalleryItem[] = article.gallery;
  const hidden = article.galleryTotal - items.length;
  useEffect(() => setI(0), [article.id]);
  if (!items.length) return null;
  const cur = items[Math.min(i, items.length - 1)];
  const go = (d: number) => setI((x) => (x + d + items.length) % items.length);
  return (
    <figure className="max-w-[1080px] mx-auto px-5 sm:px-8 mt-10" aria-roledescription="gallery" aria-label={`${article.galleryTotal} photos`}>
      <div
        className="relative overflow-hidden rounded-xl ring-1 ring-line bg-surface-2"
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') go(1);
          if (e.key === 'ArrowLeft') go(-1);
        }}
      >
        <img src={cur.url} alt={cur.alt} className="w-full aspect-[16/10] object-cover" />
        {items.length > 1 && (
          <>
            <button type="button" onClick={() => go(-1)} aria-label="Previous photo" className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-midnight/70 text-paper flex items-center justify-center hover:bg-midnight cursor-pointer">
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button type="button" onClick={() => go(1)} aria-label="Next photo" className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-midnight/70 text-paper flex items-center justify-center hover:bg-midnight cursor-pointer">
              <ChevronRight className="w-5 h-5" />
            </button>
          </>
        )}
        <span className="absolute top-3 right-3 rounded-full bg-midnight/75 px-2.5 py-1 font-mono text-[11.5px] text-paper">
          {i + 1} / {article.galleryTotal}
        </span>
        {hidden > 0 && (
          <button
            type="button"
            onClick={onLockedClick}
            className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-2 bg-gradient-to-t from-midnight via-midnight/80 to-transparent pt-16 pb-5 text-paper text-[14.5px] font-medium cursor-pointer"
          >
            <Lock className="w-4 h-4 text-gold" /> {hidden} more {hidden === 1 ? 'photo' : 'photos'} when you unlock this story
          </button>
        )}
      </div>
      {cur.caption && <figcaption className="mt-2.5 text-[13.5px] text-ink-3 leading-relaxed">{cur.caption}</figcaption>}
      {items.length > 1 && (
        <div className="mt-3 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Photos">
          {items.map((g, j) => (
            <button
              key={`${g.url}-${j}`}
              type="button"
              role="tab"
              aria-selected={j === i}
              aria-label={`Photo ${j + 1}: ${g.alt}`}
              onClick={() => setI(j)}
              className={`shrink-0 rounded-md overflow-hidden ring-2 transition cursor-pointer ${j === i ? 'ring-brass' : 'ring-transparent opacity-70 hover:opacity-100'}`}
            >
              <img src={g.url} alt="" className="w-20 h-14 object-cover" />
            </button>
          ))}
        </div>
      )}
    </figure>
  );
}

export function StoryAttachment({ article, onLockedClick }: { article: ArticleDetail; onLockedClick: () => void }) {
  const a = article.attachment!;
  return (
    <div className="mt-10 flex flex-wrap items-center gap-4 rounded-xl border border-line bg-surface p-5">
      <span className="w-12 h-14 rounded-md bg-midnight text-gold flex items-center justify-center shrink-0" aria-hidden="true">
        <FileText className="w-6 h-6" />
      </span>
      <div className="flex-1 min-w-0">
        <div className="eyebrow text-ink-3">Full report</div>
        <div className="mt-1 font-medium text-ink truncate">{a.name}</div>
        <div className="text-xs text-ink-3">
          PDF · {formatBytes(a.sizeBytes)}
          {a.downloadUrl ? ' · link valid for 30 minutes' : ''}
        </div>
      </div>
      {a.downloadUrl ? (
        <a href={a.downloadUrl} className="inline-flex items-center gap-2 rounded-md bg-ink text-canvas px-4 py-2 text-sm font-medium hover:opacity-90" rel="nofollow">
          <Download className="w-4 h-4" /> Download
        </a>
      ) : (
        <button type="button" onClick={onLockedClick} className="inline-flex items-center gap-2 rounded-md border border-line px-4 py-2 text-sm font-medium text-ink-2 hover:text-ink cursor-pointer">
          <Lock className="w-4 h-4" /> Unlock to download
        </button>
      )}
    </div>
  );
}
