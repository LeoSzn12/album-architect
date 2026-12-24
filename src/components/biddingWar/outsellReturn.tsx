import Link from 'next/link';

/** The way back to the front page from the other games. */
export function OutsellReturn({ className = '' }: { className?: string }) {
  return (
    <Link href="/" prefetch={false} className={`flex min-h-11 items-center gap-1.5 rounded-full border border-amber-300/40 px-4 text-sm font-black text-amber-300 ${className}`}>
      <span aria-hidden="true">🏆</span> Outsell
    </Link>
  );
}
