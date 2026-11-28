import React, { useEffect, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { colors } from '../../../theme/colors';
import type { PackageInfo, PackageResponse } from '../../../../domain';

interface Props {
  packageInfo: PackageResponse;
  onSelectPackage: (packageSelected: PackageInfo) => void;
}

export const ServiceCard = ({ packageInfo, onSelectPackage }: Props) => {
  const [priceSelected, setPriceSelected] = useState<string>('');
  const lowestPrice = packageInfo.prices.reduce<
    PackageResponse['prices'][number] | undefined
  >((min, current) => {
    return !min || current.price < min.price ? current : min;
  }, undefined);
  const selectedPrice =
    packageInfo.prices.find(price => price.id === priceSelected) ?? lowestPrice;
  const selectedPriceId = selectedPrice?.id ?? '';

  useEffect(() => {
    setPriceSelected(selectedPriceId);
  }, [selectedPriceId]);

  const setPrice = (id: string) => {
    if (packageInfo.prices.some(price => price.id === id)) setPriceSelected(id);
  };

  const handleSelectPackage = () => {
    if (selectedPrice) {
      const packageSelected = {
        packageId: packageInfo.id,
        initialPrice: +selectedPrice.price,
        range: +selectedPrice.name,
      };

      onSelectPackage(packageSelected);
    }
  };

  return (
    <View style={styles.cardWrapper}>
      <View style={styles.titleContainer}>
        <Text style={styles.cardTitle}>{packageInfo.name}</Text>
      </View>
      <View style={styles.cardContainer}>
        <View style={styles.rangesContainers}>
          {packageInfo.prices.map(price => (
            <Pressable
              key={price.id}
              style={styles.buttonRange}
              onPress={() => setPrice(price.id)}
              accessibilityRole="radio"
              accessibilityState={{ selected: selectedPriceId === price.id }}
            >
              <Text
                style={[
                  styles.rangeText,
                  selectedPriceId === price.id && styles.selectedRangeText,
                ]}
              >
                Up to {price.name} <Text>ft²</Text>
              </Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.priceContainer}>
          {selectedPrice ? (
            <Text style={styles.serviceSubtitle}>
              USD <Text style={styles.priceText}>{selectedPrice.price}</Text> /
              year
            </Text>
          ) : (
            <Text style={styles.serviceSubtitle}>Pricing unavailable</Text>
          )}
        </View>
        <View>
          <Text style={styles.serviceSubtitle}>SERVICES INCLUDED</Text>
          {packageInfo.services.map(services => (
            <View key={services.id} style={styles.serviceContainer}>
              <View style={styles.serviceNameContainer}>
                <Ionicons
                  name={'checkmark-circle-outline'}
                  size={32}
                  color={colors.darkGreen}
                />
                <Text style={styles.serviceTitle}>{services.name}</Text>
              </View>
              <Text style={styles.serviceFrequency}>
                {services.amount} x year
              </Text>
            </View>
          ))}
        </View>
        <Text style={styles.priceDisclaimer}>
          * All prices shown are subject to change based on the final quote.
        </Text>
        <View>
          <TouchableOpacity
            style={[
              styles.quoteButton,
              !selectedPrice && styles.quoteButtonDisabled,
            ]}
            disabled={!selectedPrice}
            accessibilityRole="button"
            accessibilityState={{ disabled: !selectedPrice }}
            onPress={handleSelectPackage}
          >
            <Text
              style={[
                styles.quoteButtonText,
                !selectedPrice && styles.quoteButtonTextDisabled,
              ]}
            >
              Get a quote
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  cardWrapper: { marginBottom: 20 },
  rangeText: { textAlign: 'center' },
  selectedRangeText: { fontWeight: 'bold' },
  priceContainer: { marginVertical: 20, justifyContent: 'center' },
  priceText: { fontSize: 60, fontWeight: 'bold', color: 'black' },
  serviceNameContainer: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  priceDisclaimer: { textAlign: 'center', color: 'gray' },
  quoteButtonDisabled: { backgroundColor: colors.bgInactive },
  quoteButtonText: { textAlign: 'center', fontSize: 20, fontWeight: 'bold' },
  quoteButtonTextDisabled: { color: colors.itemInactive },
  container: {
    flex: 1,
    flexDirection: 'column',
    paddingVertical: 100,
    alignContent: 'center',
    paddingHorizontal: 16,
  },
  title: {
    fontSize: 40,
    color: 'black',
    textAlign: 'center',
  },
  cardContainer: {
    flex: 1,
    flexDirection: 'column',
    backgroundColor: colors.principalWhite,
    padding: 8,
    marginTop: 8,
    borderRadius: 15,
    textAlign: 'center',
  },
  titleContainer: {
    flex: 1,
    backgroundColor: colors.darkGreen,
    paddingVertical: 8,
  },
  cardTitle: {
    fontSize: 40,
    color: 'black',
    textAlign: 'center',
    fontWeight: 'bold',
  },
  serviceContainer: {
    display: 'flex',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginVertical: 10,
  },
  serviceTitle: {
    fontSize: 22,
    color: 'black',
    textAlign: 'left',
    fontWeight: 'bold',
  },
  serviceSubtitle: {
    fontSize: 18,
    color: 'gray',
    textAlign: 'center',
  },
  serviceFrequency: {
    backgroundColor: colors.bgSuccess,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 15,
  },
  buttonRange: {
    backgroundColor: colors.itemInactive,
    width: 110,
    justifyContent: 'center',
    padding: 5,
    borderRadius: 5,
  },
  rangesContainers: {
    flexDirection: 'row',
    gap: 5,
    marginTop: 10,
    justifyContent: 'center',
  },
  quoteButton: {
    backgroundColor: colors.darkGreen,
    padding: 10,
    textAlign: 'center',
    borderRadius: 10,
    marginTop: 10,
  },
});
