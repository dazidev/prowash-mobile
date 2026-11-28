import { useState, useRef, useContext, useEffect } from 'react';
import { TextInput } from 'react-native';
import { AuthService } from '../../../infrastructure/services/auth/auth.service';
import { AuthSessionService } from '../../../infrastructure/services/auth/auth-session.service';

//* tipiados.
import type { TemplateCodeInterface } from '../../../domain';
import { AuthContext } from '../../context/AuthContext';

export const useEmailVerifyViewModel = () => {
  const { user, completeEmailVerification } = useContext(AuthContext);
  const mountedRef = useRef(true);
  const confirmingRef = useRef(false);
  const resendingRef = useRef(false);
  const [timecode, setTimecode] = useState<number>(0);
  const [error, setError] = useState<string>('');

  const [code, setCode] = useState<TemplateCodeInterface>({
    param1: '',
    param2: '',
    param3: '',
    param4: '',
  });

  const [, setValidations] = useState({
    param1: true,
    param2: true,
    param3: true,
    param4: true,
  });

  //* loading
  const [isLoading, setIsLoading] = useState(false);

  const input2 = useRef<TextInput | null>(null);
  const input3 = useRef<TextInput | null>(null);
  const input4 = useRef<TextInput | null>(null);

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
    };
  }, []);

  const verifyNumberCode = (value: string): boolean => {
    return value === '' || /^[0-9]$/.test(value);
  };

  const handleValidate = (
    field: keyof TemplateCodeInterface,
    value: string,
    nextRef?: React.RefObject<TextInput | null>,
  ) => {
    const onlyOneDigit = verifyNumberCode(value);
    setValidations(prev => ({ ...prev, [field]: onlyOneDigit }));
    if (onlyOneDigit === true) {
      setCode(prev => ({ ...prev, [field]: value }));
      if (value !== '' && nextRef?.current) {
        nextRef.current.focus();
      }
    }
  };

  const resendCode = async () => {
    if (resendingRef.current || timecode > 0) return;

    resendingRef.current = true;
    setError('');
    const sessionVersion = AuthSessionService.getVersion();

    try {
      const response = await AuthService.sendEmailCode(sessionVersion);

      if (!mountedRef.current || !AuthSessionService.isCurrent(sessionVersion))
        return;

      if (!response.success) {
        setError(response.message ?? 'Unable to resend the verification code.');
        return;
      }

      setTimecode(60);
    } catch {
      if (mountedRef.current && AuthSessionService.isCurrent(sessionVersion)) {
        setError('Unable to resend the verification code. Please try again.');
      }
    } finally {
      resendingRef.current = false;
    }
  };

  const handleConfirm = async () => {
    if (confirmingRef.current || !user?.id) return;

    const sessionVersion = AuthSessionService.getVersion();
    const stringCode = `${code.param1}${code.param2}${code.param3}${code.param4}`;
    const numberCode = Number(stringCode);

    if (stringCode.length === 4 && numberCode >= 1000 && numberCode <= 9999) {
      confirmingRef.current = true;

      try {
        const response = await AuthService.confirmCode(
          stringCode,
          sessionVersion,
        );

        if (
          !mountedRef.current ||
          !AuthSessionService.isCurrent(sessionVersion)
        )
          return;

        if (!response.success) {
          setError(`${response.message}`);
          return;
        }

        setError('');
        completeEmailVerification(user.id, sessionVersion);
      } finally {
        confirmingRef.current = false;
      }
      return;
    }

    setError('Please enter the verification code to continue.');
    return;
  };

  return {
    code,
    setCode,
    handleValidate,
    input2,
    input3,
    input4,
    resendCode,
    timecode,
    setTimecode,
    handleConfirm,
    error,
    isLoading,
    setIsLoading,
  };
};
