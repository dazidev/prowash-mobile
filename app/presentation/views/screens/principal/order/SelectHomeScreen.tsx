import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  ActivityIndicator,
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import type { ServicesStackParamList, UserHouse } from '../../../../../domain';
import SelectHomeViewModel from '../../../../viewmodels/order/SelectHomeViewModel';
import HouseCard from '../../../components/HouseCard';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import CleaningBackground from '../../../components/CleaningBackground';
import { colors } from '../../../../theme/colors';
import { QuoteService } from '../../../../../infrastructure/services/quote/quote.service';
import { AuthSessionService } from '../../../../../infrastructure/services/auth/auth-session.service';
import TopNotification, {
  TopNotificationHandle,
} from '../../../components/overlays/TopNotification';

type Props = NativeStackScreenProps<ServicesStackParamList, 'SelectHouse'>;

type RequestScope = { active: boolean; sessionVersion: number; intent: string };

export const SelectHomeScreen = ({ route, navigation }: Props) => {
  const { packageInfo } = route.params;
  const {
    houses,
    status: houseStatus,
    error: houseError,
    getHouses,
  } = SelectHomeViewModel();
  const [houseSelected, setHouseSelected] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const selectedHouseRef = useRef('');
  const submittingRef = useRef(false);
  const completedRef = useRef(false);
  const mountedRef = useRef(true);
  const scopeRef = useRef<RequestScope | null>(null);
  const notifRef = useRef<TopNotificationHandle>(null);
  const intent = `${route.key}:${packageInfo.packageId}:${packageInfo.packagePriceId}`;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useFocusEffect(
    useCallback(() => {
      const scope = {
        active: true,
        sessionVersion: AuthSessionService.getVersion(),
        intent,
      };
      scopeRef.current = scope;
      if (!submittingRef.current) {
        completedRef.current = false;
        setIsSubmitting(false);
      }
      getHouses(
        scope.sessionVersion,
        () =>
          mountedRef.current &&
          scope.active &&
          scopeRef.current === scope &&
          navigation.isFocused(),
      );
      return () => {
        scope.active = false;
      };
    }, [getHouses, intent, navigation]),
  );

  useEffect(() => {
    if (
      houseStatus === 'ready' &&
      !houses.some(house => house.id === selectedHouseRef.current)
    ) {
      selectedHouseRef.current = '';
      setHouseSelected('');
    }
  }, [houses, houseStatus]);

  const renderedScope = scopeRef.current;

  const handleSelectHouse = (houseId: string) => {
    if (
      submittingRef.current ||
      completedRef.current ||
      houseStatus !== 'ready' ||
      !scopeRef.current?.active ||
      !navigation.isFocused()
    )
      return;
    if (!houses?.some(house => house.id === houseId)) return;
    selectedHouseRef.current = houseId;
    setHouseSelected(houseId);
  };

  const handleRequestQuote = async () => {
    const scope = scopeRef.current;
    const houseId = selectedHouseRef.current;
    if (
      submittingRef.current ||
      completedRef.current ||
      houseStatus !== 'ready' ||
      !scope?.active ||
      scope !== renderedScope ||
      scope.intent !== intent ||
      !navigation.isFocused()
    )
      return;
    if (
      !AuthSessionService.isCurrent(scope.sessionVersion) ||
      !houses?.some(house => house.id === houseId)
    )
      return;

    submittingRef.current = true;
    setIsSubmitting(true);

    const canUseResponse = () =>
      mountedRef.current &&
      scope.active &&
      scopeRef.current === scope &&
      navigation.isFocused() &&
      AuthSessionService.isCurrent(scope.sessionVersion);

    try {
      const response = await QuoteService.createPackageOrder(
        houseId,
        packageInfo,
        scope.sessionVersion,
      );
      if (!canUseResponse()) return;
      if (!response.success) {
        notifRef.current?.show(
          response.message || 'Unable to request a quote. Please try again.',
          'error',
        );
        return;
      }
      completedRef.current = true;
      scope.active = false;
      Alert.alert(
        'Quote requested',
        response.message || 'Your quote request has been sent.',
      );
      navigation.goBack();
    } catch {
      if (canUseResponse())
        notifRef.current?.show(
          'Unable to request a quote. Please try again.',
          'error',
        );
    } finally {
      submittingRef.current = false;
      if (mountedRef.current) setIsSubmitting(false);
    }
  };

  const handleGoBack = () => {
    if (!scopeRef.current?.active || !navigation.isFocused()) return;
    scopeRef.current.active = false;
    navigation.goBack();
  };

  const submissionDisabled =
    !houseSelected ||
    isSubmitting ||
    completedRef.current ||
    !houses?.some(house => house.id === houseSelected);

  const handleRetry = () => {
    const scope = scopeRef.current;
    if (!scope?.active || !navigation.isFocused() || houseStatus !== 'error')
      return;
    getHouses(
      scope.sessionVersion,
      () =>
        mountedRef.current &&
        scope.active &&
        scopeRef.current === scope &&
        navigation.isFocused(),
    );
  };

  const handleAddHouse = () => {
    const scope = scopeRef.current;
    if (
      !scope?.active ||
      !AuthSessionService.isCurrent(scope.sessionVersion) ||
      !navigation.isFocused() ||
      houseStatus !== 'ready' ||
      houses.length > 0 ||
      submittingRef.current ||
      completedRef.current
    )
      return;
    scope.active = false;
    navigation.navigate('AddQuoteHouse');
  };

  return (
    <>
      <CleaningBackground />
      <View style={styles.container}>
        <TouchableOpacity
          onPress={handleGoBack}
          accessibilityLabel="Go back"
          testID="quote-back"
          style={styles.backButton}
        >
          <Text style={styles.backText}>‹</Text>
        </TouchableOpacity>
        <TopNotification ref={notifRef} />
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          <View style={styles.optionsContainer}>
            <Text style={styles.instructions}>
              Select a house for your service package quote:
            </Text>
            {houseStatus === 'loading' && (
              <View style={styles.stateContainer}>
                <ActivityIndicator
                  testID="houses-loading"
                  accessibilityLabel="Loading houses"
                  color={colors.principalBlue}
                />
                <Text style={styles.stateText}>Loading your houses...</Text>
              </View>
            )}
            {houseStatus === 'error' && (
              <View style={styles.stateContainer}>
                <Text style={styles.stateText} accessibilityRole="alert">
                  {houseError}
                </Text>
                <TouchableOpacity
                  testID="houses-retry"
                  accessibilityRole="button"
                  style={styles.stateButton}
                  onPress={handleRetry}
                >
                  <Text style={styles.stateButtonText}>Retry</Text>
                </TouchableOpacity>
              </View>
            )}
            {houseStatus === 'ready' && houses.length === 0 && (
              <View style={styles.stateContainer}>
                <Text style={styles.emptyTitle}>No houses yet</Text>
                <Text style={styles.stateText}>
                  Add a house to request a quote for this package.
                </Text>
                <TouchableOpacity
                  testID="quote-add-house"
                  accessibilityRole="button"
                  style={styles.stateButton}
                  onPress={handleAddHouse}
                >
                  <Text style={styles.stateButtonText}>Add house</Text>
                </TouchableOpacity>
              </View>
            )}
            {houseStatus === 'ready' && houses.length > 0 && (
              <>
                <FlatList<UserHouse>
                  style={styles.houseList}
                  contentContainerStyle={styles.houseListContent}
                  data={houses ?? []}
                  keyExtractor={item => item.id}
                  renderItem={({ item }) => (
                    <HouseCard
                      name={item.name}
                      street={item.street}
                      complementStreet={item.complementStreet ?? ''}
                      city={item.city}
                      state={item.state}
                      zipcode={item.zipcode}
                      houseId={item.id}
                      imageUrl={item.imageUrl ?? undefined}
                      option="select"
                      handleSelectHouse={handleSelectHouse}
                      houseSelected={houseSelected}
                      disabled={isSubmitting || completedRef.current}
                    />
                  )}
                  scrollEnabled={false}
                />
                <TouchableOpacity
                  style={[
                    styles.saveButton,
                    submissionDisabled && styles.saveButtonDisabled,
                  ]}
                  disabled={submissionDisabled}
                  accessibilityRole="button"
                  accessibilityState={{
                    disabled: submissionDisabled,
                    busy: isSubmitting,
                  }}
                  testID="request-quote"
                  onPress={handleRequestQuote}
                >
                  <Text
                    style={[
                      styles.saveText,
                      submissionDisabled && styles.saveTextDisabled,
                    ]}
                  >
                    {isSubmitting ? 'Submitting...' : 'Request Quote'}
                  </Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </ScrollView>
      </View>
    </>
  );
};

const styles = StyleSheet.create({
  scrollContent: { paddingBottom: 120 },
  stateContainer: { width: '90%', alignItems: 'center', paddingVertical: 20 },
  stateText: { textAlign: 'center', fontSize: 18, marginVertical: 12 },
  emptyTitle: { fontSize: 22, fontWeight: 'bold' },
  stateButton: {
    backgroundColor: colors.principalGreen,
    borderRadius: 30,
    paddingVertical: 16,
    paddingHorizontal: 30,
  },
  stateButtonText: { color: 'black', fontSize: 20, fontWeight: 'bold' },
  instructions: { fontSize: 20, paddingHorizontal: 20, paddingBottom: 20 },
  houseList: { width: '100%' },
  houseListContent: { width: '100%', paddingHorizontal: '5%' },
  saveButtonDisabled: { backgroundColor: colors.bgInactive },
  saveTextDisabled: { color: colors.itemInactive },
  container: {
    display: 'flex',
    flex: 1,
    padding: '5%',
    marginTop: 20,
  },
  backButton: {
    marginTop: 20,
    marginLeft: 10,
  },
  backText: {
    fontSize: 60,
    color: colors.principalBlue,
  },
  optionsContainer: {
    position: 'relative',
    backgroundColor: colors.principalWhite,
    borderRadius: 15,
    justifyContent: 'center',
    alignContent: 'center',
    alignItems: 'center',
    paddingVertical: 20,
    marginBottom: 10,
  },
  saveButton: {
    position: 'relative',
    width: '90%',
    height: 60,
    backgroundColor: '#c8ff01',
    borderRadius: 30,
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveText: {
    fontSize: 24,
    fontWeight: 'bold',
    color: 'black',
  },
});
