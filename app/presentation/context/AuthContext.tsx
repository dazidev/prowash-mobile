import { createContext } from 'react';

//* tipiado.
import type { AuthStatus, AuthTokens, User } from '../../domain';

export interface AuthState {
  status: AuthStatus;
  tokens?: AuthTokens | undefined;
  user?: User | undefined;
  setUser: (user: User | undefined) => void;
  startSession: (
    user: User,
    tokens: AuthTokens,
    sessionVersion: number,
  ) => Promise<boolean>;
  completeEmailVerification: (
    userId: string,
    sessionVersion: number,
  ) => boolean;
  logoutUser: () => Promise<void>;
}

export const AuthContext = createContext<AuthState>({
  status: 'checking',
  tokens: undefined,
  user: undefined,
  setUser: () => {},
  startSession: async () => false,
  completeEmailVerification: () => false,
  logoutUser: async () => {},
});
