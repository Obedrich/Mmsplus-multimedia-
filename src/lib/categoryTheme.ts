import type { ArticleCategory } from '../types/mms.ts';

export interface CategoryTheme {
  text: string;
  bar: string;
  softBg: string;
  border: string;
}

export const CATEGORY_THEMES: Record<ArticleCategory, CategoryTheme> = {
  'Research/business intelligence': {
    text: 'text-[#0F766E] dark:text-[#2DD4BF]',
    bar: 'bg-[#0D9488] dark:bg-[#14B8A6]',
    softBg: 'bg-[#F0FDFA] dark:bg-[#0D9488]/15',
    border: 'border-[#99F6E4] dark:border-[#14B8A6]/35',
  },
  'Special reports': {
    text: 'text-[#1D4ED8] dark:text-[#60A5FA]',
    bar: 'bg-[#2563EB] dark:bg-[#3B82F6]',
    softBg: 'bg-[#EFF6FF] dark:bg-[#2563EB]/15',
    border: 'border-[#BFDBFE] dark:border-[#3B82F6]/35',
  },
  'Single story': {
    text: 'text-[#B45309] dark:text-[#FBBF24]',
    bar: 'bg-[#D97706] dark:bg-[#F59E0B]',
    softBg: 'bg-[#FFFBEB] dark:bg-[#D97706]/15',
    border: 'border-[#FDE68A] dark:border-[#F59E0B]/35',
  },
  Opinions: {
    text: 'text-[#7E22CE] dark:text-[#C084FC]',
    bar: 'bg-[#9333EA] dark:bg-[#A855F7]',
    softBg: 'bg-[#FAF5FF] dark:bg-[#9333EA]/15',
    border: 'border-[#E9D5FF] dark:border-[#A855F7]/35',
  },
  'Conference papers': {
    text: 'text-[#3730A3] dark:text-[#818CF8]',
    bar: 'bg-[#4F46E5] dark:bg-[#6366F1]',
    softBg: 'bg-[#EEF2FF] dark:bg-[#4F46E5]/15',
    border: 'border-[#C7D2FE] dark:border-[#6366F1]/35',
  },
};

export function getCategoryTheme(category: ArticleCategory): CategoryTheme {
  return (
    CATEGORY_THEMES[category] ?? {
      text: 'text-[#9A6B16] dark:text-[#F5D061]',
      bar: 'bg-[#D4AF37]',
      softBg: 'bg-[#FEF9EC] dark:bg-[#D4AF37]/15',
      border: 'border-[#FDE68A] dark:border-[#D4AF37]/35',
    }
  );
}
