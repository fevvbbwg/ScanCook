import React, { useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { API_BASE_URL } from '../../config';
import { fetchWithTimeout } from '../../utils/fetchWithTimeout';
import { formatKoreanPhoneInput } from '../../utils/phone';

export default function FindID({ navigation }) {
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [loading, setLoading] = useState(false);

  const findID = async () => {
    if (!username.trim() || !phone.trim() || !recoveryCode.trim()) {
      Alert.alert('정보를 입력해 주세요', '이름, 전화번호, 가입할 때 받은 복구 코드가 필요해요.');
      return;
    }
    setLoading(true);
    try {
      const response = await fetchWithTimeout(API_BASE_URL + '/api/users/find-id', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), phone: phone.trim(), recoveryCode: recoveryCode.trim() }),
      });
      if (!response.ok) throw new Error('복구 정보를 확인해 주세요.');
      const userID = await response.text();
      Alert.alert('아이디를 찾았어요', userID, [{ text: '로그인하기', onPress: () => navigation.navigate('LoginScreen') }]);
    } catch (error) {
      Alert.alert('아이디를 찾지 못했어요', error.message || '다시 시도해 주세요.');
    } finally {
      setLoading(false);
    }
  };

  return <View style={styles.screen}>
    <Text style={styles.title}>아이디 찾기</Text>
    <Text style={styles.caption}>가입 정보와 복구 코드를 입력해 주세요.</Text>
    <TextInput style={styles.input} value={username} onChangeText={setUsername} placeholder="이름" />
    <TextInput style={styles.input} value={phone} onChangeText={value => setPhone(formatKoreanPhoneInput(value))} placeholder="가입한 전화번호" keyboardType="phone-pad" maxLength={13} />
    <TextInput style={styles.input} value={recoveryCode} onChangeText={setRecoveryCode} placeholder="복구 코드" autoCapitalize="none" autoCorrect={false} maxLength={64} />
    <TouchableOpacity style={styles.button} onPress={findID} disabled={loading}>
      {loading ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.buttonText}>아이디 확인</Text>}
    </TouchableOpacity>
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F7F7F2', padding: 24 },
  title: { fontSize: 25, fontWeight: '800', color: '#202923', marginTop: 30 },
  caption: { color: '#7C857F', fontSize: 13, marginTop: 8, marginBottom: 24 },
  input: { backgroundColor: '#FFFFFF', borderColor: '#E7E9E2', borderWidth: 1, borderRadius: 13, padding: 14, marginBottom: 12, color: '#202923' },
  button: { height: 50, borderRadius: 13, backgroundColor: '#315B43', alignItems: 'center', justifyContent: 'center', marginTop: 10 },
  buttonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
});
