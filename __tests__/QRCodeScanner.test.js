import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Alert, TouchableOpacity } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import QRCodeScanner from '../src/screen/Camera/QRCodeScanner';

jest.mock('@react-navigation/native', () => ({
  useNavigation: jest.fn(),
  useRoute: jest.fn(),
}));

jest.mock('react-native-camera-kit', () => {
  const ReactNative = require('react-native');
  return { Camera: ReactNative.View, CameraType: { Back: 'back' } };
});

const mockNavigation = { goBack: jest.fn(), navigate: jest.fn() };
const mockRoute = { params: { userID: 42 } };

describe('QRCodeScanner', () => {
  let renderer;

  beforeEach(() => {
    jest.clearAllMocks();
    useNavigation.mockReturnValue(mockNavigation);
    useRoute.mockReturnValue(mockRoute);
    global.fetch = jest.fn();
  });

  afterEach(async () => {
    await ReactTestRenderer.act(async () => renderer?.unmount());
    renderer = undefined;
    jest.restoreAllMocks();
  });

  async function renderScanner() {
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(<QRCodeScanner />);
    });
    return renderer.root.findByProps({ scanBarcode: true });
  }

  test('makes the overlay touchable and opens manual entry for a valid scan', async () => {
    global.fetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        status: 1,
        product: { product_name: 'QA milk', brands: 'QA brand', categories: 'dairy' },
      }),
    });
    const camera = await renderScanner();

    expect(camera.props.pointerEvents).toBe('none');
    await ReactTestRenderer.act(async () => {
      await camera.props.onReadCode({ nativeEvent: { codeStringValue: '9999999999999' } });
      await camera.props.onReadCode({ nativeEvent: { codeStringValue: '9999999999999' } });
    });

    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(mockNavigation.navigate).toHaveBeenCalledWith('IngredientRegister', {
      productData: {
        barcode: '9999999999999',
        name: 'QA milk',
        brand: 'QA brand',
        category: 'dairy',
        image: null,
      },
      userID: 42,
    });
  });

  test('releases the scan lock on retry and keeps back navigation available', async () => {
    global.fetch.mockResolvedValue({
      ok: true,
      json: async () => ({ status: 1, product: { product_name: 'QA milk' } }),
    });
    const camera = await renderScanner();
    const buttons = renderer.root.findAllByType(TouchableOpacity);

    await ReactTestRenderer.act(async () => {
      await camera.props.onReadCode({ nativeEvent: { codeStringValue: '9999999999999' } });
      await camera.props.onReadCode({ nativeEvent: { codeStringValue: '9999999999999' } });
    });
    expect(global.fetch).toHaveBeenCalledTimes(1);

    await ReactTestRenderer.act(async () => {
      buttons[0].props.onPress();
      await camera.props.onReadCode({ nativeEvent: { codeStringValue: '9999999999999' } });
      buttons[1].props.onPress();
    });

    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
  });

  test('offers manual entry when lookup does not find a product', async () => {
    global.fetch.mockResolvedValue({ ok: true, json: async () => ({ status: 0 }) });
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const camera = await renderScanner();

    await ReactTestRenderer.act(async () => {
      await camera.props.onReadCode({ nativeEvent: { codeStringValue: '9999999999999' } });
    });

    expect(alertSpy).toHaveBeenCalledWith(
      '조회 실패',
      expect.stringContaining('직접 입력 화면'),
      expect.any(Array)
    );
  });
});
