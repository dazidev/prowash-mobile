import { api, refreshMobileSession } from '../../config/axios.config';
import { AuthSessionService } from './auth-session.service';

import {
  ServiceResponse,
  UserLoginResponse,
  UserRegisterInterface,
  RefreshMobileResponse,
  UserRegisterResponse,
} from '../../../domain';
import { DeviceService } from './device.service';
import type { User } from '../../../domain/interfaces/auth/auth.interface';
import { handleApiError } from '../../../shared';

function isSessionUser(value: unknown): value is User {
  if (!value || typeof value !== 'object') return false;
  const user = value as Record<string, unknown>;

  return (
    typeof user.id === 'string' &&
    !!user.id &&
    typeof user.name === 'string' &&
    typeof user.lastname === 'string' &&
    typeof user.email === 'string' &&
    typeof user.isEmailVerified === 'boolean' &&
    typeof user.status === 'string' &&
    Array.isArray(user.roles)
  );
}

export class AuthService {
  static async registerUser(
    user: UserRegisterInterface,
    sessionVersion: number,
  ): Promise<ServiceResponse<UserRegisterResponse>> {
    try {
      const response = await api.post<UserRegisterResponse>(
        '/api/auth/register',
        user,
        { authSessionVersion: sessionVersion },
      );

      return {
        success: true,
        data: response.data,
      };
    } catch (error: unknown) {
      return handleApiError(error);
    }
  }

  static async sendEmailCode(
    sessionVersion = AuthSessionService.getVersion(),
  ): Promise<ServiceResponse<undefined>> {
    try {
      const response = await api.post<{ retryAfterSeconds: number }>(
        '/api/auth/send-email-code',
        undefined,
        {
          authSessionVersion: sessionVersion,
        },
      );

      return {
        success: true,
        message: 'Code sent',
        retryAfterSeconds: response.data?.retryAfterSeconds,
      };
    } catch (error: unknown) {
      return handleApiError(error);
    }
  }

  static async confirmCode(
    code: string,
    sessionVersion: number,
  ): Promise<ServiceResponse<undefined>> {
    try {
      await api.post(
        '/api/auth/verify-email-code',
        { code },
        {
          authSessionVersion: sessionVersion,
        },
      );
      return {
        success: true,
      };
    } catch (error: unknown) {
      return handleApiError(error);
    }
  }

  static async login(
    email: string,
    password: string,
    sessionVersion: number,
  ): Promise<ServiceResponse<UserLoginResponse>> {
    try {
      const deviceId = await DeviceService.getOrCreateDeviceId();
      const deviceInfo = await DeviceService.getDeviceInfo();

      AuthSessionService.assertCurrent(sessionVersion);

      const response = await api.post(
        '/api/auth/login-mobile',
        {
          email,
          password,
          deviceId,
          deviceInfo,
        },
        { authSessionVersion: sessionVersion },
      );

      return {
        success: true,
        data: response.data,
      };
    } catch (error: unknown) {
      return handleApiError(error);
    }
  }

  static async logout(
    refreshToken: string,
  ): Promise<ServiceResponse<undefined>> {
    try {
      await api.post('/api/auth/logout-mobile', { refreshToken });

      return { success: true };
    } catch (error: unknown) {
      return handleApiError(error);
    }
  }

  static async refresh(): Promise<ServiceResponse<RefreshMobileResponse>> {
    try {
      const data = await refreshMobileSession();

      return {
        success: true,
        data,
      };
    } catch (error: unknown) {
      return handleApiError(error);
    }
  }

  static async checkStatus(
    sessionVersion: number,
  ): Promise<ServiceResponse<User>> {
    try {
      const response = await api.get<unknown>('/api/auth/check-status', {
        authSessionVersion: sessionVersion,
      });

      if (!isSessionUser(response.data)) {
        return {
          success: false,
          message: 'Unable to verify your session. Please try again.',
        };
      }

      return {
        success: true,
        data: response.data,
      };
    } catch (error: unknown) {
      return handleApiError(error);
    }
  }
}
