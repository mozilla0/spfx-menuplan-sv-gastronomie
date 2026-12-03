import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeFields } from '../src/lib/firestore';
import { dayDate, normalizeDays, normalizePrice } from '../src/lib/normalize';
import { addDays, isoWeek, mondayOf, toZurichDate } from '../src/lib/dates';

test('Firestore-REST-Werte werden dekodiert', () => {
  const doc = decodeFields({
    Name: { stringValue: 'Le KLU' },
    Id: { integerValue: '1234' },
    Open: { booleanValue: true },
    Date: { timestampValue: '2026-11-30T23:00:00Z' },
    Menus: {
      arrayValue: {
        values: [{ mapValue: { fields: { Id: { integerValue: '42' }, Name: { stringValue: 'Mittagsmenü' } } } }]
      }
    },
    Empty: { arrayValue: {} },
    Nothing: { nullValue: null }
  });
  assert.equal(doc.Name, 'Le KLU');
  assert.equal(doc.Id, 1234);
  assert.equal(doc.Open, true);
  assert.equal(doc.Date, '2026-11-30T23:00:00Z');
  assert.deepEqual(doc.Menus, [{ Id: 42, Name: 'Mittagsmenü' }]);
  assert.deepEqual(doc.Empty, []);
  assert.equal(doc.Nothing, null);
});

test('Datumsfunktionen (ISO-Woche, Zürich-Zeit)', () => {
  assert.deepEqual(isoWeek('2026-12-03'), { year: 2026, week: 49 });
  assert.deepEqual(isoWeek('2027-01-01'), { year: 2026, week: 53 });
  assert.equal(mondayOf('2026-12-03'), '2026-11-30');
  assert.equal(addDays('2026-12-28', 7), '2027-01-04');
  // Mitternacht in Zürich = 23:00 UTC im Winter
  assert.equal(toZurichDate(new Date('2026-11-30T23:00:00Z')), '2026-12-01');
});

test('Tagesdatum: Timestamp, Datumsstring und WeekDay-Fallback', () => {
  assert.equal(dayDate({ Date: '2026-11-30T23:00:00Z' }, '2026-11-30'), '2026-12-01');
  assert.equal(dayDate({ Date: '2026-12-02' }, '2026-11-30'), '2026-12-02');
  assert.equal(dayDate({ WeekDay: 1 }, '2026-11-30'), '2026-11-30'); // Montag
  assert.equal(dayDate({ WeekDay: 5 }, '2026-11-30'), '2026-12-04'); // Freitag
  assert.equal(dayDate({}, '2026-11-30'), undefined);
});

test('Preise: Rappen in Franken, Label/Tag, leere Preise ignorieren', () => {
  assert.deepEqual(normalizePrice({ Label: 'Intern', LocalizablePrice: { Amount: 1250, CurrencyCode: 'CHF' } }), {
    label: 'Intern',
    amount: 12.5,
    currency: 'CHF'
  });
  assert.deepEqual(normalizePrice({ Tag: 'Extern', LocalizablePrice: { Amount: 1590, CurrencyCode: 'CHF' } }), {
    label: 'Extern',
    amount: 15.9,
    currency: 'CHF'
  });
  assert.equal(normalizePrice({ Label: 'Gratis', LocalizablePrice: { Amount: 0, CurrencyCode: 'CHF' } }), undefined);
  assert.equal(normalizePrice({}), undefined);
});

test('Tage mit verschachtelten Kategorien normalisieren', () => {
  const days = normalizeDays(
    [
      {
        Date: '2026-12-01T23:00:00Z',
        WeekDay: 3,
        Categories: [
          {
            Id: 1,
            Name: 'Menü 1',
            Products: [
              {
                Id: 10,
                Name: 'Rindsgeschnetzeltes',
                Teaser: 'Butternudeln, Rüeblisalat',
                Prices: [{ Label: 'Intern', LocalizablePrice: { Amount: 950, CurrencyCode: 'CHF' } }],
                CustomTags: [{ Name: 'Fleisch' }, { Name: 'Fleisch' }, 'Schweiz']
              }
            ],
            Categories: [{ Id: 2, Name: 'Beilagen', Products: [{ Name: 'Salat' }] }]
          },
          { Id: 3, Name: 'Leer', Products: [] }
        ]
      },
      {
        Date: '2026-11-30T23:00:00Z',
        Categories: [{ Name: 'Vegi', Products: [{ Name: 'Älplermagronen', Visible: true }, { Name: 'Versteckt', Visible: false }] }]
      },
      { Date: '2026-12-03T23:00:00Z', Categories: [] }
    ],
    '2026-11-30'
  );

  assert.equal(days.length, 2);
  assert.equal(days[0].date, '2026-12-01');
  assert.deepEqual(days[0].categories, [{ name: 'Vegi', items: [{ name: 'Älplermagronen', description: undefined, prices: [], tags: [] }] }]);
  assert.equal(days[1].date, '2026-12-02');
  assert.deepEqual(
    days[1].categories.map((c) => c.name),
    ['Menü 1', 'Beilagen']
  );
  assert.deepEqual(days[1].categories[0].items[0], {
    name: 'Rindsgeschnetzeltes',
    description: 'Butternudeln, Rüeblisalat',
    prices: [{ label: 'Intern', amount: 9.5, currency: 'CHF' }],
    tags: ['Fleisch', 'Schweiz']
  });
});
