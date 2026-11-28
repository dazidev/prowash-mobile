import { useState, useRef, useContext, useEffect } from 'react';
import { TextInput } from 'react-native';
import { AuthService } from '../../../infrastructure/services/auth/auth.service';
import { AuthSessionService } from '../../../infrastructure/services/auth/auth-session.service';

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
    param5: '',
    param6: '',
  });

  const [isLoading, setIsLoading] = useState(false);
  const [isResending, setIsResending] = useState(false);

  const input2 = useRef<TextInput | null>(null);
  const input3 = useRef<TextInput | null>(null);
  const input4 = useRef<TextInput | null>(null);
  const input5 = useRef<TextInput | null>(null);
  const input6 = useRef<TextInput | null>(null);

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
    if (onlyOneDigit === true) {
      setCode(prev => ({ ...prev, [field]: value }));
      if (value !== '' && nextRef?.current) {
        nextRef.current.focus();
      }
    }
  };

  const resendCode = async () => {
    if (resendingRef.current || confirmingRef.current || timecode > 0) return;

    resendingRef.current = true;
    setIsResending(true);
    setError('');
    const sessionVersion = AuthSessionService.getVersion();

    try {
      const response = await AuthService.sendEmailCode(sessionVersion);

      if (!mountedRef.current || !AuthSessionService.isCurrent(sessionVersion))
        return;

      if (!response.success) {
        if (response.retryAfterSeconds) setTimecode(response.retryAfterSeconds);
        setError(response.message ?? 'Unable to resend the verification code.');
        return;
      }

      setCode({
        param1: '',
        param2: '',
        param3: '',
        param4: '',
        param5: '',
        param6: '',
      });
      setTimecode(response.retryAfterSeconds ?? 60);
    } catch {
      if (mountedRef.current && AuthSessionService.isCurrent(sessionVersion)) {
        setError('Unable to resend the verification code. Please try again.');
      }
    } finally {
      resendingRef.current = false;
      if (mountedRef.current) setIsResending(false);
    }
  };

  const handleConfirm = async () => {
    if (confirmingRef.current || resendingRef.current || !user?.id) return;

    const sessionVersion = AuthSessionService.getVersion();
    const stringCode = `${code.param1}${code.param2}${code.param3}${code.param4}${code.param5}${code.param6}`;

    if (/^\d{6}$/.test(stringCode)) {
      confirmingRef.current = true;
      setIsLoading(true);
      setError('');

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
          if (response.retryAfterSeconds)
            setTimecode(response.retryAfterSeconds);
          setError(
            response.message ?? 'Unable to verify the code. Please try again.',
          );
          return;
        }

        setError('');
        completeEmailVerification(user.id, sessionVersion);
      } catch {
        if (
          mountedRef.current &&
          AuthSessionService.isCurrent(sessionVersion)
        ) {
          setError('Unable to verify the code. Please try again.');
        }
      } finally {
        confirmingRef.current = false;
        if (mountedRef.current) setIsLoading(false);
      }
      return;
    }

    setError('Please enter the 6-digit verification code to continue.');
    return;
  };

  return {
    code,
    setCode,
    handleValidate,
    input2,
    input3,
    input4,
    input5,
    input6,
    resendCode,
    timecode,
    setTimecode,
    handleConfirm,
    error,
    isLoading,
    isResending,
  };
};
