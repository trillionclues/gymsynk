'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { listLocations, type LocationResponse } from '@/services/location-service';
import { lookupMemberByNumber } from '@/services/member-service';
import {
  getDeskQr,
  manualCheckIn,
  requestCheckInOtp,
  verifyCheckInOtp,
  type CheckInOtpRequestResponse,
  type CheckInResponse,
  type DeskQrResponse,
} from '@/services/checkin-service';

export type ScannerResult = CheckInResponse & {
  memberId: string;
  mode: 'QR' | 'MANUAL' | 'OTP';
  overrideReason?: string;
};

/** Statuses that auto-dismiss after 2.5s — all others stay until manually dismissed */
const TRANSIENT_STATUSES = new Set(['VALID', 'OVERRIDE']);

function extractApiError(err: unknown, fallback: string): string {
  const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
  return msg || fallback;
}

export function useScannerStation() {
  const [locations, setLocations] = useState<LocationResponse[]>([]);
  const [loadingLocations, setLoadingLocations] = useState(true);
  const [locationId, setLocationId] = useState('');

  // Rotating desk QR state
  const [deskQr, setDeskQr] = useState<DeskQrResponse | null>(null);
  const [deskQrTtl, setDeskQrTtl] = useState(120);
  const [loadingDeskQr, setLoadingDeskQr] = useState(false);
  const ttlIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const qrRefreshTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // OTP fallback state (for members without a phone)
  const [otpIdentifier, setOtpIdentifier] = useState('');
  const [otpTarget, setOtpTarget] = useState<CheckInOtpRequestResponse | null>(null);
  const [otpCode, setOtpCode] = useState('');

  // Manual check-in & override state
  const [manualMemberNumber, setManualMemberNumber] = useState('');
  const [overrideReason, setOverrideReason] = useState('');
  const [result, setResult] = useState<ScannerResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;

    const load = async () => {
      setLoadingLocations(true);
      try {
        const data = await listLocations();
        if (!active) return;
        const activeLocs = data.filter((l) => l.isActive);
        setLocations(activeLocs);
        setLocationId((cur) => cur || activeLocs[0]?.id || '');
      } catch {
        if (!active) return;
        setError('Failed to load locations. Please check your connection or sign in again.');
      } finally {
        if (active) setLoadingLocations(false);
      }
    };

    void load();
    return () => { active = false; };
  }, []);

  const refreshDeskQr = useCallback(async () => {
    if (!locationId) return;
    setLoadingDeskQr(true);
    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : undefined;
      const qr = await getDeskQr(locationId, origin);
      setDeskQr(qr);
      const ttlSecs = qr.ttlSeconds ?? 120;
      setDeskQrTtl(ttlSecs);

      if (ttlIntervalRef.current) clearInterval(ttlIntervalRef.current);
      ttlIntervalRef.current = setInterval(() => {
        setDeskQrTtl((prev) => (prev <= 1 ? 0 : prev - 1));
      }, 1000);

      if (qrRefreshTimeoutRef.current) clearTimeout(qrRefreshTimeoutRef.current);
      qrRefreshTimeoutRef.current = setTimeout(() => {
        void refreshDeskQr();
      }, Math.max(15, ttlSecs - 10) * 1000);
    } catch (err) {
      setError(extractApiError(err, 'Unable to generate desk check-in QR code.'));
    } finally {
      setLoadingDeskQr(false);
    }
  }, [locationId]);

  useEffect(() => {
    if (!locationId) {
      setDeskQr(null);
      return;
    }
    void refreshDeskQr();
    return () => {
      if (ttlIntervalRef.current) clearInterval(ttlIntervalRef.current);
      if (qrRefreshTimeoutRef.current) clearTimeout(qrRefreshTimeoutRef.current);
    };
  }, [locationId, refreshDeskQr]);

  // Auto-dismiss only VALID / OVERRIDE results after 2.5 s
  useEffect(() => {
    if (!result) return;
    if (!TRANSIENT_STATUSES.has(result.status)) return;
    const timer = window.setTimeout(() => setResult(null), 2500);
    return () => window.clearTimeout(timer);
  }, [result]);

  const requestOtp = useCallback(async () => {
    if (!otpIdentifier.trim()) {
      setError('Enter a member number or email to send a check-in OTP.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const target = await requestCheckInOtp(otpIdentifier.trim());
      setOtpTarget(target);
      setOtpCode('');
    } catch (err) {
      setError(extractApiError(err, 'Could not send check-in OTP.'));
    } finally {
      setBusy(false);
    }
  }, [otpIdentifier]);

  const verifyOtp = useCallback(async () => {
    if (!locationId) { setError('Choose a location first.'); return; }
    if (!otpTarget) { setError('Request an OTP first.'); return; }
    if (otpCode.trim().length < 6) { setError('Enter the 6-digit OTP.'); return; }
    setBusy(true);
    setError(null);
    try {
      const response = await verifyCheckInOtp(otpTarget.memberId, locationId, otpCode.trim());
      setResult({ ...response, memberId: response.memberId, mode: 'OTP' });
      setOtpTarget(null);
      setOtpCode('');
      setOtpIdentifier('');
    } catch (err) {
      setError(extractApiError(err, 'OTP check-in failed.'));
    } finally {
      setBusy(false);
    }
  }, [locationId, otpTarget, otpCode]);

  const resetOtp = useCallback(() => {
    setOtpTarget(null);
    setOtpCode('');
  }, []);

  const submitManual = useCallback(async () => {
    if (!locationId) { setError('Choose a location before manual check-in.'); return; }
    setBusy(true);
    setError(null);
    try {
      const member = await lookupMemberByNumber(manualMemberNumber.trim());
      if (!member) { setError('No member matched that number.'); return; }
      const response = await manualCheckIn(member.id, locationId);
      setResult({ ...response, memberId: member.id, mode: 'MANUAL' });
      setManualMemberNumber('');
    } catch (err) {
      setError(extractApiError(err, 'Manual check-in failed.'));
    } finally {
      setBusy(false);
    }
  }, [locationId, manualMemberNumber]);

  const submitOverride = useCallback(async () => {
    if (!result?.memberId) { setError('No member is available to override.'); return; }
    if (!overrideReason.trim()) { setError('Add an override reason before continuing.'); return; }
    setBusy(true);
    setError(null);
    try {
      const response = await manualCheckIn(result.memberId, locationId, overrideReason.trim());
      setResult({ ...response, memberId: result.memberId, mode: 'MANUAL', overrideReason: overrideReason.trim() });
      setOverrideReason('');
    } catch (err) {
      setError(extractApiError(err, 'Override check-in failed.'));
    } finally {
      setBusy(false);
    }
  }, [locationId, overrideReason, result?.memberId]);

  const clearResult = useCallback(() => setResult(null), []);
  const clearError = useCallback(() => setError(null), []);

  return {
    locations,
    loadingLocations,
    locationId,
    setLocationId,
    deskQr,
    deskQrTtl,
    loadingDeskQr,
    refreshDeskQr,
    otpIdentifier,
    setOtpIdentifier,
    otpTarget,
    otpCode,
    setOtpCode,
    requestOtp,
    verifyOtp,
    resetOtp,
    manualMemberNumber,
    setManualMemberNumber,
    overrideReason,
    setOverrideReason,
    result,
    error,
    busy,
    submitManual,
    submitOverride,
    clearResult,
    clearError,
  };
}
