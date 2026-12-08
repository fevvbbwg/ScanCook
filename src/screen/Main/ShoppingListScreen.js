import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator, Alert, Keyboard, Modal, ScrollView, StyleSheet, Text, TextInput,
  TouchableOpacity, View,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useFocusEffect } from '@react-navigation/native';
import { API_BASE_URL } from '../../config';
import { authenticatedFetch } from '../../authenticatedFetch';
import BottomNav from '../../components/BottomNav';
import { normalizeIngredient } from '../../utils/recipeIngredients';
import { isPackageUnit, packageFields } from '../../utils/packageQuantity';

const CATEGORIES = ['채소', '과일', '유제품', '달걀·난류', '육류', '수산물', '곡류', '냉동식품', '음료', '조미료', '기타'];
const UNITS = ['개', '팩', '봉', '병', '통', 'g', 'ml'];
const LOCATION_LABELS = { FRIDGE: '냉장고', PANTRY: '상온 보관', NONE: '구매만 기록' };
const suggestedStorage = item => ['조미료', '곡류', '음료'].includes(item.category)
  || /김가루|마른김|조미김|김자반|건조|통조림|캔$/.test(item.name) ? 'PANTRY' : 'FRIDGE';

const readError = async (response, fallback) => {
  const body = await response.json().catch(() => ({}));
  return body.message || fallback;
};

const ChoiceChips = ({ values, selected, onSelect, compact = false }) => (
  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
    {values.map(value => (
      <TouchableOpacity key={value} onPress={() => onSelect(value)}
        style={[compact ? styles.unitChip : styles.chip, selected === value && styles.chipActive]}>
        <Text style={[styles.chipText, selected === value && styles.chipTextActive]}>{LOCATION_LABELS[value] || value}</Text>
      </TouchableOpacity>
    ))}
  </ScrollView>
);

export default function ShoppingListScreen({ navigation, route }) {
  const userID = route?.params?.userID;
  const [items, setItems] = useState([]);
  const [plans, setPlans] = useState([]);
  const [trip, setTrip] = useState(null);
  const [showOlder, setShowOlder] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [newName, setNewName] = useState('');
  const [query, setQuery] = useState('');
  const [showCompleted, setShowCompleted] = useState(false);
  const [editor, setEditor] = useState(null);
  const [transferItem, setTransferItem] = useState(null);
  const [form, setForm] = useState({ name: '', category: '기타', quantity: '1', unit: '개', note: '' });
  const [expirationDate, setExpirationDate] = useState('');
  const [storageLocation, setStorageLocation] = useState('FRIDGE');
  const [contentAmount, setContentAmount] = useState('');
  const [contentUnit, setContentUnit] = useState('ml');
  const [purchaseItem, setPurchaseItem] = useState(null);
  const [purchaseName, setPurchaseName] = useState('');
  const [purchaseQuantity, setPurchaseQuantity] = useState('');
  const [bulkRows, setBulkRows] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [response, planResponse, tripResponse] = await Promise.all([
        authenticatedFetch(`${API_BASE_URL}/api/shopping-list`),
        authenticatedFetch(`${API_BASE_URL}/api/shopping-list/plans`),
        authenticatedFetch(`${API_BASE_URL}/api/shopping-list/trips/current`),
      ]);
      if (!response.ok || !planResponse.ok || !tripResponse.ok) throw new Error('장보기 목록을 불러오지 못했어요.');
      const [rows, planRows, currentTrip] = await Promise.all([response.json(), planResponse.json(), tripResponse.json()]);
      setItems(rows);
      setPlans(planRows);
      setTrip(currentTrip);
    } catch (error) {
      Alert.alert('불러오기 실패', error.message || '다시 시도해 주세요.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const replaceItem = updated => setItems(current => current.map(item => item.id === updated.id ? updated : item));
  const addManual = async () => {
    const name = newName.trim();
    if (!name) return Alert.alert('재료명을 입력해 주세요');
    setSaving(true);
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}/api/shopping-list`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }),
      });
      if (!response.ok) throw new Error(await readError(response, '재료를 추가하지 못했어요.'));
      const saved = await response.json();
      setItems(current => [saved, ...current.filter(item => item.id !== saved.id)]);
      setNewName('');
    } catch (error) {
      Alert.alert('추가 실패', error.message);
    } finally {
      setSaving(false);
    }
  };

  const toggle = async item => {
    if (!item.purchased && !item.quantityConfirmed) return Alert.alert('수량을 확인해 주세요', '항목을 수정해 실제 살 수량을 확인해 주세요.');
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}/api/shopping-list/${item.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ purchased: !item.purchased }),
      });
      if (!response.ok) throw new Error(await readError(response, '상태를 바꾸지 못했어요.'));
      replaceItem(await response.json());
    } catch (error) {
      Alert.alert('변경 실패', error.message);
    }
  };

  const toggleGroup = async rows => {
    if (rows.some(row => !row.quantityConfirmed)) return Alert.alert('수량을 확인해 주세요', '수량 확인이 필요한 항목을 먼저 수정해 주세요.');
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}/api/shopping-list/purchase-batch`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: rows.map(row => row.id), purchased: true }),
      });
      if (!response.ok) throw new Error(await readError(response, '구매 상태를 바꾸지 못했어요.'));
      const saved = await response.json();
      const byId = new Map(saved.map(row => [row.id, row]));
      setItems(current => current.map(row => byId.get(row.id) || row));
    } catch (error) { Alert.alert('변경 실패', error.message); }
  };

  const startPurchaseDetails = item => {
    if (!item.quantityConfirmed) return openEditor(item);
    setPurchaseItem(item);
    setPurchaseName(item.name);
    setPurchaseQuantity(String(item.quantity || 1));
  };

  const savePurchaseDetails = async () => {
    const amount = Number(purchaseQuantity);
    const maximum = ['g', 'ml'].includes(purchaseItem.unit) ? 100000 : 99;
    if (!purchaseName.trim() || !Number.isInteger(amount) || amount < 1 || amount > maximum) {
      return Alert.alert('구매 정보를 확인해 주세요', `이름과 1~${maximum} 사이의 수량을 입력해 주세요.`);
    }
    setSaving(true);
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}/api/shopping-list/${purchaseItem.id}/purchase-details`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actualName: purchaseName.trim(), actualQuantity: amount }),
      });
      if (!response.ok) throw new Error(await readError(response, '구매 정보를 저장하지 못했어요.'));
      setPurchaseItem(null);
      await load();
    } catch (error) { Alert.alert('저장 실패', error.message); }
    finally { setSaving(false); }
  };

  const openBulk = rows => setBulkRows(rows.slice(0, 50).map(row => ({ id: row.id, name: row.name,
    quantity: row.quantity, unit: row.unit, storageLocation: suggestedStorage(row), contentAmount: '',
    contentUnit: ['병', '통'].includes(row.unit) ? 'ml' : 'g' })));

  const saveBulk = async () => {
    setSaving(true);
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}/api/shopping-list/complete-batch`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: bulkRows.map(row => ({ id: row.id, storageLocation: row.storageLocation,
          quantity: Number(row.quantity), unit: row.unit,
          ...(row.contentAmount && row.storageLocation !== 'NONE' ? packageFields({ unit: row.unit,
            contentAmount: row.contentAmount, contentUnit: row.contentUnit }, Number(row.quantity)) : {}) })) }),
      });
      if (!response.ok) throw new Error(await readError(response, '구매한 재료를 정리하지 못했어요.'));
      setBulkRows(null);
      await load();
    } catch (error) { Alert.alert('정리 실패', error.message); }
    finally { setSaving(false); }
  };

  const cancelPlan = plan => Alert.alert('요리 계획을 취소할까요?', `${plan.recipeTitle} 때문에 추가한 살 재료를 정리합니다. 이미 구매한 재료는 유지돼요.`, [
    { text: '돌아가기', style: 'cancel' },
    { text: '계획 취소', style: 'destructive', onPress: async () => {
      try {
        const response = await authenticatedFetch(`${API_BASE_URL}/api/shopping-list/plans/${plan.id}`, { method: 'DELETE' });
        if (!response.ok) throw new Error(await readError(response, '요리 계획을 취소하지 못했어요.'));
        load();
      } catch (error) { Alert.alert('취소 실패', error.message); }
    } },
  ]);

  const finishPlan = plan => {
    if (plan.groupId) {
      navigation.navigate('RecipeDetail', { id: plan.recipeId, type: plan.recipeType,
        shoppingPlanId: plan.id, groupId: plan.groupId, plannedServings: plan.servings });
      return;
    }
    if (plan.variantId) {
      navigation.navigate('RecipeAdaptationScreen', { variantId: plan.variantId, shoppingPlanId: plan.id });
      return;
    }
    Alert.alert('장보기 계획을 완료할까요?', '남은 구매 예정 항목을 정리합니다. 보관함 재고는 차감하지 않아요. 요리한 재료 차감은 레시피 상세의 “이 요리 만들었어요”에서 할 수 있어요.', [
    { text: '취소', style: 'cancel' },
    { text: '계획 완료', onPress: async () => {
      try {
        const response = await authenticatedFetch(`${API_BASE_URL}/api/shopping-list/plans/${plan.id}/cooked`, { method: 'POST' });
        if (!response.ok) throw new Error(await readError(response, '요리 계획을 완료하지 못했어요.'));
        load();
      } catch (error) { Alert.alert('완료 실패', error.message); }
    } },
    ]);
  };

  const setPlanDate = plan => {
    const today = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const tomorrow = new Date(Date.now() + 33 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const saveDate = async date => {
      try {
        const response = await authenticatedFetch(`${API_BASE_URL}/api/shopping-list/plans/${plan.id}/date`, {
          method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ date }),
        });
        if (!response.ok) throw new Error(await readError(response, '날짜를 저장하지 못했어요.'));
        load();
      } catch (cause) { Alert.alert('날짜 저장 실패', cause.message); }
    };
    Alert.alert('요리할 날짜 지정', '날짜가 없는 계획은 이틀 요리 비교에서 계산할 수 없어요.', [
      { text: '오늘', onPress: () => saveDate(today) },
      { text: '내일', onPress: () => saveDate(tomorrow) },
      { text: '취소', style: 'cancel' },
    ]);
  };

  const startNewTrip = () => Alert.alert('새 장보기를 시작할까요?', '아직 사지 않은 재료는 새 장보기로 옮기고, 이전 구매 기록은 따로 남겨둡니다.', [
    { text: '취소', style: 'cancel' },
    { text: '시작', onPress: async () => {
      try {
        const response = await authenticatedFetch(`${API_BASE_URL}/api/shopping-list/trips/start`, { method: 'POST' });
        if (!response.ok) throw new Error(await readError(response, '새 장보기를 시작하지 못했어요.'));
        load();
      } catch (error) { Alert.alert('시작 실패', error.message); }
    } },
  ]);

  const openEditor = item => {
    setEditor(item);
    setForm({
      name: item.name, category: item.category || '기타', quantity: String(item.quantity || 1),
      unit: item.unit || '개', note: item.note || '',
    });
  };

  const validateQuantity = () => {
    const quantity = Number(form.quantity);
    const maximum = form.unit === 'g' || form.unit === 'ml' ? 100000 : 99;
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > maximum) {
      Alert.alert('수량을 확인해 주세요', `1부터 ${maximum}까지 입력할 수 있어요.`);
      return null;
    }
    return quantity;
  };

  const saveEdit = async () => {
    const quantity = validateQuantity();
    if (quantity === null || !form.name.trim()) return;
    setSaving(true);
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}/api/shopping-list/${editor.id}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, name: form.name.trim(), quantity }),
      });
      if (!response.ok) throw new Error(await readError(response, '항목을 수정하지 못했어요.'));
      replaceItem(await response.json());
      setEditor(null);
    } catch (error) {
      Alert.alert('수정 실패', error.message);
    } finally {
      setSaving(false);
    }
  };

  const remove = item => Alert.alert('목록에서 삭제할까요?', item.name, [
    { text: '취소', style: 'cancel' },
    { text: '삭제', style: 'destructive', onPress: async () => {
      const response = await authenticatedFetch(`${API_BASE_URL}/api/shopping-list/${item.id}`, { method: 'DELETE' });
      if (response.ok) setItems(current => current.filter(row => row.id !== item.id));
      else Alert.alert('삭제 실패', await readError(response, '다시 시도해 주세요.'));
    } },
  ]);

  const startTransfer = item => {
    setTransferItem(item);
    setForm({ name: item.name, category: item.category || '기타', quantity: String(item.quantity || 1), unit: item.unit || '개', note: item.note || '' });
    setExpirationDate('');
    setStorageLocation(suggestedStorage(item));
    setContentAmount('');
    setContentUnit(['병', '통'].includes(item.unit) ? 'ml' : 'g');
  };

  const transfer = async () => {
    const quantity = validateQuantity();
    if (quantity === null) return;
    if (storageLocation !== 'NONE' && expirationDate && !/^\d{4}-\d{2}-\d{2}$/.test(expirationDate)) {
      return Alert.alert('날짜를 확인해 주세요', 'YYYY-MM-DD 형식으로 입력해 주세요.');
    }
    let measured = {};
    try {
      if (storageLocation !== 'NONE') measured = packageFields({ unit: form.unit, contentAmount, contentUnit }, quantity);
    } catch (error) { return Alert.alert('내용량을 확인해 주세요', error.message); }
    setSaving(true);
    try {
      const endpoint = storageLocation === 'FRIDGE' ? 'to-fridge' : 'complete';
      const response = await authenticatedFetch(`${API_BASE_URL}/api/shopping-list/${transferItem.id}/${endpoint}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category: form.category, quantity, unit: form.unit, expirationDate, storageLocation, ...measured }),
      });
      if (!response.ok) throw new Error(await readError(response, '냉장고에 추가하지 못했어요.'));
      const saved = await response.json();
      await load();
      setTransferItem(null);
      Alert.alert('구매 기록을 정리했어요', `${saved.name} ${saved.quantity}${saved.unit} · ${storageLocation === 'FRIDGE' ? '냉장고' : storageLocation === 'PANTRY' ? '상온 보관' : '구매만 기록'}`);
    } catch (error) {
      Alert.alert('등록 실패', error.message);
    } finally {
      setSaving(false);
    }
  };

  const clearCompleted = () => Alert.alert('완료 기록을 정리할까요?', '보관함에 등록된 재료는 그대로 유지돼요.', [
    { text: '취소', style: 'cancel' },
    { text: '정리', onPress: async () => {
      const response = await authenticatedFetch(`${API_BASE_URL}/api/shopping-list/completed`, { method: 'DELETE' });
      if (response.ok) setItems(current => current.filter(item => !item.completedAt && !item.fridgeIngredientId));
      else Alert.alert('정리 실패', await readError(response, '다시 시도해 주세요.'));
    } },
  ]);

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return keyword ? items.filter(item => [item.name, item.category, item.note, item.sourceRecipeTitles]
      .some(value => String(value || '').toLowerCase().includes(keyword))) : items;
  }, [items, query]);
  const isDone = item => !!item.completedAt || !!item.fridgeIngredientId;
  const currentRows = trip?.id ? filtered.filter(item => item.tripId === trip.id) : filtered;
  const older = trip?.id ? filtered.filter(item => item.tripId !== trip.id && !isDone(item)) : [];
  const pending = currentRows.filter(item => !item.purchased && !isDone(item));
  const bought = currentRows.filter(item => item.purchased && !isDone(item));
  const completed = filtered.filter(isDone);
  const currentAll = trip?.id ? items.filter(item => item.tripId === trip.id) : items;
  const activeTotal = currentAll.filter(item => !isDone(item)).length;
  const purchasedCount = currentAll.filter(item => item.purchased && !isDone(item)).length;
  const pendingGroups = Object.values(pending.reduce((groups, item) => {
    const key = `${normalizeIngredient(item.name)}|${item.unit || '개'}`;
    (groups[key] ||= []).push(item);
    return groups;
  }, {}));
  const progress = activeTotal ? Math.round((purchasedCount / activeTotal) * 100) : 0;

  const renderItem = item => (
    <View key={item.id} style={[styles.itemCard, item.purchased && styles.boughtCard]}>
      <TouchableOpacity disabled={isDone(item)} accessibilityRole="checkbox"
        accessibilityState={{ checked: item.purchased, disabled: isDone(item) }}
        onPress={() => toggle(item)} style={styles.checkButton}>
        <Ionicons name={item.purchased ? 'checkmark-circle' : 'ellipse-outline'} size={25}
          color={item.purchased ? '#315B43' : '#A8B1AA'} />
      </TouchableOpacity>
      <View style={styles.itemCopy}>
        <Text style={[styles.itemName, isDone(item) && styles.struck]}>{item.name}</Text>
        <Text style={styles.itemMeta}>{item.quantity || 1}{item.unit || '개'} · {item.category || '기타'}</Text>
        {!item.quantityConfirmed && <Text style={styles.warning}>구매 수량 확인 필요</Text>}
        {!!item.note && <Text style={styles.itemNote} numberOfLines={1}>{item.note}</Text>}
        {!!item.requestedName && <Text style={styles.itemNote}>대체 구매 · 원래 {item.requestedName}</Text>}
        {!!item.sourceRecipeTitles && <Text style={styles.source} numberOfLines={1}>레시피 · {item.sourceRecipeTitles}</Text>}
        {isDone(item) ? <Text style={styles.doneLabel}>{item.storageLocation === 'PANTRY' ? '상온 보관 완료' : item.storageLocation === 'NONE' ? '구매 기록 완료' : '냉장고 등록 완료'}</Text> : null}
      </View>
      {!isDone(item) && <TouchableOpacity accessibilityLabel={`${item.name} 수정`} onPress={() => openEditor(item)} style={styles.iconButton}>
        <Ionicons name="create-outline" size={18} color="#536253" />
      </TouchableOpacity>}
      {!item.purchased && !isDone(item) && <TouchableOpacity onPress={() => startPurchaseDetails(item)} style={styles.detailBuyButton}><Text style={styles.detailBuyText}>일부·대체</Text></TouchableOpacity>}
      {item.purchased && !isDone(item) && <TouchableOpacity onPress={() => startTransfer(item)} style={styles.fridgeButton}>
        <Ionicons name="cube-outline" size={15} color="#315B43" /><Text style={styles.fridgeButtonText}>정리</Text>
      </TouchableOpacity>}
      <TouchableOpacity accessibilityLabel={`${item.name} 삭제`} onPress={() => remove(item)} style={styles.iconButton}>
        <Ionicons name="close" size={19} color="#9AA29C" />
      </TouchableOpacity>
    </View>
  );

  const renderGroup = rows => {
    if (rows.length === 1) return renderItem(rows[0]);
    const key = `${normalizeIngredient(rows[0].name)}|${rows[0].unit || '개'}`;
    const total = rows.reduce((sum, row) => sum + Number(row.quantity || 0), 0);
    const sources = [...new Set(rows.map(row => row.sourceRecipeTitles).filter(Boolean))];
    return <View key={key} style={styles.groupCard}>
      <View style={styles.groupHeader}><View style={styles.groupCopy}>
        <Text style={styles.groupTitle}>{rows[0].name} · 총 {total}{rows[0].unit || '개'}</Text>
        <Text style={styles.groupSource} numberOfLines={2}>{sources.length ? sources.join(' · ') : `${rows.length}개 장보기 항목`}</Text>
      </View><TouchableOpacity onPress={() => toggleGroup(rows)} style={styles.groupBuy}><Text style={styles.groupBuyText}>모두 구매</Text></TouchableOpacity></View>
      <TouchableOpacity onPress={() => setExpandedGroups(current => ({ ...current, [key]: !current[key] }))} style={styles.groupExpand}>
        <Text style={styles.groupExpandText}>{expandedGroups[key] ? '항목 접기' : `${rows.length}개 항목 보기 · 수량 수정`}</Text>
      </TouchableOpacity>
      {expandedGroups[key] && rows.map(renderItem)}
    </View>;
  };

  const renderForm = ({ showName, showDate, onConfirm, title, eyebrow }) => (
    <View style={styles.modalCard}><ScrollView keyboardShouldPersistTaps="handled">
      <View style={styles.modalHeader}><View><Text style={styles.modalEyebrow}>{eyebrow}</Text><Text style={styles.modalTitle}>{title}</Text></View>
        <TouchableOpacity onPress={() => { setEditor(null); setTransferItem(null); }}><Ionicons name="close" size={24} color="#68736B" /></TouchableOpacity></View>
      {showName && <><Text style={styles.fieldLabel}>재료명</Text><TextInput value={form.name} onChangeText={name => setForm(current => ({ ...current, name }))} style={styles.textInput} maxLength={80} /></>}
      <Text style={styles.fieldLabel}>분류</Text><ChoiceChips values={CATEGORIES} selected={form.category} onSelect={category => setForm(current => ({ ...current, category }))} />
      <Text style={styles.fieldLabel}>구매 수량</Text><View style={styles.quantityRow}>
        <TextInput value={form.quantity} onChangeText={quantity => setForm(current => ({ ...current, quantity }))} keyboardType="number-pad" style={styles.quantityInput} />
        <View style={styles.unitChoices}><ChoiceChips compact values={UNITS} selected={form.unit} onSelect={unit => setForm(current => ({ ...current, unit }))} /></View>
      </View>
      {showDate && isPackageUnit(form.unit) && storageLocation !== 'NONE' && <><Text style={styles.fieldLabel}>포장지에 적힌 한 {form.unit}당 내용량 <Text style={styles.optional}>(선택)</Text></Text><View style={styles.quantityRow}><TextInput value={contentAmount} onChangeText={setContentAmount} keyboardType="number-pad" placeholder="예: 500" style={styles.quantityInput} /><View style={styles.unitChoices}><ChoiceChips compact values={['g', 'ml']} selected={contentUnit} onSelect={setContentUnit} /></View></View><Text style={styles.hint}>{contentAmount ? `${form.quantity}${form.unit} = ${Number(contentAmount) * Number(form.quantity)}${contentUnit}` : '포장지에서 확인한 수량만 입력해 주세요.'}{transferItem?.planId ? ` · 계획 ${transferItem.quantity}${transferItem.unit}` : ''}</Text></>}
      {showName && <><Text style={styles.fieldLabel}>메모 <Text style={styles.optional}>(선택)</Text></Text>
        <TextInput value={form.note} onChangeText={note => setForm(current => ({ ...current, note }))} placeholder="예: 작은 포장, 무가당" style={styles.textInput} maxLength={300} /></>}
      {showDate && <><Text style={styles.fieldLabel}>구매 후 보관</Text><ChoiceChips values={['FRIDGE', 'PANTRY', 'NONE']} selected={storageLocation} onSelect={setStorageLocation} compact />
        <Text style={styles.hint}>구매한 재료를 어디에 보관할지 선택해 주세요.</Text>
        {storageLocation !== 'NONE' && <><Text style={styles.fieldLabel}>소비기한 <Text style={styles.optional}>(선택)</Text></Text>
          <TextInput value={expirationDate} onChangeText={setExpirationDate} placeholder="YYYY-MM-DD" keyboardType="numbers-and-punctuation" style={styles.textInput} maxLength={10} />
          <Text style={styles.hint}>포장에 적힌 날짜를 확인해 입력해 주세요.</Text></>}</>}
      <TouchableOpacity disabled={saving} onPress={onConfirm} style={styles.confirmButton}>
        {saving ? <ActivityIndicator color="#FFF" /> : <Text style={styles.confirmText}>{showDate ? '구매 기록 정리' : '변경 저장'}</Text>}
      </TouchableOpacity>
    </ScrollView></View>
  );

  return <View style={styles.container}>
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.hero}><View style={styles.heroTop}><View style={styles.heroIcon}><Ionicons name="basket" size={24} color="#315B43" /></View>
        <View style={styles.heroCopy}><Text style={styles.title}>장보기 목록</Text><Text style={styles.subtitle}>구매 계획부터 냉장고 등록까지 한 번에 관리해요.</Text></View></View>
        <View style={styles.progressRow}><Text style={styles.progressText}>구매 진행 {purchasedCount}/{activeTotal}</Text><Text style={styles.progressValue}>{progress}%</Text></View>
        <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${progress}%` }]} /></View>
        <TouchableOpacity onPress={startNewTrip} style={styles.newTrip}><Text style={styles.newTripText}>새 장보기 시작</Text></TouchableOpacity>
      </View>

      <TouchableOpacity onPress={() => navigation.navigate('ShoppingRecipePickerScreen')} style={styles.recipeEntry}>
        <View style={styles.recipeEntryIcon}><Ionicons name="restaurant-outline" size={21} color="#315B43" /></View>
        <View style={styles.recipeEntryCopy}><Text style={styles.recipeEntryTitle}>요리 선택해서 담기</Text><Text style={styles.recipeEntrySub}>필요한 재료를 확인하고 한 번에 계획해요</Text></View>
        <Ionicons name="arrow-forward" size={19} color="#315B43" />
      </TouchableOpacity>
      <TouchableOpacity onPress={() => navigation.navigate('MealPreviewScreen')} style={styles.recipeEntry}>
        <View style={styles.recipeEntryIcon}><Ionicons name="calendar-outline" size={21} color="#315B43" /></View>
        <View style={styles.recipeEntryCopy}><Text style={styles.recipeEntryTitle}>오늘·내일 요리 비교</Text><Text style={styles.recipeEntrySub}>순서를 바꿔 보고 살 재료를 확인해요</Text></View>
        <Ionicons name="arrow-forward" size={19} color="#315B43" />
      </TouchableOpacity>
      {!!plans.length && <View style={styles.plans}><Text style={styles.plansTitle}>선택한 요리</Text>
        {plans.map(plan => <View key={plan.id} style={styles.planRow}>
          <TouchableOpacity style={styles.planCopy} onPress={() => navigation.navigate(plan.variantId ? 'RecipeAdaptationScreen' : 'RecipeDetail', plan.variantId ? { variantId: plan.variantId, shoppingPlanId: plan.id } : { id: plan.recipeId, type: plan.recipeType, shoppingPlanId: plan.id, groupId: plan.groupId, plannedServings: plan.servings })}>
            <Text style={styles.planName}>{plan.recipeTitle}</Text>
            <Text style={styles.planMeta}>{plan.plannedCookDate ? `${plan.plannedCookDate} · ` : ''}{plan.itemCount ? `새로 담은 재료 ${plan.itemCount}개` : '기존 장보기 목록 활용'}{plan.servings ? ` · ${plan.servings}인분` : ''} · 조리법 보기</Text>
          </TouchableOpacity>
          <View style={styles.planActions}>
            {!!plan.groupId && <TouchableOpacity onPress={() => navigation.navigate('MealTimelineScreen', { groupId: plan.groupId })} style={styles.planCancel}><Text style={styles.planFinishText}>이틀 계획 보기</Text></TouchableOpacity>}
            {!plan.plannedCookDate && !plan.groupId && <TouchableOpacity onPress={() => setPlanDate(plan)} style={styles.planCancel}><Text style={styles.planFinishText}>요리 날짜 지정</Text></TouchableOpacity>}
            <TouchableOpacity onPress={() => finishPlan(plan)} style={styles.planCancel}><Text style={styles.planFinishText}>{plan.groupId || plan.variantId ? '조리법·재고 정리' : '장보기 계획 완료'}</Text></TouchableOpacity>
            <TouchableOpacity onPress={() => cancelPlan(plan)} style={styles.planCancel}><Text style={styles.planCancelText}>계획 취소</Text></TouchableOpacity>
          </View>
        </View>)}
      </View>}

      <View style={styles.addRow}><TextInput value={newName} onChangeText={setNewName} onSubmitEditing={addManual}
        placeholder="추가할 재료 입력" placeholderTextColor="#9AA29C" style={styles.addInput} returnKeyType="done" maxLength={80} />
        <TouchableOpacity disabled={saving} onPress={addManual} style={styles.addButton}><Ionicons name="add" size={22} color="#FFF" /></TouchableOpacity></View>

      <View style={styles.searchBox}><Ionicons name="search-outline" size={18} color="#89928B" />
        <TextInput value={query} onChangeText={setQuery} placeholder="재료·분류·레시피 검색" placeholderTextColor="#9AA29C" style={styles.searchInput} />
        {!!query && <TouchableOpacity onPress={() => setQuery('')}><Ionicons name="close-circle" size={18} color="#A4ACA6" /></TouchableOpacity>}</View>

      {loading ? <ActivityIndicator style={styles.loading} color="#315B43" /> : <>
        <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>살 재료</Text><Text style={styles.count}>{pending.length}</Text></View>
        {pending.length ? pendingGroups.map(renderGroup) : <View style={styles.empty}><Ionicons name="checkmark-done-outline" size={24} color="#79907A" />
          <Text style={styles.emptyTitle}>{query && !filtered.length ? '검색 결과가 없어요' : '현재 살 재료가 없어요'}</Text><Text style={styles.emptyCopy}>{query && !filtered.length ? '다른 검색어를 입력해 보세요.' : '위에서 요리를 선택하거나 재료를 직접 추가해 보세요.'}</Text></View>}

        {!!bought.length && <><View style={[styles.sectionHeader, styles.spacedSection]}><Text style={styles.sectionTitle}>구매 완료 · 보관 정리 대기</Text><Text style={styles.count}>{bought.length}</Text><TouchableOpacity onPress={() => openBulk(bought)}><Text style={styles.bulkLink}>일괄 정리</Text></TouchableOpacity></View>{bought.map(renderItem)}</>}

        {!!older.length && <><TouchableOpacity onPress={() => setShowOlder(value => !value)} style={styles.olderHeader}><Text style={styles.sectionTitle}>이전 장보기 · {older.length}개</Text><Ionicons name={showOlder ? 'chevron-up' : 'chevron-down'} size={17} color="#536253" /></TouchableOpacity>{showOlder && older.map(renderItem)}</>}

        {!!completed.length && <><View style={[styles.sectionHeader, styles.spacedSection]}><TouchableOpacity style={styles.completedToggle} onPress={() => setShowCompleted(value => !value)}>
          <Ionicons name={showCompleted ? 'chevron-up' : 'chevron-down'} size={17} color="#536253" /><Text style={styles.sectionTitle}>정리 완료</Text><Text style={styles.count}>{completed.length}</Text></TouchableOpacity>
          <TouchableOpacity onPress={clearCompleted}><Text style={styles.clearText}>기록 정리</Text></TouchableOpacity></View>{showCompleted && completed.map(renderItem)}</>}
      </>}
    </ScrollView>
    <BottomNav navigation={navigation} userID={userID} active="ShoppingListScreen" />
    <Modal visible={!!editor} transparent animationType="slide" onRequestClose={() => setEditor(null)}><View style={styles.modalBackdrop}>
      {editor && renderForm({ showName: true, showDate: false, onConfirm: saveEdit, title: editor.name, eyebrow: '장보기 정보 수정' })}</View></Modal>
    <Modal visible={!!transferItem} transparent animationType="slide" onRequestClose={() => Keyboard.dismiss()}><View style={styles.modalBackdrop}>
      {transferItem && renderForm({ showName: false, showDate: true, onConfirm: transfer, title: transferItem.name, eyebrow: '구매 후 정리' })}</View></Modal>
    <Modal visible={!!purchaseItem} transparent animationType="slide" onRequestClose={() => setPurchaseItem(null)}><View style={styles.modalBackdrop}><View style={styles.modalCard}>
      <View style={styles.modalHeader}><View><Text style={styles.modalEyebrow}>실제 구매 기록</Text><Text style={styles.modalTitle}>{purchaseItem?.name}</Text></View><TouchableOpacity onPress={() => setPurchaseItem(null)}><Ionicons name="close" size={24} color="#68736B" /></TouchableOpacity></View>
      <Text style={styles.hint}>일부만 샀다면 남은 수량은 살 재료에 남아요. 다른 재료를 샀다면 실제 구매한 이름을 적어 주세요.</Text>
      <Text style={styles.fieldLabel}>실제 구매한 재료</Text><TextInput value={purchaseName} onChangeText={setPurchaseName} style={styles.textInput} maxLength={80} />
      <Text style={styles.fieldLabel}>실제 구매 수량 · {purchaseItem?.unit}</Text><TextInput value={purchaseQuantity} onChangeText={setPurchaseQuantity} style={styles.textInput} keyboardType="number-pad" />
      <TouchableOpacity disabled={saving} onPress={savePurchaseDetails} style={styles.confirmButton}><Text style={styles.confirmText}>{saving ? '저장 중…' : '구매 기록 저장'}</Text></TouchableOpacity>
    </View></View></Modal>
    <Modal visible={!!bulkRows} transparent animationType="slide" onRequestClose={() => setBulkRows(null)}><View style={styles.modalBackdrop}><View style={styles.bulkSheet}>
      <View style={styles.modalHeader}><View><Text style={styles.modalEyebrow}>구매한 재료</Text><Text style={styles.modalTitle}>한 번에 보관 정리</Text></View><TouchableOpacity onPress={() => setBulkRows(null)}><Ionicons name="close" size={24} color="#68736B" /></TouchableOpacity></View>
      <Text style={styles.hint}>실제 구매한 포장 수량과 단위를 입력해 주세요. 내용량을 적으면 g/ml로 재고에 담깁니다. 날짜는 개별 정리에서 입력할 수 있어요.</Text>
      <ScrollView style={styles.bulkList}>{bulkRows?.map(row => <View key={row.id} style={styles.bulkRow}>
        <Text style={styles.bulkName}>{row.name}</Text>
        <View style={styles.bulkPackageRow}><TextInput value={String(row.quantity)} onChangeText={quantity => setBulkRows(current => current.map(entry => entry.id === row.id ? { ...entry, quantity } : entry))} keyboardType="number-pad" style={styles.bulkQuantityInput} /><View style={styles.bulkUnitChoices}><ChoiceChips compact values={UNITS} selected={row.unit} onSelect={unit => setBulkRows(current => current.map(entry => entry.id === row.id ? { ...entry, unit, contentAmount: '', contentUnit: ['병', '통'].includes(unit) ? 'ml' : 'g' } : entry))} /></View></View>
        {isPackageUnit(row.unit) && row.storageLocation !== 'NONE' && <View style={styles.bulkPackageRow}>
          <TextInput value={row.contentAmount} onChangeText={packageAmount => setBulkRows(current => current.map(entry => entry.id === row.id ? { ...entry, contentAmount: packageAmount } : entry))} keyboardType="number-pad" placeholder={`한 ${row.unit} 내용량`} style={styles.bulkAmountInput} />
          <View style={styles.bulkChoices}>{['g', 'ml'].map(unit => <TouchableOpacity key={unit} onPress={() => setBulkRows(current => current.map(entry => entry.id === row.id ? { ...entry, contentUnit: unit } : entry))} style={[styles.bulkChoice, row.contentUnit === unit && styles.bulkChoiceActive]}><Text style={[styles.bulkChoiceText, row.contentUnit === unit && styles.bulkChoiceTextActive]}>{unit}</Text></TouchableOpacity>)}</View>
          {!!row.contentAmount && <Text style={styles.hint}>→ {Number(row.contentAmount) * row.quantity}{row.contentUnit}</Text>}
        </View>}
        <View style={styles.bulkChoices}>{Object.entries(LOCATION_LABELS).map(([value, label]) => <TouchableOpacity key={value} onPress={() => setBulkRows(current => current.map(entry => entry.id === row.id ? { ...entry, storageLocation: value } : entry))} style={[styles.bulkChoice, row.storageLocation === value && styles.bulkChoiceActive]}><Text style={[styles.bulkChoiceText, row.storageLocation === value && styles.bulkChoiceTextActive]}>{label}</Text></TouchableOpacity>)}</View>
      </View>)}</ScrollView>
      <TouchableOpacity disabled={saving} onPress={saveBulk} style={styles.confirmButton}><Text style={styles.confirmText}>{saving ? '정리 중…' : `${bulkRows?.length || 0}개 항목 정리`}</Text></TouchableOpacity>
    </View></View></Modal>
  </View>;
}

const styles = StyleSheet.create({
  container:{flex:1,backgroundColor:'#F7F7F2'},content:{padding:18,paddingBottom:30},hero:{padding:18,borderRadius:20,backgroundColor:'#E8EFE4',marginBottom:14},heroTop:{flexDirection:'row',alignItems:'center'},heroIcon:{width:46,height:46,borderRadius:15,backgroundColor:'#FFFFFF',alignItems:'center',justifyContent:'center'},heroCopy:{flex:1,marginLeft:12},title:{fontSize:23,fontWeight:'800',color:'#202923'},subtitle:{fontSize:12,lineHeight:18,color:'#667269',marginTop:4},progressRow:{flexDirection:'row',justifyContent:'space-between',marginTop:17},progressText:{fontSize:11,color:'#607064',fontWeight:'700'},progressValue:{fontSize:11,color:'#315B43',fontWeight:'800'},progressTrack:{height:7,borderRadius:4,backgroundColor:'#CAD9C7',marginTop:7,overflow:'hidden'},progressFill:{height:7,borderRadius:4,backgroundColor:'#315B43'},addRow:{flexDirection:'row',gap:9,marginBottom:10},addInput:{flex:1,height:48,borderWidth:1,borderColor:'#E3E7E0',borderRadius:13,backgroundColor:'#FFF',paddingHorizontal:14,color:'#26312A'},addButton:{width:48,height:48,borderRadius:13,backgroundColor:'#315B43',alignItems:'center',justifyContent:'center'},searchBox:{height:44,flexDirection:'row',alignItems:'center',gap:8,backgroundColor:'#FFF',borderRadius:12,borderWidth:1,borderColor:'#E7E9E2',paddingHorizontal:12,marginBottom:24},searchInput:{flex:1,color:'#26312A',paddingVertical:0},loading:{marginTop:36},sectionHeader:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:10},completedToggle:{flexDirection:'row',alignItems:'center',gap:7},sectionTitle:{fontSize:15,fontWeight:'800',color:'#26312A'},count:{backgroundColor:'#E8EFE4',color:'#315B43',fontWeight:'700',fontSize:11,paddingHorizontal:8,paddingVertical:3,borderRadius:10},spacedSection:{marginTop:25},clearText:{fontSize:12,color:'#7A847D',fontWeight:'700'},itemCard:{minHeight:78,flexDirection:'row',alignItems:'center',backgroundColor:'#FFF',borderRadius:14,paddingHorizontal:9,paddingVertical:10,marginBottom:8,borderWidth:1,borderColor:'#EBEEE8'},boughtCard:{borderColor:'#D4E2D1',backgroundColor:'#FAFCF9'},checkButton:{padding:5,marginRight:5},itemCopy:{flex:1},itemName:{fontSize:14,fontWeight:'800',color:'#29332C'},itemMeta:{fontSize:11,color:'#68756C',marginTop:4,fontWeight:'600'},itemNote:{fontSize:11,color:'#879088',marginTop:3},struck:{color:'#7D8880'},source:{fontSize:10,color:'#929A94',marginTop:3},doneLabel:{fontSize:10,color:'#315B43',marginTop:4,fontWeight:'800'},fridgeButton:{flexDirection:'row',alignItems:'center',gap:3,backgroundColor:'#E8EFE4',borderRadius:9,paddingHorizontal:8,paddingVertical:8,marginLeft:2},fridgeButtonText:{fontSize:10,color:'#315B43',fontWeight:'800'},iconButton:{padding:7},empty:{backgroundColor:'#FFF',borderRadius:16,padding:22,alignItems:'center',borderWidth:1,borderColor:'#EBEEE8'},emptyTitle:{fontSize:14,color:'#445047',fontWeight:'800',marginTop:8},emptyCopy:{fontSize:11,lineHeight:17,color:'#8A948D',textAlign:'center',marginTop:5},modalBackdrop:{flex:1,justifyContent:'flex-end',backgroundColor:'rgba(17,25,19,0.42)'},modalCard:{backgroundColor:'#FFF',borderTopLeftRadius:24,borderTopRightRadius:24,padding:22,paddingBottom:30,maxHeight:'88%'},modalHeader:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:17},modalEyebrow:{fontSize:11,color:'#758078',fontWeight:'700'},modalTitle:{fontSize:21,color:'#202923',fontWeight:'800',marginTop:3},fieldLabel:{fontSize:13,fontWeight:'800',color:'#39443C',marginBottom:9,marginTop:11},chipRow:{paddingRight:10},chip:{borderWidth:1,borderColor:'#E3E7E0',backgroundColor:'#FFF',borderRadius:18,paddingVertical:8,paddingHorizontal:12,marginRight:7},unitChip:{borderWidth:1,borderColor:'#E3E7E0',borderRadius:16,paddingVertical:7,paddingHorizontal:10,marginRight:6},chipActive:{backgroundColor:'#315B43',borderColor:'#315B43'},chipText:{fontSize:12,color:'#667168',fontWeight:'600'},chipTextActive:{color:'#FFF'},quantityRow:{flexDirection:'row',alignItems:'center',gap:10},quantityInput:{width:70,height:42,borderWidth:1,borderColor:'#E3E7E0',borderRadius:10,textAlign:'center',fontSize:16,color:'#202923'},unitChoices:{flex:1},optional:{fontWeight:'400',color:'#97A099'},textInput:{height:44,borderWidth:1,borderColor:'#E3E7E0',borderRadius:11,paddingHorizontal:12,color:'#202923'},hint:{fontSize:11,color:'#8A948D',marginTop:7},confirmButton:{height:50,backgroundColor:'#315B43',borderRadius:13,alignItems:'center',justifyContent:'center',marginTop:20},confirmText:{color:'#FFF',fontWeight:'800',fontSize:15},
  recipeEntry:{flexDirection:'row',alignItems:'center',gap:12,padding:15,marginBottom:14,backgroundColor:'#FFF',borderWidth:1,borderColor:'#CDDCCB',borderRadius:17},recipeEntryIcon:{height:42,width:42,borderRadius:13,backgroundColor:'#E8EFE4',alignItems:'center',justifyContent:'center'},recipeEntryCopy:{flex:1},recipeEntryTitle:{fontSize:15,color:'#26312A',fontWeight:'800'},recipeEntrySub:{fontSize:11,color:'#718073',marginTop:4},
  plans:{backgroundColor:'#FFF',borderRadius:16,padding:14,marginBottom:15,borderWidth:1,borderColor:'#E7EBE5'},plansTitle:{fontSize:14,fontWeight:'800',color:'#26312A',marginBottom:7},planRow:{paddingVertical:12,borderTopWidth:1,borderColor:'#F1F3EF'},planCopy:{paddingBottom:4},planActions:{flexDirection:'row',flexWrap:'wrap',gap:8,marginTop:7},planName:{fontSize:14,fontWeight:'700',color:'#26312A'},planMeta:{fontSize:11,color:'#839087',marginTop:4},planCancel:{paddingVertical:8,paddingHorizontal:11,borderRadius:9,backgroundColor:'#F1F5EF'},planCancelText:{fontSize:11,color:'#A65B50',fontWeight:'700'},planFinishText:{fontSize:11,color:'#315B43',fontWeight:'700'},warning:{fontSize:10,color:'#A26922',fontWeight:'800',marginTop:4},
  groupCard:{backgroundColor:'#FFF',borderRadius:15,padding:12,marginBottom:9,borderWidth:1,borderColor:'#D6E3D2'},groupHeader:{flexDirection:'row',alignItems:'center',gap:10},groupCopy:{flex:1},groupTitle:{fontSize:14,fontWeight:'800',color:'#26312A'},groupSource:{fontSize:11,color:'#7E8A80',marginTop:5},groupBuy:{paddingHorizontal:12,paddingVertical:9,borderRadius:10,backgroundColor:'#E8EFE4'},groupBuyText:{fontSize:11,fontWeight:'800',color:'#315B43'},groupExpand:{paddingTop:10,marginTop:9,borderTopWidth:1,borderColor:'#EEF1EA'},groupExpandText:{fontSize:11,color:'#315B43',fontWeight:'700'},
  detailBuyButton:{paddingHorizontal:7,paddingVertical:8,borderRadius:8,backgroundColor:'#FFF3E3'},detailBuyText:{fontSize:10,color:'#99632B',fontWeight:'800'},
  newTrip:{alignSelf:'flex-end',paddingTop:11},newTripText:{fontSize:11,color:'#315B43',fontWeight:'800'},olderHeader:{flexDirection:'row',justifyContent:'space-between',paddingVertical:14,marginTop:14},
  bulkLink:{fontSize:11,color:'#315B43',fontWeight:'800'},bulkSheet:{backgroundColor:'#FFF',borderTopLeftRadius:24,borderTopRightRadius:24,padding:20,maxHeight:'85%'},bulkList:{marginTop:12},bulkRow:{paddingVertical:11,borderTopWidth:1,borderColor:'#EAEFE9'},bulkName:{fontSize:13,color:'#26312A',fontWeight:'800'},bulkChoices:{flexDirection:'row',gap:5,marginTop:8},bulkChoice:{paddingHorizontal:8,paddingVertical:7,borderRadius:8,backgroundColor:'#F1F4EF'},bulkChoiceActive:{backgroundColor:'#315B43'},bulkChoiceText:{fontSize:10,color:'#536253',fontWeight:'700'},bulkChoiceTextActive:{color:'#FFF'},bulkPackageRow:{flexDirection:'row',alignItems:'center',gap:8,marginTop:8},bulkAmountInput:{width:100,height:38,borderWidth:1,borderColor:'#E3E7E0',borderRadius:9,paddingHorizontal:9,color:'#26312A'},bulkQuantityInput:{width:56,height:38,borderWidth:1,borderColor:'#E3E7E0',borderRadius:9,textAlign:'center',color:'#26312A'},bulkUnitChoices:{flex:1},
});
