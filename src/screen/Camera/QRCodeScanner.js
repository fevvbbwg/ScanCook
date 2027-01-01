import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  PermissionsAndroid,
  Platform,
  StyleSheet,
  Vibration,
  View,
  Text,
  TouchableOpacity,
} from 'react-native';
import { Camera, CameraType } from 'react-native-camera-kit';
import { useNavigation, useRoute } from '@react-navigation/native';

const QRCodeScanner = () => {
  const [loading, setLoading] = useState(false);
  const [cameraAllowed, setCameraAllowed] = useState(Platform.OS !== 'android');
  const [currentBarcode, setCurrentBarcode] = useState('');
  const scanLocked = useRef(false);
  const requestController = useRef(null);
  const navigation = useNavigation();
  const route = useRoute();
  const { userID } = route.params || {};

  useEffect(() => {
    requestCameraPermission();
  }, []);

  const requestCameraPermission = async () => {
    if (Platform.OS !== 'android') return;
    try {
      const permission = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA, {
        title: '카메라 권한',
        message: '바코드를 스캔하려면 카메라 접근을 허용해 주세요.',
        buttonNegative: '취소',
        buttonPositive: '허용',
      });
      setCameraAllowed(permission === PermissionsAndroid.RESULTS.GRANTED);
    } catch (error) {
      setCameraAllowed(false);
    }
  };

  const openManualEntry = (barcode) => {
    requestController.current?.abort();
    requestController.current = null;
    setLoading(false);
    const scannedValue = String(barcode || '').trim();
    navigation.navigate('IngredientRegister', {
      productData: { barcode: scannedValue.length <= 64 ? scannedValue : '', name: '', brand: '', category: '', image: null },
      userID,
    });
  };

  const fetchJsonWithTimeout = async (url, signal) => {
    const controller = new AbortController();
    const abortFromParent = () => controller.abort();
    signal.addEventListener('abort', abortFromParent, { once: true });
    const timeoutId = setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) throw new Error(`상품 조회 오류 (${response.status})`);
      return await response.json();
    } finally {
      clearTimeout(timeoutId);
      signal.removeEventListener('abort', abortFromParent);
    }
  };

  const fetchFoodData = async (barcode) => {
    const cleanBarcode = String(barcode).trim();
    if (!/^(?:\d{8}|\d{12,14})$/.test(cleanBarcode)) {
      Alert.alert('상품 바코드가 아니에요', '상품 정보 조회는 숫자 8자리 또는 12~14자리 코드만 지원해요.', [
        { text: '다시 스캔', style: 'cancel', onPress: () => { scanLocked.current = false; } },
        { text: '직접 등록', onPress: () => openManualEntry(cleanBarcode) },
      ]);
      return;
    }
    const controller = new AbortController();
    requestController.current = controller;
    try {
      setLoading(true);

      // 1️⃣ Open Food Facts (글로벌)
      let data = { status: 0 };
      try {
        data = await fetchJsonWithTimeout(`https://world.openfoodfacts.org/api/v2/product/${cleanBarcode}.json`, controller.signal);
      } catch {
        if (controller.signal.aborted) return;
      }

      // 2️⃣ 글로벌 실패 시 한국 DB 재시도
      if (data.status !== 1 || !data.product) {
        try {
          data = await fetchJsonWithTimeout(`https://kr.openfoodfacts.org/api/v2/product/${cleanBarcode}.json`, controller.signal);
        } catch {
          if (controller.signal.aborted) return;
          data = { status: 0 };
        }
      }

      // 3️⃣ 한국 DB도 실패 시 UPCitemdb 보조 조회
      if (data.status !== 1 || !data.product) {
        try {
          const upcData = await fetchJsonWithTimeout(
            `https://api.upcitemdb.com/prod/trial/lookup?upc=${encodeURIComponent(cleanBarcode)}`,
            controller.signal,
          );

          // UPCitemdb 응답 정상 처리
          if (upcData.items && upcData.items.length > 0) {
            const item = upcData.items[0];
            data = {
              status: 1,
              product: {
                product_name: item.title || '알 수 없는 제품',
                brands: item.brand || '정보 없음',
                categories: item.category || '분류 없음',
                image_front_small_url: item.images?.[0] || null,
              },
            };
          }
        } catch {
          if (controller.signal.aborted) return;
        }
      }

      // ✅ 조회 성공 → 등록 화면 이동
      if (data.status === 1 && data.product) {
        const p = data.product;
        const productData = {
          barcode: cleanBarcode,
          name: p.product_name || '알 수 없는 제품',
          brand: p.brands || '정보 없음',
          category: p.categories || '분류 없음',
          image: p.image_front_small_url || null,
        };
        navigation.navigate('IngredientRegister', { productData, userID });
      } else {
        // ❌ 조회 실패 → 경고 후 직접입력 이동
        Alert.alert(
          '조회 실패',
          '해당 제품 정보를 찾을 수 없습니다.\n직접 입력 화면으로 이동합니다.',
          [
            {
              text: '확인',
              onPress: () => openManualEntry(cleanBarcode),
            },
          ]
        );
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        Alert.alert('조회 결과가 없어요', '상품 정보를 불러오지 못했어요. 바코드를 보관하고 직접 등록할 수 있습니다.', [
          { text: '다시 스캔', style: 'cancel', onPress: () => { scanLocked.current = false; } },
          { text: '직접 입력', onPress: () => openManualEntry(cleanBarcode) },
        ]);
      }
    } finally {
      if (requestController.current === controller) requestController.current = null;
      setLoading(false);
    }
  };

  const onBarCodeRead = (event) => {
    if (scanLocked.current) return;
    scanLocked.current = true;
    Vibration.vibrate(200);

    const codeValue = event.nativeEvent.codeStringValue;
    setCurrentBarcode(codeValue);
    return fetchFoodData(codeValue);
  };

  return (
    <View style={styles.container}>
      {cameraAllowed ? <Camera
        style={styles.scanner}
        pointerEvents="none"
        cameraType={CameraType.Back}
        scanBarcode={true}
        onReadCode={onBarCodeRead}
        showFrame={true}
        laserColor="red"
        frameColor="blue"
      /> : <View style={styles.permissionState}>
        <Text style={styles.permissionTitle}>카메라 권한이 필요해요</Text>
        <Text style={styles.permissionCopy}>권한을 허용하면 상품 바코드를 스캔할 수 있어요.</Text>
        <TouchableOpacity style={styles.permissionButton} onPress={requestCameraPermission}><Text style={styles.buttonText}>권한 요청하기</Text></TouchableOpacity>
        <TouchableOpacity onPress={() => Linking.openSettings()}><Text style={styles.settingsText}>앱 설정 열기</Text></TouchableOpacity>
      </View>}

      {cameraAllowed && <View style={styles.overlay}>
        {loading ? (
          <>
            <ActivityIndicator size="large" color="#fff" />
            <Text style={styles.text}>상품 DB를 확인하고 있어요</Text>
            <TouchableOpacity style={styles.button} onPress={() => openManualEntry(currentBarcode)}>
              <Text style={styles.buttonText}>기다리지 않고 직접 입력</Text>
            </TouchableOpacity>
          </>
        ) : (
          <>
            <Text style={styles.text}>식품 상품 바코드를 스캔하세요</Text>

            <TouchableOpacity
              style={styles.button}
              onPress={() => { scanLocked.current = false; }}
            >
              <Text style={styles.buttonText}>다시 스캔</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.button, styles.backButton]}
              onPress={() => navigation.goBack()}
            >
              <Text style={styles.buttonText}>뒤로가기</Text>
            </TouchableOpacity>
          </>
        )}
      </View>}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  scanner: { flex: 1 },
  permissionState: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: '#F7F7F2' },
  permissionTitle: { fontSize: 20, fontWeight: '800', color: '#202923' },
  permissionCopy: { marginTop: 8, fontSize: 13, color: '#7C857F', textAlign: 'center' },
  permissionButton: { marginTop: 24, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 12, backgroundColor: '#315B43' },
  settingsText: { marginTop: 18, color: '#315B43', fontSize: 13, fontWeight: '700' },
  overlay: { position: 'absolute', bottom: 60, width: '100%', alignItems: 'center' },
  text: { fontSize: 18, color: 'white', marginTop: 10, fontWeight: 'bold' },
  button: {
    backgroundColor: '#0066cc',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 10,
    marginTop: 10,
  },
  backButton: { marginTop: 10, backgroundColor: '#555' },
  buttonText: { color: 'white', fontWeight: 'bold' },
});

export default QRCodeScanner;
