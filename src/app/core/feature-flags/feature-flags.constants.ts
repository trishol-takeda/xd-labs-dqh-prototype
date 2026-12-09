export type FeatureFlagName = 'my-domain' | 'data-hub' | 'feature-requests';

export const FEATURE_FLAG_DEFAULTS: Readonly<Record<FeatureFlagName, boolean>> = {
  'my-domain': true,
  'data-hub': true,
  /** Feature requests v1 (Data Hub). On for the preview; switch off with #/hub?ff=feature-requests:off */
  'feature-requests': true,
};

export const FEATURE_FLAG_STORAGE_KEY = 'dqh.feature-flags.v1';

/** Where a blocked route sends the user. */
export const FEATURE_FLAG_FALLBACK_ROUTE = '/remediation';
