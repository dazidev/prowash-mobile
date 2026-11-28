import { useContext, useEffect, useRef, useState } from 'react';
import { AuthContext } from '../../context/AuthContext';
import { AuthSessionService } from '../../../infrastructure/services/auth/auth-session.service';
import type { PasswordChanged, ServiceResponse } from '../../../domain';

type FieldKey = 'password' | 'newPassword' | 'repeatNewPassword';
type PasswordFields = Record<FieldKey, string>;
const emptyFields: PasswordFields = {
  password: '',
  newPassword: '',
  repeatNewPassword: '',
};
const passwordPattern = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[\W_]).{8,}$/;

function getErrors(fields: PasswordFields): PasswordFields {
  return {
    password: fields.password ? '' : 'Enter your current password.',
    newPassword:
      !passwordPattern.test(fields.newPassword) ||
      fields.newPassword.length > 72
        ? 'Use 8 to 72 characters with uppercase, lowercase, a number and a symbol.'
        : fields.newPassword === fields.password
        ? 'Choose a different password.'
        : '',
    repeatNewPassword:
      fields.repeatNewPassword === fields.newPassword &&
      fields.repeatNewPassword
        ? ''
        : 'The new passwords do not match.',
  };
}

const ChangePasswordViewModel = () => {
  const { changePassword } = useContext(AuthContext);
  const [fieldValue, setFieldValue] = useState<PasswordFields>({
    ...emptyFields,
  });
  const [fieldError, setFieldError] = useState<PasswordFields>({
    ...emptyFields,
  });
  const [isSaving, setIsSaving] = useState(false);
  const savingRef = useRef(false);
  const mountedRef = useRef(true);
  const changes = Object.values(getErrors(fieldValue)).every(value => !value);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const validateField = (value: string, field: FieldKey) => {
    setFieldValue(previous => ({ ...previous, [field]: value }));
    setFieldError(previous => ({ ...previous, [field]: '' }));
  };

  const verifiedFormatPassword = (value: string, field: FieldKey) => {
    const errors = getErrors({ ...fieldValue, [field]: value });
    setFieldError(previous => ({ ...previous, [field]: errors[field] }));
  };

  const saveChanges = async (): Promise<
    ServiceResponse<PasswordChanged> | undefined
  > => {
    if (savingRef.current || !mountedRef.current) return;
    const sessionVersion = AuthSessionService.getVersion();
    if (!AuthSessionService.isCurrent(sessionVersion)) return;
    const errors = getErrors(fieldValue);
    setFieldError(errors);
    if (Object.values(errors).some(Boolean)) {
      return {
        success: false,
        message: 'Please review the highlighted fields.',
      };
    }
    savingRef.current = true;
    setIsSaving(true);
    try {
      const result = await changePassword(
        fieldValue.password,
        fieldValue.newPassword,
        fieldValue.repeatNewPassword,
        sessionVersion,
      );
      if (!mountedRef.current || !AuthSessionService.isCurrent(sessionVersion))
        return;
      return result;
    } catch {
      if (mountedRef.current && AuthSessionService.isCurrent(sessionVersion)) {
        return {
          success: false,
          message: 'Unable to change your password. Please try again.',
        };
      }
    } finally {
      savingRef.current = false;
      if (mountedRef.current) setIsSaving(false);
    }
  };

  return {
    fieldValue,
    fieldError,
    validateField,
    verifiedFormatPassword,
    changes,
    isSaving,
    saveChanges,
  };
};

export default ChangePasswordViewModel;
