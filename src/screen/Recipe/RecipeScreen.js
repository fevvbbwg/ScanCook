import React, { useEffect, useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  FlatList,
} from "react-native";
import Ionicons from 'react-native-vector-icons/Ionicons';
import { API_BASE_URL } from '../../config';
import { authenticatedFetch } from '../../authenticatedFetch';
import BottomNav from '../../components/BottomNav';
import ImageWithFallback from '../../components/ImageWithFallback';
import { getDiscoverSections } from '../../utils/recipeCategories';
import { fetchWithTimeout } from '../../utils/fetchWithTimeout';

export default function RecipeScreen({ route, navigation }) {
  const { userID } = route.params || {};
  const [ingredients, setIngredients] = useState([]);
  const [seasonalRecipes, setSeasonalRecipes] = useState([]);
  const [adaptableRecipes, setAdaptableRecipes] = useState([]);
  const [categories, setCategories] = useState({
    fruit: [],
    meat: [],
    fish: [],
  });
  const [loading, setLoading] = useState(true);
  const [inventoryError, setInventoryError] = useState(false);
  const [recipeError, setRecipeError] = useState(false);
  const [inventoryRefreshing, setInventoryRefreshing] = useState(false);
  const [recipesRefreshing, setRecipesRefreshing] = useState(false);

  // 🧊 내 식자재 불러오기
  const fetchIngredients = useCallback(async () => {
    setInventoryRefreshing(true);
    setInventoryError(false);
    try {
      const res = await authenticatedFetch(`${API_BASE_URL}/api/ingredient/list?userID=${encodeURIComponent(userID)}`);
      if (!res.ok) throw new Error('재료를 불러오지 못했습니다.');
      setIngredients(await res.json());
    } catch {
      setInventoryError(true);
    } finally {
      setInventoryRefreshing(false);
    }
  }, [userID]);

  // 분류별 레시피는 한 번 요청하고 화면 섹션별로 나눈다.
  const fetchDiscoverRecipes = useCallback(async () => {
    setRecipesRefreshing(true);
    setRecipeError(false);
    try {
      const response = await fetchWithTimeout(`${API_BASE_URL}/api/ai/recipes/categorized`);
      if (!response.ok) throw new Error('레시피를 불러오지 못했습니다.');
      const sections = getDiscoverSections(await response.json());

      setSeasonalRecipes(sections.seasonal);
      setCategories({
        meat: sections.meat,
        fish: sections.fish,
        fruit: sections.fruit,
      });
    } catch {
      setRecipeError(true);
    } finally {
      setRecipesRefreshing(false);
    }
  }, []);

  const fetchAdaptableRecipes = useCallback(async () => {
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}/api/recipe-adaptations/available`);
      if (response.ok) {
        const rows = await response.json();
        setAdaptableRecipes(Array.isArray(rows) ? rows : []);
      }
    } catch { setAdaptableRecipes([]); }
  }, []);

  // 🔄 데이터 로드
  useEffect(() => {
    const loadData = async () => {
      await Promise.all([fetchIngredients(), fetchDiscoverRecipes(), fetchAdaptableRecipes()]);
      setLoading(false);
    };
    loadData();
  }, [fetchIngredients, fetchDiscoverRecipes, fetchAdaptableRecipes]);

  if (loading) return <ActivityIndicator style={styles.loadingIndicator} size="large" />;

  // 🔹 카테고리 섹션 렌더
  const renderCategorySection = (title, data, type) => (
    data.length > 0 ?
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text style={styles.subtitle}>{title}</Text>

        <TouchableOpacity
          onPress={() => navigation.navigate("MoreRecipesScreen", { section: type })}
        >
          <Text style={styles.moreText}>더보기 ▸</Text>
        </TouchableOpacity>
      </View>

      <FlatList
          data={data}
          keyExtractor={(item, idx) => idx.toString()}
          horizontal
          showsHorizontalScrollIndicator={false}
          renderItem={({ item }) => {
            const id =
              item.rcpSno ??
              item.id ??
              item.recipeId ??
              item.recipe_id;

            const recipeTitle = item.rcpTtl || item.title || "제목 없음";
            const image = item.rcpImgUrl || item.imgUrl || item.imageUrl;

            return (
              <TouchableOpacity
                style={styles.recipeCard}
                onPress={() => navigation.navigate("RecipeDetail", { id })}
              >
                <ImageWithFallback uri={image} style={styles.recipeImg} />
                <Text style={styles.recipeTitle} numberOfLines={1}>
                  {recipeTitle}
                </Text>
              </TouchableOpacity>
            );
          }}
        />
    </View>
    : null
  );

  return (
    <View style={styles.root}>
    <ScrollView style={styles.screen} contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
      <Text style={styles.kicker}>DISCOVER</Text>
      <Text style={styles.title}>레시피</Text>
      <Text style={styles.pageIntro}>오늘 먹고 싶은 메뉴를 찾아보세요.</Text>

      {inventoryError && <View style={styles.loadNotice}><Text style={styles.loadNoticeText}>냉장고 재료를 불러오지 못했어요.</Text><TouchableOpacity onPress={fetchIngredients} disabled={inventoryRefreshing}><Text style={styles.retryLink}>{inventoryRefreshing ? '불러오는 중…' : '다시 불러오기'}</Text></TouchableOpacity></View>}
      {recipeError && <View style={styles.loadNotice}><Text style={styles.loadNoticeText}>레시피를 불러오지 못했어요.</Text><TouchableOpacity onPress={fetchDiscoverRecipes} disabled={recipesRefreshing}><Text style={styles.retryLink}>{recipesRefreshing ? '불러오는 중…' : '다시 불러오기'}</Text></TouchableOpacity></View>}

      <View style={styles.pantryCard}>
        <View style={styles.pantryHeader}><View><Text style={styles.pantryEyebrow}>MY INGREDIENTS</Text><Text style={styles.pantryTitle}>내 냉장고 속 재료</Text></View><View style={styles.pantryIcon}><Ionicons name="leaf-outline" size={19} color="#315B43" /></View></View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.ingredientList}>
          {ingredients.length > 0 ? ingredients.map((item, idx) => <View key={idx} style={styles.ingredientBtn}><Text style={styles.ingredientText}>{item.name}</Text></View>) : <Text style={styles.emptyText}>{inventoryError ? '재료 목록을 불러오지 못했어요.' : '냉장고에 재료를 추가해 보세요.'}</Text>}
        </ScrollView>
        <TouchableOpacity style={styles.recommendBtn} onPress={() => inventoryError ? fetchIngredients() : navigation.navigate(ingredients.length ? "RecommendScreen" : "FridgeScreen", { userID })}>
          <Text style={styles.recommendText}>{inventoryError ? '재료 다시 불러오기' : ingredients.length ? '이 재료로 메뉴 추천받기' : '내 냉장고 확인하기'}</Text><Ionicons name="arrow-forward" size={17} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      <View style={styles.actionRow}>
        <TouchableOpacity style={styles.actionCard} onPress={() => navigation.navigate("MyCookbookScreen")}><View style={styles.actionIcon}><Ionicons name="bookmark-outline" size={19} color="#315B43" /></View><Text style={styles.actionTitle}>나만의 레시피</Text><Text style={styles.actionSub}>직접 만든 요리 보기</Text></TouchableOpacity>
        <TouchableOpacity style={styles.actionCard} onPress={() => navigation.navigate("CustomRecipeScreen", { userID })}><View style={[styles.actionIcon, styles.secondaryActionIcon]}><Ionicons name="add-outline" size={20} color="#B86D32" /></View><Text style={styles.actionTitle}>레시피 만들기</Text><Text style={styles.actionSub}>나만의 요리 기록</Text></TouchableOpacity>
      </View>

      {adaptableRecipes.length > 0 && <View style={styles.section}>
        <Text style={styles.subtitle}>냉장고 맞춤 레시피</Text>
        <Text style={styles.adaptIntro}>재료를 바꾸고 조리 순서까지 비교할 수 있어요.</Text>
        <FlatList horizontal showsHorizontalScrollIndicator={false} data={adaptableRecipes}
          keyExtractor={item => String(item.id)} renderItem={({ item }) => (
            <TouchableOpacity style={styles.recipeCard} onPress={() => navigation.navigate('RecipeDetail', { id: item.id, type: 'standard' })}>
              <ImageWithFallback uri={item.imageUrl} style={styles.recipeImg} />
              <Text style={styles.recipeTitle} numberOfLines={1}>{item.title}</Text>
            </TouchableOpacity>
          )} />
      </View>}

      {!recipeError && !seasonalRecipes.length && !categories.meat.length && !categories.fish.length && !categories.fruit.length ? <View style={styles.recipeEmpty}><View style={styles.recipeEmptyIcon}><Ionicons name="book-outline" size={27} color="#315B43" /></View><Text style={styles.recipeEmptyTitle}>어떤 요리를 만들까요?</Text><Text style={styles.recipeEmptyCopy}>나만의 레시피를 기록하고 다시 꺼내 보세요.</Text><TouchableOpacity style={styles.recipeEmptyButton} onPress={() => navigation.navigate('CustomRecipeScreen', { userID })}><Text style={styles.recipeEmptyButtonText}>레시피 만들기</Text><Ionicons name="arrow-forward" size={15} color="#315B43" /></TouchableOpacity></View> : null}
      {renderCategorySection("재료별 요리", seasonalRecipes, "seasonal")}
      {renderCategorySection("고기 요리", categories.meat, "meat")}
      {renderCategorySection("생선 요리", categories.fish, "fish")}
      {renderCategorySection("과일 요리", categories.fruit, "fruit")}
      <View style={styles.bottomSpacer} />
    </ScrollView>
    <BottomNav navigation={navigation} userID={userID} active="RecipeScreen" />
    </View>
  );
}

const styles = StyleSheet.create({
  loadingIndicator: { flex: 1 },
  secondaryActionIcon: { backgroundColor: '#FBEBDD' },
  bottomSpacer: { height: 30 },
  root: { flex: 1, backgroundColor: '#F7F7F2' },
  screen: { flex: 1, backgroundColor: '#F7F7F2' }, container: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 40 },
  kicker: { color: '#718273', fontWeight: '800', letterSpacing: 1.4, fontSize: 10 }, title: { color: '#202923', fontSize: 28, fontWeight: '800', letterSpacing: -0.8, marginTop: 6 }, pageIntro: { color: '#7C857F', fontSize: 13, marginTop: 5, marginBottom: 18 },
  pantryCard: { backgroundColor: '#FFFFFF', borderRadius: 20, padding: 16, borderWidth: 1, borderColor: '#E7E9E2' }, pantryHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, pantryEyebrow: { color: '#879487', fontSize: 9, fontWeight: '800', letterSpacing: 1.2 }, pantryTitle: { color: '#202923', fontSize: 16, fontWeight: '800', marginTop: 5 }, pantryIcon: { height: 38, width: 38, borderRadius: 13, backgroundColor: '#E8EFE4', alignItems: 'center', justifyContent: 'center' }, ingredientList: { paddingVertical: 14, gap: 7 },
  ingredientBtn: { backgroundColor: '#EDF2EA', borderRadius: 11, paddingHorizontal: 12, paddingVertical: 8, marginRight: 6 }, ingredientText: { color: '#315B43', fontWeight: '700', fontSize: 12 },
  recommendBtn: { backgroundColor: '#315B43', borderRadius: 13, paddingHorizontal: 14, paddingVertical: 13, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, recommendText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 11 }, actionCard: { flex: 1, padding: 13, backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: '#E7E9E2' }, actionIcon: { width: 34, height: 34, borderRadius: 12, backgroundColor: '#E8EFE4', alignItems: 'center', justifyContent: 'center', marginBottom: 9 }, actionTitle: { fontSize: 12, fontWeight: '700', color: '#202923' }, actionSub: { fontSize: 10, color: '#7C857F', marginTop: 3 },
  section: { backgroundColor: 'transparent', marginTop: 23 },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: 'center',
    marginBottom: 8,
  },
  subtitle: { fontSize: 17, color: '#202923', fontWeight: '800', letterSpacing: -0.3 }, moreText: { color: '#315B43', fontSize: 11, fontWeight: '700' },
  adaptIntro: { color: '#7C857F', fontSize: 11, marginTop: 5, marginBottom: 11 },
  recipeCard: { width: 132, marginRight: 10, backgroundColor: '#FFFFFF', borderRadius: 15, overflow: 'hidden', borderWidth: 1, borderColor: '#E7E9E2' },
  recipeEmpty: { marginTop: 25, padding: 25, borderRadius: 20, backgroundColor: '#E8EFE4', alignItems: 'center' },
  loadNotice: { marginBottom: 10, padding: 12, borderRadius: 12, backgroundColor: '#FFF5E8', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  loadNoticeText: { color: '#76572C', fontSize: 12 },
  retryLink: { color: '#315B43', fontSize: 12, fontWeight: '700' },
  recipeEmptyIcon: { width: 56, height: 56, borderRadius: 18, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  recipeEmptyTitle: { marginTop: 13, color: '#202923', fontSize: 16, fontWeight: '800' },
  recipeEmptyCopy: { marginTop: 6, color: '#718273', fontSize: 12, textAlign: 'center' },
  recipeEmptyButton: { marginTop: 16, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 11, backgroundColor: '#FFFFFF', flexDirection: 'row', gap: 7, alignItems: 'center' },
  recipeEmptyButtonText: { color: '#315B43', fontSize: 12, fontWeight: '700' },
  recipeImg: { width: '100%', height: 94, borderRadius: 0 },
  noImg: {
    width: '100%', height: 94, backgroundColor: '#E9EDE6',
    justifyContent: "center",
    alignItems: "center",
  },
  noImgText: { color: '#879487', fontSize: 11 }, recipeTitle: { marginTop: 0, padding: 10, fontSize: 12, fontWeight: '700', color: '#202923' }, emptyText: { color: '#7C857F', fontSize: 12, paddingVertical: 5 },
});
