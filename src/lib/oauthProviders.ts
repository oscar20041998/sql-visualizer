import {
  BrowserAuthError,
  BrowserAuthErrorCodes,
  BrowserCacheLocation,
  PublicClientApplication,
} from '@azure/msal-browser';

let microsoftClientId: string | null = null;
let microsoftClientPromise: Promise<PublicClientApplication> | null = null;

async function getMicrosoftClient(clientId: string): Promise<PublicClientApplication> {
  if (microsoftClientId !== clientId) {
    microsoftClientId = clientId;
    const client = new PublicClientApplication({
      auth: {
        clientId,
        authority: 'https://login.microsoftonline.com/common',
        redirectUri: `${window.location.origin}/oauth/callback`,
      },
      cache: { cacheLocation: BrowserCacheLocation.MemoryStorage },
    });
    microsoftClientPromise = client.initialize().then(() => client);
  }

  if (!microsoftClientPromise) {
    throw new Error('Microsoft OAuth could not be initialized.');
  }

  try {
    return await microsoftClientPromise;
  } catch (error) {
    microsoftClientPromise = null;
    microsoftClientId = null;
    throw error;
  }
}

export async function getMicrosoftIdToken(clientId: string): Promise<string> {
  const client = await getMicrosoftClient(clientId);
  const result = await client.loginPopup({
    scopes: ['openid', 'profile', 'email'],
    redirectUri: `${window.location.origin}/oauth/callback`,
  });
  if (!result.idToken) throw new Error('Microsoft did not return an ID token.');
  return result.idToken;
}

export function isMicrosoftOAuthCancelled(error: unknown): boolean {
  return (
    error instanceof BrowserAuthError && error.errorCode === BrowserAuthErrorCodes.userCancelled
  );
}
