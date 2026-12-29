/**
 * VALKNUT — Core Pure Utilities (v7.1)
 * Canonical formatting (R$ MM -> R$ X MM / R$ X,X Bi), economic group deduplication,
 * creditor & news reconciliation, fit normalization (0-10), freshness/age & date guards.
 * Usable both in browser (window.ValknutCore) and Node.js tests (module.exports).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ValknutCore = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const GENERIC_GROUP_TOKENS = new Set([
    'grupo', 's', 'a', 'sa', 'ltda', 'eireli', 'epp', 'me', 'cia', 'companhia',
    'participacoes', 'participacao', 'holding', 'holdings', 'industria', 'industrial',
    'comercio', 'comercial', 'agropecuaria', 'agricola', 'armazens', 'gerais',
    'empreendimentos', 'empreendimento', 'servicos', 'servico', 'financeiros',
    'financeiro', 'gestao', 'ativos', 'de', 'do', 'da', 'dos', 'das', 'e',
    'brasil', 'brasileira', 'brasileiro', 'nacional', 'internacional',
    'medicamentos', 'transportes', 'transporte', 'logistica', 'solucoes', 'solucao',
    'alimentos', 'energia', 'energias', 'renovaveis', 'infraestrutura', 'seguranca',
    'incorporadora', 'construtora', 'atacadista', 'distribuidora', 'distribuicao',
    'produtores', 'rurais', 'familia', 'associados', 'associadas', 'associado',
    'associada', 'investimentos', 'investimento', 'securitizadora', 'securitizacao',
    'credito', 'varejo', 'consumo', 'sistemas', 'sistema', 'agro', 'agronegocio',
    'agronegocios', 'administradora', 'sociedade', 'anonima', 'engenharia'
  ]);

  const NEWS_STOPWORDS = new Set([
    ...GENERIC_GROUP_TOKENS,
    'sta', 'sul', 'rio', 'luz', 'sol', 'mar', 'bom', 'nova', 'novo', 'real', 'ouro',
    'vale', 'vida', 'graos', 'soja', 'milho', 'algodao', 'cafe', 'cana', 'acucar',
    'etanol', 'insumos', 'sementes', 'fertilizantes', 'pecuaria', 'fazenda',
    'fazendas', 'geracao', 'transmissao', 'construcoes', 'imoveis', 'tecnologia',
    'bebidas', 'texteis', 'textil', 'atacado', 'central', 'uniao', 'alianca',
    'irmaos', 'essencial', 'princesa', 'gold', 'lider', 'ideal', 'total', 'global',
    'prime', 'alpha', 'beta', 'omega', 'norte', 'leste', 'oeste', 'centro',
    'cerrado', 'rede', 'diarios', 'diario', 'partners', 'capital', 'rodovias',
    'concessionaria', 'consultoria', 'fundacao', 'instituto', 'club', 'sport',
    'cooperativa', 'mista', 'general', 'hospital', 'hoteis', 'hotel', 'usina',
    'ex', 'antiga', 'tecelagem', 'mineracao', 'plastico', 'plasticos', 'moveis',
    'ceramica', 'revestimentos', 'pisos', 'pecas', 'veiculos', 'especiais', 'paulista',
    'brazil', 'corp', 'inc', 'llc', 'group', 'safras', 'com'
  ]);

  function stripAccents(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  }

  function parsePtBrNumber(raw) {
    if (typeof raw === 'number') return Number.isFinite(raw) ? raw : NaN;
    let s = String(raw || '').replace(/R\$/gi, '').trim();
    if (!s) return NaN;
    if (s.includes(',') && s.includes('.')) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else if (s.includes('.')) {
      const parts = s.split('.');
      if (parts.length === 2 && parts[1].length === 3 && /^\d+$/.test(parts[0]) && /^\d{3}$/.test(parts[1])) {
        s = s.replace('.', '');
      } else if (parts.length > 2) {
        s = s.replace(/\./g, '');
      }
    } else if (s.includes(',')) {
      s = s.replace(',', '.');
    }
    const n = parseFloat(s);
    return Number.isFinite(n) ? n : NaN;
  }

  /**
   * Canonical scale formatter (internal unit: pure number in R$ milhões).
   * < 1.000 => "X MM" | >= 1.000 => "X,X Bi"
   */
  function formatPassivoScale(valMm, opts = {}) {
    if (valMm === null || valMm === undefined || valMm === '') return 'não mapeado';
    const n = Number(valMm);
    if (!Number.isFinite(n) || n < 0) return 'não mapeado';
    if (n === 0 && !opts.allowZero) return 'não mapeado';
    if (n >= 1000) {
      const bi = (n / 1000.0).toLocaleString('pt-BR', {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1
      });
      return `${bi} Bi`;
    }
    const mm = Math.round(n).toLocaleString('pt-BR');
    return `${mm} MM`;
  }

  /**
   * Canonical currency formatter (internal unit: pure number in R$ milhões).
   * 300 -> "R$ 300 MM" | 986 -> "R$ 986 MM" | 1022 -> "R$ 1,0 Bi" | 1900 -> "R$ 1,9 Bi" | 58000 -> "R$ 58,0 Bi"
   */
  function formatPassivoBR(valMm, opts = {}) {
    const scale = formatPassivoScale(valMm, opts);
    return scale === 'não mapeado' ? 'não mapeado' : `R$ ${scale}`;
  }

  /**
   * Fixes legacy 10x / mismatched liability phrases inside `descricao_empresa`
   * without modifying unrelated metrics (e.g., annual revenue "faturamento anual ... R$ 1 bilhão").
   */
  function sanitizeDescricaoPassivo(desc, passivoMm) {
    const text = String(desc || '');
    const p = Number(passivoMm);
    if (!text || !Number.isFinite(p) || p <= 0) return text;
    return text.replace(
      /R\$\s*([\d.,]+)\s*(milh[õo]es|MM|bilh[õo]es|bilh[ãa]o|Bi)\b/gi,
      (fullMatch, numStr, unitStr, offset) => {
        const num = parsePtBrNumber(numStr);
        if (!Number.isFinite(num)) return fullMatch;
        const mm = /^b/i.test(unitStr) ? num * 1000.0 : num;
        const prefix = text.slice(Math.max(0, offset - 35), offset).toLowerCase();
        const isMonitoradoPhrase = /(?:passivo|monitorado|concursal|financeiro|d[íi]vida)[^.]{0,25}de\s*$/.test(prefix);
        const isTenXBug = Math.abs(mm / p - 10.0) < 0.15;
        if ((isTenXBug || isMonitoradoPhrase) && Math.abs(mm - p) / p > 0.02) {
          return formatPassivoBR(p);
        }
        return fullMatch;
      }
    );
  }

  /**
   * Normalizes Origination Fit score strictly to 0–10 (1 decimal).
   * Auto-scales legacy 0–100 values (e.g., 87 -> 8.7, 98 -> 9.8).
   */
  function normalizeFitTo10(rawVal) {
    const n = Number(rawVal);
    if (!Number.isFinite(n) || n <= 0) return 0;
    const scaled = n > 10 ? n / 10.0 : n;
    return Math.max(0, Math.min(10, Math.round(scaled * 10) / 10));
  }

  function formatFitBR(rawVal) {
    const n = normalizeFitTo10(rawVal);
    return n.toFixed(1).replace('.', ',');
  }

  /**
   * Removes redundant repeated prefixes ("Gargalo: Gargalo imediato de liquidez: ...").
   */
  function cleanThesisLabel(text, kind = 'gargalo') {
    let s = String(text || '').trim().replace(/;$/, '').trim();
    if (!s) return '';
    const patterns = {
      gargalo: /^(?:gargalo(?:\s+(?:imediato(?:\s+de\s+liquidez)?|de\s+liquidez|operacional|financeiro|atual|principal))?\s*[:\-–—]\s*)+/i,
      causa: /^(?:contexto\s+e\s+)?(?:causa(?:\s+(?:raiz|alegada|principal))?(?:\s+da\s+crise)?\s*[:\-–—]\s*)+/i,
      mandato: /^(?:(?:oportunidade|tese)\s+de\s+mandato\s*[:\-–—]\s*)+/i
    };
    const rx = patterns[kind];
    if (rx) {
      let prev = '';
      while (s !== prev) {
        prev = s;
        s = s.replace(rx, '').trim();
      }
    }
    return s;
  }

  function formatPluralBR(count, singular, plural) {
    const n = Number(count || 0);
    return `${n} ${n === 1 ? singular : plural}`;
  }

  function extractCnpjDigits(raw) {
    const dig = String(raw || '').replace(/\D/g, '');
    if (dig.length >= 14) {
      const d14 = dig.slice(0, 14);
      if (!/^0{8}/.test(d14)) return d14;
    }
    return '';
  }

  function extractCnpjRoot(raw) {
    const dig = extractCnpjDigits(raw);
    return dig ? dig.slice(0, 8) : '';
  }

  function normalizeGroupName(empresa) {
    const base = stripAccents(String(empresa || '').split('(')[0]);
    const tokens = (base.match(/[a-z0-9]+/g) || []).filter(t => !GENERIC_GROUP_TOKENS.has(t));
    return tokens.join(' ').trim();
  }

  function isMissingPlaceholder(val) {
    if (val === null || val === undefined) return true;
    const s = String(val).trim();
    if (!s) return true;
    const low = stripAccents(s);
    return (
      low === 'n/d' ||
      low === 'n/a' ||
      low === 'tbd' ||
      low === 'nao informado' ||
      low === 'nao mapeado' ||
      low.includes('aguardando') ||
      low.includes('em apuracao') ||
      low.includes('em autuacao') ||
      low.includes('a nomear') ||
      low.includes('xxxxx') ||
      low.startsWith('n/a ')
    );
  }

  function formatFieldOrUnmapped(val, sourceLabel = '', consultDateStr = '') {
    if (!isMissingPlaceholder(val)) return String(val).trim();
    const meta = [];
    if (sourceLabel) meta.push(`fonte: ${sourceLabel}`);
    if (consultDateStr) meta.push(`cons. ${consultDateStr}`);
    return meta.length > 0 ? `não mapeado (${meta.join(', ')})` : 'não mapeado';
  }

  /**
   * Formats ISO or BR timestamp into "DD/MM HH:MM" in America/Sao_Paulo.
   */
  function formatDateTimeShortBR(raw) {
    if (!raw) return '';
    const s = String(raw).trim();
    const mBr = s.match(/^(\d{2})\/(\d{2})(?:\/\d{4})?\s+(\d{2}:\d{2})/);
    if (mBr) return `${mBr[1]}/${mBr[2]} ${mBr[3]}`;
    const dt = new Date(s);
    if (!isNaN(dt.getTime())) {
      try {
        const parts = new Intl.DateTimeFormat('pt-BR', {
          timeZone: 'America/Sao_Paulo',
          day: '2-digit',
          month: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false
        }).formatToParts(dt);
        const get = t => (parts.find(p => p.type === t) || {}).value || '';
        return `${get('day')}/${get('month')} ${get('hour')}:${get('minute')}`;
      } catch (e) {
        const brt = new Date(dt.getTime() - 3 * 3600 * 1000);
        return `${String(brt.getUTCDate()).padStart(2, '0')}/${String(brt.getUTCMonth() + 1).padStart(2, '0')} ${String(brt.getUTCHours()).padStart(2, '0')}:${String(brt.getUTCMinutes()).padStart(2, '0')}`;
      }
    }
    const mIso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (mIso) return `${mIso[3]}/${mIso[2]}`;
    return '';
  }

  /**
   * Computes human-readable age from an ISO date ("YYYY-MM-DD") against todayIso.
   */
  function formatDataAgeBR(isoDateStr, refTodayIso = '') {
    if (!isoDateStr || !/^\d{4}-\d{2}-\d{2}/.test(String(isoDateStr).trim())) return 'sem data';
    const clean = String(isoDateStr).trim().slice(0, 10);
    const ref = (refTodayIso && /^\d{4}-\d{2}-\d{2}/.test(refTodayIso))
      ? refTodayIso.slice(0, 10)
      : new Date().toISOString().slice(0, 10);
    const dt = new Date(`${clean}T12:00:00Z`);
    const rt = new Date(`${ref}T12:00:00Z`);
    if (isNaN(dt.getTime()) || isNaN(rt.getTime())) return 'sem data';
    const diffDays = Math.round((rt.getTime() - dt.getTime()) / 86400000);
    if (diffDays <= 0) return 'hoje';
    if (diffDays === 1) return 'há 1 dia';
    return `há ${diffDays} dias`;
  }

  /**
   * Deterministic Union-Find deduplication into economic group records.
   * Rules:
   *  - Tier 1: Same 8-digit CNPJ root (valid 14-digit CNPJ)
   *  - Tier 2: Same normalized group name (no accents/suffixes) + (passivo within ±10% OR same data_evento)
   * Never merges unrelated companies solely by (passivo, data_evento).
   */
  function deduplicateDealsToGroups(items) {
    if (!Array.isArray(items) || items.length === 0) return { deals: [], report: [] };
    const n = items.length;
    const parent = Array.from({ length: n }, (_, i) => i);
    const edgeReasons = new Map();

    const find = x => {
      while (parent[x] !== x) {
        parent[x] = parent[parent[x]];
        x = parent[x];
      }
      return x;
    };
    const union = (i, j, reason) => {
      const ri = find(i);
      const rj = find(j);
      if (ri !== rj) {
        parent[rj] = ri;
        edgeReasons.set(`${Math.min(i, j)}:${Math.max(i, j)}`, reason);
      }
    };

    const roots = items.map(it => extractCnpjRoot(it && it.cnpj));
    const names = items.map(it => normalizeGroupName(it && it.empresa));

    for (let i = 0; i < n; i++) {
      const a = items[i];
      if (!a) continue;
      for (let j = i + 1; j < n; j++) {
        const b = items[j];
        if (!b) continue;
        if (roots[i] && roots[j] && roots[i] === roots[j]) {
          union(i, j, `cnpj_raiz:${roots[i]}`);
          continue;
        }
        if (names[i] && names[i].length >= 4 && names[i] === names[j]) {
          const pa = Number(a.passivo_mm || 0);
          const pb = Number(b.passivo_mm || 0);
          const ea = String(a.data_evento || '').slice(0, 10);
          const eb = String(b.data_evento || '').slice(0, 10);
          const passivoCompat = pa > 0 && pb > 0 && Math.abs(pa - pb) / Math.max(pa, pb) <= 0.10;
          const dateCompat = Boolean(ea && eb && /^\d{4}-\d{2}-\d{2}$/.test(ea) && ea === eb);
          if (passivoCompat && dateCompat) {
            union(i, j, `nome_passivo_data:${names[i]}`);
          } else if (passivoCompat) {
            union(i, j, `nome_passivo:${names[i]}`);
          } else if (dateCompat) {
            union(i, j, `nome_data:${names[i]}`);
          }
        }
      }
    }

    const clusters = new Map();
    for (let i = 0; i < n; i++) {
      const r = find(i);
      if (!clusters.has(r)) clusters.set(r, []);
      clusters.get(r).push(i);
    }

    const dealsOut = [];
    const report = [];

    clusters.forEach(idxs => {
      if (idxs.length === 1) {
        const single = { ...items[idxs[0]] };
        const cStr = String(single.cnpj || '').trim();
        if (!Array.isArray(single.cnpjs) || single.cnpjs.length === 0) {
          single.cnpjs = cStr && !isMissingPlaceholder(cStr) ? [cStr] : [];
        }
        dealsOut.push(single);
        return;
      }

      const members = idxs
        .map(k => items[k])
        .sort((a, b) => Number(a.id || 99999) - Number(b.id || 99999));
      const primary = { ...members[0] };
      const byDateDesc = [...members].sort((a, b) =>
        String(b.data_evento || '').localeCompare(String(a.data_evento || ''))
      );
      const mostRecent = byDateDesc[0];

      const cnpjs = [];
      const seenCnpj = new Set();
      members.forEach(m => {
        const list = Array.isArray(m.cnpjs) && m.cnpjs.length > 0 ? m.cnpjs : [m.cnpj];
        list.forEach(rawC => {
          const c = String(rawC || '').trim();
          if (!c || isMissingPlaceholder(c)) return;
          const dig = extractCnpjDigits(c);
          const key = dig || stripAccents(c);
          if (!seenCnpj.has(key)) {
            seenCnpj.add(key);
            cnpjs.push(c);
          }
        });
      });

      const idxSet = new Set(idxs);
      const groupReasons = new Set();
      edgeReasons.forEach((reason, key) => {
        const [si, sj] = key.split(':').map(Number);
        if (idxSet.has(si) && idxSet.has(sj)) groupReasons.add(reason);
      });

      const history = [...members]
        .sort((a, b) => String(a.data_evento || '').localeCompare(String(b.data_evento || '')))
        .map(m => ({
          id_origem: m.id,
          empresa: m.empresa,
          cnpj: m.cnpj,
          passivo_mm: m.passivo_mm,
          data_evento: m.data_evento,
          data_adicao: m.data_adicao,
          processo: m.processo,
          fase: m.fase
        }));

      const passivos = members.map(m => Number(m.passivo_mm || 0)).filter(v => v > 0);
      const validProcs = members.map(m => m.processo).filter(p => !isMissingPlaceholder(p));
      if (validProcs.length > 0) primary.processo = validProcs[0];
      if (mostRecent.data_evento) primary.data_evento = mostRecent.data_evento;
      const addDates = members.map(m => String(m.data_adicao || '').slice(0, 10)).filter(s => /^\d{4}-\d{2}-\d{2}$/.test(s)).sort();
      if (addDates.length > 0) primary.data_adicao = addDates[0];
      if (Number(mostRecent.passivo_mm || 0) > 0) primary.passivo_mm = Number(mostRecent.passivo_mm);
      else if (passivos.length > 0) primary.passivo_mm = Math.max(...passivos);

      ['credores', 'tese', 'descricao_empresa', 'perfil_passivo'].forEach(fld => {
        const best = members
          .map(m => String(m[fld] || '').trim())
          .sort((a, b) => b.length - a.length)[0];
        if (best) primary[fld] = best;
      });
      ['advocacia', 'aj', 'url_noticia', 'url_tribunal_cvm'].forEach(fld => {
        const valid = members.map(m => String(m[fld] || '').trim()).filter(v => v && !isMissingPlaceholder(v));
        if (valid.length > 0) primary[fld] = valid[0];
      });

      primary.cnpjs = cnpjs;
      primary.cnpj = cnpjs[0] || primary.cnpj || '';
      primary.grupo_economico_consolidado = true;
      primary.registros_unidos = members.length;
      primary.historico_unificacao = history;
      primary.motivo_uniao = [...groupReasons].sort();
      primary._scoreCorrupted = members.every(m => Boolean(m._scoreCorrupted));
      if (passivos.length >= 2 && Math.max(...passivos) > Math.min(...passivos) * 1.25) {
        primary.revisar_passivo_divergente = true;
      }

      // Re-sanitize description against consolidated passivo_mm
      if (primary.descricao_empresa) {
        primary.descricao_empresa = sanitizeDescricaoPassivo(primary.descricao_empresa, primary.passivo_mm);
      }

      dealsOut.push(primary);
      report.push({
        id_consolidado: primary.id,
        grupo_economico: primary.empresa,
        motivos: primary.motivo_uniao,
        cnpjs,
        registros_unidos: members.length,
        passivo_consolidado_mm: primary.passivo_mm,
        historico: history
      });
    });

    return { deals: dealsOut, report };
  }

  /**
   * Parses individual creditor monetary exposures in R$ milhões from free text.
   * Skips obvious non-creditor metrics (PL negativo, faturamento, caixa, total de passivo).
   */
  function parseCreditorsSumMM(credoresText, passivoMm = 0) {
    const text = String(credoresText || '');
    if (!text) return { totalMM: 0, items: [] };
    const items = [];
    const rx = /R\$\s*([\d.,]+)\s*(Bi\b|bilh[õo]es|bilh[ãa]o|MM\b|milh[õo]es|milh[ãa]o|M\b|mil\b|k\b)/gi;
    const p = Number(passivoMm || 0);
    let m;
    while ((m = rx.exec(text)) !== null) {
      const prefix = stripAccents(text.slice(Math.max(0, m.index - 42), m.index));
      if (/(?:patrimonio\s+liquido|\bpl\b\s+negativ|capital\s+social|faturamento|receita\s+anual|caixa\s+(?:de|atual|em|livre)|ebitda|ativos\s+totais|valuation|em\s+tributos\s+a\s+pagar\s+e\s+parcelados|(?:divida|passivo)(?:\s+(?:total|concursal|estimado|declarado|informado|monitorado|arrolado|bruto|financeiro)){1,3}\s*(?:de)?\s*$)/.test(prefix)) {
        continue;
      }
      const num = parsePtBrNumber(m[1]);
      if (!Number.isFinite(num) || num <= 0) continue;
      const u = stripAccents(m[2]);
      let mm = num;
      if (u.startsWith('b')) mm = num * 1000.0;
      else if (u === 'mil' || u === 'k') mm = num / 1000.0;

      // Avoid double-counting a leading headline total (e.g. "R$ 158,0M em saldo bruto..." equal to passivo_mm)
      const isLeadingPassivoRestatement =
        m.index < 30 && p > 0 && Math.abs(mm - p) / p <= 0.02 && text.indexOf('+', m.index) > 0;
      if (isLeadingPassivoRestatement) continue;

      items.push({ raw: m[0], mm: Math.round(mm * 1000) / 1000 });
    }
    const totalMM = Math.round(items.reduce((acc, x) => acc + x.mm, 0) * 100) / 100;
    return { totalMM, items };
  }

  /**
   * Extracts distinctive name aliases from a deal for strict news validation.
   */
  function extractDistinctiveAliases(deal) {
    const aliases = new Set();
    const fullEmp = String((deal && deal.empresa) || '');
    const addCandidate = raw => {
      const n = stripAccents(raw).replace(/[^a-z0-9]+/g, ' ').trim();
      if (!n) return;
      const words = n.split(/\s+/).filter(Boolean);
      const distinctive = words.filter(w => !NEWS_STOPWORDS.has(w) && w.length >= 3);
      if (distinctive.length === 0) return;
      if (words.length === 1) {
        if (words[0].length >= 4 && !NEWS_STOPWORDS.has(words[0])) aliases.add(words[0]);
      } else {
        aliases.add(distinctive.join(' '));
        distinctive.forEach(w => {
          if (w.length >= 4) aliases.add(w);
        });
      }
    };

    addCandidate(fullEmp.split('(')[0]);
    const parenMatches = fullEmp.match(/\(([^)]+)\)/g) || [];
    parenMatches.forEach(pm => {
      pm.slice(1, -1).split(/[/,&•;-]/).forEach(part => addCandidate(part));
    });

    const tk = stripAccents((deal && deal.ticker) || '').replace(/[^a-z0-9]/g, '');
    if (tk.length >= 4) aliases.add(tk);

    const procCodes = String((deal && deal.processo) || '').match(/\b([A-Z]{4}\d{1,2})\b/g) || [];
    procCodes.forEach(c => aliases.add(c.toLowerCase()));

    return [...aliases].sort((a, b) => b.length - a.length);
  }

  /**
   * Strictly validates that a news item / fato relevante actually belongs to `deal`
   * by checking CNPJ root (if present), CNJ lawsuit number (if present), and distinctive name tokens
   * in `titulo` + `resumo` (never trusting `empresa_nome` alone).
   */
  function validateNewsMatchesDeal(newsItem, deal) {
    if (!newsItem || !deal) return { valid: false, reason: 'missing_entity' };
    const textRaw = `${newsItem.titulo || ''} ${newsItem.resumo || ''}`;
    const textNorm = stripAccents(textRaw).replace(/[^a-z0-9]+/g, ' ').trim();
    if (!textNorm) return { valid: false, reason: 'empty_news_text' };

    const dealCnpjs = Array.isArray(deal.cnpjs) && deal.cnpjs.length > 0 ? deal.cnpjs : [deal.cnpj];
    const dealRoots = new Set(dealCnpjs.map(extractCnpjRoot).filter(Boolean));

    // 1. If the news item cites a CNPJ explicitly, it MUST match one of the deal's CNPJ roots
    const newsCnpjMatches = textRaw.match(/\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}/g) || [];
    if (newsCnpjMatches.length > 0 && dealRoots.size > 0) {
      const newsRoots = newsCnpjMatches.map(extractCnpjRoot).filter(Boolean);
      if (newsRoots.length > 0 && !newsRoots.some(r => dealRoots.has(r))) {
        return { valid: false, reason: 'cnpj_mismatch' };
      }
      if (newsRoots.some(r => dealRoots.has(r))) {
        return { valid: true, reason: 'cnpj_match' };
      }
    }

    // 2. If the news item cites a CNJ lawsuit number matching the deal's processo
    const cnjMatches = textRaw.match(/\b\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}\b/g) || [];
    const dealProc = String(deal.processo || '');
    if (cnjMatches.length > 0 && dealProc && !isMissingPlaceholder(dealProc)) {
      if (cnjMatches.some(cnj => dealProc.includes(cnj))) {
        return { valid: true, reason: 'processo_match' };
      }
    }

    // 3. Distinctive company alias / ticker / debenture code word-boundary match in title+resumo
    const aliases = extractDistinctiveAliases(deal);
    for (let i = 0; i < aliases.length; i++) {
      const alias = aliases[i];
      const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const rx = new RegExp(`(?:^|\\s)${escaped}(?:\\s|$)`);
      if (rx.test(textNorm)) {
        return { valid: true, reason: `alias_match:${alias}` };
      }
    }

    return { valid: false, reason: 'nome_nao_corresponde' };
  }

  /**
   * Computes reconciliation flags for a deal:
   * - soma de credores > passivo
   * - fato relevante vinculado não pertence à empresa
   * - divergência de passivo (> 25%) em grupo econômico consolidado
   * - score corrompido (ex: Google Sheets converteu nota para data)
   */
  function computeDealReconciliation(deal, allNews = []) {
    const reasons = [];
    const passivoMM = Number((deal && deal.passivo_mm) || 0);
    const credParsed = parseCreditorsSumMM(deal && deal.credores, passivoMM);
    const somaCredoresMM = credParsed.totalMM;
    if (passivoMM > 0 && credParsed.items.length >= 2 && somaCredoresMM > passivoMM * 1.02) {
      reasons.push(`Soma de credores (${formatPassivoBR(somaCredoresMM)}) > passivo (${formatPassivoBR(passivoMM)})`);
    }

    const mismatchedNewsIds = [];
    if (Array.isArray(allNews) && deal && deal.id) {
      allNews.forEach(n => {
        if (!n || Number(n.deal_id) !== Number(deal.id)) return;
        const v = validateNewsMatchesDeal(n, deal);
        if (!v.valid) {
          mismatchedNewsIds.push(n.id || n.titulo || 'unknown');
        }
      });
    }
    if (mismatchedNewsIds.length > 0) {
      reasons.push(`${mismatchedNewsIds.length} ${mismatchedNewsIds.length === 1 ? 'fato relevante desencontrado ocultado' : 'fatos relevantes desencontrados ocultados'}`);
    }

    if (deal && deal.revisar_passivo_divergente) {
      reasons.push('Passivo divergente (>25%) entre registros unidos do grupo');
    }
    if (deal && deal._scoreCorrupted) {
      reasons.push('Score corrompido na planilha (formato de data)');
    }

    return {
      revisar: reasons.length > 0,
      reasons,
      details: {
        somaCredoresMM,
        passivoMM,
        mismatchedNewsCount: mismatchedNewsIds.length,
        mismatchedNewsIds,
        hasDivergentMergedPassivo: Boolean(deal && deal.revisar_passivo_divergente)
      }
    };
  }

  return {
    GENERIC_GROUP_TOKENS,
    NEWS_STOPWORDS,
    stripAccents,
    parsePtBrNumber,
    formatPassivoScale,
    formatPassivoBR,
    sanitizeDescricaoPassivo,
    normalizeFitTo10,
    formatFitBR,
    cleanThesisLabel,
    formatPluralBR,
    extractCnpjDigits,
    extractCnpjRoot,
    normalizeGroupName,
    isMissingPlaceholder,
    formatFieldOrUnmapped,
    formatDateTimeShortBR,
    formatDataAgeBR,
    deduplicateDealsToGroups,
    parseCreditorsSumMM,
    extractDistinctiveAliases,
    validateNewsMatchesDeal,
    computeDealReconciliation
  };
});
