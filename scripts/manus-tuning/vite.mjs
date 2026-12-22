/**
 * Standalone-repository fallback for the Manus-only Preview tuning plugin.
 * The source export contains the browser adapter but not the host bridge/compiler plugin.
 * Keep this plugin inert in ordinary Vite builds instead of simulating private host behavior.
 */
export function manusGameTuning() {
  return {
    name: 'manus-game-tuning-standalone-fallback',
    apply: 'serve',
    configResolved(config) {
      if (process.env.MANUS_GAME_TUNING === '1') {
        config.logger.warn('MANUS_GAME_TUNING was requested, but the Manus host bridge was not included in this repository export; tuning preview remains disabled.')
      }
    },
  }
}
