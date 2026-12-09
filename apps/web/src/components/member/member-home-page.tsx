'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { AlertTriangle, Camera, CameraOff, CheckCircle2, History, LoaderCircle, LogOut } from 'lucide-react';
import { logoutStaff } from '@/services/auth-service';
import { selfCheckIn, type CheckInResponse } from '@/services/checkin-service';
import { getMyProfile, type MemberProfile } from '@/services/member-pwa-service';
import { useAuthStore } from '@/stores/authStore';
import { MONO } from '@/lib/constants';

export function MemberHomePage() {
  const router = useRouter();
  const clearSession = useAuthStore((s) => s.clearSession);

  const [profile, setProfile] = useState<MemberProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [submittingScan, setSubmittingScan] = useState(false);
  const [checkInResult, setCheckInResult] = useState<CheckInResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    let active = true;
    getMyProfile()
      .then((p) => { if (active) setProfile(p); })
      .catch(() => { if (active) setError('Could not load your profile.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const handleDeskQrDetected = useCallback(async (rawText: string) => {
    setScanning(false);
    setSubmittingScan(true);
    setError(null);
    setCheckInResult(null);
    try {
      const res = await selfCheckIn(rawText);
      setCheckInResult(res);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setError(msg || 'Could not complete check-in. Please scan the desk QR again.');
    } finally {
      setSubmittingScan(false);
    }
  }, []);

  useEffect(() => {
    if (!scanning || !videoRef.current) return;

    const reader = new BrowserMultiFormatReader();
    let stopped = false;
    let stopFn: (() => void) | undefined;

    reader
      .decodeFromVideoDevice(undefined, videoRef.current, (result, _err, controls) => {
        if (!stopFn) stopFn = () => controls.stop();
        if (stopped) return;
        if (result) {
          stopped = true;
          controls.stop();
          void handleDeskQrDetected(result.getText());
        }
      })
      .catch(() => {
        setScanning(false);
        setError('Camera access was denied or unavailable on this device.');
      });

    return () => {
      stopped = true;
      stopFn?.();
    };
  }, [scanning, handleDeskQrDetected]);

  const handleLogout = async () => {
    try { await logoutStaff(); } catch { /* ignore */ }
    clearSession();
    router.push('/member/login');
  };

  const membership = profile?.activeMembership;
  const isExpired = membership ? membership.daysRemaining <= 0 : false;
  const isExpiringSoon = membership ? membership.daysRemaining <= 5 && !isExpired : false;
  const initials = profile
    ? `${profile.firstName?.trim()[0] ?? ''}${profile.lastName?.trim()[0] ?? ''}`.toUpperCase() || '?'
    : '—';

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <LoaderCircle className="h-6 w-6 animate-spin" style={{ color: 'var(--color-text-subtle)' }} />
      </div>
    );
  }

  const checkInSuccess = checkInResult?.status === 'VALID' || checkInResult?.status === 'OVERRIDE';

  return (
    <div className="flex flex-1 flex-col px-4 py-6">
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div
            className="flex h-9 w-9 items-center justify-center border text-[12px]"
            style={{ ...MONO, borderColor: 'var(--color-border)', background: 'var(--color-surface-2)', color: 'var(--color-text-muted)' }}
          >
            {initials}
          </div>
          <div>
            <p className="text-[14px] font-semibold leading-none" style={{ color: 'var(--color-text-strong)' }}>
              {profile ? `${profile.firstName} ${profile.lastName}` : '—'}
            </p>
            <p className="mt-0.5 text-[11px]" style={{ ...MONO, color: 'var(--color-text-subtle)' }}>
              {profile?.memberNumber ?? '—'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/member/history"
            className="flex h-9 w-9 items-center justify-center border transition hover:border-[color:var(--color-border-strong)]"
            style={{ borderColor: 'var(--color-border)', color: 'var(--color-text-muted)' }}
            title="Check-in history"
          >
            <History className="h-4 w-4" />
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="flex h-9 w-9 items-center justify-center border transition hover:border-[color:var(--color-border-strong)]"
            style={{ borderColor: 'var(--color-border)', color: 'var(--color-text-muted)' }}
            title="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>

      {(isExpiringSoon || isExpired) && (
        <div
          className="mb-4 flex items-start gap-3 border px-4 py-3"
          style={{
            borderColor: isExpired ? 'var(--color-plate-rust-border)' : 'var(--color-plate-gold-border)',
            background: isExpired ? 'var(--color-status-expired-bg)' : 'var(--color-status-override-bg)',
          }}
        >
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0"
            style={{ color: isExpired ? 'var(--color-status-expired)' : 'var(--color-status-override)' }}
          />
          <div>
            <p
              className="text-[13px] font-semibold"
              style={{ color: isExpired ? 'var(--color-status-expired)' : 'var(--color-status-override)' }}
            >
              {isExpired ? 'Membership expired' : `Expires in ${membership!.daysRemaining} day${membership!.daysRemaining === 1 ? '' : 's'}`}
            </p>
            <p className="mt-0.5 text-[12px]" style={{ color: 'var(--color-text-muted)' }}>
              {isExpired
                ? 'Your membership has lapsed. See a cashier to renew.'
                : 'Visit the front desk or speak to a cashier to renew before it lapses.'}
            </p>
          </div>
        </div>
      )}

      {checkInResult && (
        <div
          className="mb-4 flex items-start gap-3 border px-4 py-3"
          style={{
            borderColor: checkInSuccess ? 'var(--color-plate-moss-border)' : 'var(--color-plate-rust-border)',
            background: checkInSuccess ? 'var(--color-surface)' : 'var(--color-status-expired-bg)',
          }}
        >
          {checkInSuccess ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--color-status-valid)' }} />
          ) : (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--color-status-expired)' }} />
          )}
          <div>
            <p
              className="text-[13px] font-semibold"
              style={{ color: checkInSuccess ? 'var(--color-status-valid)' : 'var(--color-status-expired)' }}
            >
              {checkInSuccess ? 'Check-in confirmed!' : 'Check-in rejected: Membership expired'}
            </p>
            <p className="mt-0.5 text-[11px]" style={{ ...MONO, color: 'var(--color-text-muted)' }}>
              {checkInResult.planName}
              {checkInResult.session ? ` · ${checkInResult.session}` : ''}
            </p>
          </div>
        </div>
      )}

      {error && (
        <div
          className="mb-4 border px-4 py-3 text-[12px]"
          style={{
            borderColor: 'var(--color-plate-rust-border)',
            background: 'var(--color-status-expired-bg)',
            color: 'var(--color-status-expired)',
          }}
        >
          {error}
        </div>
      )}

      <div className="flex-1">
        <div className="border border-[color:var(--color-border)] bg-[color:var(--color-surface)] p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <p className="eyebrow">Gym Check-in</p>
              <p className="mt-1 text-[11px]" style={{ ...MONO, color: 'var(--color-text-subtle)' }}>
                Scan the rotating QR code at the front desk.
              </p>
            </div>
            {membership && (
              <span
                className="inline-flex items-center gap-[6px] border px-[8px] py-[4px] text-[10px] uppercase tracking-[0.08em]"
                style={{
                  ...MONO,
                  color: isExpired ? 'var(--color-status-expired)' : 'var(--color-status-valid)',
                  borderColor: isExpired ? 'var(--color-plate-rust-border)' : 'var(--color-plate-moss-border)',
                }}
              >
                <span
                  className="h-[6px] w-[6px] shrink-0"
                  style={{ background: isExpired ? 'var(--color-status-expired)' : 'var(--color-status-valid)' }}
                />
                {membership.planName}
              </span>
            )}
          </div>

          <div
            className="relative flex items-center justify-center overflow-hidden bg-black"
            style={{ aspectRatio: '1 / 1', maxWidth: 280, margin: '0 auto' }}
          >
            {scanning ? (
              <>
                <video ref={videoRef} className="h-full w-full object-cover" muted playsInline />
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="h-44 w-44 border-2 border-white/70" />
                </div>
              </>
            ) : submittingScan ? (
              <LoaderCircle className="h-8 w-8 animate-spin text-white/70" />
            ) : (
              <div className="flex flex-col items-center gap-2 px-4 text-center">
                <Camera className="h-8 w-8 text-white/60" />
                <p className="text-[11px] text-white/70" style={MONO}>
                  Tap below to open camera and scan the desk QR
                </p>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              setError(null);
              setScanning((prev) => !prev);
            }}
            disabled={submittingScan}
            className="mt-4 inline-flex w-full items-center justify-center gap-2 border py-[10px] text-[11px] uppercase tracking-[0.09em] transition hover:border-[color:var(--color-border-strong)]"
            style={{ ...MONO, borderColor: 'var(--color-border-strong)', color: 'var(--color-text-strong)' }}
          >
            {scanning ? (
              <>
                <CameraOff className="h-4 w-4" />
                Stop Scanner
              </>
            ) : (
              <>
                <Camera className="h-4 w-4" />
                Scan Desk QR
              </>
            )}
          </button>
        </div>

        {membership && !isExpired && (
          <div className="mt-3 border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-5 py-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[10px] uppercase tracking-[0.10em]" style={{ ...MONO, color: 'var(--color-text-subtle)' }}>
                {membership.planName} membership
              </span>
              <span className="text-[12px]" style={{ ...MONO, color: 'var(--color-status-valid)' }}>
                {membership.daysRemaining}d remaining
              </span>
            </div>
            <div
              className="relative flex h-[8px] border"
              style={{ borderColor: 'var(--color-border)' }}
            >
              <div
                className="pointer-events-none absolute inset-0"
                style={{ backgroundImage: 'repeating-linear-gradient(90deg, var(--color-border) 0 1px, transparent 1px 8px)' }}
              />
              <div
                className="relative z-10 h-full"
                style={{
                  width: `${Math.min(100, ((30 - membership.daysRemaining) / 30) * 100)}%`,
                  background: 'var(--color-plate-moss-border)',
                }}
              />
            </div>
            <div className="mt-1.5 flex justify-between">
              <span className="text-[10px]" style={{ ...MONO, color: 'var(--color-text-subtle)' }}>
                {membership.startDate}
              </span>
              <span className="text-[10px]" style={{ ...MONO, color: 'var(--color-text-subtle)' }}>
                {membership.endDate}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
