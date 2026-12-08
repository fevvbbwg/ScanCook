import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { API_BASE_URL } from '../../config';
import { authenticatedFetch } from '../../authenticatedFetch';
import { getRecipeAvailability } from '../../utils/recipeIngredients';
import ImageWithFallback from '../../components/ImageWithFallback';

const GREEN = '#315B43';

export default function RecommendScreen({ route, navigation }) {
  const [userID, setUserID] = useState(route.params?.userID || '');
  const [ingredients, setIngredients] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [recipes, setRecipes] = useState([]);
  const [loadingIngredients, setLoadingIngredients] = useState(true);
  const [loadingRecipes, setLoadingRecipes] = useState(false);
  const [ingredientError, setIngredientError] = useState(false);
  const [recipeError, setRecipeError] = useState(false);
  const [hasRequested, setHasRequested] = useState(false);

  const fetchIngredients = useCallback(async () => {
    setLoadingIngredients(true);
    setIngredientError(false);
    try {
      const requestedUserID = route.params?.userID;
      const activeUserID = (!requestedUserID || requestedUserID === '정보 없음')
        ? await AsyncStorage.getItem('userID')
        : requestedUserID;
      if (!activeUserID) throw new Error('로그인이 필요합니다.');
      setUserID(activeUserID);
      const response = await authenticatedFetch(`${API_BASE_URL}/api/ingredient/list?userID=${encodeURIComponent(activeUserID)}`);
      if (!response.ok) throw new Error('냉장고 재료를 불러오지 못했습니다.');
      const rows = await response.json();
      setIngredients(Array.isArray(rows) ? rows.map((item, index) => ({ ...item, _key: String(item.id ?? `${item.name || 'ingredient'}-${index}`) })) : []);
    } catch (error) {
      console.log('식재료를 불러오지 못했습니다:', error?.message || error);
      setIngredientError(true);
    } finally {
      setLoadingIngredients(false);
    }
  }, [route.params?.userID]);

  useEffect(() => { fetchIngredients(); }, [fetchIngredients]);

  const toggleSelect = (id) => {
    if (selectedIds.includes(id)) setSelectedIds(current => current.filter(value => value !== id));
    else if (selectedIds.length >= 50) Alert.alert('재료는 50개까지 선택할 수 있어요', '필요한 재료를 50개 이하로 골라 주세요.');
    else setSelectedIds(current => current.includes(id) ? current : [...current, id]);
    setRecipes([]);
    setHasRequested(false);
    setRecipeError(false);
  };

  const fetchRecommend = async () => {
    const selectedNames = ingredients.filter(item => selectedIds.includes(item._key)).map(item => item.name).filter(Boolean);
    if (!selectedNames.length) return;

    setLoadingRecipes(true);
    setHasRequested(true);
    setRecipeError(false);
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}/api/ai/recipes/by-ingredients`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(selectedNames),
        timeoutMs: 20000,
      });
      if (!response.ok) throw new Error('레시피를 찾지 못했습니다.');
      const rows = await response.json();
      setRecipes(Array.isArray(rows) ? [...rows].sort((a, b) => {
        const aState = getRecipeAvailability(a, ingredients);
        const bState = getRecipeAvailability(b, ingredients);
        return aState.missing.length - bState.missing.length
          || aState.uncertain.length - bState.uncertain.length
          || bState.expiring.length - aState.expiring.length;
      }) : []);
    } catch (error) {
      console.log('재료별 레시피 추천에 실패했습니다:', error?.message || error);
      setRecipeError(true);
      setRecipes([]);
    } finally {
      setLoadingRecipes(false);
    }
  };

  const renderRecipe = ({ item }) => {
    const { owned, missing, uncertain, expiring, hasIngredientList } = getRecipeAvailability(item, ingredients);
    return (
    <TouchableOpacity style={styles.recipeCard} activeOpacity={0.88} onPress={() => navigation.navigate('RecipeDetail', { id: item.rcpSno, type: 'standard' })}>
      <ImageWithFallback uri={item.rcpImgUrl} style={styles.recipeImage} />
      <View style={styles.recipeInfo}>
        <Text style={styles.recipeTitle} numberOfLines={2}>{item.rcpTtl || '추천 레시피'}</Text>
        <Text style={styles.recipeMeta} numberOfLines={2}>{!hasIngredientList ? '재료 정보 확인 필요' : owned.length ? `보유: ${owned.slice(0, 3).join(', ')}${owned.length > 3 ? ' 외' : ''}` : '보유 재료 없음'}</Text>
        <Text style={[styles.recipeMeta, missing.length ? styles.missingText : styles.readyText]} numberOfLines={2}>
          {!hasIngredientList ? '상세에서 재료를 확인해 주세요' : missing.length ? `부족: ${missing.slice(0, 3).join(', ')}${missing.length > 3 ? ` 외 ${missing.length - 3}개` : ''}` : uncertain.length ? `수량 확인 필요: ${uncertain.slice(0, 3).join(', ')}` : '필요한 재료와 수량을 보유 중이에요'}
        </Text>
        {expiring.length > 0 && <Text style={styles.expiringText} numberOfLines={1}>먼저 쓰기 좋은 재료: {expiring.join(', ')}</Text>}
      </View>
      <Ionicons name="chevron-forward" size={18} color="#7C857F" />
    </TouchableOpacity>
    );
  };

  const selectedCount = selectedIds.length;

  return (
    <FlatList
      data={recipes}
      keyExtractor={(item, index) => String(item.rcpSno || index)}
      renderItem={renderRecipe}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      ListHeaderComponent={(
        <>
          <Text style={styles.kicker}>PERSONALIZED MENU</Text>
          <Text style={styles.title}>냉장고 재료로 추천받기</Text>
          <Text style={styles.subtitle}>가지고 있는 재료를 골라 만들 수 있는 요리를 찾아보세요.</Text>

          <View style={styles.sectionHeading}><Text style={styles.sectionTitle}>내 냉장고</Text><Text style={styles.count}>{ingredients.length}개</Text></View>

          {loadingIngredients ? (
            <View style={styles.stateCard}><ActivityIndicator color={GREEN} /><Text style={styles.stateText}>재료 목록을 불러오고 있어요</Text></View>
          ) : ingredientError ? (
            <View style={styles.stateCard}><Ionicons name="cloud-offline-outline" size={22} color={GREEN} /><Text style={styles.stateText}>냉장고 목록을 불러오지 못했어요</Text><TouchableOpacity onPress={fetchIngredients}><Text style={styles.retry}>다시 불러오기</Text></TouchableOpacity></View>
          ) : ingredients.length === 0 ? (
            <View style={styles.stateCard}><Ionicons name="cube-outline" size={22} color={GREEN} /><Text style={styles.stateTitle}>냉장고가 비어 있어요</Text><Text style={styles.stateText}>재료를 먼저 등록하면 맞춤 추천을 받을 수 있어요.</Text><TouchableOpacity style={styles.fridgeButton} onPress={() => navigation.navigate('FridgeScreen', { userID })}><Text style={styles.fridgeButtonText}>냉장고에 재료 추가하기</Text></TouchableOpacity></View>
          ) : (
            <View style={styles.ingredientBox}>
              <View style={styles.chips}>
                {ingredients.map((item, index) => {
                  const id = item._key || `${item.name}-${index}`;
                  const isSelected = selectedIds.includes(id);
                  return <TouchableOpacity key={id} style={[styles.chip, isSelected && styles.chipSelected]} onPress={() => toggleSelect(id)}><Ionicons name={isSelected ? 'checkmark-circle' : 'ellipse-outline'} size={15} color={isSelected ? '#FFFFFF' : '#829083'} /><Text style={[styles.chipText, isSelected && styles.chipTextSelected]}>{item.name || '이름 없는 재료'}</Text></TouchableOpacity>;
                })}
              </View>
              <Text style={styles.selectionHint}>{selectedCount ? `${selectedCount}개 재료를 선택했어요` : '재료를 눌러 선택해 주세요'}</Text>
            </View>
          )}

          {ingredients.length > 0 && !ingredientError && !loadingIngredients && <TouchableOpacity disabled={!selectedCount || loadingRecipes} style={[styles.recommendButton, (!selectedCount || loadingRecipes) && styles.disabledButton]} onPress={fetchRecommend}>{loadingRecipes ? <ActivityIndicator color="#FFFFFF" /> : <><Ionicons name="sparkles-outline" size={17} color="#FFFFFF" /><Text style={styles.recommendText}>선택한 재료로 추천받기</Text></>}</TouchableOpacity>}

          {loadingRecipes && <View style={styles.resultState}><ActivityIndicator color={GREEN} /><Text style={styles.stateText}>재료가 들어간 레시피를 찾고 있어요</Text></View>}
          {!loadingRecipes && recipeError && <View style={styles.resultState}><Text style={styles.stateText}>추천을 불러오지 못했어요. 다시 시도해 주세요.</Text><TouchableOpacity onPress={fetchRecommend}><Text style={styles.retry}>다시 추천받기</Text></TouchableOpacity></View>}
          {!loadingRecipes && !recipeError && hasRequested && recipes.length === 0 && <View style={styles.resultState}><Text style={styles.stateTitle}>아직 추천 결과가 없어요</Text><Text style={styles.stateText}>재료를 더 선택하거나 다른 조합으로 시도해 보세요.</Text></View>}
          {!loadingRecipes && recipes.length > 0 && <Text style={styles.resultHeading}>추천 레시피 <Text style={styles.count}>{recipes.length}</Text></Text>}
        </>
      )}
    />
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 36, backgroundColor: '#F7F7F2', flexGrow: 1 },
  kicker: { color: '#718273', fontWeight: '800', letterSpacing: 1.4, fontSize: 10 },
  title: { fontSize: 25, fontWeight: '800', letterSpacing: -0.6, color: '#202923', marginTop: 6 },
  subtitle: { fontSize: 12, lineHeight: 18, color: '#7C857F', marginTop: 5, marginBottom: 20 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: '#202923' },
  count: { color: GREEN, fontSize: 12, fontWeight: '700' },
  ingredientBox: { borderRadius: 17, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E7E9E2', padding: 13 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 9, paddingHorizontal: 11, borderRadius: 12, backgroundColor: '#F4F6F1', borderWidth: 1, borderColor: '#E7E9E2' },
  chipSelected: { backgroundColor: GREEN, borderColor: GREEN },
  chipText: { color: '#536253', fontWeight: '700', fontSize: 12 },
  chipTextSelected: { color: '#FFFFFF' },
  selectionHint: { marginTop: 12, color: '#7C857F', fontSize: 11 },
  stateCard: { alignItems: 'center', padding: 22, borderRadius: 17, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E7E9E2' },
  stateTitle: { color: '#202923', fontSize: 14, fontWeight: '800', marginTop: 10 },
  stateText: { color: '#7C857F', fontSize: 11, textAlign: 'center', marginTop: 8 },
  retry: { color: GREEN, fontSize: 12, fontWeight: '700', marginTop: 10 },
  fridgeButton: { backgroundColor: GREEN, borderRadius: 12, paddingHorizontal: 15, paddingVertical: 10, marginTop: 14 },
  fridgeButtonText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  recommendButton: { minHeight: 49, borderRadius: 14, backgroundColor: GREEN, marginTop: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  disabledButton: { opacity: 0.45 },
  recommendText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  resultHeading: { color: '#202923', fontSize: 17, fontWeight: '800', marginTop: 23, marginBottom: 10 },
  resultState: { alignItems: 'center', paddingVertical: 20 },
  recipeCard: { flexDirection: 'row', alignItems: 'center', marginTop: 10, padding: 10, borderRadius: 15, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E7E9E2' },
  recipeImage: { width: 70, height: 70, borderRadius: 11, backgroundColor: '#E9EDE6' },
  imageFallback: { alignItems: 'center', justifyContent: 'center' },
  recipeInfo: { flex: 1, marginHorizontal: 11 },
  recipeTitle: { color: '#202923', fontSize: 13, lineHeight: 18, fontWeight: '700' },
  recipeMeta: { color: '#7C857F', fontSize: 10, marginTop: 5 },
  missingText: { color: '#A6633D' },
  readyText: { color: GREEN, fontWeight: '700' },
  expiringText: { color: '#9A682A', fontSize: 10, marginTop: 5 },
});
