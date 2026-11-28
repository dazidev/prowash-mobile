import { useContext, useEffect, useRef, useState } from 'react';
import { AuthContext } from '../../context/AuthContext';
import { UserService } from '../../../infrastructure/services/user.service';
import { AuthSessionService } from '../../../infrastructure/services/auth/auth-session.service';
import type { ServiceResponse, UpdatedProfile } from '../../../domain';

export const EditProfileViewModel = () => {
  const { user, setUser } = useContext(AuthContext);
  const [fieldValue, setFieldValue] = useState({
    name: user?.name ?? '',
    lastname: user?.lastname ?? '',
    email: user?.email ?? '',
    phoneNumber: user?.phoneNumber ?? '',
  });
  const [error, setError] = useState({ name: '', lastname: '' });
  const [isSaving, setIsSaving] = useState(false);
  const savingRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const name = fieldValue.name.trim();
  const lastname = fieldValue.lastname.trim();
  const changes = name !== user?.name || lastname !== user?.lastname;

  const validateText = (text: string, option: 'name' | 'lastname') => {
    setFieldValue(previous => ({ ...previous, [option]: text }));
    setError(previous => ({ ...previous, [option]: '' }));
  };

  const saveChanges = async (): Promise<
    ServiceResponse<UpdatedProfile> | undefined
  > => {
    if (savingRef.current || !mountedRef.current || !user) return;
    const sessionVersion = AuthSessionService.getVersion();
    if (!AuthSessionService.isCurrent(sessionVersion)) return;

    const errors = {
      name:
        name.length < 2 || name.length > 50
          ? 'First name must have 2 to 50 characters.'
          : '',
      lastname:
        lastname.length < 2 || lastname.length > 50
          ? 'Last name must have 2 to 50 characters.'
          : '',
    };
    setError(errors);
    if (errors.name || errors.lastname) {
      return {
        success: false,
        message: 'Please review the highlighted fields.',
      };
    }

    savingRef.current = true;
    setIsSaving(true);
    try {
      const result = await UserService.editPersonalInfo(
        name,
        lastname,
        sessionVersion,
      );
      if (!mountedRef.current || !AuthSessionService.isCurrent(sessionVersion))
        return;
      if (!result.success) return result;
      if (!result.data || result.data.id !== user.id) {
        return {
          success: false,
          message: 'Unable to confirm your profile changes.',
        };
      }
      setUser({
        ...user,
        name: result.data.name,
        lastname: result.data.lastname,
      });
      setFieldValue(previous => ({
        ...previous,
        name: result.data!.name,
        lastname: result.data!.lastname,
      }));
      return result;
    } catch {
      if (mountedRef.current && AuthSessionService.isCurrent(sessionVersion)) {
        return {
          success: false,
          message: 'Unable to save your changes. Please try again.',
        };
      }
    } finally {
      savingRef.current = false;
      if (mountedRef.current) setIsSaving(false);
    }
  };

  return {
    fieldValue,
    setFieldValue,
    error,
    validateText,
    changes,
    isSaving,
    saveChanges,
  };
};
