import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { authenticatedFetch } from '../../authenticatedFetch';
import { API_BASE_URL } from '../../config';

const GREEN = '#315B43';
const todayInSeoul = () => new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);

export default function MealPreviewScreen({ navigation }) {
  const [recipes, setRecipes] = useState([]);
  const [first, setFirst] = useState(null);
  const [second, setSecond] = useState(null);
  const [firstServings, setFirstServings] = useState(2);
  const [secondServings, setSecondServings] = useState(2);
  const [comparison, setComparison] = useState(null);
  const [swapped, setSwapped] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const request = useRef({ key: '', id: '' });

  useEffect(() => {
    authenticatedFetch(`${API_BASE_URL}/api/meal-preview/recipes`)
      .then(async response => {
        if (!response.ok) throw new Error('비교할 레시피를 불러오지 못했어요.');
        const rows = await response.json();
        setRecipes(rows);
        setFirst(rows.find(row => row.id === 900004)?.id || rows[0]?.id || null);
        setSecond(rows.find(row => row.id === 900002)?.id || rows[1]?.id || null);
      }).catch(cause => setError(cause.message)).finally(() => setLoading(false));
  }, []);

  const compare = async () => {
    if (!first || !second || first === second) {
      Alert.alert('요리를 확인해 주세요', '서로 다른 요리 두 개를 선택해 주세요.');
      return;
    }
    setLoading(true);
    setError('');
    setComparison(null);
    setSwapped(false);
    try {
      const body = { firstRecipeId: first, secondRecipeId: second, firstServings,
        secondServings, firstDate: todayInSeoul() };
      const response = await authenticatedFetch(`${API_BASE_URL}/api/meal-preview/compare`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || '요리 순서를 비교하지 못했어요.');
      setComparison({ body, result: data });
    } catch (cause) { setError(cause.message); }
    finally { setLoading(false); }
  };

  const save = async () => {
    if (!comparison || saving) return;
    const key = JSON.stringify({ body: comparison.body, swapped, fingerprint: comparison.result.fingerprint });
    if (request.current.key !== key) request.current = { key,
      id: `meal_${Date.now()}_${Math.random().toString(36).slice(2, 10)}` };
    setSaving(true);
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}/api/meal-plans`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId: request.current.id, meals: comparison.body, swapped,
          fingerprint: comparison.result.fingerprint }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || '계획을 저장하지 못했어요.');
      Alert.alert('이틀 요리를 계획했어요', '장보기 목록에서 날짜별 계획과 살 재료를 확인해 주세요.', [
        { text: '장보기 보기', onPress: () => navigation.goBack() },
      ]);
    } catch (cause) { Alert.alert('저장하지 못했어요', cause.message); }
    finally { setSaving(false); }
  };

  const picker = (label, selected, onSelect, other) => <View style={styles.section}>
    <Text style={styles.label}>{label}</Text>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.choices}>
      {recipes.filter(row => row.id !== other).map(row => <TouchableOpacity key={row.id}
        style={[styles.choice, row.id === selected && styles.choiceActive]}
        onPress={() => { onSelect(row.id); setComparison(null); }}>
        <Text style={[styles.choiceText, row.id === selected && styles.choiceTextActive]}>{row.title}</Text>
      </TouchableOpacity>)}
    </ScrollView>
  </View>;

  const servingsPicker = (value, setValue) => <View style={styles.servings}>
    {[1, 2, 3, 4].map(amount => <TouchableOpacity key={amount}
      style={[styles.serving, amount === value && styles.servingActive]}
      onPress={() => { setValue(amount); setComparison(null); }}>
      <Text style={amount === value ? styles.servingActiveText : styles.servingText}>{amount}인분</Text>
    </TouchableOpacity>)}
  </View>;

  const scenario = comparison?.result?.[swapped ? 'secondThenFirst' : 'firstThenSecond'];
  return <View style={styles.screen}>
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={styles.kicker}>냉장고 미래 보기</Text>
      <Text style={styles.title}>어떤 요리를 먼저 할까요?</Text>
      <Text style={styles.description}>같은 냉장고에서 오늘과 내일의 요리 순서를 바꿔 보고 장보기를 비교해요.</Text>
      {picker('첫 번째 요리', first, setFirst, second)}
      {servingsPicker(firstServings, setFirstServings)}
      {picker('두 번째 요리', second, setSecond, first)}
      {servingsPicker(secondServings, setSecondServings)}
      {loading ? <ActivityIndicator color={GREEN} style={styles.loading} /> : null}
      {!!error && <Text style={styles.error}>{error}</Text>}
      {!loading && <TouchableOpacity style={styles.compare} onPress={compare}>
        <Text style={styles.buttonText}>두 순서 비교하기</Text>
      </TouchableOpacity>}
      {scenario && <View style={styles.result}>
        <View style={styles.resultHeader}><Text style={styles.resultTitle}>{swapped ? '순서 B' : '순서 A'}</Text>
          <TouchableOpacity onPress={() => setSwapped(value => !value)}><Text style={styles.swap}>순서 바꾸기 ↔</Text></TouchableOpacity></View>
        <Text style={styles.summary}>새 목록 추가 {scenario.newItemTypes}종 · 기존 목록 반영 {scenario.pendingItemTypes}종</Text>
        {scenario.days.map((day, index) => <View key={`${day.date}-${day.recipeId}`} style={styles.day}>
          <Text style={styles.dayTitle}>{index === 0 ? '오늘' : '내일'} · {day.title} · {day.servings}인분</Text>
          {day.lines.map(line => <Text key={`${line.name}-${line.unit}`} style={styles.line}>
            {line.name} {line.needed}{line.unit} · 재고 {line.fromStock}{line.unit}
            {line.toAdd > 0 ? ` · 새로 ${line.toAdd}${line.unit}` : line.alreadyListed > 0
              ? ` · 기존 목록 ${line.alreadyListed}${line.unit}` : ''}
          </Text>)}
        </View>)}
        <Text style={styles.note}>장보기 목록에 담긴 재료는 구매 후 보관함에 등록해야 실제 재고가 돼요.</Text>
        <TouchableOpacity style={styles.save} disabled={saving} onPress={save}>
          <Text style={styles.buttonText}>{saving ? '저장 중...' : '이 순서로 이틀 계획 저장'}</Text>
        </TouchableOpacity>
      </View>}
    </ScrollView>
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F7F7F2' },
  content: { padding: 20, paddingBottom: 40 },
  kicker: { color: GREEN, fontWeight: '800', fontSize: 12 },
  title: { color: '#202923', fontSize: 24, fontWeight: '800', marginTop: 8 },
  description: { color: '#657268', fontSize: 13, lineHeight: 20, marginTop: 8, marginBottom: 24 },
  section: { marginTop: 16 }, label: { color: '#202923', fontSize: 15, fontWeight: '800' },
  choices: { gap: 8, paddingVertical: 10 }, choice: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 20, backgroundColor: '#E8EDE7' },
  choiceActive: { backgroundColor: GREEN }, choiceText: { color: '#445347', fontWeight: '700' }, choiceTextActive: { color: '#FFF' },
  servings: { flexDirection: 'row', gap: 8 }, serving: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10, backgroundColor: '#E8EDE7' },
  servingActive: { backgroundColor: '#CFE1D1' }, servingText: { color: '#657268' }, servingActiveText: { color: GREEN, fontWeight: '800' },
  loading: { marginTop: 28 }, error: { color: '#A33838', marginTop: 16 },
  compare: { marginTop: 22, padding: 15, borderRadius: 14, alignItems: 'center', backgroundColor: GREEN },
  buttonText: { color: '#FFF', fontWeight: '800', fontSize: 14 },
  result: { marginTop: 22, padding: 16, borderRadius: 18, backgroundColor: '#FFF' },
  resultHeader: { flexDirection: 'row', justifyContent: 'space-between' }, resultTitle: { fontSize: 18, color: '#202923', fontWeight: '800' },
  swap: { color: GREEN, fontWeight: '800' }, summary: { color: '#335C41', marginTop: 10, fontWeight: '700' },
  day: { marginTop: 18, borderTopWidth: 1, borderTopColor: '#E7E9E2', paddingTop: 12 },
  dayTitle: { fontSize: 14, fontWeight: '800', color: '#202923' }, line: { color: '#526255', marginTop: 6, fontSize: 12 },
  note: { marginTop: 15, fontSize: 11, lineHeight: 17, color: '#718273' },
  save: { marginTop: 18, padding: 15, borderRadius: 14, alignItems: 'center', backgroundColor: GREEN },
});
