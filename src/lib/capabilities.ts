import type { AIProvider } from '@/lib/ai/aiProviders';

/**
 * Capability classification for guest access (specs/013-guest-access-mode).
 *
 * A guest is refused every model-backed capability whatever provider is selected; only the paths
 * hard-wired to run locally, and the ones that use no model at all, stay open. See research.md R9
 * for why the earlier cost-based rule was withdrawn.
 *
 * This module is deliberately free of any 'use client' directive so the same table and the same
 * predicate are used by the interface AND by the server route guards — if the two disagreed, the UI
 * would promise something the server then refuses. The browser-only helper lives in
 * `useCapabilityLock.ts` precisely so adding a hook here cannot drag this file into the client graph
 * and break the route guards.
 */

/** Who bears the cost of running a capability. */
export type CapabilityBucket = 'non-ai' | 'local-ai' | 'shared-capacity';

/** Where the capability's target provider comes from. */
export type CapabilityProviderSource =
  /** The user-configured provider. */
  | 'config'
  /** Fixed to a model on the guest's own machine; never shared. */
  | 'hardwired-local'
  /** Fixed to the operator's credential; always shared. */
  | 'hardwired-cloud'
  /** Decided by a server environment setting the caller cannot influence. */
  | 'server-env'
  /** No model involved at all. */
  | 'none';

export type FeatureAccessStatus = 'ALLOWED' | 'LIMITED' | 'AUTH_REQUIRED' | 'DENIED';

export interface Capability {
  /** Stable key, e.g. 'docs-consultant'. */
  id: string;
  bucket: CapabilityBucket;
  providerSource: CapabilityProviderSource;
  guestStatus: FeatureAccessStatus;
  authenticatedStatus: FeatureAccessStatus;
  guestLimit?: number;
  allowGuestLocalInference?: boolean;
  /** i18n key for the user-facing name, so every locale shows the same product vocabulary. */
  labelKey: string;
}

/**
 * The single source of truth for what a guest may use. Both the interface and the route guards read
 * this table, so they cannot disagree about what is locked.
 *
 * `providerSource` records HOW a row's target is chosen — from user config, hard-wired, or a server
 * setting. It is documentation and future-proofing: under the final policy (research.md R9) the
 * entitlement decision does not branch on it for `config` rows.
 */
export const CAPABILITIES: Record<string, Capability> = {
  'sql-explainer': {
    id: 'sql-explainer',
    bucket: 'shared-capacity',
    providerSource: 'config',
    guestStatus: 'AUTH_REQUIRED',
    authenticatedStatus: 'ALLOWED',
    allowGuestLocalInference: true,
    labelKey: 'aiExplainerTitle',
  },
  optimize: {
    id: 'optimize',
    bucket: 'shared-capacity',
    providerSource: 'config',
    guestStatus: 'AUTH_REQUIRED',
    authenticatedStatus: 'ALLOWED',
    allowGuestLocalInference: true,
    labelKey: 'analyzeOptimizeTitle',
  },
  'cte-batch': {
    id: 'cte-batch',
    bucket: 'shared-capacity',
    providerSource: 'config',
    guestStatus: 'AUTH_REQUIRED',
    authenticatedStatus: 'ALLOWED',
    allowGuestLocalInference: true,
    labelKey: 'cteTitle',
  },
  'semantic-analysis': {
    id: 'semantic-analysis',
    bucket: 'shared-capacity',
    providerSource: 'config',
    guestStatus: 'AUTH_REQUIRED',
    authenticatedStatus: 'ALLOWED',
    allowGuestLocalInference: true,
    labelKey: 'optimizationResultsTitle',
  },
  'proposal-repair': {
    id: 'proposal-repair',
    bucket: 'shared-capacity',
    providerSource: 'config',
    guestStatus: 'AUTH_REQUIRED',
    authenticatedStatus: 'ALLOWED',
    allowGuestLocalInference: true,
    labelKey: 'optimizationResultsTitle',
  },
  'requirement-generation': {
    id: 'requirement-generation',
    bucket: 'shared-capacity',
    providerSource: 'config',
    guestStatus: 'AUTH_REQUIRED',
    authenticatedStatus: 'ALLOWED',
    allowGuestLocalInference: true,
    labelKey: 'smartEditorRequirementLabel',
  },
  'follow-up-chat': {
    id: 'follow-up-chat',
    bucket: 'shared-capacity',
    providerSource: 'config',
    guestStatus: 'AUTH_REQUIRED',
    authenticatedStatus: 'ALLOWED',
    allowGuestLocalInference: true,
    labelKey: 'aiChatTitle',
  },
  'database-assistant': {
    id: 'database-assistant',
    bucket: 'shared-capacity',
    providerSource: 'config',
    guestStatus: 'AUTH_REQUIRED',
    authenticatedStatus: 'ALLOWED',
    allowGuestLocalInference: true,
    labelKey: 'navDatabaseAssistant',
  },
  'ai-generation': {
    id: 'ai-generation',
    bucket: 'shared-capacity',
    providerSource: 'config',
    guestStatus: 'AUTH_REQUIRED',
    authenticatedStatus: 'ALLOWED',
    allowGuestLocalInference: true,
    labelKey: 'aiExplainerTitle',
  },
  'ai-embedding': {
    id: 'ai-embedding',
    bucket: 'shared-capacity',
    providerSource: 'config',
    guestStatus: 'AUTH_REQUIRED',
    authenticatedStatus: 'ALLOWED',
    labelKey: 'queryHistoryTitle',
  },
  'database-rag': {
    id: 'database-rag',
    bucket: 'local-ai',
    providerSource: 'hardwired-local',
    guestStatus: 'ALLOWED',
    authenticatedStatus: 'ALLOWED',
    labelKey: 'navDatabaseAssistant',
  },
  'query-history-embeddings': {
    id: 'query-history-embeddings',
    bucket: 'shared-capacity',
    providerSource: 'config',
    guestStatus: 'AUTH_REQUIRED',
    authenticatedStatus: 'ALLOWED',
    labelKey: 'queryHistoryTitle',
  },
  // Retrieval is hard-wired to the operator's OpenAI embedding key and the caller cannot redirect
  // it, so a guest is refused even when their own model is selected (research.md R3).
  'docs-consultant': {
    id: 'docs-consultant',
    bucket: 'shared-capacity',
    providerSource: 'hardwired-cloud',
    guestStatus: 'AUTH_REQUIRED',
    authenticatedStatus: 'ALLOWED',
    labelKey: 'docsConsultantTitle',
  },
  // Format-error explain/fix is pinned to a local model in the editor, so it stays open.
  'format-error-ai': {
    id: 'format-error-ai',
    bucket: 'local-ai',
    providerSource: 'hardwired-local',
    guestStatus: 'ALLOWED',
    authenticatedStatus: 'ALLOWED',
    labelKey: 'formatErrorPanelTitle',
  },
  speech: {
    id: 'speech',
    bucket: 'shared-capacity',
    providerSource: 'server-env',
    guestStatus: 'AUTH_REQUIRED',
    authenticatedStatus: 'ALLOWED',
    labelKey: 'aiExplainerSpeak',
  },
  'local-index': {
    id: 'local-index',
    bucket: 'non-ai',
    providerSource: 'none',
    guestStatus: 'ALLOWED',
    authenticatedStatus: 'ALLOWED',
    labelKey: 'navDatabaseAssistant',
  },
  'sql-before-after': {
    id: 'sql-before-after',
    bucket: 'non-ai',
    providerSource: 'none',
    guestStatus: 'LIMITED',
    authenticatedStatus: 'ALLOWED',
    guestLimit: 3,
    labelKey: 'comparisonTitle',
  },
  'sql-editor': {
    id: 'sql-editor',
    bucket: 'non-ai',
    providerSource: 'none',
    guestStatus: 'ALLOWED',
    authenticatedStatus: 'ALLOWED',
    labelKey: 'queryInputTitle',
  },
  'sql-formatting': {
    id: 'sql-formatting',
    bucket: 'non-ai',
    providerSource: 'none',
    guestStatus: 'ALLOWED',
    authenticatedStatus: 'ALLOWED',
    labelKey: 'formatSqlButton',
  },
  'sql-validation': {
    id: 'sql-validation',
    bucket: 'non-ai',
    providerSource: 'none',
    guestStatus: 'ALLOWED',
    authenticatedStatus: 'ALLOWED',
    labelKey: 'queryInputTitle',
  },
  'sql-analysis': {
    id: 'sql-analysis',
    bucket: 'non-ai',
    providerSource: 'none',
    guestStatus: 'ALLOWED',
    authenticatedStatus: 'ALLOWED',
    labelKey: 'analysisHealthTitle',
  },
  'relationship-visualization': {
    id: 'relationship-visualization',
    bucket: 'non-ai',
    providerSource: 'none',
    guestStatus: 'ALLOWED',
    authenticatedStatus: 'ALLOWED',
    labelKey: 'graphTitle',
  },
  'cte-analysis': {
    id: 'cte-analysis',
    bucket: 'non-ai',
    providerSource: 'none',
    guestStatus: 'ALLOWED',
    authenticatedStatus: 'ALLOWED',
    labelKey: 'cteTitle',
  },
  'complexity-metrics': {
    id: 'complexity-metrics',
    bucket: 'non-ai',
    providerSource: 'none',
    guestStatus: 'ALLOWED',
    authenticatedStatus: 'ALLOWED',
    labelKey: 'metricsTitle',
  },
  'lifecycle-visualization': {
    id: 'lifecycle-visualization',
    bucket: 'non-ai',
    providerSource: 'none',
    guestStatus: 'ALLOWED',
    authenticatedStatus: 'ALLOWED',
    labelKey: 'lifecycleTitle',
  },
  'schema-visualization': {
    id: 'schema-visualization',
    bucket: 'non-ai',
    providerSource: 'none',
    guestStatus: 'ALLOWED',
    authenticatedStatus: 'ALLOWED',
    labelKey: 'objectSchema',
  },
  'local-export': {
    id: 'local-export',
    bucket: 'non-ai',
    providerSource: 'none',
    guestStatus: 'ALLOWED',
    authenticatedStatus: 'ALLOWED',
    labelKey: 'guidelineToolsExportTitle',
  },
  'sql-to-code': {
    id: 'sql-to-code',
    bucket: 'non-ai',
    providerSource: 'none',
    guestStatus: 'LIMITED',
    authenticatedStatus: 'ALLOWED',
    guestLimit: 3,
    labelKey: 'tabCodeGenerator',
  },
};

/** Looks a capability up, returning undefined for an unknown id rather than guessing. */
export function getCapability(id: string): Capability | undefined {
  return CAPABILITIES[id];
}

/** Resolve access only after the caller has classified identity from its trusted session. */
export function resolveFeatureAccess(
  id: string,
  identityKind: 'guest' | 'authenticated',
  aiConfig?: { provider: AIProvider; baseUrls?: Partial<Record<AIProvider, string>> }
): FeatureAccessStatus {
  const capability = getCapability(id);
  if (!capability) return 'DENIED';
  return resolveCapabilityStatus(capability, identityKind, aiConfig);
}

function resolveCapabilityStatus(
  capability: Capability,
  identityKind: 'guest' | 'authenticated',
  aiConfig?: { provider: AIProvider; baseUrls?: Partial<Record<AIProvider, string>> }
): FeatureAccessStatus {
  if (identityKind === 'authenticated') return capability.authenticatedStatus;
  if (
    capability.allowGuestLocalInference &&
    aiConfig?.provider === 'ollama' &&
    isVisitorDeviceUrl(aiConfig.baseUrls?.ollama)
  ) {
    return 'ALLOWED';
  }
  return capability.guestStatus;
}

function isVisitorDeviceUrl(baseUrl: string | undefined): boolean {
  if (!baseUrl) return false;

  try {
    const url = new URL(baseUrl);
    return (
      (url.protocol === 'http:' || url.protocol === 'https:') &&
      !url.username &&
      !url.password &&
      ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname.toLowerCase())
    );
  } catch {
    return false;
  }
}

/** The provider that means "the guest's own machine" — the only non-shared chat target. */
export const LOCAL_PROVIDER: AIProvider = 'ollama';

/**
 * Whether the guest must be refused immediately. Limited capabilities remain available until their
 * authoritative usage allowance is exhausted.
 *
 * `aiConfig` remains accepted to keep existing call sites stable; policy is explicit in the
 * capability catalog.
 */
export function isLockedForGuest(
  capability: Capability,
  aiConfig?: { provider: AIProvider; baseUrls?: Partial<Record<AIProvider, string>> }
): boolean {
  const status = resolveCapabilityStatus(capability, 'guest', aiConfig);
  return status === 'AUTH_REQUIRED' || status === 'DENIED';
}
