import { addDays, toZurichDate } from './dates';
import { Doc, MenuCategory, MenuDay, MenuItem, MenuPrice } from './types';

/**
 * Wandelt die qnips-Firestore-Dokumente in das Webpart-Format um.
 *
 * Abgeleitet aus dem öffentlichen JavaScript von sv-gastronomie.ch:
 *   Day      { Date, WeekDay, Categories[] }
 *   Category { Id, Name, Products[], Categories[] (verschachtelt) }
 *   Product  { Id, Name, Teaser, Prices[], CustomTags[] }
 *   Price    { Label | Tag, LocalizablePrice { Amount (Rappen), CurrencyCode } }
 *
 * Feldnamen werden tolerant gelesen, weil die Struktur nicht offiziell dokumentiert ist.
 */

const ZERO_DECIMAL_CURRENCIES = ['CLP', 'JPY'];

function str(value: unknown): string {
  if (value == null) return '';
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return '';
}

function firstString(obj: Doc | undefined, ...keys: string[]): string {
  if (!obj) return '';
  for (const key of keys) {
    const value = str(obj[key]);
    if (value) return value;
  }
  return '';
}

function asArray(value: unknown): Doc[] {
  return Array.isArray(value) ? (value.filter((v) => v && typeof v === 'object') as Doc[]) : [];
}

export function normalizePrice(price: Doc): MenuPrice | undefined {
  const localizable: Doc | undefined = price.LocalizablePrice || price.Price || price.Amount;
  let amount: number | undefined;
  let currency = 'CHF';

  if (localizable && typeof localizable === 'object') {
    currency = str(localizable.CurrencyCode) || currency;
    const raw = Number(localizable.Amount);
    if (!Number.isNaN(raw)) {
      amount = ZERO_DECIMAL_CURRENCIES.includes(currency) ? raw : raw / 100;
    }
  } else if (typeof price.Price === 'number') {
    amount = price.Price;
    currency = str(price.CurrencyCode) || currency;
  }

  if (amount == null || amount <= 0) {
    return undefined;
  }

  const tag = price.Tag;
  const label = str(price.Label) || (typeof tag === 'object' ? firstString(tag, 'Name', 'Label') : str(tag)) || undefined;
  return { label, amount: Math.round(amount * 100) / 100, currency };
}

export function normalizeTags(tags: unknown): string[] {
  const result: string[] = [];
  for (const tag of Array.isArray(tags) ? tags : []) {
    const name = typeof tag === 'string' ? tag.trim() : firstString(tag as Doc, 'Name', 'TagName', 'Label', 'Title');
    if (name && !result.includes(name)) result.push(name);
  }
  return result;
}

export function normalizeProduct(product: Doc): MenuItem | undefined {
  if (product.Visible === false || product.IsVisible === false) return undefined;
  const name = firstString(product, 'Name', 'Title', 'ProductName');
  if (!name) return undefined;

  const description = firstString(product, 'Teaser', 'Description', 'ShortDescription', 'Subtitle') || undefined;
  const prices = asArray(product.Prices)
    .map(normalizePrice)
    .filter((p): p is MenuPrice => !!p);

  return {
    name,
    description: description && description !== name ? description : undefined,
    prices,
    tags: normalizeTags(product.CustomTags)
  };
}

/** Kategorien rekursiv abflachen (Unterkategorien werden eigene Abschnitte). */
export function normalizeCategories(categories: unknown, parentName: string = ''): MenuCategory[] {
  const result: MenuCategory[] = [];
  for (const category of asArray(categories)) {
    const name = firstString(category, 'Name', 'Title') || parentName;
    const items = asArray(category.Products)
      .map(normalizeProduct)
      .filter((i): i is MenuItem => !!i);
    if (items.length > 0) {
      result.push({ name, items });
    }
    result.push(...normalizeCategories(category.Categories, name));
  }
  return result;
}

/**
 * Datum des Tages bestimmen. Firestore liefert Timestamps in UTC (z. B. 23:00Z
 * für Mitternacht in Zürich), daher in Zürich-Zeit umrechnen. Fallback: WeekDay
 * (.NET DayOfWeek, 0 = Sonntag) relativ zum Montag der Woche.
 */
export function dayDate(day: Doc, monday: string): string | undefined {
  const raw = day.Date ?? day.Day ?? day.DateTime;
  if (typeof raw === 'string' && raw) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) return toZurichDate(parsed);
  }
  if (raw && typeof raw === 'object' && 'seconds' in raw) {
    return toZurichDate(new Date(Number((raw as Doc).seconds) * 1000));
  }
  const weekday = Number(day.WeekDay);
  if (!Number.isNaN(weekday) && day.WeekDay != null) {
    return addDays(monday, (weekday + 6) % 7);
  }
  return undefined;
}

export function normalizeDays(days: Doc[], monday: string): MenuDay[] {
  const byDate = new Map<string, MenuDay>();
  for (const day of days) {
    const date = dayDate(day, monday);
    if (!date) continue;
    const categories = normalizeCategories(day.Categories ?? day.MenuCategories);
    const existing = byDate.get(date);
    if (existing) {
      existing.categories.push(...categories);
    } else {
      byDate.set(date, { date, categories });
    }
  }
  return [...byDate.values()]
    .filter((d) => d.categories.length > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
}
