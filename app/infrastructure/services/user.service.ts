import { api } from '../config/axios.config';
import type { Asset } from 'react-native-image-picker';

//* tipiado.
import type {
  PasswordChanged,
  ServiceResponse,
  UpdatedProfile,
  UserHouse,
} from '../../domain';
import { handleApiError } from '../../shared';
import { AuthSessionService } from './auth/auth-session.service';

export class UserService {
  static async editPersonalInfo(
    name: string,
    lastname: string,
    sessionVersion: number,
  ): Promise<ServiceResponse<UpdatedProfile>> {
    try {
      const { data } = await api.patch<UpdatedProfile>(
        '/api/user/profile',
        { name, lastname },
        { authSessionVersion: sessionVersion },
      );

      return { success: true, data };
    } catch (error: unknown) {
      return handleApiError(error);
    }
  }

  static async changeUserPassword(
    currentPassword: string,
    newPassword: string,
    repeatNewPassword: string,
    sessionVersion: number,
  ): Promise<ServiceResponse<PasswordChanged>> {
    try {
      const { data } = await api.patch<PasswordChanged>(
        '/api/user/password',
        { currentPassword, newPassword, repeatNewPassword },
        { authSessionVersion: sessionVersion },
      );

      if (data?.passwordChanged !== true) {
        return {
          success: false,
          message: 'Unable to confirm the password change.',
        };
      }

      return { success: true, data };
    } catch (error: unknown) {
      return handleApiError(error);
    }
  }

  static async getUserHouses(
    sessionVersion = AuthSessionService.getVersion(),
  ): Promise<ServiceResponse<UserHouse[]>> {
    try {
      const response = await api.get('/api/user/houses', {
        authSessionVersion: sessionVersion,
      });
      return {
        success: true,
        data: response.data,
      };
    } catch (error: unknown) {
      return handleApiError(error);
    }
  }

  static async addUserHouse(
    house: Pick<
      UserHouse,
      'name' | 'street' | 'complementStreet' | 'city' | 'state' | 'zipcode'
    >,
    sessionVersion = AuthSessionService.getVersion(),
  ): Promise<ServiceResponse<UserHouse>> {
    try {
      const { name, street, complementStreet, city, state, zipcode } = house;
      const jsonInfo = {
        name,
        street,
        complementStreet,
        city,
        state,
        zipcode,
      };
      const response = await api.post('/api/user/house', jsonInfo, {
        authSessionVersion: sessionVersion,
      });
      return {
        success: true,
        data: response.data,
      };
    } catch (error: unknown) {
      return handleApiError(error);
    }
  }

  static async deleteUserHouse(
    houseId: string,
  ): Promise<ServiceResponse<unknown>> {
    try {
      await api.delete(`/api/user/house/${houseId}`);
      return {
        success: true,
      };
    } catch (error: unknown) {
      return handleApiError(error);
    }
  }

  static async uploadHousePhoto(
    image: Asset,
    houseId: string,
    sessionVersion = AuthSessionService.getVersion(),
  ): Promise<ServiceResponse<unknown>> {
    if (!image.uri || !image.fileSize || !image.type) return { success: false };

    const ext = (image.fileName?.split('.').pop() ?? 'jpg').toLowerCase();

    const jsonInfo = {
      mime: image.type,
      ext,
      size: image.fileSize,
    };

    let signRes;

    try {
      signRes = await api.post('/api/user/uploads-sign', jsonInfo, {
        authSessionVersion: sessionVersion,
      });
    } catch (error: unknown) {
      return handleApiError(error);
    }

    try {
      const { uploadUrl, key } = signRes.data;
      AuthSessionService.assertCurrent(sessionVersion);
      const imageData = await fetch(image.uri).then(res => res.blob());
      AuthSessionService.assertCurrent(sessionVersion);
      const uploaded = await fetch(uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': image.type },
        body: imageData,
      });
      AuthSessionService.assertCurrent(sessionVersion);
      if (!uploaded.ok)
        return { success: false, message: 'Unable to upload the house photo.' };
      const attach = await api.post(
        `/api/user/house/${houseId}/photo-attach`,
        {
          key,
        },
        { authSessionVersion: sessionVersion },
      );
      return {
        success: true,
        data: attach.data,
      };
    } catch (error: unknown) {
      return handleApiError(error);
    }
  }
}
