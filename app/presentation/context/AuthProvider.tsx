import React, {
  PropsWithChildren,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

import { AuthContext } from './AuthContext';

import { AuthService } from '../../infrastructure/services/auth/auth.service';
import { TokenService } from '../../infrastructure/services/auth/token.service';
import { AuthEventService } from '../../infrastructure/services/auth/auth-event.service';
import { AuthSessionService } from '../../infrastructure/services/auth/auth-session.service';
import { PushNotificationService } from '../../infrastructure/services/push/push-notification.service';
import { getPendingRefreshToken } from '../../infrastructure/config/axios.config';

import type { AuthStatus, AuthTokens, User } from '../../domain';
import { usePushRegistration } from '../hooks/push/usePushRegistration';

const AuthProvider = ({ children }: PropsWithChildren) => {
  const [status, setStatus] = useState<AuthStatus>('checking');
  const [tokens, setTokens] = useState<AuthTokens | undefined>(undefined);
  const [user, setUser] = useState<User | undefined>(undefined);
  const authStateRef = useRef<{ status: AuthStatus; user?: User }>({
    status: 'checking',
  });

  const { stopPushRegistration } = usePushRegistration(status, user?.id);
  const logoutTaskRef = useRef<Promise<void> | null>(null);

  const endSession = useCallback(
    (revokeSession: boolean): Promise<void> => {
      if (logoutTaskRef.current) {
        return logoutTaskRef.current;
      }

      const pendingRefreshToken = getPendingRefreshToken(
        AuthSessionService.getVersion(),
      );
      const logoutVersion = AuthSessionService.beginLogout();
      const storedRefreshToken = TokenService.getRefreshToken();
      const clearingTokens = TokenService.clearTokens(logoutVersion);

      authStateRef.current = { status: 'unauthenticated' };
      setUser(undefined);
      setTokens(undefined);
      setStatus('unauthenticated');

      const task = (async () => {
        try {
          const [storedToken] = await Promise.all([
            storedRefreshToken,
            clearingTokens,
            stopPushRegistration(),
          ]);
          const refreshedToken = await pendingRefreshToken;

          if (revokeSession) {
            const refreshToken = refreshedToken ?? storedToken;

            if (refreshToken) {
              const response = await AuthService.logout(refreshToken);

              if (!response.success) {
                console.warn('Unable to revoke the session on the server.');
              }
            }
          }
        } catch {
          console.warn('Unable to complete the remote logout.');
        } finally {
          try {
            await clearingTokens;
          } catch {
            console.warn('Unable to clear stored authentication tokens.');
          }

          try {
            await PushNotificationService.deleteDeviceToken();
          } catch {
            console.warn('Unable to delete the push token.');
          } finally {
            AuthSessionService.completeLogout(logoutVersion);
          }
        }
      })();

      logoutTaskRef.current = task;

      task.then(
        () => {
          logoutTaskRef.current = null;
        },
        () => {
          logoutTaskRef.current = null;
        },
      );

      return task;
    },
    [stopPushRegistration],
  );

  const logoutLocal = useCallback(() => endSession(false), [endSession]);

  const logoutUser = useCallback(() => endSession(true), [endSession]);

  const startSession = useCallback(
    async (
      nextUser: User,
      nextTokens: AuthTokens,
      sessionVersion: number,
    ): Promise<boolean> => {
      const saved = await TokenService.saveTokens(
        nextTokens.access,
        nextTokens.refresh,
        sessionVersion,
      );

      if (!saved || !AuthSessionService.isCurrent(sessionVersion)) return false;

      const nextStatus = nextUser.isEmailVerified
        ? 'authenticated'
        : 'needs-email-verification';

      authStateRef.current = { status: nextStatus, user: nextUser };
      setTokens(nextTokens);
      setUser(nextUser);
      setStatus(nextStatus);

      return true;
    },
    [],
  );

  const completeEmailVerification = useCallback(
    (userId: string, sessionVersion: number): boolean => {
      const current = authStateRef.current;

      if (
        !AuthSessionService.isCurrent(sessionVersion) ||
        current.status !== 'needs-email-verification' ||
        current.user?.id !== userId
      ) {
        return false;
      }

      const verifiedUser = { ...current.user, isEmailVerified: true };

      authStateRef.current = { status: 'authenticated', user: verifiedUser };
      setUser(verifiedUser);
      setStatus('authenticated');

      return true;
    },
    [],
  );

  const checkAuthStatus = useCallback(async () => {
    const sessionVersion = AuthSessionService.getVersion();

    try {
      const accessToken = await TokenService.getAccessToken();
      const refreshToken = await TokenService.getRefreshToken();

      if (!AuthSessionService.isCurrent(sessionVersion)) return;

      if (!accessToken || !refreshToken) {
        await logoutLocal();
        return;
      }

      const response = await AuthService.checkStatus(sessionVersion);

      if (!AuthSessionService.isCurrent(sessionVersion)) return;

      if (!response.success || !response.data) {
        await logoutLocal();
        return;
      }

      const checkedUser = response.data;

      const currentAccessToken = await TokenService.getAccessToken();
      const currentRefreshToken = await TokenService.getRefreshToken();

      if (!AuthSessionService.isCurrent(sessionVersion)) return;

      if (!currentAccessToken || !currentRefreshToken) {
        await logoutLocal();
        return;
      }

      const nextStatus = checkedUser.isEmailVerified
        ? 'authenticated'
        : 'needs-email-verification';

      authStateRef.current = { status: nextStatus, user: checkedUser };
      setUser(checkedUser);
      setTokens({
        access: currentAccessToken,
        refresh: currentRefreshToken,
      });

      setStatus(nextStatus);
    } catch (error) {
      if (AuthSessionService.isCurrent(sessionVersion)) {
        await logoutLocal();
      }
    }
  }, [logoutLocal]);

  useEffect(() => {
    checkAuthStatus();
  }, [checkAuthStatus]);

  useEffect(() => {
    const unsubscribe = AuthEventService.subscribe(
      'session-expired',
      logoutLocal,
    );

    return unsubscribe;
  }, [logoutLocal]);

  return (
    <AuthContext.Provider
      value={{
        status,
        tokens,
        user,
        setUser,
        startSession,
        completeEmailVerification,
        logoutUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export default AuthProvider;
