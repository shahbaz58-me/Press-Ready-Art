/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { Component, type ReactNode, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { AlertCircle, X } from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { UserProfileCard } from './components/UserProfileCard';
import {
  signInWithGoogle,
  signOutFirebase,
  subscribeToAuthState,
  subscribeUserBriefs,
  type FirebaseBriefRecord,
} from './firebase';

const AUTH_TRANSITION = {
  duration: 0.28,
  ease: [0.16, 1, 0.3, 1] as const,
};

const PORTAL_CONTAINER_HOVER = {
  y: -4,
  boxShadow: '0 20px 38px -14px rgba(15, 51, 37, 0.16), 0 8px 18px -8px rgba(23, 185, 120, 0.14)',
};

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class FirebaseErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div role="alert" className="p-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg">
          {this.state.message}
        </div>
      );
    }
    return this.props.children;
  }
}

function FirebasePortalView() {
  const [authState, setAuthState] = useState<{ authReady: boolean; user: User | null }>({
    authReady: false,
    user: null,
  });
  const [briefs, setBriefs] = useState<FirebaseBriefRecord[]>([]);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    return subscribeToAuthState(setAuthState);
  }, []);

  const uid = authState.user?.uid;
  useEffect(() => {
    if (!authState.authReady || !uid) {
      setBriefs([]);
      return;
    }
    return subscribeUserBriefs(uid, setBriefs);
  }, [authState.authReady, uid]);

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in failed.');
    }
  };

  const viewKey = !authState.authReady
    ? 'loading'
    : authState.user
      ? 'authenticated'
      : 'signed-out';

  return (
    <MotionConfig reducedMotion="user">
      <div className="max-w-2xl mx-auto p-6">
        <motion.div
          whileHover={PORTAL_CONTAINER_HOVER}
          transition={AUTH_TRANSITION}
          className="rounded-3xl border border-[#d4e6dc] bg-white p-6 space-y-4 shadow-sm"
        >
          <AnimatePresence initial={false}>
            {authError ? (
              <motion.div
                key="auth-error"
                role="alert"
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={AUTH_TRANSITION}
                className="flex items-start justify-between gap-3 p-4 bg-red-50 border-l-4 border-red-500 border border-red-200 rounded-xl shadow-xs"
              >
                <div className="flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
                  <div>
                    <h4 className="text-sm font-semibold text-red-900">Authentication Error</h4>
                    <p className="text-xs text-red-700 mt-0.5 leading-relaxed">{authError}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAuthError(null)}
                  className="text-red-400 hover:text-red-600 transition-colors p-1 rounded-lg hover:bg-red-100/50 cursor-pointer"
                  aria-label="Dismiss error"
                >
                  <X className="w-4 h-4" />
                </button>
              </motion.div>
            ) : null}
          </AnimatePresence>

          <AnimatePresence mode="wait" initial={false}>
            {viewKey === 'loading' ? (
              <motion.div
                key="loading"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={AUTH_TRANSITION}
                className="p-2 text-sm text-slate-600"
              >
                Loading...
              </motion.div>
            ) : authState.user ? (
              <motion.div
                key="authenticated"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={AUTH_TRANSITION}
                className="space-y-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-medium text-[#0f3325] truncate">{authState.user.email}</span>
                  <button
                    type="button"
                    onClick={() => void signOutFirebase()}
                    className="px-4 py-2 text-sm rounded-lg border border-slate-300 hover:bg-slate-50 transition-colors cursor-pointer shrink-0"
                  >
                    Sign out
                  </button>
                </div>
                <p className="text-sm text-slate-600">Synced briefs: {briefs.length}</p>
                <UserProfileCard user={authState.user} briefsCount={briefs.length} />
              </motion.div>
            ) : (
              <motion.div
                key="signed-out"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={AUTH_TRANSITION}
              >
                <button
                  type="button"
                  onClick={() => void handleSignIn()}
                  className="px-4 py-2 text-sm font-medium rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition-colors cursor-pointer"
                >
                  Sign in with Google
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </div>
    </MotionConfig>
  );
}

export default function App() {
  return (
    <FirebaseErrorBoundary>
      <FirebasePortalView />
    </FirebaseErrorBoundary>
  );
}
