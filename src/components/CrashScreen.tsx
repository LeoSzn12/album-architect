'use client';

import React from 'react';

const MAIN_SAVE = 'album-architect-draft-v1';
const ARTIST_SAVE = 'first-week-artist-draft-v1';
/** What "Start fresh" keeps: everything but the album being made. */
const KEEP = ['pastDrafts', 'leaderboard', 'dailyStreak', 'lastDailyCompletedDate', 'playerAlias', 'audioEnabled'];

/** Drops the albums in progress. If that was already tried, the whole save goes. */
function clearDrafts() {
  const again = window.sessionStorage.getItem('fw-fresh') === '1';
  window.sessionStorage.setItem('fw-fresh', '1');
  window.localStorage.removeItem(ARTIST_SAVE);
  const raw = window.localStorage.getItem(MAIN_SAVE);
  window.localStorage.removeItem(MAIN_SAVE);
  if (!raw || again) return;
  const saved = JSON.parse(raw) as { state?: Record<string, unknown>; version?: number };
  const state = Object.fromEntries(Object.entries(saved.state ?? {}).filter(([key]) => KEEP.includes(key)));
  window.localStorage.setItem(MAIN_SAVE, JSON.stringify({ ...saved, state }));
}

/** Shown when a page breaks: try again, or drop the saved draft if that's what breaks it. */
export const CrashScreen: React.FC<{ onRetry: () => void }> = ({ onRetry }) => {
  const startFresh = () => {
    try { clearDrafts(); } catch { /* storage blocked or unreadable: the draft is already gone */ }
    window.location.assign(window.location.pathname);
  };
  return (
    <main style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24, background: '#08080c', color: '#fff', textAlign: 'center', fontFamily: 'system-ui, sans-serif' }}>
      <p aria-hidden="true" style={{ fontSize: 56, margin: 0 }}>💿</p>
      <h1 style={{ fontSize: 28, fontWeight: 900, margin: 0 }}>The record skipped</h1>
      <p style={{ margin: 0, color: '#d4d4d8' }}>Try again first. Start fresh drops the album you were making.</p>
      <button type="button" onClick={onRetry} style={{ minHeight: 52, padding: '0 32px', borderRadius: 999, border: 0, background: '#fff', color: '#000', fontSize: 17, fontWeight: 900, cursor: 'pointer' }}>Try again</button>
      <button type="button" onClick={startFresh} style={{ minHeight: 44, padding: '0 20px', borderRadius: 999, border: '1px solid #52525b', background: 'transparent', color: '#fff', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>Start fresh</button>
    </main>
  );
};
