import { useCallback, useState } from 'react';
import type { UserHouse } from '../../../domain';
import { UserService } from '../../../infrastructure/services/user.service';

const SelectHomeViewModel = () => {
  const [houses, setHouses] = useState<UserHouse[]>();

  const getHouses = useCallback(async () => {
    const response = await UserService.getUserHouses();
    if (response.data) {
      setHouses(response.data);
    }
  }, []);
  return {
    getHouses,
    houses,
  };
};

export default SelectHomeViewModel;
