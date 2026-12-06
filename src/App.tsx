/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { Component, type ReactNode, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  signInWithGoogle,
  signOutFirebase,
  subscribeToAuthState,
  subscribeUserBriefs,
  type FirebaseBriefRecord,
} from './firebase';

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

  if (!authState.authReady) {
    return <div className="p-6 text-sm text-slate-600">Loading...</div>;
  }

  return (
    <div className="max-w-2xl mx-auto p-6 space-y-4">
      {authError ? (
        <p role="alert" className="text-sm text-red-600">
          {authError}
        </p>
      ) : null}
      {authState.user ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">{authState.user.email}</span>
            <button
              type="button"
              onClick={() => void signOutFirebase()}
              className="px-4 py-2 text-sm rounded-lg border border-slate-300"
            >
              Sign out
            </button>
          </div>
          <p className="text-sm text-slate-600">Synced briefs: {briefs.length}</p>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => void handleSignIn()}
          className="px-4 py-2 text-sm font-medium rounded-lg bg-emerald-600 text-white"
        >
          Sign in with Google
        </button>
      )}
    </div>
  );
}

export default function App() {
  return (
    <FirebaseErrorBoundary>
      <FirebasePortalView />
    </FirebaseErrorBoundary>
  );
}
