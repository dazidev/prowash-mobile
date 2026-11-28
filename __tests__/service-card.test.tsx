import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { Pressable, TouchableOpacity } from 'react-native';
import { ServiceCard } from '../app/presentation/views/components/services/ServiceCard';
import type { PackageResponse } from '../app/domain';

jest.mock('react-native', () => ({
  StyleSheet: { create: (value: unknown) => value },
  Text: 'Text',
  View: 'View',
  Pressable: 'Pressable',
  TouchableOpacity: 'TouchableOpacity',
}));
jest.mock('react-native-vector-icons/Ionicons', () => 'Ionicons');

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const prices: PackageResponse['prices'] = [
  { id: 'large', price: 300, name: '3000', unit: 'ft²' },
  { id: 'small', price: 100, name: '1000', unit: 'ft²' },
  { id: 'medium', price: 200, name: '2000', unit: 'ft²' },
];
const packageInfo: PackageResponse = {
  id: 'package-a',
  name: 'Home cleaning',
  prices,
  services: [
    { id: 'included-a', serviceId: 'service-a', name: 'House wash', amount: 2 },
  ],
};
const onSelectPackage = jest.fn();
let renderer: ReactTestRenderer.ReactTestRenderer | undefined;

async function renderCard(availablePrices = prices) {
  await act(async () => {
    renderer = ReactTestRenderer.create(
      <ServiceCard
        packageInfo={{ ...packageInfo, prices: availablePrices }}
        onSelectPackage={onSelectPackage}
      />,
    );
  });
}
async function updatePrices(availablePrices: PackageResponse['prices']) {
  await act(async () => {
    renderer!.update(
      <ServiceCard
        packageInfo={{ ...packageInfo, prices: availablePrices }}
        onSelectPackage={onSelectPackage}
      />,
    );
  });
}
function button() {
  return renderer!.root.findByType(TouchableOpacity);
}
function range(id: string) {
  const index = renderer!.root
    .findByType(ServiceCard)
    .props.packageInfo.prices.findIndex(
      (price: PackageResponse['prices'][number]) => price.id === id,
    );
  return renderer!.root.findAllByType(Pressable)[index];
}
function hasText(value: string | number) {
  return (
    renderer!.root.findAll(node => node.props.children === value).length > 0
  );
}

beforeEach(() => {
  jest.clearAllMocks();
});
afterEach(async () => {
  if (renderer) await act(async () => renderer?.unmount());
  renderer = undefined;
});

test('an empty price list shows availability and prevents quote navigation', async () => {
  await renderCard([]);
  expect(hasText('Pricing unavailable')).toBe(true);
  expect(hasText('House wash')).toBe(true);
  expect(button().props.disabled).toBe(true);
  expect(button().props.accessibilityState).toEqual({ disabled: true });
  expect(renderer!.root.findAllByType(Pressable)).toHaveLength(0);
  await act(async () => {
    button().props.onPress();
  });
  expect(onSelectPackage).not.toHaveBeenCalled();
});

test('the lowest price is selected and produces the expected quote payload', async () => {
  await renderCard();
  expect(range('small').props.accessibilityState.selected).toBe(true);
  expect(hasText(100)).toBe(true);
  expect(button().props.disabled).toBe(false);
  await act(async () => {
    button().props.onPress();
  });
  expect(onSelectPackage).toHaveBeenCalledWith({
    packageId: 'package-a',
    initialPrice: 100,
    range: 1000,
  });
});

test('selecting another range updates its price and the quote payload', async () => {
  await renderCard();
  await act(async () => {
    range('medium').props.onPress();
  });
  expect(range('medium').props.accessibilityState.selected).toBe(true);
  expect(range('small').props.accessibilityState.selected).toBe(false);
  expect(hasText(200)).toBe(true);
  await act(async () => {
    button().props.onPress();
  });
  expect(onSelectPackage).toHaveBeenCalledWith({
    packageId: 'package-a',
    initialPrice: 200,
    range: 2000,
  });
});

test('catalog updates retain a valid selection and use its current price', async () => {
  await renderCard();
  await act(async () => {
    range('medium').props.onPress();
  });
  await updatePrices([
    { ...prices[2], price: 250 },
    { ...prices[0], price: 50 },
    prices[1],
  ]);
  expect(range('medium').props.accessibilityState.selected).toBe(true);
  expect(hasText(250)).toBe(true);
  await act(async () => {
    button().props.onPress();
  });
  expect(onSelectPackage).toHaveBeenCalledWith({
    packageId: 'package-a',
    initialPrice: 250,
    range: 2000,
  });
});

test('removing the selected price falls back to the lowest remaining price', async () => {
  await renderCard();
  await updatePrices([prices[0], prices[2]]);
  expect(range('medium').props.accessibilityState.selected).toBe(true);
  expect(button().props.disabled).toBe(false);
  await act(async () => {
    button().props.onPress();
  });
  expect(onSelectPackage).toHaveBeenCalledWith({
    packageId: 'package-a',
    initialPrice: 200,
    range: 2000,
  });
  await updatePrices(prices);
  expect(range('medium').props.accessibilityState.selected).toBe(true);
});

test('removing every price disables quotes and clears the previous selection', async () => {
  await renderCard();
  await act(async () => {
    range('large').props.onPress();
  });
  await updatePrices([]);
  expect(hasText('Pricing unavailable')).toBe(true);
  expect(hasText(300)).toBe(false);
  expect(button().props.disabled).toBe(true);
  await act(async () => {
    button().props.onPress();
  });
  expect(onSelectPackage).not.toHaveBeenCalled();
  await updatePrices(prices);
  expect(range('small').props.accessibilityState.selected).toBe(true);
  expect(button().props.disabled).toBe(false);
});

test('loading prices after an empty response enables a valid quote', async () => {
  await renderCard([]);
  await updatePrices([prices[2]]);
  expect(hasText('Pricing unavailable')).toBe(false);
  expect(button().props.disabled).toBe(false);
  await act(async () => {
    button().props.onPress();
  });
  expect(onSelectPackage).toHaveBeenCalledWith({
    packageId: 'package-a',
    initialPrice: 200,
    range: 2000,
  });
});

test('a zero price remains available and selectable', async () => {
  await renderCard([prices[0], { ...prices[1], price: 0 }]);
  expect(range('small').props.accessibilityState.selected).toBe(true);
  expect(button().props.disabled).toBe(false);
  await act(async () => {
    button().props.onPress();
  });
  expect(onSelectPackage).toHaveBeenCalledWith({
    packageId: 'package-a',
    initialPrice: 0,
    range: 1000,
  });
});
