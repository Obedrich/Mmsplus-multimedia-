/**
 * The MMS PLUS logo, cut from the official artwork (gold on navy) with the navy
 * removed. The gold is made for dark grounds: place these on midnight, or on a
 * midnight tile in light layouts. Files live in public/brand.
 */

/** The mark on its own: the M with the open book. Decorative unless alt is given. */
export function BrandMark({ className = 'h-10 w-auto', alt = '' }: { className?: string; alt?: string }) {
  return <img src="/brand/mark.webp" width={248} height={281} alt={alt} aria-hidden={alt ? undefined : true} draggable={false} className={`select-none ${className}`} />;
}

/** The full stacked logo: mark, MMSPLUS lettering and the tagline. */
export function BrandLogo({ className = 'w-48 h-auto' }: { className?: string }) {
  return (
    <img src="/brand/logo.webp" width={500} height={395} alt="MMS PLUS. Read. Engage. Monetize." draggable={false} className={`select-none ${className}`} />
  );
}

/**
 * Horizontal arrangement of the same pieces for bars and headers: the mark beside
 * the MMSPLUS lettering, with the tagline underneath when there is room.
 */
export function BrandLockup({ tagline = false, className = '' }: { tagline?: boolean; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 sm:gap-3 ${className}`}>
      <BrandMark className="h-9 sm:h-[42px] w-auto shrink-0" />
      <span className="flex flex-col items-center gap-[5px]">
        <img src="/brand/lettering.webp" width={498} height={63} alt="MMS PLUS" draggable={false} className="select-none h-[14px] sm:h-[17px] w-auto" />
        {tagline && (
          <img src="/brand/tagline.webp" width={478} height={24} alt="" aria-hidden="true" draggable={false} className="select-none h-[6px] sm:h-[7px] w-auto" />
        )}
      </span>
    </span>
  );
}
