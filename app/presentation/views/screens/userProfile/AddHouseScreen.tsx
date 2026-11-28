import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NavigationProp, ParamListBase } from '@react-navigation/native';
import CleaningBackground from '../../components/CleaningBackground';
import {
  Image,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { InputCustom } from '../../components/InputCustom';
import AddHouseViewModel, {
  INITIAL_HOUSE_STATE,
} from '../../../viewmodels/userProfile/AddHouseViewModel';
import { useActionSheet } from '@expo/react-native-action-sheet';
import TopNotification, {
  TopNotificationHandle,
} from '../../components/overlays/TopNotification';
import { useCallback, useEffect, useRef, useState } from 'react';
import { CamaraAdapter } from '../../../../infrastructure/adapters/camara.adapter';
import { AuthSessionService } from '../../../../infrastructure/services/auth/auth-session.service';
import { colors } from '../../../theme/colors';

const CITIES_SC = [
  'Anderson',
  'Duncan',
  'Easley',
  'Fountain Inn',
  'Greenville',
  'Greer',
  'Mauldin',
  'Moore',
  'Simpsonville',
  'Spartanburg',
  'Taylors',
  'Williamston',
] as const;

const AddHouseScreen = ({
  returnOnSave = false,
}: {
  returnOnSave?: boolean;
}) => {
  const navigation = useNavigation<NavigationProp<ParamListBase>>();
  const {
    fieldValue,
    setFieldValue,
    handleChangeField,
    changes,
    saveChanges,
    photo,
    setPhoto,
  } = AddHouseViewModel();

  const { showActionSheetWithOptions } = useActionSheet();
  const notifRef = useRef<TopNotificationHandle>(null);
  const [isSaving, setIsSaving] = useState(false);
  const savingRef = useRef(false);
  const mountedRef = useRef(true);
  const scopeRef = useRef<{ active: boolean; sessionVersion: number } | null>(
    null,
  );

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
      };
      scopeRef.current = scope;
      return () => {
        scope.active = false;
      };
    }, []),
  );

  const openCitySheet = () => {
    const scope = scopeRef.current;
    if (
      !scope?.active ||
      savingRef.current ||
      !AuthSessionService.isCurrent(scope.sessionVersion)
    )
      return;
    const options = ['Cancel', ...CITIES_SC];
    showActionSheetWithOptions(
      {
        options,
        cancelButtonIndex: 0,
        title: 'Select city',
      },
      buttonIndex => {
        if (
          !scope.active ||
          scopeRef.current !== scope ||
          !AuthSessionService.isCurrent(scope.sessionVersion)
        )
          return;
        if (buttonIndex != null && buttonIndex > 0) {
          const city = CITIES_SC[buttonIndex - 1];
          handleChangeField(city, 'city');
          handleChangeField('SC', 'state');
        }
      },
    );
  };

  const sanitizeStreet = (string: string) =>
    string.normalize('NFC').replace(/[^\p{L}\p{N} \.,'\/\-&#]/gu, '');

  const onSave = async () => {
    const scope = scopeRef.current;
    if (
      savingRef.current ||
      !changes ||
      !scope?.active ||
      !navigation.isFocused() ||
      !AuthSessionService.isCurrent(scope.sessionVersion)
    )
      return;
    savingRef.current = true;
    setIsSaving(true);
    const canUseResponse = () =>
      mountedRef.current &&
      scope.active &&
      scopeRef.current === scope &&
      navigation.isFocused() &&
      AuthSessionService.isCurrent(scope.sessionVersion);
    try {
      const result = await saveChanges(scope.sessionVersion);
      if (!canUseResponse()) return;
      if (!result.success) {
        notifRef.current?.show(
          result.message || 'Unable to save your house. Please try again.',
          'error',
        );
        return;
      }
      if (returnOnSave) {
        scope.active = false;
        Alert.alert(
          'House saved',
          result.warning || 'Your house has been saved.',
        );
        navigation.goBack();
        return;
      }
      if (result.warning) Alert.alert('House saved', result.warning);
      else notifRef.current?.show('House saved successfully', 'success');
      setFieldValue({ ...INITIAL_HOUSE_STATE });
      setPhoto(undefined);
    } catch {
      if (canUseResponse())
        notifRef.current?.show(
          'Unable to save your house. Please try again.',
          'error',
        );
    } finally {
      savingRef.current = false;
      if (mountedRef.current) setIsSaving(false);
    }
  };

  const takePicture = async () => {
    const scope = scopeRef.current;
    if (!scope?.active || savingRef.current) return;
    try {
      const selectPhoto = await CamaraAdapter.getPicturesFromLibrary(1);
      if (
        scope.active &&
        scopeRef.current === scope &&
        !savingRef.current &&
        AuthSessionService.isCurrent(scope.sessionVersion)
      )
        setPhoto(selectPhoto?.[0]);
    } catch {
      if (
        scope.active &&
        scopeRef.current === scope &&
        AuthSessionService.isCurrent(scope.sessionVersion)
      )
        notifRef.current?.show(
          'Unable to select a photo. Please try again.',
          'error',
        );
    }
  };

  const handleGoBack = () => {
    if (!scopeRef.current?.active || !navigation.isFocused()) return;
    scopeRef.current.active = false;
    navigation.goBack();
  };

  return (
    <>
      <CleaningBackground />
      <View style={styles.container}>
        <TouchableOpacity
          onPress={handleGoBack}
          testID="add-house-back"
          accessibilityLabel="Go back"
          style={styles.backButton}
        >
          <Text style={styles.backText}>‹</Text>
        </TouchableOpacity>

        <TopNotification ref={notifRef} />

        <ScrollView showsVerticalScrollIndicator={false}>
          <View style={styles.titleContainer}>
            <Text style={styles.title}>Add house</Text>
          </View>
          <View style={styles.optionsContainer}>
            <InputCustom
              title="*House name"
              editable={!isSaving}
              value={fieldValue.houseName}
              onChangeText={value => {
                handleChangeField(sanitizeStreet(value), 'houseName');
              }}
            />

            <View style={styles.addressContainer}>
              <Text style={styles.titleAddress}>*Address</Text>
              <InputCustom
                title="*Street"
                editable={!isSaving}
                value={fieldValue.street}
                onChangeText={value => {
                  handleChangeField(sanitizeStreet(value), 'street');
                }}
              />

              <InputCustom
                title="Street 2 (or leave blank)"
                editable={!isSaving}
                value={fieldValue.complementStreet}
                onChangeText={value => {
                  handleChangeField(sanitizeStreet(value), 'complementStreet');
                }}
              />
              <View style={styles.cityContainer}>
                <InputCustom
                  title="*City"
                  value={fieldValue.city}
                  onChangeText={() => {}}
                  editable={false}
                />
                <Pressable
                  onPress={openCitySheet}
                  disabled={isSaving}
                  testID="add-house-city"
                  style={StyleSheet.absoluteFillObject}
                  android_ripple={{ color: '#00000011', borderless: false }}
                />
              </View>

              <View style={styles.stateZipRow}>
                <View style={styles.stateContainer}>
                  <InputCustom
                    title="*State"
                    value={fieldValue.state}
                    editable={false}
                    onChangeText={() => {}}
                  />
                </View>
                <View style={styles.zipContainer}>
                  <InputCustom
                    title="*Zip code"
                    editable={!isSaving}
                    value={fieldValue.zipcode}
                    onChangeText={value => {
                      handleChangeField(
                        value.replace(/[^0-9-]/g, ''),
                        'zipcode',
                      );
                    }}
                  />
                </View>
              </View>
            </View>
            <View style={styles.photoLabelContainer}>
              <Text style={styles.titlePhoto}>Photo of the house</Text>
            </View>

            {!photo && (
              <TouchableOpacity
                onPress={takePicture}
                disabled={isSaving}
                testID="add-house-photo"
                style={styles.buttomPhoto}
              >
                <Text style={styles.textButtomPhoto}>Tap to add photo</Text>
              </TouchableOpacity>
            )}

            {photo && (
              <View style={styles.imageContainer}>
                <Image source={{ uri: photo.uri }} style={styles.image} />
                <TouchableOpacity
                  onPress={takePicture}
                  disabled={isSaving}
                  style={styles.anotherImageButtom}
                >
                  <Text style={styles.textAnotherImageButtom}>
                    Select another photo
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            <TouchableOpacity
              onPress={onSave}
              testID="save-house"
              accessibilityRole="button"
              accessibilityState={{
                disabled: !changes || isSaving,
                busy: isSaving,
              }}
              style={[
                styles.saveButton,
                (!changes || isSaving) && styles.saveButtonDisabled,
              ]}
              disabled={!changes || isSaving}
            >
              <Text
                style={[
                  styles.saveText,
                  (!changes || isSaving) && styles.saveTextDisabled,
                ]}
              >
                {isSaving ? 'Saving...' : 'Save'}
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </View>
    </>
  );
};

const styles = StyleSheet.create({
  cityContainer: { width: '100%', position: 'relative' },
  stateZipRow: { flexDirection: 'row', justifyContent: 'space-between' },
  stateContainer: { width: '35%' },
  zipContainer: { width: '59%' },
  photoLabelContainer: { paddingHorizontal: 20, alignSelf: 'flex-start' },
  saveButtonDisabled: { backgroundColor: colors.bgInactive },
  saveTextDisabled: { color: colors.itemInactive },
  container: {
    display: 'flex',
    flex: 1,
    paddingHorizontal: '5%',
    paddingTop: '5%',
    marginTop: 20,
  },
  titleContainer: {
    position: 'relative',
    backgroundColor: colors.principalBlue,
    borderRadius: 15,
    justifyContent: 'center',
    alignContent: 'center',
    alignItems: 'center',
    paddingVertical: 20,
    marginBottom: 10,
  },
  title: {
    fontSize: 22,
    fontWeight: 'bold',
    color: colors.principalWhite,
    textAlign: 'left',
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
  backButton: {
    marginTop: 20,
    marginLeft: 10,
  },
  backText: {
    fontSize: 60,
    color: colors.principalBlue,
  },
  titleAddress: {
    marginVertical: 10,
    fontSize: 18,
  },
  addressContainer: {
    backgroundColor: '#BFDFFF20',
    borderWidth: 1,
    borderColor: '#BFDFFF90',
    paddingHorizontal: 25,
    marginHorizontal: 10,
    paddingTop: 10,
    borderRadius: 15,
  },
  titlePhoto: {
    marginTop: 20,
    marginBottom: 5,
    fontSize: 18,
  },
  buttomPhoto: {
    width: '90%',
    height: 100,
    backgroundColor: '#BFDFFF50',
    borderWidth: 3,
    borderStyle: 'dashed',
    borderColor: '#006ddbff',
    borderRadius: 15,
    justifyContent: 'center',
    alignItems: 'center',
  },
  textButtomPhoto: {
    fontWeight: 'bold',
    color: '#006ddbff',
  },
  saveButton: {
    position: 'relative',
    width: '90%',
    height: 60,
    backgroundColor: colors.principalGreen,
    borderRadius: 30,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 20,
  },
  saveText: {
    fontSize: 24,
    fontWeight: 'bold',
    color: 'black',
  },
  imageContainer: {
    width: '90%',
    height: 'auto',
    backgroundColor: '#BFDFFF50',
    borderWidth: 3,
    borderStyle: 'dashed',
    borderColor: '#006ddbff',
    borderRadius: 15,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 10,
  },
  image: {
    width: 300,
    height: 200,
    borderRadius: 5,
  },
  anotherImageButtom: {
    position: 'relative',
    width: '60%',
    height: 40,
    backgroundColor: colors.principalGreen,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 10,
  },
  textAnotherImageButtom: {
    fontSize: 16,
    fontWeight: 'bold',
  },
});

export default AddHouseScreen;
