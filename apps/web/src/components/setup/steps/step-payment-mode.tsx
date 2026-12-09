'use client';

import { useState } from 'react';
import { CheckCircle2, KeyRound, LoaderCircle, XCircle } from 'lucide-react';
import { MONO } from '@/lib/constants';
import { testGatewayConnection, type GatewayTestResponse } from '@/services/setup-service';

type StepPaymentModeProps = {
  paymentMode: 'CASH_ONLY' | 'TRACK_AND_RECEIPT' | 'FULL_PROCESSING';
  setPaymentMode: (mode: 'CASH_ONLY' | 'TRACK_AND_RECEIPT' | 'FULL_PROCESSING') => void;
  gwProvider: 'PAYSTACK' | 'LEMONSQUEEZY' | 'FLUTTERWAVE';
  setGwProvider: (val: 'PAYSTACK' | 'LEMONSQUEEZY' | 'FLUTTERWAVE') => void;
  gwPublicKey: string;
  setGwPublicKey: (val: string) => void;
  gwSecretKey: string;
  setGwSecretKey: (val: string) => void;
  gwStoreId: string;
  setGwStoreId: (val: string) => void;
  gwEncryptionKey: string;
  setGwEncryptionKey: (val: string) => void;
  gwWebhookSecret: string;
  setGwWebhookSecret: (val: string) => void;
};

export function StepPaymentMode({
  paymentMode,
  setPaymentMode,
  gwProvider,
  setGwProvider,
  gwPublicKey,
  setGwPublicKey,
  gwSecretKey,
  setGwSecretKey,
  gwStoreId,
  setGwStoreId,
  gwEncryptionKey,
  setGwEncryptionKey,
  gwWebhookSecret,
  setGwWebhookSecret,
}: StepPaymentModeProps) {
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<GatewayTestResponse | null>(null);

  const modes: { id: 'CASH_ONLY' | 'TRACK_AND_RECEIPT' | 'FULL_PROCESSING'; title: string; badge: string; desc: string }[] = [
    {
      id: 'CASH_ONLY',
      title: 'Cash & Manual Payments',
      badge: 'Offline Friendly',
      desc: 'Cashiers record cash, POS, or direct bank transfer payments manually in the cashier desk.',
    },
    {
      id: 'TRACK_AND_RECEIPT',
      title: 'Track & Digital Receipts',
      badge: 'Recommended',
      desc: 'Record payments manually and automatically generate & email PDF receipts to members upon payment.',
    },
    {
      id: 'FULL_PROCESSING',
      title: 'Full Online Payment Processing',
      badge: 'Automated',
      desc: 'Enable self-serve member renewals and online card payments via Paystack, Flutterwave, or LemonSqueezy.',
    },
  ];

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await testGatewayConnection({
        provider: gwProvider,
        publicKey: gwPublicKey.trim() || undefined,
        secretKey: gwSecretKey.trim() || undefined,
        storeId: gwStoreId.trim() || undefined,
        encryptionKey: gwEncryptionKey.trim() || undefined,
        webhookSecret: gwWebhookSecret.trim() || undefined,
      });
      setTestResult(res);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setTestResult({
        success: false,
        provider: gwProvider,
        message: msg || 'Failed to validate gateway credentials.',
      });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="mb-2">
        <h3 className="text-lg font-bold text-[color:var(--color-text-strong)]">Payment &amp; Billing Mode</h3>
        <p className="text-xs text-[color:var(--color-text-subtle)]">How will this gym accept and process membership payments?</p>
      </div>

      {modes.map((mode) => (
        <div
          key={mode.id}
          onClick={() => setPaymentMode(mode.id)}
          className={`flex items-start gap-4 p-4 rounded-xl border cursor-pointer transition ${
            paymentMode === mode.id
              ? 'border-emerald-500 bg-emerald-500/10 ring-1 ring-emerald-500'
              : 'border-[color:var(--color-border)] bg-[color:var(--color-surface)] hover:border-[color:var(--color-border-strong)]'
          }`}
        >
          <div className={`mt-1 h-4 w-4 rounded-full border flex items-center justify-center shrink-0 ${
            paymentMode === mode.id ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-neutral-500'
          }`}>
            {paymentMode === mode.id && <div className="h-2 w-2 rounded-full bg-white" />}
          </div>
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-[color:var(--color-text-strong)]">{mode.title}</span>
              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[color:var(--color-surface-2)] text-[color:var(--color-text-muted)]" style={MONO}>
                {mode.badge}
              </span>
            </div>
            <p className="mt-1 text-xs text-[color:var(--color-text-subtle)]">{mode.desc}</p>
          </div>
        </div>
      ))}

      {/* Gateway Credential Input Form when FULL_PROCESSING selected */}
      {paymentMode === 'FULL_PROCESSING' && (
        <div className="mt-4 rounded-xl border border-[color:var(--color-border-strong)] bg-[color:var(--color-surface-2)] p-5 space-y-4 animate-in fade-in duration-200">
          <div className="flex items-center justify-between border-b border-[color:var(--color-border)] pb-3">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-emerald-500" />
              <h4 className="text-xs font-bold uppercase tracking-wider text-[color:var(--color-text-strong)]" style={MONO}>
                Online Gateway Credentials (Encrypted at Rest)
              </h4>
            </div>
            <button
              type="button"
              onClick={() => void handleTestConnection()}
              disabled={testing}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[color:var(--color-border-strong)] bg-[color:var(--color-surface)] px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-[color:var(--color-text-strong)] hover:border-emerald-500 disabled:opacity-50"
              style={MONO}
            >
              {testing && <LoaderCircle className="h-3.5 w-3.5 animate-spin" />}
              Test Connection
            </button>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[color:var(--color-text-subtle)] mb-1" style={MONO}>
              Gateway Provider *
            </label>
            <select
              value={gwProvider}
              onChange={(e) => {
                setGwProvider(e.target.value as 'PAYSTACK' | 'LEMONSQUEEZY' | 'FLUTTERWAVE');
                setTestResult(null);
              }}
              className="w-full rounded-xl border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-3 py-2 text-xs font-bold outline-none"
            >
              <option value="PAYSTACK">Paystack (Nigeria / W. Africa)</option>
              <option value="FLUTTERWAVE">Flutterwave (Pan-Africa)</option>
              <option value="LEMONSQUEEZY">LemonSqueezy (Global Merchant of Record)</option>
            </select>
          </div>

          {gwProvider === 'LEMONSQUEEZY' ? (
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-semibold text-[color:var(--color-text-subtle)] mb-1" style={MONO}>
                  API Key *
                </label>
                <input
                  type="password"
                  value={gwSecretKey}
                  onChange={(e) => setGwSecretKey(e.target.value)}
                  placeholder="eyJ0eXAiOiJKV1Qi..."
                  className="w-full rounded-xl border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-3 py-2 text-xs outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[color:var(--color-text-subtle)] mb-1" style={MONO}>
                  Store ID *
                </label>
                <input
                  type="text"
                  value={gwStoreId}
                  onChange={(e) => setGwStoreId(e.target.value)}
                  placeholder="12345"
                  className="w-full rounded-xl border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-3 py-2 text-xs outline-none"
                />
              </div>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-semibold text-[color:var(--color-text-subtle)] mb-1" style={MONO}>
                  Public Key *
                </label>
                <input
                  type="text"
                  value={gwPublicKey}
                  onChange={(e) => setGwPublicKey(e.target.value)}
                  placeholder={gwProvider === 'FLUTTERWAVE' ? 'FLWPUBK_TEST-...' : 'pk_test_...'}
                  className="w-full rounded-xl border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-3 py-2 text-xs outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[color:var(--color-text-subtle)] mb-1" style={MONO}>
                  Secret Key *
                </label>
                <input
                  type="password"
                  value={gwSecretKey}
                  onChange={(e) => setGwSecretKey(e.target.value)}
                  placeholder={gwProvider === 'FLUTTERWAVE' ? 'FLWSECK_TEST-...' : 'sk_test_...'}
                  className="w-full rounded-xl border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-3 py-2 text-xs outline-none"
                />
              </div>
            </div>
          )}

          {gwProvider === 'FLUTTERWAVE' && (
            <div>
              <label className="block text-[11px] font-semibold text-[color:var(--color-text-subtle)] mb-1" style={MONO}>
                Encryption Key (Optional)
              </label>
              <input
                type="password"
                value={gwEncryptionKey}
                onChange={(e) => setGwEncryptionKey(e.target.value)}
                placeholder="FLWSECK_TEST..."
                className="w-full rounded-xl border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-3 py-2 text-xs outline-none"
              />
            </div>
          )}

          <div>
            <label className="block text-[11px] font-semibold text-[color:var(--color-text-subtle)] mb-1" style={MONO}>
              {gwProvider === 'FLUTTERWAVE' ? 'Webhook Secret Hash (Optional)' : 'Webhook Signing Secret (Optional)'}
            </label>
            <input
              type="text"
              value={gwWebhookSecret}
              onChange={(e) => setGwWebhookSecret(e.target.value)}
              placeholder="whsec_..."
              className="w-full rounded-xl border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-3 py-2 text-xs outline-none"
            />
          </div>

          {testResult && (
            <div
              className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-xs ${
                testResult.success
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                  : 'border-red-500/40 bg-red-500/10 text-red-500'
              }`}
            >
              {testResult.success ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <XCircle className="h-4 w-4 shrink-0" />
              )}
              <span>{testResult.message}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
