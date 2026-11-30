'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { SqlDialect, AnalysisResult } from './sql/sqlAnalyzer';
import type { SessionObject } from './sql/objectIntelligenceDependencies';
import type { Locale } from './i18n';
import type { DocSource } from './ai/aiService';
import {
  APPLICATION_AUTH_STORAGE_KEY,
  currentSessionOwner,
  DEMO_AUTH_STORAGE_KEY,
  GUEST_AUTH_STORAGE_KEY,
  SESSION_IDENTITY_CHANGED_EVENT,
  SOCIAL_AUTH_STORAGE_KEY,
} from './demoAuth';

// Provider constants live in aiProviders (no 'use client') so the server API route can read
// their real values; re-exported here for the client code that already imports from the store.
import {
  DEFAULT_BASE_URLS,
  DEFAULT_CHAT_MODELS,
  DEFAULT_CONTEXT_TOKENS,
  DEFAULT_MAX_OUTPUT_TOKENS,
  DEFAULT_OLLAMA_MODEL,
  type AIProvider,
} from './ai/aiProviders';

export { DEFAULT_BASE_URLS, DEFAULT_CONTEXT_TOKENS, DEFAULT_MAX_OUTPUT_TOKENS };
export type { AIProvider };

export interface AIModelConfig {
  provider: AIProvider;
  /**
   * Per-provider API root, all persisted so switching provider does not lose the others.
   * Cloud overrides must also be allow-listed server-side (AI_PORTAL_BASE_URL) before the
   * route will send a credential to them.
   */
  baseUrls: Record<AIProvider, string>;
  ollamaModel: string;
  // No apiKey here on purpose: cloud credentials are read server-side from .env by
  // /api/ai/generate, so they never reach the browser or localStorage.
  modelId: string;
  temperature: number;
  systemPrompt: string;
  /**
   * Context window per provider, in tokens. Used to fit the prompt before sending — Ollama
   * silently drops overflow instead of erroring, so its value must match the server's real
   * limit (raise it with OLLAMA_CONTEXT_LENGTH or a Modelfile, then update this value).
   */
  contextTokens: Record<AIProvider, number>;
  /** Tokens reserved for the answer, per provider. */
  maxOutputTokens: Record<AIProvider, number>;
  /** How many AI requests may run at once during a batch explain. */
  batchConcurrency: number;
  /** Male/female preference for the read-aloud voice (Explainer + Optimize panels). */
  speechVoiceGender?: 'male' | 'female';
}

export interface AppSettings {
  theme: 'dark' | 'light';
  locale: Locale;
  defaultDialect: SqlDialect;
  autoAnalyze: boolean;
  graphLayout: 'dagre' | 'force' | 'grid';
  nodeSpacing: 'compact' | 'normal' | 'spacious';
  edgeStyle: 'smooth' | 'straight' | 'step';
  accentColor?: string;
  performanceMode: boolean;
  aiConfig: AIModelConfig;
}

/** One history entry returned by the backend; query history is not persisted in this store. */
export type { QueryHistoryEntry } from './queryHistory';

/** One exchange in the floating AI Assistant's (GlobalChat/DocsConsultantChat) conversation. */
export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
  sources?: DocSource[];
}

/** Conversation state for the Database AI Assistant page. Kept separate from GlobalChat's
 * documentation-focused history so each assistant retains its own context when routes change. */
export interface DatabaseAssistantChatTurn {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: Array<{ sourceFile: string; section?: string; pageAnchor?: string }>;
  isStreaming?: boolean;
}

interface AppState {
  settings: AppSettings;
  dialect: SqlDialect;
  rawSql: string;
  unifiedSql: string;
  unifiedSqlOwner: string | null;
  objectSql: string;
  objectSqlOwner: string | null;
  objectSessionObjects: SessionObject[];
  objectSessionOwner: string | null;
  objectAiConsent: { owner: string | null; provider: AIProvider; origin: string } | null;
  myBatisXml: string;
  codeGeneratorSql: string;
  codeGeneratorInitialSql: string | null;
  resolvedSql: string;
  myBatisParams: Record<string, string>;
  analysisResult: AnalysisResult | null;
  isAnalyzing: boolean;
  /** Last analysis failure message, or null. The dashboard shows it with a retry that
   *  re-runs the analysis of the current SQL (specs/010 FR-016). */
  analysisError: string | null;
  /** Target path for an in-progress client-side route change. Never persisted. */
  navigationTarget: string | null;
  inputMode:
    | 'sql'
    | 'mybatis'
    | 'import-xml'
    | 'smart-editor'
    | 'code-generator'
    | 'database-object';
  previousQueryInputMode: Exclude<AppState['inputMode'], 'database-object'>;
  selectedNodeId: string | null;
  /** Set by "go to line" links on the Metrics Dashboard; consumed once by the Smart SQL Editor
   *  page to load the analyzed SQL and reveal/highlight the target line, then cleared. */
  pendingEditorJump: { sql: string; line: number } | null;
  /**
   * GlobalChat is instantiated fresh by every page's own <AppLayout> wrapper (no shared layout
   * instance across routes), so its state must live here instead of component-local useState —
   * otherwise navigating to another page remounts it and silently drops the open panel and the
   * whole conversation.
   */
  chatIsOpen: boolean;
  chatHistory: ChatTurn[];
  chatQuestionDraft: string;
  databaseAssistantHistory: DatabaseAssistantChatTurn[];
  databaseAssistantQuestionDraft: string;

  // Actions
  updateSettings: (patch: Partial<AppSettings>) => void;
  setDialect: (d: SqlDialect) => void;
  setRawSql: (s: string) => void;
  setUnifiedSql: (s: string, owner: string | null) => void;
  setObjectSql: (s: string, owner?: string) => void;
  setObjectSessionObjects: (objects: SessionObject[], owner: string | null) => void;
  setObjectAiConsent: (consent: AppState['objectAiConsent']) => void;
  setMyBatisXml: (s: string) => void;
  setCodeGeneratorSql: (s: string) => void;
  setCodeGeneratorInitialSql: (s: string) => void;
  setResolvedSql: (s: string) => void;
  setMyBatisParams: (p: Record<string, string>) => void;
  setAnalysisResult: (r: AnalysisResult | null) => void;
  setIsAnalyzing: (v: boolean) => void;
  setAnalysisError: (message: string | null) => void;
  beginNavigation: (target: string) => void;
  completeNavigation: (pathname: string) => void;
  /**
   * Drops an in-progress navigation whatever its target.
   *
   * `completeNavigation` only settles a target that matches the current path, so a target set by a
   * page outside the workspace shell (the home page, `/login`) could never match and left the
   * loading overlay up permanently. This is the escape hatch for that case.
   */
  cancelNavigation: () => void;
  setInputMode: (m: AppState['inputMode']) => void;
  setSelectedNodeId: (id: string | null) => void;
  setPendingEditorJump: (jump: { sql: string; line: number } | null) => void;
  setChatIsOpen: (open: boolean) => void;
  setChatHistory: (updater: ChatTurn[] | ((prev: ChatTurn[]) => ChatTurn[])) => void;
  setChatQuestionDraft: (value: string) => void;
  resetChat: () => void;
  setDatabaseAssistantHistory: (
    updater:
      | DatabaseAssistantChatTurn[]
      | ((prev: DatabaseAssistantChatTurn[]) => DatabaseAssistantChatTurn[])
  ) => void;
  setDatabaseAssistantQuestionDraft: (value: string) => void;
  resetDatabaseAssistantChat: () => void;
  resetAll: () => void;
}

export const DEFAULT_AI_CONFIG: AIModelConfig = {
  provider: 'ollama',
  baseUrls: { ...DEFAULT_BASE_URLS },
  ollamaModel: DEFAULT_OLLAMA_MODEL,
  // Cloud providers only; switching provider rewrites this to that provider's own default.
  modelId: DEFAULT_CHAT_MODELS.openai,
  temperature: 0.1,
  systemPrompt:
    'You are a SQL expert assistant. Explain SQL queries in plain, clear language: describe the purpose, tables involved, joins, filters, and the expected result set.',
  contextTokens: { ...DEFAULT_CONTEXT_TOKENS },
  maxOutputTokens: { ...DEFAULT_MAX_OUTPUT_TOKENS },
  batchConcurrency: 2,
  speechVoiceGender: 'female',
};

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  locale: 'en',
  defaultDialect: 'mysql',
  autoAnalyze: false,
  graphLayout: 'dagre',
  nodeSpacing: 'normal',
  edgeStyle: 'smooth',
  accentColor: '#6ee7f7',
  performanceMode: false,
  aiConfig: DEFAULT_AI_CONFIG,
};

const defaultSettings: AppSettings = DEFAULT_SETTINGS;

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      settings: defaultSettings,
      dialect: 'mysql',
      rawSql: '',
      unifiedSql: '',
      unifiedSqlOwner: null,
      objectSql: '',
      objectSqlOwner: null,
      objectSessionObjects: [],
      objectSessionOwner: null,
      objectAiConsent: null,
      myBatisXml: '',
      codeGeneratorSql: '',
      codeGeneratorInitialSql: null,
      resolvedSql: '',
      myBatisParams: {},
      analysisResult: null,
      isAnalyzing: false,
      analysisError: null,
      navigationTarget: null,
      inputMode: 'sql',
      previousQueryInputMode: 'sql',
      selectedNodeId: null,
      pendingEditorJump: null,
      chatIsOpen: false,
      chatHistory: [],
      chatQuestionDraft: '',
      databaseAssistantHistory: [],
      databaseAssistantQuestionDraft: '',

      updateSettings: (patch) => set((state) => ({ settings: { ...state.settings, ...patch } })),
      setDialect: (d) => set({ dialect: d }),
      setRawSql: (s) => set({ rawSql: s }),
      setUnifiedSql: (s, owner) => set({ unifiedSql: s, unifiedSqlOwner: owner }),
      setObjectSql: (s, owner) => set({ objectSql: s, objectSqlOwner: s ? (owner ?? null) : null }),
      setObjectSessionObjects: (objects, owner) =>
        set({ objectSessionObjects: objects, objectSessionOwner: objects.length ? owner : null }),
      setObjectAiConsent: (consent) => set({ objectAiConsent: consent }),
      setMyBatisXml: (s) => set({ myBatisXml: s }),
      setCodeGeneratorSql: (s) => set({ codeGeneratorSql: s }),
      setCodeGeneratorInitialSql: (s) => set({ codeGeneratorInitialSql: s }),
      setResolvedSql: (s) => set({ resolvedSql: s }),
      setMyBatisParams: (p) => set({ myBatisParams: p }),
      setAnalysisResult: (r) => set({ analysisResult: r, analysisError: null }),
      setIsAnalyzing: (v) => set({ isAnalyzing: v }),
      setAnalysisError: (message) => set({ analysisError: message }),
      beginNavigation: (target) => set({ navigationTarget: target }),
      completeNavigation: (pathname) =>
        set((state) => (state.navigationTarget === pathname ? { navigationTarget: null } : {})),
      cancelNavigation: () => set({ navigationTarget: null }),
      setInputMode: (m) =>
        set((state) => ({
          inputMode: m,
          previousQueryInputMode:
            m === 'database-object' && state.inputMode !== 'database-object'
              ? state.inputMode
              : state.previousQueryInputMode,
        })),
      setSelectedNodeId: (id) => set({ selectedNodeId: id }),
      setPendingEditorJump: (jump) => set({ pendingEditorJump: jump }),
      setChatIsOpen: (open) => set({ chatIsOpen: open }),
      setChatHistory: (updater) =>
        set((state) => ({
          chatHistory: typeof updater === 'function' ? updater(state.chatHistory) : updater,
        })),
      setChatQuestionDraft: (value) => set({ chatQuestionDraft: value }),
      resetChat: () => set({ chatIsOpen: false, chatHistory: [], chatQuestionDraft: '' }),
      setDatabaseAssistantHistory: (updater) =>
        set((state) => ({
          databaseAssistantHistory:
            typeof updater === 'function' ? updater(state.databaseAssistantHistory) : updater,
        })),
      setDatabaseAssistantQuestionDraft: (value) => set({ databaseAssistantQuestionDraft: value }),
      resetDatabaseAssistantChat: () =>
        set({ databaseAssistantHistory: [], databaseAssistantQuestionDraft: '' }),
      resetAll: () =>
        set({
          rawSql: '',
          unifiedSql: '',
          unifiedSqlOwner: null,
          objectSql: '',
          objectSqlOwner: null,
          objectSessionObjects: [],
          objectSessionOwner: null,
          objectAiConsent: null,
          myBatisXml: '',
          codeGeneratorSql: '',
          codeGeneratorInitialSql: null,
          resolvedSql: '',
          myBatisParams: {},
          analysisResult: null,
          isAnalyzing: false,
          selectedNodeId: null,
        }),
    }),
    {
      name: 'sqlvisualizer-store',
      // v2 backfilled aiConfig; v3 added the context-window / batching fields;
      // v4 moved cloud API keys to the server; v5 replaced ollamaBaseUrl with a per-provider map;
      // v6 made contextTokens / maxOutputTokens per-provider; v7 backfilled the installed
      // local Ollama model; v8 backfills token budgets for newly added providers.
      version: 8,
      migrate: (persistedState) => {
        const { analysisResult: _drop, ...rest } =
          (persistedState as Record<string, unknown>) || {};
        const state = rest as { settings?: Partial<AppSettings> };
        if (state.settings) {
          // Older builds kept the provider API key in localStorage, a single Ollama base URL,
          // and one shared token budget. Drop the credential, and fold the single-valued
          // settings into the new per-provider maps so customised values survive the upgrade.
          const {
            apiKey: _discardedApiKey,
            ollamaBaseUrl: legacyOllamaBaseUrl,
            ...persistedAiConfig
          } = (state.settings.aiConfig ?? {}) as AIModelConfig & {
            apiKey?: string;
            ollamaBaseUrl?: string;
          };

          // Preserve an explicitly selected model, but repair the empty value written by v6.
          // qwen2.5-coder:3b is installed by the local setup documented for this project.
          if (!persistedAiConfig.ollamaModel?.trim()) {
            persistedAiConfig.ollamaModel = DEFAULT_AI_CONFIG.ollamaModel;
          }

          // A scalar budget belonged to whichever provider was selected at the time; every other
          // provider takes the new default rather than inheriting an unrelated number.
          const activeProvider = persistedAiConfig.provider ?? DEFAULT_AI_CONFIG.provider;
          const legacyBudget = <T>(value: unknown, defaults: Record<AIProvider, T>) =>
            typeof value === 'number' ? { ...defaults, [activeProvider]: value } : defaults;

          state.settings = {
            ...DEFAULT_SETTINGS,
            ...state.settings,
            aiConfig: {
              ...DEFAULT_AI_CONFIG,
              ...persistedAiConfig,
              baseUrls: {
                ...DEFAULT_BASE_URLS,
                ...(legacyOllamaBaseUrl ? { ollama: legacyOllamaBaseUrl } : {}),
                ...persistedAiConfig.baseUrls,
              },
              contextTokens: {
                ...legacyBudget(persistedAiConfig.contextTokens, DEFAULT_CONTEXT_TOKENS),
                ...(typeof persistedAiConfig.contextTokens === 'object'
                  ? persistedAiConfig.contextTokens
                  : {}),
              },
              maxOutputTokens: {
                ...legacyBudget(persistedAiConfig.maxOutputTokens, DEFAULT_MAX_OUTPUT_TOKENS),
                ...(typeof persistedAiConfig.maxOutputTokens === 'object'
                  ? persistedAiConfig.maxOutputTokens
                  : {}),
              },
            },
          };
        }
        return state;
      },
      // analysisResult is intentionally not persisted: it must always be recomputed
      // fresh so all derived sections (metrics, detailedComplexity, etc.) stay
      // consistent with the current analyzer logic instead of showing stale values.
      partialize: (state) => ({
        settings: state.settings,
        dialect: state.dialect,
      }),
    }
  )
);

if (typeof window !== 'undefined') {
  const clearDraftOnIdentityChange = () => {
    const state = useAppStore.getState();
    if (state.unifiedSqlOwner && state.unifiedSqlOwner !== currentSessionOwner()) {
      state.setUnifiedSql('', null);
      state.setRawSql('');
    }
    if (state.objectSql && state.objectSqlOwner !== currentSessionOwner()) {
      state.setObjectSql('');
    }
    if (state.objectSessionObjects.length && state.objectSessionOwner !== currentSessionOwner()) {
      state.setObjectSessionObjects([], null);
    }
    if (state.objectAiConsent && state.objectAiConsent.owner !== currentSessionOwner()) {
      state.setObjectAiConsent(null);
    }
  };
  window.addEventListener(SESSION_IDENTITY_CHANGED_EVENT, clearDraftOnIdentityChange);
  window.addEventListener('storage', (event) => {
    if (
      event.key === GUEST_AUTH_STORAGE_KEY ||
      event.key === APPLICATION_AUTH_STORAGE_KEY ||
      event.key === SOCIAL_AUTH_STORAGE_KEY ||
      event.key === DEMO_AUTH_STORAGE_KEY ||
      event.key === null
    ) {
      clearDraftOnIdentityChange();
    }
  });
}
