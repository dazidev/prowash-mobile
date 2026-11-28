import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { Alert } from 'react-native';
import axios, {
  AxiosError,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios';
import AddHouseScreen from '../app/presentation/views/screens/userProfile/AddHouseScreen';
import { InputCustom } from '../app/presentation/views/components/InputCustom';
import { api } from '../app/infrastructure/config/axios.config';
import { AuthSessionService } from '../app/infrastructure/services/auth/auth-session.service';
import { TokenService } from '../app/infrastructure/services/auth/token.service';
import { UserService } from '../app/infrastructure/services/user.service';

const mockStorage = new Map<string, string>();
const mockNotify = jest.fn();
const mockShowSheet = jest.fn();
const mockPickPhoto = jest.fn();
const mockNavigation = { isFocused: jest.fn(() => true), goBack: jest.fn() };
jest.mock('react-native', () => ({
  Platform: { OS: 'ios' },
  StyleSheet: { create: (value: unknown) => value, absoluteFillObject: {} },
  Alert: { alert: jest.fn() },
  View: 'View',
  Text: 'Text',
  ScrollView: 'ScrollView',
  TouchableOpacity: 'TouchableOpacity',
  Pressable: 'Pressable',
  Image: 'Image',
}));
jest.mock('@react-navigation/native', () => {
  const ReactModule = jest.requireActual<typeof import('react')>('react');
  return {
    useNavigation: () => mockNavigation,
    useFocusEffect: (callback: () => () => void) =>
      ReactModule.useEffect(callback, [callback]),
  };
});
jest.mock('@expo/react-native-action-sheet', () => ({
  useActionSheet: () => ({ showActionSheetWithOptions: mockShowSheet }),
}));
jest.mock(
  '../app/presentation/views/components/CleaningBackground',
  () => () => null,
);
jest.mock('../app/presentation/views/components/InputCustom', () => ({
  InputCustom: 'InputCustom',
}));
jest.mock('../app/infrastructure/adapters/camara.adapter', () => ({
  CamaraAdapter: {
    getPicturesFromLibrary: (...args: unknown[]) => mockPickPhoto(...args),
  },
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

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;
const house = {
  id: 'house-new',
  name: 'My home',
  street: 'Main Street',
  complementStreet: '',
  city: 'Anderson',
  state: 'SC',
  zipcode: '29601',
};
const photo = {
  uri: 'file:///house.jpg',
  type: 'image/jpeg',
  fileName: 'house.jpg',
  fileSize: 100,
};
let renderer: ReactTestRenderer.ReactTestRenderer | undefined;
let mutation: jest.Mock<Promise<AxiosResponse>, [InternalAxiosRequestConfig]>;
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
function button() {
  return renderer!.root.findByProps({ testID: 'save-house' });
}
function input(title: string) {
  return renderer!.root
    .findAllByType(InputCustom)
    .find(node => node.props.title === title)!;
}
async function renderScreen(returnOnSave = true) {
  await act(async () => {
    renderer = ReactTestRenderer.create(
      <AddHouseScreen returnOnSave={returnOnSave} />,
    );
  });
}
async function fillForm() {
  await act(async () => {
    input('*House name').props.onChangeText(house.name);
    input('*Street').props.onChangeText(house.street);
    input('*Zip code').props.onChangeText(house.zipcode);
    renderer!.root.findByProps({ testID: 'add-house-city' }).props.onPress();
  });
}

beforeEach(async () => {
  const version = AuthSessionService.beginLogout();
  await TokenService.clearTokens(version);
  AuthSessionService.completeLogout(version);
  jest.clearAllMocks();
  mockNavigation.isFocused.mockReturnValue(true);
  mockShowSheet.mockImplementation((_options, callback) => callback(1));
  mockPickPhoto.mockResolvedValue([photo]);
  mutation = jest.fn(async config => response(config, house));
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

test('incomplete details cannot create a house or leave the form', async () => {
  await renderScreen();
  expect(button().props.disabled).toBe(true);
  await act(async () => {
    await button().props.onPress();
  });
  expect(mutation).not.toHaveBeenCalled();
  expect(mockNavigation.goBack).not.toHaveBeenCalled();
});

test('saving a quote house sends once, waits for confirmation and returns once', async () => {
  const pending = deferred<AxiosResponse>();
  mutation.mockReturnValueOnce(pending.promise);
  await renderScreen();
  await fillForm();
  const press = button().props.onPress;
  let saving!: Promise<void>;
  await act(async () => {
    saving = press();
    await press();
  });
  expect(mutation).toHaveBeenCalledTimes(1);
  expect(button().props.disabled).toBe(true);
  expect(input('*Street').props.editable).toBe(false);
  expect(mockNavigation.goBack).not.toHaveBeenCalled();
  expect(mutation.mock.calls[0][0]).toMatchObject({
    url: '/api/user/house',
    authSessionVersion: AuthSessionService.getVersion(),
  });
  expect(JSON.parse(mutation.mock.calls[0][0].data as string)).toEqual({
    name: house.name,
    street: house.street,
    complementStreet: house.complementStreet,
    city: house.city,
    state: house.state,
    zipcode: house.zipcode,
  });
  await act(async () => {
    pending.resolve(response(mutation.mock.calls[0][0], house));
    await saving;
  });
  expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
  expect(Alert.alert).toHaveBeenCalledWith(
    'House saved',
    'Your house has been saved.',
  );
  await act(async () => {
    await button().props.onPress();
    renderer!.root.findByProps({ testID: 'add-house-back' }).props.onPress();
  });
  expect(mutation).toHaveBeenCalledTimes(1);
  expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
});

test('a failed save preserves the fields and allows retry without leaving the form', async () => {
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
          message: 'Unable to save this address.',
        }),
        status: 400,
      },
    );
  });
  await renderScreen();
  await fillForm();
  await act(async () => {
    await button().props.onPress();
  });
  expect(mockNotify).toHaveBeenCalledWith(
    'Unable to save this address.',
    'error',
  );
  expect(input('*House name').props.value).toBe(house.name);
  expect(button().props.disabled).toBe(false);
  expect(mockNavigation.goBack).not.toHaveBeenCalled();
  await act(async () => {
    await button().props.onPress();
  });
  expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
});

test('cancelling returns once without creating a house', async () => {
  await renderScreen();
  await fillForm();
  const press = renderer!.root.findByProps({ testID: 'add-house-back' }).props
    .onPress;
  await act(async () => {
    press();
    press();
    await button().props.onPress();
  });
  expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
  expect(mutation).not.toHaveBeenCalled();
});

test('a late save after cancellation does not navigate again or show success', async () => {
  const pending = deferred<AxiosResponse>();
  mutation.mockReturnValueOnce(pending.promise);
  await renderScreen();
  await fillForm();
  let saving!: Promise<void>;
  await act(async () => {
    saving = button().props.onPress();
  });
  await act(async () => {
    renderer!.root.findByProps({ testID: 'add-house-back' }).props.onPress();
  });
  await act(async () => {
    pending.resolve(response(mutation.mock.calls[0][0], house));
    await saving;
  });
  expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
  expect(Alert.alert).not.toHaveBeenCalled();
  expect(mockNotify).not.toHaveBeenCalled();
});

test('a late save after changing accounts cannot upload a photo or leave the new session', async () => {
  const pending = deferred<AxiosResponse>();
  mutation.mockReturnValueOnce(pending.promise);
  const upload = jest.spyOn(UserService, 'uploadHousePhoto');
  await renderScreen();
  await fillForm();
  await act(async () => {
    await renderer!.root
      .findByProps({ testID: 'add-house-photo' })
      .props.onPress();
  });
  let saving!: Promise<void>;
  await act(async () => {
    saving = button().props.onPress();
  });
  const version = AuthSessionService.beginAuthentication()!;
  await TokenService.saveTokens('access-b', 'refresh-b', version);
  await act(async () => {
    pending.resolve(response(mutation.mock.calls[0][0], house));
    await saving;
  });
  expect(upload).not.toHaveBeenCalled();
  expect(mockNavigation.goBack).not.toHaveBeenCalled();
  expect(Alert.alert).not.toHaveBeenCalled();
  expect(mockNotify).not.toHaveBeenCalled();
  expect(await TokenService.getAccessToken()).toBe('access-b');
});

test('a late response after unmounting cannot leave the next screen', async () => {
  const pending = deferred<AxiosResponse>();
  mutation.mockReturnValueOnce(pending.promise);
  await renderScreen();
  await fillForm();
  let saving!: Promise<void>;
  await act(async () => {
    saving = button().props.onPress();
  });
  await act(async () => {
    renderer!.unmount();
  });
  renderer = undefined;
  await act(async () => {
    pending.resolve(response(mutation.mock.calls[0][0], house));
    await saving;
  });
  expect(mockNavigation.goBack).not.toHaveBeenCalled();
  expect(Alert.alert).not.toHaveBeenCalled();
});

test.each(['failure', 'exception'])(
  'a photo %s preserves the saved house and returns with a warning',
  async failure => {
    const upload = jest.spyOn(UserService, 'uploadHousePhoto');
    if (failure === 'failure') upload.mockResolvedValueOnce({ success: false });
    else upload.mockRejectedValueOnce(new Error('Upload failed'));
    await renderScreen();
    await fillForm();
    await act(async () => {
      await renderer!.root
        .findByProps({ testID: 'add-house-photo' })
        .props.onPress();
    });
    await act(async () => {
      await button().props.onPress();
    });
    expect(mutation).toHaveBeenCalledTimes(1);
    expect(upload).toHaveBeenCalledWith(
      photo,
      house.id,
      AuthSessionService.getVersion(),
    );
    expect(Alert.alert).toHaveBeenCalledWith(
      'House saved',
      'Your house was saved, but its photo could not be uploaded.',
    );
    expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
  },
);

test('saving from profile keeps its existing form flow and clears the saved fields', async () => {
  await renderScreen(false);
  await fillForm();
  await act(async () => {
    await button().props.onPress();
  });
  expect(mockNavigation.goBack).not.toHaveBeenCalled();
  expect(mockNotify).toHaveBeenCalledWith(
    'House saved successfully',
    'success',
  );
  expect(input('*House name').props.value).toBe('');
  expect(button().props.disabled).toBe(true);
});

test('a failed photo transfer is not attached to the house', async () => {
  mutation.mockImplementation(async config =>
    response(config, {
      uploadUrl: 'https://images.example.com/upload',
      key: 'house-photo',
    }),
  );
  const fetchPhoto = jest.spyOn(globalThis, 'fetch');
  fetchPhoto.mockResolvedValueOnce({
    blob: async () => new Blob(),
  } as Response);
  fetchPhoto.mockResolvedValueOnce({ ok: false } as Response);
  const result = await UserService.uploadHousePhoto(
    photo,
    house.id,
    AuthSessionService.getVersion(),
  );
  expect(result.success).toBe(false);
  expect(mutation).toHaveBeenCalledTimes(1);
  expect(mutation.mock.calls[0][0].url).toBe('/api/user/uploads-sign');
});

test('saving a house with a photo attaches it before returning to the quote', async () => {
  mutation.mockImplementation(async config =>
    response(
      config,
      config.url === '/api/user/uploads-sign'
        ? { uploadUrl: 'https://images.example.com/upload', key: 'house-photo' }
        : house,
    ),
  );
  const fetchPhoto = jest.spyOn(globalThis, 'fetch');
  fetchPhoto.mockResolvedValueOnce({
    blob: async () => new Blob(),
  } as Response);
  fetchPhoto.mockResolvedValueOnce({ ok: true } as Response);
  await renderScreen();
  await fillForm();
  await act(async () => {
    await renderer!.root
      .findByProps({ testID: 'add-house-photo' })
      .props.onPress();
  });
  await act(async () => {
    await button().props.onPress();
  });
  expect(mutation.mock.calls.map(([config]) => config.url)).toEqual([
    '/api/user/house',
    '/api/user/uploads-sign',
    `/api/user/house/${house.id}/photo-attach`,
  ]);
  expect(
    mutation.mock.calls.every(
      ([config]) =>
        config.authSessionVersion === AuthSessionService.getVersion(),
    ),
  ).toBe(true);
  expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
  expect(Alert.alert).toHaveBeenCalledWith(
    'House saved',
    'Your house has been saved.',
  );
});

test('a photo picker error keeps the form available for saving', async () => {
  mockPickPhoto.mockRejectedValueOnce(new Error('Library unavailable'));
  await renderScreen();
  await fillForm();
  await act(async () => {
    await renderer!.root
      .findByProps({ testID: 'add-house-photo' })
      .props.onPress();
  });
  expect(mockNotify).toHaveBeenCalledWith(
    'Unable to select a photo. Please try again.',
    'error',
  );
  expect(button().props.disabled).toBe(false);
  expect(mockNavigation.goBack).not.toHaveBeenCalled();
});

test('a session change during photo transfer prevents attaching it with the new account', async () => {
  mutation.mockImplementation(async config =>
    response(config, {
      uploadUrl: 'https://images.example.com/upload',
      key: 'house-photo',
    }),
  );
  const version = AuthSessionService.getVersion();
  const fetchPhoto = jest.spyOn(globalThis, 'fetch');
  fetchPhoto.mockResolvedValueOnce({
    blob: async () => new Blob(),
  } as Response);
  fetchPhoto.mockImplementationOnce(async () => {
    AuthSessionService.beginAuthentication();
    return { ok: true } as Response;
  });
  const result = await UserService.uploadHousePhoto(photo, house.id, version);
  expect(result.success).toBe(false);
  expect(mutation).toHaveBeenCalledTimes(1);
});
