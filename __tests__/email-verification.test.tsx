import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import axios, {
  AxiosError,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios';
import { EmailVerifyScreen } from '../app/presentation/views/screens/auth/EmailVerifyScreen';
import {
  AuthContext,
  type AuthState,
} from '../app/presentation/context/AuthContext';
import ButtonRegisterLogin from '../app/presentation/views/components/ButtonRegisterLogin';
import CountdownTimer from '../app/presentation/views/components/CountdownTimer';
import { AuthService } from '../app/infrastructure/services/auth/auth.service';
import { AuthSessionService } from '../app/infrastructure/services/auth/auth-session.service';
import { TokenService } from '../app/infrastructure/services/auth/token.service';
import { api } from '../app/infrastructure/config/axios.config';
import type { User } from '../app/domain';

const mockStorage = new Map<string, string>();
const mockComplete = jest.fn();
const mockCancel = jest.fn();
const mockFocus = jest.fn();
jest.mock('react-native', () => ({
  Platform: { OS: 'ios' },
  StyleSheet: { create: (value: unknown) => value },
  View: 'View',
  Text: 'Text',
  TextInput: 'TextInput',
  TouchableOpacity: 'TouchableOpacity',
}));
jest.mock('../app/presentation/hooks/auth/useAuth', () => ({
  useAuth: () => ({ cancelEmailVerification: mockCancel }),
}));
jest.mock(
  '../app/presentation/views/components/BackgroundBubbles',
  () => () => null,
);
jest.mock(
  '../app/presentation/views/components/ButtonRegisterLogin',
  () => 'ButtonRegisterLogin',
);
jest.mock(
  '../app/presentation/views/components/CountdownTimer',
  () => 'CountdownTimer',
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
  isEmailVerified: false,
  isPhoneMumberVerified: false,
  roles: ['USER'],
  status: 'ACTIVE',
};
let renderer: ReactTestRenderer.ReactTestRenderer | undefined;
let mutation: jest.Mock<Promise<AxiosResponse>, [InternalAxiosRequestConfig]>;
function response(
  config: InternalAxiosRequestConfig,
  data: unknown,
): AxiosResponse {
  return { config, data, status: 201, statusText: 'Created', headers: {} };
}
function failure(
  config: InternalAxiosRequestConfig,
  status: number,
  message: string,
  retryAfterSeconds?: number,
) {
  return new AxiosError(
    'Request rejected',
    'ERR_BAD_REQUEST',
    config,
    {},
    {
      ...response(config, {
        statusCode: status,
        error: 'Request rejected',
        message,
        retryAfterSeconds,
      }),
      status,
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
async function renderScreen() {
  await act(async () => {
    renderer = ReactTestRenderer.create(
      <AuthContext.Provider
        value={
          {
            user,
            completeEmailVerification: mockComplete,
          } as unknown as AuthState
        }
      >
        <EmailVerifyScreen />
      </AuthContext.Provider>,
      {
        createNodeMock: element =>
          element.type === 'TextInput' ? { focus: mockFocus } : null,
      },
    );
  });
}
function inputs() {
  return renderer!.root.findAllByProps({ maxLength: 1 });
}
function confirm() {
  return renderer!.root.findByType(ButtonRegisterLogin);
}
function resend() {
  return renderer!.root
    .findAll(
      node =>
        typeof node.props.onPress === 'function' &&
        node.findAll(
          child =>
            child.props.children === 'RESEND CODE' ||
            child.props.children === 'SENDING...',
        ).length > 0,
    )
    .at(-1)!;
}
function hasText(value: string) {
  return (
    renderer!.root.findAll(node => node.props.children === value).length > 0
  );
}
async function enterCode(code = '000123') {
  await act(async () => {
    [...code].forEach((digit, index) =>
      inputs()[index].props.onChangeText(digit),
    );
  });
}

beforeEach(async () => {
  const version = AuthSessionService.beginLogout();
  await TokenService.clearTokens(version);
  AuthSessionService.completeLogout(version);
  jest.clearAllMocks();
  mutation = jest.fn(async config =>
    response(config, { retryAfterSeconds: 60 }),
  );
  api.defaults.adapter = config => mutation(config);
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
  jest.restoreAllMocks();
});

test('requires six numeric digits before confirming', async () => {
  await renderScreen();
  expect(inputs()).toHaveLength(6);
  await enterCode('1234');
  await act(async () => {
    inputs()[4].props.onChangeText('a');
  });
  expect(inputs()[4].props.value).toBe('');
  await act(async () => {
    await confirm().props.onPress();
  });
  expect(mutation).not.toHaveBeenCalled();
  expect(
    hasText('Please enter the 6-digit verification code to continue.'),
  ).toBe(true);
});

test('preserves leading zeroes and confirms the current user', async () => {
  await renderScreen();
  await enterCode();
  await act(async () => {
    await confirm().props.onPress();
  });
  expect(mutation.mock.calls[0][0].url).toBe('/api/auth/verify-email-code');
  expect(JSON.parse(mutation.mock.calls[0][0].data as string)).toEqual({
    code: '000123',
  });
  expect(mockComplete).toHaveBeenCalledWith(
    user.id,
    AuthSessionService.getVersion(),
  );
  expect(mockFocus).toHaveBeenCalledTimes(5);
});

test('shows verification limits from the server without completing verification', async () => {
  mutation.mockImplementationOnce(async config => {
    throw failure(
      config,
      429,
      'Too many verification attempts. Please try again later.',
      900,
    );
  });
  await renderScreen();
  await enterCode();
  await act(async () => {
    await confirm().props.onPress();
  });
  expect(mockComplete).not.toHaveBeenCalled();
  expect(
    hasText('Too many verification attempts. Please try again later.'),
  ).toBe(true);
  expect(renderer!.root.findByType(CountdownTimer).props.initialSeconds).toBe(
    900,
  );
  expect(resend().props.disabled).toBe(true);
  expect(confirm().props.isLoading).toBe(false);
});

test('a resend prevents simultaneous submissions, clears the old code and starts the cooldown', async () => {
  const pending = deferred<AxiosResponse>();
  mutation.mockReturnValueOnce(pending.promise);
  await renderScreen();
  await enterCode();
  let sending!: Promise<void>;
  const press = resend().props.onPress;
  await act(async () => {
    sending = press();
    await press();
    await confirm().props.onPress();
  });
  expect(mutation).toHaveBeenCalledTimes(1);
  expect(confirm().props.isLoading).toBe(true);
  await act(async () => {
    pending.resolve(
      response(mutation.mock.calls[0][0], { retryAfterSeconds: 60 }),
    );
    await sending;
  });
  expect(inputs().every(input => input.props.value === '')).toBe(true);
  expect(renderer!.root.findByType(CountdownTimer).props.initialSeconds).toBe(
    60,
  );
  await act(async () => {
    await resend().props.onPress();
  });
  expect(mutation).toHaveBeenCalledTimes(1);
  await act(async () => {
    renderer!.root.findByType(CountdownTimer).props.onFinish();
  });
  expect(resend().props.disabled).toBe(false);
});

test('rapid confirmations send once and block resending until they finish', async () => {
  const pending = deferred<AxiosResponse>();
  mutation.mockReturnValueOnce(pending.promise);
  await renderScreen();
  await enterCode();
  let confirming!: Promise<void>;
  const press = confirm().props.onPress;
  await act(async () => {
    confirming = press();
    await press();
    await resend().props.onPress();
  });
  expect(mutation).toHaveBeenCalledTimes(1);
  expect(confirm().props.isLoading).toBe(true);
  await act(async () => {
    pending.resolve(response(mutation.mock.calls[0][0], {}));
    await confirming;
  });
  expect(mockComplete).toHaveBeenCalledTimes(1);
});

test('an invalid or expired code shows the server error and allows correction', async () => {
  mutation.mockImplementationOnce(async config => {
    throw failure(config, 400, 'The verification code is invalid or expired.');
  });
  await renderScreen();
  await enterCode();
  await act(async () => {
    await confirm().props.onPress();
  });
  expect(hasText('The verification code is invalid or expired.')).toBe(true);
  expect(confirm().props.isLoading).toBe(false);
  expect(mockComplete).not.toHaveBeenCalled();
});

test('an unexpected confirmation error clears the loading state', async () => {
  jest
    .spyOn(AuthService, 'confirmCode')
    .mockRejectedValueOnce(new Error('Unexpected failure'));
  await renderScreen();
  await enterCode();
  await act(async () => {
    await confirm().props.onPress();
  });
  expect(hasText('Unable to verify the code. Please try again.')).toBe(true);
  expect(confirm().props.isLoading).toBe(false);
});

test('uses the server resend limit instead of resetting the countdown to sixty seconds', async () => {
  mutation.mockImplementationOnce(async config => {
    throw failure(
      config,
      429,
      'Too many verification emails. Please try again later.',
      1200,
    );
  });
  await renderScreen();
  await act(async () => {
    await resend().props.onPress();
  });
  expect(renderer!.root.findByType(CountdownTimer).props.initialSeconds).toBe(
    1200,
  );
  expect(hasText('Too many verification emails. Please try again later.')).toBe(
    true,
  );
  expect(resend().props.disabled).toBe(true);
});

test('a late confirmation after unmounting cannot complete verification', async () => {
  const pending = deferred<AxiosResponse>();
  mutation.mockReturnValueOnce(pending.promise);
  await renderScreen();
  await enterCode();
  let confirming!: Promise<void>;
  await act(async () => {
    confirming = confirm().props.onPress();
  });
  await act(async () => {
    renderer!.unmount();
  });
  renderer = undefined;
  await act(async () => {
    pending.resolve(response(mutation.mock.calls[0][0], {}));
    await confirming;
  });
  expect(mockComplete).not.toHaveBeenCalled();
});
