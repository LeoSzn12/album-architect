import type { ReactNode } from 'react';

/** Links to the rest of the site lead nowhere from one packed file, so they show as plain text. */
export default function Link({ children, className }: { children: ReactNode; className?: string; href: string }) {
  return <span className={className}>{children}</span>;
}
