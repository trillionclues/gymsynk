import { api } from '@/lib/api';

export type CheckInResponse = {
  checkInId: string;
  memberId: string;
  memberName: string;
  memberNumber: string;
  planName: string;
  session: string;
  status: string;
};

export type DeskQrResponse = {
  token: string;
  qrUrl: string;
  qrBase64: string;
  ttlSeconds: number;
};

export type CheckInOtpRequestResponse = {
  memberId: string;
  memberName: string;
  memberNumber: string;
  maskedEmail: string;
};

export async function getDeskQr(locationId: string, origin?: string) {
  const { data } = await api.get<DeskQrResponse>('/checkin/desk-qr', {
    params: { locationId, origin },
  });
  return data;
}

export async function selfCheckIn(token: string) {
  const { data } = await api.post<CheckInResponse>('/checkin/self', { token });
  return data;
}

export async function requestCheckInOtp(identifier: string) {
  const { data } = await api.post<CheckInOtpRequestResponse>('/checkin/otp/request', { identifier });
  return data;
}

export async function verifyCheckInOtp(memberId: string, locationId: string, code: string) {
  const { data } = await api.post<CheckInResponse>('/checkin/otp/verify', { memberId, locationId, code });
  return data;
}

export async function validateQrToken(token: string, locationId: string) {
  const { data } = await api.post<CheckInResponse>('/checkin/validate', { token, locationId });
  return data;
}

export async function manualCheckIn(memberId: string, locationId: string, overrideReason?: string) {
  const { data } = await api.post<CheckInResponse>(
    '/checkin/manual',
    { memberId, locationId, overrideReason },
    { headers: overrideReason ? { 'X-Override': 'true' } : undefined },
  );
  return data;
}
