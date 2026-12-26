import { useEffect } from 'react';

const SITE = 'MMS PLUS';
const DEFAULT = 'MMS PLUS — Read. Engage. Monetize';

/** Sets the browser tab title; null restores the site default. */
export function useDocumentTitle(title: string | null | undefined) {
  useEffect(() => {
    document.title = title ? `${title} — ${SITE}` : DEFAULT;
  }, [title]);
}
