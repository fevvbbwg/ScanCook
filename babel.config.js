module.exports = {
  presets: ['module:@react-native/babel-preset'],
  plugins: [[({ types }) => ({
    visitor: {
      MemberExpression(path) {
        if (path.matchesPattern('process.env.SCANCOOK_API_BASE_URL')) {
          path.replaceWith(types.stringLiteral(process.env.SCANCOOK_API_BASE_URL || ''));
        }
      },
    },
  }), { apiBaseUrl: process.env.SCANCOOK_API_BASE_URL || '' }]],
};
