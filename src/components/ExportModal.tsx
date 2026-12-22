'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useDraftStore } from '@/store/useDraftStore';
import { X, ExternalLink, Copy, Check, Music } from 'lucide-react';
import { playHoverSound, playDraftLockSound } from '@/lib/audioEngine';

import { useModalA11y } from '@/hooks/useModalA11y';
import { encodeSharePayload, type SharePayload } from '@/lib/sharePayload';
import { siteBaseUrl } from '@/lib/siteUrl';
import { IS_STATIC_SITE } from '@/lib/staticSite';
import { SongCover } from './SongCover';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({ isOpen, onClose }) => {
  const { draftedTracks, gameMode, evaluationResult, opponentEvaluationResult, playerAlias, draftSeed, audioEnabled } = useDraftStore(useShallow((s) => ({ draftedTracks: s.draftedTracks, gameMode: s.gameMode, evaluationResult: s.evaluationResult, opponentEvaluationResult: s.opponentEvaluationResult, playerAlias: s.playerAlias, draftSeed: s.draftSeed, audioEnabled: s.audioEnabled })));
  const [copied, setCopied] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [durableShareToken, setDurableShareToken] = useState<string | null>(null);

  const { modalRef, handleBackdropClick, modalProps } = useModalA11y({
    isOpen,
    onClose,
  });

  const titleText = gameMode === 'draft' ? 'My First Week album' : gameMode === 'ep' ? 'My First Week EP' : 'My First Week album';

  const sharePayload = useMemo<SharePayload>(() => {
    const tracks = draftedTracks.slice(0, 3).map((track) => ({
      title: track.song.title,
      artist: track.song.rawArtistString || track.song.artist,
    }));
    while (tracks.length < 3) tracks.push({ title: 'Unfilled slot', artist: 'First Week' });

    const categories = evaluationResult?.categoryScores
      ? Object.entries(evaluationResult.categoryScores).map(([key, category]) => ({
          label: key.replace(/([A-Z])/g, ' $1').replace(/^./, (letter) => letter.toUpperCase()),
          score: Math.round(category.score),
        }))
      : [{ label: 'Overall', score: Math.round((evaluationResult?.overallScore ?? 0) * 10) }];

    return {
      version: 1,
      projectTitle: titleText,
      creator: playerAlias,
      score: evaluationResult?.overallScore ?? 0,
      grade: evaluationResult?.gradeBadge ?? 'Unscored',
      topTracks: tracks as SharePayload['topTracks'],
      ...(opponentEvaluationResult ? { opponentScore: opponentEvaluationResult.overallScore } : {}),
      challengeCode: draftSeed || 'TRACKDRAFT-DEMO',
      categories,
    };
  }, [draftSeed, draftedTracks, evaluationResult, opponentEvaluationResult, playerAlias, titleText]);

  useEffect(() => {
    if (!isOpen || IS_STATIC_SITE) return;
    void fetch('/api/share', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(sharePayload) })
      .then(async (response) => response.ok ? response.json() as Promise<{ token?: string }> : null)
      .then((body) => { if (body?.token) setDurableShareToken(body.token); })
      .catch(() => { /* URL-encoded share remains available in guest mode. */ });
  }, [isOpen, sharePayload]);

  const shareUrl = typeof window !== 'undefined'
    ? durableShareToken
      ? `${siteBaseUrl()}/share/?token=${durableShareToken}`
      : `${siteBaseUrl()}/share/?data=${encodeSharePayload(sharePayload)}`
    : '';

  if (!isOpen) return null;

  // Construct YouTube Music query URL
  const searchQuery = draftedTracks.map((t) => `${t.song.artist} ${t.song.title}`).join(' ');
  const ytMusicUrl = `https://music.youtube.com/search?q=${encodeURIComponent(
    searchQuery.slice(0, 200)
  )}`;

  // Construct formatted text tracklist
  const formattedText = `${titleText}\n${evaluationResult ? `Score: ${evaluationResult.overallScore} / 10\n` : ''}\n` +
    draftedTracks
      .map(
        (t, idx) =>
          `${idx + 1}. ${t.song.title} - ${t.song.rawArtistString}`
      )
      .join('\n');

  const copy = async (text: string, done: (value: boolean) => void) => {
    playDraftLockSound(audioEnabled);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      window.prompt('Copy this:', text);
      return;
    }
    done(true);
    setTimeout(() => done(false), 2500);
  };
  const handleCopyText = () => void copy(formattedText, setCopied);

  const handleCopyShare = () => { if (shareUrl) void copy(shareUrl, setShareCopied); };

  return (
    <div
      onClick={handleBackdropClick}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 animate-fade-in"
    >
      <div
        ref={modalRef}
        {...modalProps}
        className="bg-[#0e0e12]/95 border border-white/[0.08] rounded-3xl p-5 sm:p-8 max-w-xl w-full max-h-[92dvh] overflow-y-auto shadow-2xl relative"
      >
        <div className="flex justify-between items-center pb-4 mb-6 border-b border-white/[0.08]">
          <div>
            <h2 className="text-2xl font-black text-white">Your tracklist</h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="w-11 h-11 flex items-center justify-center rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-zinc-400 hover:text-white transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mb-5 flex flex-wrap justify-center gap-2">
          {draftedTracks.map((track) => (
            <span key={track.song.id} title={track.song.title} className="h-14 w-14 overflow-hidden rounded-lg border border-white/10"><SongCover song={track.song} /></span>
          ))}
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col gap-3">
          {/* YouTube Music Button */}
          <a
            href={ytMusicUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => playDraftLockSound(audioEnabled)}
            onMouseEnter={() => playHoverSound(audioEnabled)}
            className="w-full py-3.5 px-4 bg-white hover:bg-zinc-200 text-black font-black rounded-full shadow-lg text-center transition flex items-center justify-center gap-2 text-sm cursor-pointer active:scale-95"
          >
            <Music className="w-4 h-4 text-red-500" />
            <span>Find them on YouTube Music</span>
            <ExternalLink className="w-4 h-4 text-zinc-500" />
          </a>

          <div className="grid grid-cols-1 gap-3">
            {/* Copy Tracklist */}
            <button
              onClick={handleCopyText}
              onMouseEnter={() => playHoverSound(audioEnabled)}
              className="py-3 px-4 bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 font-extrabold rounded-full min-h-11 text-sm transition flex items-center justify-center gap-2 border border-white/[0.08] cursor-pointer active:scale-95"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4 text-zinc-400" />}
              <span>{copied ? 'Copied' : 'Copy tracklist'}</span>
            </button>

          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={handleCopyShare}
              onMouseEnter={() => playHoverSound(audioEnabled)}
              className="py-3 px-4 bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 font-extrabold rounded-full min-h-11 text-sm transition flex items-center justify-center gap-2 border border-white/[0.08] cursor-pointer active:scale-95"
            >
              {shareCopied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4 text-zinc-400" />}
              <span>{shareCopied ? 'Copied' : 'Copy link'}</span>
            </button>
            <a
              href={shareUrl || '#'}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => playDraftLockSound(audioEnabled)}
              className="py-3 px-4 bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 font-extrabold rounded-full min-h-11 text-sm transition flex items-center justify-center gap-2 border border-white/[0.08] active:scale-95"
            >
              <ExternalLink className="w-4 h-4 text-rose-500" />
              <span>Open share page</span>
            </a>
          </div>
        </div>

      </div>
    </div>
  );
};
