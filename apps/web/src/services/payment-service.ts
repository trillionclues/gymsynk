import { api } from '@/lib/api';

export interface PaymentItem {
  id: string;
  memberName: string;
  amount: number;
  currency: string;
  paymentMethod: string;
  paymentStatus: string;
  externalRef: string | null;
  createdAt: string;
}

export interface PaymentPage {
  content: PaymentItem[];
  totalPages: number;
  totalElements: number;
  page: number;
  size: number;
}

export async function loadPayments(
  page = 0,
  size = 20,
  status?: string,
): Promise<PaymentPage> {
  const params: Record<string, string | number> = { page, size };
  if (status && status !== 'ALL') params.status = status;
  const res = await api.get<PaymentPage>('/payments', { params });
  return res.data;
}

export async function downloadPaymentReceipt(paymentId: string): Promise<void> {
  const res = await api.get<Blob>(`/payments/${paymentId}/receipt`, {
    responseType: 'blob',
  });
  const disposition = res.headers?.['content-disposition'] as string | undefined;
  const match = disposition?.match(/filename="?([^"]+)"?/i);
  const filename = match?.[1] || `REC-${paymentId.slice(0, 8).toUpperCase()}.pdf`;

  const url = window.URL.createObjectURL(res.data);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}
