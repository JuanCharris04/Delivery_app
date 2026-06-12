module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    // Con el prefijo EXPO_PUBLIC_ Expo inyecta las vars automáticamente.
    // Este plugin NO es necesario si usas solo EXPO_PUBLIC_,
    // pero lo dejamos para compatibilidad si en el futuro usas vars sin prefijo.
    plugins: [],
  };
};
