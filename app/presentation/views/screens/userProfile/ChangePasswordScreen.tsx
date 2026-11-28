import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import CleaningBackground from '../../components/CleaningBackground';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useNavigation } from '@react-navigation/native';
import { InputCustom } from '../../components/InputCustom';
import ChangePasswordViewModel from '../../../viewmodels/userProfile/ChangePasswordViewModel';
import { useRef } from 'react';
import { AuthSessionService } from '../../../../infrastructure/services/auth/auth-session.service';
import TopNotification, {
  TopNotificationHandle,
} from '../../components/overlays/TopNotification';
import { colors } from '../../../theme/colors';

//* tipiado.
import type { ProfileStackParamList } from '../../../../domain';

type NavigationProp = NativeStackNavigationProp<
  ProfileStackParamList,
  'ChangePassword'
>;

export const ChangePasswordScreen = () => {
  const navigation = useNavigation<NavigationProp>();
  const {
    fieldValue,
    fieldError,
    validateField,
    verifiedFormatPassword,
    changes,
    saveChanges,
    isSaving,
  } = ChangePasswordViewModel();
  const notifRef = useRef<TopNotificationHandle>(null);

  const onSave = async () => {
    const sessionVersion = AuthSessionService.getVersion();
    const result = await saveChanges();
    if (!result || !AuthSessionService.isCurrent(sessionVersion)) return;
    if (!result.success)
      return notifRef.current?.show(result.message!, 'error');
  };

  return (
    <>
      <CleaningBackground />
      <View style={styles.conainer}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backButton}
        >
          <Text style={styles.backText}>‹</Text>
        </TouchableOpacity>

        <TopNotification ref={notifRef} />

        <View style={styles.titleContainer}>
          <Text style={styles.title}>Change password</Text>
        </View>

        <View style={styles.optionsContainer}>
          <InputCustom
            title="Current password*"
            value={fieldValue.password}
            onChangeText={value => validateField(value, 'password')}
            password={true}
            error={fieldError.password}
            editable={!isSaving}
            onBlur={() =>
              verifiedFormatPassword(fieldValue.password, 'password')
            }
          />

          <InputCustom
            title="New password*"
            value={fieldValue.newPassword}
            onChangeText={value => validateField(value, 'newPassword')}
            password={true}
            error={fieldError.newPassword}
            editable={!isSaving}
            onBlur={() =>
              verifiedFormatPassword(fieldValue.newPassword, 'newPassword')
            }
          />

          <InputCustom
            title="Repeat new password*"
            value={fieldValue.repeatNewPassword}
            onChangeText={value => validateField(value, 'repeatNewPassword')}
            password={true}
            error={fieldError.repeatNewPassword}
            editable={!isSaving}
            onBlur={() =>
              verifiedFormatPassword(
                fieldValue.repeatNewPassword,
                'repeatNewPassword',
              )
            }
          />

          <TouchableOpacity
            onPress={onSave}
            style={[
              styles.saveButton,
              {
                backgroundColor:
                  changes && !isSaving
                    ? colors.principalGreen
                    : colors.bgInactive,
              },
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
      </View>
    </>
  );
};

const styles = StyleSheet.create({
  saveTextDisabled: { color: colors.itemInactive },
  conainer: {
    display: 'flex',
    flex: 1,
    padding: '5%',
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
  saveButton: {
    position: 'relative',
    width: '90%',
    height: 60,
    backgroundColor: colors.principalGreen,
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
