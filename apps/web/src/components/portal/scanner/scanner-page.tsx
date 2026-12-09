'use client';

import { LoaderCircle, MapPin, QrCode, RefreshCw } from 'lucide-react';
import { ScannerControls } from './scanner-controls';
import { ScannerResultOverlay } from './scanner-result-overlay';
import { useScannerStation } from '@/hooks/use-scanner-station';
import { cn } from '@/lib/utils';

export function ScannerPage() {
  const station = useScannerStation();
  const activeLocation = station.locations.find((l) => l.id === station.locationId);
  const ttlTotal = station.deskQr?.ttlSeconds ?? 120;
  const ttlPct = Math.max(0, Math.min(100, (station.deskQrTtl / ttlTotal) * 100));

  const statusText = station.busy
    ? 'Processing check-in…'
    : station.locationId
    ? 'Active — members can scan this QR'
    : 'Choose a location first';

  const statusColor = station.busy
    ? 'text-[color:var(--color-status-override)]'
    : station.locationId
    ? 'text-[color:var(--color-status-valid)]'
    : 'text-[color:var(--color-text-muted)]';

  return (
    <div className="space-y-5 animate-fade-up">
      {/* Page header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pb-3 border-b border-[color:var(--color-border)]">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[color:var(--color-text-strong)] sm:text-2xl">
            Check-in Station
          </h1>
          <p className="text-xs text-[color:var(--color-text-muted)] mt-0.5">
            Display this rotating QR for members to scan, or check in via OTP / member number
          </p>
        </div>

        {activeLocation && (
          <div className="flex items-center gap-2 rounded-xl border border-[color:var(--color-border)] bg-[color:var(--color-surface-2)] px-3 py-1.5 text-xs font-semibold text-[color:var(--color-text-strong)] shrink-0">
            <MapPin className="h-3.5 w-3.5 text-[color:var(--color-accent)]" />
            <span>{activeLocation.name}</span>
            <span className="h-1.5 w-1.5 rounded-full bg-[color:var(--color-status-valid)] animate-pulse ml-1" />
          </div>
        )}
      </div>

      {station.error ? (
        <div className="flex items-center justify-between rounded-xl border border-[color:var(--color-status-expired-bg)] bg-[color:var(--color-status-expired-bg)] px-4 py-3 text-sm text-[color:var(--color-status-expired)]">
          <span>{station.error}</span>
          <button
            type="button"
            onClick={station.clearError}
            className="ml-4 text-xs underline opacity-70 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      <section className="grid gap-4 xl:grid-cols-[1.25fr_0.75fr]">
        <div className="space-y-3">
          {/* Desk QR Card */}
          <div className="flex flex-col items-center justify-center rounded-2xl border border-[color:var(--color-border)] bg-[color:var(--color-surface)] p-6 sm:p-8 shadow-[0_4px_16px_var(--color-shadow-md)]">
            <div className="mb-4 flex w-full items-center justify-between">
              <div className="flex items-center gap-2">
                <QrCode className="h-4 w-4 text-[color:var(--color-accent)]" />
                <span className="text-xs font-semibold uppercase tracking-wider text-[color:var(--color-text-muted)]">
                  Member Scan QR
                </span>
              </div>
              <button
                type="button"
                onClick={() => void station.refreshDeskQr()}
                disabled={!station.locationId || station.loadingDeskQr}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[color:var(--color-border)] px-2.5 py-1 text-xs font-medium text-[color:var(--color-text-muted)] hover:border-[color:var(--color-border-strong)] hover:text-[color:var(--color-text-strong)] disabled:opacity-50"
              >
                <RefreshCw className={cn('h-3.5 w-3.5', station.loadingDeskQr && 'animate-spin')} />
                Refresh
              </button>
            </div>

            <div className="flex h-[280px] w-[280px] items-center justify-center rounded-2xl border border-[color:var(--color-border)] bg-white p-4 sm:h-[320px] sm:w-[320px]">
              {!station.locationId ? (
                <p className="text-center text-xs text-neutral-500">Select a location to display QR</p>
              ) : station.loadingDeskQr && !station.deskQr ? (
                <LoaderCircle className="h-8 w-8 animate-spin text-neutral-400" />
              ) : station.deskQr ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={station.deskQr.qrBase64}
                  alt="Desk check-in QR code"
                  className="h-full w-full object-contain"
                />
              ) : null}
            </div>

            <div className="mt-5 w-full max-w-[320px] space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[color:var(--color-text-muted)]">
                <span>Auto-rotates in</span>
                <span className="font-mono font-semibold text-[color:var(--color-text-strong)]">
                  {station.deskQrTtl}s
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[color:var(--color-surface-2)]">
                <div
                  className="h-full bg-[color:var(--color-accent)] transition-all duration-1000"
                  style={{ width: `${ttlPct}%` }}
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-5 py-3.5 shadow-xs">
            <div className="flex items-center gap-3">
              <div
                className={cn(
                  'h-2.5 w-2.5 rounded-full',
                  station.busy
                    ? 'bg-[color:var(--color-status-override)] animate-pulse'
                    : station.locationId
                    ? 'bg-[color:var(--color-status-valid)]'
                    : 'bg-[color:var(--color-status-wrong)]',
                )}
              />
              <div>
                <p className="text-sm font-semibold text-[color:var(--color-text-strong)]">
                  Check-in Station Status
                </p>
                <p className={cn('text-xs font-medium', statusColor)}>{statusText}</p>
              </div>
            </div>
            <span className="hidden text-xs text-[color:var(--color-text-muted)] sm:inline">
              OTP &amp; manual fallback ready
            </span>
          </div>
        </div>

        <ScannerControls
          locations={station.locations}
          loadingLocations={station.loadingLocations}
          locationId={station.locationId}
          onLocationChange={station.setLocationId}
          otpIdentifier={station.otpIdentifier}
          onOtpIdentifierChange={station.setOtpIdentifier}
          otpTarget={station.otpTarget}
          otpCode={station.otpCode}
          onOtpCodeChange={station.setOtpCode}
          onRequestOtp={() => void station.requestOtp()}
          onVerifyOtp={() => void station.verifyOtp()}
          onResetOtp={station.resetOtp}
          manualMemberNumber={station.manualMemberNumber}
          onManualMemberNumberChange={station.setManualMemberNumber}
          overrideReason={station.overrideReason}
          onOverrideReasonChange={station.setOverrideReason}
          onManualCheckIn={() => void station.submitManual()}
          onOverrideCheckIn={() => void station.submitOverride()}
          busy={station.busy}
          canOverride={station.result?.status === 'EXPIRED_PLAN'}
        />
      </section>

      <ScannerResultOverlay result={station.result} onDismiss={station.clearResult} />
    </div>
  );
}
