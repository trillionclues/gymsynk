import { Suspense } from 'react';
import { MemberLoginPage } from '@/components/member/member-login-page';

export default function MemberLoginRoute() {
  return (
    <Suspense fallback={null}>
      <MemberLoginPage />
    </Suspense>
  );
}
