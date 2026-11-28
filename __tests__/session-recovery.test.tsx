import React, { useContext } from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import axios, {
  AxiosError,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios';
import AuthProvider from '../app/presentation/context/AuthProvider';
import {
  AuthContext,
  type AuthState,
} from '../app/presentation/context/AuthContext';
import RootNavigator from '../app/presentation/navigation/RootNavigator';
import { api } from '../app/infrastructure/config/axios.config';
import { TokenService } from '../app/infrastructure/services/auth/token.service';
import { AuthSessionService } from '../app/infrastructure/services/auth/auth-session.service';
import type { User } from '../app/domain';

const mockStorage = new Map<string, string>();
const mockStopPushRegistration = jest.fn(async () => {});

jest.mock('react-native', () => ({
  Platform: { OS: 'ios' },
  StyleSheet: { create: (value: unknown) => value },
  View: 'View',
  Text: 'Text',
  TouchableOpacity: 'TouchableOpacity',
  ActivityIndicator: 'ActivityIndicator',
}));
jest.mock('@react-navigation/native-stack', () => {
  const ReactModule = jest.requireActual<typeof import('react')>('react');
  return {
    createNativeStackNavigator: () => ({
      Navigator: ({ children }: { children: React.ReactNode }) =>
        ReactModule.Children.toArray(children)[0] ?? null,
      Screen: ({ component: Component }: { component: React.ComponentType }) =>
        ReactModule.createElement(Component),
    }),
  };
});
jest.mock(
  '../app/presentation/navigation/AppTabNavigator',
  () => () => 'Private content',
);
jest.mock(
  '../app/presentation/views/screens/auth/LoginScreen',
  () => () => 'Sign in',
);
jest.mock(
  '../app/presentation/views/screens/auth/RegisterScreen',
  () => () => 'Create account',
);
jest.mock(
  '../app/presentation/views/screens/auth/EmailVerifyScreen',
  () => () => 'Verify your email',
);
jest.mock(
  '../app/presentation/views/components/BackgroundBubbles',
  () => () => null,
);
jest.mock('react-native-keychain', () => ({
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
    getDeviceInfo: async () => 'test-device',
  },
}));

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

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
function response(
  config: InternalAxiosRequestConfig,
  data: unknown,
): AxiosResponse {
  return { config, data, status: 200, statusText: 'OK', headers: {} };
}
function httpError(
  config: InternalAxiosRequestConfig,
  status: number,
  data: unknown = {},
) {
  return new AxiosError(
    'Request rejected',
    'ERR_BAD_RESPONSE',
    config,
    {},
    { ...response(config, data), status },
  );
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(complete => {
    resolve = complete;
  });
  return { promise, resolve };
}

let tree: ReactTestRenderer.ReactTestRenderer | undefined;
let auth: AuthState;
let checkStatus: jest.Mock<
  Promise<AxiosResponse>,
  [InternalAxiosRequestConfig]
>;
let refresh: jest.Mock<Promise<AxiosResponse>, [InternalAxiosRequestConfig]>;

function Probe() {
  auth = useContext(AuthContext);
  return <RootNavigator />;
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
function retryButton() {
  return tree!.root.findByProps({ testID: 'session-retry' });
}
function renderedText() {
  return JSON.stringify(tree!.toJSON());
}

beforeEach(async () => {
  const version = AuthSessionService.beginLogout();
  await TokenService.clearTokens(version);
  AuthSessionService.completeLogout(version);
  jest.clearAllMocks();
  checkStatus = jest.fn<Promise<AxiosResponse>, [InternalAxiosRequestConfig]>(
    config => Promise.resolve(response(config, user)),
  );
  refresh = jest.fn<Promise<AxiosResponse>, [InternalAxiosRequestConfig]>(
    config => Promise.resolve(response(config, rotatedTokens)),
  );
  api.defaults.adapter = config => {
    if (config.url === '/api/auth/check-status') return checkStatus(config);
    throw new Error(`Unexpected request: ${config.url}`);
  };
  axios.defaults.adapter = config => refresh(config);
  await TokenService.saveTokens(
    'initial-access',
    'initial-refresh',
    AuthSessionService.getVersion(),
  );
});
afterEach(async () => {
  if (tree) await act(async () => tree?.unmount());
  tree = undefined;
  jest.restoreAllMocks();
});

test.each([
  'network',
  'timeout',
  'server',
  'gateway',
  'forbidden',
  'malformed',
])(
  'startup %s failures preserve credentials and keep private screens closed',
  async kind => {
    checkStatus.mockImplementation(config => {
      if (kind === 'malformed')
        return Promise.resolve(response(config, { unexpected: true }));
      if (kind === 'server')
        return Promise.reject(httpError(config, 500, 'Internal server error'));
      if (kind === 'gateway') return Promise.reject(httpError(config, 503));
      if (kind === 'forbidden') return Promise.reject(httpError(config, 403));
      return Promise.reject(
        new AxiosError(
          'Connection unavailable',
          kind === 'timeout' ? 'ECONNABORTED' : 'ERR_NETWORK',
          config,
        ),
      );
    });
    await renderProvider();
    expect(auth.status).toBe('unavailable');
    expect(auth.user).toBeUndefined();
    expect(await TokenService.getAccessToken()).toBe('initial-access');
    expect(await TokenService.getRefreshToken()).toBe('initial-refresh');
    expect(renderedText()).toContain('Unable to verify your session');
    expect(renderedText()).toContain('Retry');
    expect(renderedText()).not.toContain('Private content');
    expect(renderedText()).not.toContain('Sign in');
    if (kind === 'server' || kind === 'gateway')
      expect(renderedText()).toContain(
        'The service is temporarily unavailable.',
      );
  },
);

test('retry validates existing credentials after reconnecting and prevents duplicate checks', async () => {
  checkStatus.mockRejectedValueOnce(new AxiosError('Offline', 'ERR_NETWORK'));
  await renderProvider();
  const pending = deferred<AxiosResponse>();
  checkStatus.mockImplementationOnce(() => pending.promise);
  const retry = retryButton().props.onPress as () => Promise<void>;
  let first!: Promise<void>, second!: Promise<void>;
  await act(async () => {
    first = retry();
    second = retry();
  });
  expect(checkStatus).toHaveBeenCalledTimes(2);
  expect(auth.status).toBe('checking');
  expect(renderedText()).not.toContain('Private content');
  await act(async () => {
    pending.resolve(response(checkStatus.mock.calls[1][0], user));
    await Promise.all([first, second]);
  });
  expect(auth.status).toBe('authenticated');
  expect(renderedText()).toContain('Private content');
  expect(refresh).not.toHaveBeenCalled();
  expect(await TokenService.getRefreshToken()).toBe('initial-refresh');
});

test('reconnecting an unverified account opens email verification instead of private screens', async () => {
  checkStatus.mockRejectedValueOnce(new Error('Offline'));
  await renderProvider();
  checkStatus.mockImplementationOnce(config =>
    Promise.resolve(response(config, { ...user, isEmailVerified: false })),
  );
  await act(async () => retryButton().props.onPress());
  expect(auth.status).toBe('needs-email-verification');
  expect(renderedText()).toContain('Verify your email');
  expect(renderedText()).not.toContain('Private content');
});

test('temporary startup refresh failures preserve credentials and can recover through Retry', async () => {
  checkStatus.mockImplementation(config =>
    config.headers.get('Authorization') === 'Bearer initial-access'
      ? Promise.reject(httpError(config, 401))
      : Promise.resolve(response(config, user)),
  );
  refresh.mockRejectedValueOnce(
    new AxiosError('Refresh timed out', 'ECONNABORTED'),
  );
  await renderProvider();
  expect(auth.status).toBe('unavailable');
  expect(await TokenService.getRefreshToken()).toBe('initial-refresh');
  await act(async () => retryButton().props.onPress());
  expect(auth.status).toBe('authenticated');
  expect(refresh).toHaveBeenCalledTimes(2);
  expect(await TokenService.getAccessToken()).toBe('rotated-access');
  expect(await TokenService.getRefreshToken()).toBe('rotated-refresh');
});

test('a confirmed refresh rejection clears credentials and opens sign-in', async () => {
  checkStatus.mockImplementation(config =>
    Promise.reject(httpError(config, 401)),
  );
  refresh.mockImplementation(config =>
    Promise.reject(httpError(config, 401, 'Unauthorized')),
  );
  await renderProvider();
  expect(auth.status).toBe('unauthenticated');
  expect(await TokenService.getAccessToken()).toBeNull();
  expect(await TokenService.getRefreshToken()).toBeNull();
  expect(renderedText()).toContain('Sign in');
  expect(renderedText()).not.toContain('Private content');
});

test('a request rejected again after a successful refresh ends the invalid session', async () => {
  checkStatus.mockImplementation(config =>
    Promise.reject(httpError(config, 401)),
  );
  await renderProvider();
  expect(refresh).toHaveBeenCalledTimes(1);
  expect(checkStatus).toHaveBeenCalledTimes(2);
  expect(auth.status).toBe('unauthenticated');
  expect(await TokenService.getRefreshToken()).toBeNull();
});

test.each(['network', 'timeout', 'server', 'malformed'])(
  'temporary %s refresh failures during use retain the authenticated session',
  async kind => {
    await renderProvider();
    api.defaults.adapter = config => Promise.reject(httpError(config, 401));
    refresh.mockImplementation(config => {
      if (kind === 'malformed')
        return Promise.resolve(
          response(config, { accessToken: 'unsafe-partial-response' }),
        );
      if (kind === 'server') return Promise.reject(httpError(config, 500));
      return Promise.reject(
        new AxiosError(
          'Refresh unavailable',
          kind === 'timeout' ? 'ECONNABORTED' : 'ERR_NETWORK',
        ),
      );
    });
    await act(async () => {
      await expect(api.get('/api/user/quotes')).rejects.toThrow();
    });
    expect(auth.status).toBe('authenticated');
    expect(await TokenService.getAccessToken()).toBe('initial-access');
    expect(await TokenService.getRefreshToken()).toBe('initial-refresh');
  },
);

test('a session rejected during use is cleared and cannot access private navigation', async () => {
  await renderProvider();
  api.defaults.adapter = config => Promise.reject(httpError(config, 401));
  refresh.mockImplementation(config => Promise.reject(httpError(config, 401)));
  await act(async () => {
    await api.get('/api/user/quotes').catch(() => undefined);
  });
  expect(auth.status).toBe('unauthenticated');
  expect(await TokenService.getRefreshToken()).toBeNull();
  expect(renderedText()).not.toContain('Private content');
});

test('temporarily inaccessible secure storage does not erase credentials', async () => {
  jest
    .spyOn(TokenService, 'getAccessToken')
    .mockRejectedValueOnce(new Error('Secure storage unavailable'));
  await renderProvider();
  expect(auth.status).toBe('unavailable');
  expect(await TokenService.getRefreshToken()).toBe('initial-refresh');
  await act(async () => retryButton().props.onPress());
  expect(auth.status).toBe('authenticated');
});

test('a device without saved credentials opens sign-in normally', async () => {
  await TokenService.clearTokens();
  await renderProvider();
  expect(auth.status).toBe('unauthenticated');
  expect(checkStatus).not.toHaveBeenCalled();
  expect(renderedText()).toContain('Sign in');
});

test('a missing refresh token during use ends the incomplete session', async () => {
  await renderProvider();
  mockStorage.delete('refresh_token');
  api.defaults.adapter = config => Promise.reject(httpError(config, 401));
  await act(async () => {
    await api.get('/api/user/quotes').catch(() => undefined);
  });
  expect(auth.status).toBe('unauthenticated');
  expect(await TokenService.getAccessToken()).toBeNull();
  expect(refresh).not.toHaveBeenCalled();
});
