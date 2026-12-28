// Set GOOGLE_MAPS_ANDROID_KEY in a protected build environment.
// EXPO_PUBLIC_MAPS_ENABLED contains only a boolean, never the key.
module.exports = ({ config }) => {
  const key = process.env.GOOGLE_MAPS_ANDROID_KEY;
  if (!key) return config;
  return { ...config, android: { ...config.android, config: { ...config.android?.config, googleMaps: { apiKey: key } } } };
};
