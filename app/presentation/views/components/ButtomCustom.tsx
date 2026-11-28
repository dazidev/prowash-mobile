import { StyleSheet, Text, TouchableOpacity } from 'react-native';
import { colors } from '../../theme/colors';

type Props = {
  title: string;
  colorTitle: string;
  onPress?: () => void;
  disabled?: boolean;
  subtitle?: string;
};

export const ButtomCustom: React.FC<Props> = ({
  title,
  colorTitle,
  onPress,
  disabled = false,
  subtitle,
}: Props) => {
  const isDisabled = disabled || !onPress;
  return (
    <TouchableOpacity
      accessible
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
      accessibilityState={{ disabled: isDisabled }}
      disabled={isDisabled}
      onPress={isDisabled ? undefined : onPress}
      style={[styles.customButton, isDisabled && styles.disabledButton]}
    >
      <Text
        style={[
          styles.text,
          { color: colorTitle },
          isDisabled && styles.disabledText,
        ]}
      >
        {title}
      </Text>
      {subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  disabledButton: { backgroundColor: colors.bgInactive },
  disabledText: { color: '#666666' },
  subtitle: { fontSize: 12, color: '#666666', marginTop: 4 },
  customButton: {
    width: '90%',
    height: 60,
    borderWidth: 1,
    borderRadius: 15,
    borderColor: '#c4c4c4',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  text: {
    fontSize: 18,
  },
});
