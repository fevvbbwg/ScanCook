import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Alert,
  KeyboardAvoidingView,
  Platform,
  SafeAreaView,
} from "react-native";
import { launchImageLibrary } from "react-native-image-picker";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { API_BASE_URL } from '../../config';
import { authenticatedFetch } from '../../authenticatedFetch';
import ImageWithFallback from '../../components/ImageWithFallback';
import { getRecipeImageMimeType, MAX_RECIPE_IMAGE_BASE64_LENGTH } from '../../utils/recipeImage';

const EditCustomRecipeScreen = ({ route, navigation }) => {
  const { recipe } = route.params;

  // ⭐ 기본정보
  const [title, setTitle] = useState(recipe.title);
  const [description, setDescription] = useState(recipe.description);
  const [steps, setSteps] = useState(recipe.steps);
  const [category, setCategory] = useState(recipe.category);
  const [servings, setServings] = useState(recipe.servings);
  const [cookingTime, setCookingTime] = useState(recipe.cookingTime);

  // ⭐ 이미지 처리
  const initialImage =
    recipe.imageBase64
      ? recipe.imageBase64
      : recipe.imageUrl
        ? null
        : "";

  const [imageBase64, setImageBase64] = useState(initialImage);
  const [originalImageBase64] = useState(initialImage);
  const [imageMimeType, setImageMimeType] = useState(recipe.imageMimeType || 'image/jpeg');

  // ⭐ 식재료
  const [fridgeIngredients, setFridgeIngredients] = useState([]);
  const [ingredientText, setIngredientText] = useState(recipe.ingredients || '');
  const selectedIngredients = ingredientText.split(',').map(i => i.trim()).filter(Boolean);

  // ---------------------------------------------------
  // 🔹 냉장고 재료 불러오기
  // ---------------------------------------------------
  useEffect(() => {
    const loadIngredients = async () => {
      const userID = await AsyncStorage.getItem("userID");
      if (!userID) return;

      try {
        const res = await authenticatedFetch(API_BASE_URL + '/api/ingredient/list');
        if (!res.ok) throw new Error('재료 목록을 불러오지 못했습니다.');
        setFridgeIngredients(await res.json());
      } catch {
        Alert.alert("오류", "냉장고 재료를 불러오지 못했습니다.");
      }
    };

    loadIngredients();
  }, []);

  // ---------------------------------------------------
  // 🔹 재료 선택 토글
  // ---------------------------------------------------
  const toggleIngredient = (name) => {
    if (selectedIngredients.includes(name)) {
      setIngredientText(selectedIngredients.filter((i) => i !== name).join(', '));
    } else {
      setIngredientText([...selectedIngredients, name].join(', '));
    }
  };

  // ---------------------------------------------------
  // 🖼 이미지 선택
  // ---------------------------------------------------
  const pickImage = () => {
    launchImageLibrary(
      { mediaType: "photo", includeBase64: true, maxWidth: 1200, maxHeight: 1200, quality: 0.75 },
      (res) => {
        if (res.didCancel) return;
        const asset = res.assets?.[0];
        if (asset?.base64) {
          const mimeType = getRecipeImageMimeType(asset.type);
          if (!mimeType) return Alert.alert('지원하지 않는 사진 형식이에요', 'JPEG, PNG, WebP, HEIC 사진을 선택해 주세요.');
          if (asset.base64.length > MAX_RECIPE_IMAGE_BASE64_LENGTH) return Alert.alert('사진이 너무 커요', '더 작은 사진을 선택해 주세요.');
          setImageBase64(asset.base64);
          setImageMimeType(mimeType);
        }
      }
    );
  };

  // ---------------------------------------------------
  // ✔ 수정 저장
  // ---------------------------------------------------
  const updateRecipe = async () => {
    if (!title.trim() || !steps.trim() || selectedIngredients.length === 0) {
      Alert.alert("오류", "제목, 재료, 조리순서는 필수입니다.");
      return;
    }

    try {
      const response = await authenticatedFetch(API_BASE_URL + '/api/user-recipes/' + recipe.id, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          description,
          steps,
          category,
          servings,
          cookingTime,
          ingredients: selectedIngredients.join(", "),
          imageBase64:
            imageBase64 !== originalImageBase64
              ? imageBase64
              : originalImageBase64,
          imageMimeType,
        }),
      });
      if (!response.ok) throw new Error('레시피를 수정하지 못했습니다.');

      Alert.alert("성공", "레시피가 수정되었습니다!");

      // ⭐ 수정 후 메인 화면으로 이동
      navigation.replace('RecipeDetail', { id: recipe.id, type: 'custom' });

    } catch (err) {
      Alert.alert("오류", "레시피 수정 실패");
    }
  };

  // ---------------------------------------------------
  // 화면 렌더링
  // ---------------------------------------------------
  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.keyboard}
      >
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <Text style={styles.header}>레시피 수정하기</Text>

          {/* 제목 */}
          <Text style={styles.label}>📌 제목</Text>
          <TextInput style={styles.input} value={title} onChangeText={setTitle} />

          {/* 소개 */}
          <Text style={styles.label}>🧾 소개글</Text>
          <TextInput
            style={styles.textarea}
            value={description}
            onChangeText={setDescription}
            multiline
          />

          {/* 이미지 */}
          <Text style={styles.label}>🖼 기존 이미지</Text>
          {imageBase64 ? (
            <ImageWithFallback uri={`data:${imageMimeType};base64,${imageBase64}`} style={styles.image} />
          ) : recipe.imageUrl ? (
            <ImageWithFallback uri={recipe.imageUrl} style={styles.image} />
          ) : (
            <Text style={styles.imageEmpty}>이미지가 없습니다.</Text>
          )}

          <TouchableOpacity style={styles.imgBtn} onPress={pickImage}>
            <Text style={styles.imgBtnText}>🖼 새 이미지 선택</Text>
          </TouchableOpacity>

          {/* 🔥 식재료 수정 */}
          <Text style={styles.label}>🧂 사용 재료</Text>
          <TextInput
            style={styles.input}
            value={ingredientText}
            onChangeText={setIngredientText}
            placeholder="재료를 쉼표로 구분해 입력해 주세요"
            accessibilityLabel="사용 재료"
          />
          <View style={styles.ingredientContainer}>
            {fridgeIngredients.map((item) => (
              <TouchableOpacity
                key={item.id}
                style={[
                  styles.ingredientBtn,
                  selectedIngredients.includes(item.name) &&
                  styles.selectedIngredient,
                ]}
                onPress={() => toggleIngredient(item.name)}
              >
                <Text style={styles.ingredientText}>{item.name}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* 조리순서 */}
          <Text style={styles.label}>🍳 조리 순서</Text>
          <TextInput
            style={styles.textarea}
            value={steps}
            onChangeText={setSteps}
            multiline
          />

          {/* 카테고리 */}
          <Text style={styles.label}>📂 카테고리</Text>
          <TextInput style={styles.input} value={category} onChangeText={setCategory} />

          {/* 인분 */}
          <Text style={styles.label}>🍽 인분</Text>
          <TextInput style={styles.input} value={servings} onChangeText={setServings} />

          {/* 시간 */}
          <Text style={styles.label}>🕒 조리 시간</Text>
          <TextInput
            style={styles.input}
            value={cookingTime}
            onChangeText={setCookingTime}
          />

          {/* 저장 */}
          <TouchableOpacity style={styles.saveBtn} onPress={updateRecipe}>
            <Text style={styles.saveText}>수정 완료</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

export default EditCustomRecipeScreen;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFFFFF' },
  keyboard: { flex: 1 },
  scrollContent: { padding: 20, paddingBottom: 80 },
  imageEmpty: { color: '#888888' },
  header: { fontSize: 22, fontWeight: "bold", marginBottom: 20 },
  label: { marginTop: 14, fontWeight: "bold", fontSize: 15 },
  input: {
    borderWidth: 1,
    borderColor: "#ccc",
    padding: 10,
    borderRadius: 10,
    marginTop: 6,
  },
  textarea: {
    borderWidth: 1,
    borderColor: "#ccc",
    borderRadius: 10,
    padding: 10,
    height: 120,
    marginTop: 6,
  },
  image: {
    width: "100%",
    height: 200,
    borderRadius: 10,
    marginTop: 6,
  },
  imgBtn: {
    marginTop: 10,
    backgroundColor: "#4CAF50",
    padding: 12,
    borderRadius: 10,
    alignItems: "center",
  },
  imgBtnText: {
    color: "white",
    fontWeight: "bold",
  },
  ingredientContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginTop: 6,
  },
  ingredientBtn: {
    backgroundColor: "#ccc",
    padding: 8,
    margin: 4,
    borderRadius: 8,
  },
  selectedIngredient: {
    backgroundColor: "#4CAF50",
  },
  ingredientText: {
    color: "white",
    fontWeight: "bold",
  },
  saveBtn: {
    marginTop: 20,
    backgroundColor: "#2196F3",
    padding: 16,
    borderRadius: 10,
    alignItems: "center",
  },
  saveText: {
    color: "white",
    fontSize: 16,
    fontWeight: "bold",
  },
});
