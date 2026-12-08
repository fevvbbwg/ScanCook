import AsyncStorage from '@react-native-async-storage/async-storage';
import { navigationRef } from './navigationRef';
import { fetchWithTimeout } from './utils/fetchWithTimeout';

export const authenticatedFetch = async (url, options = {}) => {
  const token = await AsyncStorage.getItem('authToken');
  if (!token) throw new Error('로그인이 필요합니다.');
  const { timeoutMs, ...fetchOptions } = options;
  const method = (fetchOptions.method || 'GET').toUpperCase();
  const shouldTimeout = method === 'GET' || Number.isFinite(timeoutMs);
  const request = shouldTimeout ? fetchWithTimeout : fetch;
  const response = await request(url, {
    ...fetchOptions,
    headers: {
      ...(options.headers || {}),
      Authorization: 'Bearer ' + token,
    },
  }, timeoutMs || 12000);
  if (response.status === 401) {
    await AsyncStorage.multiRemove(['userID', 'authToken']);
    if (navigationRef.isReady() && navigationRef.getCurrentRoute()?.name !== 'LoginScreen') {
      navigationRef.resetRoot({ index: 0, routes: [{ name: 'LoginScreen' }] });
    }
  }
  return response;
};
