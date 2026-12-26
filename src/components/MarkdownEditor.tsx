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
    <div className="rounded-lg border border-[#D6CEBE] dark:border-[#24365A] bg-white dark:bg-[#091326] overflow-hidden">
      <div className="flex flex-wrap items-center gap-1 border-b border-[#E5E0D5] dark:border-[#1E2E4A] px-2 py-1.5 bg-[#FAF8F3] dark:bg-[#0E192E]">
        <div className="flex rounded-md border border-[#D6CEBE] dark:border-[#24365A] overflow-hidden mr-2">
          {(['write', 'preview'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              aria-pressed={mode === m}
              className={`px-2.5 py-1 text-xs font-semibold capitalize cursor-pointer ${mode === m ? 'bg-[#0B1933] text-[#F5E6B8] dark:bg-[#D4AF37] dark:text-[#0B1933]' : ''}`}
            >
              {m}
            </button>
          ))}
        </div>
        {mode === 'write' &&
          tools.map((t) => (
            <button key={t.label} type="button" title={t.label} aria-label={t.label} onClick={t.run} className="p-1.5 rounded hover:bg-[#F1ECE1] dark:hover:bg-[#13223D] cursor-pointer">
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
          className="w-full px-3 py-2.5 text-sm font-mono leading-relaxed bg-transparent focus:outline-none resize-y"
        />
      ) : (
        <div className="px-4 py-2 min-h-[12rem]">{value.trim() ? <Markdown>{value}</Markdown> : <p className="py-6 text-sm text-[#9CA3AF]">Nothing to preview yet.</p>}</div>
      )}
      <div className="px-3 py-1.5 text-[11px] text-[#6B7280] dark:text-[#94A3B8] border-t border-[#E5E0D5] dark:border-[#1E2E4A]">
        Markdown: **bold**, _italic_, ## heading, &gt; quote, - list, [link](https://…)
      </div>
    </div>
  );
}
