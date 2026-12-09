import { create } from 'zustand';
import { persist } from 'zustand/middleware';

type UserRole = 'ADMIN' | 'CASHIER' | 'MEMBER';

interface SessionUser {
    id: string;
    email: string | null;
    role: UserRole;
    orgId: string;
}

interface AuthStore {
    accessToken: string | null;
    user: SessionUser | null;
    orgName: string | null;
    setSession: (token: string, user: SessionUser) => void;
    setAccessToken: (token: string) => void;
    setOrgName: (orgName: string) => void;
    clearSession: () => void;
}

export const useAuthStore = create<AuthStore>()(
    persist((set) => ({
        accessToken: null,
        user: null,
        orgName: null,
        setSession: (accessToken, user) => set({ accessToken, user }),
        setAccessToken: (accessToken) => set({ accessToken }),
        setOrgName: (orgName) => set({ orgName }),
        clearSession: () => set({ accessToken: null, user: null, orgName: null }),
    }), {
        name: 'gymsynk-auth',
        // never persist token — memory only. User & org metadata persist.
        partialize: (state) => ({ user: state.user, orgName: state.orgName }),
    })
)

export type { UserRole, SessionUser };
