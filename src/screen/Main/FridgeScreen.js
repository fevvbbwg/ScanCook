import { authenticatedFetch } from '../../authenticatedFetch';
import React, { useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  SectionList,
  StyleSheet,
  Alert,
  Image,
  ActivityIndicator,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useFocusEffect } from '@react-navigation/native';
import { API_BASE_URL } from '../../config';
import BottomNav from '../../components/BottomNav';

const FridgeScreen = ({ route, navigation }) => {
  const { userID } = route.params || {};
  const [sections, setSections] = useState([]);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const latestRequest = useRef(0);

  // 🍎 식자재 불러오기
  const fetchIngredients = useCallback(async () => {
    const requestId = ++latestRequest.current;
    setLoading(true);
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}/api/ingredient/list?userID=${encodeURIComponent(userID)}`);
      if (!response.ok) throw new Error('재료를 불러오지 못했습니다.');
      const data = await response.json();
      if (requestId !== latestRequest.current) return;

      const categories = {
        상온보관: [],
        소비기한지남: [],
        오늘까지: [],
        소비기한임박: [],
        채소: [],
        과일: [],
        유제품: [],
        '달걀·난류': [],
        육류: [],
        수산물: [],
        곡류: [],
        냉동식품: [],
        음료: [],
        조미료: [],
        기타: [],
      };

      const now = new Date();
      const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());

      data.forEach((item) => {
        let daysLeft = null;
        let expirationDisplay = '소비기한 미입력';
        const match = item.expirationDate?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
        if (match) {
          const expiry = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
          const date = new Date(expiry);
          if (date.toISOString().slice(0, 10) === item.expirationDate) {
            daysLeft = Math.round((expiry - today) / 86400000);
            expirationDisplay = daysLeft < 0 ? `기한 지남 ${Math.abs(daysLeft)}일`
              : daysLeft === 0 ? '오늘까지' : `D-${daysLeft}`;
          } else expirationDisplay = '날짜 확인 필요';
        } else if (item.expirationDate) expirationDisplay = '날짜 확인 필요';
        if (item.storageLocation === 'PANTRY') expirationDisplay = `상온 보관 · ${expirationDisplay}`;

        if (daysLeft !== null && daysLeft < 0) {
          categories.소비기한지남.push({ ...item, expirationDisplay });
          return;
        }
        if (daysLeft === 0) {
          categories.오늘까지.push({ ...item, expirationDisplay });
          return;
        }
        if (daysLeft !== null && daysLeft <= 5) {
          categories.소비기한임박.push({ ...item, expirationDisplay });
          return;
        }
        if (item.storageLocation === 'PANTRY') {
          categories.상온보관.push({ ...item, expirationDisplay });
          return;
        }
        if (/계란|달걀|메추리알/.test(item.name || '')) {
          categories['달걀·난류'].push({ ...item, expirationDisplay });
          return;
        }

        switch (item.category) {
          case '채소': categories.채소.push({ ...item, expirationDisplay }); break;
          case '과일': categories.과일.push({ ...item, expirationDisplay }); break;
          case '유제품': categories.유제품.push({ ...item, expirationDisplay }); break;
          case '달걀·난류': categories['달걀·난류'].push({ ...item, expirationDisplay }); break;
          case '육류': categories.육류.push({ ...item, expirationDisplay }); break;
          case '수산물': categories.수산물.push({ ...item, expirationDisplay }); break;
          case '곡류': categories.곡류.push({ ...item, expirationDisplay }); break;
          case '냉동식품': categories.냉동식품.push({ ...item, expirationDisplay }); break;
          case '음료': categories.음료.push({ ...item, expirationDisplay }); break;
          case '조미료': categories.조미료.push({ ...item, expirationDisplay }); break;
          default: categories.기타.push({ ...item, expirationDisplay }); break;
        }
      });

      const formattedSections = Object.entries(categories).filter(([, items]) => items.length > 0).map(([key, items]) => ({
        title: `${key} (${items.length})`,
        data: Array.isArray(items) ? items : [], // ✅ 문자열 방지
        expanded: true,
      }));

      setSections(formattedSections);
      setLoadFailed(false);
    } catch (error) {
      if (requestId === latestRequest.current) setLoadFailed(true);
    } finally {
      if (requestId === latestRequest.current) setLoading(false);
    }
  }, [userID]);

  useFocusEffect(
    useCallback(() => {
      fetchIngredients();
      return () => { latestRequest.current += 1; };
    }, [fetchIngredients])
  );

  const toggleSection = (title) => {
    setSections((prev) =>
      prev.map((section) =>
        section.title === title ? { ...section, expanded: !section.expanded } : section
      )
    );
  };

  const handleEdit = (item) => {
    navigation.navigate('IngredientEditScreen', { ingredient: item, userID });
  };

  const handleDelete = async (id) => {
    Alert.alert('삭제 확인', '정말 이 식자재를 삭제하시겠습니까?', [
      { text: '취소', style: 'cancel' },
      {
        text: '삭제',
        style: 'destructive',
        onPress: async () => {
          try {
            const response = await authenticatedFetch(
              `${API_BASE_URL}/api/ingredient/delete/${id}`,
              { method: 'DELETE' }
            );

            if (response.ok) {
              Alert.alert('삭제 완료', '식자재가 삭제되었습니다.');
              fetchIngredients();
            } else {
              console.error('재료 삭제 실패 상태:', response.status);
              Alert.alert('오류', '식자재 삭제에 실패했습니다.');
            }
          } catch (error) {
            console.error('삭제 오류:', error);
            Alert.alert('오류', '서버 요청 중 문제가 발생했습니다.');
          }
        },
      },
    ]);
  };

  const renderItem = ({ item, section }) =>
    section.expanded ? (
      <View style={styles.item}>
        {item.image ? (
          <Image source={{ uri: item.image }} style={styles.image} />
        ) : (
          <View style={styles.placeholder} />
        )}
        <View style={styles.itemInfo}>
          <Text style={styles.itemName}>{item.name || '이름 없음'} · {item.quantity || 1}{item.unit || '개'}</Text>
          <Text style={styles.itemExp}>{item.expirationDisplay}</Text>
          {item.note ? (
            <Text style={styles.itemNote}>{String(item.note)}</Text>
          ) : null}
        </View>

        <View style={styles.buttonContainer}>
          <TouchableOpacity style={styles.iconButton} onPress={() => handleEdit(item)}>
            <Ionicons name="create-outline" size={18} color="#315B43" />
          </TouchableOpacity>
          <TouchableOpacity style={[styles.iconButton, styles.deleteButton]} onPress={() => handleDelete(item.id)}>
            <Ionicons name="trash-outline" size={18} color="#B85245" />
          </TouchableOpacity>
        </View>
      </View>
    ) : null;

  const renderSectionHeader = ({ section }) => (
    <TouchableOpacity
      style={styles.sectionHeader}
      onPress={() => toggleSection(section.title)}
    >
      <View style={styles.sectionHeading}><View style={styles.sectionDot} /><Text style={styles.sectionTitle}>{section.title}</Text></View>
      <Ionicons name={section.expanded ? 'chevron-up' : 'chevron-down'} size={18} color="#7C857F" />
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <SectionList
        sections={sections}
        keyExtractor={(item, index) =>
          item?.id ? item.id.toString() : `${index}`
        } // ✅ 안전 처리
        renderItem={renderItem}
        renderSectionHeader={renderSectionHeader}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={(
          <View style={styles.pageHeader}>
            <Text style={styles.kicker}>MY KITCHEN</Text>
            <Text style={styles.pageTitle}>내 재료 보관함</Text>
            <Text style={styles.pageSubtitle}>보관 중인 재료를 한눈에 확인해요.</Text>
            <View style={styles.summary}><View style={styles.summaryIcon}><Ionicons name="cube-outline" size={20} color="#315B43" /></View><View><Text style={styles.summaryTitle}>재료 보관함</Text><Text style={styles.summarySub}>카테고리별로 정리되어 있어요</Text></View></View>
            <TouchableOpacity style={[styles.receiptButton, styles.manualButton]} onPress={() => navigation.navigate('IngredientRegister', { userID, productData: { barcode: '', name: '', brand: '', category: '', image: null } })}>
              <View style={[styles.receiptIcon, styles.manualIcon]}><Ionicons name="add" size={21} color="#315B43" /></View>
              <View style={styles.receiptCopy}><Text style={styles.receiptTitle}>재료 직접 추가</Text><Text style={styles.receiptSubtitle}>이름·수량·소비기한을 입력해요</Text></View>
              <Ionicons name="arrow-forward" size={16} color="#315B43" />
            </TouchableOpacity>
            <TouchableOpacity style={[styles.receiptButton, styles.barcodeButton]} onPress={() => navigation.navigate('QRCodeScanner', { userID })}>
              <View style={[styles.receiptIcon, styles.barcodeIcon]}><Ionicons name="barcode-outline" size={20} color="#315B43" /></View>
              <View style={styles.receiptCopy}><Text style={styles.receiptTitle}>바코드로 재료 추가</Text><Text style={styles.receiptSubtitle}>상품을 스캔해 냉장고에 등록해요</Text></View>
              <Ionicons name="arrow-forward" size={16} color="#315B43" />
            </TouchableOpacity>
            <TouchableOpacity style={styles.receiptButton} onPress={() => navigation.navigate('ReceiptScanScreen', { userID })}>
              <View style={styles.receiptIcon}><Ionicons name="receipt-outline" size={19} color="#315B43" /></View>
              <View style={styles.receiptCopy}><Text style={styles.receiptTitle}>영수증으로 한 번에 추가</Text><Text style={styles.receiptSubtitle}>냉장·냉동 식품만 골라 등록해요</Text></View>
              <Ionicons name="arrow-forward" size={16} color="#315B43" />
            </TouchableOpacity>
          </View>
        )}
        ListEmptyComponent={loading ? (
          <View style={styles.emptyState}><ActivityIndicator color="#315B43" /><Text style={styles.emptyCopy}>냉장고를 불러오고 있어요.</Text></View>
        ) : (
          <View style={styles.emptyState}><View style={styles.emptyIcon}><Ionicons name={loadFailed ? 'cloud-offline-outline' : 'basket-outline'} size={30} color="#315B43" /></View><Text style={styles.emptyTitle}>{loadFailed ? '재료를 불러오지 못했어요' : '냉장고가 비어 있어요'}</Text><Text style={styles.emptyCopy}>{loadFailed ? '연결을 확인한 뒤 다시 시도해 주세요.' : '위의 직접 추가·바코드·영수증 중 편한 방법으로 재료를 담아보세요.'}</Text><TouchableOpacity style={styles.emptyButton} onPress={loadFailed ? fetchIngredients : () => navigation.navigate('IngredientRegister', { userID, productData: { barcode: '', name: '', brand: '', category: '', image: null } })}><Text style={styles.emptyButtonText}>{loadFailed ? '다시 불러오기' : '재료 직접 추가'}</Text><Ionicons name="arrow-forward" size={16} color="#FFFFFF" /></TouchableOpacity></View>
        )}
      />
      <BottomNav navigation={navigation} userID={userID} active="FridgeScreen" />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F7F2' },
  listContent: { paddingHorizontal: 18, paddingBottom: 32 },
  pageHeader: { paddingTop: 17, paddingBottom: 13 },
  kicker: { color: '#718273', fontWeight: '800', letterSpacing: 1.4, fontSize: 10 },
  pageTitle: { color: '#202923', fontSize: 28, fontWeight: '800', letterSpacing: -0.8, marginTop: 6 },
  pageSubtitle: { color: '#7C857F', fontSize: 13, marginTop: 5 },
  summary: { marginTop: 18, padding: 14, borderRadius: 16, backgroundColor: '#E8EFE4', flexDirection: 'row', alignItems: 'center', gap: 11 },
  summaryIcon: { width: 40, height: 40, borderRadius: 13, backgroundColor: '#F8FAF6', alignItems: 'center', justifyContent: 'center' },
  summaryTitle: { fontSize: 13, fontWeight: '700', color: '#315B43' }, summarySub: { marginTop: 3, fontSize: 11, color: '#718273' },
  receiptButton: { marginTop: 12, minHeight: 70, paddingHorizontal: 14, paddingVertical: 11, borderRadius: 17, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E7E9E2', flexDirection: 'row', alignItems: 'center', gap: 11 },
  manualButton: { borderColor: '#D8E4D5' },
  manualIcon: { backgroundColor: '#E8EFE4' },
  barcodeButton: { borderColor: '#D8E4D5' },
  receiptIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#FFF0DF', alignItems: 'center', justifyContent: 'center' },
  barcodeIcon: { backgroundColor: '#E5EFE0' },
  receiptCopy: { flex: 1 },
  receiptTitle: { color: '#202923', fontSize: 13, fontWeight: '800' },
  receiptSubtitle: { color: '#7C857F', fontSize: 10, marginTop: 3 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    paddingVertical: 15,
    paddingHorizontal: 15,
    borderRadius: 15,
    marginTop: 9,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E7E9E2',
  },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  sectionDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#83A27D' },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: '#202923' },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    marginTop: 7,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E7E9E2',
  },
  image: { width: 54, height: 54, borderRadius: 13, marginRight: 11 },
  placeholder: {
    width: 54,
    height: 54,
    borderRadius: 13,
    marginRight: 11,
    backgroundColor: '#EDF1E9',
  },
  itemInfo: { flex: 1 },
  itemName: { fontSize: 14, fontWeight: '700', color: '#202923' },
  itemExp: { fontSize: 11, color: '#718273', marginTop: 4 },
  itemNote: { fontSize: 11, color: '#7C857F', marginTop: 3 },
  buttonContainer: { flexDirection: 'row', gap: 5, marginLeft: 6 },
  iconButton: { width: 32, height: 32, borderRadius: 11, backgroundColor: '#E8EFE4', alignItems: 'center', justifyContent: 'center' },
  deleteButton: { backgroundColor: '#F9EAE7' },
  emptyState: { marginTop: 18, padding: 28, borderRadius: 20, borderWidth: 1, borderColor: '#E7E9E2', backgroundColor: '#FFFFFF', alignItems: 'center' },
  emptyIcon: { width: 64, height: 64, borderRadius: 22, backgroundColor: '#E8EFE4', alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontSize: 17, fontWeight: '800', color: '#202923', marginTop: 18 },
  emptyCopy: { fontSize: 12, lineHeight: 19, textAlign: 'center', color: '#7C857F', marginTop: 7 },
  emptyButton: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#315B43', borderRadius: 13, paddingHorizontal: 18, paddingVertical: 12, marginTop: 20 },
  emptyButtonText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
});

export default FridgeScreen;
