import { authenticatedFetch } from '../../authenticatedFetch';
import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, TextInput, Image, StyleSheet,
  TouchableOpacity, ScrollView, Alert,
} from 'react-native';
import { Picker } from '@react-native-picker/picker';
import { API_BASE_URL } from '../../config';

const IngredientRegister = ({ route, navigation }) => {
  const { productData, userID } = route.params || {};

  const [name, setName] = useState(productData?.name || '');
  const [brand, setBrand] = useState(productData?.brand || '');
  const [category, setCategory] = useState('');
  const [expirationDate, setExpirationDate] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('개');
  const [storageLocation, setStorageLocation] = useState('FRIDGE');
  const [image] = useState(productData?.image || null);
  const [note, setNote] = useState(productData?.note || '');
  const [saving, setSaving] = useState(false);
  const pendingRequest = useRef({ payload: '', id: '' });

  const categories = [
    '채소','과일','유제품','달걀·난류','육류','수산물','곡류','냉동식품','음료','조미료','기타',
  ];

  const suggestCategory = (text) => {
    const lower = text.toLowerCase();
    if (lower.includes('계란') || lower.includes('달걀') || lower.includes('메추리알')) return '달걀·난류';
    if (lower.includes('우유') || lower.includes('치즈') || lower.includes('요거트')) return '유제품';
    if (lower.includes('소고기') || lower.includes('돼지고기') || lower.includes('닭')) return '육류';
    if (lower.includes('생선') || lower.includes('오징어') || lower.includes('새우')) return '수산물';
    if (lower.includes('사과') || lower.includes('바나나') || lower.includes('딸기')) return '과일';
    if (lower.includes('양파') || lower.includes('상추') || lower.includes('배추') || lower.includes('당근')) return '채소';
    if (lower.includes('쌀') || lower.includes('보리') || lower.includes('밀')) return '곡류';
    if (lower.includes('냉동')) return '냉동식품';
    if (lower.includes('김치')) return '기타';
    if (lower.includes('콜라') || lower.includes('주스') || lower.includes('물')) return '음료';
    if (lower.includes('소금') || lower.includes('간장') || lower.includes('설탕') || lower.includes('고추장') || lower.includes('식용유')) return '조미료';
    return '기타';
  };

  const formatDateInput = (text) => {
    const digits = text.replace(/\D/g, '');
    if (digits.length === 8) return `${digits.slice(0,4)}-${digits.slice(4,6)}-${digits.slice(6,8)}`;
    return text;
  };

  useEffect(() => {
    const combinedText = `${productData?.name || ''} ${productData?.category || ''}`;
    setCategory(suggestCategory(combinedText));
    if (['곡류', '조미료'].includes(suggestCategory(combinedText))) setStorageLocation('PANTRY');
  }, [productData]);

  const finishRegistration = message => Alert.alert('재료를 저장했어요', message, [{
    text: '보관함 확인',
    onPress: () => navigation.reset({
      index: 1,
      routes: [{ name: 'MainScreen', params: { userID } }, { name: 'FridgeScreen', params: { userID } }],
    }),
  }]);

  const saveAction = async (count, existingId = null) => {
    setSaving(true);
    try {
      const payload = existingId ? { quantity: count, unit } : {
        barcode: productData?.barcode || '', name: name.trim(), brand: brand.trim(),
        category, expirationDate, image, userID, note: note.trim(), quantity: count, unit, storageLocation,
      };
      const fingerprint = JSON.stringify({ existingId, payload });
      if (pendingRequest.current.payload !== fingerprint) {
        pendingRequest.current = { payload: fingerprint,
          id: `ingredient_${Date.now()}_${Math.random().toString(36).slice(2, 10)}` };
      }
      const response = existingId
        ? await authenticatedFetch(`${API_BASE_URL}/api/ingredient/increase/${existingId}`, {
          method: 'POST',
          timeoutMs: 20000,
          headers: { 'Content-Type': 'application/json', 'Idempotency-Key': pendingRequest.current.id },
          body: JSON.stringify(payload),
        })
        : await authenticatedFetch(`${API_BASE_URL}/api/ingredient/save`, {
          method: 'POST',
          timeoutMs: 20000,
          headers: { 'Content-Type': 'application/json', 'Idempotency-Key': pendingRequest.current.id },
          body: JSON.stringify(payload),
        });
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.message || '재료를 저장하지 못했어요.');
      }
      finishRegistration(existingId ? `${name} 수량을 ${count}${unit} 더했어요.` : `${name}을(를) 보관함에 추가했어요.`);
    } catch (error) {
      Alert.alert('저장하지 못했어요', error.message || '다시 시도해 주세요.');
    } finally {
      setSaving(false);
    }
  };

  const handleRegister = async () => {
    if (!name.trim()) {
      Alert.alert('알림', '제품 이름을 입력해주세요.');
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

    try {
      setSaving(true);
      const response = await authenticatedFetch(`${API_BASE_URL}/api/ingredient/list`);
      if (!response.ok) throw new Error('냉장고 목록을 불러오지 못했어요.');
      const rows = await response.json();
      const normalized = value => String(value || '').replace(/\s/g, '').toLowerCase();
      const duplicate = rows.find(item =>
        (productData?.barcode && item.barcode === productData.barcode
          || normalized(item.name) === normalized(name))
        && (item.unit || '개') === unit
        && (item.storageLocation || 'FRIDGE') === storageLocation
        && (item.expirationDate || '') === expirationDate);
      if (duplicate) {
        Alert.alert('이미 등록된 재료예요', '같은 재료와 소비기한이 있어요. 수량을 합칠까요?', [
          { text: '취소', style: 'cancel' },
          { text: '별도 저장', onPress: () => saveAction(count) },
          { text: '수량 합치기', onPress: () => saveAction(count, duplicate.id) },
        ]);
      } else {
        await saveAction(count);
      }
    } catch (error) {
      Alert.alert('재료를 확인하지 못했어요', error.message || '다시 시도해 주세요.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>보관함에 재료 추가</Text>
      <Text style={styles.hint}>상품 정보를 확인하고 저장해 주세요. 모르는 항목은 비워둘 수 있어요.</Text>
      {image && <Image source={{ uri: image }} style={styles.image} />}

      <Text style={styles.label}>제품명</Text>
      <TextInput
        style={styles.input}
        value={name}
        onChangeText={(text) => { setName(text); setCategory(suggestCategory(text)); }}
        placeholder="제품명을 입력하세요"
      />

      <Text style={styles.label}>브랜드</Text>
      <TextInput style={styles.input} value={brand} onChangeText={setBrand} placeholder="브랜드를 입력하세요" />

      <Text style={styles.label}>카테고리 (자동 추천됨, 수정 가능)</Text>
      <View style={styles.pickerWrapper}>
        <Picker
          selectedValue={category}
          onValueChange={(itemValue) => setCategory(itemValue)}
          style={styles.pickerText}
          dropdownIconColor="black"
        >
          {categories.map((cat) => <Picker.Item key={cat} label={cat} value={cat} />)}
        </Picker>
      </View>

      <Text style={styles.label}>보관 장소</Text>
      <View style={styles.pickerWrapper}><Picker selectedValue={storageLocation} onValueChange={setStorageLocation}>
        <Picker.Item label="냉장고" value="FRIDGE" /><Picker.Item label="상온 보관" value="PANTRY" />
      </Picker></View>

      <Text style={styles.label}>소비기한</Text>
      <TextInput
        style={styles.input}
        value={expirationDate}
        onChangeText={(text) => setExpirationDate(formatDateInput(text))}
        placeholder="YYYY-MM-DD 형식으로 입력"
      />

      <Text style={styles.label}>수량</Text>
      <TextInput style={styles.input} value={quantity} onChangeText={setQuantity} keyboardType="number-pad" placeholder="1" />
      <Text style={styles.label}>단위</Text>
      <View style={styles.pickerWrapper}><Picker selectedValue={unit} onValueChange={setUnit}>
        {['개', '팩', '봉', '병', '통', 'g', 'ml'].map(value => <Picker.Item key={value} label={value} value={value} />)}
      </Picker></View>

      <Text style={styles.label}>메모</Text>
      <TextInput
        style={[styles.input, styles.multilineInput]}
        value={note}
        onChangeText={setNote}
        placeholder="메모를 입력하세요"
        multiline
      />

      <TouchableOpacity style={[styles.button, saving && styles.disabled]} onPress={handleRegister} disabled={saving}>
        <Text style={styles.buttonText}>{saving ? '저장하는 중...' : '보관함에 등록하기'}</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.button, styles.backButton]}
        onPress={() => navigation.goBack()}
      >
        <Text style={styles.buttonText}>뒤로가기</Text>
      </TouchableOpacity>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flexGrow: 1, alignItems: 'center', padding: 20, backgroundColor: '#F7F7F2' },
  title: { fontSize: 22, fontWeight: 'bold', color: '#202923', alignSelf: 'flex-start' },
  hint: { color: '#7C857F', fontSize: 12, alignSelf: 'flex-start', marginTop: 5, marginBottom: 20 },
  image: { width: 150, height: 150, borderRadius: 10, marginBottom: 20 },
  label: { alignSelf: 'flex-start', fontSize: 13, fontWeight: '700', color: '#536253', marginBottom: 7 },
  input: { width: '100%', borderWidth: 1, borderColor: '#E7E9E2', borderRadius: 12, padding: 12, marginBottom: 16, backgroundColor: '#FFFFFF', color: '#202923' },
  pickerWrapper: { width: '100%', borderWidth: 1, borderColor: '#E7E9E2', borderRadius: 12, marginBottom: 16, backgroundColor: '#FFFFFF' },
  pickerText: { color: '#202923' },
  multilineInput: { height: 80 },
  backButton: { backgroundColor: '#555' },
  button: { backgroundColor: '#315B43', padding: 14, borderRadius: 13, marginTop: 10, width: '100%', alignItems: 'center' },
  disabled: { opacity: 0.55 },
  buttonText: { color: 'white', fontWeight: 'bold' },
});

export default IngredientRegister;
