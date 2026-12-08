import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { API_BASE_URL } from '../../config';
import { authenticatedFetch } from '../../authenticatedFetch';

const parseDate = value => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || '');
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12);
  return date.getFullYear() === Number(match[1])
    && date.getMonth() === Number(match[2]) - 1
    && date.getDate() === Number(match[3]) ? date : null;
};

export default function UpdateUserScreen({ navigation }) {
  const [form, setForm] = useState({ username: '', email: '', phone: '', birthdate: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);

  useEffect(() => {
    const load = async () => {
      try {
        const response = await authenticatedFetch(API_BASE_URL + '/api/mypage/me');
        if (!response.ok) throw new Error('계정 정보를 불러오지 못했어요.');
        const data = await response.json();
        setForm({
          username: data.username || '',
          email: data.email || '',
          phone: data.phone || '',
          birthdate: data.birthdate || '',
        });
      } catch (error) {
        Alert.alert('정보를 불러오지 못했어요', error.message || '다시 시도해 주세요.');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const setField = (key, value) => setForm(current => ({ ...current, [key]: value }));

  const selectedDate = parseDate(form.birthdate) || new Date();

  const handleDateChange = (event, date) => {
    setShowDatePicker(false);
    if (!date) return;
    const formatted = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    setField('birthdate', formatted);
  };

  const save = async () => {
    if (!form.username.trim() || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email.trim())) {
      Alert.alert('입력 정보를 확인해 주세요', '이름과 이메일을 정확히 입력해 주세요.');
      return;
    }
    setSaving(true);
    try {
      const response = await authenticatedFetch(API_BASE_URL + '/api/users/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: form.username.trim(),
          email: form.email.trim(),
          phone: form.phone.trim(),
          birthdate: form.birthdate.trim(),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || '정보를 저장하지 못했어요.');
      Alert.alert('저장했어요', '계정 정보가 변경됐어요.', [{ text: '확인', onPress: () => navigation.goBack() }]);
    } catch (error) {
      Alert.alert('정보를 저장하지 못했어요', error.message || '다시 시도해 주세요.');
    } finally {
      setSaving(false);
    }
  };

  return <ScrollView contentContainerStyle={styles.screen}>
    <Text style={styles.title}>계정 정보 수정</Text>
    <Text style={styles.caption}>변경한 정보는 마이페이지에 바로 반영돼요.</Text>
    {loading ? <ActivityIndicator color="#315B43" /> : <>
      <Text style={styles.label}>이름</Text>
      <TextInput style={styles.input} value={form.username} onChangeText={value => setField('username', value)} maxLength={100} />
      <Text style={styles.label}>이메일</Text>
      <TextInput style={styles.input} value={form.email} onChangeText={value => setField('email', value)} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} maxLength={254} />
      <Text style={styles.label}>전화번호</Text>
      <TextInput style={styles.input} value={form.phone} onChangeText={value => setField('phone', value)} keyboardType="phone-pad" maxLength={20} />
      <Text style={styles.label}>생년월일 <Text style={styles.optional}>(선택)</Text></Text>
      <View style={styles.dateRow}>
        <TouchableOpacity style={[styles.input, styles.dateButton]} onPress={() => setShowDatePicker(true)}>
          <Text style={form.birthdate ? styles.dateText : styles.datePlaceholder}>{form.birthdate || '날짜 선택'}</Text>
        </TouchableOpacity>
        {!!form.birthdate && <TouchableOpacity style={styles.clearDate} onPress={() => setField('birthdate', '')}><Text style={styles.clearDateText}>지우기</Text></TouchableOpacity>}
      </View>
      {showDatePicker && <DateTimePicker value={selectedDate} maximumDate={new Date()} mode="date" display={Platform.OS === 'ios' ? 'spinner' : 'default'} onChange={handleDateChange} />}
      <TouchableOpacity style={styles.button} onPress={save} disabled={saving}>
        {saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.buttonText}>변경사항 저장</Text>}
      </TouchableOpacity>
    </>}
  </ScrollView>;
}

const styles = StyleSheet.create({
  screen: { flexGrow: 1, padding: 24, backgroundColor: '#F7F7F2' },
  title: { color: '#202923', fontSize: 25, fontWeight: '800', marginTop: 10 },
  caption: { color: '#7C857F', fontSize: 13, marginTop: 8, marginBottom: 25 },
  label: { color: '#536253', fontSize: 12, fontWeight: '700', marginBottom: 7 },
  optional: { color: '#9AA29C', fontWeight: '500' },
  input: { backgroundColor: '#FFFFFF', borderColor: '#E7E9E2', borderWidth: 1, borderRadius: 13, padding: 14, marginBottom: 17, color: '#202923' },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  dateButton: { flex: 1, justifyContent: 'center' },
  dateText: { color: '#202923', fontSize: 14 },
  datePlaceholder: { color: '#9AA29C', fontSize: 14 },
  clearDate: { paddingVertical: 13, paddingHorizontal: 14, marginBottom: 17, borderRadius: 12, backgroundColor: '#E8EFE4' },
  clearDateText: { color: '#315B43', fontSize: 12, fontWeight: '700' },
  button: { height: 50, borderRadius: 13, backgroundColor: '#315B43', alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  buttonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
});
