'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const VK = require('../valknut-core.js');

const ROOT = path.resolve(__dirname, '..');

test('1. formatPassivoBR covers required values 300, 986, 1022, 1900, 58000', () => {
  assert.equal(VK.formatPassivoBR(300), 'R$ 300 MM');
  assert.equal(VK.formatPassivoBR(986), 'R$ 986 MM');
  assert.equal(VK.formatPassivoBR(985.6), 'R$ 986 MM');
  assert.equal(VK.formatPassivoBR(1022), 'R$ 1,0 Bi');
  assert.equal(VK.formatPassivoBR(1900), 'R$ 1,9 Bi');
  assert.equal(VK.formatPassivoBR(58000), 'R$ 58,0 Bi');
});

test('1b. formatPassivoBR handles missing, zero, and allowZero', () => {
  assert.equal(VK.formatPassivoBR(null), 'não mapeado');
  assert.equal(VK.formatPassivoBR(undefined), 'não mapeado');
  assert.equal(VK.formatPassivoBR(NaN), 'não mapeado');
  assert.equal(VK.formatPassivoBR(-10), 'não mapeado');
  assert.equal(VK.formatPassivoBR(0), 'não mapeado');
  assert.equal(VK.formatPassivoBR(0, { allowZero: true }), 'R$ 0 MM');
});

test('1c. sanitizeDescricaoPassivo fixes 10x bug without altering unrelated revenue', () => {
  assert.equal(
    VK.sanitizeDescricaoPassivo('Grupo com passivo concursal/financeiro monitorado de R$ 3.000 milhões perante TJSP.', 300),
    'Grupo com passivo concursal/financeiro monitorado de R$ 300 MM perante TJSP.'
  );
  assert.equal(
    VK.sanitizeDescricaoPassivo('Grupo com passivo concursal/financeiro monitorado de R$ 19.000 milhões perante TJSP.', 1900),
    'Grupo com passivo concursal/financeiro monitorado de R$ 1,9 Bi perante TJSP.'
  );
  assert.equal(
    VK.sanitizeDescricaoPassivo('Grupo com passivo concursal/financeiro monitorado de R$ 9.860 milhões perante TJES.', 986),
    'Grupo com passivo concursal/financeiro monitorado de R$ 986 MM perante TJES.'
  );
  // Must NOT alter annual revenue ("faturamento anual")
  const soami = 'faturamento anual na casa de R$ 1 bilhão, em execução de Plano de RJ homologado de R$ 201,2 milhões.';
  assert.equal(VK.sanitizeDescricaoPassivo(soami, 201), soami);
});

test('1d. deals.json has zero remaining 10x description bugs', () => {
  const deals = JSON.parse(fs.readFileSync(path.join(ROOT, 'deals.json'), 'utf8'));
  const offenders = [];
  for (const d of deals) {
    const p = Number(d.passivo_mm || 0);
    if (p <= 0) continue;
    const desc = String(d.descricao_empresa || '');
    const rx = /R\$\s*([\d.,]+)\s*(milh[õo]es|MM|bilh[õo]es|bilh[ãa]o|Bi)\b/gi;
    let m;
    while ((m = rx.exec(desc)) !== null) {
      const n = VK.parsePtBrNumber(m[1]);
      const mm = /^b/i.test(m[2]) ? n * 1000 : n;
      if (Math.abs(mm / p - 10) < 0.15) {
        offenders.push({ id: d.id, empresa: d.empresa, p, found: m[0] });
      }
    }
  }
  assert.deepEqual(offenders, []);
});

test('2. deduplicateDealsToGroups merges Apex, Ruiz, Safras and CNPJ raiz without false positives', () => {
  const sample = [
    { id: 23, empresa: 'Grupo Apex Partners (Apex Participações / Securitizadora)', cnpj: '24.184.238/0001-80', passivo_mm: 985.6, data_evento: '2026-12-18', processo: '5014820-44.2026.8.08.0024' },
    { id: 76, empresa: 'Apex Partners Gestão de Ativos S.A.', cnpj: '17.855.936/0001-05', passivo_mm: 986, data_evento: '2026-09-16', processo: '0021485-19.2026.8.08.0024' },
    { id: 225, empresa: 'Grupo Apex Partners (Apex Partners Gestão de Ativos S.A. / ABM)', cnpj: '17.855.936/0001-05', passivo_mm: 921, data_evento: '2026-12-18', processo: 'Pedido de RJ (Vitória/ES)' },
    { id: 90, empresa: 'Grupo Ruiz Coffees (Ruiz Agropecuária / JRF Holding)', cnpj: '20.142.850/0001-49', passivo_mm: 1600, data_evento: '2026-10-16', processo: '1024518-88.2026.8.26.0576' },
    { id: 252, empresa: 'Grupo Ruiz Coffees (JRF - Ruiz Holding)', cnpj: '33.224.028/0001-61', passivo_mm: 1595, data_evento: '2026-10-08', processo: '4000718-11.2026.8.26.0359' },
    { id: 50, empresa: 'Grupo Safras (Safras Armazéns Gerais & Agropecuária)', cnpj: '07.834.789/0001-00', passivo_mm: 1780, data_evento: '2026-10-08', processo: '1001452-88.2025.8.11.0040' },
    { id: 254, empresa: 'Grupo Safras (Copagri / Safras Agroindústria S.A.)', cnpj: '04.409.153/0001-48', passivo_mm: 1780, data_evento: '2025-05-20', processo: '1007134-62.2025.8.11.0015' },
    // Same passivo + same date, DIFFERENT companies -> MUST NOT MERGE
    { id: 109, empresa: 'Produtores Rurais de Mineiros/GO', cnpj: '51.141.207/0001-17', passivo_mm: 32, data_evento: '2026-10-23', processo: '111' },
    { id: 114, empresa: 'Grupo Araújo', cnpj: '66.321.660/0001-82', passivo_mm: 32, data_evento: '2026-10-23', processo: '222' }
  ];

  const { deals, report } = VK.deduplicateDealsToGroups(sample);
  assert.equal(deals.length, 5); // Apex, Ruiz, Safras, Mineiros/GO, Araújo
  assert.equal(report.length, 3);

  const apex = deals.find(d => d.id === 23);
  assert.ok(apex);
  assert.equal(apex.registros_unidos, 3);
  assert.deepEqual(apex.cnpjs.sort(), ['17.855.936/0001-05', '24.184.238/0001-80']);
  assert.equal(apex.historico_unificacao.length, 3);

  const ruiz = deals.find(d => d.id === 90);
  assert.equal(ruiz.registros_unidos, 2);
  assert.deepEqual(ruiz.cnpjs.sort(), ['20.142.850/0001-49', '33.224.028/0001-61']);

  const safras = deals.find(d => d.id === 50);
  assert.equal(safras.registros_unidos, 2);
  assert.deepEqual(safras.cnpjs.sort(), ['04.409.153/0001-48', '07.834.789/0001-00']);
});

test('3. reconciliation flags creditor sum > passivo and rejects mismatched news', () => {
  const dealOver = {
    id: 121,
    empresa: 'Grupo Bel',
    cnpj: '11.222.333/0001-44',
    passivo_mm: 137,
    credores: 'Banco A R$ 26M, Banco B R$ 21M, Banco C R$ 18M, Outros R$ 93,5M'
  };
  const recOver = VK.computeDealReconciliation(dealOver, []);
  assert.equal(recOver.revisar, true);
  assert.match(recOver.reasons[0], /Soma de credores/);

  const apexPassivoRestatement = {
    id: 23,
    empresa: 'Grupo Apex Partners',
    cnpj: '24.184.238/0001-80',
    passivo_mm: 985.6,
    credores: 'Investidores e credores da Apex e da Rhino Securitizadora (~R$ 110M em operações com Rhino Securitizadora); passivo total informado de R$ 921,2 milhões'
  };
  const recApex = VK.computeDealReconciliation(apexPassivoRestatement, []);
  assert.equal(recApex.revisar, false);

  const pelissari = {
    id: 100,
    empresa: 'Grupo Pelissari (Antonio Vitorio Pelissari, Emerson Pelissari & Associados)',
    cnpj: '12.345.678/0001-90',
    passivo_mm: 45,
    credores: 'Banco do Brasil R$ 20M'
  };
  const wrongNews = {
    id: 412731,
    deal_id: 100,
    empresa_nome: pelissari.empresa, // intentionally poisoned like legacy ingestion
    titulo: 'Diários Associados pedem recuperação judicial com dívida de R$ 313,5 mi',
    resumo: 'Grupo de mídia protocola RJ em MG.'
  };
  assert.equal(VK.validateNewsMatchesDeal(wrongNews, pelissari).valid, false);
  const recNews = VK.computeDealReconciliation(pelissari, [wrongNews]);
  assert.equal(recNews.revisar, true);
  assert.equal(recNews.details.mismatchedNewsCount, 1);

  const vincensi = {
    id: 145,
    empresa: 'Grupo Vincensi (Abilio Vincensi, Edemilson Vincensi)',
    cnpj: '99.888.777/0001-11',
    passivo_mm: 227,
    credores: ''
  };
  const soaresNews = {
    id: 1124,
    deal_id: 145,
    titulo: 'Família Soares entra em recuperação judicial em Luiziânia/SP com dívida de R$ 109 milhões',
    resumo: ''
  };
  assert.equal(VK.validateNewsMatchesDeal(soaresNews, vincensi).valid, false);

  const validNews = {
    id: 500,
    deal_id: 145,
    titulo: 'Justiça do MS defere recuperação judicial do Grupo Vincensi',
    resumo: ''
  };
  assert.equal(VK.validateNewsMatchesDeal(validNews, vincensi).valid, true);
});

test('3b. CNPJ mismatch in news item invalidates link even if name appears', () => {
  const deal = { id: 1, empresa: 'Aeris Energy', cnpj: '12.528.708/0001-07', passivo_mm: 1000 };
  const badCnpj = { titulo: 'Aeris Energy CNPJ 99.999.999/0001-99 emite nota', resumo: '' };
  assert.equal(VK.validateNewsMatchesDeal(badCnpj, deal).valid, false);
  const goodCnpj = { titulo: 'Nota oficial CNPJ 12.528.708/0002-88', resumo: '' };
  assert.equal(VK.validateNewsMatchesDeal(goodCnpj, deal).valid, true);
});

test('4. freshness timestamps and data age formatting', () => {
  assert.equal(VK.formatDateTimeShortBR('27/12/2026 19:11'), '27/12 19:11');
  assert.equal(VK.formatDateTimeShortBR('2026-12-28T21:00:31.645Z'), '28/12 18:00');
  assert.equal(VK.formatDataAgeBR('', '2026-12-28'), 'sem data');
  assert.equal(VK.formatDataAgeBR('2026-12-28', '2026-12-28'), 'hoje');
  assert.equal(VK.formatDataAgeBR('2026-12-27', '2026-12-28'), 'há 1 dia');
  assert.equal(VK.formatDataAgeBR('2026-12-18', '2026-12-28'), 'há 10 dias');
});

test('5. fit normalization 0-10, Gargalo prefix dedup, pluralization, and unmapped placeholders', () => {
  assert.equal(VK.normalizeFitTo10(98), 9.8);
  assert.equal(VK.normalizeFitTo10(87), 8.7);
  assert.equal(VK.normalizeFitTo10(8.4), 8.4);
  assert.equal(VK.normalizeFitTo10(12), 1.2);
  assert.equal(VK.formatFitBR(98), '9,8');
  assert.equal(VK.formatFitBR(8.4), '8,4');

  assert.equal(VK.cleanThesisLabel('Gargalo: Gargalo imediato de liquidez: Caixa zerado', 'gargalo'), 'Caixa zerado');
  assert.equal(VK.cleanThesisLabel('Gargalo: Gargalo: Vencimento de debênture', 'gargalo'), 'Vencimento de debênture');

  assert.equal(VK.formatPluralBR(1, 'UF', 'UFs'), '1 UF');
  assert.equal(VK.formatPluralBR(0, 'UF', 'UFs'), '0 UFs');
  assert.equal(VK.formatPluralBR(21, 'UF', 'UFs'), '21 UFs');

  assert.equal(VK.isMissingPlaceholder('Aguardando nomeação judicial'), true);
  assert.equal(VK.isMissingPlaceholder('XXXXX-15.2026.8.26.0354'), true);
  assert.equal(VK.isMissingPlaceholder('0021485-19.2026.8.08.0024'), false);
  assert.equal(
    VK.formatFieldOrUnmapped('Em apuração', 'DataJud', '28/12 18:00'),
    'não mapeado (fonte: DataJud, cons. 28/12 18:00)'
  );
});
