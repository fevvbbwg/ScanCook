import { Platform } from 'react-native';

// Android emulator -> host machine. For a physical device, replace with the
// computer's LAN address (for example http://192.168.0.10:8082 in development).
const RELEASE_API_BASE_URL = process.env.SCANCOOK_API_BASE_URL || '';
if (!__DEV__ && !/^https:\/\/[^/\s]+(?:\/[^\s]*)?$/.test(RELEASE_API_BASE_URL)) {
  throw new Error('릴리스 빌드에 SCANCOOK_API_BASE_URL HTTPS 주소를 설정해 주세요.');
}
export const API_BASE_URL = __DEV__
  ? (RELEASE_API_BASE_URL || (Platform.OS === 'android' ? 'http://10.0.2.2:8082' : 'http://localhost:8082'))
  : RELEASE_API_BASE_URL.replace(/\/$/, '');

// Replace this with the Native App Key from Kakao Developers.
// Native app keys are public client identifiers; the Kakao SDK needs this on-device.
export const KAKAO_NATIVE_APP_KEY = '4a83cf3f858383a312283e56922d2a01';

