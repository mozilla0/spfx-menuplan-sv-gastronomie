import { addDays, isoWeek, mondayOf, todayInZurich } from './dates';
import { FirestoreClient } from './firestore';
import { normalizeDays } from './normalize';
import { QnipsSession } from './qnipsSession';
import { Doc, MenuplanResponse, MenuWeek } from './types';

export interface MenuplanRequest {
  storeName: string;
  menuName: string;
  /** Optional: direkt eine MenuCard-ID verwenden (überspringt die Namenssuche) */
  menuId?: string;
  language: string;
  /** Anzahl Wochen ab der aktuellen (1 = nur diese Woche, 2 = diese und nächste) */
  weeks: number;
}

export interface ResolvedMenu {
  storeName: string;
  menuName: string;
  menuId: string;
}

export class NotFoundError extends Error {
  constructor(
    message: string,
    public readonly details?: unknown
  ) {
    super(message);
  }
}

function normalizeName(value: unknown): string {
  return String(value ?? '')
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export class MenuplanService {
  constructor(
    private readonly session: QnipsSession,
    private readonly firestore: FirestoreClient
  ) {}

  /** Sucht Restaurant und Menükarte wie die Website (LoyaltyProgramName + Menü-Name). */
  async resolveMenu(storeName: string, menuName: string, language: string): Promise<ResolvedMenu> {
    const env = await this.session.getEnvironment();
    const metas = await this.firestore.listDocuments(`${env}/${language}/StoreMetas`);
    const stores: Doc[] = metas.flatMap((m) => (Array.isArray(m.Stores) ? m.Stores : []));

    const wantedStore = normalizeName(storeName);
    const store = stores.find(
      (s) => normalizeName(s.LoyaltyProgramName) === wantedStore || normalizeName(s.Name) === wantedStore
    );
    if (!store) {
      throw new NotFoundError(`Restaurant «${storeName}» nicht gefunden`, {
        availableStores: stores.map((s) => s.LoyaltyProgramName || s.Name).filter(Boolean).sort()
      });
    }

    const menus: Doc[] = Array.isArray(store.Menus) ? store.Menus : [];
    const wantedMenu = normalizeName(menuName);
    const menu = menus.find((m) => normalizeName(m.Name) === wantedMenu) || (menus.length === 1 ? menus[0] : undefined);
    if (!menu) {
      throw new NotFoundError(`Menükarte «${menuName}» nicht gefunden`, {
        availableMenus: menus.map((m) => m.Name).filter(Boolean)
      });
    }

    return {
      storeName: String(store.LoyaltyProgramName || store.Name || storeName),
      menuName: String(menu.Name || menuName),
      menuId: String(menu.Id)
    };
  }

  /** Rohdaten einer Woche: Days-Collection, sonst Days-Array im Wochendokument. */
  async loadWeekDocs(menuId: string, year: number, week: number, language: string): Promise<Doc[]> {
    const env = await this.session.getEnvironment();
    const weekPath = `${env}/${language}/Menus/${menuId}/Years/${year}/Weeks/${week}`;
    const dayDocs = await this.firestore.listDocuments(`${weekPath}/Days`);
    if (dayDocs.length > 0) {
      return dayDocs;
    }
    const weekDoc = await this.firestore.getDocument(weekPath);
    return weekDoc && Array.isArray(weekDoc.Days) ? weekDoc.Days : [];
  }

  async getMenuplan(request: MenuplanRequest): Promise<MenuplanResponse> {
    const resolved: ResolvedMenu = request.menuId
      ? { storeName: request.storeName, menuName: request.menuName, menuId: request.menuId }
      : await this.resolveMenu(request.storeName, request.menuName, request.language);

    const thisMonday = mondayOf(todayInZurich());
    const weeks: MenuWeek[] = [];

    for (let i = 0; i < Math.max(1, Math.min(request.weeks, 4)); i++) {
      const monday = addDays(thisMonday, i * 7);
      const { year, week } = isoWeek(monday);
      const docs = await this.loadWeekDocs(resolved.menuId, year, week, request.language);
      weeks.push({ year, week, startDate: monday, days: normalizeDays(docs, monday) });
    }

    return {
      storeName: resolved.storeName,
      menuName: resolved.menuName,
      generatedAt: new Date().toISOString(),
      weeks
    };
  }
}
