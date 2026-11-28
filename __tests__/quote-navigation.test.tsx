import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import AppTabNavigator from '../app/presentation/navigation/AppTabNavigator';

const mockFocusedRoute = jest.fn();
jest.mock('react-native', () => ({
  StyleSheet: { create: (value: unknown) => value },
  View: 'View',
}));
jest.mock('@react-navigation/native', () => ({
  getFocusedRouteNameFromRoute: (...args: unknown[]) =>
    mockFocusedRoute(...args),
}));
jest.mock('@react-navigation/native-stack', () => ({
  createNativeStackNavigator: () => ({
    Navigator: 'StackNavigator',
    Screen: 'StackScreen',
  }),
}));
jest.mock('@react-navigation/bottom-tabs', () => ({
  createBottomTabNavigator: () => ({
    Navigator: 'TabNavigator',
    Screen: 'TabScreen',
  }),
}));
jest.mock('@expo/react-native-action-sheet', () => ({
  ActionSheetProvider: 'ActionSheetProvider',
}));
jest.mock('react-native-vector-icons/Ionicons', () => 'Ionicons');
jest.mock('../app/presentation/views/screens/principal/HomeScreen', () => ({
  HomeScreen: 'HomeScreen',
}));
jest.mock(
  '../app/presentation/views/screens/principal/UserProfileScreen',
  () => ({ UserProfileScreen: 'UserProfileScreen' }),
);
jest.mock('../app/presentation/views/screens/principal/ServicesScreen', () => ({
  ServicesScreen: 'ServicesScreen',
}));
jest.mock(
  '../app/presentation/views/screens/principal/order/SelectHomeScreen',
  () => ({ SelectHomeScreen: 'SelectHomeScreen' }),
);
jest.mock(
  '../app/presentation/views/screens/principal/membership/MembershipScreen',
  () => ({ MembershipScreen: 'MembershipScreen' }),
);
jest.mock(
  '../app/presentation/views/screens/principal/membership/QuotesScreen',
  () => ({ QuotesScreen: 'QuotesScreen' }),
);
jest.mock(
  '../app/presentation/views/screens/userProfile/EditProfileScreen',
  () => ({ EditProfileScreen: 'EditProfileScreen' }),
);
jest.mock(
  '../app/presentation/views/screens/userProfile/ChangeEmailAddressScreen',
  () => ({ ChangeEmailAddressScreen: 'ChangeEmailAddressScreen' }),
);
jest.mock(
  '../app/presentation/views/screens/userProfile/ChangePasswordScreen',
  () => ({ ChangePasswordScreen: 'ChangePasswordScreen' }),
);
jest.mock(
  '../app/presentation/views/screens/userProfile/TermsAndConditionsScreen',
  () => ({ TermsAndConditionsScreen: 'TermsAndConditionsScreen' }),
);
jest.mock(
  '../app/presentation/views/screens/userProfile/ManageHousesScreen',
  () => ({ ManageHousesScreen: 'ManageHousesScreen' }),
);
jest.mock(
  '../app/presentation/views/screens/userProfile/AddHouseScreen',
  () => 'AddHouseForm',
);

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;
let trees: ReactTestRenderer.ReactTestRenderer[] = [];
async function render(element: React.ReactElement) {
  let tree!: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    tree = ReactTestRenderer.create(element);
  });
  trees.push(tree);
  return tree;
}
afterEach(async () => {
  await act(async () => {
    trees.forEach(tree => tree.unmount());
  });
  trees = [];
  jest.clearAllMocks();
});

test('the quote house route stays in the services stack and provides its city picker context', async () => {
  const tabs = await render(<AppTabNavigator />);
  const services = tabs.root.findByProps({ name: 'ServicesTab' });
  const Navigator = services.props.component as React.ComponentType;
  const stack = await render(<Navigator />);
  const sheet = stack.root.find(
    node => String(node.type) === 'ActionSheetProvider',
  );
  expect(
    sheet
      .findAll(node => String(node.type) === 'StackScreen')
      .map(node => node.props.name),
  ).toEqual(['Services', 'SelectHouse', 'AddQuoteHouse']);
  const Form = sheet.findByProps({ name: 'AddQuoteHouse' }).props
    .component as React.ComponentType;
  const form = await render(<Form />);
  expect(form.root.findByProps({ returnOnSave: true })).toBeDefined();
});

test('the services tab bar is hidden only while adding a quote house', async () => {
  const tabs = await render(<AppTabNavigator />);
  const options = tabs.root.findByProps({ name: 'ServicesTab' }).props.options;
  mockFocusedRoute.mockReturnValueOnce('AddQuoteHouse');
  expect(options({ route: {} }).tabBarStyle).toEqual({ display: 'none' });
  mockFocusedRoute.mockReturnValueOnce('SelectHouse');
  expect(options({ route: {} }).tabBarStyle.display).toBeUndefined();
});
