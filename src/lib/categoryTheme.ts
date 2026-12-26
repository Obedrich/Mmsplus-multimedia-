import type { ArticleCategory } from '../types/mms.ts';

/** Per-section colours. They match the palettes used by the generated cover art. */
export interface CategoryTheme {
  /** Short display name used in labels and filters. */
  short: string;
  /** One-line description of the section. */
  blurb: string;
  text: string;
  dot: string;
  bar: string;
  softBg: string;
  border: string;
}

export const CATEGORY_THEMES: Record<ArticleCategory, CategoryTheme> = {
  'Single story': {
    short: 'Single story',
    blurb: 'Focused reporting on one development, company or deal.',
    text: 'text-[#9A3B22] dark:text-[#EE9C80]',
    dot: 'bg-[#B5482A] dark:bg-[#EE9C80]',
    bar: 'bg-[#B5482A]',
    softBg: 'bg-[#F7E6DF] dark:bg-[#B5482A]/15',
    border: 'border-[#E8C3B4] dark:border-[#B5482A]/40',
  },
  'Research/business intelligence': {
    short: 'Research & intelligence',
    blurb: 'Data-led analysis of markets, routes, rates and regulation.',
    text: 'text-[#1D5D8C] dark:text-[#86C2EA]',
    dot: 'bg-[#1D5D8C] dark:bg-[#86C2EA]',
    bar: 'bg-[#1D5D8C]',
    softBg: 'bg-[#E1ECF5] dark:bg-[#1D5D8C]/20',
    border: 'border-[#BCD3E6] dark:border-[#1D5D8C]/45',
  },
  'Special reports': {
    short: 'Special reports',
    blurb: 'In-depth dossiers on the issues reshaping trade.',
    text: 'text-[#86650F] dark:text-[#E5C76B]',
    dot: 'bg-[#B08A2E] dark:bg-[#E5C76B]',
    bar: 'bg-[#B08A2E]',
    softBg: 'bg-[#F5ECD2] dark:bg-[#B08A2E]/15',
    border: 'border-[#E4D3A3] dark:border-[#B08A2E]/40',
  },
  Opinions: {
    short: 'Opinion',
    blurb: 'Arguments from operators, economists and policy voices.',
    text: 'text-[#7A3A6E] dark:text-[#DDA3CF]',
    dot: 'bg-[#7A3A6E] dark:bg-[#DDA3CF]',
    bar: 'bg-[#7A3A6E]',
    softBg: 'bg-[#F1E3EE] dark:bg-[#7A3A6E]/20',
    border: 'border-[#DDBFD6] dark:border-[#7A3A6E]/45',
  },
  'Conference papers': {
    short: 'Conference papers',
    blurb: 'Papers and proceedings from industry conferences.',
    text: 'text-[#2F6B4F] dark:text-[#93D0AE]',
    dot: 'bg-[#2F6B4F] dark:bg-[#93D0AE]',
    bar: 'bg-[#2F6B4F]',
    softBg: 'bg-[#E0EEE6] dark:bg-[#2F6B4F]/20',
    border: 'border-[#BDD8C9] dark:border-[#2F6B4F]/45',
  },
};

const FALLBACK: CategoryTheme = {
  short: 'Story',
  blurb: '',
  text: 'text-brass-ink',
  dot: 'bg-brass',
  bar: 'bg-brass',
  softBg: 'bg-brass-soft',
  border: 'border-brass/40',
};

export function getCategoryTheme(category: ArticleCategory): CategoryTheme {
  return CATEGORY_THEMES[category] ?? FALLBACK;
}
