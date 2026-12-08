import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  View, Text, FlatList, TouchableOpacity,
  StyleSheet, ActivityIndicator, Dimensions
} from 'react-native';
import { useRoute, useNavigation } from '@react-navigation/native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { API_BASE_URL } from '../../config';
import ImageWithFallback from '../../components/ImageWithFallback';
import { fetchWithTimeout } from '../../utils/fetchWithTimeout';
import { getDiscoverSection } from '../../utils/recipeCategories';

const screenWidth = Dimensions.get('window').width;
const cardWidth = (screenWidth - 40) / 2 - 10;

const MoreRecipesScreen = () => {
  const route = useRoute();
  const navigation = useNavigation();
  const { section = 'today' } = route.params || {};

  const [recipes, setRecipes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const requestSequence = useRef(0);

  // 🔥 카테고리명 매핑
  const sectionTitleMap = {
    today: "추천 레시피",
    popular: "추천수 많은 레시피",
    simple: "간단요리",
    seasonal: "재료별 요리",
    diet: "가벼운 한 끼",
    meat: "고기 요리",
    fish: "생선 요리",
    fruit: "과일 요리",
    noodle: "면요리",
    soup: "국/찌개",
    salad: "샐러드",
    side: "반찬 요리",
  };

  const sectionTitle = sectionTitleMap[section] || "레시피";

  // 🔥 URL 생성 (today/popular는 pagination)
  const getApiUrl = useCallback(() => {

    if (section === "today") {
      return `${API_BASE_URL}/api/recipes/today-more?page=1&size=24`;
    }

    if (section === "popular") {
      return `${API_BASE_URL}/api/recipes/popular-more?page=1&size=24`;
    }

    // 🔥 카테고리별 전체 리스트
    switch (section) {
      case "simple": case "seasonal": case "diet": case "meat": case "fish": case "fruit":
        return `${API_BASE_URL}/api/ai/recipes/categorized`;
      default:
        return ``;
    }

  }, [section]);

  const fetchRecipes = useCallback(async () => {
    const requestId = ++requestSequence.current;
    setLoading(true);
    setLoadError(false);
    try {
      const url = getApiUrl();
      if (!url) throw new Error('지원하지 않는 레시피 분류입니다.');
      const response = await fetchWithTimeout(url);
      if (!response.ok) throw new Error('레시피를 불러오지 못했습니다.');
      const data = await response.json();
      if (requestId !== requestSequence.current) return;
      if (Array.isArray(data)) {
        setRecipes(data);
      } else {
        setRecipes(getDiscoverSection(data, section));
      }
    } catch (error) {
      if (requestId === requestSequence.current) setLoadError(true);
    } finally {
      if (requestId === requestSequence.current) setLoading(false);
    }
  }, [getApiUrl, section]);

  useEffect(() => {
    fetchRecipes();
    return () => { requestSequence.current += 1; };
  }, [fetchRecipes]);

  // 안전한 id 처리
  const getRecipeId = (item) =>
    item.rcpSno ?? item.id ?? item.recipeId ?? item.recipe_id;

  const getImage = (item) =>
    item.rcpImgUrl ?? item.imgUrl ?? item.imageUrl ?? item.image ?? null;

  const getKey = (item, index) =>
    `${item.rcpSno ?? item.id ?? item.rcpTtl ?? item.title ?? 'recipe'}-${index}`;

  // 로딩 화면
  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#007bff" />
        <Text>불러오는 중...</Text>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      {/* 헤더 */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color="#000" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{sectionTitle}</Text>
        <View style={styles.headerSpacer} />
      </View>

      {/* 레시피 리스트 */}
      <FlatList
        data={recipes}
        keyExtractor={getKey}
        numColumns={2}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => {
          const img = getImage(item);
          const title = item.rcpTtl || item.title;

          return (
            <TouchableOpacity
              style={styles.card}
              onPress={() =>
                navigation.navigate("RecipeDetail", { id: getRecipeId(item) })
              }
            >
              <ImageWithFallback uri={img} style={styles.image} />
              <Text style={styles.title}>{title}</Text>
            </TouchableOpacity>
          );
        }}
        ListEmptyComponent={(
          <View style={styles.emptyState}>
            <Ionicons name={loadError ? 'cloud-offline-outline' : 'restaurant-outline'} size={28} color="#315B43" />
            <Text style={styles.emptyTitle}>{loadError ? '레시피를 불러오지 못했어요' : '아직 레시피가 없어요'}</Text>
            <Text style={styles.emptyCopy}>{loadError ? '연결을 확인하고 다시 시도해 주세요.' : '다른 재료별 요리도 둘러보세요.'}</Text>
            {loadError && <TouchableOpacity style={styles.retryButton} onPress={fetchRecipes}><Text style={styles.retryText}>다시 불러오기</Text></TouchableOpacity>}
          </View>
        )}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
  headerSpacer: { width: 24 },
  emptyState: { alignItems: 'center', padding: 32, margin: 20, backgroundColor: '#F7F7F2', borderRadius: 16 },
  emptyTitle: { color: '#202923', fontSize: 15, fontWeight: '700', marginTop: 10 },
  emptyCopy: { color: '#7C857F', fontSize: 12, textAlign: 'center', marginTop: 5 },
  retryButton: { marginTop: 14, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10, backgroundColor: '#315B43' },
  retryText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  header: {
    flexDirection: "row",
    alignItems: "center",
    padding: 15,
    borderBottomWidth: 1,
    borderColor: "#ddd",
    backgroundColor: "#fff",
    justifyContent: "space-between",
  },
  headerTitle: { fontSize: 18, fontWeight: "bold" },
  list: { padding: 10 },
  card: {
    width: cardWidth,
    margin: 5,
    borderRadius: 10,
    backgroundColor: "#fafafa",
    elevation: 2,
    overflow: "hidden",
  },
  image: { width: "100%", height: 100 },
  title: { padding: 8, fontSize: 14, textAlign: "center" },
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
});

export default MoreRecipesScreen;
