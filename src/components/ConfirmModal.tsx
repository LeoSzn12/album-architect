'use client';

import React from 'react';
import { useModalA11y } from '@/hooks/useModalA11y';
import { AlertTriangle, X } from 'lucide-react';
import { playHoverSound, playDraftLockSound } from '@/lib/audioEngine';
import { useShallow } from 'zustand/react/shallow';
import { useDraftStore } from '@/store/useDraftStore';

interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  isDestructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  title,
  message,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  isDestructive = false,
  onConfirm,
  onCancel,
}) => {
  const { audioEnabled } = useDraftStore(useShallow((s) => ({ audioEnabled: s.audioEnabled })));
  const { modalRef, handleBackdropClick, modalProps } = useModalA11y({
    isOpen,
    onClose: onCancel,
  });

  if (!isOpen) return null;

  return (
    <div
      onClick={handleBackdropClick}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 animate-fade-in"
    >
      <div
        ref={modalRef}
        {...modalProps}
        aria-labelledby="confirm-title"
        className="bg-[#0e0e12]/95 border border-white/[0.08] rounded-3xl p-6 max-w-md w-full shadow-2xl relative overflow-hidden flex flex-col gap-4"
      >
        <div className="flex justify-between items-start">
          <div className="flex items-center gap-3">
            <div
              className={`p-2.5 rounded-xl border ${
                isDestructive
                  ? 'bg-rose-500/10 border-rose-500/30 text-rose-500'
                  : 'bg-white/[0.06] border-white/[0.08] text-zinc-300'
              }`}
            >
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 id="confirm-title" className="text-lg font-black text-white">{title}</h3>
              <p className="text-sm text-zinc-300 mt-0.5">{message}</p>
            </div>
          </div>
          <button
            onClick={onCancel}
            aria-label="Close"
            className="w-11 h-11 flex-shrink-0 flex items-center justify-center rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-zinc-400 hover:text-white transition cursor-pointer border border-white/[0.08]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/[0.08]">
          <button
            onClick={() => {
              playHoverSound(audioEnabled);
              onCancel();
            }}
            onMouseEnter={() => playHoverSound(audioEnabled)}
            className="px-4 min-h-11 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300 font-bold text-sm transition cursor-pointer border border-white/[0.08] active:scale-95"
          >
            {cancelText}
          </button>
          <button
            onClick={() => {
              playDraftLockSound(audioEnabled);
              onConfirm();
            }}
            onMouseEnter={() => playHoverSound(audioEnabled)}
            className={`px-5 min-h-11 rounded-full font-black text-sm transition cursor-pointer shadow-md active:scale-95 ${
              isDestructive
                ? 'bg-rose-600 hover:bg-rose-500 text-white'
                : 'bg-white hover:bg-zinc-200 text-black'
            }`}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
};
