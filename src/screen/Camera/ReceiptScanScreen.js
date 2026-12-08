import { authenticatedFetch } from '../../authenticatedFetch';
import React, { useState } from 'react';
import { ActivityIndicator, Alert, Image, Linking, Modal, PermissionsAndroid, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { launchCamera, launchImageLibrary } from 'react-native-image-picker';
import TextRecognition, { TextRecognitionScript } from '@react-native-ml-kit/text-recognition';
import { SafeAreaView } from 'react-native-safe-area-context';
import { API_BASE_URL } from '../../config';
import { normalizeIngredient } from '../../utils/recipeIngredients';
import { effectiveUnit, isPackageUnit, packageFields } from '../../utils/packageQuantity';

const COLD_CATEGORIES = [
  { category: '조미료', words: ['식용유', '소금', '설탕', '간장', '고추장', '된장', '식초', '후추', '올리브유'] },
  { category: '곡류', words: ['쌀', '밀가루', '파스타면', '라면', '시리얼', '오트밀', '빵'] },
  { category: '유제품', words: ['우유', '치즈', '요거트', '요구르트', '버터', '생크림', '휘핑크림', '크림치즈'] },
  { category: '달걀·난류', words: ['계란', '달걀', '메추리알'] },
  { category: '육류', words: ['소고기', '한우', '돼지고기', '삼겹살', '목살', '닭고기', '닭가슴살', '오리고기', '햄', '소시지', '베이컨'] },
  { category: '수산물', words: ['생선', '고등어', '연어', '오징어', '새우', '굴', '조개', '문어', '참치회', '회'] },
  { category: '과일', words: ['딸기', '블루베리', '포도', '사과', '배', '귤', '오렌지', '복숭아', '자두', '키위', '레몬', '수박', '체리', '망고'] },
  { category: '채소', words: ['상추', '깻잎', '배추', '양배추', '양상추', '샐러드', '시금치', '브로콜리', '당근', '오이', '파프리카', '버섯', '콩나물', '숙주', '대파', '쪽파', '양파', '마늘', '고추', '애호박', '무'] },
  { category: '냉동식품', words: ['냉동', '아이스크림', '만두', '냉동밥'] },
  { category: '음료', words: ['주스', '쥬스', '요구르트음료', '커피음료', '캔커피', '라떼', '탄산음료', '탄산수', '콜라', '생수'] },
  { category: '기타', words: ['두부', '순두부', '김치', '반찬', '미역'] },
];

const EXCLUDED = ['합계', '총액', '부가세', '과세', '면세', '카드', '승인', '결제', '거스름돈', '적립', '포인트', '영수증', '판매자', '사업자', '전화번호', '주소', '할인', '쿠폰', '봉투', '종량제', '세제', '샴푸', '린스', '휴지', '건전지', '수세미', '물티슈', '마스크', '상품권'];

const cleanReceiptLine = (raw) => raw
  .replace(/^[\s※*#•·-]+/, '')
  .replace(/^\d{1,2}[.)]\s*/, '')
  .replace(/(?:₩|￦)?\s*\d{1,3}(?:,\d{3})+\s*원?\s*$/, '')
  .replace(/\s+\d{3,}\s*원?\s*$/, '')
  .replace(/\s+/g, ' ')
  .trim();

const classifyLine = (rawLine) => {
  const compact = rawLine.replace(/\s/g, '').toLowerCase();
  if (!compact || EXCLUDED.some(word => compact.includes(word))) return null;
  const category = COLD_CATEGORIES.find(group => group.words.some(word => compact.includes(word)))?.category;
  if (!category) return null;

  let quantity = 1;
  const quantityMatch = compact.match(/(?:x|×|수량)(\d{1,2})/i) || compact.match(/(\d{1,2})(개|팩|봉|병|통)(?!입)/);
  if (quantityMatch) quantity = Math.max(1, Math.min(99, Number(quantityMatch[1])));
  let unit = quantityMatch?.[2] || '개';
  const metricMatch = !quantityMatch && compact.match(/(\d+(?:\.\d+)?)(kg|g|ml|l)(?![a-z])/i);
  if (metricMatch) {
    const amount = Number(metricMatch[1]) * (['kg', 'l'].includes(metricMatch[2].toLowerCase()) ? 1000 : 1);
    if (Number.isInteger(amount) && amount >= 1 && amount <= 100000) {
      quantity = amount;
      unit = /ml|l/i.test(metricMatch[2]) ? 'ml' : 'g';
    }
  }

  let name = cleanReceiptLine(rawLine)
    .replace(/(?:x|×|수량)\s*\d{1,2}/gi, '')
    .replace(/\d{1,2}\s?(?:개|팩|봉|병|통)(?!입)/gi, '')
    .replace(/\b\d+(?:\.\d+)?\s?(?:ml|l|g|kg|ea|입)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!name || /^[\d,₩￦.\s]+$/.test(name)) return null;

  return { name, category, quantity, unit, storageLocation: ['조미료', '곡류'].includes(category) ? 'PANTRY' : 'FRIDGE' };
};

const parseReceipt = (text) => {
  const items = new Map();
  let excludedCount = 0;
  text.split(/\r?\n/).forEach((line) => {
    const item = classifyLine(line);
    if (!item) {
      if (line.trim()) excludedCount += 1;
      return;
    }
    const key = item.name.replace(/\s/g, '').toLowerCase() + ':' + item.unit;
    const existing = items.get(key);
    if (existing) existing.quantity = Math.min(['g', 'ml'].includes(item.unit) ? 100000 : 99, existing.quantity + item.quantity);
    else items.set(key, { ...item, selected: true });
  });
  return { items: [...items.values()], excludedCount };
};

export default function ReceiptScanScreen({ navigation, route }) {
  const [imageUri, setImageUri] = useState(null);
  const [items, setItems] = useState([]);
  const [excludedCount, setExcludedCount] = useState(0);
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [requestId, setRequestId] = useState('');
  const [selector, setSelector] = useState(null);
  const [shoppingRows, setShoppingRows] = useState([]);
  const [linkingIndex, setLinkingIndex] = useState(null);
  const [imageExpanded, setImageExpanded] = useState(false);

  const recognizeReceipt = async (uri) => {
    setScanning(true);
    setImageUri(uri);
    setItems([]);
    setShoppingRows([]);
    setRequestId(Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 12));
    try {
      const result = await TextRecognition.recognize(uri, TextRecognitionScript.KOREAN);
      const parsed = parseReceipt(result.text || '');
      setItems(parsed.items);
      setExcludedCount(parsed.excludedCount);
      try {
        const listResponse = await authenticatedFetch(`${API_BASE_URL}/api/shopping-list`);
        if (listResponse.ok) {
          const list = await listResponse.json();
          setShoppingRows(list.filter(row => !row.completedAt && !row.fridgeIngredientId));
        }
      } catch { setShoppingRows([]); }
      if (!parsed.items.length) Alert.alert('식품을 찾지 못했어요', '영수증을 밝고 평평한 곳에 놓고 다시 촬영해 주세요.');
    } catch (error) {
      console.log('영수증 OCR 실패:', error?.message || error);
      Alert.alert('영수증을 읽지 못했어요', '글자가 선명하게 보이도록 다시 촬영하거나 사진을 선택해 주세요.');
    } finally {
      setScanning(false);
    }
  };

  const openCamera = async () => {
    try {
      if (Platform.OS === 'android') {
        const permission = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA, {
          title: '카메라 권한',
          message: '영수증을 촬영하려면 카메라 접근을 허용해 주세요.',
          buttonNegative: '취소',
          buttonPositive: '허용',
        });
        if (permission !== PermissionsAndroid.RESULTS.GRANTED) {
          Alert.alert('카메라 권한이 필요해요', '권한을 허용하면 영수증을 바로 촬영할 수 있어요.', [
            { text: '사진에서 선택', onPress: openGallery },
            { text: '설정 열기', onPress: () => Linking.openSettings() },
            { text: '취소', style: 'cancel' },
          ]);
          return;
        }
      }
      const result = await launchCamera({ mediaType: 'photo', cameraType: 'back', saveToPhotos: false, includeBase64: false, quality: 0.95, maxWidth: 2400 });
      if (result.didCancel) return;
      if (result.errorCode) return Alert.alert('카메라를 열 수 없어요', result.errorMessage || '카메라 권한을 확인해 주세요.');
      const uri = result.assets?.[0]?.uri;
      if (uri) recognizeReceipt(uri);
    } catch (error) {
      console.log('영수증 카메라 실행 실패:', error?.message || error);
      Alert.alert('카메라를 열 수 없어요', '권한을 확인하거나 사진에서 영수증을 선택해 주세요.', [
        { text: '사진에서 선택', onPress: openGallery },
        { text: '확인', style: 'cancel' },
      ]);
    }
  };

  const openGallery = async () => {
    const result = await launchImageLibrary({ mediaType: 'photo', selectionLimit: 1, includeBase64: false });
    if (result.didCancel) return;
    if (result.errorCode) return Alert.alert('사진을 열 수 없어요', result.errorMessage || '사진 접근 권한을 확인해 주세요.');
    const uri = result.assets?.[0]?.uri;
    if (uri) recognizeReceipt(uri);
  };

  const updateItem = (index, patch) => setItems(current => current.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item));

  const chooseCategory = (index) => setSelector({ kind: 'category', index });

  const chooseUnit = (index) => setSelector({ kind: 'unit', index });

  const selectOption = (value) => {
    if (!selector) return;
    const { index, kind } = selector;
    if (kind === 'category') {
      updateItem(index, { category: value, storageLocation: ['조미료', '곡류'].includes(value) ? 'PANTRY' : items[index]?.storageLocation });
    } else {
      const maximum = value === 'g' || value === 'ml' ? 100000 : 99;
      updateItem(index, { unit: value, quantity: Math.min(maximum, items[index]?.quantity || 1), contentAmount: '', contentUnit: ['병', '통'].includes(value) ? 'ml' : 'g', shoppingItemId: null });
    }
    setSelector(null);
  };

  const selectorOptions = selector?.kind === 'category'
    ? ['채소', '과일', '유제품', '달걀·난류', '육류', '수산물', '곡류', '냉동식품', '음료', '조미료', '기타']
    : ['개', '팩', '봉', '병', '통', 'g', 'ml'];

  const addMissedItem = () => setItems(current => [
    ...current, { name: '', category: '기타', quantity: 1, unit: '개', storageLocation: 'FRIDGE', selected: true },
  ]);

  const saveItems = async (confirmedMismatch = false) => {
    if (items.some(item => item.selected && !item.name.trim())) {
      return Alert.alert('식품 이름을 입력해 주세요', '직접 추가한 항목의 이름을 확인해 주세요.');
    }
    const selected = items.filter(item => item.selected && item.name.trim());
    if (!selected.length) return Alert.alert('재료를 선택해 주세요', '냉장고에 추가할 식품을 하나 이상 골라주세요.');
    if (selected.length > 100) return Alert.alert('한 번에 100개까지 추가할 수 있어요', '냉장고에 넣을 항목을 100개 이하로 선택해 주세요.');
    try { selected.forEach(item => packageFields(item, item.quantity)); }
    catch (error) { return Alert.alert('내용량을 확인해 주세요', error.message); }

    const mismatches = selected.flatMap(item => shoppingRows
      .filter(row => !item.shoppingItemId && normalizeIngredient(row.name) === normalizeIngredient(item.name)
        && row.unit !== effectiveUnit(item))
      .map(row => `${item.name} ${item.quantity}${item.unit} ↔ 장보기 ${row.quantity}${row.unit}`));
    if (mismatches.length && !confirmedMismatch) {
      return Alert.alert('장보기 단위가 달라요',
        `${mismatches.slice(0, 3).join('\n')}\n\n환산할 수 없어 장보기 항목은 그대로 남습니다. 재료만 등록할까요?`, [
          { text: '돌아가서 확인', style: 'cancel' },
          { text: '재료만 등록', onPress: () => saveItems(true) },
        ]);
    }

    setSaving(true);
    try {
      const requestedUserID = route.params?.userID;
      const userID = (!requestedUserID || requestedUserID === '정보 없음')
        ? await AsyncStorage.getItem('userID')
        : requestedUserID;
      if (!userID) throw new Error('로그인이 필요합니다.');
      const response = await authenticatedFetch(`${API_BASE_URL}/api/ingredient/receipt-batch`, {
        method: 'POST',
        timeoutMs: 20000,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId, items: selected.map(item => ({ name: item.name.trim(), category: item.category,
          quantity: item.quantity, unit: item.unit || '개', storageLocation: item.storageLocation || 'FRIDGE',
          shoppingItemId: item.shoppingItemId || null, ...packageFields(item, item.quantity) })) }),
      });
      const result = await response.json();
      if (!response.ok) {
        const error = new Error(result.message || '재료를 냉장고에 추가하지 못했습니다.');
        error.status = response.status;
        throw error;
      }
      const linkedCount = selected.filter(item => item.shoppingItemId).length;
      const linkedMessage = linkedCount ? ` 장보기 항목 ${linkedCount}개를 정리했어요.` : ' 장보기 항목은 변경하지 않았어요.';
      Alert.alert('재료를 등록했어요', `${result.savedCount}개 재료를 보관함에 등록했어요.${linkedMessage}`, [
        { text: '확인', onPress: () => navigation.goBack() },
      ]);
    } catch (error) {
      if (error?.status === 409) {
        Alert.alert('냉장고 목록을 확인해 주세요', error.message, [
          { text: '냉장고로 이동', onPress: () => navigation.goBack() },
        ]);
        return;
      }
      if (error?.name === 'AbortError') {
        Alert.alert('저장 결과를 확인할 수 없어요', '같은 내용으로 다시 시도하면 중복 등록되지 않습니다. 후보를 수정했다면 먼저 냉장고 목록을 확인해 주세요.');
        return;
      }
      Alert.alert('등록에 실패했어요', error?.message || '연결 상태를 확인한 뒤 다시 시도해 주세요.');
    } finally {
      setSaving(false);
    }
  };

  const selectedCount = items.filter(item => item.selected).length;

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity accessibilityLabel="뒤로 가기" onPress={() => navigation.goBack()} style={styles.headerButton}><Ionicons name="arrow-back" size={21} color="#202923" /></TouchableOpacity>
        <View style={styles.headerCopy}><Text style={styles.eyebrow}>SCANCOOK FRIDGE</Text><Text style={styles.heading}>영수증 스캔</Text></View>
        <View style={styles.headerButton}><Ionicons name="receipt-outline" size={20} color="#315B43" /></View>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.intro}><View style={styles.introIcon}><Ionicons name="scan-outline" size={24} color="#315B43" /></View><Text style={styles.introTitle}>장 본 식품을 한 번에 담아요</Text><Text style={styles.introCopy}>영수증의 식품을 확인해 냉장고 또는 상온 보관함에 추가합니다.</Text></View>

        {!imageUri ? (
          <View style={styles.captureCard}>
            <View style={styles.receiptIllustration}><Ionicons name="receipt-outline" size={42} color="#829483" /><View style={styles.receiptLine} /><View style={styles.receiptLineShort} /><View style={styles.receiptLine} /></View>
            <Text style={styles.captureTitle}>영수증을 준비해 주세요</Text>
            <Text style={styles.captureCopy}>영수증 전체가 보이도록 밝은 곳에서 촬영해 주세요.</Text>
            <TouchableOpacity style={styles.primaryButton} onPress={openCamera}><Ionicons name="camera-outline" size={18} color="#FFFFFF" /><Text style={styles.primaryButtonText}>영수증 촬영하기</Text></TouchableOpacity>
            <TouchableOpacity style={styles.secondaryButton} onPress={openGallery}><Ionicons name="images-outline" size={17} color="#315B43" /><Text style={styles.secondaryButtonText}>사진에서 선택</Text></TouchableOpacity>
          </View>
        ) : (
          <>
            <View style={styles.previewWrap}><Image source={{ uri: imageUri }} style={styles.preview} resizeMode="contain" />{scanning && <View style={styles.scanningOverlay}><ActivityIndicator size="large" color="#FFFFFF" /><Text style={styles.scanningText}>영수증을 읽고 있어요</Text></View>}</View>
            <TouchableOpacity style={styles.retakeButton} onPress={openCamera} disabled={scanning}><Ionicons name="camera-reverse-outline" size={16} color="#315B43" /><Text style={styles.retakeText}>다시 촬영</Text></TouchableOpacity>

            {!scanning && items.length > 0 && <>
              <View style={styles.resultHeader}><View><Text style={styles.sectionTitle}>등록할 식품</Text><Text style={styles.sectionCopy}>원본 영수증과 후보를 비교해 빠진 식품을 추가하세요.</Text></View><Text style={styles.resultCount}>{selectedCount}개 선택</Text></View>
              <View style={styles.reviewRow}><TouchableOpacity onPress={() => setImageExpanded(true)} accessibilityLabel="원본 영수증 크게 보기"><Image source={{ uri: imageUri }} style={styles.reviewImage} resizeMode="cover" /><Text style={styles.reviewZoom}>원본 확대</Text></TouchableOpacity><View style={styles.reviewCopy}><Text style={styles.reviewTitle}>인식된 후보 {items.length}개</Text><Text style={styles.reviewNames} numberOfLines={6}>{items.map(item => item.name || '이름 입력').join(' · ')}</Text><Text style={styles.reviewDescription}>왼쪽 원본과 비교해 빠진 식품을 추가하세요. 식품으로 확인하기 어려운 {excludedCount}줄은 제외했어요.</Text></View></View>
              <TouchableOpacity style={styles.addMissedPrimary} onPress={addMissedItem}><Ionicons name="add-circle-outline" size={20} color="#FFFFFF" /><Text style={styles.addMissedPrimaryText}>빠진 식품 직접 추가</Text></TouchableOpacity>
              {items.map((item, index) => (
                <View key={`${item.name}-${index}`} style={[styles.itemCard, !item.selected && styles.itemCardUnselected]}>
                  <TouchableOpacity accessibilityLabel={`${item.name} 선택`} style={styles.checkbox} onPress={() => updateItem(index, { selected: !item.selected })}><Ionicons name={item.selected ? 'checkmark-circle' : 'ellipse-outline'} size={23} color={item.selected ? '#315B43' : '#AAB3AA'} /></TouchableOpacity>
                  <View style={styles.itemFields}>
                    <TextInput value={item.name} onChangeText={name => updateItem(index, { name, shoppingItemId: null })} style={styles.nameInput} placeholder="식품 이름" maxLength={80} />
                    <View style={styles.itemMeta}><TouchableOpacity style={styles.categoryTag} onPress={() => chooseCategory(index)}><Text style={styles.categoryTagText}>{item.category} · 수정</Text></TouchableOpacity><View style={styles.quantity}><TouchableOpacity style={styles.quantityButton} onPress={() => updateItem(index, { quantity: Math.max(1, item.quantity - 1) })}><Ionicons name="remove" size={14} color="#315B43" /></TouchableOpacity><TouchableOpacity onPress={() => chooseUnit(index)}><Text style={styles.quantityText}>{item.quantity}{item.unit || '개'} ▾</Text></TouchableOpacity><TouchableOpacity style={styles.quantityButton} onPress={() => updateItem(index, { quantity: Math.min(item.unit === 'g' || item.unit === 'ml' ? 100000 : 99, item.quantity + 1) })}><Ionicons name="add" size={14} color="#315B43" /></TouchableOpacity></View></View>
                    {isPackageUnit(item.unit) && <View><Text style={styles.sectionCopy}>포장지 확인 · 한 {item.unit}당 내용량 (선택)</Text><View style={styles.packageRow}><TextInput value={String(item.contentAmount || '')} onChangeText={contentAmount => updateItem(index, { contentAmount, contentUnit: item.contentUnit || (['병', '통'].includes(item.unit) ? 'ml' : 'g'), shoppingItemId: null })} keyboardType="number-pad" placeholder="예: 500" style={styles.packageInput} /><TouchableOpacity onPress={() => updateItem(index, { contentUnit: 'g', shoppingItemId: null })}><Text style={styles.sectionCopy}>{item.contentUnit === 'g' ? '● ' : ''}g</Text></TouchableOpacity><TouchableOpacity onPress={() => updateItem(index, { contentUnit: 'ml', shoppingItemId: null })}><Text style={styles.sectionCopy}>{item.contentUnit === 'ml' ? '● ' : ''}ml</Text></TouchableOpacity></View>{!!item.contentAmount && <Text style={styles.sectionCopy}>{item.quantity}{item.unit} = {Number(item.contentAmount) * item.quantity}{item.contentUnit || 'g'} · 확인 후 저장</Text>}</View>}
                    <TouchableOpacity onPress={() => updateItem(index, { storageLocation: item.storageLocation === 'PANTRY' ? 'FRIDGE' : 'PANTRY' })}><Text style={styles.sectionCopy}>보관: {item.storageLocation === 'PANTRY' ? '상온' : '냉장고'} · 변경</Text></TouchableOpacity>
                    {!!shoppingRows.length && <TouchableOpacity onPress={() => setLinkingIndex(index)}><Text style={styles.sectionCopy}>장보기 연결: {shoppingRows.find(row => row.id === item.shoppingItemId)?.name || '선택 안 함'} · 변경</Text></TouchableOpacity>}
                    {shoppingRows.some(row => normalizeIngredient(row.name) === normalizeIngredient(item.name) && row.unit !== effectiveUnit(item)) && !item.shoppingItemId
                      && <Text style={styles.mismatchText}>같은 이름의 장보기 항목과 단위가 달라요. 목록은 유지됩니다.</Text>}
                  </View>
                </View>
              ))}
              <View style={styles.notice}><Ionicons name="information-circle-outline" size={17} color="#9A682A" /><Text style={styles.noticeText}>영수증에는 소비기한이 없어 날짜는 비워둡니다. 포장지에서 확인 후 냉장고에서 수정할 수 있어요.</Text></View>
            </>}

            {!scanning && items.length === 0 && <View style={styles.noItems}><Ionicons name="search-outline" size={23} color="#829483" /><Text style={styles.noItemsTitle}>식품을 찾지 못했어요</Text><Text style={styles.noItemsCopy}>영수증을 다시 찍거나 식품을 직접 추가해 주세요.</Text><TouchableOpacity onPress={openGallery}><Text style={styles.secondaryButtonText}>다른 사진 선택</Text></TouchableOpacity><TouchableOpacity style={styles.addMissedButton} onPress={addMissedItem}><Ionicons name="add-circle-outline" size={17} color="#315B43" /><Text style={styles.secondaryButtonText}>식품 직접 추가</Text></TouchableOpacity></View>}
          </>
        )}
      </ScrollView>

      {imageUri && <Modal visible={imageExpanded} transparent animationType="fade" onRequestClose={() => setImageExpanded(false)}>
        <View style={styles.imageModal}><TouchableOpacity onPress={() => setImageExpanded(false)} accessibilityLabel="원본 영수증 닫기" style={styles.imageClose}><Ionicons name="close" size={25} color="#FFFFFF" /></TouchableOpacity><Image source={{ uri: imageUri }} style={styles.fullImage} resizeMode="contain" /></View>
      </Modal>}

      {imageUri && items.length > 0 && <View style={styles.footer}><TouchableOpacity disabled={!selectedCount || saving || scanning} onPress={() => saveItems()} style={[styles.saveButton, (!selectedCount || saving || scanning) && styles.saveDisabled]}>{saving ? <ActivityIndicator color="#FFFFFF" /> : <><Ionicons name="cube-outline" size={18} color="#FFFFFF" /><Text style={styles.saveButtonText}>선택한 {selectedCount}개 보관함에 추가</Text></>}</TouchableOpacity></View>}

      <Modal
        visible={Boolean(selector)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelector(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setSelector(null)} accessibilityLabel="선택 닫기" />
          <View style={styles.selectorSheet}>
            <View style={styles.selectorHeader}>
              <View>
                <Text style={styles.selectorTitle}>{selector?.kind === 'category' ? '보관 분류' : '수량 단위'}</Text>
                <Text style={styles.selectorSubtitle}>{selector?.kind === 'category' ? '식품에 맞는 분류를 선택해 주세요.' : '포장에 표시된 단위를 선택해 주세요.'}</Text>
              </View>
              <TouchableOpacity onPress={() => setSelector(null)} style={styles.selectorClose} accessibilityLabel="선택 닫기">
                <Ionicons name="close" size={20} color="#536253" />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.selectorList} keyboardShouldPersistTaps="handled">
              {selectorOptions.map(option => (
                <TouchableOpacity
                  key={option}
                  style={styles.selectorOption}
                  onPress={() => selectOption(option)}
                  accessibilityRole="button"
                  accessibilityState={{
                    selected: (selector?.kind === 'category' && items[selector.index]?.category === option)
                      || (selector?.kind === 'unit' && items[selector.index]?.unit === option),
                  }}
                >
                  <Text style={styles.selectorOptionText}>{option}</Text>
                  {((selector?.kind === 'category' && items[selector.index]?.category === option)
                    || (selector?.kind === 'unit' && items[selector.index]?.unit === option))
                    ? <Ionicons name="checkmark-circle" size={20} color="#315B43" />
                    : <View style={styles.selectorCheckPlaceholder} />}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
      <Modal visible={linkingIndex !== null} transparent animationType="slide" onRequestClose={() => setLinkingIndex(null)}>
        <View style={styles.modalBackdrop}><View style={styles.selectorSheet}>
          <View style={styles.selectorHeader}><View><Text style={styles.selectorTitle}>장보기 항목 연결</Text><Text style={styles.selectorSubtitle}>같은 물건인지 확인하고 선택해 주세요. 다른 제품이면 선택하지 않아도 돼요.</Text></View>
            <TouchableOpacity onPress={() => setLinkingIndex(null)}><Ionicons name="close" size={20} color="#536253" /></TouchableOpacity></View>
          <ScrollView style={styles.selectorList}>
            <TouchableOpacity style={styles.selectorOption} onPress={() => { updateItem(linkingIndex, { shoppingItemId: null }); setLinkingIndex(null); }}><Text style={styles.selectorOptionText}>연결하지 않기</Text></TouchableOpacity>
            {shoppingRows.filter(row => row.unit === effectiveUnit(items[linkingIndex] || {})).slice(0, 50).map(row => <TouchableOpacity key={row.id} style={styles.selectorOption}
              onPress={() => { setItems(current => current.map((entry, index) => index === linkingIndex ? { ...entry, shoppingItemId: row.id } : entry.shoppingItemId === row.id ? { ...entry, shoppingItemId: null } : entry)); setLinkingIndex(null); }}>
              <Text style={styles.selectorOptionText}>{row.name} · {row.quantity}{row.unit}{row.purchased ? ' · 구매 체크됨' : ''}</Text>
            </TouchableOpacity>)}
            {shoppingRows.filter(row => normalizeIngredient(row.name) === normalizeIngredient(items[linkingIndex]?.name)
              && row.unit !== effectiveUnit(items[linkingIndex] || {})).map(row => <View key={`mismatch-${row.id}`} style={styles.selectorOption}>
              <Text style={styles.mismatchText}>{row.name} · {row.quantity}{row.unit} — 단위가 달라 연결할 수 없어요</Text>
            </View>)}
          </ScrollView>
        </View></View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F6F7F2' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12 },
  headerButton: { width: 42, height: 42, borderRadius: 15, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E7E9E2', alignItems: 'center', justifyContent: 'center' },
  headerCopy: { flex: 1, paddingLeft: 12 },
  eyebrow: { color: '#718273', fontSize: 9, fontWeight: '800', letterSpacing: 1.3 },
  heading: { color: '#202923', fontSize: 21, fontWeight: '800', marginTop: 2 },
  content: { paddingHorizontal: 20, paddingBottom: 26 },
  intro: { padding: 18, borderRadius: 20, backgroundColor: '#315B43', alignItems: 'center', marginBottom: 14 },
  introIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: '#F3F0E6', alignItems: 'center', justifyContent: 'center' },
  introTitle: { color: '#FFFFFF', fontSize: 17, fontWeight: '800', marginTop: 11 },
  introCopy: { color: '#D9E5D9', fontSize: 11, lineHeight: 17, textAlign: 'center', marginTop: 5 },
  captureCard: { alignItems: 'center', padding: 23, borderRadius: 20, borderWidth: 1, borderColor: '#E7E9E2', backgroundColor: '#FFFFFF' },
  receiptIllustration: { width: 96, height: 108, borderRadius: 12, backgroundColor: '#EFF3EC', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 12, marginBottom: 15 },
  receiptLine: { width: 52, height: 3, borderRadius: 2, backgroundColor: '#C8D2C7' },
  receiptLineShort: { width: 35, height: 3, borderRadius: 2, backgroundColor: '#C8D2C7' },
  captureTitle: { color: '#202923', fontSize: 16, fontWeight: '800' },
  captureCopy: { color: '#7C857F', fontSize: 11, lineHeight: 17, textAlign: 'center', marginTop: 6, marginBottom: 16 },
  primaryButton: { width: '100%', height: 48, borderRadius: 14, backgroundColor: '#315B43', flexDirection: 'row', gap: 7, alignItems: 'center', justifyContent: 'center' },
  primaryButtonText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  secondaryButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 13 },
  secondaryButtonText: { color: '#315B43', fontSize: 12, fontWeight: '700' },
  addMissedButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 12 },
  previewWrap: { height: 230, borderRadius: 17, overflow: 'hidden', backgroundColor: '#E7E9E2', alignItems: 'center', justifyContent: 'center' },
  preview: { width: '100%', height: '100%' },
  scanningOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(27,45,33,0.65)', alignItems: 'center', justifyContent: 'center' },
  scanningText: { marginTop: 10, color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  retakeButton: { flexDirection: 'row', alignSelf: 'flex-end', alignItems: 'center', gap: 5, paddingVertical: 10 },
  retakeText: { color: '#315B43', fontSize: 11, fontWeight: '700' },
  resultHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6, marginBottom: 11 },
  sectionTitle: { color: '#202923', fontSize: 16, fontWeight: '800' },
  sectionCopy: { color: '#7C857F', fontSize: 10, marginTop: 4 },
  resultCount: { color: '#315B43', fontSize: 11, fontWeight: '800' },
  reviewRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 14, backgroundColor: '#FFFFFF', marginBottom: 10, borderWidth: 1, borderColor: '#DDE7DA' },
  reviewImage: { width: 90, height: 120, borderRadius: 8, backgroundColor: '#EFF3EC' },
  reviewZoom: { color: '#315B43', fontSize: 10, fontWeight: '700', textAlign: 'center', marginTop: 4 },
  reviewCopy: { flex: 1 },
  reviewTitle: { color: '#202923', fontSize: 12, fontWeight: '800' },
  reviewNames: { color: '#315B43', fontSize: 11, lineHeight: 17, fontWeight: '700', marginTop: 5 },
  reviewDescription: { color: '#657368', fontSize: 10, lineHeight: 15, marginTop: 5 },
  imageModal: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', justifyContent: 'center' },
  imageClose: { position: 'absolute', top: 45, right: 18, zIndex: 1, padding: 10 },
  fullImage: { width: '100%', height: '82%' },
  addMissedPrimary: { height: 44, borderRadius: 12, backgroundColor: '#315B43', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, marginBottom: 12 },
  addMissedPrimaryText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  mismatchText: { color: '#A26922', fontSize: 10, lineHeight: 15, marginTop: 5 },
  itemCard: { flexDirection: 'row', alignItems: 'center', padding: 11, borderRadius: 16, borderWidth: 1, borderColor: '#DDE7DA', backgroundColor: '#FFFFFF', marginBottom: 8 },
  itemCardUnselected: { opacity: 0.55 },
  checkbox: { width: 34, alignItems: 'center', justifyContent: 'center' },
  itemFields: { flex: 1, marginLeft: 7 },
  packageRow: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 5 },
  packageInput: { width: 95, height: 37, borderWidth: 1, borderColor: '#DDE7DA', borderRadius: 8, paddingHorizontal: 10, color: '#202923' },
  nameInput: { height: 35, padding: 0, color: '#202923', fontSize: 13, fontWeight: '700' },
  itemMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  categoryTag: { overflow: 'hidden', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, backgroundColor: '#E8EFE4' },
  categoryTagText: { color: '#315B43', fontSize: 10, fontWeight: '700' },
  quantity: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  quantityButton: { width: 25, height: 25, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EFF3EC' },
  quantityText: { minWidth: 29, textAlign: 'center', color: '#536253', fontSize: 11, fontWeight: '700' },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, padding: 11, borderRadius: 12, backgroundColor: '#FFF5E8', marginTop: 6 },
  noticeText: { flex: 1, color: '#8A652F', fontSize: 10, lineHeight: 15 },
  excludedText: { color: '#8A928A', fontSize: 10, textAlign: 'center', marginTop: 10 },
  noItems: { alignItems: 'center', padding: 25, borderRadius: 17, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E7E9E2' },
  noItemsTitle: { color: '#202923', fontSize: 14, fontWeight: '800', marginTop: 9 },
  noItemsCopy: { color: '#7C857F', fontSize: 11, textAlign: 'center', lineHeight: 17, marginTop: 5, marginBottom: 9 },
  footer: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 13, borderTopWidth: 1, borderTopColor: '#E7E9E2', backgroundColor: '#F6F7F2' },
  saveButton: { height: 49, borderRadius: 15, backgroundColor: '#315B43', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  saveDisabled: { opacity: 0.5 },
  saveButtonText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(22, 31, 24, 0.42)' },
  selectorSheet: { maxHeight: '78%', paddingHorizontal: 20, paddingTop: 18, paddingBottom: 22, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: '#F8F9F5' },
  selectorHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 13 },
  selectorTitle: { color: '#202923', fontSize: 18, fontWeight: '800' },
  selectorSubtitle: { color: '#7C857F', fontSize: 11, marginTop: 4 },
  selectorClose: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: '#E9EEE6' },
  selectorList: { flexGrow: 0 },
  selectorOption: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 13, borderBottomWidth: 1, borderBottomColor: '#E7E9E2', backgroundColor: '#FFFFFF' },
  selectorOptionText: { color: '#27332A', fontSize: 14, fontWeight: '600' },
  selectorCheckPlaceholder: { width: 20, height: 20 },
});

