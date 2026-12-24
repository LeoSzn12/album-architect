import Link from 'next/link';
import type { ReactNode } from 'react';

/** Shared frame for the privacy and terms pages: plain text, readable on a phone. */
export function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <main className="min-h-screen bg-[#08080c] px-5 py-10 text-zinc-200 sm:py-16">
      <article className="mx-auto flex max-w-2xl flex-col gap-6 text-[15px] leading-relaxed [&_h2]:mt-4 [&_h2]:text-lg [&_h2]:font-black [&_h2]:text-white [&_a]:text-rose-300 [&_a]:underline [&_a]:underline-offset-4 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:flex [&_ul]:flex-col [&_ul]:gap-2">
        <Link href="/" className="text-sm font-bold text-zinc-400 no-underline hover:text-white">
          ← Back to First Week
        </Link>
        <header>
          <h1 className="text-3xl font-black text-white">{title}</h1>
          <p className="mt-1 text-sm text-zinc-400">Last updated {updated}</p>
        </header>
        {children}
        <nav aria-label="Legal" className="mt-6 flex gap-4 border-t border-white/[0.08] pt-4 text-sm">
          <Link href="/privacy/">Privacy</Link>
          <Link href="/terms/">Terms</Link>
        </nav>
      </article>
    </main>
  );
}

/** Where people can reach the game's maker. */
export const CONTACT_URL = 'https://github.com/LeoSzn12/album-architect/issues';
export const LEGAL_UPDATED = 'December 23, 2026';
