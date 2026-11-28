import { useCallback, useContext } from 'react';

import { AuthContext } from '../../context/AuthContext';

export function useAuth() {
  const { startSession, logoutUser } = useContext(AuthContext);

  const cancelEmailVerification = useCallback(async () => {
    await logoutUser();
  }, [logoutUser]);

  return {
    startSession,
    cancelEmailVerification,
  };
}
