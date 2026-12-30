// Тести розбору графіків: кожен відомий і ймовірний формат має розпізнаватися.
// Запуск: node --test tests/  (у GitHub Actions — на кожен push; деплой з помилкою не пройде перевірку)
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseHoe, hoeDate, parseFact, parseYasno, parseCv } from '../worker/sources.js';

const Y = new Date().getFullYear();
const off = (segs) => segs.filter(s => s[2] === 'off').map(s => [s[0], s[1]]);
const H = (...p) => '<div class="post">' + p.map(x => `<p>${x}</p>`).join('') + '</div>';

test('ХОЕ: новий формат дати 18.11.2026', () => {
  const r = parseHoe(H('За розпорядженням НЕК «Укренерго» 18.11.2026 р. на Хмельниччині будуть застосовані графіки погодинних відключень (ГПВ).', 'Години відсутності електроенергії:', 'Підчерга 1.1 – 06:00-10:00; 14:00-18:00.<br>Підчерга 1.2 – 14:00-18:00.', 'Підчерга 2.1 – 22:00-24:00.'));
  assert.deepEqual(off(r.days['2026-11-18']['1.1']), [[360, 600], [840, 1080]]);
  assert.deepEqual(off(r.days['2026-11-18']['2.1']), [[1320, 1440]]);
  assert.deepEqual(off(r.days['2026-11-18']['3.1']), []); // черги, яких немає в тексті, — без відключень
});
test('ХОЕ: старий формат дати «18 листопада»', () => {
  const r = parseHoe(H('За розпорядженням НЕК «Укренерго» 18 листопада на Хмельниччині будуть застосовані ГПВ.', 'Підчерга 3.2 – 18:00-22:00.'));
  assert.deepEqual(off(r.days[`${Y}-11-18`]['3.2']), [[1080, 1320]]);
});
test('ХОЕ: дата словами з роком, тире різних видів, крапка в часі', () => {
  const r = parseHoe(H('За розпорядженням НЕК «Укренерго» 5 грудня 2026 року застосовуються ГПВ', 'Підчерга 4.1 — 06.00–10.00', 'Підчерга 4.2 − 8:00 — 9:30'));
  assert.deepEqual(off(r.days['2026-12-05']['4.1']), [[360, 600]]);
  assert.deepEqual(off(r.days['2026-12-05']['4.2']), [[480, 570]]);
});
test('ХОЕ: «з … до …», «черга», без слова «Підчерга», 00:00 як кінець доби', () => {
  const r = parseHoe(H('За розпорядженням НЕК «Укренерго» 19.11.26 р. застосовуються ГПВ', 'черга 5.1: з 20:00 до 00:00', '6.2 – 10:00-14:00'));
  assert.deepEqual(off(r.days['2026-11-19']['5.1']), [[1200, 1440]]);
  assert.deepEqual(off(r.days['2026-11-19']['6.2']), [[600, 840]]);
});
test('ХОЕ: кілька черг в одному абзаці', () => {
  const r = parseHoe(H('За розпорядженням НЕК «Укренерго» 20.11.2026 р. застосовуються ГПВ. Підчерга 1.1 – 06:00-10:00. Підчерга 1.2 – 14:00-18:00. Підчерга 2.1 – 22:00-24:00.'));
  assert.deepEqual(off(r.days['2026-11-20']['1.1']), [[360, 600]]);
  assert.deepEqual(off(r.days['2026-11-20']['1.2']), [[840, 1080]]);
  assert.deepEqual(off(r.days['2026-11-20']['2.1']), [[1320, 1440]]);
});
test('ХОЕ: два дні на сторінці, новіший першим', () => {
  const r = parseHoe(H('За розпорядженням НЕК «Укренерго» 18.11.2026 р. ГПВ', 'Підчерга 1.1 – 06:00-10:00.', 'За розпорядженням НЕК «Укренерго» 17.11.2026 р. ГПВ', 'Підчерга 1.1 – 14:00-18:00; 22:00-24:00.'));
  assert.deepEqual(Object.keys(r.days).sort(), ['2026-11-17', '2026-11-18']);
  assert.deepEqual(off(r.days['2026-11-17']['1.1']), [[840, 1080], [1320, 1440]]);
});
test('ХОЕ: графіки не застосовуються', () => {
  const r = parseHoe(H('За розпорядженням НЕК «Укренерго» 21.11.2026 р. графіки погодинних відключень не застосовуватимуться.'));
  assert.deepEqual(off(r.days['2026-11-21']['1.1']), []);
});
test('ХОЕ: незнайомий формат черг — помилка, а не порожній графік', () => {
  assert.throws(() => parseHoe(H('За розпорядженням НЕК «Укренерго» 22.11.2026 р. ГПВ', 'Група А: 06:00-10:00')), /формат змінився|не розпізнано/);
});
test('ХОЕ: дата без року не плутається з часом', () => {
  assert.equal(hoeDate('За розпорядженням 18.11 застосовуються ГПВ', `${Y}-11-10`), `${Y}-11-18`);
  assert.equal(hoeDate('За розпорядженням НЕК 18.11.2026 р.', '2026-11-10'), '2026-11-18');
});
test('ДТЕК fact: yes/no/first/second/maybe', () => {
  const ts = Math.floor(Date.UTC(2026, 10, 17, -2) / 1000); // 00:00 за Києвом
  const hours = Object.fromEntries(Array.from({ length: 24 }, (_, i) => [i + 1, 'yes'])); hours[7] = 'no'; hours[8] = 'first'; hours[9] = 'maybe';
  const r = parseFact({ data: { [ts]: { 'GPV1.1': hours } } });
  const segs = r.days['2026-11-17']['1.1'];
  assert.deepEqual(off(segs), [[360, 450]]);
  assert.ok(segs.some(s => s[2] === 'possible' && s[0] === 480));
});
test('YASNO: слоти, «очікуємо графік» пропускається', () => {
  const r = parseYasno({ '1.1': { today: { date: '2026-11-17T00:00:00+02:00', status: 'ScheduleApplies', slots: [{ start: 0, end: 240, type: 'NotPlanned' }, { start: 240, end: 510, type: 'Definite' }, { start: 510, end: 1440, type: 'NotPlanned' }] }, tomorrow: { date: '2026-11-18T00:00:00+02:00', status: 'WaitingForSchedule', slots: [] } } });
  assert.deepEqual(off(r.days['2026-11-17']['1.1']), [[240, 510]]);
  assert.equal(r.days['2026-11-18'], undefined);
});

const CVH = (date, rows) => `<div id="gsv" highlight="0"><ul><p>${date} </p><li id="grp1" data-id="1">Група<b>1</b></li></ul><div><p><u class="active"><b>22<em>:00</em></b></u></p>` + rows.map((r, i) => `<div id="inf${i + 1}" data-id="${i + 1}">${r.map(c => `<u>${c}</u>`).join('')}</div>`).join('') + '</div></div>';
test('Чернівці: завтра, вся доба, В/З/МЗ', () => {
  const row = Array(48).fill('з'); row[12] = row[13] = 'в'; row[14] = 'мз';
  const r = parseCv(CVH('18.11.2026', [row, Array(48).fill('з')]));
  assert.equal(r.date, '2026-11-18');
  assert.deepEqual(off(r.day['1']), [[360, 420]]);
  assert.ok(r.day['1'].some(s => s[2] === 'possible' && s[0] === 420));
  assert.deepEqual(off(r.day['2']), []);
});
test('Чернівці: сьогодні — лише залишок доби, минуле зі збереженого', () => {
  const prev = { '2026-11-17': { '1': [[0, 120, 'off'], [120, 1440, 'on']] } };
  const r = parseCv(CVH('17.11.2026', [['з', 'з', 'в', 'в']]), prev);
  assert.deepEqual(off(r.day['1']), [[0, 120], [1380, 1440]]);
});
test('Чернівці: незнайома сторінка — помилка', () => {
  assert.throws(() => parseCv('<html>нічого</html>'), /формат змінився/);
});

import { yasnoVariants } from '../worker/index.js';
test('Пошук адреси: російська розкладка й «вул.» не заважають', () => {
  assert.ok(yasnoVariants('Лесы Украинки').includes('Лесі'));
  assert.ok(yasnoVariants('вул Хрещатик 22').includes('Хрещатик'));
  assert.ok(yasnoVariants('Сыкорского').some(v => v.startsWith('Сікор')));
  assert.deepEqual(yasnoVariants('Хр'), []);
});

import { parseSoe } from '../scripts/fetch-schedules.mjs';
test('Суми: черги з браузера, дата з «Оновлено»', () => {
  const now = new Date('2026-11-17T20:00:00Z');
  const L = upd => [{ cherga_n: '1.1', no_data: false, last_update: upd, lst_time_disc: [{ start_time: '08:00', end_time: '12:00' }, { start_time: '22:00', end_time: '00:00' }] }, { cherga_n: '1.2', no_data: false, last_update: upd, lst_time_disc: [] }];
  const r = parseSoe(L('Оновлено: 17.11.2026 01:39'), now);
  assert.deepEqual(off(r['2026-11-17']['1.1']), [[480, 720], [1320, 1440]]);
  assert.deepEqual(off(r['2026-11-17']['1.2']), []);
  assert.ok(parseSoe(L('Оновлено: 16.11.2026 21:10'), now)['2026-11-17'], 'вчора ввечері — графік на сьогодні');
  assert.deepEqual(parseSoe(L('Оновлено: 16.11.2026 09:00'), now), {}, 'старий графік не беремо');
  assert.throws(() => parseSoe([{ foo: 1 }], now), /формат змінився/);
});

import { parseDistrict } from '../scripts/cv-addr.mjs';
test('Чернівці: довідник адрес дільниці', () => {
  const db = parseDistrict('<div><s>м. ВИЖНИЦЯ</s><p>вул. Буковинська</p><b>буд. 12</b><u>1</u></div><div><s>м. ВИЖНИЦЯ</s><p>вул. Буковинська</p><b>буд. 12</b><u>3</u></div><div><p>вул. ГОЛОВНА</p><b>буд. 10</b><u>8</u></div>', 'м. Чернівці');
  assert.deepEqual(db['м. Вижниця']['вул. Буковинська']['12'].q, ['1', '3']);
  assert.equal(db['м. Чернівці']['вул. Головна']['10'].q[0], '8');
});

import { ztHouses } from '../worker/index.js';
test('Житомир: таблиця пошуку черги', () => {
  const td = a => '<tr>' + a.map(x => `<td align="center">${x}</td>`).join('') + ' </tr>';
  const html = '<table><tr><th>РЕМ</th><th>Будинки</th><th>Підчерга</th></tr>' +
    td(['Житомирський', 'місто Житомир', 'вул. Київська', '12-А, 122', 'В цей час не вимикається', 'В цей час не вимикається', 'непобутові (юридичні) споживачі']) +
    td(['Житомирський', 'місто Житомир', 'вул. Київська', '122', '1', '1', 'побутові споживачі']) +
    td(['Житомирський', 'місто Житомир', 'вул. Київська', '14, 16', '1', '2', 'побутові споживачі']) +
    td(['Житомирський', 'місто Житомир', 'вул. Київська', '124, 99', '5', '1', 'непобутові (юридичні) споживачі']) + '</table>';
  const r = ztHouses(html);
  assert.deepEqual(r.map(h => [h.label, h.queues.join()]), [['14', '1.2'], ['16', '1.2'], ['122', '1.1']]);
});

import { choeAddrBlocks } from '../worker/outages.js';
test('Черкаси: адреси подій «По філії»', () => {
  const b = choeAddrBlocks('<strong>м. Черкаси</strong><br>вул. Хрещатик 10, 11, 11/1<br>вул. А. Терещенка 24, 25<br><strong>с. Богуславець</strong><br>вул. В. Симоненка 1, 3');
  assert.deepEqual(b.map(x => [x.place, x.street, x.houses]), [['м. Черкаси', 'вул. Хрещатик', '10, 11, 11/1'], ['м. Черкаси', 'вул. А. Терещенка', '24, 25'], ['с. Богуславець', 'вул. В. Симоненка', '1, 3']]);
});

import { cvRows } from '../worker/outages.js';
test('Чернівці: рядки аварійних/планових відключень', () => {
  const r = cvRows('<tbody><tr><td>2026-11-06 11:51:54</td><td>Чернівецький</td><td>м. <b>Чернівці</b></td><td><b>вул</b>. ГАЙСИНСЬКА,<br><span>буд. 5, буд. 15, буд. 9А</span></td><td>2026-11-19 09:00:00</td><td>2026-11-19 20:00:00</td></tr></tbody>');
  assert.deepEqual(r[0], { place: 'м. Чернівці', street: 'вул. ГАЙСИНСЬКА', houses: '5, 15, 9А', start: '2026-11-19T09:00', end: '2026-11-19T20:00' });
});

import { poeQueue, poeItems } from '../worker/outages.js';
test('Полтава: черга й відключення будинку', () => {
  const info = { fn_accident_message: 'зареєстрована перерва в електропостачанні внаслідок застосування графіку погодинних відключень (ГПВ)  17.11.2026 р. з 23 годин(и)', message_type: 4, accident_str: '17.11.2026 23:30', gav_message: '…', gp_qnum_1: '1', gp_qnum_2: '2', planned_message: null };
  assert.equal(poeQueue(info), '1.2');
  assert.deepEqual(poeItems(info).map(i => [i.kind, i.reason, i.start]), [['planned', 'Графік погодинних відключень', '2026-11-17T23:30']]);
  assert.deepEqual(poeItems({ message_type: 0, fn_accident_message: 'декілька підключень', gp_qnum_1: '', gp_qnum_2: '' }), []);
});

import { hoeEventRows, hoeQueueFrom } from '../worker/outages.js';
test('Хмельницький: черга будинку з подій «Відключення за адресою»', () => {
  const html = '<table><tbody><tr> <td>Графік погодинних відключень</td> <td>Аварійне</td> <td class="text-center">6.1, 6.1</td> <td class="text-center">0, 3</td> <td class="text-right">20.11.2026 15:00</td> <td class="text-right">20.11.2026 17:14</td> </tr><tr> <td>Графік погодинних відключень</td> <td>Аварійне</td> <td class="text-center">6.2</td> <td class="text-center">-</td> <td class="text-right">20.11.2026 09:34</td> <td class="text-right">20.11.2026 11:30</td> </tr><tr> <td>Графік погодинних відключень</td> <td>Аварійне</td> <td class="text-center">6.1</td> <td class="text-center">3</td> <td class="text-right">20.11.2026 09:20</td> <td class="text-right">20.11.2026 11:20</td> </tr></tbody></table>';
  const rows = hoeEventRows(html);
  assert.equal(rows.length, 3); assert.equal(rows[0].start, '2026-11-20T15:00');
  assert.deepEqual(hoeQueueFrom(rows), ['6.1', '6.2']);
});

// ---------- Тривоги ----------
import { parseUkraineAlarm, parseDimapTargets, parseNeptun, combine, cityStatus as alertCity, kindOf } from '../worker/alerts.js';
test('тривоги: ukrainealarm — райони, області, громади, рівні', () => {
  const r = parseUkraineAlarm({ alerts: [
    { regionName: 'Бучанський район', regionType: 'District', activeAlerts: [{ lastUpdate: '2026-11-22T13:41:00Z', activeAlertLevels: [{ alertLevel: 'yellow' }] }] },
    { regionName: 'Харківська область', regionType: 'State', activeAlerts: [{ lastUpdate: '2026-11-22T10:00:00Z' }] },
    { regionName: 'Ірпінська територіальна громада', regionType: 'Community', activeAlerts: [{ lastUpdate: '2026-11-22T10:00:00Z' }] },
    { regionName: 'Львівський район', regionType: 'District', activeAlerts: [] }] });
  assert.equal(r.raions['Бучанський район'][0], 2);
  assert.equal(r.oblasts['Харківська область'][0], 3);
  assert.equal(r.hromadas['ірпінська'][0], 3);
  assert.equal(r.raions['Львівський район'], undefined);
});
test('тривоги: класи цілей як у віджеті', () => {
  assert.equal(kindOf('geran2_shahed136'), 'shahed'); assert.equal(kindOf('x101'), 'cruise'); assert.equal(kindOf('iskanderm'), 'ballistic');
  assert.equal(kindOf('geran3'), 'jetShahed'); assert.equal(kindOf('kab_ympk'), 'kab'); assert.equal(kindOf('lancet3'), 'recon');
});
test('тривоги: цілі — dimap еталон, інші лише уточнюють; без dimap — лише підтверджені обома', () => {
  const now = Date.now(), iso = new Date(now).toISOString();
  const dm = parseDimapTargets({ targets: [{ id: 'a', type: 'x101', lat: 48.5, lng: 35.9, lastSeen: iso, _turn: 2, count: 3 }, { id: 'old', lat: 49, lng: 30, lastSeen: new Date(now - 6 * 60000).toISOString() }] });
  const ua = { raions: { 'Павлоградський район': [3, 1] }, oblasts: {}, cities: {}, targets: [{ id: 'ua-1', k: 'cruise', la: 48.52, lo: 35.92, b: 20, ts: now, src: ['ukrainealarm'] }, { id: 'ua-2', k: 'shahed', la: 46, lo: 31, b: 0, ts: now, src: ['ukrainealarm'] }] };
  const np = parseNeptun({ threats: [{ id: 1, status: 'active', lat: 46.01, lon: 31.01, title: 'Шахед-136', updatedAt: iso }] });
  const s = combine({ ua, dmT: dm, np });
  assert.equal(s.targets.length, 1); assert.deepEqual(s.targets[0].src, ['dimap', 'ukrainealarm']); assert.equal(s.targets[0].b, 20); assert.equal(s.targets[0].m, 'Х-101'); assert.equal(s.targets[0].c, 3);
  assert.equal(s.raions['Павлоградський район'][0], 3);
  const s2 = combine({ ua, dmT: null, np });
  assert.equal(s2.targets.length, 1); assert.equal(s2.targets[0].id, 'ua-2');
});
test('тривоги: стан міста — жовта = тривога, висока загроза ближче 35 км', () => {
  const now = Date.now();
  const s = { raions: { 'Бучанський район': [2, now - 60000] }, oblasts: {}, cities: {}, targets: [{ k: 'shahed', la: 50.6, lo: 30.2, b: 180, ts: now }] };
  const c = alertCity(s, { k: 'м. Ірпінська', r: 'Бучанський район', o: 'Київська область', la: 50.5124, lo: 30.1238 });
  assert.equal(c.level, 2); assert.ok(c.high);
});
test('Хмельницький: «ДОДАТКОВО» додає години до чинного графіка дня, а не замінює його', () => {
  const html = H('За розпорядженням НЕК «Укренерго» 24.11.2026 р. на Хмельниччині ДОДАТКОВО будуть застосовані ГПВ.', 'Підчерга 2.1 – 06:00-08:00.',
    'За розпорядженням НЕК «Укренерго» 24.11.2026 р. на Хмельниччині будуть застосовані ГПВ.', 'Підчерга 1.1 – 10:00-15:00.', 'Підчерга 2.1 – 10:00-14:00.');
  const d = parseHoe(html).days['2026-11-24'];
  assert.deepEqual(d['2.1'], [[0, 360, 'on'], [360, 480, 'off'], [480, 600, 'on'], [600, 840, 'off'], [840, 1440, 'on']]);
  assert.deepEqual(d['1.1'], [[0, 600, 'on'], [600, 900, 'off'], [900, 1440, 'on']]);
  // на сторінці лише «додатково» — основа зі збереженого графіка
  const only = parseHoe(H('За розпорядженням НЕК «Укренерго» 24.11.2026 р. ДОДАТКОВО застосовуються ГПВ.', 'Підчерга 2.1 – 06:00-08:00.'), { '2026-11-24': { '2.1': [[0, 600, 'on'], [600, 840, 'off'], [840, 1440, 'on']] } }).days['2026-11-24'];
  assert.deepEqual(only['2.1'], [[0, 360, 'on'], [360, 480, 'off'], [480, 600, 'on'], [600, 840, 'off'], [840, 1440, 'on']]);
});

test('Одеса: файл збирача outage-data-ua', async () => {
  const { fromAggregator } = await import('../worker/sources.js');
  const j = { lastUpdated: '2026-12-03T10:41:00Z', fact: { update: '03.12.2026 11:18', data: { 1796248800: { 'GPV1.1': Object.fromEntries(Array.from({ length: 24 }, (_, i) => [i + 1, i === 21 ? 'second' : 'yes'])) } } } };
  const r = fromAggregator(j, 'u', Date.parse('2026-12-03T11:00:00Z'));
  assert.equal(r.source.kind, 'aggregator');
  assert.deepEqual(r.days['2026-12-03']['1.1'], [[0, 1290, 'on'], [1290, 1320, 'off'], [1320, 1440, 'on']]);
  assert.doesNotThrow(() => fromAggregator(j, 'u', Date.parse('2026-12-03T20:00:00Z'))); // є графік на сьогодні
  assert.throws(() => fromAggregator(j, 'u', Date.parse('2026-12-04T20:00:00Z')));
});

test('Хмельницька: «Аварійні» на старті ГПВ — це графік, а не аварія', async () => {
  const { demoteScheduled } = await import('../worker/outages.js');
  const sched = { days: { '2026-12-14': { '4.1': [[0, 1080, 'on'], [1080, 1260, 'off'], [1260, 1440, 'on']] } } };
  const r = demoteScheduled([
    { kind: 'emergency', start: '2026-12-14T18:03', end: '2026-12-15T00:03', queue: '4.1' },
    { kind: 'emergency', start: '2026-12-14T14:00', end: '2026-12-14T18:00', queue: '4.1' },
    { kind: 'emergency', start: '2026-12-14T19:10', end: '2026-12-15T01:10', queue: '4.1' },
    { kind: 'emergency', start: '2026-12-14T18:05', end: '2026-12-15T00:05' },
  ], sched, ['4.1']);
  assert.deepEqual(r.map(x => x.kind), ['schedule', 'emergency', 'schedule', 'schedule']);
});
