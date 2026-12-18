import React, { createContext, useContext } from 'react';
import { AssetAttributionInfo } from '../data/attributions';
import { AttributionPlacement } from '../utils/magicAttribution';

export interface MagicAttributionResult {
  added: boolean;
  metadataUpdated: boolean;
}

interface AttributionContextValue {
  applyMagicAttribution: (
    info: AssetAttributionInfo,
    placement: AttributionPlacement,
    updateMetadata: boolean
  ) => MagicAttributionResult;
  hasProjectCanvas: boolean;
}

const AttributionContext = createContext<AttributionContextValue>({
  applyMagicAttribution: () => ({ added: false, metadataUpdated: false }),
  hasProjectCanvas: false,
});

export const AttributionProvider: React.FC<{
  value: AttributionContextValue;
  children: React.ReactNode;
}> = ({ value, children }) => (
  <AttributionContext.Provider value={value}>{children}</AttributionContext.Provider>
);

export function useAttributionActions(): AttributionContextValue {
  return useContext(AttributionContext);
}
