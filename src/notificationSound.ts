export interface IncomingMessageSoundParams {
  eventId: string;
  briefId: string;
  preview?: string;
  senderUid?: string;
  senderRole?: string;
  currentUserUid: string | null | undefined;
  viewerRole: 'client' | 'admin';
  createdAtMs?: number | null;
  nowMs?: number;
}

const SOUND_DEDUPE_WINDOW_MS = 5000;
const STALE_EVENT_THRESHOLD_MS = 60_000;

export class IncomingMessageSoundController {
  private readonly playedEventIds = new Set<string>();
  private readonly recentSignatures = new Map<string, number>();
  private readonly playAudioFn: () => boolean;
  private audioCtx: AudioContext | null = null;
  private interactionUnlocked = false;
  private unlockListenersBound = false;

  constructor(playAudioFn?: () => boolean) {
    this.playAudioFn = playAudioFn || (() => this.playDefaultChime());
  }

  public bindAutoplayUnlock(): void {
    if (this.unlockListenersBound || typeof window === 'undefined') return;
    this.unlockListenersBound = true;

    const handleGesture = () => {
      this.interactionUnlocked = true;
      const ctx = this.ensureAudioContext();
      if (ctx && ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
    };

    window.addEventListener('pointerdown', handleGesture, { passive: true });
    window.addEventListener('keydown', handleGesture, { passive: true });
    window.addEventListener('touchstart', handleGesture, { passive: true });
  }

  public isAudioUnlocked(): boolean {
    if (this.interactionUnlocked) return true;
    const ctx = this.audioCtx;
    return Boolean(ctx && ctx.state === 'running');
  }

  public evaluateAndPlay(params: IncomingMessageSoundParams): boolean {
    const nowMs = typeof params.nowMs === 'number' ? params.nowMs : Date.now();
    const uid = typeof params.currentUserUid === 'string' ? params.currentUserUid.trim() : '';
    if (!uid) return false;

    const senderUid = typeof params.senderUid === 'string' ? params.senderUid.trim() : '';
    const senderRole = typeof params.senderRole === 'string' ? params.senderRole.trim() : '';

    // Never play sound for the sender's own messages or same-role echoes
    if (senderUid && senderUid === uid) return false;
    if (senderRole && senderRole === params.viewerRole) return false;

    const eventId = params.eventId.trim();
    if (!eventId || this.playedEventIds.has(eventId)) return false;

    // Ignore historical / cached events older than 60 seconds
    if (
      typeof params.createdAtMs === 'number' &&
      Number.isFinite(params.createdAtMs) &&
      params.createdAtMs > 0 &&
      nowMs - params.createdAtMs > STALE_EVENT_THRESHOLD_MS
    ) {
      return false;
    }

    const normalizedPreview = (params.preview || '').trim().toLowerCase().slice(0, 60);
    const sigKey = `${params.briefId}:${normalizedPreview}`;
    const lastSigTime = this.recentSignatures.get(sigKey);
    if (typeof lastSigTime === 'number' && nowMs - lastSigTime < SOUND_DEDUPE_WINDOW_MS) {
      this.playedEventIds.add(eventId);
      return false;
    }

    for (const [k, ts] of this.recentSignatures.entries()) {
      if (nowMs - ts > SOUND_DEDUPE_WINDOW_MS * 3) {
        this.recentSignatures.delete(k);
      }
    }

    const didPlay = this.playAudioFn();
    if (didPlay) {
      this.playedEventIds.add(eventId);
      this.recentSignatures.set(sigKey, nowMs);
    }
    return didPlay;
  }

  private ensureAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (this.audioCtx) return this.audioCtx;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      this.audioCtx = new AudioCtx();
      return this.audioCtx;
    } catch {
      return null;
    }
  }

  private playDefaultChime(): boolean {
    this.bindAutoplayUnlock();
    const ctx = this.ensureAudioContext();
    if (!ctx) return false;

    if (ctx.state === 'suspended') {
      if (!this.interactionUnlocked) {
        return false;
      }
      void ctx.resume().catch(() => {});
    }

    try {
      const now = ctx.currentTime;
      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, now);
      master.connect(ctx.destination);

      // Subtle two-note studio chime (C6 -> E6)
      const notes = [
        { freq: 1046.5, start: now, duration: 0.14, peak: 0.08 },
        { freq: 1318.51, start: now + 0.085, duration: 0.19, peak: 0.09 },
      ];

      notes.forEach(({ freq, start, duration, peak }) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);

        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(peak, start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

        osc.connect(gain);
        gain.connect(master);
        osc.start(start);
        osc.stop(start + duration + 0.02);
      });

      master.gain.setValueAtTime(1, now);
      return true;
    } catch {
      return false;
    }
  }
}

export const incomingMessageSound = new IncomingMessageSoundController();
