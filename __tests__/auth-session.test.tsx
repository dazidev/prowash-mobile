import React, { useContext } from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import * as Keychain from 'react-native-keychain';

import AuthProvider from '../app/presentation/context/AuthProvider';
import {
  AuthContext,
  type AuthState,
} from '../app/presentation/context/AuthContext';
import { useEmailVerifyViewModel } from '../app/presentation/viewmodels/auth/EmailVerifyViewModel';
import { AuthService } from '../app/infrastructure/services/auth/auth.service';
import { TokenService } from '../app/infrastructure/services/auth/token.service';
import {
  AuthSessionService,
  SessionChangedError,
} from '../app/infrastructure/services/auth/auth-session.service';
import {
  api,
  refreshMobileSession,
} from '../app/infrastructure/config/axios.config';
import type { User } from '../app/domain';

const mockStorage = new Map<string, string>();
const mockStopPushRegistration = jest.fn(async () => {});

jest.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
jest.mock('react-native-keychain', () => ({
  STORAGE_TYPE: { AES_GCM_NO_AUTH: 'KeystoreAESGCM_NoAuth' },
  setGenericPassword: jest.fn(async (_name, password, options) => {
    mockStorage.set(options.service, password);
    return { service: options.service, storage: 'mock' };
  }),
  getGenericPassword: jest.fn(async options => {
    const password = mockStorage.get(options.service);
    return password ? { username: options.service, password } : false;
  }),
  resetGenericPassword: jest.fn(async options => {
    mockStorage.delete(options.service);
    return true;
  }),
}));
jest.mock('../app/presentation/hooks/push/usePushRegistration', () => ({
  usePushRegistration: () => ({
    stopPushRegistration: mockStopPushRegistration,
  }),
}));
jest.mock(
  '../app/infrastructure/services/push/push-notification.service',
  () => ({
    PushNotificationService: { deleteDeviceToken: jest.fn(async () => {}) },
  }),
);
jest.mock('../app/infrastructure/services/auth/device.service', () => ({
  DeviceService: {
    getOrCreateDeviceId: async () => 'test-device',
    getDeviceInfo: async () => 'test-device-info',
  },
}));

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const user: User = {
  id: 'user-a',
  name: 'Test',
  lastname: 'User',
  email: 'test@example.com',
  phoneNumber: '',
  isEmailVerified: true,
  isPhoneMumberVerified: false,
  roles: ['USER'],
  status: 'ACTIVE',
};
const rotatedTokens = {
  accessToken: 'rotated-access',
  refreshToken: 'rotated-refresh',
  accessTokenExpiresIn: 1200,
  refreshTokenExpiresIn: 604800,
};

function response(config: InternalAxiosRequestConfig, data: unknown) {
  return { config, data, status: 200, statusText: 'OK', headers: {} };
}

function unauthorized(config: InternalAxiosRequestConfig) {
  return new AxiosError(
    'Expired access token',
    'ERR_BAD_REQUEST',
    config,
    {},
    {
      ...response(config, {}),
      status: 401,
    },
  );
}

let tree: ReactTestRenderer.ReactTestRenderer | undefined;
let auth: AuthState;
let verification: ReturnType<typeof useEmailVerifyViewModel>;

function VerificationProbe() {
  verification = useEmailVerifyViewModel();
  return null;
}

function Probe() {
  auth = useContext(AuthContext);
  return auth.status === 'needs-email-verification' ? (
    <VerificationProbe />
  ) : null;
}

async function renderProvider() {
  await act(async () => {
    tree = ReactTestRenderer.create(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
  });
}

beforeEach(async () => {
  const version = AuthSessionService.beginLogout();
  await TokenService.clearTokens(version);
  AuthSessionService.completeLogout(version);
  jest.clearAllMocks();
  const adapter = jest.fn(async (config: InternalAxiosRequestConfig) => {
    if (config.url === '/api/auth/check-status') return response(config, user);
    if (config.url === '/api/auth/logout-mobile') return response(config, {});
    throw new Error(`Unexpected request: ${config.url}`);
  });
  axios.defaults.adapter = adapter;
  api.defaults.adapter = adapter;
  await TokenService.saveTokens(
    'initial-access',
    'initial-refresh',
    AuthSessionService.getVersion(),
  );
});

afterEach(async () => {
  if (tree) {
    await act(async () => tree?.unmount());
    tree = undefined;
  }
});

test('logout immediately hides the app and revokes a pending refresh with its rotated token', async () => {
  const started = deferred<void>();
  const refreshResponse = deferred<ReturnType<typeof response>>();
  let refreshConfig!: InternalAxiosRequestConfig;
  axios.defaults.adapter = jest.fn(config => {
    refreshConfig = config;
    started.resolve();
    return refreshResponse.promise;
  });
  await renderProvider();
  const refreshing = refreshMobileSession().catch(error => error);
  await started.promise;
  let loggingOut!: Promise<void>;
  await act(async () => {
    loggingOut = auth.logoutUser();
  });
  expect(auth.status).toBe('unauthenticated');
  expect(auth.user).toBeUndefined();
  expect(await TokenService.getRefreshToken()).toBeNull();
  expect(AuthSessionService.beginAuthentication()).toBeNull();
  await act(async () => {
    refreshResponse.resolve(response(refreshConfig, rotatedTokens));
    await loggingOut;
  });
  expect(await refreshing).toBeInstanceOf(SessionChangedError);
  expect(await TokenService.getAccessToken()).toBeNull();
  expect(await TokenService.getRefreshToken()).toBeNull();
  const calls = jest.mocked(api.defaults.adapter as jest.Mock).mock.calls;
  const logout = calls.find(
    ([config]) => config.url === '/api/auth/logout-mobile',
  )![0];
  expect(JSON.parse(logout.data)).toEqual({ refreshToken: 'rotated-refresh' });
  expect(AuthSessionService.beginAuthentication()).not.toBeNull();
});

test('logout still clears local tokens if remote revocation fails', async () => {
  const originalAdapter = api.defaults.adapter as (
    config: InternalAxiosRequestConfig,
  ) => Promise<ReturnType<typeof response>>;
  api.defaults.adapter = config =>
    config.url === '/api/auth/logout-mobile'
      ? Promise.reject(unauthorized(config))
      : originalAdapter(config);
  await renderProvider();
  await act(async () => auth.logoutUser());
  expect(auth.status).toBe('unauthenticated');
  expect(await TokenService.getRefreshToken()).toBeNull();
});

test('token deletion runs after an already pending Keychain write', async () => {
  const entered = deferred<void>();
  const release = deferred<void>();
  jest
    .mocked(Keychain.setGenericPassword)
    .mockImplementationOnce(async (_name, password, options) => {
      entered.resolve();
      await release.promise;
      mockStorage.set(options!.service!, password);
      return {
        service: options!.service!,
        storage: Keychain.STORAGE_TYPE.AES_GCM_NO_AUTH,
      };
    });
  const saving = TokenService.saveTokens(
    'pending-access',
    'pending-refresh',
    AuthSessionService.getVersion(),
  );
  await entered.promise;
  const version = AuthSessionService.beginLogout();
  const clearing = TokenService.clearTokens(version);
  release.resolve();
  expect(await saving).toBe(false);
  await clearing;
  expect(await TokenService.getAccessToken()).toBeNull();
  expect(await TokenService.getRefreshToken()).toBeNull();
  AuthSessionService.completeLogout(version);
});

test('an old refresh failure cannot clear a newer account session', async () => {
  const entered = deferred<void>();
  const pending = deferred<ReturnType<typeof response>>();
  let refreshConfig!: InternalAxiosRequestConfig;
  axios.defaults.adapter = config => {
    refreshConfig = config;
    entered.resolve();
    return pending.promise;
  };
  const refreshing = refreshMobileSession().catch(error => error);
  await entered.promise;
  const version = AuthSessionService.beginAuthentication()!;
  await TokenService.saveTokens(
    'account-b-access',
    'account-b-refresh',
    version,
  );
  pending.reject(unauthorized(refreshConfig));
  await refreshing;
  expect(await TokenService.getAccessToken()).toBe('account-b-access');
  expect(await TokenService.getRefreshToken()).toBe('account-b-refresh');
});

test.each([200, 401])(
  'a late %s response from an old session is discarded without retrying as another account',
  async status => {
    const entered = deferred<void>();
    const pending = deferred<ReturnType<typeof response>>();
    let config!: InternalAxiosRequestConfig;
    const adapter = jest.fn(request => {
      config = request;
      entered.resolve();
      return pending.promise;
    });
    api.defaults.adapter = adapter;
    const request = api.get('/api/user/quotes').catch(error => error);
    await entered.promise;
    const version = AuthSessionService.beginAuthentication()!;
    await TokenService.saveTokens(
      'account-b-access',
      'account-b-refresh',
      version,
    );
    if (status === 401) pending.reject(unauthorized(config));
    else pending.resolve(response(config, [{ id: 'account-a-quote' }]));
    expect(await request).toBeInstanceOf(SessionChangedError);
    expect(adapter).toHaveBeenCalledTimes(1);
    expect(config.headers.get('Authorization')).toBe('Bearer initial-access');
  },
);

test('concurrent expired requests share one refresh and retry with current tokens', async () => {
  const refreshAdapter = jest.fn(async config =>
    response(config, rotatedTokens),
  );
  axios.defaults.adapter = refreshAdapter;
  const adapter = jest.fn(async config => {
    if (config.headers.get('Authorization') === 'Bearer initial-access')
      throw unauthorized(config);
    return response(config, []);
  });
  api.defaults.adapter = adapter;
  await Promise.all([api.get('/api/user/quotes'), api.get('/api/user/houses')]);
  expect(refreshAdapter).toHaveBeenCalledTimes(1);
  expect(adapter).toHaveBeenCalledTimes(4);
  expect(await TokenService.getAccessToken()).toBe('rotated-access');
});

test('a pending email confirmation cannot authenticate after cancelling verification', async () => {
  const pending = deferred<{ success: boolean }>();
  const confirm = jest
    .spyOn(AuthService, 'confirmCode')
    .mockReturnValueOnce(pending.promise);
  await renderProvider();
  const version = AuthSessionService.beginAuthentication()!;
  await act(async () => {
    await auth.startSession(
      { ...user, isEmailVerified: false },
      { access: 'unverified-access', refresh: 'unverified-refresh' },
      version,
    );
  });
  await act(async () => {
    for (let index = 1; index <= 6; index++)
      verification.handleValidate(`param${index}` as 'param1', String(index));
  });
  let confirming!: Promise<void>;
  await act(async () => {
    confirming = verification.handleConfirm();
  });
  await act(async () => auth.logoutUser());
  await act(async () => {
    pending.resolve({ success: true });
    await confirming;
  });
  expect(auth.status).toBe('unauthenticated');
  expect(auth.user).toBeUndefined();
  expect(await TokenService.getRefreshToken()).toBeNull();
  confirm.mockRestore();
});

test('a stale verification cannot authenticate a newly signed-in account', async () => {
  await renderProvider();
  const oldVersion = AuthSessionService.getVersion();
  const newVersion = AuthSessionService.beginAuthentication()!;
  await act(async () => {
    await auth.startSession(
      { ...user, id: 'user-b', isEmailVerified: false },
      { access: 'b-access', refresh: 'b-refresh' },
      newVersion,
    );
  });
  expect(auth.completeEmailVerification(user.id, oldVersion)).toBe(false);
  expect(auth.completeEmailVerification(user.id, newVersion)).toBe(false);
  expect(auth.status).toBe('needs-email-verification');
  expect(auth.user?.id).toBe('user-b');
});

test('a current email confirmation completes through the API normally', async () => {
  await renderProvider();
  const version = AuthSessionService.beginAuthentication()!;
  await act(async () => {
    await auth.startSession(
      { ...user, isEmailVerified: false },
      { access: 'unverified-access', refresh: 'unverified-refresh' },
      version,
    );
  });
  api.defaults.adapter = async config => response(config, {});
  await act(async () => {
    (
      ['param1', 'param2', 'param3', 'param4', 'param5', 'param6'] as const
    ).forEach((field, index) =>
      verification.handleValidate(field, String(index + 1)),
    );
  });
  await act(async () => verification.handleConfirm());
  expect(auth.status).toBe('authenticated');
  expect(auth.user?.isEmailVerified).toBe(true);
  expect(await TokenService.getRefreshToken()).toBe('unverified-refresh');
});

test('a late login cannot replace the current account or its tokens', async () => {
  await renderProvider();
  const started = deferred<void>();
  const pending = deferred<ReturnType<typeof response>>();
  let config!: InternalAxiosRequestConfig;
  api.defaults.adapter = request => {
    config = request;
    started.resolve();
    return pending.promise;
  };
  const oldVersion = AuthSessionService.beginAuthentication()!;
  const oldLogin = AuthService.login(
    'test@example.com',
    'ExamplePassword1!',
    oldVersion,
  );
  await started.promise;
  const newVersion = AuthSessionService.beginAuthentication()!;
  await act(async () => {
    await auth.startSession(
      { ...user, id: 'user-b' },
      { access: 'b-access', refresh: 'b-refresh' },
      newVersion,
    );
    pending.resolve(
      response(config, {
        user,
        tokens: { access: 'a-access', refresh: 'a-refresh' },
      }),
    );
    await oldLogin;
    expect(
      await auth.startSession(
        user,
        { access: 'a-access', refresh: 'a-refresh' },
        oldVersion,
      ),
    ).toBe(false);
  });
  expect((await oldLogin).success).toBe(false);
  expect(auth.user?.id).toBe('user-b');
  expect(await TokenService.getRefreshToken()).toBe('b-refresh');
});

test('current login and email confirmation still authenticate normally', async () => {
  await renderProvider();
  const version = AuthSessionService.beginAuthentication()!;
  api.defaults.adapter = async config =>
    response(config, {
      user: { ...user, isEmailVerified: false },
      tokens: { access: 'login-access', refresh: 'login-refresh' },
    });
  const login = await AuthService.login(
    'test@example.com',
    'ExamplePassword1!',
    version,
  );
  expect(login.success).toBe(true);
  await act(async () => {
    await auth.startSession(login.data!.user, login.data!.tokens, version);
  });
  expect(auth.status).toBe('needs-email-verification');
  await act(async () => {
    expect(auth.completeEmailVerification(user.id, version)).toBe(true);
  });
  expect(auth.status).toBe('authenticated');
  expect(auth.user?.isEmailVerified).toBe(true);
  expect(await TokenService.getAccessToken()).toBe('login-access');
});

test('a pending startup check cannot replace a newly signed-in account', async () => {
  const pending = deferred<ReturnType<typeof response>>();
  let config!: InternalAxiosRequestConfig;
  api.defaults.adapter = request => {
    config = request;
    return pending.promise;
  };
  await renderProvider();
  const version = AuthSessionService.beginAuthentication()!;
  await act(async () => {
    await auth.startSession(
      { ...user, id: 'user-b' },
      { access: 'b-access', refresh: 'b-refresh' },
      version,
    );
  });
  await act(async () => {
    pending.resolve(response(config, user));
  });
  expect(auth.status).toBe('authenticated');
  expect(auth.user?.id).toBe('user-b');
  expect(await TokenService.getAccessToken()).toBe('b-access');
});
