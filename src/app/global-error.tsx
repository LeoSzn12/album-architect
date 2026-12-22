'use client';

import { CrashScreen } from '@/components/CrashScreen';

export default function GlobalError() {
  return (
    <html lang="en">
      <body style={{ margin: 0 }}>
        <CrashScreen onRetry={() => window.location.reload()} />
      </body>
    </html>
  );
}
