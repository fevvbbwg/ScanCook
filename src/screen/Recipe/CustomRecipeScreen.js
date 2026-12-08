import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Alert,
  SafeAreaView,
  KeyboardAvoidingView,
  Platform,
  PermissionsAndroid,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { launchCamera, launchImageLibrary } from "react-native-image-picker";
import { API_BASE_URL } from '../../config';
import { authenticatedFetch } from '../../authenticatedFetch';
import ImageWithFallback from '../../components/ImageWithFallback';
import { getRecipeImageMimeType, MAX_RECIPE_IMAGE_BASE64_LENGTH } from '../../utils/recipeImage';

const CustomRecipeScreen = ({ navigation }) => {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [steps, setSteps] = useState("");
  const [category, setCategory] = useState("");
  const [servings, setServings] = useState("");
  const [cookingTime, setCookingTime] = useState("");
  const [imageBase64, setImageBase64] = useState("");
  const [imageMimeType, setImageMimeType] = useState("image/jpeg");

  const [fridgeIngredients, setFridgeIngredients] = useState([]);
  const [selectedIngredients, setSelectedIngredients] = useState([]);
  const [extraIngredients, setExtraIngredients] = useState('');
  const [saving, setSaving] = useState(false);

  // -------------------------------------------------------
  // 📌 권한 요청 함수
  // -------------------------------------------------------
  const requestPermissions = async () => {
    if (Platform.OS !== "android") return true;

    try {
      if (Platform.Version >= 33) {
        const camera = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.CAMERA
        );
        const readImages = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.READ_MEDIA_IMAGES
        );

        return (
          camera === PermissionsAndroid.RESULTS.GRANTED &&
          readImages === PermissionsAndroid.RESULTS.GRANTED
        );
      }

      const camera = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.CAMERA
      );
      const storage = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.READ_EXTERNAL_STORAGE
      );

      return (
        camera === PermissionsAndroid.RESULTS.GRANTED &&
        storage === PermissionsAndroid.RESULTS.GRANTED
      );
    } catch {
      return false;
    }
  };

  // -------------------------------------------------------
  // 🔹 냉장고 재료 불러오기
  // -------------------------------------------------------
  useEffect(() => {
    const fetchIngredients = async () => {
      const userID = await AsyncStorage.getItem("userID");
      if (!userID) return;

      try {
        const res = await authenticatedFetch(API_BASE_URL + '/api/ingredient/list');
        if (!res.ok) throw new Error('재료 목록을 불러오지 못했습니다.');
        setFridgeIngredients(await res.json());
      } catch {
        Alert.alert("오류", "냉장고 재료 불러오기 실패");
      }
    };

    fetchIngredients();
  }, []);

  // 🔹 재료 선택
  const toggleIngredient = (name) => {
    if (selectedIngredients.includes(name)) {
      setSelectedIngredients(selectedIngredients.filter((i) => i !== name));
    } else {
      setSelectedIngredients([...selectedIngredients, name]);
    }
  };

  // -------------------------------------------------------
  // 📸 카메라
  // -------------------------------------------------------
  const openCamera = async () => {
    const ok = await requestPermissions();
    if (!ok) return;

    launchCamera(
      { mediaType: "photo", includeBase64: true, maxWidth: 1200, maxHeight: 1200, quality: 0.75 },
      (res) => {
        if (res.didCancel || res.errorMessage) return;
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

  // -------------------------------------------------------
  // 🖼 갤러리
  // -------------------------------------------------------
  const openGallery = async () => {
    const ok = await requestPermissions();
    if (!ok) return;

    launchImageLibrary(
      { mediaType: "photo", includeBase64: true, maxWidth: 1200, maxHeight: 1200, quality: 0.75 },
      (res) => {
        if (res.didCancel || res.errorMessage) return;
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

// 🔥 레시피 저장
  const saveRecipe = async () => {
    const ingredients = [...selectedIngredients, ...extraIngredients.split(',').map(value => value.trim()).filter(Boolean)];
    if (!title.trim() || ingredients.length === 0 || !steps.trim()) {
      Alert.alert("오류", "제목, 재료, 조리순서는 필수 입력입니다.");
      return;
    }

    setSaving(true);
    try {
      const response = await authenticatedFetch(API_BASE_URL + '/api/user-recipes/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: title.trim(), description, ingredients: [...new Set(ingredients)].join(', '), steps: steps.trim(), category, servings, cookingTime, imageBase64, imageMimeType }),
      });
      if (!response.ok) throw new Error('레시피를 저장하지 못했습니다.');
      const saved = await response.json();
      Alert.alert('저장했어요', '내 레시피에서 다시 볼 수 있어요.', [
        { text: '레시피 보기', onPress: () => navigation.replace('RecipeDetail', { id: saved.id, type: 'custom' }) },
      ]);

    } catch (error) {
      Alert.alert("오류", "레시피 저장 실패");
    } finally {
      setSaving(false);
    }
  };




  // -------------------------------------------------------
  // UI
  // -------------------------------------------------------
  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView
        style={styles.keyboard}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          style={styles.container}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.header}>나만의 레시피 만들기</Text>

          <Text style={styles.label}>📌 제목</Text>
          <TextInput style={styles.input} value={title} onChangeText={setTitle} />

          <Text style={styles.label}>🧾 소개글</Text>
          <TextInput
            style={styles.textarea}
            value={description}
            onChangeText={setDescription}
            multiline
          />

          <Text style={styles.label}>🖼 이미지 선택</Text>

          {imageBase64 ? (
            <ImageWithFallback uri={`data:${imageMimeType};base64,${imageBase64}`} style={styles.imagePreview} />
          ) : null}

          <View style={styles.imageButtonRow}>
            <TouchableOpacity style={styles.imgButton} onPress={openCamera}>
              <Text style={styles.imgButtonText}>📷 카메라</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.imgButton} onPress={openGallery}>
              <Text style={styles.imgButtonText}>🖼 갤러리</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.label}>🧂 냉장고 재료</Text>
          <View style={styles.ingredientContainer}>
            {fridgeIngredients.map((item) => (
              <TouchableOpacity
                key={item.id}
                onPress={() => toggleIngredient(item.name)}
                style={[
                  styles.ingredientBtn,
                  selectedIngredients.includes(item.name) &&
                  styles.selectedIngredient,
                ]}
              >
                <Text style={styles.ingredientText}>{item.name}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={styles.label}>직접 추가할 재료</Text>
          <TextInput style={styles.input} value={extraIngredients} onChangeText={setExtraIngredients} placeholder="예: 소금, 올리브유" />

          <Text style={styles.label}>🍳 조리 순서</Text>
          <TextInput
            style={styles.textarea}
            value={steps}
            onChangeText={setSteps}
            multiline
          />

          <Text style={styles.label}>📂 카테고리</Text>
          <TextInput style={styles.input} value={category} onChangeText={setCategory} />

          <Text style={styles.label}>🍽 인분</Text>
          <TextInput style={styles.input} value={servings} onChangeText={setServings} />

          <Text style={styles.label}>🕒 조리 시간</Text>
          <TextInput
            style={styles.input}
            value={cookingTime}
            onChangeText={setCookingTime}
          />
        </ScrollView>

        <View style={styles.bottomArea}>
          <TouchableOpacity style={styles.saveButton} onPress={saveRecipe} disabled={saving}>
            <Text style={styles.saveText}>{saving ? '저장하는 중...' : '저장하기'}</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

export default CustomRecipeScreen;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFFFFF' },
  keyboard: { flex: 1 },
  scrollContent: { paddingBottom: 40 },
  imagePreview: { width: '100%', height: 200, borderRadius: 10, marginBottom: 10 },
  imageButtonRow: { flexDirection: 'row', marginBottom: 16 },
  container: { flex: 1, padding: 20 },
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

  imgButton: {
    flex: 1,
    backgroundColor: "#4CAF50",
    padding: 12,
    borderRadius: 10,
    alignItems: "center",
    marginRight: 10,
  },
  imgButtonText: {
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
    margin: 4,
    padding: 8,
    borderRadius: 8,
  },
  selectedIngredient: { backgroundColor: "#4CAF50" },
  ingredientText: { color: "#fff", fontWeight: "bold" },

  bottomArea: {
    padding: 16,
    backgroundColor: "#fff",
    borderTopWidth: 1,
    borderColor: "#eee",
  },
  saveButton: {
    backgroundColor: "#4CAF50",
    padding: 16,
    borderRadius: 10,
    alignItems: "center",
  },
  saveText: { color: "white", fontSize: 16, fontWeight: "bold" },
});
