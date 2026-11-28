import axios from 'axios';
import { ApiErrorResult, NestErrorResponse } from '../../domain';

export const isNestErrorResponse = (
  data: unknown,
): data is NestErrorResponse => {
  if (typeof data !== 'object' || data === null) return false;

  const value = data as Record<string, unknown>;

  return (
    'message' in value &&
    (typeof value.message === 'string' || Array.isArray(value.message)) &&
    typeof value.error === 'string' &&
    typeof value.statusCode === 'number'
  );
};

export const getNestErrorMessage = (message: string | string[]): string => {
  return Array.isArray(message) ? message[0] ?? 'Unexpected error' : message;
};

export const handleApiError = (
  error: unknown,
  defaultMessage = 'Unable to connect. Please try again later.',
): ApiErrorResult => {
  if (axios.isAxiosError(error) && error.response) {
    const data = error.response.data;

    if (isNestErrorResponse(data)) {
      return {
        success: false,
        message: getNestErrorMessage(data.message),
        statusCode: error.response.status,
        ...(typeof data.retryAfterSeconds === 'number' &&
        Number.isFinite(data.retryAfterSeconds) &&
        data.retryAfterSeconds > 0
          ? { retryAfterSeconds: Math.ceil(data.retryAfterSeconds) }
          : {}),
      };
    }

    return {
      success: false,
      message: defaultMessage,
      statusCode: error.response.status,
    };
  }

  return {
    success: false,
    message: defaultMessage,
  };
};
