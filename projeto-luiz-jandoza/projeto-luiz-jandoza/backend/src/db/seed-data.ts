import type Database from 'better-sqlite3';

const EVENTS = [
  {
    id: 'evt_lollapalooza',
    slug: 'lollapalooza-brasil-2027',
    title: 'Lollapalooza Brasil',
    description:
      'Três dias de festival com palcos simultâneos, nomes internacionais e a cena independente brasileira no autódromo.',
    category: 'Música',
    venue: 'Autódromo de Interlagos',
    city: 'São Paulo, SP',
    starts_at: '2027-03-26T12:00:00-03:00',
    price_cents: 89000,
    capacity: 500,
    accent: '#f97316',
  },
  {
    id: 'evt_the_town',
    slug: 'the-town-2027',
    title: 'The Town',
    description:
      'O festival que transforma Interlagos numa cidade da música, com shows de pop, rap, rock e eletrônica.',
    category: 'Música',
    venue: 'Autódromo de Interlagos',
    city: 'São Paulo, SP',
    starts_at: '2027-09-04T13:00:00-03:00',
    price_cents: 81500,
    capacity: 400,
    accent: '#db2777',
  },
  {
    id: 'evt_parintins',
    slug: 'festival-de-parintins-2027',
    title: 'Festival de Parintins',
    description: 'A disputa entre Garantido e Caprichoso no Bumbódromo, com alegorias gigantes, toadas e muita cor.',
    category: 'Cultura',
    venue: 'Bumbódromo',
    city: 'Parintins, AM',
    starts_at: '2027-06-25T20:00:00-04:00',
    price_cents: 25000,
    capacity: 300,
    accent: '#dc2626',
  },
  {
    id: 'evt_cinema_gramado',
    slug: 'festival-de-cinema-de-gramado-2027',
    title: 'Festival de Cinema de Gramado',
    description:
      'Mostras competitivas de longas e curtas brasileiros e latinos, com sessões noturnas no Palácio dos Festivais.',
    category: 'Cinema',
    venue: 'Palácio dos Festivais',
    city: 'Gramado, RS',
    starts_at: '2027-08-13T19:30:00-03:00',
    price_cents: 9900,
    capacity: 300,
    accent: '#2563eb',
  },
  {
    id: 'evt_oktoberfest',
    slug: 'oktoberfest-blumenau-2027',
    title: 'Oktoberfest Blumenau',
    description: 'Música típica, desfiles, chope artesanal e culinária alemã na maior festa germânica das Américas.',
    category: 'Gastronomia',
    venue: 'Parque Vila Germânica',
    city: 'Blumenau, SC',
    starts_at: '2027-10-08T18:00:00-03:00',
    price_cents: 5500,
    capacity: 800,
    accent: '#ca8a04',
  },
  {
    id: 'evt_tomorrowland',
    slug: 'tomorrowland-brasil-2027',
    title: 'Tomorrowland Brasil',
    description: 'Palcos cenográficos e os principais DJs da música eletrônica num fim de semana no interior paulista.',
    category: 'Eletrônica',
    venue: 'Parque Maeda',
    city: 'Itu, SP',
    starts_at: '2027-10-15T14:00:00-03:00',
    price_cents: 120000,
    capacity: 500,
    accent: '#7c3aed',
  },
];

export function seedEvents(db: Database.Database) {
  const { total } = db.prepare('SELECT COUNT(*) AS total FROM events').get() as { total: number };
  if (total > 0) return;

  const insert = db.prepare(`
    INSERT INTO events (id, slug, title, description, category, venue, city, starts_at, price_cents, capacity, accent)
    VALUES (@id, @slug, @title, @description, @category, @venue, @city, @starts_at, @price_cents, @capacity, @accent)
  `);
  db.transaction(() => EVENTS.forEach((e) => insert.run(e)))();
}
