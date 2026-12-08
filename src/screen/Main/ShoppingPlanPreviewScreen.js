import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE_URL } from '../../config';
import { authenticatedFetch } from '../../authenticatedFetch';
import { matchesIngredient, normalizeIngredient, parseRecipeIngredientDetails } from '../../utils/recipeIngredients';

const UNITS = ['개', '팩', '봉', '병', '통', 'g', 'ml'];
const usable = (item, cookDate) => {
  if (Number(item.quantity) <= 0) return false;
  if (!item.expirationDate) return true;
  return /^\d{4}-\d{2}-\d{2}$/.test(item.expirationDate)
    && item.expirationDate >= cookDate;
};

export default function ShoppingPlanPreviewScreen({ route, navigation }) {
  const { type = 'public', id, plannedCookDate } = route.params || {};
  const requestId = useRef(`plan_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`);
  const [recipe, setRecipe] = useState(null);
  const [lines, setLines] = useState([]);
  const [servings, setServings] = useState('');
  const [baseServings, setBaseServings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const userID = await AsyncStorage.getItem('userID');
      if (!userID) throw new Error('로그인이 필요해요.');
      const [recipeResponse, fridgeResponse, listResponse, needsResponse] = await Promise.all([
        authenticatedFetch(`${API_BASE_URL}${type === 'custom' ? `/api/user-recipes/${encodeURIComponent(id)}` : `/api/recipes/${encodeURIComponent(id)}`}`),
        authenticatedFetch(`${API_BASE_URL}/api/ingredient/list?userID=${encodeURIComponent(userID)}`),
        authenticatedFetch(`${API_BASE_URL}/api/shopping-list`),
        authenticatedFetch(`${API_BASE_URL}/api/shopping-list/plans/needs`),
      ]);
      if (!recipeResponse.ok) throw new Error('요리를 불러오지 못했어요.');
      if (!fridgeResponse.ok) throw new Error('냉장고 정보를 불러오지 못했어요. 다시 시도해 주세요.');
      if (!listResponse.ok || !needsResponse.ok) throw new Error('기존 장보기 계획을 불러오지 못했어요.');
      const [data, fridge, shopping, planned] = await Promise.all([
        recipeResponse.json(), fridgeResponse.json(), listResponse.json(), needsResponse.json(),
      ]);
      const raw = type === 'custom' ? data.ingredients : data.ckgMtrlCn;
      const parsed = parseRecipeIngredientDetails(raw).reduce((result, entry) => {
        const previous = entry.quantityKnown && result.find(row => row.quantityKnown
          && row.unit === entry.unit && normalizeIngredient(row.name) === normalizeIngredient(entry.name));
        if (previous) {
          previous.quantity += entry.quantity;
          previous.raw += `, ${entry.raw}`;
          previous.optional = previous.optional && entry.optional;
        } else result.push({ ...entry });
        return result;
      }, []);
      parsed.forEach(entry => {
        if (entry.quantityKnown && entry.quantity > (['g', 'ml'].includes(entry.unit) ? 100000 : 99)) {
          entry.quantityKnown = false;
          entry.quantity = null;
          entry.unit = null;
        }
      });
      if (!parsed.length) throw new Error('이 요리에는 재료 정보가 없어요. 레시피를 확인하거나 직접 재료를 추가해 주세요.');
      const cookDate = plannedCookDate || new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const built = parsed.map((entry, index) => {
        const same = row => matchesIngredient(row.name, entry.name);
        const known = entry.quantityKnown;
        const stock = fridge.filter(row => same(row) && usable(row, cookDate));
        const reserved = planned.filter(row => same(row));
        const listed = shopping.filter(row => (same(row) || row.requestedName && matchesIngredient(row.requestedName, entry.name))
          && !row.completedAt && !row.fridgeIngredientId);
        const substituteExists = shopping.some(row => row.requestedName && matchesIngredient(row.requestedName, entry.name));
        const uncertainMatch = substituteExists || [...stock, ...reserved, ...listed].some(row => row.unit !== entry.unit || row.quantity == null);
        const stockQuantity = stock.filter(row => row.unit === entry.unit).reduce((sum, row) => sum + Number(row.quantity || 0), 0);
        const reservedQuantity = reserved.filter(row => row.unit === entry.unit).reduce((sum, row) => sum + Number(row.quantity || 0), 0);
        const listedQuantity = listed.filter(row => row.unit === entry.unit).reduce((sum, row) => sum + Number(row.quantity || 0), 0);
        const shortage = known ? Math.max(0, entry.quantity + reservedQuantity - stockQuantity - listedQuantity) : 1;
        const quantityConfirmed = known && !uncertainMatch;
        return { ...entry, baseQuantity: entry.quantity, key: `${index}-${entry.name}`, selected: !entry.optional && (shortage > 0 || !known || uncertainMatch),
          shoppingQuantity: String(shortage || entry.quantity || 1), shoppingUnit: entry.unit || '개',
          quantityConfirmed, needsManualCoverage: uncertainMatch, stockQuantity, reservedQuantity, listedQuantity,
          status: !known ? '레시피의 필요량 확인 필요' : substituteExists ? '이전에 대체 구매한 재료가 있어요 · 직접 확인'
            : uncertainMatch ? '보유 재료의 단위 확인 필요'
            : shortage ? `${shortage}${entry.unit} 더 필요` : '필요량 확보됨' };
      });
      setRecipe(data);
      setLines(built);
      const originalServings = type === 'custom' ? data.servings : data.ckgInbunNm;
      const match = String(originalServings || '').match(/\d+/);
      setServings(match ? match[0] : '');
      setBaseServings(match ? Number(match[0]) : null);
    } catch (loadError) { setError(loadError.message || '재료를 불러오지 못했어요.'); }
    finally { setLoading(false); }
  }, [type, id, plannedCookDate]);
  useEffect(() => { load(); }, [load]);

  const update = (key, change) => setLines(current => current.map(row => row.key === key ? { ...row, ...change } : row));
  const changeServings = value => {
    setServings(value);
    const target = Number(value);
    if (!baseServings || !Number.isInteger(target) || target < 1 || target > 99) return;
    setLines(current => current.map(row => {
      if (!row.baseQuantity) return row;
      const scaled = row.baseQuantity * target / baseServings;
      const maximum = ['g', 'ml'].includes(row.unit) ? 100000 : 99;
      const known = Number.isInteger(scaled) && scaled >= 1 && scaled <= maximum;
      const shortage = known ? Math.max(0, scaled + row.reservedQuantity - row.stockQuantity - row.listedQuantity) : 1;
      return { ...row, quantity: known ? scaled : null, quantityKnown: known,
        shoppingQuantity: String(shortage || scaled || 1), selected: !row.optional && (shortage > 0 || row.needsManualCoverage),
        quantityConfirmed: known && row.quantityConfirmed,
        status: known ? shortage ? `${shortage}${row.unit} 더 필요` : '필요량 확보됨' : '인분에 맞는 수량 확인 필요' };
    }));
  };
  const save = async () => {
    if (servings && (!Number.isInteger(Number(servings)) || Number(servings) < 1 || Number(servings) > 99))
      return Alert.alert('인분을 확인해 주세요', '1~99인분으로 입력해 주세요.');
    if (lines.some(row => !row.name.trim())) return Alert.alert('재료명을 확인해 주세요', '요리에 필요한 재료 이름을 입력해 주세요.');
    const selected = lines.filter(row => row.selected);
    const unconfirmed = selected.filter(row => !row.quantityConfirmed);
    if (unconfirmed.length) return Alert.alert('수량을 확인해 주세요', `${unconfirmed.map(row => row.name).join(', ')}의 구매 수량을 확인해 주세요.`);
    const items = selected.map(row => ({ name: row.name.trim(), quantity: Number(row.shoppingQuantity), unit: row.shoppingUnit, quantityConfirmed: true }));
    if (items.some(row => !row.name)) return Alert.alert('재료명을 확인해 주세요', '선택한 재료의 이름을 입력해 주세요.');
    if (items.some(row => !Number.isInteger(row.quantity) || row.quantity < 1 || row.quantity > (['g', 'ml'].includes(row.unit) ? 100000 : 99))) {
      return Alert.alert('수량을 확인해 주세요', '선택한 재료의 수량을 올바르게 입력해 주세요.');
    }
    const needs = lines.filter(row => !row.optional || row.selected).map(row => ({ name: row.name.trim(), quantity: row.quantity,
      unit: row.unit, quantityConfirmed: row.quantityKnown }));
    setSaving(true);
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}/api/shopping-list/plans`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId: requestId.current, recipeType: type, recipeId: Number(id),
          recipeTitle: type === 'custom' ? recipe.title : recipe.rcpTtl,
          servings: servings ? Number(servings) : null, items, needs, plannedCookDate }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.message || '요리 계획을 저장하지 못했어요.');
      }
      navigation.replace('ShoppingListScreen');
    } catch (saveError) { Alert.alert('저장 실패', saveError.message || '다시 시도해 주세요.'); }
    finally { setSaving(false); }
  };

  const title = type === 'custom' ? recipe?.title : recipe?.rcpTtl;
  return <View style={styles.screen}>
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      {loading ? <ActivityIndicator style={styles.loading} color="#315B43" /> : error ? <View style={styles.notice}><Text style={styles.noticeText}>{error}</Text><TouchableOpacity onPress={load}><Text style={styles.retry}>다시 시도</Text></TouchableOpacity></View> : <>
        <Text style={styles.kicker}>장보기 계획</Text><Text style={styles.title}>{title}</Text>
        {!!plannedCookDate && <Text style={styles.servings}>예정일 · {plannedCookDate}</Text>}
        <Text style={styles.description}>냉장고와 이미 계획한 요리의 필요량을 함께 계산했어요. 수량이 불확실한 재료는 직접 확인해 주세요.</Text>
        {!!baseServings && <View style={styles.servingRow}><Text style={styles.servings}>만들 양</Text><TextInput value={servings} onChangeText={changeServings} keyboardType="number-pad" style={styles.servingInput} /><Text style={styles.servings}>인분 · 원래 {baseServings}인분</Text></View>}
        {lines.map(row => <View key={row.key} style={[styles.row, row.selected && styles.rowSelected]}>
          <TouchableOpacity style={styles.rowTop} onPress={() => update(row.key, { selected: !row.selected })} accessibilityRole="checkbox" accessibilityState={{ checked: row.selected }}>
            <Text style={styles.checkbox}>{row.selected ? '☑' : '□'}</Text><View style={styles.rowCopy}>
              {row.quantityKnown ? <Text style={styles.name}>{row.name}{row.optional ? ' · 선택 재료' : ''}</Text>
                : <TextInput value={row.name} onChangeText={name => update(row.key, { name, quantityConfirmed: false })} style={styles.nameInput} placeholder="재료명 확인" />}
              <Text style={styles.detail}>{row.quantityKnown ? `레시피 ${row.quantity}${row.unit}` : `레시피 원문: ${row.raw}`}</Text>
              <Text style={styles.status}>{row.status}</Text>
            </View></TouchableOpacity>
          {row.selected && <View style={styles.editRow}><Text style={styles.label}>살 수량</Text>
            <TextInput value={row.shoppingQuantity} onChangeText={value => update(row.key, { shoppingQuantity: value, quantityConfirmed: false })} keyboardType="number-pad" style={styles.quantity} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.units}>{UNITS.map(unit => <TouchableOpacity key={unit} onPress={() => update(row.key, { shoppingUnit: unit, quantityConfirmed: false })} style={[styles.unit, row.shoppingUnit === unit && styles.unitActive]}><Text style={[styles.unitText, row.shoppingUnit === unit && styles.unitTextActive]}>{unit}</Text></TouchableOpacity>)}</ScrollView>
          </View>}
          {row.selected && !row.quantityConfirmed && <TouchableOpacity onPress={() => update(row.key, { quantityConfirmed: true })} style={styles.confirm}><Text style={styles.confirmText}>이 구매 수량으로 확인</Text></TouchableOpacity>}
        </View>)}
      </>}
    </ScrollView>
    {!loading && !error && <View style={styles.footer}><TouchableOpacity disabled={saving} onPress={save} style={styles.button}><Text style={styles.buttonText}>{saving ? '저장 중…' : `요리 계획 저장 · 살 재료 ${lines.filter(row => row.selected).length}개`}</Text></TouchableOpacity></View>}
  </View>;
}

const styles = StyleSheet.create({
  nameInput:{minHeight:36,borderWidth:1,borderColor:'#DDE5DA',borderRadius:8,paddingHorizontal:8,fontSize:14,color:'#202923'},
  servingRow:{flexDirection:'row',alignItems:'center',gap:8,marginBottom:10},servingInput:{width:48,height:38,borderWidth:1,borderColor:'#DDE5DA',borderRadius:9,textAlign:'center',color:'#202923'},
  screen:{flex:1,backgroundColor:'#F7F7F2'},content:{padding:20,paddingBottom:30},loading:{marginTop:35},kicker:{fontSize:11,fontWeight:'800',color:'#748675'},title:{fontSize:24,fontWeight:'800',color:'#202923',marginTop:6},description:{fontSize:12,lineHeight:19,color:'#667269',marginTop:8,marginBottom:9},servings:{fontSize:12,color:'#315B43',marginBottom:14},row:{backgroundColor:'#FFF',borderRadius:15,padding:14,marginTop:9,borderWidth:1,borderColor:'#E7EBE4'},rowSelected:{borderColor:'#BDCEBD'},rowTop:{flexDirection:'row',gap:10},checkbox:{fontSize:25,color:'#315B43'},rowCopy:{flex:1},name:{fontSize:15,fontWeight:'800',color:'#202923'},detail:{fontSize:11,color:'#7C857F',marginTop:5},status:{fontSize:11,color:'#315B43',marginTop:4,fontWeight:'700'},editRow:{flexDirection:'row',alignItems:'center',gap:8,marginTop:13},label:{fontSize:11,fontWeight:'700',color:'#556458'},quantity:{width:54,height:38,borderWidth:1,borderColor:'#DDE5DA',borderRadius:9,textAlign:'center',color:'#202923'},units:{flex:1},unit:{paddingHorizontal:9,paddingVertical:8,borderRadius:9,borderWidth:1,borderColor:'#DDE5DA',marginRight:5},unitActive:{backgroundColor:'#315B43',borderColor:'#315B43'},unitText:{fontSize:11,color:'#556458'},unitTextActive:{color:'#FFF'},confirm:{alignSelf:'flex-end',marginTop:10,backgroundColor:'#FFF1D9',paddingHorizontal:12,paddingVertical:8,borderRadius:9},confirmText:{color:'#7A5724',fontSize:11,fontWeight:'800'},footer:{padding:14,backgroundColor:'#F7F7F2',borderTopWidth:1,borderColor:'#E5EAE2'},button:{height:50,backgroundColor:'#315B43',borderRadius:13,alignItems:'center',justifyContent:'center'},buttonText:{color:'#FFF',fontWeight:'800',fontSize:13},notice:{backgroundColor:'#FFF',padding:20,borderRadius:15},noticeText:{fontSize:13,color:'#5B665D'},retry:{color:'#315B43',fontWeight:'800',marginTop:12},
});
