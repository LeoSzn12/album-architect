'use client';

import { useEffect } from 'react';
import { CrashScreen } from '@/components/CrashScreen';

export default function ErrorPage({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => { console.error(error); }, [error]);
  return <CrashScreen onRetry={() => window.location.reload()} />;
}
