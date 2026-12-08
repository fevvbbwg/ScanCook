import React, { useEffect, useState } from 'react';
import {
  View, Text, ScrollView, StyleSheet,
  TouchableOpacity, Alert, Linking, FlatList
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE_URL } from '../../config';
import { authenticatedFetch } from '../../authenticatedFetch';
import { getRecipeAvailability } from '../../utils/recipeIngredients';
import ImageWithFallback from '../../components/ImageWithFallback';
import { fetchWithTimeout } from '../../utils/fetchWithTimeout';

const RecipeDetailScreen = ({ route, navigation }) => {
  const { id, type, shoppingPlanId, groupId, plannedServings } = route.params;
  const isUserRecipe = type === 'custom';

  const [recipe, setRecipe] = useState(null);
  const [recommendedRecipes, setRecommendedRecipes] = useState([]);
  const [fridgeIngredients, setFridgeIngredients] = useState(null);
  const [customRecipe, setCustomRecipe] = useState(null);
  const [adaptation, setAdaptation] = useState(null);

  // 🔥 히스토리 저장 함수
  const saveRecipeHistory = async (userID, recipeId) => {
    if (!userID) return;   // 제목 체크 제거 🔥

    try {
      const params = new URLSearchParams({
        userID,
        recipeId: recipeId?.toString() || "",
      });
      await authenticatedFetch(`${API_BASE_URL}/api/recipe-history/save?${params.toString()}`, {
        method: 'POST', timeoutMs: 5000,
      });
    } catch (e) {
      console.log("히스토리 저장 실패:", e?.message);
    }
  };


  useEffect(() => {
    const fetchRecipe = async () => {
      try {
        let url = isUserRecipe
          ? API_BASE_URL + '/api/user-recipes/' + encodeURIComponent(id)
          : `${API_BASE_URL}/api/recipes/${encodeURIComponent(id)}`;

        const res = isUserRecipe ? await authenticatedFetch(url) : await fetchWithTimeout(url);
        if (!res.ok) throw new Error(`레시피를 불러오지 못했습니다. (${res.status})`);
        const data = await res.json();

        // ---------------------------------------------------
        // 🔥 제목 보정
        // ---------------------------------------------------
        let title = isUserRecipe ? data.title : data.rcpTtl;
        if (!title || title.trim() === "") {
          title = data.rcpTtl || data.title || "제목 없음";
        }

        // ---------------------------------------------------
        // 🔥 이미지 보정 (null 방지)
        // ---------------------------------------------------
        let img = data.rcpImgUrl || data.imgUrl || null;

        if (isUserRecipe) {
          setCustomRecipe(data);
          img = data.imageBase64
            ? `data:${data.imageMimeType || 'image/jpeg'};base64,${data.imageBase64}`
            : data.imageUrl;
        }

        // ---------------------------------------------------
        // 🔥 recipe state 세팅
        // ---------------------------------------------------
        if (isUserRecipe) {
          setRecipe({
            rcpSno: data.id,
            rcpTtl: data.title,
            rcpImgUrl: img,
            ckgIpdc: data.description,
            ckgMtrlCn: data.ingredients,
            rgtrNm: data.userId,
            ckgTimeNm: data.cookingTime,
            ckgInbunNm: data.servings,
            ckgDodfNm: "정보 없음",
            ckgKndActoNm: data.category,
            steps: data.steps,
          });
        } else {
          setRecipe(data);
          setRecommendedRecipes(Array.isArray(data.related) ? data.related : []);
        }

        // ---------------------------------------------------
        // 🔥 히스토리 저장
        // ---------------------------------------------------
        const userID = await AsyncStorage.getItem("userID");
        const rid = isUserRecipe ? data.id : data.rcpSno;

        if (userID) {
          if (!isUserRecipe) {
            try {
              const eligible = await authenticatedFetch(`${API_BASE_URL}/api/recipe-adaptations/eligibility/${encodeURIComponent(rid)}`);
              if (eligible.ok) setAdaptation(await eligible.json());
            } catch { setAdaptation(null); }
          }
          if (!isUserRecipe) saveRecipeHistory(userID, rid);
          try {
            const fridgeResponse = await authenticatedFetch(`${API_BASE_URL}/api/ingredient/list?userID=${encodeURIComponent(userID)}`);
            if (fridgeResponse.ok) {
              const fridgeRows = await fridgeResponse.json();
              setFridgeIngredients(Array.isArray(fridgeRows) ? fridgeRows : []);
            }
          } catch (fridgeError) {
            console.log('냉장고 재료를 불러오지 못했습니다:', fridgeError?.message);
          }
        }

      } catch (error) {
        console.log(error);
        Alert.alert("오류", "레시피 정보를 불러오지 못했습니다.");
      }
    };

    fetchRecipe();

  }, [id, isUserRecipe]);


  if (!recipe)
    return (
      <Text style={styles.loadingText}>
        로딩 중...
      </Text>
    );

  const availability = fridgeIngredients && getRecipeAvailability(recipe, fridgeIngredients);

  const addMissingToShoppingList = () => navigation.navigate('ShoppingPlanPreviewScreen', {
    type: isUserRecipe ? 'custom' : 'public', id: recipe.rcpSno || id,
  });

  const deleteCustomRecipe = () => Alert.alert('레시피를 삭제할까요?', '삭제한 레시피는 되돌릴 수 없어요.', [
    { text: '취소', style: 'cancel' },
    { text: '삭제', style: 'destructive', onPress: async () => {
      try {
        const response = await authenticatedFetch(API_BASE_URL + '/api/user-recipes/' + id, { method: 'DELETE' });
        if (!response.ok) throw new Error('삭제하지 못했어요.');
        navigation.replace('MyCookbookScreen');
      } catch (error) {
        Alert.alert('삭제하지 못했어요', error.message || '다시 시도해 주세요.');
      }
    } },
  ]);

  const renderRecommendedItem = ({ item }) => (
    <TouchableOpacity
      style={styles.recommendedItem}
      onPress={() =>
        navigation.push("RecipeDetail", { id: item.rcpSno || item.id, type: "standard" })
      }
    >
      <ImageWithFallback uri={item.rcpImgUrl || item.image} style={styles.recommendedImage} />
      <Text style={styles.recommendedTitle} numberOfLines={2}>
        {item.rcpTtl || item.title}
      </Text>
    </TouchableOpacity>
  );

  return (
    <ScrollView style={styles.container}>
      <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
        <Text style={styles.backLabel}>← 뒤로</Text>
      </TouchableOpacity>

      <ImageWithFallback uri={recipe.rcpImgUrl} style={styles.mainImage} />

      <Text style={styles.title}>{recipe.rcpTtl}</Text>
      {isUserRecipe && customRecipe && <View style={styles.customActions}>
        <TouchableOpacity style={styles.customAction} onPress={() => navigation.navigate('EditCustomRecipe', { recipe: customRecipe })}><Text style={styles.customActionText}>수정</Text></TouchableOpacity>
        <TouchableOpacity style={styles.customAction} onPress={deleteCustomRecipe}><Text style={styles.customActionText}>삭제</Text></TouchableOpacity>
      </View>}

      <View style={styles.infoCard}>
        <Text style={styles.infoText}>👤 등록자: {recipe.rgtrNm || "익명"}</Text>
        <Text style={styles.infoText}>🕒 시간: {recipe.ckgTimeNm || "-"}</Text>
        <Text style={styles.infoText}>🍽 인분: {recipe.ckgInbunNm || "-"}</Text>
        <Text style={styles.infoText}>📂 종류: {recipe.ckgKndActoNm || "-"}</Text>
        {!isUserRecipe && (
          <Text style={styles.infoText}>⚙️ 난이도: {recipe.ckgDodfNm || "-"}</Text>
        )}
      </View>

      <Text style={styles.sectionTitle}>📖 요리 소개</Text>
      <Text style={styles.paragraph}>{recipe.ckgIpdc || "내용 없음"}</Text>

      <Text style={styles.sectionTitle}>🧂 사용 재료</Text>
      <Text style={styles.paragraph}>{recipe.ckgMtrlCn || "내용 없음"}</Text>

      {!!recipe.ckgMtrlCn && (
        <View style={styles.availabilityCard}>
          <Text style={styles.availabilityTitle}>내 보관 재료와 이름 비교</Text>
          {availability ? <>
            <Text style={styles.ownedText}>필요량을 보유한 재료 · {availability.owned.length}개</Text>
            <Text style={styles.availabilityCopy}>{availability.owned.length ? availability.owned.join(', ') : '필요량을 확인해 주세요.'}</Text>
            <Text style={styles.missingText}>부족한 재료 · {availability.missing.length}개</Text>
            <Text style={styles.availabilityCopy}>{availability.missing.length ? availability.missing.join(', ') : '확인된 부족 재료가 없어요.'}</Text>
            {availability.uncertain.length > 0 && <Text style={styles.availabilityCopy}>수량 확인 필요: {availability.uncertain.join(', ')}</Text>}
          </> : <Text style={styles.availabilityCopy}>보관 재료를 불러오지 못했어요. 다음 화면에서 다시 확인할 수 있어요.</Text>}
          <TouchableOpacity style={styles.shoppingButton} onPress={addMissingToShoppingList}>
            <Text style={styles.shoppingButtonText}>필요한 양 확인하고 장보기 계획 만들기</Text>
          </TouchableOpacity>
          {!isUserRecipe && adaptation?.supported && <>
            {adaptation.available ? <TouchableOpacity style={styles.adaptButton} onPress={() => navigation.navigate('RecipeAdaptationScreen', { recipeId: recipe.rcpSno || id })}>
              <Text style={styles.adaptButtonTitle}>내 냉장고로 바꿔 만들기</Text>
              <Text style={styles.adaptButtonSubtitle}>정해 둔 기준량으로 재료와 조리 순서를 비교해 볼게요</Text>
            </TouchableOpacity> : <Text style={styles.adaptUnavailable}>{adaptation.reason}</Text>}
          </>}
        </View>
      )}

      {recipe.steps && (
        <>
          <Text style={styles.sectionTitle}>🍳 조리 순서</Text>
          <Text style={styles.paragraph}>{recipe.steps}</Text>
        </>
      )}

      <TouchableOpacity
        style={styles.cookedButton}
        onPress={() => navigation.navigate('CookCompleteScreen', {
          recipeTitle: recipe.rcpTtl,
          recipeIngredients: recipe.ckgMtrlCn,
          recipeId: recipe.rcpSno || id,
          recipeType: isUserRecipe ? 'custom' : 'public',
          shoppingPlanId,
          groupId,
          plannedServings,
          baseServings: Number(String(recipe.ckgInbunNm || '').match(/\d+/)?.[0]) || 1,
        })}
      >
        <Text style={styles.cookedButtonTitle}>이 요리 만들었어요</Text>
        <Text style={styles.cookedButtonSubtitle}>사용한 재료를 냉장고에서 정리하기</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.youtubeButton}
        onPress={() =>
          Linking.openURL(
            `https://www.youtube.com/results?search_query=${encodeURIComponent(recipe.rcpTtl + " 레시피")}`
          )
        }
      >
        <Text style={styles.youtubeButtonText}>🔍 유튜브에서 더보기</Text>
      </TouchableOpacity>

      {recommendedRecipes.length > 0 && (
        <View style={styles.cardWrapper}>
          <Text style={styles.sectionTitle}>🍽 다른 추천 레시피</Text>
          <FlatList
            data={recommendedRecipes}
            horizontal
            showsHorizontalScrollIndicator={false}
            keyExtractor={(item, index) => String(item.rcpSno || item.id || index)}
            renderItem={renderRecommendedItem}
          />
        </View>
      )}

      <View style={styles.bottomSpacer} />
    </ScrollView>
  );
};

export default RecipeDetailScreen;

const styles = StyleSheet.create({
  loadingText: { padding: 20, textAlign: 'center', marginTop: 50 },
  backLabel: { fontSize: 16 },
  youtubeButtonText: { color: '#FFFFFF' },
  bottomSpacer: { height: 30 },
  shoppingButton: { marginTop: 14, backgroundColor: '#315B43', borderRadius: 12, alignItems: 'center', paddingVertical: 13 },
  shoppingButtonText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  adaptButton: { marginTop: 10, padding: 14, backgroundColor: '#E8EFE4', borderRadius: 12, alignItems: 'center' },
  adaptButtonTitle: { color: '#315B43', fontSize: 14, fontWeight: '800' },
  adaptButtonSubtitle: { color: '#536253', fontSize: 11, marginTop: 3 },
  adaptUnavailable: { color: '#7C857F', fontSize: 11, lineHeight: 17, marginTop: 10 },
  customActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginBottom: 12 },
  customAction: { paddingHorizontal: 15, paddingVertical: 9, borderRadius: 10, backgroundColor: '#E8EFE4' },
  customActionText: { color: '#315B43', fontSize: 12, fontWeight: '700' },
  container: { flex: 1, backgroundColor: '#F7F7F2', paddingHorizontal: 20 },
  backButton: { marginVertical: 10 },
  mainImage: {
    width: "100%",
    height: 230,
    borderRadius: 17,
    resizeMode: "cover",
  },
  title: {
    fontSize: 22,
    fontWeight: "bold",
    marginVertical: 10,
    textAlign: "center",
    color: '#202923',
  },
  infoCard: {
    backgroundColor: '#FFFFFF',
    padding: 15,
    borderRadius: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E7E9E2',
  },
  infoText: { fontSize: 14, color: "#444", marginVertical: 2 },
  sectionTitle: {
    fontWeight: "bold",
    fontSize: 17,
    marginBottom: 6,
    marginTop: 15,
    color: "#222",
  },
  paragraph: { marginBottom: 12, fontSize: 14, color: '#536253', lineHeight: 22 },
  availabilityCard: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E7E9E2', borderRadius: 16, padding: 16, marginTop: 4 },
  availabilityTitle: { color: '#202923', fontSize: 15, fontWeight: '800', marginBottom: 12 },
  ownedText: { color: '#315B43', fontSize: 12, fontWeight: '800' },
  missingText: { color: '#A6633D', fontSize: 12, fontWeight: '800', marginTop: 14 },
  availabilityCopy: { color: '#536253', fontSize: 12, lineHeight: 19, marginTop: 4 },
  cookedButton: { marginTop: 12, padding: 17, borderRadius: 15, backgroundColor: '#315B43' },
  cookedButtonTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  cookedButtonSubtitle: { color: '#D7E6D9', fontSize: 12, marginTop: 4 },
  youtubeButton: {
    marginTop: 12,
    padding: 12,
    backgroundColor: "#FF0000",
    borderRadius: 8,
    alignItems: "center",
  },
  cardWrapper: { marginTop: 20, marginBottom: 20 },
  recommendedItem: {
    width: 140,
    marginRight: 12,
    backgroundColor: "#fafafa",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#ddd",
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  recommendedImage: {
    width: "100%",
    height: 100,
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
  },
  recommendedTitle: {
    fontSize: 13,
    marginTop: 6,
    marginHorizontal: 6,
    textAlign: "center",
    color: "#333",
    marginBottom: 10,
  },
});
