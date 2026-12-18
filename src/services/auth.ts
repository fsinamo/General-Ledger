import { initializeApp } from 'firebase/app';
import {
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
];

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of SCOPES) {
  provider.addScope(scope);
}
provider.setCustomParameters({ prompt: 'select_account' });

let isSigningIn = false;
// Store access token strictly in memory — never in localStorage or sessionStorage
let cachedAccessToken: string | null = null;

export function isEmbeddedIframe(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function formatAuthError(err: unknown): { code: string; message: string; canUseRedirect: boolean } {
  const fbErr = err as { code?: string; message?: string };
  const code = fbErr?.code || 'auth/unknown';
  const host = typeof window !== 'undefined' ? window.location.hostname : '';

  switch (code) {
    case 'auth/unauthorized-domain':
      return {
        code,
        canUseRedirect: false,
        message: `Domain "${host}" belum terdaftar di Firebase Authorized Domains. Tambahkan "${host}" pada Firebase Console (Project: ${firebaseConfig.projectId}) → Authentication → Settings → Authorized domains, lalu muat ulang halaman.`,
      };
    case 'auth/popup-blocked':
      return {
        code,
        canUseRedirect: !isEmbeddedIframe(),
        message: `Pop-up masuk Google diblokir oleh browser. Izinkan pop-up untuk ${host} atau gunakan opsi Masuk via Redirect.`,
      };
    case 'auth/popup-closed-by-user':
      return {
        code,
        canUseRedirect: !isEmbeddedIframe(),
        message: `Jendela login Google ditutup sebelum selesai (atau terputus oleh kebijakan pop-up browser). Silakan coba lagi atau gunakan opsi Masuk via Redirect.`,
      };
    case 'auth/cancelled-popup-request':
      return {
        code,
        canUseRedirect: !isEmbeddedIframe(),
        message: 'Permintaan login pop-up dibatalkan. Silakan coba masuk kembali.',
      };
    case 'auth/operation-not-supported-in-this-environment':
      return {
        code,
        canUseRedirect: !isEmbeddedIframe(),
        message: 'Browser atau mode PWA tidak mendukung pop-up pada lingkungan ini. Gunakan Masuk via Redirect.',
      };
    case 'auth/network-request-failed':
      return {
        code,
        canUseRedirect: false,
        message: 'Gagal menghubungi server autentikasi Google. Periksa koneksi internet Anda.',
      };
    default:
      return {
        code,
        canUseRedirect: !isEmbeddedIframe(),
        message: fbErr?.message
          ? `Gagal masuk dengan Google (${code}): ${fbErr.message}`
          : 'Gagal masuk dengan Google. Silakan coba lagi.',
      };
  }
}

export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: (notice?: string) => void
) => {
  let unsubscribe: (() => void) | undefined;
  let cancelled = false;

  const bootstrap = async () => {
    try {
      const redirectResult = await getRedirectResult(auth);
      if (redirectResult && !cancelled) {
        const credential = GoogleAuthProvider.credentialFromResult(redirectResult);
        if (credential?.accessToken) {
          cachedAccessToken = credential.accessToken;
        }
      }
    } catch (err) {
      if (!cancelled && onAuthFailure) {
        onAuthFailure(formatAuthError(err).message);
      }
    }

    if (cancelled) return;

    unsubscribe = onAuthStateChanged(auth, async (user: User | null) => {
      if (user) {
        if (cachedAccessToken) {
          if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
        } else if (!isSigningIn) {
          cachedAccessToken = null;
          if (onAuthFailure) onAuthFailure();
        }
      } else {
        cachedAccessToken = null;
        if (onAuthFailure) onAuthFailure();
      }
    });
  };

  bootstrap();

  return () => {
    cancelled = true;
    if (unsubscribe) unsubscribe();
  };
};

export const googleSignIn = async (): Promise<{
  user: User;
  accessToken: string;
} | null> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Gagal memperoleh token akses Google.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (err) {
    const code = (err as { code?: string })?.code;
    // Automatically fall back to redirect when running standalone (e.g. Vercel / installed PWA) and popup is blocked/unsupported
    if (
      !isEmbeddedIframe() &&
      (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment')
    ) {
      await signInWithRedirect(auth, provider);
      return null;
    }
    throw err;
  } finally {
    isSigningIn = false;
  }
};

export const googleSignInWithRedirect = async (): Promise<void> => {
  if (isEmbeddedIframe()) {
    throw new Error('Login redirect tidak dapat dijalankan di dalam iframe pratinjau.');
  }
  await signInWithRedirect(auth, provider);
};

export const getAccessToken = async (): Promise<string | null> => {
  return cachedAccessToken;
};

export const logout = async () => {
  cachedAccessToken = null;
  await auth.signOut();
};
