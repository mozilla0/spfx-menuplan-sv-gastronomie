/**
 * Normalisiertes Antwortformat für das SPFx-Webpart.
 * Muss mit webpart/src/webparts/menuplan/models/IMenuplan.ts übereinstimmen.
 */

export interface MenuPrice {
  label?: string;
  amount: number;
  currency: string;
}

export interface MenuItem {
  name: string;
  description?: string;
  prices: MenuPrice[];
  tags: string[];
}

export interface MenuCategory {
  name: string;
  items: MenuItem[];
}

export interface MenuDay {
  /** YYYY-MM-DD (Europe/Zurich) */
  date: string;
  categories: MenuCategory[];
}

export interface MenuWeek {
  year: number;
  week: number;
  /** Montag, YYYY-MM-DD */
  startDate: string;
  days: MenuDay[];
}

export interface MenuplanResponse {
  storeName: string;
  menuName: string;
  generatedAt: string;
  weeks: MenuWeek[];
}

/** Lose typisiertes Firestore-Dokument (nach dem Dekodieren). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Doc = Record<string, any>;
