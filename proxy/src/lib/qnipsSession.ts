import { Doc } from './types';

/**
 * Anmeldung analog zur Website sv-gastronomie.ch:
 *  1. qnips-API: NewIdentity (einmalig) bzw. FirebaseInfo → Firebase-Custom-Token + Environment
 *  2. Firebase Auth: signInWithCustomToken → ID-Token für Firestore
 *
 * Die Identität (ApiKey) wird pro Function-Instanz wiederverwendet. Wer bei
 * Kaltstarts keine neue Identität erzeugen will, hinterlegt den ApiKey in
 * QNIPS_API_KEY (wird beim ersten Start ins Log geschrieben).
 */

export interface QnipsConfig {
  apiBase: string;
  brand: string;
  authHeader: string;
  apiKey?: string;
  firebaseApiKey: string;
  language: string;
}

interface SessionState {
  apiKey?: string;
  environment?: string;
  idToken?: string;
  idTokenExpiresAt?: number;
}

export interface SessionLogger {
  (message: string): void;
}

export class QnipsSession {
  private state: SessionState;
  private pending: Promise<void> | undefined;

  constructor(
    private readonly config: QnipsConfig,
    private readonly log: SessionLogger = () => undefined
  ) {
    this.state = { apiKey: config.apiKey || undefined };
  }

  /** Firestore-Wurzel, z. B. "live" – wird von der qnips-API geliefert. */
  async getEnvironment(): Promise<string> {
    await this.ensure();
    if (!this.state.environment) {
      throw new Error('qnips: Environment fehlt in der Antwort');
    }
    return this.state.environment;
  }

  async getIdToken(): Promise<string> {
    await this.ensure();
    return this.state.idToken as string;
  }

  private async ensure(): Promise<void> {
    const valid = this.state.idToken && (this.state.idTokenExpiresAt || 0) - Date.now() > 5 * 60 * 1000;
    if (valid) return;
    if (!this.pending) {
      this.pending = this.refresh().finally(() => {
        this.pending = undefined;
      });
    }
    await this.pending;
  }

  private async refresh(): Promise<void> {
    let customToken: string;
    let environment: string | undefined;

    if (this.state.apiKey) {
      const info = await this.qnipsGet('FirebaseInfo', `0${this.state.apiKey}`);
      customToken = pick(info, 'CustomToken', 'FirebaseCustomToken');
      environment = pick(info, 'Environment');
    } else {
      const identity = await this.qnipsGet('NewIdentity', this.config.authHeader);
      const apiKey = fixApiKey(pick(identity, 'ApiKey'));
      customToken = pick(identity, 'FirebaseCustomToken', 'CustomToken');
      environment = pick(identity, 'Environment');
      this.state.apiKey = apiKey;
      this.log(
        'qnips: neue anonyme Identität erstellt. Tipp: ApiKey als App Setting QNIPS_API_KEY hinterlegen, ' +
          'damit nach Neustarts keine weiteren Identitäten entstehen.'
      );
    }

    if (!customToken) {
      throw new Error('qnips: kein Firebase-Custom-Token erhalten');
    }

    const signIn = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=${encodeURIComponent(this.config.firebaseApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: customToken, returnSecureToken: true })
      }
    );
    if (!signIn.ok) {
      throw new Error(`Firebase signInWithCustomToken: HTTP ${signIn.status} ${(await signIn.text()).substring(0, 300)}`);
    }
    const auth = (await signIn.json()) as { idToken: string; expiresIn: string };

    this.state.idToken = auth.idToken;
    this.state.idTokenExpiresAt = Date.now() + Number(auth.expiresIn || '3600') * 1000;
    this.state.environment = environment || this.state.environment;
  }

  private async qnipsGet(path: string, authorization: string): Promise<Doc> {
    const response = await fetch(`${this.config.apiBase.replace(/\/$/, '')}/${path}`, {
      headers: {
        'App-Brand': this.config.brand,
        'Response-Version': 'v3',
        Authorization: authorization,
        'Accept-Language': this.config.language,
        Accept: 'application/json'
      }
    });
    if (!response.ok) {
      // Bei ungültigem ApiKey beim nächsten Versuch neue Identität holen
      if ((response.status === 401 || response.status === 403) && path === 'FirebaseInfo') {
        this.state.apiKey = undefined;
      }
      throw new Error(`qnips ${path}: HTTP ${response.status} ${(await response.text()).substring(0, 300)}`);
    }
    return (await response.json()) as Doc;
  }
}

/** Liest ein Feld direkt oder aus einer Hülle (Data/Result), falls die API so antwortet. */
function pick(obj: Doc | undefined, ...keys: string[]): string {
  if (!obj) return '';
  const candidates = [obj, obj.Data, obj.data, obj.Result, obj.result].filter(Boolean);
  for (const candidate of candidates) {
    for (const key of keys) {
      if (candidate[key] != null && candidate[key] !== '') return String(candidate[key]);
    }
  }
  return '';
}

/** Gleiches Verhalten wie die Website: nur die letzten 33 Zeichen verwenden. */
function fixApiKey(key: string): string {
  return key && key.length > 33 ? key.substring(key.length - 33) : key;
}
