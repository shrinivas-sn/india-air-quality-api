import React, { createContext, useContext } from 'react';
import { DEFAULT_SITE_URL } from '../content/site';

const OriginContext = createContext(DEFAULT_SITE_URL);

export function OriginProvider({ value, children }) {
  return <OriginContext.Provider value={value}>{children}</OriginContext.Provider>;
}

export function useSiteOrigin() {
  const ctx = useContext(OriginContext);
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return ctx || DEFAULT_SITE_URL;
}
