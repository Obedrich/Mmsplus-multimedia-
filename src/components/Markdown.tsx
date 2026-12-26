import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';

/**
 * Renders article Markdown. Raw HTML is not allowed (react-markdown escapes it),
 * and link/image URLs pass through react-markdown's safe URL filter.
 */
const components: Components = {
  h1: ({ children }) => <h2 className="mt-8 mb-3 text-2xl font-bold text-[#0B1933] dark:text-[#F8FAFC]">{children}</h2>,
  h2: ({ children }) => <h2 className="mt-8 mb-3 text-xl font-bold text-[#0B1933] dark:text-[#F8FAFC]">{children}</h2>,
  h3: ({ children }) => <h3 className="mt-6 mb-2 text-lg font-bold text-[#0B1933] dark:text-[#F8FAFC]">{children}</h3>,
  p: ({ children }) => <p className="my-4 leading-relaxed">{children}</p>,
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noopener noreferrer nofollow" className="text-[#0F766E] dark:text-[#2DD4BF] underline underline-offset-2">
      {children}
    </a>
  ),
  ul: ({ children }) => <ul className="my-4 ml-5 list-disc space-y-1.5">{children}</ul>,
  ol: ({ children }) => <ol className="my-4 ml-5 list-decimal space-y-1.5">{children}</ol>,
  blockquote: ({ children }) => (
    <blockquote className="my-5 border-l-4 border-[#D4AF37] pl-4 italic text-[#374151] dark:text-[#CBD5E1]">{children}</blockquote>
  ),
  code: ({ children }) => <code className="rounded bg-[#F1ECE1] dark:bg-[#13223D] px-1 py-0.5 font-mono text-[0.9em]">{children}</code>,
  pre: ({ children }) => <pre className="my-4 overflow-x-auto rounded-lg bg-[#0B1933] p-4 text-sm text-[#E2E8F0]">{children}</pre>,
  img: ({ src, alt }) => (
    <img src={typeof src === 'string' ? src : undefined} alt={alt ?? ''} loading="lazy" className="my-5 w-full rounded-lg border border-[#E5E0D5] dark:border-[#1E2E4A]" />
  ),
  hr: () => <hr className="my-8 border-[#E5E0D5] dark:border-[#1E2E4A]" />,
  table: ({ children }) => (
    <div className="my-5 overflow-x-auto">
      <table className="w-full text-sm border-collapse [&_th]:border [&_td]:border [&_th]:px-3 [&_td]:px-3 [&_th]:py-1.5 [&_td]:py-1.5 [&_th]:bg-[#FAF8F3] dark:[&_th]:bg-[#13223D] [&_th]:border-[#E5E0D5] [&_td]:border-[#E5E0D5] dark:[&_th]:border-[#1E2E4A] dark:[&_td]:border-[#1E2E4A]">
        {children}
      </table>
    </div>
  ),
};

export function Markdown({ children, className = '' }: { children: string; className?: string }) {
  return (
    <div className={`text-[1.02rem] text-[#1F2937] dark:text-[#E2E8F0] ${className}`}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {children}
      </ReactMarkdown>
    </div>
  );
}
