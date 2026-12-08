import React, { useEffect, useState } from 'react';
import { getClientAdminToken, getClientUserToken } from '../lib/api';

const avatarBlobCache = new Map<string, string>();

interface UserAvatarProps {
  avatarUrl?: string | null;
  name?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  useAdminToken?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  xs: 'h-7 w-7 text-[10px]',
  sm: 'h-9 w-9 text-xs',
  md: 'h-11 w-11 text-sm',
  lg: 'h-16 w-16 text-lg',
  xl: 'h-24 w-24 text-2xl',
};

function getInitials(name?: string | null): string {
  const clean = (name || '').trim();
  if (!clean) return 'MS';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
}

export const UserAvatar: React.FC<UserAvatarProps> = ({
  avatarUrl,
  name,
  size = 'sm',
  useAdminToken = false,
  className = '',
}) => {
  const [resolvedSrc, setResolvedSrc] = useState<string | null>(() => {
    if (!avatarUrl) return null;
    if (avatarUrl.startsWith('/api/profile-images/')) {
      return avatarBlobCache.get(avatarUrl) || null;
    }
    return avatarUrl;
  });
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    if (!avatarUrl) {
      setResolvedSrc(null);
      return;
    }
    if (!avatarUrl.startsWith('/api/profile-images/')) {
      setResolvedSrc(avatarUrl);
      return;
    }

    const cached = avatarBlobCache.get(avatarUrl);
    if (cached) {
      setResolvedSrc(cached);
      return;
    }

    let cancelled = false;
    const token = useAdminToken ? getClientAdminToken() || getClientUserToken() : getClientUserToken();
    const headers: Record<string, string> = {};
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    fetch(avatarUrl, { headers, credentials: 'include' })
      .then((resp) => {
        if (!resp.ok) throw new Error('Avatar fetch failed');
        return resp.blob();
      })
      .then((blob) => {
        if (cancelled) return;
        const objectUrl = URL.createObjectURL(blob);
        avatarBlobCache.set(avatarUrl, objectUrl);
        setResolvedSrc(objectUrl);
      })
      .catch(() => {
        if (!cancelled) {
          setResolvedSrc(null);
          setFailed(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [avatarUrl, useAdminToken]);

  const sizeClass = SIZE_CLASSES[size];

  if (resolvedSrc && !failed) {
    return (
      <img
        src={resolvedSrc}
        alt={name ? `${name} profile photo` : 'Profile photo'}
        onError={() => setFailed(true)}
        className={`${sizeClass} shrink-0 rounded-full object-cover object-center border border-white/20 bg-[#0A1D4E] ${className}`}
      />
    );
  }

  return (
    <div
      aria-label={name ? `${name} initials avatar` : 'Default user avatar'}
      className={`${sizeClass} shrink-0 rounded-full bg-gradient-to-br from-[#FF6B00] to-[#0A1D4E] text-white font-bold flex items-center justify-center border border-white/25 select-none ${className}`}
    >
      {getInitials(name)}
    </div>
  );
};
