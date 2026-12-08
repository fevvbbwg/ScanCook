import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, Alert,
  KeyboardAvoidingView, Platform, ScrollView, ActivityIndicator, Modal,
}
from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { login as kakaoLogin } from '@react-native-seoul/kakao-login';
import { API_BASE_URL, KAKAO_NATIVE_APP_KEY } from '../../config';
import { fetchWithTimeout } from '../../utils/fetchWithTimeout';

const COLORS = { bg: '#F7F7F2', ink: '#202923', muted: '#7C857F', green: '#315B43', line: '#E7E9E2', white: '#FFFFFF', kakao: '#FEE500' };

const LoginScreen = ({ navigation }) => {
  const [userID, setUserID] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState('');

  const completeLogin = async ({ userID: id, token, recoveryCode: nextRecoveryCode }) => {
    await AsyncStorage.setItem('userID', id);
    if (token) await AsyncStorage.setItem('authToken', token);
    if (nextRecoveryCode) {
      setRecoveryCode(nextRecoveryCode);
      return;
    }
    navigation.replace('MainScreen');
  };

  const continueAfterRecovery = () => {
    setRecoveryCode('');
    navigation.replace('MainScreen');
  };

  const handleLogin = async () => {
    const trimmedID = userID.trim();
    if (!trimmedID || !password) {
      Alert.alert('로그인 정보를 확인해 주세요', '아이디와 비밀번호를 모두 입력해 주세요.');
      return;
    }
    setLoading(true);
    try {
      const response = await fetchWithTimeout(`${API_BASE_URL}/api/users/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userID: trimmedID, password }),
      }, 20000);
      if (!response.ok) {
        Alert.alert('로그인에 실패했어요', '아이디 또는 비밀번호를 확인해 주세요.');
        return;
      }
      const data = await response.json();
      await completeLogin({ userID: data.userID || trimmedID, token: data.token, recoveryCode: data.recoveryCode });
    } catch (error) {
      Alert.alert('서버에 연결할 수 없어요', 'API 주소와 서버 실행 상태를 확인해 주세요.');
    } finally {
      setLoading(false);
    }
  };

  const handleKakaoLogin = async () => {
    if (!KAKAO_NATIVE_APP_KEY || KAKAO_NATIVE_APP_KEY === 'YOUR_KAKAO_NATIVE_APP_KEY') {
      Alert.alert('카카오 앱 키가 필요해요', '카카오 디벨로퍼스의 네이티브 앱 키를 앱 설정에 등록해 주세요.');
      return;
    }
    setLoading(true);
    try {
      const kakaoResult = await kakaoLogin();
      const response = await fetchWithTimeout(`${API_BASE_URL}/api/users/kakao-login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accessToken: kakaoResult.accessToken }),
      }, 20000);
      const data = await response.json();
      if (!response.ok || !data.userID) {
        throw new Error(data.message || '카카오 계정 확인에 실패했습니다.');
      }
      await completeLogin({ userID: data.userID, token: data.token, recoveryCode: data.recoveryCode });
    } catch (error) {
      const message = error?.message || '';
      if (message.toLowerCase().includes('cancel')) return;
      Alert.alert('카카오 로그인에 실패했어요', '카카오 앱 설정과 서버 연결을 확인한 뒤 다시 시도해 주세요.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.brandRow}><View style={styles.brandMark}><Ionicons name="restaurant" size={20} color="#FFFFFF" /></View><Text style={styles.brand}>scancook<Text style={styles.brandDot}>.</Text></Text></View>

        <View style={styles.intro}>
          <Text style={styles.kicker}>WELCOME TO YOUR KITCHEN</Text>
          <Text style={styles.title}>오늘의 한 끼,{ '\n' }더 가볍게 시작해요.</Text>
          <Text style={styles.subtitle}>로그인하고 내 냉장고와 레시피를 관리해 보세요.</Text>
        </View>

        <View style={styles.form}>
          <Text style={styles.label}>아이디</Text>
          <View style={styles.inputWrap}><Ionicons name="person-outline" size={18} color="#879187" /><TextInput style={styles.input} placeholder="아이디를 입력해 주세요" placeholderTextColor="#A0A7A1" value={userID} onChangeText={setUserID} autoCapitalize="none" autoCorrect={false} returnKeyType="next" /></View>

          <Text style={[styles.label, styles.passwordLabel]}>비밀번호</Text>
          <View style={styles.inputWrap}><Ionicons name="lock-closed-outline" size={18} color="#879187" /><TextInput style={styles.input} placeholder="비밀번호를 입력해 주세요" placeholderTextColor="#A0A7A1" value={password} onChangeText={setPassword} secureTextEntry={!showPassword} autoCapitalize="none" maxLength={128} returnKeyType="done" onSubmitEditing={handleLogin} /><TouchableOpacity onPress={() => setShowPassword(value => !value)} accessibilityLabel={showPassword ? '비밀번호 숨기기' : '비밀번호 표시'}><Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={19} color="#879187" /></TouchableOpacity></View>

          <TouchableOpacity style={[styles.primaryButton, loading && styles.disabledButton]} onPress={handleLogin} disabled={loading}>
            {loading ? <ActivityIndicator color="#FFFFFF" /> : <><Text style={styles.primaryText}>로그인</Text><Ionicons name="arrow-forward" size={17} color="#FFFFFF" /></>}
          </TouchableOpacity>

          <View style={styles.divider}><View style={styles.dividerLine} /><Text style={styles.dividerText}>간편 로그인</Text><View style={styles.dividerLine} /></View>
          <TouchableOpacity style={styles.kakaoButton} onPress={handleKakaoLogin} disabled={loading}>
            <View style={styles.kakaoIcon}><Text style={styles.kakaoIconText}>TALK</Text></View><Text style={styles.kakaoText}>카카오로 시작하기</Text><View style={styles.kakaoSpacer} />
          </TouchableOpacity>

          <View style={styles.accountLinks}>
            <TouchableOpacity onPress={() => navigation.navigate('FindID')}><Text style={styles.accountLink}>아이디 찾기</Text></TouchableOpacity>
            <View style={styles.linkSeparator} />
            <TouchableOpacity onPress={() => navigation.navigate('FindPW')}><Text style={styles.accountLink}>비밀번호 찾기</Text></TouchableOpacity>
            <View style={styles.linkSeparator} />
            <TouchableOpacity onPress={() => navigation.navigate('Signup')}><Text style={[styles.accountLink, styles.signupLink]}>회원가입</Text></TouchableOpacity>
          </View>
        </View>

        <View style={styles.footer}><Ionicons name="leaf-outline" size={15} color="#879487" /><Text style={styles.footerText}>오늘도 맛있는 하루 보내세요</Text></View>
      </ScrollView>
      <Modal visible={Boolean(recoveryCode)} transparent animationType="fade" onRequestClose={() => {}}>
        <View style={styles.recoveryBackdrop}>
          <View style={styles.recoveryModal}>
            <View style={styles.recoveryIcon}><Ionicons name="key-outline" size={22} color={COLORS.green} /></View>
            <Text style={styles.recoveryTitle}>복구 코드를 보관해 주세요</Text>
            <Text style={styles.recoveryCopy}>비밀번호를 잊었을 때 필요한 코드예요. 아래 코드를 눌러 선택한 뒤 안전한 곳에 보관해 주세요.</Text>
            <Text selectable style={styles.recoveryValue}>{recoveryCode}</Text>
            <TouchableOpacity accessibilityRole="button" style={styles.recoveryConfirm} onPress={continueAfterRecovery}>
              <Text style={styles.recoveryConfirmText}>보관 후 계속</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  recoveryBackdrop: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: 'rgba(21, 30, 23, 0.52)' },
  recoveryModal: { borderRadius: 24, backgroundColor: COLORS.white, padding: 24, alignItems: 'center' },
  recoveryIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: '#E8EFE4', alignItems: 'center', justifyContent: 'center' },
  recoveryTitle: { marginTop: 15, fontSize: 19, fontWeight: '800', color: COLORS.ink, textAlign: 'center' },
  recoveryCopy: { marginTop: 8, fontSize: 13, lineHeight: 19, textAlign: 'center', color: COLORS.muted },
  recoveryValue: { width: '100%', marginTop: 18, padding: 16, borderRadius: 13, borderWidth: 1, borderColor: COLORS.line, backgroundColor: COLORS.bg, color: COLORS.ink, fontSize: 15, fontWeight: '800', textAlign: 'center', letterSpacing: 0.4 },
  recoveryConfirm: { width: '100%', marginTop: 17, paddingVertical: 14, borderRadius: 13, alignItems: 'center', backgroundColor: COLORS.green },
  recoveryConfirmText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  flex: { flex: 1, backgroundColor: COLORS.bg }, scroll: { flexGrow: 1, paddingHorizontal: 25, paddingTop: 28, paddingBottom: 24 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 9 }, brandMark: { width: 35, height: 35, borderRadius: 12, backgroundColor: COLORS.green, alignItems: 'center', justifyContent: 'center' }, brand: { color: COLORS.ink, fontSize: 21, fontWeight: '800', letterSpacing: -0.7 }, brandDot: { color: '#F0A45D' },
  intro: { marginTop: 53, marginBottom: 28 }, kicker: { color: '#718273', fontWeight: '800', letterSpacing: 1.3, fontSize: 9 }, title: { color: COLORS.ink, fontSize: 29, lineHeight: 38, fontWeight: '800', letterSpacing: -0.8, marginTop: 9 }, subtitle: { color: COLORS.muted, fontSize: 12, lineHeight: 18, marginTop: 10 },
  form: { width: '100%' }, label: { color: '#465348', fontSize: 12, fontWeight: '700', marginBottom: 8 }, passwordLabel: { marginTop: 15 }, inputWrap: { minHeight: 52, borderWidth: 1, borderColor: COLORS.line, borderRadius: 14, backgroundColor: COLORS.white, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }, input: { flex: 1, color: COLORS.ink, fontSize: 13, paddingVertical: 12 },
  primaryButton: { height: 52, marginTop: 22, borderRadius: 15, backgroundColor: COLORS.green, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 }, primaryText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' }, disabledButton: { opacity: 0.65 },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 11, marginTop: 23, marginBottom: 14 }, dividerLine: { height: 1, flex: 1, backgroundColor: '#E1E4DC' }, dividerText: { color: '#929A92', fontSize: 10 },
  kakaoButton: { height: 50, borderRadius: 14, backgroundColor: COLORS.kakao, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14 }, kakaoIcon: { width: 24, height: 24, borderRadius: 9, backgroundColor: '#302C20', alignItems: 'center', justifyContent: 'center' }, kakaoIconText: { color: COLORS.kakao, fontSize: 7, fontWeight: '900' }, kakaoText: { color: '#302C20', fontSize: 13, fontWeight: '700' }, kakaoSpacer: { width: 24 },
  accountLinks: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, marginTop: 20 }, accountLink: { color: '#788179', fontSize: 10 }, signupLink: { color: COLORS.green, fontWeight: '700' }, linkSeparator: { height: 11, width: 1, backgroundColor: '#D9DDD6' },
  footer: { marginTop: 'auto', paddingTop: 32, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }, footerText: { color: '#879487', fontSize: 10 },
});

export default LoginScreen;
