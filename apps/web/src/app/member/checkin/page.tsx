'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AlertTriangle, CheckCircle2, LoaderCircle } from 'lucide-react';
import { selfCheckIn, type CheckInResponse } from '@/services/checkin-service';
import { MONO } from '@/lib/constants';

function CheckInFromLinkInner() {
  const searchParams = useSearchParams();
  const token = searchParams.get('t') ?? '';

  const [loading, setLoading] = useState(true);
  const [result, setResult] = useState<CheckInResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      setError('Missing check-in token in QR link.');
      setLoading(false);
      return;
    }

    let active = true;
    selfCheckIn(token)
      .then((res) => {
        if (active) setResult(res);
      })
      .catch((err: unknown) => {
        if (!active) return;
        const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
        setError(msg || 'Check-in failed. The QR code may have expired — scan again at the desk.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [token]);

  const isSuccess = result?.status === 'VALID' || result?.status === 'OVERRIDE';

  return (
    <div className="flex flex-1 flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-sm border border-[color:var(--color-border)] bg-[color:var(--color-surface)] p-6 text-center">
        {loading ? (
          <div className="flex flex-col items-center gap-3 py-6">
            <LoaderCircle className="h-8 w-8 animate-spin" style={{ color: 'var(--color-text-subtle)' }} />
            <p className="text-xs uppercase tracking-wider" style={{ ...MONO, color: 'var(--color-text-subtle)' }}>
              Verifying check-in...
            </p>
          </div>
        ) : result ? (
          <div className="space-y-3">
            {isSuccess ? (
              <CheckCircle2 className="mx-auto h-10 w-10" style={{ color: 'var(--color-status-valid)' }} />
            ) : (
              <AlertTriangle className="mx-auto h-10 w-10" style={{ color: 'var(--color-status-expired)' }} />
            )}
            <h2 className="text-lg font-bold" style={{ color: 'var(--color-text-strong)' }}>
              {isSuccess ? 'Checked In!' : 'Membership Expired'}
            </h2>
            <p className="text-xs" style={{ ...MONO, color: 'var(--color-text-muted)' }}>
              {result.memberName} · {result.planName}
              {result.session ? ` · ${result.session}` : ''}
            </p>
            {!isSuccess && (
              <p className="text-xs" style={{ color: 'var(--color-text-subtle)' }}>
                Please see a cashier at the front desk to renew your plan.
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <AlertTriangle className="mx-auto h-10 w-10" style={{ color: 'var(--color-status-expired)' }} />
            <h2 className="text-base font-bold" style={{ color: 'var(--color-text-strong)' }}>
              Check-in Unavailable
            </h2>
            <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
              {error}
            </p>
          </div>
        )}

        <Link
          href="/member"
          className="mt-6 inline-flex w-full items-center justify-center border py-2.5 text-[11px] uppercase tracking-[0.09em]"
          style={{ ...MONO, borderColor: 'var(--color-border-strong)', color: 'var(--color-text-strong)' }}
        >
          Back to Member Home
        </Link>
      </div>
    </div>
  );
}

export default function MemberCheckInPage() {
  return (
    <Suspense fallback={null}>
      <CheckInFromLinkInner />
    </Suspense>
  );
}
