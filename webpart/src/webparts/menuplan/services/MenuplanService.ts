import { WebPartContext } from '@microsoft/sp-webpart-base';
import { AadHttpClient, HttpClient, HttpClientResponse } from '@microsoft/sp-http';
import { IMenuplanResponse } from '../models/IMenuplan';
import { getDemoMenuplan } from './demoData';

export type DataSource = 'demo' | 'proxy';

export interface IMenuplanQuery {
  dataSource: DataSource;
  proxyUrl: string;
  appIdUri: string;
  storeName: string;
  menuName: string;
  language: string;
}

const CACHE_PREFIX = 'svMenuplan:';
const CACHE_MINUTES = 15;

interface ICacheEntry {
  savedAt: number;
  data: IMenuplanResponse;
}

/**
 * Lädt den Menüplan über den Azure-Function-Proxy.
 * Mit App-ID-URI wird AadHttpClient verwendet (empfohlen, keine Keys im Client),
 * sonst ein anonymer Aufruf über HttpClient (nur für Tests).
 */
export class MenuplanService {
  private _aadClient: AadHttpClient | undefined;

  constructor(private readonly _context: WebPartContext) {}

  public async getMenuplan(query: IMenuplanQuery, bypassCache: boolean = false): Promise<IMenuplanResponse> {
    if (query.dataSource === 'demo') {
      return getDemoMenuplan(query.storeName, query.menuName);
    }

    if (!query.proxyUrl) {
      throw new Error('PROXY_URL_MISSING');
    }

    const url = this._buildUrl(query);
    const cacheKey = CACHE_PREFIX + url;

    if (!bypassCache) {
      const cached = this._readCache(cacheKey);
      if (cached) {
        return cached;
      }
    }

    const response = await this._get(url, query.appIdUri);
    if (!response.ok) {
      let detail = '';
      try {
        detail = await response.text();
      } catch {
        // ignorieren
      }
      throw new Error(`HTTP ${response.status}${detail ? `: ${detail.substring(0, 300)}` : ''}`);
    }

    const data = (await response.json()) as IMenuplanResponse;
    if (!data || !Array.isArray(data.weeks)) {
      throw new Error('INVALID_RESPONSE');
    }

    this._writeCache(cacheKey, data);
    return data;
  }

  private _buildUrl(query: IMenuplanQuery): string {
    const base = query.proxyUrl.trim();
    const separator = base.indexOf('?') >= 0 ? '&' : '?';
    const params = [
      `store=${encodeURIComponent(query.storeName)}`,
      `menu=${encodeURIComponent(query.menuName)}`,
      `lang=${encodeURIComponent(query.language || 'de-CH')}`
    ];
    return base + separator + params.join('&');
  }

  private async _get(url: string, appIdUri: string): Promise<HttpClientResponse> {
    if (appIdUri && appIdUri.trim()) {
      if (!this._aadClient) {
        this._aadClient = await this._context.aadHttpClientFactory.getClient(appIdUri.trim());
      }
      return this._aadClient.get(url, AadHttpClient.configurations.v1);
    }
    return this._context.httpClient.get(url, HttpClient.configurations.v1);
  }

  private _readCache(key: string): IMenuplanResponse | undefined {
    try {
      const raw = window.sessionStorage.getItem(key);
      if (!raw) {
        return undefined;
      }
      const entry = JSON.parse(raw) as ICacheEntry;
      if (Date.now() - entry.savedAt > CACHE_MINUTES * 60 * 1000) {
        window.sessionStorage.removeItem(key);
        return undefined;
      }
      return entry.data;
    } catch {
      return undefined;
    }
  }

  private _writeCache(key: string, data: IMenuplanResponse): void {
    try {
      const entry: ICacheEntry = { savedAt: Date.now(), data };
      window.sessionStorage.setItem(key, JSON.stringify(entry));
    } catch {
      // Speicher voll oder nicht verfügbar – ohne Cache weiterarbeiten
    }
  }
}
