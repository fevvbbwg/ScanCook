import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { authenticatedFetch } from '../../authenticatedFetch';
import { API_BASE_URL } from '../../config';

const GREEN = '#315B43';
const canonical = name => (name || '').replace(/\s+/g, '').toLowerCase() === '계란'
  ? '달걀' : (name || '').replace(/\s+/g, '').toLowerCase();

export default function MealTimelineScreen({ route, navigation }) {
  const { groupId } = route.params || {};
  const [detail, setDetail] = useState(null);
  const [inventory, setInventory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [planResponse, stockResponse] = await Promise.all([
        authenticatedFetch(`${API_BASE_URL}/api/meal-plans/${groupId}`),
        authenticatedFetch(`${API_BASE_URL}/api/ingredient/list`),
      ]);
      const plan = await planResponse.json();
      if (!planResponse.ok || !stockResponse.ok) throw new Error(plan.message || '요리 계획을 불러오지 못했어요.');
      setDetail(plan);
      setInventory(await stockResponse.json());
    } catch (cause) { setError(cause.message); }
    finally { setLoading(false); }
  }, [groupId]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const replan = () => Alert.alert('남은 계획을 취소할까요?', '이미 구매하거나 냉장고에 등록한 재료는 유지돼요. 완료한 요리 기록도 유지됩니다.', [
    { text: '돌아가기', style: 'cancel' },
    { text: '취소하고 다시 비교', style: 'destructive', onPress: async () => {
      try {
        const response = await authenticatedFetch(`${API_BASE_URL}/api/meal-plans/${groupId}/cancel`, { method: 'POST' });
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || '계획을 취소하지 못했어요.');
        const firstDone = detail.plans.some(plan => plan.completed);
        const today = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
        const previousDate = detail.plans.find(plan => !plan.completed)?.date;
        if (firstDone) navigation.replace('ShoppingRecipePickerScreen', {
          plannedCookDate: previousDate && previousDate > today ? previousDate : today,
        });
        else navigation.replace('MealPreviewScreen');
      } catch (cause) { Alert.alert('취소 실패', cause.message); }
    } },
  ]);

  const currentAmount = line => inventory.filter(item => canonical(item.name) === canonical(line.name)
    && item.unit === line.unit).reduce((sum, item) => sum + Number(item.quantity || 0), 0);

  return <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
    <Text style={styles.kicker}>냉장고 미래 보기</Text>
    <Text style={styles.title}>저장한 이틀 요리</Text>
    <Text style={styles.description}>실제로 사용한 재료가 바뀌면 남은 요리의 부족량을 다시 계산해요.</Text>
    {loading && <ActivityIndicator color={GREEN} style={styles.loading} />}
    {!!error && <View style={styles.card}><Text style={styles.error}>{error}</Text>
      <TouchableOpacity onPress={load}><Text style={styles.retry}>다시 불러오기</Text></TouchableOpacity></View>}
    {detail && !loading && <>
      {detail.plans.map((plan, index) => <TouchableOpacity key={plan.id} style={styles.card}
        disabled={plan.completed || plan.canceled}
        onPress={() => navigation.navigate('RecipeDetail', { id: plan.recipeId, type: 'public',
          shoppingPlanId: plan.id, groupId, plannedServings: plan.servings })}>
        <Text style={styles.day}>{index === 0 ? '첫째 날' : '둘째 날'} · {plan.date}</Text>
        <Text style={styles.meal}>{plan.title}</Text>
        <Text style={styles.status}>{plan.completed ? '실제 조리 완료' : plan.canceled ? '계획 취소' : '조리 예정'}</Text>
        {!plan.completed && !plan.canceled && <Text style={styles.listed}>조리법·사용량 확인하기 →</Text>}
      </TouchableOpacity>)}
      {detail.nextDay ? <View style={styles.forecast}>
        <Text style={styles.heading}>남은 요리 · {detail.nextDay.title}</Text>
        {(detail.usageDifferences || []).filter(change => detail.nextDay.lines.some(line =>
          canonical(line.name) === canonical(change.name) && line.unit === change.unit))
          .map(change => <Text key={`${change.name}-${change.unit}`} style={styles.reason}>
            앞선 요리에서 {change.name}을 계획 {change.planned}{change.unit}보다
            {change.difference > 0 ? ` ${change.difference}${change.unit} 더` : ` ${-change.difference}${change.unit} 덜`} 사용했어요. 다음 요리 예상에 반영했어요.
          </Text>)}
        <Text style={styles.hint}>현재 등록량과 이 요리에 배정할 수 있는 양을 구별해 보여줘요.</Text>
        {detail.nextDay.lines.map(line => {
          const current = currentAmount(line);
          return <View key={`${line.name}-${line.unit}`} style={styles.line}>
            <Text style={styles.lineTitle}>{line.name} · 필요 {line.needed}{line.unit}</Text>
            <Text style={styles.lineMeta}>현재 등록 {current}{line.unit} · 요리에 배정 {line.fromStock}{line.unit}
              {line.shortage ? ` · 부족 ${line.shortage}${line.unit}` : ''}</Text>
            {line.toAdd > 0 && <Text style={styles.needs}>새로 살 양 {line.toAdd}{line.unit}</Text>}
            {line.alreadyListed > 0 && <Text style={styles.listed}>기존 장보기 목록 {line.alreadyListed}{line.unit}</Text>}
            <Text style={styles.after}>앞선 계획과 이 요리 후 예상 {line.projectedTotal}{line.unit}</Text>
            <TouchableOpacity onPress={() => navigation.navigate('IngredientTimelineScreen', { name: line.name, unit: line.unit })}>
              <Text style={styles.listed}>재고 변화 기록 보기</Text>
            </TouchableOpacity>
          </View>;
        })}
        <Text style={styles.hint}>예상 값은 아직 재고를 차감하지 않아요. 소비기한이나 단위가 다른 재고는 배정에서 빠질 수 있어요.</Text>
      </View> : <View style={styles.card}><Text style={styles.meal}>{detail.overdue ? '계획 날짜가 지났어요. 남은 계획을 다시 비교해 주세요.' : detail.plans.every(plan => plan.completed) ? '이틀 요리가 모두 완료됐어요.' : '남은 계획을 취소했어요.'}</Text></View>}
      {detail.plans.some(plan => !plan.completed && !plan.canceled) &&
        <TouchableOpacity onPress={replan} style={styles.replan}><Text style={styles.replanText}>{detail.plans.some(plan => plan.completed) ? '둘째 날 요리 다시 선택' : '남은 계획 취소하고 다시 비교'}</Text></TouchableOpacity>}
      <TouchableOpacity style={styles.action} onPress={() => navigation.navigate('ShoppingListScreen')}>
        <Text style={styles.actionText}>장보기 목록 확인</Text>
      </TouchableOpacity>
    </>}
  </ScrollView>;
}

const styles = StyleSheet.create({
  screen: { backgroundColor: '#F7F7F2' }, content: { padding: 20, paddingBottom: 44 },
  kicker: { color: GREEN, fontSize: 12, fontWeight: '800' },
  title: { fontSize: 24, fontWeight: '800', color: '#202923', marginTop: 7 },
  description: { color: '#657268', fontSize: 13, lineHeight: 20, marginTop: 8, marginBottom: 20 },
  reason: { color: '#315B43', backgroundColor: '#EDF5EC', borderRadius: 10, padding: 10, marginTop: 10, fontSize: 13, lineHeight: 19 },
  loading: { marginTop: 30 }, card: { backgroundColor: '#FFF', borderRadius: 16, padding: 16, marginBottom: 10 },
  day: { color: GREEN, fontSize: 12, fontWeight: '800' }, meal: { color: '#202923', fontSize: 17, fontWeight: '800', marginTop: 5 },
  status: { color: '#657268', fontSize: 12, marginTop: 6 }, forecast: { backgroundColor: '#FFF', borderRadius: 16, padding: 16, marginTop: 10 },
  heading: { color: '#202923', fontWeight: '800', fontSize: 17 }, hint: { color: '#718273', fontSize: 11, lineHeight: 18, marginTop: 8 },
  line: { borderTopWidth: 1, borderTopColor: '#E9ECE6', marginTop: 12, paddingTop: 12 },
  lineTitle: { color: '#202923', fontSize: 14, fontWeight: '800' }, lineMeta: { color: '#5F6F61', fontSize: 12, marginTop: 5 },
  needs: { color: '#A04D34', fontSize: 12, fontWeight: '700', marginTop: 4 },
  listed: { color: '#315B43', fontSize: 12, marginTop: 4 }, after: { color: GREEN, fontSize: 12, fontWeight: '800', marginTop: 5 },
  action: { padding: 15, alignItems: 'center', borderRadius: 14, backgroundColor: GREEN, marginTop: 18 },
  actionText: { color: '#FFF', fontWeight: '800' }, error: { color: '#A33838' }, retry: { color: GREEN, marginTop: 8, fontWeight: '800' },
  replan: { padding: 14, alignItems: 'center', marginTop: 12 }, replanText: { color: '#A04D34', fontWeight: '800' },
});
