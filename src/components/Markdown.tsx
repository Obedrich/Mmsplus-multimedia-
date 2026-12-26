import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';

/**
 * Renders article Markdown. Raw HTML is not allowed (react-markdown escapes it),
 * and link/image URLs pass through react-markdown's safe URL filter.
 */
const components: Components = {
  h1: ({ children }) => <h2 className="font-sans mt-12 mb-4 text-[1.35em] font-semibold tracking-[-0.01em] text-ink leading-snug">{children}</h2>,
  h2: ({ children }) => <h2 className="font-sans mt-12 mb-4 text-[1.2em] font-semibold tracking-[-0.01em] text-ink leading-snug">{children}</h2>,
  h3: ({ children }) => <h3 className="font-sans mt-9 mb-3 text-[1.05em] font-semibold text-ink leading-snug">{children}</h3>,
  p: ({ children }) => <p className="my-[1.1em] text-pretty">{children}</p>,
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noopener noreferrer nofollow" className="text-ink underline decoration-brass decoration-[1.5px] underline-offset-[3px] hover:decoration-2">
      {children}
    </a>
  ),
  strong: ({ children }) => <strong className="font-semibold text-ink">{children}</strong>,
  ul: ({ children }) => <ul className="my-[1.1em] pl-6 list-disc marker:text-brass space-y-2">{children}</ul>,
  ol: ({ children }) => <ol className="my-[1.1em] pl-6 list-decimal marker:text-brass-ink marker:font-sans marker:text-[0.85em] space-y-2">{children}</ol>,
  blockquote: ({ children }) => (
    <blockquote className="my-9 border-l-[3px] border-brass pl-6 text-[1.18em] leading-[1.5] italic text-ink-2 [&_p]:my-2">{children}</blockquote>
  ),
  code: ({ children }) => <code className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[0.82em]">{children}</code>,
  pre: ({ children }) => <pre className="my-6 overflow-x-auto rounded-lg bg-midnight p-5 text-[0.8em] leading-relaxed text-paper [&_code]:bg-transparent [&_code]:p-0">{children}</pre>,
  img: ({ src, alt }) => (
    <span className="block my-8">
      <img src={typeof src === 'string' ? src : undefined} alt={alt ?? ''} loading="lazy" className="w-full rounded-lg border border-line" />
      {alt && <span className="block mt-2.5 font-sans text-[13px] leading-snug text-ink-3">{alt}</span>}
    </span>
  ),
  hr: () => <hr className="my-12 mx-auto w-24 border-0 border-t-2 border-brass/60" />,
  table: ({ children }) => (
    <div className="my-8 overflow-x-auto rounded-lg border border-line">
      <table className="w-full font-sans text-[14px] border-collapse [&_th]:text-left [&_th]:font-semibold [&_th]:bg-surface-2 [&_th]:px-3.5 [&_th]:py-2.5 [&_td]:px-3.5 [&_td]:py-2.5 [&_td]:border-t [&_td]:border-line [&_td]:tabular-nums">
        {children}
      </table>
    </div>
  ),
};

export function Markdown({ children, className = '', dropCap = false }: { children: string; className?: string; dropCap?: boolean }) {
  return (
    <div className={`reading ${dropCap ? 'dropcap' : ''} ${className}`}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {children}
      </ReactMarkdown>
    </div>
  );
}
