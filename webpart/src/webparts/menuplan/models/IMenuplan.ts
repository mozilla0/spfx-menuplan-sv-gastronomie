/**
 * Normalisiertes Datenformat, das der Proxy (Azure Function) liefert.
 * Muss mit proxy/src/lib/types.ts übereinstimmen.
 */

export interface IMenuPrice {
  /** z. B. "Intern", "Extern" – kann fehlen */
  label?: string;
  /** Betrag in Franken, z. B. 12.5 */
  amount: number;
  /** ISO-Währung, z. B. "CHF" */
  currency: string;
}

export interface IMenuItem {
  name: string;
  description?: string;
  prices: IMenuPrice[];
  tags: string[];
}

export interface IMenuCategory {
  name: string;
  items: IMenuItem[];
}

export interface IMenuDay {
  /** ISO-Datum YYYY-MM-DD */
  date: string;
  categories: IMenuCategory[];
}

export interface IMenuWeek {
  year: number;
  week: number;
  /** Montag der Woche, ISO-Datum YYYY-MM-DD */
  startDate: string;
  days: IMenuDay[];
}

export interface IMenuplanResponse {
  storeName: string;
  menuName: string;
  generatedAt: string;
  weeks: IMenuWeek[];
}
