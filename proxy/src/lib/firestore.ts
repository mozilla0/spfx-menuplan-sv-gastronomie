import { Doc } from './types';

/**
 * Minimaler Firestore-REST-Client (nur lesend).
 * https://firebase.google.com/docs/firestore/use-rest-api
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type FirestoreValue = Record<string, any>;

/** Dekodiert einen typisierten Firestore-REST-Wert in einen normalen JS-Wert. */
export function decodeValue(value: FirestoreValue | undefined): unknown {
  if (!value || typeof value !== 'object') {
    return undefined;
  }
  if ('nullValue' in value) return null;
  if ('stringValue' in value) return value.stringValue;
  if ('booleanValue' in value) return value.booleanValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return Number(value.doubleValue);
  if ('timestampValue' in value) return value.timestampValue;
  if ('referenceValue' in value) return value.referenceValue;
  if ('bytesValue' in value) return value.bytesValue;
  if ('geoPointValue' in value) return value.geoPointValue;
  if ('arrayValue' in value) {
    const values: FirestoreValue[] = value.arrayValue?.values || [];
    return values.map((v) => decodeValue(v));
  }
  if ('mapValue' in value) {
    return decodeFields(value.mapValue?.fields || {});
  }
  return undefined;
}

export function decodeFields(fields: Record<string, FirestoreValue>): Doc {
  const result: Doc = {};
  for (const key of Object.keys(fields)) {
    result[key] = decodeValue(fields[key]);
  }
  return result;
}

interface RestDocument {
  name: string;
  fields?: Record<string, FirestoreValue>;
}

export class FirestoreClient {
  private readonly baseUrl: string;

  constructor(
    projectId: string,
    database: string,
    private readonly getIdToken: () => Promise<string>
  ) {
    this.baseUrl =
      `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}` +
      `/databases/${encodeURIComponent(database)}/documents`;
  }

  private url(path: string): string {
    return `${this.baseUrl}/${path.split('/').map(encodeURIComponent).join('/')}`;
  }

  private async request(url: string): Promise<Response> {
    const token = await this.getIdToken();
    return fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  }

  /** Liest ein Dokument. Gibt undefined zurück, wenn es nicht existiert. */
  async getDocument(path: string): Promise<Doc | undefined> {
    const response = await this.request(this.url(path));
    if (response.status === 404) {
      return undefined;
    }
    if (!response.ok) {
      throw new Error(`Firestore GET ${path}: HTTP ${response.status} ${await safeText(response)}`);
    }
    const doc = (await response.json()) as RestDocument;
    return { _id: lastSegment(doc.name), ...decodeFields(doc.fields || {}) };
  }

  /** Listet alle Dokumente einer Collection (mit Paging). */
  async listDocuments(collectionPath: string): Promise<Doc[]> {
    const result: Doc[] = [];
    let pageToken: string | undefined;
    do {
      const params = new URLSearchParams({ pageSize: '300' });
      if (pageToken) params.set('pageToken', pageToken);
      const response = await this.request(`${this.url(collectionPath)}?${params.toString()}`);
      if (response.status === 404) {
        return result;
      }
      if (!response.ok) {
        throw new Error(`Firestore LIST ${collectionPath}: HTTP ${response.status} ${await safeText(response)}`);
      }
      const body = (await response.json()) as { documents?: RestDocument[]; nextPageToken?: string };
      for (const doc of body.documents || []) {
        result.push({ _id: lastSegment(doc.name), ...decodeFields(doc.fields || {}) });
      }
      pageToken = body.nextPageToken;
    } while (pageToken);
    return result;
  }
}

function lastSegment(name: string): string {
  const parts = (name || '').split('/');
  return parts[parts.length - 1];
}

async function safeText(response: Response): Promise<string> {
  try {
    return (await response.text()).substring(0, 300);
  } catch {
    return '';
  }
}
