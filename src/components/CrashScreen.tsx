'use client';

import React from 'react';

/** The drafts in progress. Scores, streaks and covers live elsewhere or are repaired on load. */
const DRAFT_KEYS = ['album-architect-draft-v1', 'first-week-artist-draft-v1'];

/** Shown when a page breaks: try again, or drop the saved draft if that's what breaks it. */
export const CrashScreen: React.FC<{ onRetry: () => void }> = ({ onRetry }) => {
  const [tried, setTried] = React.useState(false);
  const startFresh = () => {
    try { for (const key of DRAFT_KEYS) window.localStorage.removeItem(key); } catch { /* storage blocked: nothing saved to clear */ }
    window.location.assign(window.location.pathname);
  };
  return (
    <main style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24, background: '#08080c', color: '#fff', textAlign: 'center', fontFamily: 'system-ui, sans-serif' }}>
      <p aria-hidden="true" style={{ fontSize: 56, margin: 0 }}>💿</p>
      <h1 style={{ fontSize: 28, fontWeight: 900, margin: 0 }}>The record skipped</h1>
      <p style={{ margin: 0, color: '#d4d4d8' }}>{tried ? 'Still stuck? Start fresh clears your saved game on this device.' : 'Something broke. Try again first.'}</p>
      <button type="button" onClick={() => { setTried(true); onRetry(); }} style={{ minHeight: 52, padding: '0 32px', borderRadius: 999, border: 0, background: '#fff', color: '#000', fontSize: 17, fontWeight: 900, cursor: 'pointer' }}>Try again</button>
      <button type="button" onClick={startFresh} style={{ minHeight: 44, padding: '0 20px', borderRadius: 999, border: '1px solid #52525b', background: 'transparent', color: '#fff', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>Start fresh</button>
    </main>
  );
};
