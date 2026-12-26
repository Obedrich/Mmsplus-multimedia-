/**
 * Response headers applied to every page and API response. The Vercel build
 * writes the same set into the static route config, so CDN-served files get them too.
 */
export function securityHeaders(opts: { https: boolean; dev?: boolean }): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Frame-Options': 'DENY',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
  };
  if (opts.https) headers['Strict-Transport-Security'] = 'max-age=63072000; includeSubDomains';
  // Vite's dev server injects inline scripts, so the policy only applies to built pages.
  if (!opts.dev) {
    headers['Content-Security-Policy'] = [
      "default-src 'self'",
      "script-src 'self'",
      // Fonts are self-hosted (bundled from @fontsource).
      "style-src 'self' 'unsafe-inline'",
      "font-src 'self'",
      // Cover images may be pasted links from any https site.
      "img-src 'self' data: blob: https:",
      // Image uploads go straight from the browser to Vercel Blob.
      "connect-src 'self' https://vercel.com https://*.blob.vercel-storage.com",
      // Videos, report files and captions stream from Blob; linked videos embed from YouTube or Vimeo.
      "media-src 'self' blob: https://*.blob.vercel-storage.com",
      "frame-src https://www.youtube-nocookie.com https://player.vimeo.com",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "object-src 'none'",
    ].join('; ');
  }
  return headers;
}
