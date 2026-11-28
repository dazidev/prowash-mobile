import { createContext } from 'react';

//* tipiado.
import type {
  AuthStatus,
  AuthTokens,
  PasswordChanged,
  ServiceResponse,
  User,
} from '../../domain';

export interface AuthState {
  status: AuthStatus;
  sessionError?: string;
  retrySession: () => Promise<void>;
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
  changePassword: (
    currentPassword: string,
    newPassword: string,
    repeatNewPassword: string,
    sessionVersion: number,
  ) => Promise<ServiceResponse<PasswordChanged> | undefined>;
}

export const AuthContext = createContext<AuthState>({
  status: 'checking',
  retrySession: async () => {},
  tokens: undefined,
  user: undefined,
  setUser: () => {},
  startSession: async () => false,
  completeEmailVerification: () => false,
  logoutUser: async () => {},
  changePassword: async () => undefined,
});
