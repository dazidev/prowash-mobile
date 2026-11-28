import { useCallback, useRef, useState } from 'react';
import type { UserHouse } from '../../../domain';
import { UserService } from '../../../infrastructure/services/user.service';
import { AuthSessionService } from '../../../infrastructure/services/auth/auth-session.service';

type HouseState = {
  status: 'loading' | 'error' | 'ready';
  houses: UserHouse[];
  error?: string;
};

const SelectHomeViewModel = () => {
  const [state, setState] = useState<HouseState>({
    status: 'loading',
    houses: [],
  });
  const requestRef = useRef(0);
  const activeLoadRef = useRef<(() => boolean) | null>(null);

  const getHouses = useCallback(
    async (sessionVersion: number, isActive: () => boolean) => {
      if (activeLoadRef.current?.()) return;
      const request = ++requestRef.current;
      const canUseResponse = () =>
        request === requestRef.current &&
        isActive() &&
        AuthSessionService.isCurrent(sessionVersion);
      if (!canUseResponse()) return;
      activeLoadRef.current = canUseResponse;
      setState(previous => ({
        ...previous,
        status: 'loading',
        error: undefined,
      }));
      try {
        const response = await UserService.getUserHouses(sessionVersion);
        if (!canUseResponse()) return;
        if (
          !response.success ||
          !Array.isArray(response.data) ||
          !response.data.every(
            house =>
              house && typeof house.id === 'string' && house.id.length > 0,
          )
        ) {
          setState({
            status: 'error',
            houses: [],
            error:
              response.message ||
              'Unable to load your houses. Please try again.',
          });
          return;
        }
        setState({ status: 'ready', houses: response.data });
      } catch {
        if (canUseResponse())
          setState({
            status: 'error',
            houses: [],
            error: 'Unable to load your houses. Please try again.',
          });
      } finally {
        if (activeLoadRef.current === canUseResponse)
          activeLoadRef.current = null;
      }
    },
    [],
  );
  return {
    getHouses,
    houses: state.houses,
    status: state.status,
    error: state.error,
  };
};

export default SelectHomeViewModel;
