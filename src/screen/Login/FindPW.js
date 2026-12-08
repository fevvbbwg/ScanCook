import React, { useState } from 'react';
import { Alert, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';

export default function FindPW({ navigation }) {
  const [userID, setUserID] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');

  const next = () => {
    if (!userID.trim() || !recoveryCode.trim()) {
      Alert.alert('정보를 입력해 주세요', '아이디와 가입할 때 받은 복구 코드가 필요해요.');
      return;
    }
    navigation.navigate('FindPWInfo', { userID: userID.trim(), recoveryCode: recoveryCode.trim() });
  };

  return <View style={styles.screen}>
    <Text style={styles.title}>비밀번호 재설정</Text>
    <Text style={styles.caption}>복구 코드로 본인 확인 후 새 비밀번호를 설정해요.</Text>
    <TextInput style={styles.input} value={userID} onChangeText={setUserID} placeholder="아이디" autoCapitalize="none" />
    <TextInput style={styles.input} value={recoveryCode} onChangeText={setRecoveryCode} placeholder="복구 코드" autoCapitalize="none" />
    <TouchableOpacity style={styles.button} onPress={next}><Text style={styles.buttonText}>다음</Text></TouchableOpacity>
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
