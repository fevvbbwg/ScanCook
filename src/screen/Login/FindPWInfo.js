import React, { useState, useRef } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { API_BASE_URL } from '../../config';
import { fetchWithTimeout } from '../../utils/fetchWithTimeout';

export default function FindPWInfo({ navigation, route }) {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [nextCode, setNextCode] = useState('');
  const [loading, setLoading] = useState(false);
  const requestLock = useRef(false);

  const resetPassword = async () => {
    if (requestLock.current) return;
    if (password.length < 8 || password.length > 128 || password !== confirmation) {
      Alert.alert('비밀번호를 확인해 주세요', '8~128자로 입력하고 확인란과 일치시켜 주세요.');
      return;
    }
    requestLock.current = true;
    setLoading(true);
    try {
      const response = await fetchWithTimeout(API_BASE_URL + '/api/users/recovery/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userID: route.params?.userID,
          recoveryCode: route.params?.recoveryCode,
          newPassword: password,
        }),
      }, 20000);
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || '복구 정보를 확인해 주세요.');
      setNextCode(data.recoveryCode);
    } catch (error) {
      if (error?.name === 'AbortError') {
        Alert.alert('결과를 확인할 수 없어요', '새 비밀번호로 로그인해 보세요. 로그인에 성공하면 MY에서 복구 코드를 새로 발급해 주세요. 로그인에 실패하면 기존 복구 코드로 다시 시도해 주세요.');
      } else {
        Alert.alert('변경하지 못했어요', error.message || '다시 시도해 주세요.');
      }
    } finally {
      requestLock.current = false;
      setLoading(false);
    }
  };

  if (nextCode) {
    return <View style={styles.screen}>
      <Text style={styles.title}>비밀번호를 변경했어요</Text>
      <Text style={styles.caption}>이전 복구 코드는 더 이상 사용할 수 없어요. 새 코드를 안전한 곳에 보관해 주세요.</Text>
      <Text selectable style={styles.code}>{nextCode}</Text>
      <TouchableOpacity style={styles.button} onPress={() => navigation.navigate('LoginScreen')}><Text style={styles.buttonText}>코드 저장 후 로그인</Text></TouchableOpacity>
    </View>;
  }

  return <View style={styles.screen}>
    <Text style={styles.title}>새 비밀번호</Text>
    <Text style={styles.caption}>8자 이상으로 입력해 주세요.</Text>
    <TextInput style={styles.input} value={password} onChangeText={setPassword} placeholder="새 비밀번호" secureTextEntry maxLength={128} />
    <TextInput style={styles.input} value={confirmation} onChangeText={setConfirmation} placeholder="새 비밀번호 확인" secureTextEntry maxLength={128} />
    <TouchableOpacity style={styles.button} onPress={resetPassword} disabled={loading}>
      {loading ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.buttonText}>비밀번호 변경</Text>}
    </TouchableOpacity>
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F7F7F2', padding: 24 },
  title: { fontSize: 25, fontWeight: '800', color: '#202923', marginTop: 30 },
  caption: { color: '#7C857F', fontSize: 13, lineHeight: 20, marginTop: 8, marginBottom: 24 },
  input: { backgroundColor: '#FFFFFF', borderColor: '#E7E9E2', borderWidth: 1, borderRadius: 13, padding: 14, marginBottom: 12, color: '#202923' },
  code: { backgroundColor: '#FFFFFF', color: '#202923', fontSize: 18, fontWeight: '800', textAlign: 'center', padding: 18, borderRadius: 12 },
  button: { height: 50, borderRadius: 13, backgroundColor: '#315B43', alignItems: 'center', justifyContent: 'center', marginTop: 10 },
  buttonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
});
