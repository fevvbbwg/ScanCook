// @ts-ignore
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { authenticatedFetch } from './src/authenticatedFetch';
import { navigationRef } from './src/navigationRef';
import { API_BASE_URL } from './src/config';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { enableScreens } from 'react-native-screens';
enableScreens();

// 각 화면 컴포넌트 임포트
import RecipeDetailScreen from './src/screen/Recipe/RecipeDetailScreen';
import LoginScreen from './src/screen/Login/LoginScreen';
import Signup from './src/screen/Login/Signup';
import MainScreen from './src/screen/Main/MainScreen';
import FindID from './src/screen/Login/FindID';
import FindPW from './src/screen/Login/FindPW';
import FindPWInfo from './src/screen/Login/FindPWInfo';
import Mypage from './src/screen/Mypage/Mypage'
import QRCodeScanner from './src/screen/Camera/QRCodeScanner';
import SearchResults from './src/screen/Main/SearchResults';
import IngredientRegister from './src/screen/Camera/IngredientRegister';
import MoreRecipesScreen from './src/screen/Main/MoreRecipesScreen';
import FridgeScreen from './src/screen/Main/FridgeScreen';
import IngredientEditScreen from './src/screen/Main/IngredientEditScreen';
import RecipeScreen from './src/screen/Recipe/RecipeScreen';
import CustomRecipeScreen from './src/screen/Recipe/CustomRecipeScreen';
import MyRecipesScreen from './src/screen/Mypage/MyRecipesScreen';
import EditCustomRecipe from './src/screen/Mypage/EditCustomRecipe';
import RecommendScreen from './src/screen/Recipe/RecommendScreen';
import UpdateUserScreen from './src/screen/Mypage/UpdateUserScreen';
import ReceiptScanScreen from './src/screen/Camera/ReceiptScanScreen';
import CookCompleteScreen from './src/screen/Recipe/CookCompleteScreen';
import MyCookbookScreen from './src/screen/Recipe/MyCookbookScreen';
import ShoppingListScreen from './src/screen/Main/ShoppingListScreen';
import ShoppingRecipePickerScreen from './src/screen/Main/ShoppingRecipePickerScreen';
import ShoppingPlanPreviewScreen from './src/screen/Main/ShoppingPlanPreviewScreen';
import MealPreviewScreen from './src/screen/Main/MealPreviewScreen';
import MealTimelineScreen from './src/screen/Main/MealTimelineScreen';
import IngredientTimelineScreen from './src/screen/Main/IngredientTimelineScreen';
import RecipeAdaptationScreen from './src/screen/Recipe/RecipeAdaptationScreen';



const Stack = createNativeStackNavigator();

const App = () => {
  const [initialScreen, setInitialScreen] = useState(null);
  const [sessionError, setSessionError] = useState(false);

  const restoreSession = useCallback(async () => {
      setSessionError(false);
      try {
        const savedToken = await AsyncStorage.getItem('authToken');
        if (!savedToken) {
          await AsyncStorage.removeItem('userID');
          setInitialScreen('LoginScreen');
          return;
        }
        const response = await authenticatedFetch(API_BASE_URL + '/api/users/session');
        if (response.status === 401 || response.status === 403) {
          await AsyncStorage.multiRemove(['userID', 'authToken']);
          setInitialScreen('LoginScreen');
          return;
        }
        if (!response.ok) {
          setSessionError(true);
          return;
        }
        const data = await response.json();
        await AsyncStorage.setItem('userID', data.userID);
        setInitialScreen('MainScreen');
      } catch {
        // 네트워크 단절은 세션 만료와 다르므로 저장된 자격 증명을 유지한다.
        setSessionError(true);
      }
  }, []);

  useEffect(() => {
    restoreSession();
  }, [restoreSession]);

  if (!initialScreen) {
    return <View style={styles.sessionState}>
      {sessionError ? <>
        <Text style={styles.sessionTitle}>서버에 연결할 수 없어요</Text>
        <Text style={styles.sessionMessage}>인터넷 연결을 확인한 뒤 다시 시도해 주세요. 저장된 로그인 정보는 유지됩니다.</Text>
        <TouchableOpacity onPress={restoreSession} style={styles.sessionRetry}>
          <Text style={styles.sessionRetryText}>다시 연결</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setInitialScreen('LoginScreen')} style={styles.sessionLogin}>
          <Text style={styles.sessionLoginText}>로그인 화면으로 이동</Text>
        </TouchableOpacity>
      </> : <ActivityIndicator color="#315B43" />}
    </View>;
  }

  return (
    <NavigationContainer ref={navigationRef}>
      <Stack.Navigator initialRouteName={initialScreen}>
        <Stack.Screen
          name="LoginScreen"
          component={LoginScreen}
          options={{ headerShown: false }}
        />
        <Stack.Screen
          name="RecipeDetail"
          component={RecipeDetailScreen}
          options={{ title: '레시피 상세' }}
        />
        <Stack.Screen
          name="Signup"
          component={Signup}
          options={{ title: '회원가입' }}
        />
        <Stack.Screen
          name="MainScreen"
          component={MainScreen}
          options={{ headerShown: false }}
        />
        <Stack.Screen
          name="FindID"
          component={FindID}
          options={{ title: '아이디 찾기' }}
        />
        <Stack.Screen
          name="FindPW"
          component={FindPW}
          options={{ title: '비밀번호 찾기' }}
        />
        <Stack.Screen
          name="FindPWInfo"
          component={FindPWInfo}
          options={{ title: '비밀번호 확인' }}
        />
        <Stack.Screen
          name="Mypage"  // <- 새 화면 이름
          component={Mypage}
          options={{ headerShown: false }}
        />
        <Stack.Screen
          name="QRCodeScanner"
          component={QRCodeScanner}
          options={{ title: '바코드 스캔' }}
        />
        <Stack.Screen
          name="ReceiptScanScreen"
          component={ReceiptScanScreen}
          options={{ headerShown: false }}
        />
        <Stack.Screen
                 name="SearchResults"
                 component={SearchResults}
                 options={{ title: '검색 결과' }}
               />
        <Stack.Screen
          name="IngredientRegister"
          component={IngredientRegister}
          options={{ title: '재료 등록' }}
        />
        <Stack.Screen
          name="MoreRecipesScreen"
          component={MoreRecipesScreen}
          options={{ title: '레시피 더보기' }}
        />
        <Stack.Screen
          name="FridgeScreen"
          component={FridgeScreen}
          options={{ title: '냉장고' }}
        />
        <Stack.Screen name="ShoppingListScreen" component={ShoppingListScreen} options={{ title: '장보기 목록' }} />
        <Stack.Screen name="ShoppingRecipePickerScreen" component={ShoppingRecipePickerScreen} options={{ title: '요리 선택' }} />
        <Stack.Screen name="ShoppingPlanPreviewScreen" component={ShoppingPlanPreviewScreen} options={{ title: '살 재료 확인' }} />
        <Stack.Screen name="MealPreviewScreen" component={MealPreviewScreen} options={{ title: '냉장고 미래 보기' }} />
        <Stack.Screen name="MealTimelineScreen" component={MealTimelineScreen} options={{ title: '이틀 요리 계획' }} />
        <Stack.Screen name="IngredientTimelineScreen" component={IngredientTimelineScreen} options={{ title: '재고 변화 기록' }} />
        <Stack.Screen name="RecipeAdaptationScreen" component={RecipeAdaptationScreen} options={{ title: '냉장고 맞춤 레시피' }} />
        <Stack.Screen
        name="IngredientEditScreen"
        component={IngredientEditScreen}
        options={{ title: '식재료 정보 수정' }}
      />
        <Stack.Screen
          name="RecipeScreen"
          component={RecipeScreen}
          options={{ title: '레시피' }}
        />
        <Stack.Screen
          name="CustomRecipeScreen"
          component={CustomRecipeScreen}
          options={{ title: '나만의 레시피 만들기' }}
        />
        <Stack.Screen
          name="MyRecipesScreen"
          component={MyRecipesScreen}
          options={{ headerShown: false }}
        />
        <Stack.Screen
          name="MyCookbookScreen"
          component={MyCookbookScreen}
          options={{ title: '나만의 레시피' }}
        />
        <Stack.Screen
          name="EditCustomRecipe"
          component={EditCustomRecipe}
          options={{ title: "레시피 수정" }}
        />
        <Stack.Screen
          name="RecommendScreen"
          component={RecommendScreen}
          options={{ title:'레시피 추천'}}
        />
        <Stack.Screen
          name="CookCompleteScreen"
          component={CookCompleteScreen}
          options={{ title: '사용한 재료 정리' }}
        />
        <Stack.Screen
          name="UpdateUserScreen"
          component={UpdateUserScreen}
          options={{ title:'정보 수정'}}
        />


      </Stack.Navigator>
    </NavigationContainer>
  );
};

const styles = StyleSheet.create({
  sessionState: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, backgroundColor: '#F7F7F2' },
  sessionTitle: { color: '#202923', fontSize: 18, fontWeight: '700' },
  sessionMessage: { color: '#7C857F', fontSize: 13, textAlign: 'center', marginTop: 8 },
  sessionRetry: { marginTop: 18, paddingHorizontal: 22, paddingVertical: 12, borderRadius: 12, backgroundColor: '#315B43' },
  sessionRetryText: { color: '#FFFFFF', fontWeight: '700' },
  sessionLogin: { marginTop: 10, padding: 10 },
  sessionLoginText: { color: '#536253', fontWeight: '600' },
});

export default App;
