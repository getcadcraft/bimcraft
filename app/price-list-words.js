/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — data: heading words and unit words of price lists in the languages of the lang files; add a language by adding words here, no code changes. */
/**
 * price-list-words.js — the words the column guess of price-list.js looks for. Every word is lower case without accents or punctuation (price-list.js `fold`).
 * A heading matches a role when its folded text equals a word or contains it as a whole word. Units: the folded spelling → one of cost5d.js UNITS.
 */
export const HEADINGS = Object.freeze({
  article: ['article', 'art', 'artnr', 'artikelnummer', 'artikelnr', 'item no', 'item number', 'code', 'ref', 'reference', 'sku', 'pos', 'position', 'nr', 'no', 'numero', 'codigo', 'codice', 'articulo', 'artikel', 'referencia', 'referentie'],
  text: ['description', 'text', 'name', 'designation', 'bezeichnung', 'beschreibung', 'langtext', 'kurztext', 'libelle', 'descripcion', 'descrizione', 'omschrijving', 'descricao', 'denominacion', 'concepto', 'nom', 'item'],
  unit: ['unit', 'uom', 'einheit', 'me', 'unite', 'unidad', 'unita', 'eenheid', 'unidade', 'um', 'ud'],
  price: ['price', 'unit price', 'rate', 'cost', 'preis', 'einheitspreis', 'ep', 'prix', 'prix unitaire', 'pu', 'precio', 'precio unitario', 'prezzo', 'prijs', 'eenheidsprijs', 'preco', 'preco unitario', 'betrag'],
  chapter: ['chapter', 'section', 'group', 'category', 'trade', 'kapitel', 'gewerk', 'titel', 'chapitre', 'lot', 'capitulo', 'capitolo', 'hoofdstuk', 'categoria', 'grupo', 'abschnitt', 'rubrique'],
  waste: ['waste', 'allowance', 'verschnitt', 'zuschlag', 'verlust', 'chute', 'perte', 'merma', 'desperdicio', 'sfrido', 'snijverlies', 'afval', 'desperdicio'],
  keywords: ['keywords', 'keyword', 'match', 'material', 'materials', 'schlagworte', 'stichworte', 'mots cles', 'palabras clave', 'parole chiave', 'trefwoorden', 'palavras chave'],
});
export const UNIT_WORDS = Object.freeze({
  m3: ['m3', 'cbm', 'cum', 'mc', 'm3.', 'kubikmeter', 'metre cube', 'metro cubico'],
  m2: ['m2', 'sqm', 'qm', 'mq', 'm2.', 'quadratmeter', 'metre carre', 'metro cuadrado', 'metro quadrato'],
  m: ['m', 'lm', 'lfm', 'ml', 'mtr', 'meter', 'metre', 'metro', 'laufmeter'],
  kg: ['kg', 'kilo', 'kilogramm', 'kilogram'],
  item: ['ea', 'each', 'pc', 'pcs', 'piece', 'pieces', 'st', 'stk', 'stck', 'stuck', 'stuk', 'stuks', 'u', 'ud', 'unit', 'units', 'nr', 'no', 'pz', 'pza', 'un', 'item', 'items', 'pce', 'piece'],
  cy: ['cy', 'yd3', 'cuyd'],
  cf: ['cf', 'ft3', 'cuft'],
  sf: ['sf', 'ft2', 'sqft', 'sqf'],
  lf: ['lf', 'ft', 'lft', 'linft'],
});
