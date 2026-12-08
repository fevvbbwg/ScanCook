import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { API_BASE_URL } from '../config';

const bundledRecipes = {
  '/images/soy-egg-rice.png': require('../assets/recipes/soy-egg-rice.png'),
  '/images/tuna-mayo-rice.png': require('../assets/recipes/tuna-mayo-rice.png'),
};

export default function ImageWithFallback({
  uri,
  style,
  resizeMode = 'cover',
  emptyLabel = '이미지 없음',
  errorLabel = '이미지를 불러오지 못했어요',
  ...imageProps
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => setFailed(false), [uri]);
  const localPath = typeof uri === 'string' ? Object.keys(bundledRecipes)
    .find(path => uri.split('?')[0].endsWith(path)) : null;

  if (!uri || failed) {
    return (
      <View style={[style, styles.fallback]}>
        <Text style={styles.fallbackText}>{uri ? errorLabel : emptyLabel}</Text>
      </View>
    );
  }

  return (
    <Image
      {...imageProps}
      source={localPath ? bundledRecipes[localPath] : { uri: uri.startsWith('/') ? `${API_BASE_URL}${uri}` : uri }}
      style={style}
      resizeMode={resizeMode}
      onError={() => setFailed(true)}
    />
  );
}

const styles = StyleSheet.create({
  fallback: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#E9EDE6' },
  fallbackText: { color: '#536253', fontSize: 12, textAlign: 'center', paddingHorizontal: 12, fontWeight: '600' },
});
