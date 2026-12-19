/** Keep in sync with lms-be/src/common/conversion-options.ts */
export const conversionProductPlans = ['BASIC', 'STANDARD', 'PREMIUM', 'ENTERPRISE'] as const;
export type ConversionProductPlan = (typeof conversionProductPlans)[number];

export const conversionProductPlanLabels: Record<ConversionProductPlan, string> = {
  BASIC: 'Basic',
  STANDARD: 'Standard',
  PREMIUM: 'Premium',
  ENTERPRISE: 'Enterprise',
};

export const marketplacePlatforms = ['amazon', 'flipkart', 'meesho'] as const;
export type MarketplacePlatform = (typeof marketplacePlatforms)[number];

export const marketplacePlatformLabels: Record<MarketplacePlatform, string> = {
  amazon: 'Amazon',
  flipkart: 'Flipkart',
  meesho: 'Meesho',
};

export const platformScopes = ['single', 'all'] as const;
export type PlatformScope = (typeof platformScopes)[number];