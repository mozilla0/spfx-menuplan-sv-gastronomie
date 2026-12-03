import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FirestoreClient } from '../src/lib/firestore';
import { MenuplanService, NotFoundError } from '../src/lib/menuplanService';
import { QnipsSession } from '../src/lib/qnipsSession';
import { addDays, isoWeek, mondayOf, todayInZurich } from '../src/lib/dates';
import { Doc } from '../src/lib/types';

/** Firestore-Attrappe: Pfad → Dokument(e), ohne Netzwerk. */
class FakeFirestore {
  constructor(
    private readonly collections: Record<string, Doc[]>,
    private readonly documents: Record<string, Doc>
  ) {}
  async listDocuments(path: string): Promise<Doc[]> {
    return this.collections[path] || [];
  }
  async getDocument(path: string): Promise<Doc | undefined> {
    return this.documents[path];
  }
}

const fakeSession = { getEnvironment: async () => 'live', getIdToken: async () => 'token' } as unknown as QnipsSession;

const thisMonday = mondayOf(todayInZurich());
const nextMonday = addDays(thisMonday, 7);
const w1 = isoWeek(thisMonday);
const w2 = isoWeek(nextMonday);

function build(): MenuplanService {
  const fake = new FakeFirestore(
    {
      'live/de-CH/StoreMetas': [
        {
          Stores: [
            { StoreId: 1, LoyaltyProgramName: 'KVSE, Le KLU, Emmenbrücke', Menus: [{ Id: 77, Name: 'Mittagsmenü' }, { Id: 78, Name: 'Cafeteria' }] },
            { StoreId: 2, LoyaltyProgramName: 'Anderes Restaurant', Menus: [{ Id: 90, Name: 'Menü' }] }
          ]
        }
      ],
      // diese Woche: Days-Collection
      [`live/de-CH/Menus/77/Years/${w1.year}/Weeks/${w1.week}/Days`]: [
        { Date: thisMonday, Categories: [{ Name: 'Menü 1', Products: [{ Name: 'Pasta' }] }] }
      ]
    },
    {
      // nächste Woche: Days-Array im Wochendokument
      [`live/de-CH/Menus/77/Years/${w2.year}/Weeks/${w2.week}`]: {
        Days: [{ WeekDay: 2, Categories: [{ Name: 'Menü 1', Products: [{ Name: 'Risotto' }] }] }]
      }
    }
  );
  return new MenuplanService(fakeSession, fake as unknown as FirestoreClient);
}

test('Restaurant und Menükarte werden über den Namen gefunden (Gross-/Kleinschreibung egal)', async () => {
  const resolved = await build().resolveMenu('kvse, le klu,  emmenbrücke', 'mittagsmenü', 'de-CH');
  assert.deepEqual(resolved, { storeName: 'KVSE, Le KLU, Emmenbrücke', menuName: 'Mittagsmenü', menuId: '77' });
});

test('Unbekanntes Restaurant liefert NotFoundError mit verfügbaren Namen', async () => {
  await assert.rejects(build().resolveMenu('Gibt es nicht', 'Mittagsmenü', 'de-CH'), (error: unknown) => {
    assert.ok(error instanceof NotFoundError);
    assert.deepEqual((error as NotFoundError).details, {
      availableStores: ['Anderes Restaurant', 'KVSE, Le KLU, Emmenbrücke']
    });
    return true;
  });
});

test('Diese und nächste Woche werden geladen (beide Speicherformen)', async () => {
  const result = await build().getMenuplan({
    storeName: 'KVSE, Le KLU, Emmenbrücke',
    menuName: 'Mittagsmenü',
    language: 'de-CH',
    weeks: 2
  });
  assert.equal(result.weeks.length, 2);
  assert.equal(result.weeks[0].week, w1.week);
  assert.equal(result.weeks[0].days[0].date, thisMonday);
  assert.equal(result.weeks[0].days[0].categories[0].items[0].name, 'Pasta');
  assert.equal(result.weeks[1].week, w2.week);
  assert.equal(result.weeks[1].days[0].date, addDays(nextMonday, 1)); // WeekDay 2 = Dienstag
  assert.equal(result.weeks[1].days[0].categories[0].items[0].name, 'Risotto');
});
