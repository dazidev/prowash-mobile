import { useState } from 'react';
import type { Asset } from 'react-native-image-picker';
import { UserService } from '../../../infrastructure/services/user.service';
import { AuthSessionService } from '../../../infrastructure/services/auth/auth-session.service';
import type { ServiceResponse, UserHouse } from '../../../domain';

export const INITIAL_HOUSE_STATE = {
  houseName: '',
  street: '',
  complementStreet: '',
  city: '',
  state: '',
  zipcode: '',
};

const AddHouseViewModel = () => {
  const [fieldValue, setFieldValue] = useState(INITIAL_HOUSE_STATE);
  const [photo, setPhoto] = useState<Asset>();
  const changes = [
    fieldValue.houseName,
    fieldValue.street,
    fieldValue.city,
    fieldValue.state,
    fieldValue.zipcode,
  ].every(value => value.trim().length > 0);

  const handleChangeField = (
    value: string,
    option: keyof typeof INITIAL_HOUSE_STATE,
  ) => {
    setFieldValue(prev => ({ ...prev, [option]: value }));
  };

  const saveChanges = async (
    sessionVersion: number,
  ): Promise<ServiceResponse<UserHouse> & { warning?: string }> => {
    if (!changes)
      return {
        success: false,
        message: 'Please complete the required house details.',
      };
    const house = {
      name: fieldValue.houseName,
      street: fieldValue.street,
      complementStreet: fieldValue.complementStreet,
      city: fieldValue.city,
      state: fieldValue.state,
      zipcode: fieldValue.zipcode,
    };

    const response = await UserService.addUserHouse(house, sessionVersion);

    if (!response.success || !response.data?.id)
      return {
        success: false,
        message:
          response.message || 'Unable to save your house. Please try again.',
      };

    if (!AuthSessionService.isCurrent(sessionVersion))
      return { success: false };
    const { id } = response.data;

    if (photo) {
      const warning =
        'Your house was saved, but its photo could not be uploaded.';
      try {
        const imageResponse = await UserService.uploadHousePhoto(
          photo,
          id,
          sessionVersion,
        );
        if (!imageResponse.success)
          return { success: true, data: response.data, warning };
      } catch {
        return { success: true, data: response.data, warning };
      }
    }

    return { success: true, data: response.data };
  };

  return {
    fieldValue,
    setFieldValue,
    handleChangeField,
    changes,
    saveChanges,
    photo,
    setPhoto,
  };
};

export default AddHouseViewModel;
