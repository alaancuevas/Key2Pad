/**
 * Factory profiles that use the 2.2 driving settings on purpose. Tests that keep every other
 * factory profile on the 2.1 settings (Forza Horizon 5 still ramps its triggers) skip these ids, and tested-factory-profiles.test.ts checks
 * that each one really uses all of them.
 */
export const TUNED_FACTORY_IDS: readonly string[] = ['game-assetto-corsa', 'game-forza-h4']

export const isTunedFactory = (id: string): boolean => TUNED_FACTORY_IDS.includes(id)
