export const poiSelectors = {
  configSelector: (s: any) => s.config,
  constSelector: (s: any) => s.const,
  fleetsSelector: (s: any) => s.info?.fleets,
  shipsSelector: (s: any) => s.info?.ships,
  stateSelector: (s: any) => s,
}
