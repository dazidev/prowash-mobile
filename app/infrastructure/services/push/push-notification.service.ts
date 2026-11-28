import { PermissionsAndroid, Platform } from 'react-native';

import {
  deleteToken,
  getMessaging,
  getToken,
  onTokenRefresh,
} from '@react-native-firebase/messaging';

import {
  checkNotifications,
  requestNotifications,
  RESULTS,
} from 'react-native-permissions';

import type {
  PushDeviceDeactivation,
  PushDeviceRegistration,
  ServiceResponse,
} from '../../../domain';
import { api } from '../../config/axios.config';
import { handleApiError } from '../../../shared';

export class PushNotificationService {
  static async requestAndroidPermission(): Promise<boolean> {
    if (Platform.OS !== 'android') {
      return false;
    }

    if (Number(Platform.Version) < 33) {
      return true;
    }

    const permission = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;

    const alreadyGranted = await PermissionsAndroid.check(permission);

    if (alreadyGranted) {
      return true;
    }

    const result = await PermissionsAndroid.request(permission, {
      title: 'Quote notifications',
      message:
        'Allow notifications to receive updates about your appointments and quotes.',
      buttonPositive: 'Continue',
      buttonNegative: 'Not now',
    });

    return result === PermissionsAndroid.RESULTS.GRANTED;
  }

  static async getDeviceToken(
    requestPermission = true,
  ): Promise<ServiceResponse<string | null>> {
    try {
      if (Platform.OS === 'ios') {
        const { status } = requestPermission
          ? await requestNotifications(['alert', 'badge', 'sound'])
          : await checkNotifications();

        if (status !== RESULTS.GRANTED) {
          return { success: true, data: null };
        }
      } else if (Platform.OS === 'android') {
        const hasPermission =
          Number(Platform.Version) < 33 ||
          (requestPermission
            ? await this.requestAndroidPermission()
            : await PermissionsAndroid.check(
                PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
              ));

        if (!hasPermission) {
          return { success: true, data: null };
        }
      } else {
        return { success: true, data: null };
      }

      const token = await getToken(getMessaging());
      return { success: true, data: token };
    } catch {
      return {
        success: false,
        message: 'Unable to configure push notifications.',
      };
    }
  }

  static subscribeToTokenRefresh(
    callback: (token: string) => void | Promise<void>,
  ): () => void {
    if (Platform.OS !== 'android' && Platform.OS !== 'ios') {
      return () => {};
    }

    return onTokenRefresh(getMessaging(), async token => {
      try {
        await callback(token);
      } catch {
        console.warn('Unable to synchronize the push token.');
      }
    });
  }

  static async deleteDeviceToken(): Promise<void> {
    if (Platform.OS !== 'android' && Platform.OS !== 'ios') {
      return;
    }

    await deleteToken(getMessaging());
  }

  static async registerDeviceToken(
    fcmToken: string,
  ): Promise<ServiceResponse<PushDeviceRegistration>> {
    if (Platform.OS !== 'android' && Platform.OS !== 'ios') {
      return { success: true };
    }

    try {
      const response = await api.post<PushDeviceRegistration>(
        '/api/user/push-device',
        {
          fcmToken,
          platform: Platform.OS === 'ios' ? 'IOS' : 'ANDROID',
        },
      );

      return {
        success: true,
        data: response.data,
      };
    } catch (error: unknown) {
      return handleApiError(error);
    }
  }

  static async deactivateDevice(): Promise<
    ServiceResponse<PushDeviceDeactivation>
  > {
    if (Platform.OS !== 'android' && Platform.OS !== 'ios') {
      return { success: true };
    }

    try {
      const response = await api.delete<PushDeviceDeactivation>(
        '/api/user/push-device',
      );

      return {
        success: true,
        data: response.data,
      };
    } catch (error: unknown) {
      return handleApiError(error);
    }
  }
}
