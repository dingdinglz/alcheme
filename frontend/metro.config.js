const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.resolver.assetExts.push('html');
// 兼容大写扩展名（例如：bingo.MP3）
config.resolver.assetExts.push('MP3');

module.exports = config;
