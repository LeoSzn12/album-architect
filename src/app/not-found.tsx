import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-[#08080c] p-6 text-center text-white">
      <p className="text-6xl" aria-hidden="true">💿</p>
      <h1 className="text-3xl font-black">This track doesn&apos;t exist</h1>
      <Link href="/" className="flex min-h-14 items-center rounded-full bg-white px-8 text-lg font-black text-black hover:bg-zinc-200">Play First Week</Link>
      <Link href="/artist/" className="flex min-h-11 items-center px-4 text-base font-bold text-zinc-300 hover:text-white">Artist mode</Link>
    </main>
  );
}
