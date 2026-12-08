import { authenticatedFetch } from '../../authenticatedFetch';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { API_BASE_URL } from '../../config';
import { matchesIngredient, parseRecipeIngredientDetails, parseRecipeIngredients } from '../../utils/recipeIngredients';

const GREEN = '#315B43';
const stepFor = item => item.unit === 'g' ? 50 : item.unit === 'ml' ? 10 : 1;

export default function CookCompleteScreen({ route, navigation }) {
  const { recipeTitle = '요리', recipeIngredients = '', recipeId, recipeType = 'public',
    shoppingPlanId, groupId, plannedServings, baseServings = 1 } = route.params || {};
  const [userID, setUserID] = useState('');
  const [ingredients, setIngredients] = useState([]);
  const [selected, setSelected] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const pendingRequest = useRef({ body: '', planId: null, id: '', sent: false });
  const recipeNames = parseRecipeIngredients(recipeIngredients);
  const recipeDetails = parseRecipeIngredientDetails(recipeIngredients);
  const suggestedAmount = item => {
    const needed = recipeDetails.filter(row => row.quantityKnown && row.unit === item.unit
      && matchesIngredient(item.name, row.name)).reduce((sum, row) => sum + row.quantity, 0);
    const planned = plannedServings && baseServings > 0 ? Math.ceil(needed * plannedServings / baseServings) : needed;
    return Math.min(Number(item.quantity) || 1, planned || stepFor(item));
  };

  const loadIngredients = async () => {
    setLoading(true);
    setError(false);
    try {
      const id = await AsyncStorage.getItem('userID');
      if (!id) throw new Error('로그인이 필요합니다.');
      setUserID(id);
      const response = await authenticatedFetch(`${API_BASE_URL}/api/ingredient/list?userID=${encodeURIComponent(id)}`);
      if (!response.ok) throw new Error('냉장고를 불러오지 못했습니다.');
      const rows = await response.json();
      setIngredients(Array.isArray(rows) ? rows : []);
    } catch (loadError) {
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadIngredients(); }, []);

  const toggle = item => setSelected(current => {
    const next = { ...current };
    if (Object.prototype.hasOwnProperty.call(next, item.id)) delete next[item.id];
    else next[item.id] = String(suggestedAmount(item));
    return next;
  });

  const changeQuantity = (item, change) => setSelected(current => ({
    ...current,
    [item.id]: String(Math.max(1, Math.min(item.quantity || 1, (Number(current[item.id]) || 1) + change * stepFor(item)))),
  }));

  const changeExactQuantity = (item, value) => setSelected(current => ({
    ...current, [item.id]: value.replace(/[^0-9]/g, '').slice(0, 5),
  }));

  const save = async () => {
    const items = Object.entries(selected).map(([id, quantity]) => ({ id: Number(id), quantity: Number(quantity) }));
    if (!items.length) return;
    if (items.some(row => !Number.isInteger(row.quantity) || row.quantity < 1
      || row.quantity > Number(ingredients.find(item => item.id === row.id)?.quantity || 0))) {
      Alert.alert('사용량을 확인해 주세요', '사용한 양은 1부터 냉장고에 남은 양까지 입력할 수 있어요.');
      return;
    }
    const payload = JSON.stringify({ userID, items });
    if (pendingRequest.current.sent && pendingRequest.current.body !== payload) {
      Alert.alert('이전 저장 결과를 확인해 주세요', '통신이 끊겼을 수 있어요. 이전 사용량으로 다시 시도한 뒤 수량을 수정해 주세요.');
      return;
    }
    setSaving(true);
    try {
      if (pendingRequest.current.body !== payload) {
        let planId = shoppingPlanId ? Number(shoppingPlanId) : null;
        if (!planId && recipeId) {
          const plansResponse = await authenticatedFetch(`${API_BASE_URL}/api/shopping-list/plans`);
          if (!plansResponse.ok) throw new Error('요리 계획을 확인하지 못했어요. 다시 시도해 주세요.');
          const plans = await plansResponse.json();
          const matches = plans.filter(plan => plan.recipeId === Number(recipeId) && plan.recipeType === recipeType);
          if (matches.length > 1) throw new Error('같은 요리 계획이 여러 개예요. 장보기 목록에서 만들 계획을 선택해 주세요.');
          if (matches.length === 1) planId = matches[0].id;
        }
        pendingRequest.current = { body: payload, planId,
          id: `consume_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`, sent: false };
      }
      const planId = pendingRequest.current.planId;
      const endpoint = planId ? `/api/ingredient/consume-and-complete/${planId}` : '/api/ingredient/consume';
      pendingRequest.current.sent = true;
      const response = await authenticatedFetch(`${API_BASE_URL}${endpoint}`, {
        method: 'POST',
        timeoutMs: 20000,
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': pendingRequest.current.id },
        body: payload,
      });
      const data = await response.json();
      if (!response.ok) {
        pendingRequest.current.sent = false;
        throw new Error(data.message || '재료를 처리하지 못했어요.');
      }
      Alert.alert('냉장고를 정리했어요', `${data.changed}개 재료의 사용 수량을 반영했어요.${data.planCompleted ? ' 요리 계획도 함께 완료했어요.' : ''}`, [
        { text: groupId ? '남은 요리 확인' : '냉장고 확인', onPress: () => groupId
          ? navigation.replace('MealTimelineScreen', { groupId })
          : navigation.replace('FridgeScreen', { userID }) },
      ]);
    } catch (saveError) {
      Alert.alert('저장하지 못했어요', saveError.message || '잠시 후 다시 시도해 주세요.');
    } finally {
      setSaving(false);
    }
  };

  const selectedCount = Object.keys(selected).length;
  const sorted = [...ingredients].sort((a, b) => {
    const aMatch = recipeNames.some(name => matchesIngredient(a.name, name));
    const bMatch = recipeNames.some(name => matchesIngredient(b.name, name));
    return Number(bMatch) - Number(aMatch);
  });

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.kicker}>AFTER COOKING</Text>
        <Text style={styles.title}>{recipeTitle} 만들었나요?</Text>
        <Text style={styles.description}>실제로 사용한 재료를 선택하고 정확한 수량을 입력해 주세요. 남은 양이 0이 되면 냉장고에서 제거됩니다.</Text>
        {loading ? <ActivityIndicator style={styles.loading} color={GREEN} /> : error ? (
          <View style={styles.empty}><Text style={styles.emptyText}>냉장고 재료를 불러오지 못했어요.</Text><TouchableOpacity onPress={loadIngredients}><Text style={styles.retry}>다시 불러오기</Text></TouchableOpacity></View>
        ) : !sorted.length ? (
          <View style={styles.empty}><Text style={styles.emptyText}>냉장고에 등록된 재료가 없어요.</Text><TouchableOpacity onPress={() => navigation.navigate('FridgeScreen', { userID })}><Text style={styles.retry}>냉장고로 가기</Text></TouchableOpacity></View>
        ) : sorted.map(item => {
          const quantity = item.quantity || 1;
          const checked = Object.prototype.hasOwnProperty.call(selected, item.id);
          const related = recipeNames.some(name => matchesIngredient(item.name, name));
          const planned = recipeDetails.filter(row => row.quantityKnown && row.unit === item.unit
            && matchesIngredient(item.name, row.name)).reduce((sum, row) => sum + row.quantity, 0);
          return <View key={String(item.id)} style={[styles.item, checked && styles.itemSelected]}>
            <TouchableOpacity style={styles.itemTop} onPress={() => toggle(item)}>
              <Ionicons name={checked ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={checked ? GREEN : '#9DAA9F'} />
              <View style={styles.itemCopy}><Text style={styles.itemName}>{item.name}</Text><Text style={styles.itemMeta}>냉장고에 {quantity}{item.unit || '개'} 남음{planned ? ` · 레시피 기준 ${planned}${item.unit || '개'}` : related ? ' · 이 레시피의 재료' : ''}</Text></View>
            </TouchableOpacity>
            {checked && <View style={styles.stepper}>
              <Text style={styles.stepperLabel}>사용한 수량</Text>
              <TouchableOpacity style={styles.stepButton} onPress={() => changeQuantity(item, -1)}><Ionicons name="remove" size={17} color={GREEN} /></TouchableOpacity>
              <TextInput value={selected[item.id]} onChangeText={value => changeExactQuantity(item, value)}
                keyboardType="number-pad" selectTextOnFocus style={styles.quantityInput} accessibilityLabel={`${item.name} 사용한 수량`} />
              <Text style={styles.quantityUnit}>{item.unit || '개'}</Text>
              <TouchableOpacity style={styles.stepButton} onPress={() => changeQuantity(item, 1)}><Ionicons name="add" size={17} color={GREEN} /></TouchableOpacity>
              <Text style={styles.remaining}>{Number(selected[item.id]) > 0 && Number(selected[item.id]) <= quantity
                ? Number(selected[item.id]) === quantity ? '다 사용함' : `남음 ${quantity - Number(selected[item.id])}${item.unit || '개'}`
                : '수량 확인'}</Text>
            </View>}
          </View>;
        })}
      </ScrollView>
      {!loading && !error && ingredients.length > 0 && <View style={styles.footer}>
        <TouchableOpacity style={[styles.saveButton, (!selectedCount || saving) && styles.disabled]} disabled={!selectedCount || saving} onPress={save}>
          {saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.saveText}>선택한 {selectedCount}개 재료 사용 처리</Text>}
        </TouchableOpacity>
      </View>}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F7F7F2' },
  content: { padding: 20, paddingBottom: 34 },
  kicker: { color: '#718273', fontSize: 10, fontWeight: '800', letterSpacing: 1.4 },
  title: { marginTop: 7, color: '#202923', fontSize: 24, fontWeight: '800' },
  description: { color: '#7C857F', fontSize: 12, lineHeight: 19, marginTop: 7, marginBottom: 18 },
  loading: { marginTop: 30 },
  empty: { padding: 25, alignItems: 'center', borderRadius: 17, backgroundColor: '#FFFFFF' },
  emptyText: { color: '#536253', fontSize: 13 },
  retry: { color: GREEN, fontWeight: '700', marginTop: 12 },
  item: { marginBottom: 9, padding: 13, borderRadius: 15, borderWidth: 1, borderColor: '#E7E9E2', backgroundColor: '#FFFFFF' },
  itemSelected: { borderColor: '#B8D0B9' },
  itemTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  itemCopy: { flex: 1 },
  itemName: { color: '#202923', fontSize: 14, fontWeight: '700' },
  itemMeta: { color: '#7C857F', fontSize: 11, marginTop: 3 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 13, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#EDF0E9' },
  stepperLabel: { color: '#536253', fontSize: 11, flex: 1 },
  stepButton: { width: 29, height: 29, borderRadius: 9, backgroundColor: '#E8EFE4', alignItems: 'center', justifyContent: 'center' },
  quantityInput: { minWidth: 42, maxWidth: 60, paddingVertical: 3, paddingHorizontal: 4, borderBottomWidth: 1, borderBottomColor: '#B8D0B9', color: '#202923', fontSize: 12, fontWeight: '800', textAlign: 'center' },
  quantityUnit: { color: '#202923', fontSize: 11, marginLeft: -6 },
  remaining: { color: GREEN, fontSize: 10, minWidth: 64, textAlign: 'right' },
  footer: { paddingHorizontal: 20, paddingVertical: 12, backgroundColor: '#F7F7F2', borderTopWidth: 1, borderTopColor: '#E7E9E2' },
  saveButton: { minHeight: 50, borderRadius: 14, backgroundColor: GREEN, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.45 },
  saveText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
});

