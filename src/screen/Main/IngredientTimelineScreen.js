import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { authenticatedFetch } from '../../authenticatedFetch';
import { API_BASE_URL } from '../../config';

const labels = {
  BASELINE: '기존 재고', DIRECT_ADD: '직접 등록', DELETE: '삭제', EDIT: '수량 수정',
  EDIT_MOVE_OUT: '이름·단위 수정 전', EDIT_MOVE_IN: '이름·단위 수정 후',
  INCREASE: '수량 추가', CONSUME: '재료 사용', COOK: '요리 완료',
  RECEIPT: '영수증 확인', SHOPPING: '장보기 보관',
};

export default function IngredientTimelineScreen({ route }) {
  const { name, unit } = route.params || {};
  const [timeline, setTimeline] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}/api/ingredient/timeline?name=${encodeURIComponent(name)}&unit=${encodeURIComponent(unit)}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || '변화 기록을 불러오지 못했어요.');
      setTimeline(data);
      setError('');
    } catch (cause) { setError(cause.message); }
  }, [name, unit]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const showReceipt = async id => {
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}/api/ingredient/receipt-item/${id}`);
      const item = await response.json();
      if (!response.ok) throw new Error(item.message || '확정한 품목을 불러오지 못했어요.');
      const packageText = item.contentAmount ? ` · 확인한 내용량 ${item.contentAmount}${item.contentUnit}` : '';
      Alert.alert('확정한 영수증 품목', `${item.confirmedName} ${item.inputQuantity}${item.inputUnit || '개'}${packageText}\n냉장고에 ${item.storedQuantity}${item.storedUnit} 등록`);
    } catch (cause) { Alert.alert('불러오지 못했어요', cause.message); }
  };

  return <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
    <Text style={styles.kicker}>재고 변화 기록</Text>
    <Text style={styles.title}>{name} · {unit}</Text>
    {!!error && <TouchableOpacity onPress={load}><Text style={styles.error}>{error} · 다시 시도</Text></TouchableOpacity>}
    {!timeline && !error && <ActivityIndicator color="#315B43" />}
    {timeline && <>
      <View style={styles.total}><Text style={styles.totalLabel}>현재 등록량</Text>
        <Text style={styles.totalValue}>{timeline.current}{unit}</Text></View>
      {timeline.recorded !== timeline.current && <Text style={styles.error}>변화 기록과 현재 재고가 일치하지 않아요. 운영자에게 확인해 주세요.</Text>}
      {timeline.movements.map(row => <View key={row.id} style={styles.row}>
        <View style={styles.rowTop}><Text style={styles.reason}>{labels[row.reason] || row.reason}</Text>
          <Text style={[styles.amount, row.delta < 0 && styles.negative]}>{row.delta > 0 ? '+' : ''}{row.delta}{unit}</Text></View>
        <Text style={styles.meta}>재고 행 #{row.ingredientId} · {String(row.createdAt || '').replace('T', ' ').slice(0, 16)}</Text>
        {row.reason === 'RECEIPT' && row.sourceId && <TouchableOpacity onPress={() => showReceipt(row.sourceId)}>
          <Text style={styles.link}>확정한 영수증 품목 보기</Text></TouchableOpacity>}
        {row.reason === 'COOK' && row.sourceId && <Text style={styles.meta}>요리 계획 #{row.sourceId}</Text>}
      </View>)}
    </>}
  </ScrollView>;
}

const styles = StyleSheet.create({
  screen: { backgroundColor: '#F7F7F2' }, content: { padding: 20, paddingBottom: 40 },
  kicker: { color: '#315B43', fontSize: 12, fontWeight: '800' },
  title: { color: '#202923', fontSize: 24, fontWeight: '800', marginTop: 6, marginBottom: 16 },
  total: { backgroundColor: '#315B43', borderRadius: 16, padding: 18, marginBottom: 14 },
  totalLabel: { color: '#D9E9DC', fontSize: 12 }, totalValue: { color: '#FFF', fontSize: 27, fontWeight: '800', marginTop: 3 },
  row: { backgroundColor: '#FFF', borderRadius: 14, padding: 16, marginBottom: 9 },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between' },
  reason: { color: '#202923', fontSize: 14, fontWeight: '800' },
  amount: { color: '#315B43', fontSize: 15, fontWeight: '800' }, negative: { color: '#A04D34' },
  meta: { color: '#718273', fontSize: 11, marginTop: 6 },
  link: { color: '#315B43', fontSize: 12, fontWeight: '800', marginTop: 10 },
  error: { color: '#A33838', marginBottom: 12 },
});
