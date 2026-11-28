import React, {
  PropsWithChildren,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { Alert } from 'react-native';

import { AuthContext } from './AuthContext';

import { AuthService } from '../../infrastructure/services/auth/auth.service';
import { TokenService } from '../../infrastructure/services/auth/token.service';
import { AuthEventService } from '../../infrastructure/services/auth/auth-event.service';
import { AuthSessionService } from '../../infrastructure/services/auth/auth-session.service';
import { PushNotificationService } from '../../infrastructure/services/push/push-notification.service';
import { getPendingRefreshToken } from '../../infrastructure/config/axios.config';
import { UserService } from '../../infrastructure/services/user.service';

import type { AuthStatus, AuthTokens, User } from '../../domain';
import { usePushRegistration } from '../hooks/push/usePushRegistration';

const AuthProvider = ({ children }: PropsWithChildren) => {
  const [status, setStatus] = useState<AuthStatus>('checking');
  const [sessionError, setSessionError] = useState<string>();
  const [tokens, setTokens] = useState<AuthTokens | undefined>(undefined);
  const [user, setUser] = useState<User | undefined>(undefined);
  const authStateRef = useRef<{ status: AuthStatus; user?: User }>({
    status: 'checking',
  });

  const { stopPushRegistration } = usePushRegistration(status, user?.id);
  const logoutTaskRef = useRef<Promise<void> | null>(null);
  const passwordUpdateRef = useRef<number | null>(null);
  const pendingExpirationRef = useRef(false);
  const sessionCheckRef = useRef<{ version: number } | null>(null);

  const endSession = useCallback(
    (revokeSession: boolean): Promise<void> => {
      if (logoutTaskRef.current) {
        return logoutTaskRef.current;
      }

      const pendingRefreshToken = getPendingRefreshToken(
        AuthSessionService.getVersion(),
      );
      const logoutVersion = AuthSessionService.beginLogout();
      passwordUpdateRef.current = null;
      pendingExpirationRef.current = false;
      const storedRefreshToken = TokenService.getRefreshToken();
      const clearingTokens = TokenService.clearTokens(logoutVersion);

      authStateRef.current = { status: 'unauthenticated' };
      setUser(undefined);
      setTokens(undefined);
      setStatus('unauthenticated');
      setSessionError(undefined);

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

  const changePassword = useCallback(
    async (
      currentPassword: string,
      newPassword: string,
      repeatNewPassword: string,
      sessionVersion: number,
    ) => {
      if (
        !AuthSessionService.isCurrent(sessionVersion) ||
        passwordUpdateRef.current !== null
      )
        return;
      passwordUpdateRef.current = sessionVersion;
      pendingExpirationRef.current = false;
      try {
        const result = await UserService.changeUserPassword(
          currentPassword,
          newPassword,
          repeatNewPassword,
          sessionVersion,
        );
        if (!AuthSessionService.isCurrent(sessionVersion)) return;
        if (result.success) {
          Alert.alert(
            'Password changed',
            'Sign in again with your new password. Your other sessions have also been signed out.',
          );
          await logoutLocal();
        }
        return result;
      } finally {
        if (passwordUpdateRef.current === sessionVersion) {
          passwordUpdateRef.current = null;
          const expired = pendingExpirationRef.current;
          pendingExpirationRef.current = false;
          if (expired && AuthSessionService.isCurrent(sessionVersion))
            await logoutLocal();
        }
      }
    },
    [logoutLocal],
  );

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
      setSessionError(undefined);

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
    if (
      !AuthSessionService.isCurrent(sessionVersion) ||
      sessionCheckRef.current?.version === sessionVersion ||
      (authStateRef.current.status !== 'checking' &&
        authStateRef.current.status !== 'unavailable')
    )
      return;

    const check = { version: sessionVersion };
    sessionCheckRef.current = check;
    authStateRef.current = { status: 'checking' };
    setStatus('checking');
    setSessionError(undefined);

    const showUnavailable = (statusCode?: number) => {
      authStateRef.current = { status: 'unavailable' };
      setStatus('unavailable');
      setSessionError(
        statusCode && statusCode >= 500
          ? 'The service is temporarily unavailable. Please try again.'
          : 'We could not verify your session. Check your connection and try again.',
      );
    };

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
        if (response.statusCode === 401) await logoutLocal();
        else showUnavailable(response.statusCode);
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
        showUnavailable();
      }
    } finally {
      if (sessionCheckRef.current === check) sessionCheckRef.current = null;
    }
  }, [logoutLocal]);

  useEffect(() => {
    checkAuthStatus();
  }, [checkAuthStatus]);

  useEffect(() => {
    const unsubscribe = AuthEventService.subscribe('session-expired', () => {
      if (passwordUpdateRef.current === AuthSessionService.getVersion()) {
        pendingExpirationRef.current = true;
        return;
      }
      logoutLocal();
    });

    return unsubscribe;
  }, [logoutLocal]);

  return (
    <AuthContext.Provider
      value={{
        status,
        sessionError,
        retrySession: checkAuthStatus,
        tokens,
        user,
        setUser,
        startSession,
        completeEmailVerification,
        logoutUser,
        changePassword,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export default AuthProvider;
