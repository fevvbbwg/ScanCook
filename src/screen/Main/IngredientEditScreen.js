import { authenticatedFetch } from '../../authenticatedFetch';
import React, { useState } from 'react';
import {
  View, Text, TextInput, Image, TouchableOpacity, ScrollView, StyleSheet, Alert,
} from 'react-native';
import RNPickerSelect from 'react-native-picker-select';
import { API_BASE_URL } from '../../config';

const IngredientEditScreen = ({ route, navigation }) => {
  const { ingredient, userID, refresh } = route.params;

  const [name, setName] = useState(ingredient.name || '');
  const [brand, setBrand] = useState(ingredient.brand || '');
  const [category, setCategory] = useState(ingredient.category || '');
  const [expirationDate, setExpirationDate] = useState(ingredient.expirationDate || '');
  const [image] = useState(ingredient.image);
  const [note, setNote] = useState(ingredient.note || '');
  const [quantity, setQuantity] = useState(String(ingredient.quantity || 1));
  const [unit, setUnit] = useState(ingredient.unit || '개');
  const [storageLocation, setStorageLocation] = useState(ingredient.storageLocation || 'FRIDGE');
  const [saving, setSaving] = useState(false);

  const categoryOptions = [
    { label: '채소', value: '채소' },
    { label: '과일', value: '과일' },
    { label: '유제품', value: '유제품' },
    { label: '달걀·난류', value: '달걀·난류' },
    { label: '육류', value: '육류' },
    { label: '수산물', value: '수산물' },
    { label: '곡류', value: '곡류' },
    { label: '냉동식품', value: '냉동식품' },
    { label: '음료', value: '음료' },
    { label: '조미료', value: '조미료' },
    { label: '기타', value: '기타' },
  ];

  const formatDateInput = (text) => {
    const digits = text.replace(/\D/g, '');
    if (digits.length === 8) return `${digits.slice(0,4)}-${digits.slice(4,6)}-${digits.slice(6,8)}`;
    return text;
  };

  const handleUpdate = async () => {
    if (!name.trim() || !category) {
      Alert.alert('입력 오류', '제품명과 카테고리를 입력해주세요.');
      return;
    }
    const count = Number(quantity);
    const max = unit === 'g' || unit === 'ml' ? 100000 : 99;
    if (!Number.isInteger(count) || count < 1 || count > max) {
      Alert.alert('수량을 확인해 주세요', `1${unit}에서 ${max}${unit} 사이로 입력해 주세요.`);
      return;
    }
    if (expirationDate) {
      const date = new Date(`${expirationDate}T00:00:00Z`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(expirationDate)
          || Number.isNaN(date.getTime())
          || date.toISOString().slice(0, 10) !== expirationDate) {
        Alert.alert('날짜를 확인해 주세요', '소비기한을 YYYY-MM-DD 형식으로 입력해 주세요.');
        return;
      }
    }

    setSaving(true);
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}/api/ingredient/update/${ingredient.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: ingredient.id,
          barcode: ingredient.barcode,
          name: name.trim(),
          brand: brand.trim(),
          category,
          expirationDate,
          image,
          userID,
          note: note.trim(),
          quantity: count,
          unit,
          storageLocation,
        }),
      });

      if (response.ok) {
        Alert.alert('수정 완료', '식자재 정보가 성공적으로 업데이트되었습니다.', [
          { text: '확인', onPress: () => { if(refresh) refresh(); navigation.goBack(); } },
        ]);
      } else {
        const text = await response.text();
        Alert.alert('수정 실패', `식자재 정보 수정에 실패했습니다.\n서버 메시지: ${text}`);
      }
    } catch (error) {
      console.error(error);
      Alert.alert('서버 오류', '서버와 통신 중 문제가 발생했습니다.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {image && <Image source={{ uri: image }} style={styles.image} />}

      <Text style={styles.label}>제품명</Text>
      <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="제품명을 입력하세요" />

      <Text style={styles.label}>브랜드</Text>
      <TextInput style={styles.input} value={brand} onChangeText={setBrand} placeholder="브랜드명을 입력하세요" />

      <Text style={styles.label}>카테고리</Text>
      <View style={styles.pickerWrapper}>
        <RNPickerSelect
          onValueChange={setCategory}
          items={categoryOptions}
          value={category}
          placeholder={{ label: '카테고리를 선택하세요', value: null }}
          style={{ inputIOS: styles.pickerInput, inputAndroid: styles.pickerInput }}
        />
      </View>

      <Text style={styles.label}>보관 장소</Text>
      <View style={styles.pickerWrapper}><RNPickerSelect onValueChange={setStorageLocation} value={storageLocation}
        items={[{ label: '냉장고', value: 'FRIDGE' }, { label: '상온 보관', value: 'PANTRY' }]}
        placeholder={{}} style={{ inputIOS: styles.pickerInput, inputAndroid: styles.pickerInput }} /></View>

      <Text style={styles.label}>소비기한</Text>
      <TextInput style={styles.input} value={expirationDate} onChangeText={(text) => setExpirationDate(formatDateInput(text))} placeholder="YYYY-MM-DD 형식으로 입력" />

      <Text style={styles.label}>수량</Text>
      <TextInput style={styles.input} value={quantity} onChangeText={setQuantity} keyboardType="number-pad" placeholder="1" />
      <Text style={styles.label}>단위</Text>
      <View style={styles.pickerWrapper}><RNPickerSelect onValueChange={setUnit} value={unit}
        items={['개', '팩', '봉', '병', '통', 'g', 'ml'].map(value => ({ label: value, value }))}
        placeholder={{}} style={{ inputIOS: styles.pickerInput, inputAndroid: styles.pickerInput }} /></View>

      <Text style={styles.label}>메모</Text>
      <TextInput style={[styles.input, styles.multilineInput]} value={note} onChangeText={setNote} placeholder="메모를 입력하세요" multiline />

      <TouchableOpacity style={[styles.button, saving && styles.disabled]} onPress={handleUpdate} disabled={saving}>
        <Text style={styles.buttonText}>{saving ? '저장하는 중...' : '변경사항 저장'}</Text>
      </TouchableOpacity>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 20, backgroundColor: '#F7F7F2' },
  image: { width: 150, height: 150, borderRadius: 10, marginBottom: 20, alignSelf: 'center' },
  label: { fontSize: 13, marginBottom: 7, fontWeight: '700', color: '#536253' },
  input: { borderWidth: 1, borderColor: '#E7E9E2', borderRadius: 12, padding: 12, marginBottom: 16, backgroundColor: '#FFFFFF', color: '#202923' },
  pickerWrapper: { borderWidth: 1, borderColor: '#E7E9E2', borderRadius: 12, backgroundColor: '#FFFFFF', marginBottom: 16 },
  multilineInput: { height: 80 },
  pickerInput: { fontSize: 15, padding: 12, color: '#202923' },
  button: { backgroundColor: '#315B43', padding: 15, borderRadius: 13, alignItems: 'center', marginTop: 10 },
  disabled: { opacity: 0.55 },
  buttonText: { color: '#FFFFFF', fontWeight: '800' },
});

export default IngredientEditScreen;
