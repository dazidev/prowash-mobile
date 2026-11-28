import React, { useCallback, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  View,
  TouchableOpacity,
  Text,
} from 'react-native';
import CleaningBackground from '../../components/CleaningBackground';
import { ServiceCard } from '../../components/services/ServiceCard';
import { CatalogService } from '../../../../infrastructure/services/catalog/catalog.service';
import type {
  PackageInfo,
  PackageResponse,
  ServicesStackParamList,
} from '../../../../domain';
import { colors } from '../../../theme/colors';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

type Props = NativeStackScreenProps<ServicesStackParamList, 'Services'>;

export const ServicesScreen = ({ navigation }: Props) => {
  const [data, setData] = useState<PackageResponse[]>();

  useFocusEffect(
    useCallback(() => {
      const loadPackages = async () => {
        const packages = await CatalogService.getPackages();

        if (packages.data) {
          setData(packages.data);
        }
      };

      loadPackages();
    }, []),
  );

  const handleSelectPackage = (packageInfo: PackageInfo) => {
    navigation.navigate('SelectHouse', { packageInfo });
  };

  return (
    <>
      <CleaningBackground />
      <View style={styles.selectorContainer}>
        <View style={styles.mainToggle}>
          <View
            accessible
            accessibilityRole="tab"
            accessibilityLabel="Packages"
            accessibilityState={{ selected: true }}
            style={[styles.toggle, styles.activeToggle]}
          >
            <Text style={styles.textToggle}>Packages</Text>
          </View>
          <TouchableOpacity
            accessible
            accessibilityRole="tab"
            accessibilityLabel="Services, coming soon"
            accessibilityState={{ disabled: true, selected: false }}
            disabled
            style={[styles.toggle, styles.disabledToggle]}
          >
            <Text style={[styles.textToggle, styles.inactiveToggleText]}>
              Services
            </Text>
            <Text style={styles.comingSoonText}>Coming soon</Text>
          </TouchableOpacity>
        </View>
      </View>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.scrollContent}
      >
        {data &&
          data.map(pack => (
            <ServiceCard
              key={pack.id}
              packageInfo={pack}
              onSelectPackage={handleSelectPackage}
            />
          ))}
      </ScrollView>
    </>
  );
};

const styles = StyleSheet.create({
  selectorContainer: { width: 'auto', marginTop: 70 },
  activeToggle: { backgroundColor: colors.principalWhite },
  disabledToggle: { opacity: 0.6 },
  inactiveToggleText: { color: colors.principalWhite },
  comingSoonText: { color: colors.principalWhite, fontSize: 12, marginTop: 2 },
  scrollContent: { paddingBottom: 120 },
  container: {
    flex: 1,
    flexDirection: 'column',
    paddingTop: 10,
    alignContent: 'center',
    paddingHorizontal: 16,
  },
  mainToggle: {
    display: 'flex',
    flexDirection: 'row',
    alignSelf: 'center',
    gap: 6,
    padding: 6,
    marginBottom: 10,
    justifyContent: 'center',
    backgroundColor: colors.principalBlue,
    borderRadius: 20,
  },
  textToggle: {
    fontSize: 20,
  },
  toggle: {
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 15,
  },
});
