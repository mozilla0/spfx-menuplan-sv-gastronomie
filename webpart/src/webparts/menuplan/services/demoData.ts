import { IMenuDay, IMenuItem, IMenuplanResponse, IMenuWeek } from '../models/IMenuplan';
import { addDays, getIsoWeek, startOfIsoWeek, toIsoDate } from './dateUtils';

/**
 * Beispieldaten für den Demo-Modus. Erzeugt immer die aktuelle und die nächste
 * Woche, damit das Webpart ohne Proxy sofort etwas anzeigt.
 */

const DISHES: IMenuItem[][] = [
  [
    { name: 'Rindsgeschnetzeltes Stroganoff', description: 'Butternudeln, Rüeblisalat', prices: [], tags: ['Fleisch'] },
    { name: 'Gemüse-Curry mit Kichererbsen', description: 'Basmatireis, Koriander', prices: [], tags: ['Vegan'] },
    { name: 'Salatbuffet', description: 'Nach Gewicht, pro 100 g', prices: [], tags: ['Vegetarisch'] }
  ],
  [
    { name: 'Pouletbrust an Zitronen-Thymian-Sauce', description: 'Rosmarinkartoffeln, Broccoli', prices: [], tags: ['Fleisch'] },
    { name: 'Älplermagronen', description: 'Apfelmus, Röstzwiebeln', prices: [], tags: ['Vegetarisch'] },
    { name: 'Tagessuppe', description: 'Kürbiscremesuppe mit Kernen', prices: [], tags: ['Vegetarisch'] }
  ],
  [
    { name: 'Fischknusperli', description: 'Tartarsauce, Salzkartoffeln, Blattspinat', prices: [], tags: ['Fisch'] },
    { name: 'Risotto mit Steinpilzen', description: 'Parmesan, Rucola', prices: [], tags: ['Vegetarisch'] },
    { name: 'Wok-Gemüse mit Tofu', description: 'Mie-Nudeln, Sesam', prices: [], tags: ['Vegan'] }
  ],
  [
    { name: 'Chäsbrätel mit Rösti', description: 'Spiegelei, Gurkensalat', prices: [], tags: ['Fleisch'] },
    { name: 'Spinat-Ricotta-Cannelloni', description: 'Tomatensauce, Saisonsalat', prices: [], tags: ['Vegetarisch'] },
    { name: 'Tagessuppe', description: 'Gerstensuppe', prices: [], tags: ['Fleisch'] }
  ],
  [
    { name: 'Hacktätschli an Rahmsauce', description: 'Kartoffelstock, Erbsli und Rüebli', prices: [], tags: ['Fleisch'] },
    { name: 'Pizza Margherita', description: 'Mit Büffelmozzarella', prices: [], tags: ['Vegetarisch'] },
    { name: 'Falafel-Bowl', description: 'Hummus, Bulgur, Gurke, Minze', prices: [], tags: ['Vegan'] }
  ]
];

const PRICES = [
  [{ label: 'Intern', amount: 9.5, currency: 'CHF' }, { label: 'Extern', amount: 13.5, currency: 'CHF' }],
  [{ label: 'Intern', amount: 8.5, currency: 'CHF' }, { label: 'Extern', amount: 12.0, currency: 'CHF' }],
  [{ amount: 2.6, currency: 'CHF' }]
];

function buildWeek(monday: Date, offset: number): IMenuWeek {
  const days: IMenuDay[] = [];
  for (let i = 0; i < 5; i++) {
    const dishes = DISHES[(i + offset) % DISHES.length];
    days.push({
      date: toIsoDate(addDays(monday, i)),
      categories: [
        {
          name: 'Mittagsmenü',
          items: dishes.map((dish, index) => ({ ...dish, prices: PRICES[index] }))
        }
      ]
    });
  }
  const { year, week } = getIsoWeek(monday);
  return { year, week, startDate: toIsoDate(monday), days };
}

export function getDemoMenuplan(storeName: string, menuName: string): IMenuplanResponse {
  const monday = startOfIsoWeek(new Date());
  return {
    storeName,
    menuName,
    generatedAt: new Date().toISOString(),
    weeks: [buildWeek(monday, 0), buildWeek(addDays(monday, 7), 2)]
  };
}
