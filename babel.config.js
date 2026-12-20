module.exports = {
  presets: [
    ['@babel/preset-env', { targets: { esmodules: true } }],
    // Runs first (presets run last to first); .vue files hold TypeScript too
    ['@babel/preset-typescript', { allExtensions: true }],
  ],
}
