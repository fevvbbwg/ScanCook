import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  TextInput,
} from 'react-native';
import { useRoute, useNavigation } from '@react-navigation/native';
import { API_BASE_URL } from '../../config';
import ImageWithFallback from '../../components/ImageWithFallback';
import { fetchWithTimeout } from '../../utils/fetchWithTimeout';

const SearchResults = () => {
  const route = useRoute();
  const navigation = useNavigation();
  const initialKeyword = route.params?.keyword || '';

  const [keyword, setKeyword] = useState(initialKeyword);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const latestRequest = useRef(0);

  const fetchSearchResults = async (term) => {
    const query = term.trim();
    if (!query) {
      latestRequest.current += 1;
      setLoading(false);
      setResults([]);
      setLoadError(false);
      return;
    }
    const requestId = latestRequest.current + 1;
    latestRequest.current = requestId;
    setLoading(true);
    setLoadError(false);
    try {
      const params = new URLSearchParams({ keyword: query });
      const response = await fetchWithTimeout(`${API_BASE_URL}/api/recipes/search?${params.toString()}`);
      if (!response.ok) throw new Error(`HTTP status ${response.status}`);
      const data = await response.json();
      if (latestRequest.current === requestId) setResults(Array.isArray(data) ? data : []);
    } catch {
      if (latestRequest.current === requestId) {
        setLoadError(true);
        setResults([]);
      }
    } finally {
      if (latestRequest.current === requestId) setLoading(false);
    }
  };

  useEffect(() => {
    setKeyword(initialKeyword);
    fetchSearchResults(initialKeyword);
  }, [initialKeyword]);

  const handleSearch = () => {
    if (keyword.trim()) {
      fetchSearchResults(keyword.trim());
    }
  };

  return (
    <View style={styles.root}>
      {/* 🔍 검색창 */}
      <View style={styles.searchContainer}>
        <TextInput
          style={styles.searchInput}
          placeholder="레시피 검색"
          value={keyword}
          onChangeText={setKeyword}
          maxLength={80}
          returnKeyType="search"
          onSubmitEditing={handleSearch}
        />
        <TouchableOpacity style={styles.searchButton} onPress={handleSearch} disabled={loading}>
          <Text style={styles.searchButtonText}>{loading ? '검색 중' : '검색'}</Text>
        </TouchableOpacity>
      </View>

      {/* 결과 표시 */}
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#007bff" />
          <Text>검색 중...</Text>
        </View>
      ) : loadError ? (
        <View style={styles.center}>
          <Text>검색에 실패했어요. 연결 상태를 확인해 주세요.</Text>
          <TouchableOpacity style={styles.retryButton} onPress={() => fetchSearchResults(keyword)}>
            <Text style={styles.retryText}>다시 검색</Text>
          </TouchableOpacity>
        </View>
      ) : results.length === 0 ? (
        <View style={styles.center}>
          <Text>검색 결과가 없습니다 😥</Text>
        </View>
      ) : (
        <FlatList
          data={results}
          keyExtractor={(item, index) => String(item.rcpSno || index)}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.card}
              onPress={() => navigation.navigate('RecipeDetail', { id: item.rcpSno })}
            >
              <ImageWithFallback uri={item.rcpImgUrl} style={styles.image} />
              <Text style={styles.title}>{item.rcpTtl}</Text>
            </TouchableOpacity>
          )}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
  searchButtonText: { color: '#FFFFFF', fontWeight: 'bold' },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    backgroundColor: '#f5f5f5',
  },
  searchInput: {
    flex: 1,
    backgroundColor: 'white',
    borderRadius: 8,
    paddingHorizontal: 10,
    height: 40,
    borderWidth: 1,
    borderColor: '#ccc',
  },
  searchButton: {
    marginLeft: 10,
    backgroundColor: '#007bff',
    paddingVertical: 10,
    paddingHorizontal: 15,
    borderRadius: 8,
  },
  list: {
    padding: 10,
  },
  card: {
    marginBottom: 15,
    borderRadius: 10,
    backgroundColor: '#fafafa',
    elevation: 2,
    overflow: 'hidden',
  },
  image: {
    width: '100%',
    height: 150,
  },
  title: {
    padding: 10,
    fontSize: 16,
    fontWeight: 'bold',
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  retryButton: { marginTop: 12, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10, backgroundColor: '#315B43' },
  retryText: { color: '#FFFFFF', fontWeight: '700' },
  imageFallback: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#E8EFE4' },
  fallbackText: { color: '#536253', fontSize: 12 },
});

export default SearchResults;
