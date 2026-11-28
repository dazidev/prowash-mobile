import React, { useContext } from 'react';
import {
  View,
  TextInput,
  TouchableOpacity,
  Text,
  StyleSheet,
} from 'react-native';
import BackgroundBubbles from '../../components/BackgroundBubbles';
import { useEmailVerifyViewModel } from '../../../viewmodels/auth/EmailVerifyViewModel';
import ButtonRegisterLogin from '../../components/ButtonRegisterLogin';
import CountdownTimer from '../../components/CountdownTimer';
import { AuthContext } from '../../../context/AuthContext';
import { useAuth } from '../../../hooks/auth/useAuth';

export const EmailVerifyScreen = () => {
  const { user } = useContext(AuthContext);
  const { cancelEmailVerification } = useAuth();
  const {
    code,
    handleValidate,
    input2,
    input3,
    input4,
    input5,
    input6,
    resendCode,
    setTimecode,
    timecode,
    handleConfirm,
    error,
    isLoading,
    isResending,
  } = useEmailVerifyViewModel();

  return (
    <>
      <BackgroundBubbles />
      <View style={styles.container}>
        <TouchableOpacity
          onPress={cancelEmailVerification}
          style={styles.backButton}
        >
          <Text style={styles.backText}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Enter verification code</Text>
        <Text style={styles.subtitle}>
          We've sent a 6-digit code to {user?.email.toLowerCase()}
        </Text>
        <View style={styles.codeRow}>
          <TextInput
            placeholder="-"
            value={code.param1}
            onChangeText={value => handleValidate('param1', value, input2)}
            keyboardType="number-pad"
            maxLength={1}
            style={styles.input}
            placeholderTextColor="#999"
          />
          <TextInput
            ref={input2}
            placeholder="-"
            value={code.param2}
            onChangeText={value => handleValidate('param2', value, input3)}
            keyboardType="number-pad"
            maxLength={1}
            style={styles.input}
            placeholderTextColor="#999"
          />
          <TextInput
            ref={input3}
            placeholder="-"
            value={code.param3}
            onChangeText={value => handleValidate('param3', value, input4)}
            keyboardType="number-pad"
            maxLength={1}
            style={styles.input}
            placeholderTextColor="#999"
          />
          <TextInput
            ref={input4}
            placeholder="-"
            value={code.param4}
            onChangeText={value => handleValidate('param4', value, input5)}
            keyboardType="number-pad"
            maxLength={1}
            style={styles.input}
            placeholderTextColor="#999"
          />
          <TextInput
            ref={input5}
            placeholder="-"
            value={code.param5}
            onChangeText={value => handleValidate('param5', value, input6)}
            keyboardType="number-pad"
            maxLength={1}
            style={styles.input}
            placeholderTextColor="#999"
          />
          <TextInput
            ref={input6}
            placeholder="-"
            value={code.param6}
            onChangeText={value => handleValidate('param6', value)}
            keyboardType="number-pad"
            maxLength={1}
            style={styles.input}
            placeholderTextColor="#999"
          />
        </View>
        <View style={styles.resendRow}>
          <TouchableOpacity
            disabled={timecode > 0 || isResending || isLoading}
            onPress={resendCode}
            style={
              (timecode > 0 || isResending || isLoading) &&
              styles.resendDisabled
            }
          >
            <Text style={styles.link}>
              {isResending ? 'SENDING...' : 'RESEND CODE'}
            </Text>
          </TouchableOpacity>
          {timecode > 0 && (
            <CountdownTimer
              key={timecode}
              initialSeconds={timecode}
              onFinish={() => setTimecode(0)}
            />
          )}
        </View>
        <ButtonRegisterLogin
          title="Confirm"
          color="#c8ff01"
          isLoading={isLoading || isResending}
          onPress={handleConfirm}
        />
        {error && <Text style={styles.error}>{error}</Text>}
      </View>
    </>
  );
};

export default EmailVerifyScreen;

const styles = StyleSheet.create({
  codeRow: { flexDirection: 'row', gap: 8 },
  resendRow: { flexDirection: 'row', gap: 8 },
  resendDisabled: { opacity: 0.5 },
  container: {
    padding: 20,
    marginTop: 20,
  },
  title: {
    fontSize: 44,
    fontWeight: 'bold',
    color: '#c8ff01',
    textAlign: 'left',
    marginTop: 100,
  },
  subtitle: {
    fontSize: 22,
    fontFamily: 'bold',
    color: '#e5e5e5',
    textAlign: 'left',
    marginBottom: 20,
    marginTop: 10,
  },
  input: {
    height: 56,
    flex: 1,
    minWidth: 0,
    backgroundColor: '#fff',
    fontSize: 28,
    textAlign: 'center',
    borderRadius: 12,
    marginVertical: 20,
  },
  link: {
    color: '#fff',
    textAlign: 'left',
    fontSize: 16,
    marginBottom: 20,
  },
  backButton: {
    marginTop: 20,
    marginLeft: 10,
  },
  backText: {
    fontSize: 60,
    color: '#c8ff01',
  },
  error: {
    color: '#D9363E',
    marginTop: 10,
    paddingLeft: 6,
    fontSize: 16,
  },
});
