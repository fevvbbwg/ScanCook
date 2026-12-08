import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Platform,
  ScrollView,
  KeyboardAvoidingView,
  Keyboard,
  TouchableWithoutFeedback,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useNavigation } from '@react-navigation/native';
import { API_BASE_URL } from '../../config';
import { fetchWithTimeout } from '../../utils/fetchWithTimeout';
import { formatKoreanPhoneInput } from '../../utils/phone';

const Signup = () => {
  const navigation = useNavigation();

  const [form, setForm] = useState({
    userID: '',
    username: '',
    password: '',
    email: '',
    phone: '',
    birthdate: '',
    confirmPassword: '',
  });

  const [birthdate, setBirthdate] = useState(null);
  const [showPicker, setShowPicker] = useState(false);
  const [isUserIDAvailable, setIsUserIDAvailable] = useState(false);
  const [isCheckingUserID, setIsCheckingUserID] = useState(false);
  const [checkedUserID, setCheckedUserID] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [saving, setSaving] = useState(false);
  const registrationLock = useRef(false);

  const handleChange = (name, value) => {
    if (name === 'phone') {
      value = formatKoreanPhoneInput(value);
    }
    if (name === 'userID') {
      setIsUserIDAvailable(false);
      setCheckedUserID('');
    }
    setForm(current => ({ ...current, [name]: value }));
  };

  const handleDateChange = (event, selectedDate) => {
    setShowPicker(false);
    if (!selectedDate) return;

    const fixed = new Date(
      selectedDate.getFullYear(),
      selectedDate.getMonth(),
      selectedDate.getDate()
    );
    setBirthdate(fixed);
  };

  const formatDate = (date) => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  const checkUserIDAvailability = async () => {
    if (isCheckingUserID) return;
    if (!/^[a-zA-Z0-9_]{4,30}$/.test(form.userID)) {
      Alert.alert('아이디를 확인해 주세요', '영문, 숫자, 밑줄로 4~30자 입력해 주세요.');
      return;
    }
    setIsCheckingUserID(true);
    try {
      const res = await fetchWithTimeout(`${API_BASE_URL}/api/users/check-userID`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userID: form.userID }),
      });

      if (!res.ok) throw new Error('중복 확인 요청이 처리되지 않았습니다.');
      const data = await res.json();

      if (res.ok && data.isAvailable) {
        setIsUserIDAvailable(true);
        setCheckedUserID(form.userID);
      } else {
        setIsUserIDAvailable(false);
        setCheckedUserID(form.userID);
      }
    } catch (err) {
      console.error('아이디 중복 확인 요청 실패 유형:', err?.name || 'unknown');
      Alert.alert('⚠️ 네트워크 오류', '아이디 중복 체크에 실패했습니다.');
    } finally {
      setIsCheckingUserID(false);
    }
  };

  const handleSubmit = async () => {
    if (registrationLock.current) return;
    if (!form.username.trim() || form.password.length < 8) {
      Alert.alert('입력 정보를 확인해 주세요', '이름과 8자 이상 비밀번호를 입력해 주세요.');
      return;
    }
    if (form.password.length > 128) {
      Alert.alert('비밀번호를 확인해 주세요', '비밀번호는 128자 이하로 입력해 주세요.');
      return;
    }
    if (form.password !== form.confirmPassword) {
      Alert.alert('비밀번호가 일치하지 않습니다.');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(form.email)) {
      Alert.alert('유효하지 않은 이메일 주소입니다.');
      return;
    }

    const phoneRegex = /^[0-9]{10,11}$/;
    if (!phoneRegex.test(form.phone.replace(/[^0-9]/g, ''))) {
      Alert.alert('유효하지 않은 전화번호입니다.');
      return;
    }

    if (!isUserIDAvailable || checkedUserID !== form.userID) {
      Alert.alert('아이디 중복을 먼저 확인해주세요.');
      return;
    }

    const payload = {
      username: form.username,
      userID: form.userID,
      email: form.email,
      password: form.password,
      phone: form.phone,
      birthdate: birthdate ? formatDate(birthdate) : '',
    };

    registrationLock.current = true;
    setSaving(true);
    try {
      const response = await fetchWithTimeout(`${API_BASE_URL}/api/users/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }, 20000);

      const data = await response.json();

      if (response.ok && data.success) {
        setRecoveryCode(data.recoveryCode || '');
      } else {
        Alert.alert('회원가입 실패', data.message || '알 수 없는 오류');
      }
    } catch (err) {
      console.error('회원가입 처리 실패 유형:', err?.name || 'unknown');
      if (err?.name === 'AbortError') {
        Alert.alert('가입 결과를 확인할 수 없어요', '아이디 중복 확인을 다시 눌러 상태를 확인해 주세요. 가입이 이미 끝났다면 로그인 화면에서 로그인할 수 있어요.');
      } else {
        Alert.alert('네트워크 오류', '서버 연결을 확인한 뒤 다시 시도해 주세요.');
      }
    } finally {
      registrationLock.current = false;
      setSaving(false);
    }
  };

  if (recoveryCode) {
    return <View style={styles.successContainer}>
      <View style={styles.successMark}><Text style={styles.successCheck}>✓</Text></View>
      <Text style={styles.successEyebrow}>WELCOME TO SCANCOOK</Text>
      <Text style={styles.title}>가입이 완료됐어요</Text>
      <Text style={styles.recoveryIntro}>비밀번호를 잊었을 때 필요한 복구 코드예요. 지금 안전한 곳에 보관해 주세요. 서버에는 코드 원문을 저장하지 않습니다.</Text>
      <Text selectable style={styles.recoveryCode}>{recoveryCode}</Text>
      <TouchableOpacity style={styles.button} onPress={() => navigation.replace('LoginScreen')}><Text style={styles.buttonText}>코드 저장 후 로그인</Text></TouchableOpacity>
    </View>;
  }

  return (
    <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
      <KeyboardAvoidingView
        style={styles.keyboardAvoiding}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <View style={styles.intro}>
            <Text style={styles.eyebrow}>YOUR KITCHEN STARTS HERE</Text>
            <Text style={styles.title}>새 계정 만들기</Text>
            <Text style={styles.subtitle}>냉장고와 오늘의 메뉴를 한곳에서 관리해요.</Text>
          </View>

          <View style={styles.formCard}>
            <Text style={styles.label}>아이디</Text>
            <View style={styles.idRow}>
              <TextInput
                style={[styles.input, styles.idInput]}
                placeholder="영문·숫자·밑줄, 4~30자"
                placeholderTextColor="#A0A7A1"
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={30}
                value={form.userID}
                onChangeText={(text) => handleChange('userID', text)}
              />
              <TouchableOpacity style={styles.checkButton} onPress={checkUserIDAvailability} disabled={isCheckingUserID || saving}>
                <Text style={styles.checkButtonText}>{isCheckingUserID ? '확인 중' : '중복 확인'}</Text>
              </TouchableOpacity>
            </View>
            {checkedUserID === form.userID && !!form.userID && <Text style={[styles.idStatus, isUserIDAvailable ? styles.idAvailable : styles.idTaken]}>{isUserIDAvailable ? '사용할 수 있는 아이디예요.' : '이미 사용 중인 아이디예요.'}</Text>}

            <Text style={styles.label}>이름</Text>
            <TextInput style={styles.input} placeholder="이름을 입력해 주세요" placeholderTextColor="#A0A7A1" value={form.username} onChangeText={(text) => handleChange('username', text)} maxLength={100} />

            <Text style={styles.label}>비밀번호</Text>
            <TextInput style={styles.input} placeholder="8~128자" placeholderTextColor="#A0A7A1" secureTextEntry value={form.password} onChangeText={(text) => handleChange('password', text)} maxLength={128} autoCapitalize="none" />

            <Text style={styles.label}>비밀번호 확인</Text>
            <TextInput style={styles.input} placeholder="비밀번호를 한 번 더 입력해 주세요" placeholderTextColor="#A0A7A1" secureTextEntry value={form.confirmPassword} onChangeText={(text) => handleChange('confirmPassword', text)} maxLength={128} autoCapitalize="none" />

            <Text style={styles.label}>이메일</Text>
            <TextInput style={styles.input} placeholder="name@example.com" placeholderTextColor="#A0A7A1" value={form.email} onChangeText={(text) => handleChange('email', text)} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} maxLength={254} />

            <Text style={styles.label}>전화번호</Text>
            <TextInput style={styles.input} placeholder="010-1234-5678" placeholderTextColor="#A0A7A1" value={form.phone} keyboardType="phone-pad" onChangeText={(text) => handleChange('phone', text)} maxLength={13} />

            <Text style={styles.label}>생년월일 <Text style={styles.optional}>(선택)</Text></Text>
            <TouchableOpacity style={styles.datePickerButton} onPress={() => setShowPicker(true)}>
              <Text style={styles.datePickerText}>{birthdate ? formatDate(birthdate) : '생년월일을 선택해 주세요'}</Text>
              <Text style={styles.datePickerAction}>{birthdate ? '변경' : '선택'}</Text>
            </TouchableOpacity>

          {showPicker && (
            <DateTimePicker
              value={birthdate || new Date()}
              maximumDate={new Date()}
              mode="date"
              display="default"
              onChange={handleDateChange}
            />
          )}

            <TouchableOpacity style={[styles.button, saving && styles.buttonDisabled]} onPress={handleSubmit} disabled={saving}>
              <Text style={styles.buttonText}>{saving ? '가입하는 중…' : '계정 만들기'}</Text>
            </TouchableOpacity>
            <Text style={styles.privacyNote}>생년월일은 선택사항이며, 계정 복구에는 가입 시 제공하는 복구 코드가 사용돼요.</Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </TouchableWithoutFeedback>
  );
};

const styles = StyleSheet.create({
  successContainer: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: '#F7F7F2' },
  successMark: { width: 52, height: 52, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E8EFE4', marginBottom: 18 },
  successCheck: { color: '#315B43', fontSize: 27, fontWeight: '800' },
  successEyebrow: { color: '#718273', fontSize: 10, letterSpacing: 1.3, fontWeight: '800' },
  keyboardAvoiding: { flex: 1 },
  recoveryIntro: { color: '#536253', fontSize: 14, lineHeight: 22, marginTop: 10, marginBottom: 18 },
  recoveryCode: { color: '#202923', fontSize: 18, letterSpacing: 0.5, fontWeight: '800', backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E7E9E2', padding: 18, borderRadius: 14, marginBottom: 22, textAlign: 'center' },
  container: { flexGrow: 1, backgroundColor: '#F7F7F2', paddingHorizontal: 20, paddingTop: 25, paddingBottom: 32 },
  intro: { marginBottom: 19 },
  eyebrow: { color: '#718273', fontSize: 10, letterSpacing: 1.4, fontWeight: '800' },
  title: { fontSize: 25, lineHeight: 32, fontWeight: '800', letterSpacing: -0.6, color: '#202923', marginTop: 6, marginBottom: 5 },
  subtitle: { color: '#7C857F', fontSize: 12, lineHeight: 18 },
  formCard: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E7E9E2', borderRadius: 18, padding: 16 },
  label: { color: '#465348', fontSize: 12, fontWeight: '700', marginBottom: 7, marginTop: 12 },
  optional: { color: '#9AA29C', fontWeight: '500' },
  idRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: { minHeight: 48, borderColor: '#E3E7E0', borderWidth: 1, borderRadius: 12, marginBottom: 3, paddingHorizontal: 13, backgroundColor: '#FFFFFF', color: '#202923', fontSize: 13 },
  idInput: { flex: 1 },
  idStatus: { fontSize: 11, fontWeight: '600', marginTop: 7, marginBottom: 2 },
  idAvailable: { color: '#315B43' },
  idTaken: { color: '#B85245' },
  checkButton: { minHeight: 46, paddingHorizontal: 13, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E8EFE4' },
  checkButtonText: { color: '#315B43', fontSize: 11, fontWeight: '800' },
  datePickerButton: { minHeight: 48, borderColor: '#E3E7E0', borderWidth: 1, borderRadius: 12, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 3 },
  datePickerText: { fontSize: 13, color: '#536253' },
  datePickerAction: { color: '#315B43', fontSize: 11, fontWeight: '800' },
  button: { minHeight: 50, backgroundColor: '#315B43', borderRadius: 13, alignItems: 'center', justifyContent: 'center', width: '100%', marginTop: 19 },
  buttonDisabled: { opacity: 0.55 },
  buttonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  privacyNote: { color: '#8A938B', fontSize: 10, lineHeight: 16, marginTop: 12 },
});

export default Signup;
