import { authenticatedFetch } from '../../authenticatedFetch';
import React, { useCallback, useState, useRef } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { API_BASE_URL } from '../../config';
import BottomNav from '../../components/BottomNav';

const colors = {
  background: '#F6F7F2',
  surface: '#FFFFFF',
  ink: '#202923',
  muted: '#7C857F',
  green: '#315B43',
  paleGreen: '#E8EFE4',
  line: '#E7E9E2',
  orange: '#E69A55',
  red: '#B85245',
};

export default function Mypage({ navigation, route }) {
  const [user, setUser] = useState(null);
  const [userID, setUserID] = useState(route.params?.userID || '');
  const [history, setHistory] = useState([]);
  const [ingredients, setIngredients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const latestRequest = useRef(0);
  const recoveryRotationLock = useRef(false);
  const [rotatingRecoveryCode, setRotatingRecoveryCode] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState('');

  const loadProfile = useCallback(async () => {
    const requestId = ++latestRequest.current;
    setLoading(true);
    setLoadError(false);
    try {
      const routeUserID = route.params?.userID;
      const storedUserID = routeUserID && routeUserID !== '정보 없음'
        ? routeUserID : await AsyncStorage.getItem('userID');
      if (!storedUserID) {
        if (requestId === latestRequest.current) setLoadError(true);
        return;
      }
      const results = await Promise.allSettled([
        authenticatedFetch(`${API_BASE_URL}/api/mypage/me?userID=${encodeURIComponent(storedUserID)}`),
        authenticatedFetch(`${API_BASE_URL}/api/recipe-history/${encodeURIComponent(storedUserID)}`),
        authenticatedFetch(`${API_BASE_URL}/api/ingredient/list?userID=${encodeURIComponent(storedUserID)}`),
      ]);
      if (requestId !== latestRequest.current) return;
      setUserID(storedUserID);

      const [profileResult, historyResult, ingredientResult] = results;
      let nextUser;
      let nextHistory = [];
      let nextIngredients = [];
      let hasPartialError = false;
      if (profileResult.status === 'fulfilled' && profileResult.value.ok) {
        nextUser = await profileResult.value.json();
      } else {
        throw new Error('프로필을 불러오지 못했습니다.');
      }

      if (historyResult.status === 'fulfilled' && historyResult.value.ok) {
        const rows = await historyResult.value.json();
        nextHistory = Array.isArray(rows) ? rows : [];
      } else hasPartialError = true;

      if (ingredientResult.status === 'fulfilled' && ingredientResult.value.ok) {
        const rows = await ingredientResult.value.json();
        nextIngredients = Array.isArray(rows) ? rows : [];
      } else hasPartialError = true;
      if (requestId !== latestRequest.current) return;
      setUser(nextUser);
      setHistory(nextHistory);
      setIngredients(nextIngredients);
      setLoadError(hasPartialError);
    } catch (error) {
      console.log('마이페이지를 불러오지 못했습니다:', error?.message || error);
      if (requestId === latestRequest.current) setLoadError(true);
    } finally {
      if (requestId === latestRequest.current) setLoading(false);
    }
  }, [route.params?.userID]);

  useFocusEffect(
    useCallback(() => {
      loadProfile();
      return () => { latestRequest.current += 1; };
    }, [loadProfile])
  );

  const handleLogout = () => {
    Alert.alert('로그아웃할까요?', '다음에 다시 로그인할 수 있어요.', [
      { text: '취소', style: 'cancel' },
      {
        text: '로그아웃',
        onPress: async () => {
          let serverLogoutConfirmed = false;
          try {
            const response = await authenticatedFetch(API_BASE_URL + '/api/users/logout', { method: 'POST', timeoutMs: 5000 });
            serverLogoutConfirmed = response.ok || response.status === 401;
          } catch {}
          await AsyncStorage.multiRemove(['userID', 'authToken']);
          navigation.reset({ index: 0, routes: [{ name: 'LoginScreen' }] });
          if (!serverLogoutConfirmed) {
            Alert.alert('기기에서 로그아웃했어요', '서버 세션 무효화는 확인하지 못했어요. 이 기기에서는 계정 정보가 지워졌고, 연결을 확인한 뒤 다시 로그인해 주세요.');
          }
        },
      },
    ]);
  };

  const rotateRecoveryCode = async () => {
    if (recoveryRotationLock.current) return;
    recoveryRotationLock.current = true;
    setRotatingRecoveryCode(true);
    try {
      const response = await authenticatedFetch(API_BASE_URL + '/api/users/recovery/rotate', { method: 'POST', timeoutMs: 10000 });
      if (!response.ok) throw new Error('복구 코드를 만들지 못했어요.');
      const data = await response.json();
      if (!data.recoveryCode) throw new Error('새 복구 코드를 확인할 수 없어요.');
      setRecoveryCode(data.recoveryCode);
    } catch (error) {
      Alert.alert('다시 시도해 주세요', error.message || '서버에 연결할 수 없어요.');
    } finally {
      recoveryRotationLock.current = false;
      setRotatingRecoveryCode(false);
    }
  };

  const confirmRecoveryCodeRotation = () => {
    Alert.alert('복구 코드를 바꿀까요?', '새 코드를 발급하면 이전 코드는 바로 사용할 수 없어요. 코드를 안전하게 보관할 수 있을 때 진행해 주세요.', [
      { text: '취소', style: 'cancel' },
      { text: '새 코드 만들기', onPress: rotateRecoveryCode },
    ]);
  };

  const openFridge = () => navigation.navigate('FridgeScreen', { userID });
  const openRecipes = () => navigation.navigate('RecipeScreen', { userID });
  const openHistory = () => navigation.navigate('MyRecipesScreen', { userID });
  const name = user?.username || 'ScanCook 사용자';
  const initial = name.trim().charAt(0) || 'S';

  if (loading) {
    return (
      <SafeAreaView style={styles.loadingScreen}>
        <ActivityIndicator size="large" color={colors.green} />
        <Text style={styles.loadingText}>내 공간을 준비하고 있어요</Text>
      </SafeAreaView>
    );
  }

  if (loadError && !user) {
    return (
      <SafeAreaView style={styles.loadingScreen}>
        <View style={styles.errorIcon}><Ionicons name="cloud-offline-outline" size={26} color={colors.green} /></View>
        <Text style={styles.errorTitle}>정보를 불러오지 못했어요</Text>
        <Text style={styles.errorBody}>연결을 확인한 뒤 다시 시도해 주세요.</Text>
        <TouchableOpacity onPress={loadProfile} style={styles.retryButton}>
          <Text style={styles.retryText}>다시 불러오기</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <View style={styles.topBar}>
          <TouchableOpacity accessibilityLabel="뒤로 가기" onPress={() => navigation.goBack()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={21} color={colors.ink} />
          </TouchableOpacity>
          <View style={styles.topTitleWrap}>
            <Text style={styles.eyebrow}>YOUR KITCHEN</Text>
            <Text style={styles.topTitle}>마이페이지</Text>
          </View>
          <TouchableOpacity accessibilityLabel="새로고침" onPress={loadProfile} style={styles.refreshButton}>
            <Ionicons name="refresh-outline" size={20} color={colors.green} />
          </TouchableOpacity>
        </View>

        <View style={styles.profileCard}>
          <View style={styles.profileGlow} />
          <View style={styles.profileTopLine}>
            <View style={styles.avatar}><Text style={styles.avatarText}>{initial}</Text></View>
            <View style={styles.profileCopy}>
              <Text style={styles.welcome}>반가워요</Text>
              <Text style={styles.profileName} numberOfLines={1}>{name}님</Text>
              <Text style={styles.userHandle}>@{user?.userID || userID}</Text>
            </View>
            <View style={styles.memberBadge}><Ionicons name="leaf" size={13} color={colors.green} /><Text style={styles.memberBadgeText}>KITCHEN</Text></View>
          </View>
          <View style={styles.profileDivider} />
          <Text style={styles.profileMessage}>오늘의 재료와 레시피를 한곳에서 관리해요.</Text>
        </View>

        <View style={styles.statsRow}>
          <StatCard icon="cube-outline" label="내 냉장고" value={`${ingredients.length}`} unit="가지" onPress={openFridge} />
          <StatCard icon="time-outline" label="최근 본 레시피" value={`${history.length}`} unit="개" onPress={openHistory} />
        </View>

        <View style={styles.sectionHeader}>
          <View><Text style={styles.sectionTitle}>빠른 메뉴</Text><Text style={styles.sectionSubtitle}>자주 쓰는 기능을 바로 열어보세요.</Text></View>
        </View>
        <View style={styles.actionGrid}>
          <ActionCard icon="cube-outline" title="내 냉장고" subtitle="재료와 유통기한" tint="#E8EFE4" onPress={openFridge} />
          <ActionCard icon="restaurant-outline" title="레시피 찾기" subtitle="오늘의 메뉴 둘러보기" tint="#FFF0DF" onPress={openRecipes} />
          <ActionCard icon="time-outline" title="최근 본 레시피" subtitle="다시 보고 싶은 메뉴" tint="#E9E9F7" onPress={openHistory} />
          <ActionCard icon="scan-outline" title="재료 스캔" subtitle="바코드로 냉장고에 추가" tint="#F9E8E4" onPress={() => navigation.navigate('QRCodeScanner', { userID })} />
        </View>

        <View style={styles.sectionHeader}>
          <View><Text style={styles.sectionTitle}>최근 본 레시피</Text><Text style={styles.sectionSubtitle}>다시 보고 싶은 요리를 빠르게 열어요.</Text></View>
          {history.length > 0 && <TouchableOpacity onPress={openHistory}><Text style={styles.moreText}>더 보기</Text></TouchableOpacity>}
        </View>
        {history.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.historyList}>
            {history.slice(0, 8).map((item, index) => (
              <TouchableOpacity
                key={`${item.recipeId || item.id || 'recipe'}-${index}`}
                style={styles.historyCard}
                onPress={() => navigation.navigate('RecipeDetail', { id: item.recipeId, type: 'standard' })}
              >
                {item.imageUrl ? <Image source={{ uri: item.imageUrl }} style={styles.historyImage} /> : <View style={[styles.historyImage, styles.historyImageFallback]}><Ionicons name="restaurant-outline" size={27} color="#8B9C8C" /></View>}
                <Text style={styles.historyName} numberOfLines={2}>{item.title || '레시피'}</Text>
                <Text style={styles.historyCaption}>다시 보기 <Ionicons name="arrow-forward" size={11} color={colors.green} /></Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        ) : (
          <TouchableOpacity style={styles.emptyHistory} onPress={openRecipes}>
            <View style={styles.emptyHistoryIcon}><Ionicons name="restaurant-outline" size={22} color={colors.green} /></View>
            <View style={styles.emptyHistoryCopy}><Text style={styles.emptyHistoryTitle}>아직 본 레시피가 없어요</Text><Text style={styles.emptyHistorySubtitle}>마음에 드는 메뉴를 찾아보세요.</Text></View>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </TouchableOpacity>
        )}

        <View style={styles.sectionHeader}>
          <View><Text style={styles.sectionTitle}>계정 정보</Text><Text style={styles.sectionSubtitle}>가입할 때 등록한 정보를 확인할 수 있어요.</Text></View>
        </View>
        <View style={styles.accountCard}>
          <AccountRow icon="person-outline" label="이름" value={user?.username || '미등록'} />
          <AccountRow icon="mail-outline" label="이메일" value={user?.email || '미등록'} />
          <AccountRow icon="call-outline" label="전화번호" value={user?.phone || '미등록'} last />
        </View>
        <TouchableOpacity style={styles.accountAction} onPress={() => navigation.navigate('UpdateUserScreen')}>
          <Text style={styles.accountActionText}>계정 정보 수정</Text>
          <Ionicons name="chevron-forward" size={17} color={colors.green} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.accountAction} onPress={confirmRecoveryCodeRotation} disabled={rotatingRecoveryCode}>
          <Text style={styles.accountActionText}>{rotatingRecoveryCode ? '복구 코드 만드는 중…' : '복구 코드 새로 만들기'}</Text>
          {rotatingRecoveryCode ? <ActivityIndicator size="small" color={colors.green} /> : <Ionicons name="chevron-forward" size={17} color={colors.green} />}
        </TouchableOpacity>

        {loadError && <View style={styles.softErrorCard}>
          <Text style={styles.softError}>일부 정보를 불러오지 못했어요. 연결을 확인해 주세요.</Text>
          <TouchableOpacity accessibilityRole="button" onPress={loadProfile} style={styles.softRetryButton}>
            <Text style={styles.softRetryText}>다시 불러오기</Text>
          </TouchableOpacity>
        </View>}

        <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
          <Ionicons name="log-out-outline" size={19} color={colors.red} />
          <Text style={styles.logoutText}>로그아웃</Text>
        </TouchableOpacity>
        <Text style={styles.footer}>SC COOK · 오늘도 맛있는 하루 보내세요</Text>
      </ScrollView>
      <BottomNav navigation={navigation} userID={userID} active="Mypage" />
      <Modal
        visible={Boolean(recoveryCode)}
        transparent
        animationType="fade"
        onRequestClose={() => {}}
      >
        <View style={styles.recoveryBackdrop}>
          <View style={styles.recoveryModal}>
            <View style={styles.recoveryIcon}><Ionicons name="key-outline" size={22} color={colors.green} /></View>
            <Text style={styles.recoveryTitle}>새 복구 코드</Text>
            <Text style={styles.recoveryCopy}>이전 코드는 사용할 수 없어요. 아래 코드를 눌러 선택한 뒤 안전한 곳에 보관해 주세요.</Text>
            <Text selectable style={styles.recoveryValue}>{recoveryCode}</Text>
            <TouchableOpacity accessibilityRole="button" style={styles.recoveryConfirm} onPress={() => setRecoveryCode('')}>
              <Text style={styles.recoveryConfirmText}>보관했어요</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function StatCard({ icon, label, value, unit, onPress }) {
  return (
    <TouchableOpacity style={styles.statCard} onPress={onPress}>
      <View style={styles.statIcon}><Ionicons name={icon} size={18} color={colors.green} /></View>
      <Text style={styles.statLabel}>{label}</Text>
      <View style={styles.statValueRow}><Text style={styles.statValue}>{value}</Text><Text style={styles.statUnit}>{unit}</Text></View>
    </TouchableOpacity>
  );
}

function ActionCard({ icon, title, subtitle, tint, onPress }) {
  return (
    <TouchableOpacity style={styles.actionCard} onPress={onPress}>
      <View style={[styles.actionIcon, { backgroundColor: tint }]}><Ionicons name={icon} size={21} color={colors.green} /></View>
      <Text style={styles.actionTitle}>{title}</Text>
      <Text style={styles.actionSubtitle} numberOfLines={1}>{subtitle}</Text>
      <Ionicons name="arrow-forward" size={14} color={colors.green} style={styles.actionArrow} />
    </TouchableOpacity>
  );
}

function AccountRow({ icon, label, value, last }) {
  return (
    <View style={[styles.accountRow, last && styles.accountRowLast]}>
      <View style={styles.accountIcon}><Ionicons name={icon} size={17} color={colors.green} /></View>
      <Text style={styles.accountLabel}>{label}</Text>
      <Text style={styles.accountValue} numberOfLines={1}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  recoveryBackdrop: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: 'rgba(21, 30, 23, 0.52)' },
  recoveryModal: { borderRadius: 24, backgroundColor: colors.surface, padding: 24, alignItems: 'center' },
  recoveryIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: colors.paleGreen, alignItems: 'center', justifyContent: 'center' },
  recoveryTitle: { marginTop: 15, fontSize: 19, fontWeight: '800', color: colors.ink },
  recoveryCopy: { marginTop: 8, fontSize: 13, lineHeight: 19, textAlign: 'center', color: colors.muted },
  recoveryValue: { width: '100%', marginTop: 18, padding: 16, borderRadius: 13, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.background, color: colors.ink, fontSize: 15, fontWeight: '800', textAlign: 'center', letterSpacing: 0.4 },
  recoveryConfirm: { width: '100%', marginTop: 17, paddingVertical: 14, borderRadius: 13, alignItems: 'center', backgroundColor: colors.green },
  recoveryConfirmText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  accountAction: { marginTop: 10, paddingHorizontal: 16, paddingVertical: 15, borderRadius: 14, borderWidth: 1, borderColor: '#E7E9E2', backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  accountActionText: { color: '#315B43', fontSize: 13, fontWeight: '700' },
  screen: { flex: 1, backgroundColor: colors.background },
  loadingScreen: { flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', padding: 28 },
  loadingText: { marginTop: 12, fontSize: 13, color: colors.muted },
  errorIcon: { width: 58, height: 58, borderRadius: 20, backgroundColor: colors.paleGreen, alignItems: 'center', justifyContent: 'center' },
  errorTitle: { marginTop: 18, fontSize: 18, fontWeight: '800', color: colors.ink },
  errorBody: { marginTop: 7, fontSize: 13, color: colors.muted },
  retryButton: { marginTop: 18, backgroundColor: colors.green, borderRadius: 13, paddingHorizontal: 20, paddingVertical: 12 },
  retryText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  content: { paddingHorizontal: 20, paddingBottom: 36 },
  topBar: { flexDirection: 'row', alignItems: 'center', paddingTop: 8, paddingBottom: 18 },
  backButton: { width: 42, height: 42, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  topTitleWrap: { flex: 1, paddingLeft: 12 },
  eyebrow: { fontSize: 9, fontWeight: '800', letterSpacing: 1.5, color: '#718273' },
  topTitle: { marginTop: 2, fontSize: 22, fontWeight: '800', letterSpacing: -0.6, color: colors.ink },
  refreshButton: { width: 42, height: 42, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  profileCard: { overflow: 'hidden', borderRadius: 23, backgroundColor: colors.green, padding: 20, marginBottom: 13 },
  profileGlow: { position: 'absolute', width: 180, height: 180, borderRadius: 90, right: -65, top: -80, backgroundColor: '#54745B', opacity: 0.55 },
  profileTopLine: { flexDirection: 'row', alignItems: 'center' },
  avatar: { width: 58, height: 58, borderRadius: 20, backgroundColor: '#F3F0E6', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#D5E0D2' },
  avatarText: { color: colors.green, fontSize: 24, fontWeight: '800' },
  profileCopy: { flex: 1, marginLeft: 13 },
  welcome: { color: '#C7D8C9', fontSize: 11, fontWeight: '600' },
  profileName: { marginTop: 2, color: '#FFFFFF', fontSize: 20, fontWeight: '800', letterSpacing: -0.4 },
  userHandle: { marginTop: 3, color: '#D8E4D9', fontSize: 11 },
  memberBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#F3F0E6', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 6, alignSelf: 'flex-start' },
  memberBadgeText: { color: colors.green, fontSize: 8, fontWeight: '900', letterSpacing: 0.6 },
  profileDivider: { height: 1, backgroundColor: '#FFFFFF', opacity: 0.2, marginTop: 18, marginBottom: 12 },
  profileMessage: { color: '#E1EADF', fontSize: 12 },
  statsRow: { flexDirection: 'row', gap: 11, marginBottom: 27 },
  statCard: { flex: 1, backgroundColor: colors.surface, borderRadius: 18, borderWidth: 1, borderColor: colors.line, padding: 14, minHeight: 124 },
  statIcon: { width: 34, height: 34, borderRadius: 12, backgroundColor: colors.paleGreen, alignItems: 'center', justifyContent: 'center' },
  statLabel: { marginTop: 9, color: colors.muted, fontSize: 11, fontWeight: '600' },
  statValueRow: { flexDirection: 'row', alignItems: 'baseline', marginTop: 1 },
  statValue: { fontSize: 24, fontWeight: '800', color: colors.ink },
  statUnit: { marginLeft: 4, fontSize: 11, color: colors.muted },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, marginTop: 2 },
  sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: '800', letterSpacing: -0.3 },
  sectionSubtitle: { marginTop: 3, color: colors.muted, fontSize: 11 },
  moreText: { color: colors.green, fontSize: 12, fontWeight: '700' },
  actionGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 26 },
  actionCard: { width: '48.5%', minHeight: 118, borderRadius: 18, padding: 13, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  actionIcon: { width: 37, height: 37, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  actionTitle: { marginTop: 9, color: colors.ink, fontSize: 13, fontWeight: '800' },
  actionSubtitle: { marginTop: 3, paddingRight: 7, color: colors.muted, fontSize: 10 },
  actionArrow: { position: 'absolute', right: 13, top: 22 },
  historyList: { paddingRight: 4, paddingBottom: 25 },
  historyCard: { width: 142, marginRight: 11, padding: 8, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  historyImage: { width: '100%', height: 96, borderRadius: 11, backgroundColor: '#E9EDE6' },
  historyImageFallback: { alignItems: 'center', justifyContent: 'center' },
  historyName: { marginTop: 9, minHeight: 34, color: colors.ink, fontSize: 12, fontWeight: '700', lineHeight: 17 },
  historyCaption: { marginTop: 7, color: colors.green, fontSize: 10, fontWeight: '700' },
  emptyHistory: { flexDirection: 'row', alignItems: 'center', padding: 14, marginBottom: 25, backgroundColor: colors.surface, borderRadius: 17, borderWidth: 1, borderColor: colors.line },
  emptyHistoryIcon: { width: 40, height: 40, borderRadius: 14, backgroundColor: colors.paleGreen, alignItems: 'center', justifyContent: 'center' },
  emptyHistoryCopy: { flex: 1, marginLeft: 11 },
  emptyHistoryTitle: { color: colors.ink, fontSize: 12, fontWeight: '700' },
  emptyHistorySubtitle: { marginTop: 3, color: colors.muted, fontSize: 10 },
  accountCard: { backgroundColor: colors.surface, borderRadius: 18, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14, marginBottom: 20 },
  accountRow: { minHeight: 56, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#F0F1EC' },
  accountRowLast: { borderBottomWidth: 0 },
  accountIcon: { width: 31, height: 31, borderRadius: 11, backgroundColor: colors.paleGreen, alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  accountLabel: { width: 64, color: colors.muted, fontSize: 11, fontWeight: '600' },
  accountValue: { flex: 1, color: colors.ink, fontSize: 12, fontWeight: '600', textAlign: 'right' },
  softErrorCard: { marginBottom: 14, padding: 14, borderRadius: 14, backgroundColor: '#FFF6EB', borderWidth: 1, borderColor: '#F2DFC5' },
  softError: { color: colors.muted, fontSize: 11, lineHeight: 17 },
  softRetryButton: { marginTop: 9, alignSelf: 'flex-start', paddingVertical: 6, paddingHorizontal: 10, borderRadius: 8, backgroundColor: '#FFFFFF' },
  softRetryText: { color: colors.green, fontSize: 11, fontWeight: '800' },
  logoutButton: { height: 50, borderRadius: 15, backgroundColor: '#FFF7F5', borderWidth: 1, borderColor: '#F1DDD8', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  logoutText: { color: colors.red, fontSize: 13, fontWeight: '700' },
  footer: { marginTop: 20, textAlign: 'center', color: '#A3AAA3', fontSize: 10, letterSpacing: 0.4 },
});
