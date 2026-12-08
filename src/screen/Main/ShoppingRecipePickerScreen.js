import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { API_BASE_URL } from '../../config';
import { authenticatedFetch } from '../../authenticatedFetch';
import ImageWithFallback from '../../components/ImageWithFallback';

export default function ShoppingRecipePickerScreen({ navigation, route }) {
  const [query, setQuery] = useState('');
  const [publicRecipes, setPublicRecipes] = useState([]);
  const [myRecipes, setMyRecipes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const search = query.trim();
        const [publicResponse, personalResponse] = await Promise.all([
          authenticatedFetch(`${API_BASE_URL}${search ? `/api/recipes/search?keyword=${encodeURIComponent(search)}` : '/api/recipes/today'}`),
          authenticatedFetch(`${API_BASE_URL}/api/user-recipes/list`),
        ]);
        if (!publicResponse.ok || !personalResponse.ok) throw new Error('요리 목록을 불러오지 못했어요.');
        const [publicRows, personalRows] = await Promise.all([publicResponse.json(), personalResponse.json()]);
        if (!active) return;
        setPublicRecipes(Array.isArray(publicRows) ? publicRows : []);
        setMyRecipes(Array.isArray(personalRows) ? personalRows : []);
      } catch (loadError) {
        if (active) setError(loadError.message || '요리 목록을 불러오지 못했어요.');
      } finally { if (active) setLoading(false); }
    };
    const timer = setTimeout(load, query.trim() ? 250 : 0);
    return () => { active = false; clearTimeout(timer); };
  }, [query, retryKey]);

  const own = useMemo(() => myRecipes.filter(row => row.title?.toLowerCase().includes(query.trim().toLowerCase())), [myRecipes, query]);
  const open = (type, id) => navigation.navigate('ShoppingPlanPreviewScreen', {
    type, id, plannedCookDate: route.params?.plannedCookDate,
  });
  const card = (row, type) => {
    const id = type === 'custom' ? row.id : row.rcpSno;
    const title = type === 'custom' ? row.title : row.rcpTtl;
    return <TouchableOpacity key={`${type}-${id}`} style={styles.card} onPress={() => open(type, id)}>
      {type === 'public' ? <ImageWithFallback uri={row.rcpImgUrl} style={styles.image} /> : <View style={styles.customIcon}><Text style={styles.customIconText}>MY</Text></View>}
      <View style={styles.cardCopy}><Text style={styles.cardTitle} numberOfLines={2}>{title}</Text>
        <Text style={styles.cardMeta}>{type === 'custom' ? '나만의 레시피' : '공개 레시피'}{(row.servings || row.ckgInbunNm) ? ` · ${row.servings || row.ckgInbunNm}` : ''}</Text></View>
      <Text style={styles.chevron}>›</Text>
    </TouchableOpacity>;
  };
  return <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
    <Text style={styles.title}>어떤 요리를 만들까요?</Text>
    <Text style={styles.description}>요리를 고르면 냉장고 재료와 비교해 살 재료를 보여드려요.</Text>
    <TextInput value={query} onChangeText={setQuery} placeholder="요리 이름 검색" style={styles.search} autoCorrect={false} />
    {loading ? <ActivityIndicator style={styles.loading} color="#315B43" /> : error ? <View style={styles.notice}><Text style={styles.noticeText}>{error}</Text><TouchableOpacity onPress={() => setRetryKey(value => value + 1)}><Text style={styles.retry}>다시 시도</Text></TouchableOpacity></View> : <>
      {!!own.length && <><Text style={styles.section}>나만의 레시피</Text>{own.map(row => card(row, 'custom'))}</>}
      {!!publicRecipes.length && <><Text style={styles.section}>{query.trim() ? '검색 결과' : '오늘의 요리'}</Text>{publicRecipes.slice(0, 40).map(row => card(row, 'public'))}</>}
      {!own.length && !publicRecipes.length && <View style={styles.notice}><Text style={styles.noticeText}>해당 요리를 찾지 못했어요. 다른 이름으로 검색해 보세요.</Text></View>}
    </>}
  </ScrollView>;
}

const styles = StyleSheet.create({
  screen:{flex:1,backgroundColor:'#F7F7F2'},content:{padding:20,paddingBottom:40},title:{fontSize:24,fontWeight:'800',color:'#202923'},description:{fontSize:13,lineHeight:20,color:'#68756C',marginTop:6,marginBottom:18},search:{height:48,backgroundColor:'#FFF',borderRadius:13,borderWidth:1,borderColor:'#E1E7DD',paddingHorizontal:14,color:'#202923'},loading:{marginTop:30},section:{fontSize:16,fontWeight:'800',color:'#202923',marginTop:25,marginBottom:9},card:{flexDirection:'row',alignItems:'center',gap:12,backgroundColor:'#FFF',borderWidth:1,borderColor:'#E8ECE5',borderRadius:15,padding:10,marginBottom:9},image:{width:62,height:62,borderRadius:10},customIcon:{width:62,height:62,borderRadius:10,backgroundColor:'#E8EFE4',alignItems:'center',justifyContent:'center'},customIconText:{color:'#315B43',fontWeight:'800'},cardCopy:{flex:1},cardTitle:{fontSize:14,fontWeight:'800',color:'#27332B'},cardMeta:{fontSize:11,color:'#7C857F',marginTop:5},chevron:{fontSize:27,color:'#A0ABA1'},notice:{padding:20,backgroundColor:'#FFF',borderRadius:14,marginTop:20},noticeText:{color:'#657168',fontSize:13},retry:{color:'#315B43',fontWeight:'700',marginTop:10},
});
