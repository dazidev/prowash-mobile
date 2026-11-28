import {
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  Pressable,
} from 'react-native';
import { View } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { colors } from '../../theme/colors';
import { useMemo, useState } from 'react';

type OptionCard = 'manage' | 'select';

type Props = {
  name: string;
  street: string;
  complementStreet: string;
  city: string;
  state: string;
  zipcode: string;
  imageUrl?: string;
  houseId: string;
  option?: OptionCard;
  onDeleteHouse?: () => Promise<void>;
  handleSelectHouse?: (houseId: string) => void;
  houseSelected?: string;
  disabled?: boolean;
};

const HouseCard = ({
  name,
  street,
  complementStreet,
  city,
  state,
  zipcode,
  imageUrl,
  houseId,
  option = 'manage',
  onDeleteHouse,
  handleSelectHouse,
  houseSelected,
  disabled = false,
}: Props) => {
  const [useFallback, setUseFallback] = useState(false);

  const primary = useMemo(
    () => (imageUrl ? `https://images.prowash365.com/${imageUrl}` : null),
    [imageUrl],
  );
  const fallback =
    'https://imgix.cosentino.com/es/wp-content/uploads/2023/07/Lumire-70-Facade-MtWaverley-vic-1.jpg?auto=format%2Ccompress&ixlib=php-3.3.0';

  const uri = useFallback || !primary ? fallback : primary;

  return (
    <View
      style={[
        styles.cardContainer,
        option === 'select' ? { height: 'auto' } : {},
      ]}
    >
      {option === 'manage' && (
        <View style={styles.imageContainer}>
          <Image
            source={{ uri }}
            onError={() => setUseFallback(true)}
            style={styles.image}
          />

          <View style={styles.iconsContainer}>
            {/*TODO: IMPLEMENTAR EL EDITAR LA CASA*/}

            <TouchableOpacity style={styles.icon}>
              <Ionicons name={'create-outline'} size={28} color={'black'} />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.icon}
              onPress={() => void onDeleteHouse!()}
            >
              <Ionicons name={'trash-outline'} size={28} color={'red'} />
            </TouchableOpacity>
          </View>
        </View>
      )}
      <Pressable
        disabled={option === 'manage' || disabled}
        onPress={() => handleSelectHouse!(houseId)}
        style={
          houseSelected === houseId
            ? {
                borderColor: colors.darkGreen,
                borderWidth: 3,
                borderRadius: 15,
              }
            : {}
        }
      >
        <View style={styles.infoContainer}>
          <Text style={styles.nameText}>{name}</Text>
          <Text style={styles.infoText}>
            {street} {complementStreet}
          </Text>
          <Text style={styles.infoText}>
            {city}, {state} {zipcode}
          </Text>
        </View>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  cardContainer: {
    width: '100%',
    height: 280,
    backgroundColor: colors.bgInactive,
    borderRadius: 15,
    marginBottom: '5%',
  },
  imageContainer: {
    height: 160,
    borderRadius: 15,
  },
  infoContainer: {
    padding: 20,
  },
  nameText: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 5,
  },
  infoText: {
    fontSize: 18,
  },
  image: {
    width: '100%',
    height: '100%',
    borderTopRightRadius: 15,
    borderTopLeftRadius: 15,
  },
  iconsContainer: {
    position: 'absolute',
    right: 0,
    flexDirection: 'row',
    margin: 5,
  },
  icon: {
    backgroundColor: '#FFFFFF',
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    margin: 5,
  },
});

export default HouseCard;
