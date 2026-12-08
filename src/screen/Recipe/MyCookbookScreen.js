import React, { useCallback, useState, useRef } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { API_BASE_URL } from '../../config';
import { authenticatedFetch } from '../../authenticatedFetch';
import ImageWithFallback from '../../components/ImageWithFallback';

export default function MyCookbookScreen({ navigation }) {
  const [recipes, setRecipes] = useState([]);
  const [variants, setVariants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const latestRequest = useRef(0);

  const load = useCallback(async () => {
    const requestId = ++latestRequest.current;
    setLoading(true);
    setError(false);
    try {
      const [response, variantResponse] = await Promise.all([
        authenticatedFetch(API_BASE_URL + '/api/user-recipes/list'),
        authenticatedFetch(API_BASE_URL + '/api/recipe-variants'),
      ]);
      if (!response.ok || !variantResponse.ok) throw new Error('레시피를 불러오지 못했습니다.');
      const [rows, savedVariants] = await Promise.all([response.json(), variantResponse.json()]);
      if (requestId !== latestRequest.current) return;
      setRecipes(Array.isArray(rows) ? rows : []);
      setVariants(Array.isArray(savedVariants) ? savedVariants : []);
    } catch {
      if (requestId === latestRequest.current) setError(true);
    } finally {
      if (requestId === latestRequest.current) setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    load();
    return () => { latestRequest.current += 1; };
  }, [load]));

  return <View style={styles.screen}>
    <Text style={styles.kicker}>YOUR COOKBOOK</Text>
    <Text style={styles.title}>나만의 레시피</Text>
    <Text style={styles.subtitle}>직접 만든 요리와 냉장고에 맞춘 레시피를 다시 꺼내보세요.</Text>
    <TouchableOpacity style={styles.add} onPress={() => navigation.navigate('CustomRecipeScreen')}>
      <Ionicons name="add" size={18} color="#FFFFFF" /><Text style={styles.addText}>새 레시피 만들기</Text>
    </TouchableOpacity>
    {loading ? <ActivityIndicator style={styles.state} color="#315B43" /> : error ? (
      <View style={styles.state}><Text style={styles.stateText}>레시피를 불러오지 못했어요.</Text><TouchableOpacity onPress={load}><Text style={styles.retry}>다시 불러오기</Text></TouchableOpacity></View>
    ) : recipes.length === 0 && variants.length === 0 ? (
      <View style={styles.state}><Ionicons name="book-outline" size={30} color="#315B43" /><Text style={styles.stateText}>아직 저장한 레시피가 없어요.</Text></View>
    ) : <FlatList data={[...variants.map(item => ({ ...item, kind: 'variant' })), ...recipes.map(item => ({ ...item, kind: 'custom' }))]}
      keyExtractor={item => `${item.kind}-${item.id}`} contentContainerStyle={styles.list} renderItem={({ item }) => (
      <TouchableOpacity style={styles.card} onPress={() => item.kind === 'variant'
        ? navigation.navigate('RecipeAdaptationScreen', { variantId: item.id })
        : navigation.navigate('RecipeDetail', { id: item.id, type: 'custom' })}>
        <ImageWithFallback uri={null} emptyLabel={item.kind === 'variant' ? 'AI 변형' : item.hasImage ? '상세에서 사진 보기' : '사진 없음'} style={styles.image} />
        <View style={styles.cardCopy}><Text style={styles.cardTitle} numberOfLines={1}>{item.title}</Text><Text style={styles.cardMeta} numberOfLines={1}>{item.kind === 'variant' ? `원본 · ${item.sourceTitle}` : item.ingredients}</Text></View>
        <Ionicons name="chevron-forward" size={18} color="#829483" />
      </TouchableOpacity>
    )} />}
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F7F7F2', padding: 20 },
  kicker: { color: '#718273', fontSize: 10, fontWeight: '800', letterSpacing: 1.4 },
  title: { color: '#202923', fontSize: 26, fontWeight: '800', marginTop: 6 },
  subtitle: { color: '#7C857F', fontSize: 12, marginTop: 5 },
  add: { marginTop: 18, marginBottom: 16, backgroundColor: '#315B43', borderRadius: 13, minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  addText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  state: { marginTop: 60, alignItems: 'center' },
  stateText: { color: '#536253', fontSize: 13, marginTop: 10 },
  retry: { color: '#315B43', fontWeight: '700', marginTop: 12 },
  list: { paddingBottom: 30 },
  card: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 15, borderWidth: 1, borderColor: '#E7E9E2', padding: 10, marginBottom: 9 },
  image: { width: 62, height: 62, borderRadius: 11, backgroundColor: '#E9EDE6' },
  fallback: { alignItems: 'center', justifyContent: 'center' },
  cardCopy: { flex: 1, marginHorizontal: 12 },
  cardTitle: { color: '#202923', fontSize: 14, fontWeight: '700' },
  cardMeta: { color: '#7C857F', fontSize: 11, marginTop: 5 },
});
