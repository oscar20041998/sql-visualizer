import { DEFAULT_SETTINGS, type AIModelConfig, type AppSettings } from '@/lib/store';
import { trackedFetch } from '@/lib/apiActivity';
import type { AIProvider } from '@/lib/ai/aiProviders';

export const USER_PROFILE_UPDATED_EVENT = 'sqlvisualizer-user-profile-updated';

export type AuthIdentityProvider = 'google' | 'microsoft';

export interface UserProfile {
  id?: string;
  username?: string;
  email: string;
  displayName?: string | null;
  avatarUrl?: string | null;
  lastLoginAt?: string | null;
  linkedProviders?: AuthIdentityProvider[];
}

export interface UserProfilePatch {
  displayName?: string;
  avatarUrl?: string | null;
}

export class UserAuthIdentityLinkError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | null
  ) {
    super(`User identity link request failed (${status}).`);
    this.name = 'UserAuthIdentityLinkError';
  }
}

export type UserProfileLoadState =
  | { status: 'loading' }
  | { status: 'empty' }
  | { status: 'error' }
  | { status: 'loaded'; profile: UserProfile };

const AI_PROVIDERS: AIProvider[] = ['ollama', 'openai', 'anthropic', 'gemini', 'aiportal'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isOptionalString(value: unknown): value is string | null | undefined {
  return value === undefined || value === null || typeof value === 'string';
}

function isAuthIdentityProvider(value: unknown): value is AuthIdentityProvider {
  return value === 'google' || value === 'microsoft';
}

function parseUserProfile(value: unknown): UserProfile {
  if (
    !isRecord(value) ||
    typeof value.email !== 'string' ||
    (value.id !== undefined && typeof value.id !== 'string') ||
    (value.username !== undefined && typeof value.username !== 'string') ||
    !isOptionalString(value.displayName) ||
    !isOptionalString(value.avatarUrl) ||
    !isOptionalString(value.lastLoginAt) ||
    (value.linkedProviders !== undefined &&
      (!Array.isArray(value.linkedProviders) ||
        !value.linkedProviders.every(isAuthIdentityProvider)))
  ) {
    throw new Error('The profile API returned an invalid response.');
  }

  return {
    ...(typeof value.id === 'string' ? { id: value.id } : {}),
    ...(typeof value.username === 'string' ? { username: value.username } : {}),
    email: value.email,
    ...(value.displayName !== undefined ? { displayName: value.displayName } : {}),
    ...(value.avatarUrl !== undefined ? { avatarUrl: value.avatarUrl } : {}),
    ...(value.lastLoginAt !== undefined ? { lastLoginAt: value.lastLoginAt } : {}),
    ...(Array.isArray(value.linkedProviders) ? { linkedProviders: value.linkedProviders } : {}),
  };
}

function parseProviderNumberMap(
  value: unknown,
  defaults: Record<AIProvider, number>,
  fieldName: string
): Record<AIProvider, number> {
  if (!isRecord(value)) throw new Error(`The settings API returned an invalid ${fieldName}.`);

  const result = { ...defaults };
  for (const provider of AI_PROVIDERS) {
    const providerValue = value[provider];
    if (providerValue === undefined) continue;
    if (
      typeof providerValue !== 'number' ||
      !Number.isFinite(providerValue) ||
      providerValue <= 0
    ) {
      throw new Error(`The settings API returned an invalid ${fieldName}.`);
    }
    result[provider] = providerValue;
  }
  return result;
}

function parseBaseUrlMap(value: unknown, defaults: AIModelConfig['baseUrls']) {
  if (!isRecord(value)) throw new Error('The settings API returned invalid AI base URLs.');

  const result = { ...defaults };
  for (const provider of AI_PROVIDERS) {
    const providerValue = value[provider];
    if (providerValue === undefined) continue;
    if (typeof providerValue !== 'string') {
      throw new Error('The settings API returned invalid AI base URLs.');
    }
    result[provider] = providerValue;
  }
  return result;
}

export function parseUserSettings(value: unknown): AppSettings {
  if (!isRecord(value) || !isRecord(value.aiConfig)) {
    throw new Error('The settings API returned an invalid response.');
  }

  const dialects = ['mysql', 'postgresql', 'sqlserver', 'oracle'];
  const config = value.aiConfig;
  const provider = config.provider;
  const temperature = config.temperature;
  const batchConcurrency = config.batchConcurrency;
  const speechVoiceGender = config.speechVoiceGender;

  if (
    (value.theme !== 'dark' && value.theme !== 'light') ||
    (value.locale !== 'en' && value.locale !== 'vi') ||
    typeof value.defaultDialect !== 'string' ||
    !dialects.includes(value.defaultDialect) ||
    typeof value.autoAnalyze !== 'boolean' ||
    (value.graphLayout !== 'dagre' &&
      value.graphLayout !== 'force' &&
      value.graphLayout !== 'grid') ||
    (value.nodeSpacing !== 'compact' &&
      value.nodeSpacing !== 'normal' &&
      value.nodeSpacing !== 'spacious') ||
    (value.edgeStyle !== 'smooth' &&
      value.edgeStyle !== 'straight' &&
      value.edgeStyle !== 'step') ||
    typeof value.accentColor !== 'string' ||
    typeof value.performanceMode !== 'boolean' ||
    typeof provider !== 'string' ||
    !AI_PROVIDERS.includes(provider as AIProvider) ||
    typeof config.ollamaModel !== 'string' ||
    typeof config.modelId !== 'string' ||
    typeof temperature !== 'number' ||
    !Number.isFinite(temperature) ||
    temperature < 0 ||
    temperature > 2 ||
    typeof config.systemPrompt !== 'string' ||
    typeof batchConcurrency !== 'number' ||
    !Number.isInteger(batchConcurrency) ||
    batchConcurrency < 1 ||
    batchConcurrency > 10 ||
    (speechVoiceGender !== undefined &&
      speechVoiceGender !== 'male' &&
      speechVoiceGender !== 'female')
  ) {
    throw new Error('The settings API returned an invalid response.');
  }

  return {
    theme: value.theme,
    locale: value.locale,
    defaultDialect: value.defaultDialect as AppSettings['defaultDialect'],
    autoAnalyze: value.autoAnalyze,
    graphLayout: value.graphLayout,
    nodeSpacing: value.nodeSpacing,
    edgeStyle: value.edgeStyle,
    accentColor: value.accentColor,
    performanceMode: value.performanceMode,
    aiConfig: {
      ...DEFAULT_SETTINGS.aiConfig,
      provider: provider as AIProvider,
      baseUrls: parseBaseUrlMap(config.baseUrls, DEFAULT_SETTINGS.aiConfig.baseUrls),
      ollamaModel: config.ollamaModel,
      modelId: config.modelId,
      temperature,
      systemPrompt: config.systemPrompt,
      contextTokens: parseProviderNumberMap(
        config.contextTokens,
        DEFAULT_SETTINGS.aiConfig.contextTokens,
        'context token limits'
      ),
      maxOutputTokens: parseProviderNumberMap(
        config.maxOutputTokens,
        DEFAULT_SETTINGS.aiConfig.maxOutputTokens,
        'output token limits'
      ),
      batchConcurrency,
      ...(speechVoiceGender ? { speechVoiceGender } : {}),
    },
  };
}

async function requestUserApi(
  path: string,
  token: string,
  method: 'GET' | 'PATCH',
  body?: unknown,
  signal?: AbortSignal
): Promise<Response> {
  const headers = new Headers({ Authorization: `Bearer ${token}` });
  if (body !== undefined) headers.set('content-type', 'application/json');

  const response = await trackedFetch(path, {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    cache: 'no-store',
    signal,
  });
  if (!response.ok) throw new Error(`User API request failed (${response.status}).`);
  return response;
}

export async function getUserProfile(token: string, signal?: AbortSignal): Promise<UserProfile> {
  const response = await requestUserApi('/api/user/profile', token, 'GET', undefined, signal);
  return parseUserProfile(await response.json());
}

export async function patchUserProfile(
  token: string,
  patch: UserProfilePatch
): Promise<UserProfile> {
  const response = await requestUserApi('/api/user/profile', token, 'PATCH', patch);
  return parseUserProfile(await response.json());
}

export async function linkUserAuthIdentity(
  token: string,
  provider: AuthIdentityProvider,
  idToken: string
): Promise<void> {
  const response = await trackedFetch('/api/user/auth-identities', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ provider, idToken }),
    cache: 'no-store',
  });

  if (!response.ok) {
    const responseBody = await response.text();
    let code: string | null = null;
    if (responseBody.trim()) {
      try {
        const payload: unknown = JSON.parse(responseBody);
        if (typeof payload === 'string') {
          code = payload;
        } else if (isRecord(payload)) {
          const errorCode = payload.code ?? payload.errorCode ?? payload.error;
          if (typeof errorCode === 'string') code = errorCode;
        }
      } catch {
        code = responseBody.trim();
      }
    }
    throw new UserAuthIdentityLinkError(response.status, code);
  }

  const payload: unknown = await response.json();
  if (!isRecord(payload) || payload.provider !== provider || payload.linked !== true) {
    throw new Error('The identity link API returned an invalid response.');
  }
}

export async function getUserSettings(token: string, signal?: AbortSignal): Promise<AppSettings> {
  const response = await requestUserApi('/api/user/settings', token, 'GET', undefined, signal);
  return parseUserSettings(await response.json());
}

export async function patchUserSettings(
  token: string,
  patch: Partial<AppSettings>
): Promise<AppSettings> {
  const response = await requestUserApi('/api/user/settings', token, 'PATCH', patch);
  return parseUserSettings(await response.json());
}
