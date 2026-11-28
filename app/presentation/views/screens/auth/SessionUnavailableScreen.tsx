import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { colors } from '../../../theme/colors';

type Props = {
  message?: string;
  onRetry: () => Promise<void>;
};

export const SessionUnavailableScreen = ({ message, onRetry }: Props) => (
  <View style={styles.container}>
    <View style={styles.content}>
      <Text style={styles.title}>Unable to verify your session</Text>
      <Text accessibilityRole="alert" style={styles.message}>
        {message ?? 'Check your connection and try again.'}
      </Text>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="Retry session verification"
        testID="session-retry"
        onPress={onRetry}
        style={styles.button}
      >
        <Text style={styles.buttonText}>Retry</Text>
      </TouchableOpacity>
    </View>
  </View>
);

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: colors.principalBlue,
  },
  content: { width: '100%', maxWidth: 420 },
  title: {
    color: colors.principalWhite,
    fontSize: 28,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 16,
  },
  message: {
    color: colors.principalWhite,
    fontSize: 18,
    lineHeight: 26,
    textAlign: 'center',
    marginBottom: 28,
  },
  button: {
    backgroundColor: colors.principalGreen,
    borderRadius: 24,
    padding: 18,
    alignItems: 'center',
  },
  buttonText: { color: colors.principalBlue, fontSize: 20, fontWeight: '700' },
});
