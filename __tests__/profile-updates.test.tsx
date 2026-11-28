import React, { useContext } from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { Alert, Text, TouchableOpacity } from 'react-native';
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
import { EditProfileScreen } from '../app/presentation/views/screens/userProfile/EditProfileScreen';
import { ChangePasswordScreen } from '../app/presentation/views/screens/userProfile/ChangePasswordScreen';
import { InputCustom } from '../app/presentation/views/components/InputCustom';
import {
  api,
  refreshMobileSession,
} from '../app/infrastructure/config/axios.config';
import { AuthSessionService } from '../app/infrastructure/services/auth/auth-session.service';
import { TokenService } from '../app/infrastructure/services/auth/token.service';
import type { User } from '../app/domain';

const mockStorage = new Map<string, string>();
const mockNotify = jest.fn();
const mockStopPush = jest.fn(async () => {});

jest.mock('react-native', () => ({
  Platform: { OS: 'ios' },
  StyleSheet: { create: (value: unknown) => value },
  Dimensions: { get: () => ({ width: 390, height: 844 }) },
  Alert: { alert: jest.fn() },
  Text: 'Text',
  View: 'View',
  ScrollView: 'ScrollView',
  TouchableOpacity: 'TouchableOpacity',
}));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ goBack: jest.fn(), navigate: jest.fn() }),
}));
jest.mock(
  '../app/presentation/views/components/CleaningBackground',
  () => () => null,
);
jest.mock('../app/presentation/views/components/InputCustom', () => ({
  InputCustom: 'InputCustom',
}));
jest.mock('../app/presentation/views/components/ButtomCustom', () => ({
  ButtomCustom: 'ButtomCustom',
}));
jest.mock(
  '../app/presentation/views/components/overlays/TopNotification',
  () => {
    const ReactModule = jest.requireActual<typeof import('react')>('react');
    return {
      __esModule: true,
      default: ReactModule.forwardRef((_props, ref) => {
        ReactModule.useImperativeHandle(ref, () => ({ show: mockNotify }));
        return null;
      }),
    };
  },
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
  usePushRegistration: () => ({ stopPushRegistration: mockStopPush }),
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
  name: 'Original',
  lastname: 'User',
  email: 'test@example.com',
  phoneNumber: '',
  isEmailVerified: true,
  isPhoneMumberVerified: false,
  roles: ['USER'],
  status: 'ACTIVE',
};
function response(
  config: InternalAxiosRequestConfig,
  data: unknown,
): AxiosResponse {
  return { config, data, status: 200, statusText: 'OK', headers: {} };
}
function failure(config: InternalAxiosRequestConfig, message: string) {
  return new AxiosError(
    'Bad request',
    'ERR_BAD_REQUEST',
    config,
    {},
    {
      ...response(config, { statusCode: 400, error: 'Bad Request', message }),
      status: 400,
    },
  );
}

function expiredSession(config: InternalAxiosRequestConfig) {
  return new AxiosError(
    'Session rejected',
    'ERR_BAD_REQUEST',
    config,
    {},
    {
      ...response(config, {}),
      status: 401,
    },
  );
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(complete => {
    resolve = complete;
  });
  return { promise, resolve };
}

let renderer: ReactTestRenderer.ReactTestRenderer | undefined;
let auth: AuthState;
let screen: 'profile' | 'password';
let mutation: jest.Mock<Promise<AxiosResponse>, [InternalAxiosRequestConfig]>;

function Content() {
  auth = useContext(AuthContext);
  if (auth.status !== 'authenticated') return <Text>Signed out</Text>;
  return screen === 'profile' ? (
    <EditProfileScreen />
  ) : (
    <ChangePasswordScreen />
  );
}
async function renderScreen(target: typeof screen) {
  screen = target;
  await act(async () => {
    renderer = ReactTestRenderer.create(
      <AuthProvider>
        <Content />
      </AuthProvider>,
    );
  });
}
async function input(title: string, value: string) {
  const control = renderer!.root
    .findAllByType(InputCustom)
    .find(node => node.props.title === title)!;
  await act(async () => {
    (control.props as React.ComponentProps<typeof InputCustom>).onChangeText(
      value,
    );
  });
}
function saveButton() {
  return renderer!.root
    .findAllByType(TouchableOpacity)
    .find(node =>
      node
        .findAll(text => typeof text.props.children === 'string')
        .some(text =>
          ['Save', 'Saving...'].includes(text.props.children as string),
        ),
    )!;
}
async function fillPassword() {
  await input('Current password*', 'legacy');
  await input('New password*', 'NewPassword123.');
  await input('Repeat new password*', 'NewPassword123.');
}

beforeEach(async () => {
  const version = AuthSessionService.beginLogout();
  await TokenService.clearTokens(version);
  AuthSessionService.completeLogout(version);
  jest.clearAllMocks();
  mutation = jest.fn<Promise<AxiosResponse>, [InternalAxiosRequestConfig]>();
  mutation.mockRejectedValue(new Error('Unexpected mutation'));
  api.defaults.adapter = jest.fn(config => {
    if (config.url === '/api/auth/check-status')
      return Promise.resolve(response(config, user));
    if (config.url === '/api/auth/logout-mobile')
      return Promise.resolve(response(config, {}));
    return mutation(config);
  });
  axios.defaults.adapter = () =>
    Promise.reject(new Error('Unexpected refresh'));
  await TokenService.saveTokens(
    'access-a',
    'refresh-a',
    AuthSessionService.getVersion(),
  );
});
afterEach(async () => {
  if (renderer) await act(async () => renderer?.unmount());
  renderer = undefined;
});

test('profile save waits for confirmation, prevents duplicate requests and updates the current user', async () => {
  const pending = deferred<AxiosResponse>();
  mutation.mockReturnValue(pending.promise);
  await renderScreen('profile');
  await input('First name*', '  José  ');
  await input('Last name*', "O'Connor");
  const button = saveButton();
  let first!: Promise<void>, second!: Promise<void>;
  await act(async () => {
    first = button.props.onPress();
    second = button.props.onPress();
  });
  expect(mutation).toHaveBeenCalledTimes(1);
  expect(saveButton().props.disabled).toBe(true);
  expect(mockNotify).not.toHaveBeenCalled();
  const config = mutation.mock.calls[0][0];
  expect(config.url).toBe('/api/user/profile');
  expect(config.method).toBe('patch');
  expect(JSON.parse(config.data as string)).toEqual({
    name: 'José',
    lastname: "O'Connor",
  });
  await act(async () => {
    pending.resolve(
      response(config, { id: user.id, name: 'José', lastname: "O'Connor" }),
    );
    await Promise.all([first, second]);
  });
  expect(auth.user?.name).toBe('José');
  expect(mockNotify).toHaveBeenCalledWith(
    'Changes saved successfully',
    'success',
  );
  expect(saveButton().props.disabled).toBe(true);
});

test('profile failures display the server message without showing success or changing user data', async () => {
  mutation.mockImplementation(config =>
    Promise.reject(failure(config, 'Profile could not be saved')),
  );
  await renderScreen('profile');
  await input('First name*', 'Updated');
  await act(async () => saveButton().props.onPress());
  expect(mockNotify).toHaveBeenCalledWith(
    'Profile could not be saved',
    'error',
  );
  expect(mockNotify).not.toHaveBeenCalledWith(expect.anything(), 'success');
  expect(auth.user?.name).toBe('Original');
});

test('profile network failures display an error and retain the edited fields for retry', async () => {
  mutation.mockRejectedValue(new Error('Network unavailable'));
  await renderScreen('profile');
  await input('First name*', 'Updated');
  await act(async () => saveButton().props.onPress());
  expect(mockNotify).toHaveBeenCalledWith(
    'Unable to connect. Please try again later.',
    'error',
  );
  expect(auth.user?.name).toBe('Original');
  expect(saveButton().props.disabled).toBe(false);
});

test('a successful password change accepts a legacy current password, prevents duplicates and clears local authentication', async () => {
  const pending = deferred<AxiosResponse>();
  mutation.mockReturnValue(pending.promise);
  await renderScreen('password');
  await fillPassword();
  expect(saveButton().props.disabled).toBe(false);
  let first!: Promise<void>, second!: Promise<void>;
  const button = saveButton();
  await act(async () => {
    first = button.props.onPress();
    second = button.props.onPress();
  });
  expect(mutation).toHaveBeenCalledTimes(1);
  expect(Alert.alert).not.toHaveBeenCalled();
  const config = mutation.mock.calls[0][0];
  expect(config.url).toBe('/api/user/password');
  expect(config.method).toBe('patch');
  expect(JSON.parse(config.data as string)).toEqual({
    currentPassword: 'legacy',
    newPassword: 'NewPassword123.',
    repeatNewPassword: 'NewPassword123.',
  });
  await act(async () => {
    pending.resolve(response(config, { passwordChanged: true }));
    await Promise.all([first, second]);
  });
  expect(Alert.alert).toHaveBeenCalledWith(
    'Password changed',
    expect.stringContaining('Sign in again'),
  );
  expect(auth.status).toBe('unauthenticated');
  expect(await TokenService.getAccessToken()).toBeNull();
  expect(await TokenService.getRefreshToken()).toBeNull();
  expect(
    jest
      .mocked(api.defaults.adapter as jest.Mock)
      .mock.calls.some(
        ([requestConfig]) => requestConfig.url === '/api/auth/logout-mobile',
      ),
  ).toBe(false);
});

test('an incorrect current password displays its error and leaves the session active', async () => {
  mutation.mockImplementation(config =>
    Promise.reject(failure(config, 'The current password is incorrect')),
  );
  await renderScreen('password');
  await fillPassword();
  await act(async () => saveButton().props.onPress());
  expect(mockNotify).toHaveBeenCalledWith(
    'The current password is incorrect',
    'error',
  );
  expect(Alert.alert).not.toHaveBeenCalled();
  expect(auth.status).toBe('authenticated');
  expect(await TokenService.getRefreshToken()).toBe('refresh-a');
});

test('a concurrent session rejection cannot discard a confirmed password change', async () => {
  axios.defaults.adapter = config => Promise.reject(expiredSession(config));
  const pending = deferred<AxiosResponse>();
  mutation.mockReturnValue(pending.promise);
  await renderScreen('password');
  await fillPassword();
  let saving!: Promise<void>;
  await act(async () => {
    saving = saveButton().props.onPress();
  });
  const config = mutation.mock.calls[0][0];
  await act(async () => {
    await refreshMobileSession().catch(() => undefined);
  });
  expect(auth.status).toBe('authenticated');
  await act(async () => {
    pending.resolve(response(config, { passwordChanged: true }));
    await saving;
  });
  expect(Alert.alert).toHaveBeenCalledWith(
    'Password changed',
    expect.stringContaining('Sign in again'),
  );
  expect(auth.status).toBe('unauthenticated');
  expect(await TokenService.getRefreshToken()).toBeNull();
});

test('a deferred expiration still signs out the user when the password change fails', async () => {
  axios.defaults.adapter = config => Promise.reject(expiredSession(config));
  const pending = deferred<AxiosResponse>();
  mutation.mockReturnValue(pending.promise);
  await renderScreen('password');
  await fillPassword();
  let saving!: Promise<void>;
  await act(async () => {
    saving = saveButton().props.onPress();
  });
  const config = mutation.mock.calls[0][0];
  await act(async () => {
    await refreshMobileSession().catch(() => undefined);
  });
  expect(auth.status).toBe('authenticated');
  await act(async () => {
    pending.resolve({ ...response(config, {}), data: {} });
    await saving;
  });
  expect(Alert.alert).not.toHaveBeenCalled();
  expect(auth.status).toBe('unauthenticated');
});

test('a mismatched confirmation disables password submission', async () => {
  await renderScreen('password');
  await fillPassword();
  await input('Repeat new password*', 'DifferentPassword123.');
  expect(saveButton().props.disabled).toBe(true);
  expect(mutation).not.toHaveBeenCalled();
});

test('an unexpected password response does not show success or sign out the user', async () => {
  mutation.mockImplementation(config => Promise.resolve(response(config, {})));
  await renderScreen('password');
  await fillPassword();
  await act(async () => saveButton().props.onPress());
  expect(mockNotify).toHaveBeenCalledWith(
    'Unable to confirm the password change.',
    'error',
  );
  expect(Alert.alert).not.toHaveBeenCalled();
  expect(auth.status).toBe('authenticated');
});

test('late profile updates cannot modify a newer account or show a stale notification', async () => {
  const pending = deferred<AxiosResponse>();
  mutation.mockReturnValue(pending.promise);
  await renderScreen('profile');
  await input('First name*', 'Updated');
  let saving!: Promise<void>;
  await act(async () => {
    saving = saveButton().props.onPress();
  });
  const config = mutation.mock.calls[0][0];
  await act(async () => auth.logoutUser());
  const version = AuthSessionService.beginAuthentication()!;
  await act(async () => {
    await auth.startSession(
      { ...user, id: 'user-b', name: 'Other' },
      { access: 'b-access', refresh: 'b-refresh' },
      version,
    );
    pending.resolve(
      response(config, { id: user.id, name: 'Updated', lastname: 'User' }),
    );
    await saving;
  });
  expect(auth.user?.id).toBe('user-b');
  expect(auth.user?.name).toBe('Other');
  expect(mockNotify).not.toHaveBeenCalled();
});

test('an old password-change callback cannot sign out a newer account', async () => {
  await renderScreen('password');
  const oldVersion = AuthSessionService.getVersion();
  const version = AuthSessionService.beginAuthentication()!;
  await act(async () => {
    await auth.startSession(
      { ...user, id: 'user-b' },
      { access: 'b-access', refresh: 'b-refresh' },
      version,
    );
    await auth.changePassword(
      'legacy',
      'NewPassword123.',
      'NewPassword123.',
      oldVersion,
    );
  });
  expect(auth.status).toBe('authenticated');
  expect(auth.user?.id).toBe('user-b');
  expect(await TokenService.getRefreshToken()).toBe('b-refresh');
});
