import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { API_BASE_URL } from '../../config';
import { authenticatedFetch } from '../../authenticatedFetch';

const GREEN = '#315B43';
const makeRequestId = prefix => `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

export default function RecipeAdaptationScreen({ route, navigation }) {
  const { recipeId, variantId, shoppingPlanId } = route.params || {};
  const [servings, setServings] = useState(1);
  const [mode, setMode] = useState('PANTRY_ONLY');
  const [preview, setPreview] = useState(null);
  const [savedId, setSavedId] = useState(variantId || null);
  const [loading, setLoading] = useState(Boolean(variantId));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [retryable, setRetryable] = useState(true);
  const [showOriginal, setShowOriginal] = useState(false);
  const previewRequestId = useRef(null);
  const confirmRequestId = useRef(null);
  const previewGeneration = useRef(0);

  const loadSaved = useCallback(async () => {
    if (!variantId) return;
    setLoading(true);
    setError('');
    setRetryable(true);
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}/api/recipe-variants/${variantId}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || '저장한 레시피를 불러오지 못했어요.');
      setPreview(data.recipe);
    } catch (loadError) { setError(loadError.message); }
    finally { setLoading(false); }
  }, [variantId]);

  useEffect(() => { loadSaved(); }, [loadSaved]);

  const changeSettings = (nextServings, nextMode) => {
    previewGeneration.current += 1;
    setLoading(false);
    setServings(nextServings);
    setMode(nextMode);
    setPreview(null);
    setError('');
    setRetryable(true);
    previewRequestId.current = null;
    confirmRequestId.current = null;
    setShowOriginal(false);
  };

  const generate = async () => {
    const generation = ++previewGeneration.current;
    setLoading(true);
    setError('');
    try {
      previewRequestId.current ||= makeRequestId('adapt');
      const response = await authenticatedFetch(`${API_BASE_URL}/api/recipe-adaptations/preview`, {
        method: 'POST', timeoutMs: 30000,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId: previewRequestId.current, recipeType: 'public',
          recipeId, targetServings: servings, mode }),
      });
      const data = await response.json();
      if (generation !== previewGeneration.current) return;
      if (!response.ok) {
        if (response.status === 409 || response.status === 410) previewRequestId.current = null;
        setRetryable(!['SOURCE_ALREADY_AVAILABLE', 'RECIPE_UNVERIFIED', 'AI_QUOTA_REACHED'].includes(data.code));
        throw new Error(data.message || '제안을 만들지 못했어요.');
      }
      setPreview(data);
    } catch (generateError) {
      if (generation === previewGeneration.current) setError(generateError.message || '연결을 확인하고 다시 시도해 주세요.');
    } finally { if (generation === previewGeneration.current) setLoading(false); }
  };

  const confirm = async action => {
    if (!preview?.draftId || saving) return;
    setSaving(true);
    try {
      confirmRequestId.current ||= makeRequestId('confirm');
      const response = await authenticatedFetch(`${API_BASE_URL}/api/recipe-adaptations/${preview.draftId}/confirm`, {
        method: 'POST', timeoutMs: 20000,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId: confirmRequestId.current, action }),
      });
      const data = await response.json();
      if (!response.ok) {
        if (response.status === 409 || response.status === 410) {
          previewRequestId.current = null;
          confirmRequestId.current = null;
          setPreview(null);
        }
        throw new Error(data.message || '저장하지 못했어요.');
      }
      setSavedId(data.variantId);
      if (action === 'ADD_TO_SHOPPING') navigation.replace('ShoppingListScreen');
    } catch (saveError) { Alert.alert('저장하지 못했어요', saveError.message || '다시 시도해 주세요.'); }
    finally { setSaving(false); }
  };

  const goToOriginal = () => navigation.navigate('RecipeDetail', { id: preview?.sourceRecipeId || recipeId, type: 'standard' });
  const goToShopping = () => navigation.navigate('ShoppingPlanPreviewScreen', {
    type: 'public', id: preview?.sourceRecipeId || recipeId,
  });
  const goToCook = () => navigation.navigate('CookCompleteScreen', {
    recipeTitle: preview.title,
    recipeIngredients: preview.ingredients.map(row => `${row.name} ${row.quantity}${row.unit}`).join(', '),
    recipeType: 'variant', recipeId: savedId, shoppingPlanId,
  });
  const deleteSaved = () => Alert.alert('변형 레시피를 삭제할까요?', '이미 기록한 구매와 냉장고 재고는 유지돼요.', [
    { text: '취소', style: 'cancel' },
    { text: '삭제', style: 'destructive', onPress: async () => {
      try {
        const response = await authenticatedFetch(`${API_BASE_URL}/api/recipe-variants/${savedId}`, { method: 'DELETE' });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.message || '삭제하지 못했어요.');
        navigation.goBack();
      } catch (deleteError) { Alert.alert('삭제하지 못했어요', deleteError.message); }
    } },
  ]);
  const hasMissing = preview?.ingredients?.some(row => row.missing > 0);
  const hasNewPurchase = preview?.ingredients?.some(row => row.toBuy > 0);
  const originalMissingCount = preview?.sourceLines?.filter(row => row.missing > 0).length ?? null;
  const adaptedMissingCount = preview?.ingredients?.filter(row => row.missing > 0).length ?? null;

  return <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
    <Text style={styles.kicker}>내 냉장고 맞춤 요리</Text>
    <Text style={styles.title}>{savedId ? '저장한 변형 레시피' : '있는 재료로 바꿔 만들기'}</Text>
    {!savedId && <>
      <Text style={styles.description}>재료와 조리 순서를 원본과 비교해 보여드려요. 미리보기만으로 냉장고 수량은 변하지 않아요.</Text>
      <Text style={styles.label}>몇 인분 만들까요?</Text>
      <View style={styles.options}>{[1, 2, 3, 4].map(value => <TouchableOpacity key={value}
        onPress={() => changeSettings(value, mode)} style={[styles.option, servings === value && styles.selected]}>
        <Text style={[styles.optionText, servings === value && styles.selectedText]}>{value}인분</Text>
      </TouchableOpacity>)}</View>
      <Text style={styles.label}>장보기 조건</Text>
      <View style={styles.modeRow}>{[
        ['PANTRY_ONLY', '집에 있는 재료만'], ['ALLOW_ONE_PURCHASE', '한 종류까지 구매'],
      ].map(([value, title]) => <TouchableOpacity key={value} onPress={() => changeSettings(servings, value)}
        style={[styles.mode, mode === value && styles.selected]}><Text style={[styles.optionText, mode === value && styles.selectedText]}>{title}</Text></TouchableOpacity>)}</View>
      <Text style={styles.hint}>구매 ‘한 종류’는 재료의 종류 수예요. 필요한 양은 따로 계산해요.</Text>
      <TouchableOpacity disabled={loading} onPress={generate} style={[styles.primary, loading && styles.disabled]}>
        <Text style={styles.primaryText}>{preview ? '다시 계산하기' : '냉장고로 변형안 보기'}</Text>
      </TouchableOpacity>
    </>}

    {loading && <View style={styles.state}><ActivityIndicator color={GREEN} /><Text style={styles.stateText}>재료와 조리 순서를 비교하고 있어요.</Text></View>}
    {!!error && !loading && <View style={styles.notice}><Text style={styles.noticeText}>{error}</Text>
      {retryable && <TouchableOpacity onPress={savedId ? loadSaved : generate}><Text style={styles.link}>다시 시도</Text></TouchableOpacity>}
    </View>}

    {!!preview && !loading && <>
      <View style={styles.card}>
        <Text style={styles.badge}>{savedId ? '저장한 변형' : preview.status === 'READY' ? hasMissing ? '살 재료 확인 필요' : '재료 확인 완료' : preview.status === 'REVIEW_REQUIRED' ? '수량 확인 필요' : '변형이 어려워요'}</Text>
        <Text style={styles.variantTitle}>{preview.title}</Text>
        <Text style={styles.origin}>원본 · {preview.sourceTitle} · {preview.servings}인분</Text>
        <Text style={styles.reason}>{preview.reason}</Text>
      </View>
      {preview.status === 'REVIEW_REQUIRED' && <View style={styles.card}>
        <Text style={styles.ingredientName}>확인할 재료</Text>
        {preview.needsReview?.map(name => <Text key={name} style={styles.step}>· {name}</Text>)}
        <TouchableOpacity onPress={() => navigation.navigate('FridgeScreen')} style={styles.secondary}>
          <Text style={styles.secondaryText}>냉장고에서 단위 확인하기</Text></TouchableOpacity>
      </View>}
      {preview.status === 'NO_VARIANT' && <View style={styles.card}>
        <Text style={styles.ingredientName}>필요한 양을 맞추지 못한 재료</Text>
        {preview.ingredients?.filter(row => row.missing > 0).map(row => <Text key={row.name} style={styles.step}>
          · {row.name} {row.missing}{row.unit} 부족</Text>)}
      </View>}
      {preview.status === 'READY' && <>
        {originalMissingCount !== null && <View style={styles.comparison}>
          <View style={styles.comparisonSide}><Text style={styles.comparisonLabel}>원본대로 만들면</Text>
            <Text style={styles.comparisonValue}>부족 {originalMissingCount}종류</Text></View>
          <Text style={styles.comparisonArrow}>→</Text>
          <View style={styles.comparisonSide}><Text style={styles.comparisonLabel}>바꿔 만들면</Text>
            <Text style={styles.comparisonValue}>부족 {adaptedMissingCount}종류</Text></View>
        </View>}
        <Text style={styles.section}>원본에서 바뀐 재료</Text>
        <View style={styles.card}><Text style={styles.change}>{preview.change?.from} → {preview.change?.to}</Text>
          <Text style={styles.small}>{preview.change?.reason}</Text></View>
        <Text style={styles.section}>필요한 재료</Text>
        <View style={styles.card}>{preview.ingredients?.map(row => <View key={`${row.name}-${row.unit}`} style={styles.ingredientRow}>
          <View><Text style={styles.ingredientName}>{row.name} · {row.quantity}{row.unit}</Text>
            <Text style={styles.small}>{savedId ? '확정 당시 냉장고' : '냉장고'} {row.stock}{row.unit}{row.reserved ? ` · 다른 요리 계획 ${row.reserved}${row.unit}` : ''}</Text>
            {row.listed > 0 && <Text style={styles.small}>기존 장보기 목록에 {row.listed}{row.unit}</Text>}</View>
          <Text style={[styles.amount, row.missing > 0 && styles.missing]}>{!row.missing ? '충분'
            : row.toBuy ? `새로 ${row.toBuy}${row.unit}` : '기존 목록에 있음'}</Text>
        </View>)}</View>
        <Text style={styles.section}>바뀐 조리 순서</Text>
        <View style={styles.card}>{preview.steps?.map((step, index) => <Text key={index} style={styles.step}>{index + 1}. {step}</Text>)}</View>
        {!!preview.sourceSteps && <>
          <TouchableOpacity onPress={() => setShowOriginal(value => !value)} style={styles.textButton}>
            <Text style={styles.link}>{showOriginal ? '원본 조리법 접기' : '원본 재료·조리법 비교하기'}</Text>
          </TouchableOpacity>
          {showOriginal && <View style={styles.card}>
            <Text style={styles.ingredientName}>원본 재료와 기준량</Text>
            {preview.sourceLines?.map(row => <Text key={`${row.name}-${row.unit}`} style={styles.step}>
              · {row.name} {row.quantity}{row.unit}{row.missing ? ` · ${row.missing}${row.unit} 부족` : ' · 충분'}</Text>)
              || <Text style={styles.step}>{preview.sourceIngredients}</Text>}
            <Text style={styles.ingredientName}>원본 조리 순서</Text>
            <Text style={styles.step}>{preview.sourceSteps}</Text>
          </View>}
        </>}
        {!savedId && <>
          {!hasMissing && <TouchableOpacity disabled={saving} onPress={() => confirm('MAKE_NOW')} style={[styles.primary, saving && styles.disabled]}>
            <Text style={styles.primaryText}>이대로 만들기</Text></TouchableOpacity>}
          {hasMissing && <TouchableOpacity disabled={saving} onPress={() => confirm('ADD_TO_SHOPPING')} style={styles.primary}>
            <Text style={styles.primaryText}>{hasNewPurchase ? '필요한 것 장보기에 담기' : '기존 장보기 목록과 연결하기'}</Text></TouchableOpacity>
          }
        </>}
        {!!savedId && <TouchableOpacity onPress={goToCook} style={styles.primary}>
          <Text style={styles.primaryText}>요리 후 사용한 재료 정리</Text></TouchableOpacity>}
      </>}
    </>}
    {!!(preview?.sourceRecipeId || recipeId) && <TouchableOpacity onPress={goToOriginal} style={styles.textButton}><Text style={styles.link}>원본 레시피 보기</Text></TouchableOpacity>}
    {!savedId && !!(preview?.sourceRecipeId || recipeId) && <TouchableOpacity onPress={goToShopping} style={styles.textButton}><Text style={styles.link}>원본 재료로 장보기</Text></TouchableOpacity>}
    {!!savedId && <TouchableOpacity onPress={deleteSaved} style={styles.textButton}><Text style={styles.deleteText}>저장한 변형 삭제</Text></TouchableOpacity>}
  </ScrollView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F7F7F2' },
  content: { padding: 20, paddingBottom: 42 },
  kicker: { color: '#718273', fontSize: 10, fontWeight: '800', letterSpacing: 1.2 },
  title: { color: '#202923', fontSize: 23, fontWeight: '800', marginTop: 7 },
  description: { color: '#68766B', fontSize: 12, lineHeight: 19, marginTop: 8, marginBottom: 16 },
  label: { color: '#202923', fontSize: 14, fontWeight: '800', marginTop: 14, marginBottom: 9 },
  options: { flexDirection: 'row', gap: 7 },
  option: { flex: 1, borderRadius: 11, paddingVertical: 11, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E4E9E2', alignItems: 'center' },
  modeRow: { flexDirection: 'row', gap: 8 },
  mode: { flex: 1, borderRadius: 11, paddingVertical: 13, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E4E9E2', alignItems: 'center' },
  selected: { backgroundColor: '#E8EFE4', borderColor: GREEN },
  optionText: { color: '#536253', fontSize: 12, fontWeight: '700' },
  selectedText: { color: GREEN },
  hint: { color: '#879188', fontSize: 11, marginTop: 9 },
  primary: { backgroundColor: GREEN, borderRadius: 13, alignItems: 'center', paddingVertical: 15, marginTop: 16 },
  primaryText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  secondary: { backgroundColor: '#E8EFE4', borderRadius: 13, alignItems: 'center', paddingVertical: 15, marginTop: 9 },
  secondaryText: { color: GREEN, fontSize: 13, fontWeight: '800' },
  disabled: { opacity: 0.5 },
  state: { marginTop: 22, alignItems: 'center', gap: 8 },
  stateText: { color: '#718273', fontSize: 12 },
  notice: { backgroundColor: '#FFF5EB', borderRadius: 13, padding: 15, marginTop: 18 },
  noticeText: { color: '#84583B', lineHeight: 19, fontSize: 12 },
  card: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E7E9E2', borderRadius: 16, padding: 16, marginTop: 12 },
  badge: { color: GREEN, fontSize: 11, fontWeight: '800' },
  variantTitle: { color: '#202923', fontSize: 19, fontWeight: '800', marginTop: 5 },
  origin: { color: '#7C857F', fontSize: 11, marginTop: 4 },
  reason: { color: '#536253', fontSize: 12, lineHeight: 18, marginTop: 10 },
  section: { color: '#202923', fontSize: 16, fontWeight: '800', marginTop: 20 },
  comparison: { marginTop: 12, padding: 14, borderRadius: 16, backgroundColor: '#E8EFE4', flexDirection: 'row', alignItems: 'center' },
  comparisonSide: { flex: 1, alignItems: 'center' },
  comparisonLabel: { color: '#536253', fontSize: 11 },
  comparisonValue: { color: '#315B43', fontSize: 14, fontWeight: '800', marginTop: 5 },
  comparisonArrow: { color: '#718273', fontSize: 20, fontWeight: '700' },
  change: { color: GREEN, fontSize: 14, fontWeight: '800' },
  small: { color: '#7C857F', fontSize: 11, lineHeight: 17, marginTop: 4 },
  ingredientRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: '#F0F2ED' },
  ingredientName: { color: '#202923', fontSize: 13, fontWeight: '700' },
  amount: { color: GREEN, fontSize: 11, fontWeight: '800' },
  missing: { color: '#A6633D' },
  step: { color: '#536253', fontSize: 13, lineHeight: 20, marginBottom: 11 },
  textButton: { alignItems: 'center', paddingVertical: 12, marginTop: 6 },
  link: { color: GREEN, fontSize: 12, fontWeight: '700' },
  deleteText: { color: '#A6633D', fontSize: 12, fontWeight: '700' },
});
