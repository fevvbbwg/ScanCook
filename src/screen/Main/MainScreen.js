import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator,
  Alert, Dimensions, FlatList,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE_URL } from '../../config';
import BottomNav from '../../components/BottomNav';
import ImageWithFallback from '../../components/ImageWithFallback';
import { fetchWithTimeout } from '../../utils/fetchWithTimeout';

const screenWidth = Dimensions.get('window').width;
const COLORS = { bg: '#F7F7F2', ink: '#202923', muted: '#7C857F', green: '#315B43', lime: '#DDE9D6', line: '#E7E9E2', white: '#FFFFFF', orange: '#F0A45D' };

const MainScreen = () => {
  const navigation = useNavigation();
  const [searchKeyword, setSearchKeyword] = useState('');
  const [currentUserID, setCurrentUserID] = useState(null);
  const [recipes, setRecipes] = useState({ today: [], popular: [], simple: [], noodle: [], soup: [], salad: [], side: [] });
  const [recipesLoading, setRecipesLoading] = useState(true);
  const [recipeFailures, setRecipeFailures] = useState([]);

  const fetchHomeRecipes = useCallback(async () => {
    const requests = [
      ['today', '/api/recipes/today'],
      ['popular', '/api/recipes/popular'],
      ['categorized', '/api/ai/recipes/categorized'],
    ];
    setRecipesLoading(true);
    setRecipeFailures([]);
    const results = await Promise.allSettled(requests.map(async ([key, endpoint, category]) => {
      const response = await fetchWithTimeout(`${API_BASE_URL}${endpoint}`);
      if (!response.ok) throw new Error(`홈 레시피 요청 실패 (${response.status})`);
      const data = await response.json();
      if (key === 'categorized') {
        const categories = { simple: data['간단 요리'], seasonal: data['재료별 요리'], diet: data['다이어트 음식'] };
        if (Object.values(categories).some(rows => !Array.isArray(rows))) throw new Error('레시피 응답 형식 오류');
        setRecipes(previous => ({ ...previous, ...categories }));
      } else {
        if (!Array.isArray(data)) throw new Error('레시피 응답 형식 오류');
        setRecipes(previous => ({ ...previous, [key]: data }));
      }
      return key;
    }));
    setRecipeFailures(results.flatMap((result, index) => result.status === 'rejected' ? [requests[index][0]] : []));
    setRecipesLoading(false);
  }, []);

  useEffect(() => {
    AsyncStorage.getItem('userID').then(setCurrentUserID);
    fetchHomeRecipes();
  }, [fetchHomeRecipes]);

  const handleSearch = () => {
    const trimmed = searchKeyword.trim();
    if (!trimmed) return Alert.alert('검색어를 입력하세요.');
    navigation.navigate('SearchResults', { keyword: trimmed });
  };
  const handleTabPress = screen => navigation.navigate(screen, { userID: currentUserID || '정보 없음' });
  const handleMore = type => navigation.navigate('MoreRecipesScreen', { section: type, userID: currentUserID });
  const hasRecipes = Object.values(recipes).some(items => items.length > 0);

  const renderRecipeRow = (title, dataKey) => (
    <View style={styles.section} key={dataKey}>
      <View style={styles.sectionHeader}>
        <View><Text style={styles.sectionTitle}>{title}</Text><Text style={styles.sectionCaption}>오늘은 이 메뉴 어때요?</Text></View>
        <TouchableOpacity onPress={() => handleMore(dataKey)} style={styles.moreButton}><Text style={styles.moreText}>전체보기</Text><Ionicons name="chevron-forward" size={14} color={COLORS.green} /></TouchableOpacity>
      </View>
      <FlatList
        data={recipes[dataKey]}
        keyExtractor={(item, index) => String(item.rcpSno || index)}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.horizontalListContent}
        renderItem={({ item }) => (
          <TouchableOpacity style={styles.recipeCard} onPress={() => navigation.navigate('RecipeDetail', { id: item.rcpSno })}>
            <ImageWithFallback uri={item.rcpImgUrl} style={styles.recipeImage} />
            <View style={styles.recipeInfo}><Text style={styles.recipeLabel} numberOfLines={2}>{item.rcpTtl}</Text><Text style={styles.recipeMeta}>간단하게 만들어봐요</Text></View>
          </TouchableOpacity>
        )}
        ListEmptyComponent={<View style={styles.emptyCard}><Ionicons name="leaf-outline" size={21} color={COLORS.green} /><Text style={styles.emptyText}>레시피를 불러오고 있어요</Text></View>}
      />
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <View style={styles.topBar}>
          <View><Text style={styles.brand}>scancook<Text style={styles.brandDot}>.</Text></Text><Text style={styles.eyebrow}>오늘의 한 끼를 가볍게</Text></View>
          <TouchableOpacity style={styles.avatar} onPress={() => handleTabPress('Mypage')}><Ionicons name="person-outline" size={19} color={COLORS.green} /></TouchableOpacity>
        </View>

        <View style={styles.searchBar}>
          <Ionicons name="search-outline" size={20} color={COLORS.muted} />
          <TextInput placeholder="재료나 요리 이름 검색" placeholderTextColor="#9AA29C" value={searchKeyword} onChangeText={setSearchKeyword} onSubmitEditing={handleSearch} style={styles.input} returnKeyType="search" maxLength={80} />
          <TouchableOpacity onPress={handleSearch}><Text style={styles.searchAction}>검색</Text></TouchableOpacity>
        </View>

        <View style={styles.heroCard}>
          <View style={styles.heroCopy}>
            <Text style={styles.heroKicker}>SCANCOOK PICK</Text>
            <Text style={styles.heroTitle}>냉장고 속 재료로{ '\n' }오늘의 메뉴 찾기</Text>
            <Text style={styles.heroBody}>있는 재료를 골라 딱 맞는 레시피를 만나보세요.</Text>
            <TouchableOpacity style={styles.heroButton} onPress={() => handleTabPress('RecommendScreen')}>
              <Text style={styles.heroButtonText}>레시피 추천받기</Text><Ionicons name="arrow-forward" size={16} color={COLORS.green} />
            </TouchableOpacity>
          </View>
          <View style={styles.heroArt}><Text style={styles.heroEmoji}>🥑</Text><View style={styles.artLeaf}><Text style={styles.tomatoEmoji}>🍅</Text></View></View>
        </View>

        <View style={styles.quickActions}>
          <TouchableOpacity style={styles.quickCard} onPress={() => handleTabPress('FridgeScreen')}><View style={[styles.quickIcon, styles.fridgeQuickIcon]}><Ionicons name="cube-outline" size={21} color={COLORS.green} /></View><View style={styles.quickCopy}><Text numberOfLines={1} style={styles.quickTitle}>내 냉장고</Text><Text numberOfLines={1} style={styles.quickSub}>재료 확인하기</Text></View><Ionicons name="chevron-forward" size={17} color="#9AA29C" /></TouchableOpacity>
          <TouchableOpacity style={styles.quickCard} onPress={() => handleTabPress('ReceiptScanScreen')}><View style={[styles.quickIcon, styles.receiptQuickIcon]}><Ionicons name="receipt-outline" size={21} color="#B86D32" /></View><View style={styles.quickCopy}><Text numberOfLines={1} style={styles.quickTitle}>영수증 등록</Text><Text numberOfLines={1} style={styles.quickSub}>냉장 식품만 담기</Text></View><Ionicons name="chevron-forward" size={17} color="#9AA29C" /></TouchableOpacity>
        </View>

        {recipeFailures.length > 0 && <View style={styles.homeLoadWarning}>
          <Text style={styles.homeLoadWarningText}>일부 레시피를 불러오지 못했어요.</Text>
          <TouchableOpacity onPress={fetchHomeRecipes} disabled={recipesLoading}><Text style={styles.homeLoadRetry}>{recipesLoading ? '불러오는 중…' : '다시 시도'}</Text></TouchableOpacity>
        </View>}
        {hasRecipes ? <>
          {recipes.today.length > 0 && renderRecipeRow('추천 레시피', 'today')}
          {recipes.popular.length > 0 && renderRecipeRow('인기 레시피', 'popular')}
          {recipes.simple.length > 0 && renderRecipeRow('간단 요리', 'simple')}
          {recipes.seasonal?.length > 0 && renderRecipeRow('재료별 요리', 'seasonal')}
          {recipes.diet?.length > 0 && renderRecipeRow('가벼운 한 끼', 'diet')}
        </> : recipesLoading ? <View style={styles.homeEmpty}><ActivityIndicator color={COLORS.green} /><Text style={styles.homeLoadingText}>레시피를 불러오고 있어요.</Text></View>
          : recipeFailures.length > 0 ? <View style={styles.homeEmpty}><View style={styles.homeEmptyIcon}><Ionicons name="cloud-offline-outline" size={26} color={COLORS.green} /></View><View style={styles.homeEmptyCopy}><Text style={styles.homeEmptyTitle}>레시피를 불러오지 못했어요</Text><Text style={styles.homeEmptySubtitle}>연결을 확인하고 다시 시도해 주세요.</Text></View><TouchableOpacity style={styles.homeEmptyButton} onPress={fetchHomeRecipes}><Text style={styles.homeEmptyButtonText}>다시 시도</Text><Ionicons name="refresh" size={15} color={COLORS.green} /></TouchableOpacity></View>
            : <View style={styles.homeEmpty}><View style={styles.homeEmptyIcon}><Ionicons name="restaurant-outline" size={26} color={COLORS.green} /></View><View style={styles.homeEmptyCopy}><Text style={styles.homeEmptyTitle}>오늘은 뭘 먹을까요?</Text><Text style={styles.homeEmptySubtitle}>냉장고와 레시피에서 메뉴를 찾아보세요.</Text></View><TouchableOpacity style={styles.homeEmptyButton} onPress={() => handleTabPress('RecipeScreen')}><Text style={styles.homeEmptyButtonText}>레시피 보기</Text><Ionicons name="arrow-forward" size={15} color={COLORS.green} /></TouchableOpacity></View>}
      </ScrollView>
      <BottomNav navigation={navigation} userID={currentUserID || '정보 없음'} active="MainScreen" />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  horizontalListContent: { paddingRight: 20 },
  homeLoadWarning: { marginHorizontal: 20, marginBottom: 14, padding: 12, borderRadius: 12, backgroundColor: '#FFF5E8', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  homeLoadWarningText: { color: '#76572C', fontSize: 12 },
  homeLoadRetry: { color: COLORS.green, fontSize: 12, fontWeight: '700' },
  homeLoadingText: { color: COLORS.muted, fontSize: 12, marginTop: 10 },
  tomatoEmoji: { fontSize: 27 },
  fridgeQuickIcon: { backgroundColor: '#E5EFE0' },
  receiptQuickIcon: { backgroundColor: '#FBEBDD' },
  container: { flex: 1, backgroundColor: COLORS.bg }, content: { paddingBottom: 26 },
  topBar: { paddingHorizontal: 22, paddingTop: 10, paddingBottom: 17, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brand: { fontSize: 24, fontWeight: '800', letterSpacing: -0.8, color: COLORS.ink }, brandDot: { color: COLORS.orange }, eyebrow: { marginTop: 3, fontSize: 12, color: COLORS.muted },
  avatar: { width: 42, height: 42, borderRadius: 15, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: COLORS.line },
  searchBar: { marginHorizontal: 20, height: 50, borderRadius: 15, backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.line, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center' }, input: { flex: 1, paddingHorizontal: 10, fontSize: 14, color: COLORS.ink }, searchAction: { color: COLORS.green, fontWeight: '700', fontSize: 13 },
  heroCard: { marginHorizontal: 20, marginTop: 18, marginBottom: 16, minHeight: 206, borderRadius: 24, padding: 20, backgroundColor: COLORS.green, overflow: 'hidden', flexDirection: 'row' }, heroCopy: { flex: 1, zIndex: 1 }, heroKicker: { fontSize: 10, letterSpacing: 1.4, fontWeight: '800', color: '#C6D8C7' }, heroTitle: { marginTop: 9, fontSize: 22, lineHeight: 29, fontWeight: '800', color: COLORS.white, letterSpacing: -0.5 }, heroBody: { marginTop: 7, maxWidth: 220, color: '#D8E4D9', fontSize: 12, lineHeight: 18 }, heroButton: { alignSelf: 'flex-start', marginTop: 14, backgroundColor: '#F4F1E8', borderRadius: 12, paddingHorizontal: 13, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 7 }, heroButtonText: { color: COLORS.green, fontWeight: '700', fontSize: 12 }, heroArt: { width: 76, alignItems: 'center', justifyContent: 'center', marginLeft: -4 }, heroEmoji: { fontSize: 63 }, artLeaf: { position: 'absolute', right: -4, bottom: 16, width: 48, height: 48, backgroundColor: '#F4F1E8', borderRadius: 17, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '10deg' }] },
  quickActions: { marginHorizontal: 20, flexDirection: 'row', gap: 10, marginBottom: 27 }, quickCard: { flex: 1, minWidth: 0, minHeight: 72, borderRadius: 17, backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.line, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 8 }, quickIcon: { width: 36, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center' }, quickCopy: { flex: 1, minWidth: 0 }, quickTitle: { color: COLORS.ink, fontSize: 12, fontWeight: '700' }, quickSub: { color: COLORS.muted, fontSize: 10, marginTop: 3 },
  section: { marginBottom: 26 }, sectionHeader: { paddingHorizontal: 21, marginBottom: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, sectionTitle: { fontSize: 18, fontWeight: '800', letterSpacing: -0.4, color: COLORS.ink }, sectionCaption: { marginTop: 3, color: COLORS.muted, fontSize: 11 }, moreButton: { flexDirection: 'row', alignItems: 'center', gap: 2 }, moreText: { color: COLORS.green, fontSize: 11, fontWeight: '700' },
  recipeCard: { width: screenWidth * 0.43, marginLeft: 20, backgroundColor: COLORS.white, borderRadius: 17, overflow: 'hidden', borderWidth: 1, borderColor: COLORS.line }, recipeImage: { width: '100%', height: 116, backgroundColor: '#E9EDE6' }, imagePlaceholder: { justifyContent: 'center', alignItems: 'center' }, recipeInfo: { paddingHorizontal: 12, paddingVertical: 10 }, recipeLabel: { fontSize: 13, lineHeight: 18, fontWeight: '700', color: COLORS.ink }, recipeMeta: { fontSize: 10, color: COLORS.muted, marginTop: 4 }, emptyCard: { marginLeft: 20, width: screenWidth - 40, padding: 18, backgroundColor: COLORS.white, borderRadius: 15, borderWidth: 1, borderColor: COLORS.line, flexDirection: 'row', alignItems: 'center', gap: 9 }, emptyText: { fontSize: 12, color: COLORS.muted },
  homeEmpty: { marginHorizontal: 20, padding: 20, borderRadius: 20, backgroundColor: '#E8EFE4', alignItems: 'flex-start' },
  homeEmptyIcon: { width: 48, height: 48, borderRadius: 15, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center' },
  homeEmptyCopy: { marginTop: 13 }, homeEmptyTitle: { fontSize: 17, fontWeight: '800', color: COLORS.ink }, homeEmptySubtitle: { fontSize: 12, color: COLORS.muted, marginTop: 5 },
  homeEmptyButton: { marginTop: 17, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: COLORS.white, borderRadius: 11, flexDirection: 'row', alignItems: 'center', gap: 7 }, homeEmptyButtonText: { fontSize: 12, fontWeight: '700', color: COLORS.green },
  safeTab: { backgroundColor: COLORS.white, borderTopWidth: 1, borderColor: COLORS.line }, tabBar: { height: 58, flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', backgroundColor: COLORS.white }, tabItem: { alignItems: 'center', justifyContent: 'center', minWidth: 52 }, tabLabel: { fontSize: 10, marginTop: 3, color: '#9AA29C' }, activeTab: { color: COLORS.green, fontWeight: '700' },
});

export default MainScreen;
