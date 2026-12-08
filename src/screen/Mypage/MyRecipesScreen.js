import { authenticatedFetch } from '../../authenticatedFetch';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Image, RefreshControl, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { API_BASE_URL } from '../../config';

const green = '#315B43';

export default function MyRecipesScreen({ navigation, route }) {
  const [recipes, setRecipes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const loadRecipes = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const userID = route.params?.userID || await AsyncStorage.getItem('userID');
      if (!userID) throw new Error('로그인이 필요합니다.');
      const response = await authenticatedFetch(`${API_BASE_URL}/api/recipe-history/${encodeURIComponent(userID)}`);
      if (!response.ok) throw new Error('목록을 불러오지 못했습니다.');
      const data = await response.json();
      setRecipes(Array.isArray(data) ? data : []);
    } catch (loadError) {
      console.log('최근 본 레시피를 불러오지 못했습니다:', loadError?.message || loadError);
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [route.params?.userID]);

  useFocusEffect(useCallback(() => { loadRecipes(); }, [loadRecipes]));

  const renderRecipe = ({ item, index }) => (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.88}
      onPress={() => navigation.navigate('RecipeDetail', { id: item.recipeId || item.id, type: 'standard' })}
    >
      {item.imageUrl ? <Image source={{ uri: item.imageUrl }} style={styles.image} /> : (
        <View style={[styles.image, styles.imageFallback]}><Ionicons name="restaurant-outline" size={28} color="#839586" /></View>
      )}
      <View style={styles.cardCopy}>
        <Text style={styles.recipeTitle} numberOfLines={2}>{item.title || '레시피'}</Text>
        <Text style={styles.recipeCaption}>최근에 확인한 요리</Text>
      </View>
      <Ionicons name="chevron-forward" size={19} color="#7C857F" />
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity accessibilityLabel="뒤로 가기" onPress={() => navigation.goBack()} style={styles.headerButton}><Ionicons name="arrow-back" size={21} color="#202923" /></TouchableOpacity>
        <View style={styles.headerCopy}><Text style={styles.eyebrow}>YOUR KITCHEN</Text><Text style={styles.heading}>최근 본 레시피</Text></View>
        <TouchableOpacity accessibilityLabel="새로고침" onPress={loadRecipes} style={styles.headerButton}><Ionicons name="refresh-outline" size={20} color={green} /></TouchableOpacity>
      </View>

      <View style={styles.summary}>
        <View style={styles.summaryIcon}><Ionicons name="time-outline" size={22} color={green} /></View>
        <View style={styles.summaryCopy}><Text style={styles.summaryTitle}>다시 보고 싶은 요리</Text><Text style={styles.summarySubtitle}>최근 확인한 레시피를 모아봤어요.</Text></View>
        <Text style={styles.count}>{recipes.length}<Text style={styles.countUnit}>개</Text></Text>
      </View>

      {loading ? (
        <View style={styles.state}><ActivityIndicator size="large" color={green} /><Text style={styles.stateText}>레시피를 불러오고 있어요</Text></View>
      ) : error ? (
        <View style={styles.state}><Ionicons name="cloud-offline-outline" size={30} color={green} /><Text style={styles.stateTitle}>목록을 불러오지 못했어요</Text><Text style={styles.stateText}>연결을 확인하고 다시 시도해 주세요.</Text><TouchableOpacity onPress={loadRecipes} style={styles.retry}><Text style={styles.retryText}>다시 불러오기</Text></TouchableOpacity></View>
      ) : recipes.length === 0 ? (
        <View style={styles.state}><View style={styles.emptyIcon}><Ionicons name="restaurant-outline" size={27} color={green} /></View><Text style={styles.stateTitle}>아직 본 레시피가 없어요</Text><Text style={styles.stateText}>레시피를 둘러보면 여기에 모아둘게요.</Text><TouchableOpacity onPress={() => navigation.navigate('RecipeScreen', route.params)} style={styles.browse}><Text style={styles.browseText}>레시피 둘러보기</Text></TouchableOpacity></View>
      ) : (
        <FlatList data={recipes} keyExtractor={(item, index) => String(item.id || item.recipeId || index)} renderItem={renderRecipe} contentContainerStyle={styles.list} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={loading} onRefresh={loadRecipes} tintColor={green} />} />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F6F7F2', paddingHorizontal: 20 },
  header: { flexDirection: 'row', alignItems: 'center', paddingTop: 8, paddingBottom: 19 },
  headerButton: { width: 42, height: 42, borderRadius: 15, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E7E9E2', alignItems: 'center', justifyContent: 'center' },
  headerCopy: { flex: 1, paddingLeft: 12 },
  eyebrow: { color: '#718273', fontSize: 9, fontWeight: '800', letterSpacing: 1.3 },
  heading: { color: '#202923', fontSize: 22, fontWeight: '800', marginTop: 2 },
  summary: { flexDirection: 'row', alignItems: 'center', padding: 15, borderRadius: 18, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E7E9E2', marginBottom: 16 },
  summaryIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: '#E8EFE4', alignItems: 'center', justifyContent: 'center' },
  summaryCopy: { flex: 1, marginLeft: 12 },
  summaryTitle: { color: '#202923', fontSize: 13, fontWeight: '800' },
  summarySubtitle: { color: '#7C857F', fontSize: 10, marginTop: 4 },
  count: { color: '#202923', fontSize: 20, fontWeight: '800' },
  countUnit: { color: '#7C857F', fontSize: 11, fontWeight: '500' },
  list: { paddingBottom: 30 },
  card: { flexDirection: 'row', alignItems: 'center', padding: 11, borderRadius: 17, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E7E9E2', marginBottom: 10 },
  image: { width: 68, height: 68, borderRadius: 12, backgroundColor: '#E9EDE6' },
  imageFallback: { alignItems: 'center', justifyContent: 'center' },
  cardCopy: { flex: 1, marginHorizontal: 12 },
  recipeTitle: { color: '#202923', fontSize: 14, fontWeight: '700' },
  recipeCaption: { color: '#7C857F', fontSize: 10, marginTop: 6 },
  state: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, paddingBottom: 70 },
  stateTitle: { color: '#202923', fontSize: 15, fontWeight: '800', marginTop: 12 },
  stateText: { color: '#7C857F', fontSize: 12, marginTop: 8, textAlign: 'center' },
  emptyIcon: { width: 60, height: 60, borderRadius: 20, backgroundColor: '#E8EFE4', alignItems: 'center', justifyContent: 'center' },
  browse: { borderRadius: 13, backgroundColor: green, paddingHorizontal: 17, paddingVertical: 12, marginTop: 18 },
  browseText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  retry: { paddingHorizontal: 16, paddingVertical: 11, backgroundColor: green, borderRadius: 12, marginTop: 17 },
  retryText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
});
