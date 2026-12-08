// Builds www/data/*.js from npm packages: world-countries, world-atlas, flag-icons.
// Run: npm run data
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const www = path.join(root, 'www');
const all = require('world-countries');
const topo = JSON.parse(fs.readFileSync(require.resolve('world-atlas/countries-50m.json'), 'utf8'));

const EXTRA = ['XK', 'PS', 'TW'];
const list = all.filter(c => c.independent || c.unMember || EXTRA.includes(c.cca2));

// Hand-fixes for names / capitals that read better in a quiz.
const NAME = {
  CD: 'DR Congo', CG: 'Congo', CZ: 'Czechia', MK: 'North Macedonia', VA: 'Vatican City',
  FM: 'Micronesia', KN: 'St Kitts & Nevis', LC: 'St Lucia', VC: 'St Vincent & Grenadines',
  ST: 'São Tomé & Príncipe', AG: 'Antigua & Barbuda', TT: 'Trinidad & Tobago', BA: 'Bosnia & Herzegovina',
  CI: 'Ivory Coast', TL: 'Timor-Leste', SZ: 'Eswatini', GB: 'United Kingdom', US: 'United States',
};
const CAP = { LK: 'Sri Jayawardenepura Kotte', ZA: 'Pretoria', BO: 'Sucre', PS: 'Ramallah', IL: 'Jerusalem', NR: 'Yaren', CH: 'Bern' };

// Region groups. Codes may appear in several groups.
const sub = s => list.filter(c => c.subregion === s).map(c => c.cca2);
const reg = r => list.filter(c => c.region === r).map(c => c.cca2);
const groups = [
  { id: 'world', name: 'World', codes: list.map(c => c.cca2) },

  { id: 'europe', name: 'Europe', codes: reg('Europe'), fit: [-25, 34, 45, 71] },
  { id: 'eu-north', parent: 'europe', name: 'Northern', codes: ['DK', 'FI', 'IS', 'NO', 'SE', 'EE', 'LV', 'LT', 'GB', 'IE'] },
  { id: 'nordics', parent: 'europe', name: 'Nordics', codes: ['DK', 'FI', 'IS', 'NO', 'SE'], fit: [-25, 54, 32, 71.5] },
  { id: 'baltics', parent: 'europe', name: 'Baltics', codes: ['EE', 'LV', 'LT'] },
  { id: 'british', parent: 'europe', name: 'British Isles', codes: ['GB', 'IE'] },
  { id: 'eu-west', parent: 'europe', name: 'Western', codes: sub('Western Europe') },
  { id: 'benelux', parent: 'europe', name: 'Benelux', codes: ['BE', 'NL', 'LU'] },
  { id: 'eu-central', parent: 'europe', name: 'Central', codes: [...sub('Central Europe'), 'DE', 'CH', 'LI'] },
  { id: 'eu-south', parent: 'europe', name: 'Southern', codes: sub('Southern Europe') },
  { id: 'balkans', parent: 'europe', name: 'Balkans', codes: [...sub('Southeast Europe'), 'GR', 'SI'] },
  { id: 'eu-east', parent: 'europe', name: 'Eastern', codes: [...sub('Eastern Europe')], fit: [20, 43, 60, 62] },

  { id: 'asia', name: 'Asia', codes: reg('Asia') },
  { id: 'middle-east', parent: 'asia', name: 'Middle East', codes: ['AE', 'BH', 'IQ', 'IL', 'JO', 'KW', 'LB', 'OM', 'PS', 'QA', 'SA', 'SY', 'TR', 'YE', 'IR', 'CY', 'EG'] },
  { id: 'caucasus', parent: 'asia', name: 'Caucasus', codes: ['AM', 'AZ', 'GE'] },
  { id: 'central-asia', parent: 'asia', name: 'Central Asia', codes: sub('Central Asia') },
  { id: 'south-asia', parent: 'asia', name: 'South Asia', codes: sub('Southern Asia') },
  { id: 'east-asia', parent: 'asia', name: 'East Asia', codes: sub('Eastern Asia') },
  { id: 'se-asia', parent: 'asia', name: 'Southeast Asia', codes: sub('South-Eastern Asia') },

  { id: 'africa', name: 'Africa', codes: reg('Africa') },
  { id: 'af-north', parent: 'africa', name: 'North', codes: sub('Northern Africa') },
  { id: 'af-west', parent: 'africa', name: 'West', codes: sub('Western Africa') },
  { id: 'af-central', parent: 'africa', name: 'Central', codes: sub('Middle Africa') },
  { id: 'af-east', parent: 'africa', name: 'East', codes: sub('Eastern Africa') },
  { id: 'af-south', parent: 'africa', name: 'Southern', codes: sub('Southern Africa') },

  { id: 'americas', name: 'Americas', codes: reg('Americas') },
  { id: 'n-america', parent: 'americas', name: 'North', codes: sub('North America'), fit: [-170, 14, -50, 72] },
  { id: 'c-america', parent: 'americas', name: 'Central', codes: sub('Central America') },
  { id: 'caribbean', parent: 'americas', name: 'Caribbean', codes: sub('Caribbean') },
  { id: 's-america', parent: 'americas', name: 'South', codes: sub('South America') },

  { id: 'oceania', name: 'Oceania', codes: reg('Oceania') },
  { id: 'anz', parent: 'oceania', name: 'Aus & NZ', codes: sub('Australia and New Zealand') },
  { id: 'pacific', parent: 'oceania', name: 'Pacific Islands', codes: [...sub('Melanesia'), ...sub('Micronesia'), ...sub('Polynesia')] },
];

// Map atlas geometries to cca2 (or '' for context-only shapes).
const byNum = Object.fromEntries(list.map(c => [c.ccn3, c.cca2]));
const byAtlasName = { Kosovo: 'XK', Somaliland: 'SO', 'N. Cyprus': 'CY' };
const haveGeom = new Set();
for (const g of topo.objects.countries.geometries) {
  const cc = byNum[g.id] || byAtlasName[g.properties?.name] || '';
  g.id = cc;
  g.properties = cc ? {} : { n: g.properties?.name };
  if (cc) haveGeom.add(cc);
}

const c3 = Object.fromEntries(list.map(c => [c.cca3, c.cca2]));
const countries = list.map(c => ({
  nb: (c.borders || []).map(x => c3[x]).filter(Boolean),
  c: c.cca2,
  c3: c.cca3, // typed answers accept ISO alpha-3 (AUS, DEU…)
  n: NAME[c.cca2] || c.name.common,
  cap: CAP[c.cca2] || c.capital?.[0] || '',
  ll: c.latlng, // [lat, lng]
  a: Math.round(c.area),
  alt: [c.name.official, ...(c.altSpellings || [])].filter(s => s && s.length > 3).slice(0, 6),
  g: haveGeom.has(c.cca2) ? 1 : 0,
})).sort((x, y) => x.n.localeCompare(y.n));

fs.mkdirSync(path.join(www, 'data'), { recursive: true });
fs.writeFileSync(path.join(www, 'data', 'countries.js'),
  'window.COUNTRIES=' + JSON.stringify(countries) + ';\nwindow.GROUPS=' + JSON.stringify(groups) + ';\n');
fs.writeFileSync(path.join(www, 'data', 'world.js'), 'window.WORLD=' + JSON.stringify(topo) + ';\n');

// Flags
const flagDir = path.join(www, 'flags');
fs.mkdirSync(flagDir, { recursive: true });
const flagSrc = path.join(path.join(root, 'node_modules', 'flag-icons'), 'flags', '4x3');
let missing = [];
for (const c of countries) {
  const f = path.join(flagSrc, c.c.toLowerCase() + '.svg');
  if (fs.existsSync(f)) fs.copyFileSync(f, path.join(flagDir, c.c.toLowerCase() + '.svg'));
  else missing.push(c.c);
}

// Vendor libs
const vend = path.join(www, 'vendor');
fs.mkdirSync(vend, { recursive: true });
fs.copyFileSync(path.join(path.join(root, 'node_modules', 'd3'), 'dist', 'd3.min.js'), path.join(vend, 'd3.min.js'));
fs.copyFileSync(path.join(path.join(root, 'node_modules', 'topojson-client'), 'dist', 'topojson-client.min.js'), path.join(vend, 'topojson-client.min.js'));

console.log(`${countries.length} countries, ${groups.length} groups, no geometry: ${countries.filter(c => !c.g).map(c => c.c)}, missing flags: ${missing}`);
