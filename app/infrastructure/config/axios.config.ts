import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { Platform } from 'react-native';

import type { RefreshMobileResponse } from '../../domain';
import { TokenService } from '../services/auth/token.service';
import { AuthEventService } from '../services/auth/auth-event.service';
import {
  AuthSessionService,
  SessionChangedError,
  SessionExpiredError,
} from '../services/auth/auth-session.service';

declare module 'axios' {
  interface AxiosRequestConfig {
    authSessionVersion?: number;
  }
}

const HOST_NAME =
  Platform.OS === 'android'
    ? 'http://10.0.2.2:3000'
    : 'http://192.168.1.41:3000';

export const api = axios.create({
  baseURL: HOST_NAME,
  timeout: 5000,
  headers: { 'Content-Type': 'application/json' },
});

function isSessionEndpoint(url?: string) {
  const pathname = (url ?? '').split('?')[0];

  return [
    '/api/auth/login-mobile',
    '/api/auth/refresh-mobile',
    '/api/auth/logout-mobile',
  ].some(endpoint => pathname.endsWith(endpoint));
}

api.interceptors.request.use(async config => {
  const sessionVersion =
    config.authSessionVersion ?? AuthSessionService.getVersion();

  config.authSessionVersion = sessionVersion;

  if (isLogoutEndpoint(config.url)) return config;

  AuthSessionService.assertCurrent(sessionVersion);

  if (isSessionEndpoint(config.url)) return config;

  const accessToken = await TokenService.getAccessToken();

  AuthSessionService.assertCurrent(sessionVersion);

  if (accessToken) {
    config.headers.set('Authorization', `Bearer ${accessToken}`);
  } else {
    config.headers.delete('Authorization');
  }

  return config;
});

function isLogoutEndpoint(url?: string): boolean {
  return (url ?? '').split('?')[0].endsWith('/api/auth/logout-mobile');
}

type RefreshTask = {
  version: number;
  response: Promise<RefreshMobileResponse>;
  promise: Promise<RefreshMobileResponse>;
};

let refreshTask: RefreshTask | null = null;

async function expireSession(sessionVersion: number): Promise<void> {
  if (!AuthSessionService.isCurrent(sessionVersion)) return;

  try {
    await TokenService.clearTokens(sessionVersion);
  } catch {
    console.warn('Unable to clear stored authentication tokens.');
  }

  if (AuthSessionService.isCurrent(sessionVersion)) {
    AuthEventService.emit('session-expired');
  }
}

export function getPendingRefreshToken(
  sessionVersion: number,
): Promise<string | undefined> {
  if (refreshTask?.version !== sessionVersion) {
    return Promise.resolve(undefined);
  }

  return refreshTask.response.then(
    data => data.refreshToken,
    () => undefined,
  );
}

export function refreshMobileSession(
  sessionVersion = AuthSessionService.getVersion(),
): Promise<RefreshMobileResponse> {
  if (!AuthSessionService.isCurrent(sessionVersion)) {
    return Promise.reject(new SessionChangedError());
  }

  if (refreshTask?.version === sessionVersion) return refreshTask.promise;

  const response = (async () => {
    const refreshToken = await TokenService.getRefreshToken();

    AuthSessionService.assertCurrent(sessionVersion);

    if (!refreshToken) {
      throw new SessionExpiredError();
    }

    const { data } = await axios.post<RefreshMobileResponse>(
      `${HOST_NAME}/api/auth/refresh-mobile`,
      { refreshToken },
      { timeout: 5000 },
    );

    if (
      !data ||
      typeof data.accessToken !== 'string' ||
      !data.accessToken ||
      typeof data.refreshToken !== 'string' ||
      !data.refreshToken ||
      data.refreshToken === refreshToken ||
      typeof data.accessTokenExpiresIn !== 'number' ||
      !Number.isFinite(data.accessTokenExpiresIn) ||
      data.accessTokenExpiresIn <= 0 ||
      typeof data.refreshTokenExpiresIn !== 'number' ||
      !Number.isFinite(data.refreshTokenExpiresIn) ||
      data.refreshTokenExpiresIn <= 0
    ) {
      throw new Error('Invalid refresh response');
    }

    return data;
  })();

  const task: RefreshTask = {
    version: sessionVersion,
    response,
    promise: response
      .then(async data => {
        const saved = await TokenService.saveTokens(
          data.accessToken,
          data.refreshToken,
          sessionVersion,
        );

        if (!saved) throw new SessionChangedError();

        return data;
      })
      .catch(async (error: unknown) => {
        if (!AuthSessionService.isCurrent(sessionVersion)) throw error;

        if (
          error instanceof SessionExpiredError ||
          (axios.isAxiosError(error) && error.response?.status === 401)
        ) {
          await expireSession(sessionVersion);
        }

        throw error;
      })
      .finally(() => {
        if (refreshTask === task) refreshTask = null;
      }),
  };

  refreshTask = task;

  return task.promise;
}

api.interceptors.response.use(
  response => {
    if (!isLogoutEndpoint(response.config.url)) {
      AuthSessionService.assertCurrent(response.config.authSessionVersion!);
    }

    return response;
  },
  async (error: AxiosError) => {
    const originalRequest = error.config as
      | (InternalAxiosRequestConfig & { _retry?: boolean })
      | undefined;

    if (originalRequest && !isLogoutEndpoint(originalRequest.url)) {
      if (!AuthSessionService.isCurrent(originalRequest.authSessionVersion!)) {
        return Promise.reject(new SessionChangedError());
      }
    }

    if (
      !originalRequest ||
      error.response?.status !== 401 ||
      isSessionEndpoint(originalRequest.url)
    ) {
      return Promise.reject(error);
    }

    if (originalRequest._retry) {
      await expireSession(originalRequest.authSessionVersion!);
      return Promise.reject(error);
    }

    originalRequest._retry = true;

    const currentAccessToken = await TokenService.getAccessToken();
    const sessionVersion = originalRequest.authSessionVersion!;

    AuthSessionService.assertCurrent(sessionVersion);

    const sentAuthorization = originalRequest.headers.get('Authorization');

    if (
      currentAccessToken &&
      sentAuthorization !== `Bearer ${currentAccessToken}`
    ) {
      originalRequest.headers.set(
        'Authorization',
        `Bearer ${currentAccessToken}`,
      );

      return api(originalRequest);
    }

    const refreshed = await refreshMobileSession(sessionVersion);

    AuthSessionService.assertCurrent(sessionVersion);

    originalRequest.headers.set(
      'Authorization',
      `Bearer ${refreshed.accessToken}`,
    );

    return api(originalRequest);
  },
);
