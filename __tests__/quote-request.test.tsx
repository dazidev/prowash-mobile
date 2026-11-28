import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { Alert, Pressable } from 'react-native';
import axios, {
  AxiosError,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios';
import { SelectHomeScreen } from '../app/presentation/views/screens/principal/order/SelectHomeScreen';
import HouseCard from '../app/presentation/views/components/HouseCard';
import { api } from '../app/infrastructure/config/axios.config';
import { AuthSessionService } from '../app/infrastructure/services/auth/auth-session.service';
import { TokenService } from '../app/infrastructure/services/auth/token.service';
import { QuoteService } from '../app/infrastructure/services/quote/quote.service';
import type { UserHouse } from '../app/domain';

const mockStorage = new Map<string, string>();
const mockNotify = jest.fn();
let mockFocused = true;
const mockListeners = {
  focus: new Set<() => void>(),
  blur: new Set<() => void>(),
};
const mockNavigation = {
  isFocused: () => mockFocused,
  goBack: jest.fn(),
  navigate: jest.fn(),
};

jest.mock('react-native', () => {
  const ReactModule = jest.requireActual<typeof import('react')>('react');
  return {
    Platform: { OS: 'ios' },
    StyleSheet: { create: (value: unknown) => value },
    Alert: { alert: jest.fn() },
    ActivityIndicator: 'ActivityIndicator',
    Text: 'Text',
    View: 'View',
    ScrollView: 'ScrollView',
    TouchableOpacity: 'TouchableOpacity',
    Pressable: 'Pressable',
    Image: 'Image',
    FlatList: ({
      data,
      renderItem,
    }: {
      data: UserHouse[];
      renderItem: (info: { item: UserHouse }) => React.ReactNode;
    }) =>
      ReactModule.createElement(
        'FlatList',
        null,
        data.map(item =>
          ReactModule.createElement(
            ReactModule.Fragment,
            { key: item.id },
            renderItem({ item }),
          ),
        ),
      ),
  };
});
jest.mock('@react-navigation/native', () => {
  const ReactModule = jest.requireActual<typeof import('react')>('react');
  return {
    useFocusEffect: (callback: () => (() => void) | undefined) => {
      ReactModule.useEffect(() => {
        let cleanup: (() => void) | undefined;
        const focus = () => {
          cleanup = callback();
        };
        const blur = () => {
          cleanup?.();
          cleanup = undefined;
        };
        mockListeners.focus.add(focus);
        mockListeners.blur.add(blur);
        if (mockFocused) focus();
        return () => {
          blur();
          mockListeners.focus.delete(focus);
          mockListeners.blur.delete(blur);
        };
      }, [callback]);
    },
  };
});
jest.mock('react-native-vector-icons/Ionicons', () => 'Ionicons');
jest.mock(
  '../app/presentation/views/components/CleaningBackground',
  () => () => null,
);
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

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const houses: UserHouse[] = ['a', 'b'].map(id => ({
  id: `house-${id}`,
  name: `House ${id}`,
  street: 'Main Street',
  complementStreet: null,
  city: 'Austin',
  state: 'TX',
  zipcode: '78701',
}));
const route: React.ComponentProps<typeof SelectHomeScreen>['route'] = {
  key: 'select-house',
  name: 'SelectHouse',
  params: {
    packageInfo: { packageId: 'package-a', packagePriceId: 'price-a' },
  },
};
const navigation = mockNavigation as unknown as React.ComponentProps<
  typeof SelectHomeScreen
>['navigation'];
let renderer: ReactTestRenderer.ReactTestRenderer | undefined;
let mutation: jest.Mock<Promise<AxiosResponse>, [InternalAxiosRequestConfig]>;
let loadHouses: jest.Mock;

function response(
  config: InternalAxiosRequestConfig,
  data: unknown,
): AxiosResponse {
  return { config, data, status: 201, statusText: 'Created', headers: {} };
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
      <SelectHomeScreen route={route} navigation={navigation} />,
    );
  });
}
function button() {
  return renderer!.root.findByProps({ testID: 'request-quote' });
}
function cards() {
  return renderer!.root.findAllByType(HouseCard);
}
function hasText(value: string) {
  return (
    renderer!.root.findAll(node => node.props.children === value).length > 0
  );
}
async function selectHouse(id = 'house-a') {
  await act(async () => {
    cards()[0].props.handleSelectHouse(id);
  });
}
async function focusScreen(focused: boolean) {
  await act(async () => {
    mockFocused = focused;
    mockListeners[focused ? 'focus' : 'blur'].forEach(listener => listener());
  });
}
async function beginRequest() {
  const pending = deferred<AxiosResponse>();
  mutation.mockReturnValue(pending.promise);
  await renderScreen();
  await selectHouse();
  let request!: Promise<void>;
  await act(async () => {
    request = button().props.onPress();
  });
  return {
    finish: async () => {
      await act(async () => {
        pending.resolve(response(mutation.mock.calls[0][0], { id: 'quote-a' }));
        await request;
      });
    },
  };
}

beforeEach(async () => {
  const version = AuthSessionService.beginLogout();
  await TokenService.clearTokens(version);
  AuthSessionService.completeLogout(version);
  jest.clearAllMocks();
  mockFocused = true;
  mutation = jest.fn(async config => response(config, { id: 'quote-a' }));
  loadHouses = jest.fn(async config => response(config, houses));
  api.defaults.adapter = config =>
    config.url === '/api/user/houses' ? loadHouses(config) : mutation(config);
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

test('requires a valid selected house before sending a quote request', async () => {
  await renderScreen();
  expect(button().props.disabled).toBe(true);
  await selectHouse('unknown-house');
  await act(async () => {
    await button().props.onPress();
  });
  expect(mutation).not.toHaveBeenCalled();
});

test('shows loading without an empty state or quote action until houses are available', async () => {
  const pending = deferred<AxiosResponse>();
  loadHouses.mockReturnValueOnce(pending.promise);
  await renderScreen();
  expect(
    renderer!.root.findByProps({ testID: 'houses-loading' }),
  ).toBeDefined();
  expect(hasText('No houses yet')).toBe(false);
  expect(
    renderer!.root.findAllByProps({ testID: 'request-quote' }),
  ).toHaveLength(0);
  await act(async () => {
    pending.resolve(response(loadHouses.mock.calls[0][0], houses));
  });
  expect(cards()).toHaveLength(2);
  expect(button().props.disabled).toBe(true);
});

test('an empty list opens house creation once and returning preserves the selected package and price', async () => {
  loadHouses.mockImplementationOnce(async config => response(config, []));
  await renderScreen();
  expect(hasText('No houses yet')).toBe(true);
  expect(
    renderer!.root.findAllByProps({ testID: 'request-quote' }),
  ).toHaveLength(0);
  const press = renderer!.root.findByProps({ testID: 'quote-add-house' }).props
    .onPress;
  await act(async () => {
    press();
    press();
  });
  expect(mockNavigation.navigate).toHaveBeenCalledTimes(1);
  expect(mockNavigation.navigate).toHaveBeenCalledWith('AddQuoteHouse');
  await focusScreen(false);
  await focusScreen(true);
  expect(cards()).toHaveLength(2);
  expect(hasText('No houses yet')).toBe(false);
  await selectHouse();
  await act(async () => {
    await button().props.onPress();
  });
  expect(JSON.parse(mutation.mock.calls[0][0].data as string)).toEqual(
    route.params.packageInfo,
  );
  expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
});

test('returning from a cancelled house form keeps the quote on the empty state', async () => {
  loadHouses.mockImplementation(async config => response(config, []));
  await renderScreen();
  await act(async () => {
    renderer!.root.findByProps({ testID: 'quote-add-house' }).props.onPress();
  });
  await focusScreen(false);
  await focusScreen(true);
  expect(hasText('No houses yet')).toBe(true);
  expect(
    renderer!.root.findByProps({ testID: 'quote-add-house' }),
  ).toBeDefined();
  expect(mutation).not.toHaveBeenCalled();
  expect(mockNavigation.goBack).not.toHaveBeenCalled();
});

test('a connection error offers retry without claiming the user has no houses', async () => {
  loadHouses.mockRejectedValueOnce(
    new AxiosError('Network unavailable', 'ERR_NETWORK'),
  );
  await renderScreen();
  expect(hasText('Unable to connect. Please try again later.')).toBe(true);
  expect(hasText('No houses yet')).toBe(false);
  expect(cards()).toHaveLength(0);
  expect(
    renderer!.root.findAllByProps({ testID: 'quote-add-house' }),
  ).toHaveLength(0);
  const pending = deferred<AxiosResponse>();
  loadHouses.mockReturnValueOnce(pending.promise);
  const retry = renderer!.root.findByProps({ testID: 'houses-retry' }).props
    .onPress;
  await act(async () => {
    retry();
    retry();
  });
  expect(loadHouses).toHaveBeenCalledTimes(2);
  expect(
    renderer!.root.findByProps({ testID: 'houses-loading' }),
  ).toBeDefined();
  await act(async () => {
    pending.resolve(response(loadHouses.mock.calls[1][0], houses));
  });
  expect(cards()).toHaveLength(2);
  expect(
    renderer!.root.findAllByProps({ testID: 'houses-retry' }),
  ).toHaveLength(0);
});

test.each([null, {}, [null], [{ name: 'Missing identifier' }]])(
  'a malformed house response offers retry: %j',
  async data => {
    loadHouses.mockImplementationOnce(async config => response(config, data));
    await renderScreen();
    expect(hasText('Unable to load your houses. Please try again.')).toBe(true);
    expect(
      renderer!.root.findByProps({ testID: 'houses-retry' }),
    ).toBeDefined();
    expect(hasText('No houses yet')).toBe(false);
  },
);

test('a response from an abandoned load cannot replace houses after returning', async () => {
  const pending = deferred<AxiosResponse>();
  loadHouses.mockReturnValueOnce(pending.promise);
  await renderScreen();
  await focusScreen(false);
  await focusScreen(true);
  expect(cards()).toHaveLength(2);
  await act(async () => {
    pending.resolve(response(loadHouses.mock.calls[0][0], []));
  });
  expect(cards()).toHaveLength(2);
  expect(hasText('No houses yet')).toBe(false);
});

test('a house response belonging to the previous session is ignored', async () => {
  const pending = deferred<AxiosResponse>();
  loadHouses.mockReturnValueOnce(pending.promise);
  await renderScreen();
  AuthSessionService.beginAuthentication();
  await act(async () => {
    pending.resolve(response(loadHouses.mock.calls[0][0], houses));
  });
  expect(cards()).toHaveLength(0);
  expect(mockNavigation.navigate).not.toHaveBeenCalled();
});

test('a failed refresh hides cached houses and prevents submitting a stale selection', async () => {
  await renderScreen();
  await selectHouse();
  const press = button().props.onPress;
  loadHouses.mockRejectedValueOnce(
    new AxiosError('Network unavailable', 'ERR_NETWORK'),
  );
  await focusScreen(false);
  await focusScreen(true);
  expect(cards()).toHaveLength(0);
  expect(
    renderer!.root.findAllByProps({ testID: 'request-quote' }),
  ).toHaveLength(0);
  await act(async () => {
    await press();
  });
  expect(mutation).not.toHaveBeenCalled();
});

test('the quote service sends only catalog identifiers even if extra properties are present', async () => {
  const packageInfo = {
    packageId: 'package-a',
    packagePriceId: 'price-a',
    initialPrice: 1,
    range: 99999,
    userId: 'another-user',
  };
  const result = await QuoteService.createPackageOrder(
    'house-a',
    packageInfo,
    AuthSessionService.getVersion(),
  );
  expect(result.success).toBe(true);
  expect(JSON.parse(mutation.mock.calls[0][0].data as string)).toEqual({
    packageId: 'package-a',
    packagePriceId: 'price-a',
  });
});

test('rapid presses send once, lock selection and navigate once after confirmation', async () => {
  const pending = deferred<AxiosResponse>();
  mutation.mockReturnValue(pending.promise);
  await renderScreen();
  await selectHouse();
  const press = button().props.onPress;
  let request!: Promise<void>;
  await act(async () => {
    request = press();
    await press();
    cards()[1].props.handleSelectHouse('house-b');
  });
  expect(mutation).toHaveBeenCalledTimes(1);
  expect(mutation.mock.calls[0][0]).toMatchObject({
    url: '/api/user/order-package/house-a',
    authSessionVersion: AuthSessionService.getVersion(),
  });
  expect(JSON.parse(mutation.mock.calls[0][0].data as string)).toEqual({
    packageId: 'package-a',
    packagePriceId: 'price-a',
  });
  expect(button().props.accessibilityState).toEqual({
    disabled: true,
    busy: true,
  });
  expect(cards().every(card => card.props.houseSelected === 'house-a')).toBe(
    true,
  );
  expect(cards().every(card => card.findByType(Pressable).props.disabled)).toBe(
    true,
  );
  expect(mockNavigation.goBack).not.toHaveBeenCalled();
  await act(async () => {
    pending.resolve(response(mutation.mock.calls[0][0], {}));
    await request;
  });
  expect(Alert.alert).toHaveBeenCalledWith(
    'Quote requested',
    'Your quote request has been sent.',
  );
  expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
  await act(async () => {
    await button().props.onPress();
  });
  expect(mutation).toHaveBeenCalledTimes(1);
  expect(loadHouses).toHaveBeenCalledTimes(1);
});

test('a rejected request preserves selection and allows a successful retry', async () => {
  mutation.mockImplementationOnce(async config => {
    throw new AxiosError(
      'Bad request',
      'ERR_BAD_REQUEST',
      config,
      {},
      {
        ...response(config, {
          statusCode: 400,
          error: 'Bad Request',
          message: 'This package is unavailable.',
        }),
        status: 400,
      },
    );
  });
  await renderScreen();
  await selectHouse();
  await act(async () => {
    await button().props.onPress();
  });
  expect(mockNotify).toHaveBeenCalledWith(
    'This package is unavailable.',
    'error',
  );
  expect(button().props.disabled).toBe(false);
  expect(cards()[0].props.houseSelected).toBe('house-a');
  expect(mockNavigation.goBack).not.toHaveBeenCalled();
  expect(Alert.alert).not.toHaveBeenCalled();
  await act(async () => {
    await button().props.onPress();
  });
  expect(mutation).toHaveBeenCalledTimes(2);
  expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
});

test('an unexpected service error unlocks the form with an English error', async () => {
  jest
    .spyOn(QuoteService, 'createPackageOrder')
    .mockRejectedValueOnce(new Error('Unexpected failure'));
  await renderScreen();
  await selectHouse();
  await act(async () => {
    await button().props.onPress();
  });
  expect(mockNotify).toHaveBeenCalledWith(
    'Unable to request a quote. Please try again.',
    'error',
  );
  expect(button().props.disabled).toBe(false);
  expect(mockNavigation.goBack).not.toHaveBeenCalled();
});

test('a connection timeout keeps the selected house and unlocks the form', async () => {
  mutation.mockImplementationOnce(async config => {
    throw new AxiosError('Request timed out', 'ECONNABORTED', config);
  });
  await renderScreen();
  await selectHouse();
  await act(async () => {
    await button().props.onPress();
  });
  expect(mockNotify).toHaveBeenCalledWith(
    'Unable to connect. Please try again later.',
    'error',
  );
  expect(button().props.disabled).toBe(false);
  expect(cards()[0].props.houseSelected).toBe('house-a');
  expect(mockNavigation.goBack).not.toHaveBeenCalled();
  expect(await TokenService.getAccessToken()).toBe('access-a');
});

test('a late success after going back does not show a message or navigate again', async () => {
  const request = await beginRequest();
  await act(async () => {
    renderer!.root.findByProps({ testID: 'quote-back' }).props.onPress();
    renderer!.root.findByProps({ testID: 'quote-back' }).props.onPress();
  });
  await request.finish();
  expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
  expect(Alert.alert).not.toHaveBeenCalled();
  expect(mockNotify).not.toHaveBeenCalled();
});

test('a late error after leaving the screen is ignored', async () => {
  const pending =
    deferred<Awaited<ReturnType<typeof QuoteService.createPackageOrder>>>();
  jest
    .spyOn(QuoteService, 'createPackageOrder')
    .mockReturnValue(pending.promise);
  await renderScreen();
  await selectHouse();
  let request!: Promise<void>;
  await act(async () => {
    request = button().props.onPress();
  });
  await focusScreen(false);
  await act(async () => {
    pending.resolve({
      success: false,
      message: 'This package is unavailable.',
    });
    await request;
  });
  expect(mockNotify).not.toHaveBeenCalled();
  expect(Alert.alert).not.toHaveBeenCalled();
  expect(mockNavigation.goBack).not.toHaveBeenCalled();
});

test('leaving and returning ignores the old response and keeps pending requests locked', async () => {
  const request = await beginRequest();
  await focusScreen(false);
  await focusScreen(true);
  await act(async () => {
    await button().props.onPress();
  });
  expect(mutation).toHaveBeenCalledTimes(1);
  await request.finish();
  expect(mockNavigation.goBack).not.toHaveBeenCalled();
  expect(Alert.alert).not.toHaveBeenCalled();
  expect(button().props.disabled).toBe(false);
  await act(async () => {
    await button().props.onPress();
  });
  expect(mutation).toHaveBeenCalledTimes(2);
});

test('unmounting suppresses late success messages and navigation', async () => {
  const request = await beginRequest();
  await act(async () => {
    renderer!.unmount();
  });
  renderer = undefined;
  await request.finish();
  expect(mockNavigation.goBack).not.toHaveBeenCalled();
  expect(Alert.alert).not.toHaveBeenCalled();
  expect(mockNotify).not.toHaveBeenCalled();
});

test('a response from the previous account cannot affect the new session', async () => {
  const request = await beginRequest();
  const version = AuthSessionService.beginAuthentication()!;
  await TokenService.saveTokens('access-b', 'refresh-b', version);
  await request.finish();
  expect(mockNavigation.goBack).not.toHaveBeenCalled();
  expect(Alert.alert).not.toHaveBeenCalled();
  expect(mockNotify).not.toHaveBeenCalled();
  expect(await TokenService.getAccessToken()).toBe('access-b');
});

test.each([
  { packageId: 'package-b', packagePriceId: 'price-b' },
  { packageId: 'package-a', packagePriceId: 'price-b' },
])(
  'changing the selected package or price suppresses the old response: %j',
  async packageInfo => {
    const request = await beginRequest();
    const nextRoute = {
      ...route,
      params: {
        packageInfo,
      },
    };
    await act(async () => {
      renderer!.update(
        <SelectHomeScreen route={nextRoute} navigation={navigation} />,
      );
    });
    await request.finish();
    expect(mockNavigation.goBack).not.toHaveBeenCalled();
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(mockNotify).not.toHaveBeenCalled();
    expect(button().props.disabled).toBe(false);
  },
);
