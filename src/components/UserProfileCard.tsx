import { useState } from 'react';
import type { User } from 'firebase/auth';
import { Clock, ShieldAlert, ShieldCheck } from 'lucide-react';
import { motion } from 'motion/react';

export interface UserProfileCardProps {
  user: User;
  briefsCount?: number;
}

function formatLastLogin(lastSignInTime?: string): string {
  if (!lastSignInTime) return 'Current session';
  const parsed = new Date(lastSignInTime);
  if (Number.isNaN(parsed.getTime())) return lastSignInTime;
  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(parsed);
}

function formatProviderLabel(user: User): string {
  const providerId = user.providerData?.[0]?.providerId;
  if (!providerId) return 'Firebase Auth';
  if (providerId === 'google.com') return 'Google';
  if (providerId === 'password') return 'Email';
  return providerId.replace('.com', '');
}

export function UserProfileCard({ user, briefsCount }: UserProfileCardProps) {
  const [avatarFailed, setAvatarFailed] = useState(false);

  const displayName =
    user.displayName?.trim() || user.email?.split('@')[0] || 'Client Account';
  const initial = (displayName.charAt(0) || 'C').toUpperCase();
  const isVerified = Boolean(user.emailVerified);
  const lastLoginLabel = formatLastLogin(user.metadata?.lastSignInTime);
  const providerLabel = formatProviderLabel(user);

  return (
    <motion.section
      aria-label="User Profile"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
      className="rounded-2xl border border-[#d4e6dc] bg-[#f7fbf9] p-4 sm:p-5 space-y-4"
    >
      <div className="flex items-center gap-3.5">
        <div className="w-12 h-12 rounded-full overflow-hidden bg-[#eefaf3] border border-[#a7dfc0] text-[#0b7a4b] font-bold text-base flex items-center justify-center shrink-0">
          {user.photoURL && !avatarFailed ? (
            <img
              src={user.photoURL}
              alt={`${displayName} avatar`}
              referrerPolicy="no-referrer"
              onError={() => setAvatarFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <span aria-hidden="true">{initial}</span>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#0f3325] truncate">
              {displayName}
            </h3>
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                isVerified ? 'text-[#0b7a4b]' : 'text-[#92400e]'
              }`}
            >
              {isVerified ? (
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>{isVerified ? 'Active · Verified' : 'Pending Verification'}</span>
            </span>
          </div>
          {user.email ? (
            <p className="text-xs text-[#4B5563] truncate mt-0.5">{user.email}</p>
          ) : null}
        </div>
      </div>

      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-[#d4e6dc] text-xs">
        <div className="space-y-0.5">
          <dt className="text-[#567365] font-medium flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-[#0b7a4b]" aria-hidden="true" />
            <span>Last login</span>
          </dt>
          <dd className="text-[#0f3325] font-semibold">{lastLoginLabel}</dd>
        </div>
        <div className="space-y-0.5">
          <dt className="text-[#567365] font-medium">Account status</dt>
          <dd className="text-[#0f3325] font-semibold">
            {isVerified ? 'Verified' : 'Unverified'} ({providerLabel})
            {typeof briefsCount === 'number' ? ` · ${briefsCount} briefs` : ''}
          </dd>
        </div>
      </dl>
    </motion.section>
  );
}
