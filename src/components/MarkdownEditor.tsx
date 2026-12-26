import { useRef, useState } from 'react';
import { Bold, Heading2, Italic, Link2, List, ListOrdered, Quote } from 'lucide-react';
import { ImageUploadButton } from './ImageUpload.tsx';
import { Markdown } from './Markdown.tsx';

/**
 * Markdown textarea with a small formatting toolbar, image upload and live preview.
 * Markdown keeps stored articles safe: no raw HTML ever reaches readers.
 */
export function MarkdownEditor({
  id,
  value,
  onChange,
  rows = 14,
  placeholder,
  allowImages = true,
}: {
  id?: string;
  value: string;
  onChange: (v: string) => void;
  rows?: number;
  placeholder?: string;
  allowImages?: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [mode, setMode] = useState<'write' | 'preview'>('write');

  const wrap = (before: string, after = before, placeholderText = 'text') => {
    const el = ref.current;
    if (!el) return;
    const { selectionStart: s, selectionEnd: e } = el;
    const selected = value.slice(s, e) || placeholderText;
    const next = value.slice(0, s) + before + selected + after + value.slice(e);
    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(s + before.length, s + before.length + selected.length);
    });
  };

  const linePrefix = (prefix: string) => {
    const el = ref.current;
    if (!el) return;
    const start = value.lastIndexOf('\n', el.selectionStart - 1) + 1;
    onChange(value.slice(0, start) + prefix + value.slice(start));
    requestAnimationFrame(() => el.focus());
  };

  const insert = (text: string) => {
    const el = ref.current;
    const at = el ? el.selectionStart : value.length;
    onChange(value.slice(0, at) + text + value.slice(at));
  };

  const tools = [
    { label: 'Bold', icon: Bold, run: () => wrap('**') },
    { label: 'Italic', icon: Italic, run: () => wrap('_') },
    { label: 'Heading', icon: Heading2, run: () => linePrefix('## ') },
    { label: 'Quote', icon: Quote, run: () => linePrefix('> ') },
    { label: 'Bulleted list', icon: List, run: () => linePrefix('- ') },
    { label: 'Numbered list', icon: ListOrdered, run: () => linePrefix('1. ') },
    { label: 'Link', icon: Link2, run: () => wrap('[', '](https://)', 'link text') },
  ];

  return (
    <div className="rounded-lg border border-line-2 bg-surface overflow-hidden transition-[border-color,box-shadow] focus-within:border-ink-3 focus-within:ring-4 focus-within:ring-ink/5 dark:focus-within:border-brass/60 dark:focus-within:ring-brass/10">
      <div className="flex flex-wrap items-center gap-0.5 border-b border-line px-2 py-1.5 bg-surface-2/50">
        <div className="flex rounded-md bg-surface-2 p-0.5 mr-2" role="group" aria-label="Editor mode">
          {(['write', 'preview'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              aria-pressed={mode === m}
              className={`px-2.5 py-1 rounded text-xs font-semibold capitalize cursor-pointer transition-colors ${mode === m ? 'bg-surface text-ink shadow-sm' : 'text-ink-3 hover:text-ink'}`}
            >
              {m}
            </button>
          ))}
        </div>
        {mode === 'write' &&
          tools.map((t) => (
            <button
              key={t.label}
              type="button"
              title={t.label}
              aria-label={t.label}
              onClick={t.run}
              className="inline-flex items-center justify-center w-8 h-8 rounded-md text-ink-3 hover:text-ink hover:bg-surface-2 cursor-pointer"
            >
              <t.icon className="w-4 h-4" />
            </button>
          ))}
        {mode === 'write' && allowImages && (
          <span className="ml-auto">
            <ImageUploadButton kind="article" label="Image" onUploaded={(url, alt) => insert(`\n\n![${alt}](${url})\n\n`)} />
          </span>
        )}
      </div>
      {mode === 'write' ? (
        <textarea
          id={id}
          ref={ref}
          rows={rows}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="block w-full px-4 py-3.5 font-serif text-[17px] leading-[1.7] text-ink placeholder:text-ink-4 bg-transparent focus:outline-none resize-y"
        />
      ) : (
        <div className="px-5 py-3 min-h-[12rem]">{value.trim() ? <Markdown>{value}</Markdown> : <p className="py-6 text-sm text-ink-4">Nothing to preview yet.</p>}</div>
      )}
      <div className="flex flex-wrap justify-between gap-2 px-3 py-1.5 text-[11px] text-ink-3 border-t border-line font-mono">
        <span>**bold** · _italic_ · ## heading · &gt; quote · - list · [link](https://…)</span>
        <span>{value.trim() ? value.trim().split(/\s+/).length.toLocaleString('en-NG') : 0} words</span>
      </div>
    </div>
  );
}
