const SUPPORTED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

export const MAX_RECIPE_IMAGE_BASE64_LENGTH = 7_000_000;

export const getRecipeImageMimeType = (type) => {
  const normalized = String(type || 'image/jpeg').trim().toLowerCase();
  return SUPPORTED_IMAGE_TYPES.has(normalized) ? normalized : null;
};
