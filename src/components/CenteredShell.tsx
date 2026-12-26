import { Link } from 'react-router';
import { BrandLogo } from './brand/Logo.tsx';
import { Card } from './ui.tsx';

/**
 * Centred card on a faint chart grid, for the email, password and payment pages.
 * Pass plain to lay out your own card.
 */
export function CenteredShell({ children, width = 'max-w-[440px]', plain = false }: { children: React.ReactNode; width?: string; plain?: boolean }) {
  return (
    <div className="relative min-h-[calc(100vh-4rem)] flex items-center justify-center px-5 py-16 -mb-16 overflow-hidden">
      <div
        className="absolute inset-0 [background-image:linear-gradient(to_right,var(--line)_1px,transparent_1px),linear-gradient(to_bottom,var(--line)_1px,transparent_1px)] [background-size:48px_48px] [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_70%)] opacity-70"
        aria-hidden="true"
      />
      <div className={`relative w-full ${width}`}>
        <Link
          to="/"
          className="mx-auto mb-6 flex w-fit rounded-2xl bg-midnight px-7 py-5 shadow-[0_24px_50px_-30px_rgb(11_25_51/0.7)]"
          aria-label="MMS PLUS home"
        >
          <BrandLogo className="w-[118px] h-auto" />
        </Link>
        {plain ? children : <Card className="p-7 sm:p-9 shadow-[0_30px_70px_-40px_rgb(11_25_51/0.45)] animate-fade-up">{children}</Card>}
      </div>
    </div>
  );
}
