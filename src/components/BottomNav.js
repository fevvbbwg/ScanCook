import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';

const TABS = [
  { label: '홈', icon: 'home-outline', screen: 'MainScreen' },
  { label: '냉장고', icon: 'cube-outline', screen: 'FridgeScreen' },
  { label: '장보기', icon: 'basket-outline', screen: 'ShoppingListScreen' },
  { label: '바코드', icon: 'barcode-outline', screen: 'QRCodeScanner' },
  { label: '레시피', icon: 'restaurant-outline', screen: 'RecipeScreen' },
  { label: 'MY', icon: 'person-outline', screen: 'Mypage' },
];

export default function BottomNav({ navigation, userID, active }) {
  const goTo = async screen => {
    if (screen === active) return;
    const storedUserID = await AsyncStorage.getItem('userID');
    navigation.navigate(screen, { userID: storedUserID || userID });
  };
  return <SafeAreaView edges={['bottom']} style={styles.safe}>
    <View style={styles.bar}>{TABS.map(tab => (
      <TouchableOpacity key={tab.screen} accessibilityRole="tab" accessibilityState={{ selected: active === tab.screen }}
        onPress={() => goTo(tab.screen)} style={styles.item}>
        <Ionicons name={tab.icon} size={21} color={active === tab.screen ? '#315B43' : '#9AA29C'} />
        <Text style={[styles.label, active === tab.screen && styles.active]}>{tab.label}</Text>
      </TouchableOpacity>
    ))}</View>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { backgroundColor: '#FFFFFF', borderTopWidth: 1, borderColor: '#E7E9E2' },
  bar: { height: 58, flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center' },
  item: { alignItems: 'center', justifyContent: 'center', minWidth: 52 },
  label: { fontSize: 10, marginTop: 3, color: '#9AA29C' },
  active: { color: '#315B43', fontWeight: '700' },
});
