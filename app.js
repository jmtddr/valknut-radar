/**
 * ==========================================================================
 * VALKNUT — SPECIAL SITUATIONS // Inteligência Concursal & Distressed Debt
 * Platform Release v7.0 (20261121v70) — Pre-Media CRA/CRI & ITR, Cross-QSA, Morning Cockpit, 13w Cash/ICSD, Mandate Letter A4 & Native PPTX
 * ==========================================================================
 */

const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbwOMjUrheleQxp9XB-4bjiaFOiwDLkRL_R6F2vodaiPpE7qpFcLr9KFWB-nYHRHN_-1/exec';

const VK = (typeof window !== 'undefined' && window.ValknutCore)
  ? window.ValknutCore
  : (typeof require === 'function' ? require('./valknut-core.js') : null);

let LAST_DEDUP_REPORT = [];
const expandedDealIds = new Set();
const SOURCE_FRESHNESS = {
  datajud: { status: 'unmapped', updatedAt: '', note: 'Sem conector automático ativo' },
  djen: { status: 'pending', updatedAt: '', note: '' },
  cvm: { status: 'pending', updatedAt: '', note: '' },
  noticias: { status: 'pending', updatedAt: '', note: '' },
  planilha: { status: 'pending', updatedAt: '', note: '' }
};

function updateSourceFreshnessBar() {
  const setChip = (id, text, isUnmapped = false, title = '') => {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = text;
    el.classList.toggle('freshness-unmapped', Boolean(isUnmapped));
    if (title) el.title = title;
  };
  const dj = SOURCE_FRESHNESS.datajud;
  setChip('freshness-datajud', dj.updatedAt ? `DataJud: não mapeado • cons. ${dj.updatedAt}` : 'DataJud: não mapeado', true, dj.note || 'Sem conector automático DataJud');

  const djen = SOURCE_FRESHNESS.djen;
  if (djen.status === 'ok' && djen.updatedAt) {
    setChip('freshness-djen', `DJEN: Atualizado em ${djen.updatedAt}`, false, djen.note);
  } else if (djen.status === 'http_403' || djen.status === 'unavailable' || djen.status === 'error') {
    const suf = djen.updatedAt ? ` • cons. ${djen.updatedAt}` : '';
    setChip('freshness-djen', `DJEN: não mapeado (${djen.status === 'http_403' ? 'HTTP 403' : 'indisponível'})${suf}`, true, djen.note || 'DJEN indisponível no runner de nuvem');
  } else {
    setChip('freshness-djen', 'DJEN: não mapeado', true, 'Sem resposta recente do DJEN');
  }

  const cvm = SOURCE_FRESHNESS.cvm;
  if (cvm.updatedAt) {
    setChip('freshness-cvm', `CVM: Atualizado em ${cvm.updatedAt}`, false, cvm.note || 'CVM Dados Abertos (IPE + CRA/CRI + ITR)');
  } else {
    setChip('freshness-cvm', 'CVM: não mapeado', true, 'Aguardando live-leads.json');
  }

  const not = SOURCE_FRESHNESS.noticias;
  if (not.updatedAt) {
    setChip('freshness-noticias', `Notícias: Atualizado em ${not.updatedAt}`, false, not.note || 'Feed RSS consolidado (live-news.json)');
  } else {
    setChip('freshness-noticias', 'Notícias: não mapeado', true, 'Aguardando live-news.json');
  }

  const pl = SOURCE_FRESHNESS.planilha;
  if (pl.updatedAt) {
    setChip('freshness-planilha', `Base: Atualizado em ${pl.updatedAt}`, false, pl.note || 'Planilha Mestre / deals.json');
  } else {
    setChip('freshness-planilha', 'Base: não mapeado', true, 'Base estática local');
  }
}

let DEALS_DATA = [];
let VALKNUT_DATA = [];
const ENRICHED_BY_COMPANY = {};
const BASE_CURATED_BY_CNPJ = new Map();
const BASE_CURATED_BY_STEM = new Map();
let MAX_CURATED_DEAL_ID = 180;
let TRACKING_PRES_YTD_DATA = [
  {
    "data": "2026-11-04",
    "empresa": "Aeris Energy S.A. (AERI3)",
    "cnpj": "12.528.708/0001-07",
    "setor": "Energia & Infraestrutura",
    "regiao": "Caucaia/CE",
    "passivo_mm": 1520,
    "status": "Pedido de RE protocolado",
    "quorum": "Conversão de Cautelar Art. 20-B",
    "quorum_status": "Pedido de RE protocolado • Conversão de Cautelar Art. 20-B",
    "credores": "Debenturistas (AERI11/AERI12 - R$ 650M, Vórtx/Pentágono), BTG Pactual, Santander, Bradesco",
    "dip": "Não",
    "tese": "Creditor-Side Advisory & Conversão de Debêntures",
    "obs": "Plano de RE abrange debenturistas e bancos credores",
    "assessor_legal": "BMA Advogados // Pinheiro Neto",
    "deal_id": 1
  },
  {
    "data": "2026-10-06",
    "empresa": "Braskem S/A",
    "cnpj": "42.150.391/0001-70",
    "setor": "Indústria & Manufatura",
    "regiao": "SP/Nacional",
    "passivo_mm": 58000,
    "status": "Em Negociação / Standstill",
    "quorum": "Em adesão",
    "quorum_status": "Em Negociação / Standstill • Em adesão",
    "credores": "Sindicato internacional de bancos e detentores de bonds",
    "dip": "Sim (US$ 3 Bi pedido)",
    "tese": "Creditor-Side / Watchdog de Contas Escrow",
    "obs": "Contraproposta dos controladores em análise pelos bancos",
    "assessor_legal": "BMA Advogados // Davis Polk",
    "deal_id": 22
  },
  {
    "data": "2026-09-30",
    "empresa": "Raízen (RAIZ4)",
    "cnpj": "33.453.598/0001-23",
    "setor": "Energia & Infraestrutura",
    "regiao": "SP/Nacional",
    "passivo_mm": 65000,
    "status": "Em Homologação / AGE Aprovada",
    "quorum": "Quórum qualificado",
    "quorum_status": "Em Homologação / AGE Aprovada • Quórum qualificado",
    "credores": "Sindicato de bancos nacionais/globais e debenturistas",
    "dip": "Sim (emissão de até R$ 3,5 Bi em papéis)",
    "tese": "Assessoria a Credores Bancários e Desinvestimento de Usinas",
    "obs": "Deliberações aprovadas em assembleia de 30/09/2026",
    "assessor_legal": "Pinheiro Neto Advogados",
    "deal_id": 7
  },
  {
    "data": "2026-10-03",
    "empresa": "Grupo Pão de Açúcar (GPA - PCAR3)",
    "cnpj": "47.508.411/0001-56",
    "setor": "Varejo & Consumo",
    "regiao": "SP/Nacional",
    "passivo_mm": 4568,
    "status": "Homologado pela Justiça (07/10/2026)",
    "quorum": "Maioria qualificada obtida",
    "quorum_status": "Homologado pela Justiça (07/10/2026) • Maioria qualificada obtida",
    "credores": "Itaú, Bradesco, Santander e debenturistas",
    "dip": "Não",
    "tese": "Venda de Ativos Imobiliários (Sale & Leaseback)",
    "obs": "Homologado pela Justiça de SP; venda de ativos non-core",
    "assessor_legal": "Pinheiro Neto Advogados",
    "deal_id": 16
  },
  {
    "data": "2026-10-21",
    "empresa": "Casas Bahia (Grupo Casas Bahia - BHIA3)",
    "cnpj": "33.041.260/0001-44",
    "setor": "Varejo & Consumo",
    "regiao": "SP/Nacional",
    "passivo_mm": 4100,
    "status": "Homologado / Em Cumprimento (1ª Série R$ 4,1 Bi; Consolidado #86 R$ 17,3 Bi)",
    "quorum": "54,7% de adesão inicial",
    "quorum_status": "Homologado / Em Cumprimento • R$ 4,1 Bi 1ª Série PRE (R$ 17,3 Bi consolidado #86)",
    "credores": "Bradesco, Banco do Brasil e debenturistas",
    "dip": "Não",
    "tese": "Creditor-side / Monitoramento de Repactuação",
    "obs": "Alongamento de prazos até 2030 com carência (R$ 4,1 Bi na 1ª PRE; R$ 17,3 Bi passivo consolidado no dossiê #86)",
    "assessor_legal": "Pinheiro Neto Advogados",
    "deal_id": 86
  },
  {
    "data": "2026-10-04",
    "empresa": "Oncoclínicas do Brasil (ONCO3)",
    "cnpj": "12.104.241/0001-09",
    "setor": "Saúde & Farma",
    "regiao": "SP/RJ/Nacional",
    "passivo_mm": 5100,
    "status": "Pedido de Homologação Protocolado",
    "quorum": "Em deliberação em AGDs",
    "quorum_status": "Pedido de Homologação Protocolado • Em deliberação em AGDs",
    "credores": "Titulares de Debêntures e CRIs (Vórtx, Pentágono, Oliveira Trust)",
    "dip": "Sim",
    "tese": "Creditor-Side / Watchdog de Covenants de CRIs",
    "obs": "AGDs convocadas pelos agentes fiduciários em out/2026",
    "assessor_legal": "Spinelli Advogados // Mattos Filho",
    "deal_id": 17
  },
  {
    "data": "2026-08-27",
    "empresa": "Fertilizantes Heringer",
    "cnpj": "22.266.175/0001-89",
    "setor": "Agronegócio & Silvicultura",
    "regiao": "ES/SP",
    "passivo_mm": 1980,
    "status": "Cautelar / Mediação Prévia para PRE",
    "quorum": "Em negociação",
    "quorum_status": "Cautelar / Mediação Prévia para PRE • Em negociação",
    "credores": "Bancos fornecedores de crédito agro e tradings",
    "dip": "Sim",
    "tese": "Financial Advisory na Mediação / DIP",
    "obs": "Suspensão de 60 dias para mediação prévia",
    "assessor_legal": "Aguardando publicação nos autos",
    "deal_id": 34
  },
  {
    "data": "2026-08-10",
    "empresa": "Alliança Saúde",
    "cnpj": "42.771.949/0001-35",
    "setor": "Saúde & Farma",
    "regiao": "SP/RJ",
    "passivo_mm": 1140,
    "status": "Pedido de Homologação Protocolado",
    "quorum": "Maioria obtida",
    "quorum_status": "Pedido de Homologação Protocolado • Maioria obtida",
    "credores": "Debenturistas e bancos credores",
    "dip": "Não",
    "tese": "Venda de Centros Diagnósticos / UPI",
    "obs": "Pedido submetido à Justiça de SP com 83 credores",
    "assessor_legal": "BMA Advogados",
    "deal_id": 5
  },
  {
    "data": "2026-08-15",
    "empresa": "Grupo Toky (Tok&Stok e Mobly)",
    "cnpj": "31.553.627/0001-01",
    "setor": "Varejo & Consumo",
    "regiao": "SP/Nacional",
    "passivo_mm": 600,
    "status": "Em Homologação / Acordo de Fusão",
    "quorum": "Adesão de credores bancários",
    "quorum_status": "Em Homologação / Acordo de Fusão • Adesão de credores bancários",
    "credores": "Bancos de capital de giro e debenturistas",
    "dip": "Sim (aporte na fusão)",
    "tese": "Gestão Interina / CRO de Integração de Redes",
    "obs": "Reestruturação ligada à incorporação entre Mobly e Tok&Stok",
    "assessor_legal": "Spinelli Advogados",
    "deal_id": 37
  },
  {
    "data": "2026-10-03",
    "empresa": "Lupatech S/A",
    "cnpj": "89.468.960/0001-15",
    "setor": "Indústria & Manufatura",
    "regiao": "Sul (RS/SP)",
    "passivo_mm": 386,
    "status": "Em Negociação / Adesão",
    "quorum": "Em coleta de assinaturas",
    "quorum_status": "Em Negociação / Adesão • Em coleta de assinaturas",
    "credores": "Debenturistas de emissões privadas e bancos",
    "dip": "Sim",
    "tese": "Financial Advisory para repactuação de debêntures",
    "obs": "Proposta de repactuação apresentada ao mercado",
    "assessor_legal": "Aguardando publicação nos autos",
    "deal_id": 14
  },
  {
    "data": "2026-10-05",
    "empresa": "Grupo Carbon Blindados (C Blindados / Opera Glass)",
    "cnpj": "22.811.775/0001-80",
    "setor": "Indústria & Manufatura",
    "regiao": "SP (Barueri)",
    "passivo_mm": 371.47,
    "status": "Pedido de Homologação Protocolado (05/10/2026)",
    "quorum": "47,63% assinado (90 dias para maioria)",
    "quorum_status": "Pedido de Homologação Protocolado (05/10/2026) • 47,63% assinado (90 dias para maioria)",
    "credores": "FIDC Amadeus, Banco Digimais, FIDC SSG, Banco do Brasil, Bradesco, Santander",
    "dip": "Sim (DIP de R$ 60M a R$ 100M)",
    "tese": "Watchdog de Contas Escrow do DIP + Assessoria aos Bancos Dissidentes",
    "obs": "Prevê atração de dinheiro novo prioritário",
    "assessor_legal": "Aguardando publicação nos autos",
    "deal_id": 25
  },
  {
    "data": "2026-08-25",
    "empresa": "Terra Assessoria de Siderúrgicas",
    "cnpj": "09.639.962/0001-60",
    "setor": "Indústria & Manufatura",
    "regiao": "MG (Sete Lagoas)",
    "passivo_mm": 304.72,
    "status": "Pedido de Homologação Protocolado",
    "quorum": "Maioria quirografária",
    "quorum_status": "Pedido de Homologação Protocolado • Maioria quirografária",
    "credores": "Fornecedores e instituições financeiras",
    "dip": "Não",
    "tese": "Assessoria a Credores Quirografários",
    "obs": "Plano submetido para créditos quirografários",
    "assessor_legal": "Aguardando publicação nos autos",
    "deal_id": 38
  },
  {
    "data": "2026-09-22",
    "empresa": "Grupo Industrial de Caxias do Sul",
    "cnpj": "88.612.450/0001-19",
    "setor": "Indústria & Manufatura",
    "regiao": "Sul (RS)",
    "passivo_mm": 295,
    "status": "Pedido de Homologação Protocolado",
    "quorum": "Maioria obtida",
    "quorum_status": "Pedido de Homologação Protocolado • Maioria obtida",
    "credores": "Banrisul, BRDE, Sicredi, Itaú",
    "dip": "Não",
    "tese": "Venda de UPI Fabril",
    "obs": "20 empresas do polo gaúcho",
    "assessor_legal": "Aguardando publicação nos autos",
    "deal_id": 4
  },
  {
    "data": "2026-10-20",
    "empresa": "Concessionária & Logística Fluminense",
    "cnpj": "09.321.440/0001-18",
    "setor": "Infraestrutura & Logística",
    "regiao": "RJ",
    "passivo_mm": 62,
    "status": "Homologado pela Justiça",
    "quorum": "100% de adesão das instituições",
    "quorum_status": "Homologado pela Justiça • 100% de adesão das instituições",
    "credores": "BNDES e bancos repassadores",
    "dip": "Não",
    "tese": "Financial Advisory",
    "obs": "Alongamento de perfil de amortização de longo prazo",
    "assessor_legal": "Aguardando publicação nos autos",
    "deal_id": null
  },
  {
    "data": "2026-10-20",
    "empresa": "Grupo Primuss / Fire Eagle",
    "cnpj": "91.442.880/0001-55",
    "setor": "Indústria / Fabricação de Armas",
    "regiao": "Sul (Esteio/RS)",
    "passivo_mm": 17.76,
    "status": "Pedido de Homologação Protocolado",
    "quorum": "52,51% (Banrisul e Caixa assinaram)",
    "quorum_status": "Pedido de Homologação Protocolado • 52,51% (Banrisul e Caixa assinaram)",
    "credores": "Banrisul e Caixa Econômica Federal",
    "dip": "Não",
    "tese": "Creditor-Side",
    "obs": "Plano focado nas dívidas com os dois bancos públicos estaduais",
    "assessor_legal": "Aguardando publicação nos autos",
    "deal_id": null
  }
];

let LIVE_MANDATOS_DATA = [
  {
    empresa: 'Grupo Agropecuário Centro-Oeste',
    setor: 'Agro',
    tipo_mandato: 'DIP Lending',
    estagio: 'Contato Inicial',
    socio_lider: 'Eduardo Lima',
    equipe: 'Analyst 1, Associate 1',
    honorarios_estimados: 'R$ 50k fixo + 3% success',
    proximos_passos: 'Agendar call de alinhamento'
  }
];

let LIVE_DIRETRIZES_DATA = [
  { criterio: 'Corte de Passivo Mínimo', detalhe: '>= R$ 30 Milhões (eliminação de micro e pequenas empresas; monitoramento integral de Mid-Market a Mega Cases, com foco tático no Sweet Spot R$ 100M–2,5B).' },
  { criterio: 'Motores Oficiais Pré-Mídia (CVM 24/7)', detalhe: '1) CVM IPE 2026 (AGDs, Waivers, Standstill, PIK, Cautelares Art. 20-B — limpo de ruído Art. 12/Res. 44); 2) CVM Securitizadoras (INF_MENSAL_CRA & CRI capturando empresas fechadas Ltda./S.A. com concentração >= 20% em atraso/PDD); 3) CVM ITR Contábil (Dívida CP >= 1,35x Caixa e Desp. Fin. >= 1,45x EBIT).' },
  { criterio: 'Ponte Setor Elétrico & Lei 12.431', detalhe: 'ONS AWS S3 OpenData (Balanço Horário, EAR, Constrained-off Eólico/Solar de 35 conjuntos + RELACIONAMENTO_USINA_CONJUNTO + CAPACIDADE_GERACAO) cruzado automaticamente com Debêntures Incentivadas Lei 12.431 na CVM.' },
  { criterio: 'Grafo Societário Cross-QSA', detalhe: 'Enriquecimento incremental via Receita Federal (BrasilAPI / CNPJ.ws) identificando sócios, administradores e holdings PJ compartilhados entre grupos em estresse (contágio societário).' },
  { criterio: 'Tribunais & Classes CNJ', detalhe: 'TJSP, TJRJ, TJMT, TJGO, TJMS, TJPR, TJRS, TJSC, TJMG, TJBA, TJPE, TJCE, TJPA e DJEN/CNJ — Classes 129 (RJ), 128 (RE), 110 (Falência), 12134 (Cautelar Art. 20-B) e Art. 51-A.' },
  { criterio: 'Governança Comercial & Sigilo', detalhe: 'Modo Reunião Client-Safe (Alt+P), separação estrita entre Proposta Externa ao Cliente e IC Memo Interno no .PPTX nativo, e sincronização local portátil (.json) sem exposição de dados sensíveis.' }
];

const BRAZIL_UFS_GEOJSON = {"type": "FeatureCollection", "features": [{"type": "Feature", "properties": {"uf": "AC", "nome": "Acre", "capital": "Rio Branco", "lat": -9.974, "lng": -67.81}, "geometry": {"type": "Polygon", "coordinates": [[[-73.99, -7.35], [-70.5, -7.9], [-66.8, -9.8], [-68.5, -11.1], [-70.9, -11.0], [-72.9, -9.5], [-73.99, -7.35]]]}}, {"type": "Feature", "properties": {"uf": "AM", "nome": "Amazonas", "capital": "Manaus", "lat": -3.119, "lng": -60.021}, "geometry": {"type": "Polygon", "coordinates": [[[-73.8, -4.2], [-69.9, -1.1], [-67.1, 2.0], [-63.9, 2.2], [-60.1, 0.2], [-58.9, -1.5], [-56.2, -2.2], [-57.5, -5.8], [-58.5, -7.8], [-61.5, -8.8], [-65.5, -9.5], [-66.8, -9.8], [-70.5, -7.9], [-73.99, -7.35], [-73.8, -4.2]]]}}, {"type": "Feature", "properties": {"uf": "RR", "nome": "Roraima", "capital": "Boa Vista", "lat": 2.823, "lng": -60.675}, "geometry": {"type": "Polygon", "coordinates": [[[-63.9, 2.2], [-64.5, 4.3], [-60.2, 5.2], [-58.9, 1.5], [-60.1, 0.2], [-63.9, 2.2]]]}}, {"type": "Feature", "properties": {"uf": "PA", "nome": "Pará", "capital": "Belém", "lat": -1.455, "lng": -48.49}, "geometry": {"type": "Polygon", "coordinates": [[[-58.9, 1.5], [-55.9, 2.2], [-54.5, 1.5], [-51.8, -1.2], [-49.8, -0.5], [-46.1, -1.1], [-46.4, -3.5], [-48.5, -5.5], [-49.3, -8.2], [-51.1, -9.8], [-54.8, -9.8], [-57.6, -9.2], [-58.5, -7.8], [-57.5, -5.8], [-56.2, -2.2], [-58.9, -1.5]]]}}, {"type": "Feature", "properties": {"uf": "AP", "nome": "Amapá", "capital": "Macapá", "lat": 0.034, "lng": -51.066}, "geometry": {"type": "Polygon", "coordinates": [[[-54.5, 1.5], [-51.6, 4.2], [-49.9, 1.8], [-51.8, -1.2], [-54.5, 1.5]]]}}, {"type": "Feature", "properties": {"uf": "RO", "nome": "Rondônia", "capital": "Porto Velho", "lat": -8.761, "lng": -63.903}, "geometry": {"type": "Polygon", "coordinates": [[[-66.8, -9.8], [-65.5, -9.5], [-61.5, -8.8], [-60.0, -11.5], [-60.4, -13.5], [-63.5, -13.1], [-65.5, -11.8], [-66.8, -9.8]]]}}, {"type": "Feature", "properties": {"uf": "MT", "nome": "Mato Grosso", "capital": "Cuiabá", "lat": -15.601, "lng": -56.097}, "geometry": {"type": "Polygon", "coordinates": [[[-61.5, -8.8], [-58.5, -7.8], [-57.6, -9.2], [-54.8, -9.8], [-51.1, -9.8], [-50.5, -12.5], [-51.0, -15.5], [-53.1, -17.6], [-56.0, -17.9], [-58.0, -17.6], [-60.2, -15.0], [-60.4, -13.5], [-60.0, -11.5], [-61.5, -8.8]]]}}, {"type": "Feature", "properties": {"uf": "MS", "nome": "Mato Grosso do Sul", "capital": "Campo Grande", "lat": -20.469, "lng": -54.62}, "geometry": {"type": "Polygon", "coordinates": [[[-58.0, -17.6], [-56.0, -17.9], [-53.1, -17.6], [-51.0, -19.5], [-51.8, -21.8], [-54.1, -24.0], [-55.8, -23.8], [-58.1, -22.1], [-57.9, -19.0], [-58.0, -17.6]]]}}, {"type": "Feature", "properties": {"uf": "TO", "nome": "Tocantins", "capital": "Palmas", "lat": -10.184, "lng": -48.333}, "geometry": {"type": "Polygon", "coordinates": [[[-48.5, -5.5], [-46.1, -7.5], [-45.9, -10.5], [-46.5, -12.9], [-50.5, -12.5], [-51.1, -9.8], [-49.3, -8.2], [-48.5, -5.5]]]}}, {"type": "Feature", "properties": {"uf": "GO", "nome": "Goiás", "capital": "Goiânia", "lat": -16.686, "lng": -49.264}, "geometry": {"type": "Polygon", "coordinates": [[[-50.5, -12.5], [-46.5, -12.9], [-46.1, -14.8], [-47.3, -16.2], [-47.5, -18.5], [-51.0, -19.5], [-53.1, -17.6], [-51.0, -15.5], [-50.5, -12.5]]]}}, {"type": "Feature", "properties": {"uf": "DF", "nome": "Distrito Federal", "capital": "Brasília", "lat": -15.797, "lng": -47.891}, "geometry": {"type": "Polygon", "coordinates": [[[-48.2, -15.5], [-47.3, -15.5], [-47.3, -16.1], [-48.2, -16.1], [-48.2, -15.5]]]}}, {"type": "Feature", "properties": {"uf": "MA", "nome": "Maranhão", "capital": "São Luís", "lat": -2.53, "lng": -44.306}, "geometry": {"type": "Polygon", "coordinates": [[[-46.1, -1.1], [-44.2, -2.2], [-41.8, -2.8], [-42.8, -5.5], [-43.5, -7.0], [-45.9, -10.0], [-46.1, -7.5], [-48.5, -5.5], [-46.4, -3.5], [-46.1, -1.1]]]}}, {"type": "Feature", "properties": {"uf": "PI", "nome": "Piauí", "capital": "Teresina", "lat": -5.089, "lng": -42.801}, "geometry": {"type": "Polygon", "coordinates": [[[-41.8, -2.8], [-41.3, -3.0], [-40.5, -5.5], [-40.8, -8.5], [-43.5, -10.8], [-45.9, -10.5], [-45.9, -10.0], [-43.5, -7.0], [-42.8, -5.5], [-41.8, -2.8]]]}}, {"type": "Feature", "properties": {"uf": "CE", "nome": "Ceará", "capital": "Fortaleza", "lat": -3.717, "lng": -38.543}, "geometry": {"type": "Polygon", "coordinates": [[[-41.3, -3.0], [-38.5, -3.5], [-37.2, -4.8], [-38.5, -7.6], [-40.5, -7.5], [-40.5, -5.5], [-41.3, -3.0]]]}}, {"type": "Feature", "properties": {"uf": "RN", "nome": "Rio Grande do Norte", "capital": "Natal", "lat": -5.794, "lng": -35.211}, "geometry": {"type": "Polygon", "coordinates": [[[-37.2, -4.8], [-35.2, -5.1], [-35.0, -6.5], [-38.5, -6.8], [-37.2, -4.8]]]}}, {"type": "Feature", "properties": {"uf": "PB", "nome": "Paraíba", "capital": "João Pessoa", "lat": -7.119, "lng": -34.845}, "geometry": {"type": "Polygon", "coordinates": [[[-38.5, -6.8], [-35.0, -6.5], [-34.8, -7.5], [-37.2, -8.2], [-38.5, -7.6], [-38.5, -6.8]]]}}, {"type": "Feature", "properties": {"uf": "PE", "nome": "Pernambuco", "capital": "Recife", "lat": -8.047, "lng": -34.877}, "geometry": {"type": "Polygon", "coordinates": [[[-40.8, -8.5], [-40.5, -7.5], [-38.5, -7.6], [-37.2, -8.2], [-34.8, -7.5], [-35.1, -9.0], [-38.2, -9.4], [-40.8, -9.5], [-40.8, -8.5]]]}}, {"type": "Feature", "properties": {"uf": "AL", "nome": "Alagoas", "capital": "Maceió", "lat": -9.665, "lng": -35.735}, "geometry": {"type": "Polygon", "coordinates": [[[-38.2, -9.4], [-35.1, -9.0], [-36.2, -10.5], [-38.0, -9.8], [-38.2, -9.4]]]}}, {"type": "Feature", "properties": {"uf": "SE", "nome": "Sergipe", "capital": "Aracaju", "lat": -10.947, "lng": -37.073}, "geometry": {"type": "Polygon", "coordinates": [[[-38.0, -9.8], [-36.2, -10.5], [-37.4, -11.5], [-38.2, -10.8], [-38.0, -9.8]]]}}, {"type": "Feature", "properties": {"uf": "BA", "nome": "Bahia", "capital": "Salvador", "lat": -12.971, "lng": -38.501}, "geometry": {"type": "Polygon", "coordinates": [[[-45.9, -10.5], [-43.5, -10.8], [-40.8, -8.5], [-40.8, -9.5], [-38.2, -9.4], [-38.0, -9.8], [-38.2, -10.8], [-37.4, -11.5], [-38.5, -13.0], [-38.9, -16.0], [-39.2, -18.0], [-41.0, -17.5], [-44.0, -14.8], [-46.1, -14.8], [-46.5, -12.9], [-45.9, -10.5]]]}}, {"type": "Feature", "properties": {"uf": "MG", "nome": "Minas Gerais", "capital": "Belo Horizonte", "lat": -19.916, "lng": -43.934}, "geometry": {"type": "Polygon", "coordinates": [[[-46.1, -14.8], [-44.0, -14.8], [-41.0, -17.5], [-40.8, -18.2], [-41.8, -21.0], [-43.5, -21.9], [-46.5, -22.8], [-48.0, -20.0], [-51.0, -19.5], [-47.5, -18.5], [-47.3, -16.2], [-46.1, -14.8]]]}}, {"type": "Feature", "properties": {"uf": "ES", "nome": "Espírito Santo", "capital": "Vitória", "lat": -20.315, "lng": -40.312}, "geometry": {"type": "Polygon", "coordinates": [[[-41.0, -17.5], [-39.2, -18.0], [-39.8, -20.0], [-40.9, -21.3], [-41.8, -21.0], [-40.8, -18.2], [-41.0, -17.5]]]}}, {"type": "Feature", "properties": {"uf": "RJ", "nome": "Rio de Janeiro", "capital": "Rio de Janeiro", "lat": -22.906, "lng": -43.172}, "geometry": {"type": "Polygon", "coordinates": [[[-43.5, -21.9], [-41.8, -21.0], [-40.9, -21.3], [-41.9, -22.9], [-44.8, -23.3], [-44.6, -22.4], [-43.5, -21.9]]]}}, {"type": "Feature", "properties": {"uf": "SP", "nome": "São Paulo", "capital": "São Paulo", "lat": -23.55, "lng": -46.633}, "geometry": {"type": "Polygon", "coordinates": [[[-51.0, -19.5], [-48.0, -20.0], [-46.5, -22.8], [-44.6, -22.4], [-44.8, -23.3], [-47.9, -25.2], [-49.9, -23.0], [-52.0, -22.5], [-51.8, -21.8], [-51.0, -19.5]]]}}, {"type": "Feature", "properties": {"uf": "PR", "nome": "Paraná", "capital": "Curitiba", "lat": -25.428, "lng": -49.273}, "geometry": {"type": "Polygon", "coordinates": [[[-54.1, -24.0], [-51.8, -21.8], [-52.0, -22.5], [-49.9, -23.0], [-47.9, -25.2], [-48.5, -25.9], [-51.0, -26.5], [-53.8, -26.3], [-54.6, -25.5], [-54.1, -24.0]]]}}, {"type": "Feature", "properties": {"uf": "SC", "nome": "Santa Catarina", "capital": "Florianópolis", "lat": -27.595, "lng": -48.548}, "geometry": {"type": "Polygon", "coordinates": [[[-53.8, -26.3], [-51.0, -26.5], [-48.5, -25.9], [-48.4, -27.8], [-49.6, -29.2], [-51.5, -27.5], [-53.8, -27.2], [-53.8, -26.3]]]}}, {"type": "Feature", "properties": {"uf": "RS", "nome": "Rio Grande do Sul", "capital": "Porto Alegre", "lat": -30.034, "lng": -51.217}, "geometry": {"type": "Polygon", "coordinates": [[[-53.8, -27.2], [-51.5, -27.5], [-49.6, -29.2], [-50.5, -31.0], [-52.1, -32.1], [-53.4, -33.7], [-55.8, -30.8], [-57.6, -30.2], [-56.0, -28.2], [-53.8, -27.2]]]}}]};

let baseStaticNewsItems = [];

// ==========================================================================
// Dynamic Deal Count & Flexible Text Resolver
// ==========================================================================
function getBrazilThreeMonthWindowLabel() {
  const monthAbbr = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  let baseMonthIdx = 9;
  try {
    const iso = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
    const parsedM = parseInt(iso.slice(5, 7), 10);
    if (!isNaN(parsedM) && parsedM >= 1 && parsedM <= 12) baseMonthIdx = parsedM - 1;
  } catch (e) {}
  return `${monthAbbr[baseMonthIdx]}/${monthAbbr[(baseMonthIdx + 1) % 12]}/${monthAbbr[(baseMonthIdx + 2) % 12]}`;
}

function getDynamicCaseCount() {
  if (typeof DEALS_DATA !== 'undefined' && Array.isArray(DEALS_DATA) && DEALS_DATA.length > 0) {
    return DEALS_DATA.length;
  }
  return 0;
}

function getDynamicEnergyCount() {
  if (typeof DEALS_DATA !== 'undefined' && Array.isArray(DEALS_DATA) && DEALS_DATA.length > 0) {
    return DEALS_DATA.filter(d => d.setor_macro === 'Energia & Infraestrutura').length;
  }
  return 0;
}

function resolveDynamicCaseText(str) {
  if (!str || typeof str !== 'string') return str || '';
  const count = getDynamicCaseCount();
  const energyCount = getDynamicEnergyCount();
  const countLabel = (typeof isInitialBootLoading !== 'undefined' && isInitialBootLoading && count === 0) ? '--' : String(count);
  const engLabel = (typeof isInitialBootLoading !== 'undefined' && isInitialBootLoading && count === 0) ? '--' : String(energyCount);
  return str
    .replace(/\{COUNT\}/g, countLabel)
    .replace(/\{ENERGY_COUNT\}/g, engLabel)
    .replace(/\b72\s+Casos\b/g, countLabel + ' Casos')
    .replace(/\b72\s+casos\b/g, countLabel + ' casos')
    .replace(/\b72\s+Grupos\b/g, countLabel + ' Grupos')
    .replace(/\b72\s+grupos\b/g, countLabel + ' grupos')
    .replace(/\b72\s+Leads\b/g, countLabel + ' Leads')
    .replace(/\b72\s+leads\b/g, countLabel + ' leads')
    .replace(/\(72\s+Casos\)/g, '(' + countLabel + ' Casos)')
    .replace(/\(72\s+casos\)/g, '(' + countLabel + ' casos)');
}

function updateDynamicNavCounts() {
  VALKNUT_DATA = DEALS_DATA;
  if (typeof window !== 'undefined') window.VALKNUT_DATA = DEALS_DATA;

  const count = getDynamicCaseCount();
  const stillBooting = typeof isInitialBootLoading !== 'undefined' && isInitialBootLoading && count === 0;

  const setPillVal = (id, val) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (stillBooting) {
      el.textContent = '--';
      el.classList.add('skeleton-shimmer');
    } else {
      el.classList.remove('skeleton-shimmer');
      el.textContent = String(val);
    }
  };

  setPillVal('nav-count-operacao', count);
  setPillVal('nav-count-prazos', count);

  if (typeof isUpiEligible === 'function' && Array.isArray(DEALS_DATA)) {
    setPillVal('nav-count-upis', stillBooting ? '--' : DEALS_DATA.filter(isUpiEligible).length);
  }
  setPillVal('nav-count-energia', stillBooting ? '--' : getDynamicEnergyCount());

  const livePill = document.getElementById('lastUpdateTime');
  if (livePill) {
    if (count > 0) {
      livePill.textContent = 'Base: ' + count + ' ' + (count === 1 ? 'grupo' : 'grupos');
    } else if (typeof initialLoadFailed !== 'undefined' && initialLoadFailed) {
      livePill.textContent = 'Offline • Falha ao carregar base';
    } else {
      livePill.textContent = 'Sincronizando base...';
    }
  }

  if (typeof syncNewsCounters === 'function') {
    syncNewsCounters();
  }
  if (typeof updateBriefingNavBadge === 'function') {
    updateBriefingNavBadge();
  }
  if (typeof updateSourceFreshnessBar === 'function') {
    updateSourceFreshnessBar();
  }
}

const SECTION_CONFIG = {
  operacao: {
    pageTitle: 'Pipeline de Originação & Mandatos',
    pageSubtitle: 'Monitoramento contínuo de empresas em estresse financeiro severo, processos concursais, CRM tático portátil e watchlist prioritária.',
    showFilters: true,
    subtabs: [
      { id: 'all', label: 'Pipeline Consolidado', title: 'Pipeline Consolidado', desc: 'Dados consolidados de petições iniciais (DataJud/DJEN), fatos relevantes CVM e editais de Assembleias Gerais de Debenturistas (AGDs) para originação tática.' },
      { id: 'watchdog', label: 'Creditor-Side & Watchdog', title: 'Estratégia: Creditor-Side & Watchdog de Colateral', desc: 'Casos com alta concentração bancária (CR4 > 60%), disputas de trava fiduciária, comitês de credores e monitoramento independente de fluxo de caixa.' },
      { id: 'dip', label: 'DIP Financing & M&A', title: 'Estratégia: DIP Financing & M&A Distressed (UPIs)', desc: 'Oportunidades de injeção de Dinheiro Novo superprioritário (Art. 69-A a 69-F), leilões de UPIs livres de sucessão (Art. 141) e Sale & Leaseback.' },
      { id: 'consensual', label: 'Consensual & Art. 20-B', title: 'Estratégia: Consensual, Cautelares Art. 20-B & PRE', desc: 'Tutelas cautelares antecedentes, mediações no CEJUSC/CMAASP e Recuperações Extrajudiciais com coleta de quórum qualificado.' },
      { id: 'debentures', label: 'Debêntures, CRAs & FIDCs', title: 'Radar de Mercado de Capitais (DCM): Debêntures, CRAs, CRIs & FIDCs', desc: 'Emissões sob quebra de covenants financeiros, convocações de AGDs (Vórtx, Pentágono, Oliveira Trust) e securitizadoras (Opea, Vert, Virgo).' },
      { id: 'precursor', label: 'Radar Preditivo (Tier 0)', title: 'Motores Pré-Mídia 24/7: CVM IPE + CRA/CRI (Ltda. Fechadas) + ITR Contábil & Grafo QSA', desc: 'Três radares oficiais antecipando reestruturações semanas antes da imprensa: Documentos Eventuais IPE, Devedores Corporativos em Atraso em CRAs/CRIs e Pré-Colapso Contábil ITR.' },
      { id: 'mandatos_crm', label: 'Mandatos Ativos (CRM)', title: 'Mesa Tática de Mandatos & Sincronização P2P entre Sócios (.JSON)', desc: 'Acompanhamento de estágio, sócio líder, follow-up e notas confidenciais combinando Planilha Mestre + Mini-CRM Local exportável.' },
      { id: 'watchlist', label: 'Minha Watchlist (★)', title: 'Minha Watchlist Prioritária (★ Acompanhamento Diário)', desc: 'Casos favoritados localmente pela mesa para acompanhamento imediato de movimentações, assembleias e fatos relevantes.' }
    ]
  },
  noticias: {
    pageTitle: 'Notícias, Waivers & Fatos Relevantes',
    pageSubtitle: 'Radar em 1 clique com links diretos dos veículos, clustering anti-ruído, Waivers, AGDs, Downgrades de Rating e Leilões de UPI.',
    showFilters: false,
    subtabs: [
      { id: 'news_all', label: 'Todas as Notícias & Fatos', title: 'Feed Integrado de Inteligência Concursal & Mercado de Capitais', desc: 'Acompanhamento diário conectado diretamente às Fichas Analíticas (Tear Sheets) dos grupos econômicos monitorados.' },
      { id: 'news_dcm', label: 'Waivers, AGDs & Downgrades Rating', title: 'Eventos de Mercado de Capitais: Debêntures, CRAs, CRIs e Agências de Rating', desc: 'Fatos relevantes CVM, convocações de agentes fiduciários e cortes efetivos de rating (Fitch / S&P / Moody\'s).' },
      { id: 'news_rj', label: 'Pedidos de RJ & Cautelares 20-B', title: 'Ajuizamentos Recentes, Tutelas de Urgência e Decisões de Varas Empresariais', desc: 'Movimentações críticas em processos de Recuperação Judicial e Cautelares Antecedentes.' },
      { id: 'news_upi_falencia', label: 'Leilões de UPI & Falências', title: 'Editais de Alienação Judicial de UPIs e Sentenças de Quebra / Asset Tracing', desc: 'Oportunidades de M&A Distressed livre de sucessão e decretos de falência com arrecadação forense de ativos.' }
    ]
  },
  stakeholders: {
    pageTitle: 'Credores & Players (Bancômetro + Parcerias B2B)',
    pageSubtitle: 'Hub integrado de exposição bancária, agentes fiduciários, securitizadoras, dossiê de bancas jurídicas (Sweet Spot sem FA), AJs e varas.',
    showFilters: false,
    subtabs: [
      { id: 'cred_all', label: 'Bancômetro Geral', title: 'Mapa Geral de Exposição por Instituição Credora', desc: 'Clique em qualquer instituição para filtrar imediatamente todos os processos em que o banco, fundo ou agente fiduciário possui exposição.' },
      { id: 'cred_bancos', label: 'Bancos Privados & Público/Coop', title: 'Exposição Bancária: Privados, Montadoras, Públicos & Cooperativas', desc: 'Presença consolidada e filtrável de Itaú, Bradesco, Santander, Safra, Daycoval, BTG, BB, Caixa, BNDES, Banrisul e sistema cooperativo.' },
      { id: 'cred_dcm', label: 'DCM, Agentes Fiduciários & Securitizadoras', title: 'Hub de Mercado de Capitais: Agentes Fiduciários, Securitizadoras, FIDCs & Tradings', desc: 'Monitoramento integrado de Vórtx, Pentágono, Oliveira Trust, Opea, Vert, Virgo, Reit, Euro, FIDCs e tradings do agronegócio.' },
      { id: 'eco_bancas', label: 'Bancas & Assessores Jurídicos', title: 'Dossiê de Bancas Jurídicas & Oportunidades Sweet Spot sem Assessor Financeiro', desc: 'Volume de passivo assessorado, número de processos, recorte de casos R$ 100M–2,5B para parceria complementar e filtro rápido de carteira.' },
      { id: 'eco_ajs', label: 'Administradores Judiciais (AJs)', title: 'Mapeamento de Administradores Judiciais e Peritos (Art. 51-A)', desc: 'Processos sob gestão de Laspro, Preserva-Ação, Cabezón, Brizola e Japur, Credibilita, Von Saltiél, Valor Judicial, Brasil Trustee e EXM.' },
      { id: 'eco_varas', label: 'Varas Empresariais & Comarcas', title: 'Jurisdições e Varas Especializadas por Volume de Passivo', desc: 'Concentração de casos nas Varas Regionais Empresariais de SP, RJ, Curitiba, Porto Alegre, Caxias do Sul, Cuiabá, Sinop, Rondonópolis e Goiânia.' }
    ]
  },
  upis: {
    pageTitle: 'UPIs & Ativos Distressed',
    pageSubtitle: 'Mapeamento dedicado de Unidades Produtivas Isoladas (UPIs), parques fabris, fazendas, silos, imóveis e carteiras para aquisição livre de sucessão.',
    showFilters: true,
    subtabs: [
      { id: 'upi_all', label: 'Todas as UPIs & Ativos', title: 'Catálogo Consolidado de Ativos & UPIs (Art. 60, 141 e 142 da Lei 11.101/05)', desc: 'Oportunidades mapeadas de aquisição de ativos operacionais, plantas industriais, imóveis rurais e créditos ilíquidos.' },
      { id: 'upi_agro', label: 'Fazendas, Silos & Grãos', title: 'Ativos Reais do Agronegócio: Terras, Silos e Misturadoras', desc: 'Unidades de armazenagem, fazendas em alienação fiduciária e plantas de insumos/biológicos disponíveis para M&A ou Sale & Leaseback.' },
      { id: 'upi_ind', label: 'Parques Fabris & Marcas', title: 'Ativos Industriais, Metalmecânica, Moveleiro e Marcas', desc: 'Leilões judiciais de parques fabris em operação continuada, maquinários e marcas comerciais.' },
      { id: 'upi_imob', label: 'Imóveis, Campi & Concessões', title: 'Ativos Imobiliários, Campi Universitários, Lojas e Infraestrutura', desc: 'Glebas urbanas, condomínios, campi de ensino superior, hospitais e SPEs de concessão/energia.' }
    ]
  },
  prazos: {
    pageTitle: 'Prazos, Stay Period & AGCs ({COUNT} Casos)',
    pageSubtitle: 'Cobertura integral dos {COUNT} casos combinando datas fixadas em edital (AGCs/AGDs/Leilões) e prazos legais automáticos da Lei 11.101/05.',
    showFilters: true,
    subtabs: [
      { id: 'prazos_all', label: 'Cronograma Completo ({COUNT} Casos)', title: 'Linha do Tempo Completa dos {COUNT} Grupos Monitorados (Contagem Regressiva)', desc: 'Todos os {COUNT} casos com data de vencimento calculada ou fixada em edital, ordenada por urgência e com exportação para Google Calendar / Outlook (.ics).' },
      { id: 'prazos_calendario', label: `Grade Mensal Interativa (${getBrazilThreeMonthWindowLabel()})`, title: 'Visão de Calendário Mensal de Eventos Críticos, AGCs, AGDs e Leilões', desc: 'Grade mensal interativa destacando dias com assembleias, leilões de UPIs, mediações CEJUSC e vencimentos de blindagem cautelar.' },
      { id: 'prazos_agc', label: 'AGCs, AGDs & Leilões com Edital', title: 'Eventos com Data Fixada ou Convocação Ativa em Edital (AGCs, AGDs e Leilões)', desc: 'Compromissos concursais iminentes com edital publicado ou data certa nos autos e na CVM.' },
      { id: 'prazos_cautelar', label: 'Janelas Cautelares Art. 20-B (60d)', title: 'Monitoramento de Tutelas Cautelares Antecedentes e Prazos de Plano (Art. 53)', desc: 'Controle estrito do prazo de 60 dias corridos de suspensão de execuções e apresentação do Plano de Recuperação Judicial.' }
    ]
  },
  energia: {
    pageTitle: 'Energia & Infraestrutura (ONS / CCEE / Debêntures Lei 12.431)',
    pageSubtitle: 'Vertical setorial integrando operação horária do SIN, Curtailment por Conjunto Gerador, Potência/Operador ONS e Debêntures Incentivadas CVM.',
    showFilters: false,
    subtabs: [
      { id: 'sin_tempo_real', label: 'SIN & Hidrologia', title: 'Painel Operacional ONS — Geração por Fonte, Carga & Reservatórios (EAR)', desc: 'Curva horária empilhada de geração por fonte (Hidráulica, Térmica, Nuclear, Solar, Eólica e MMGD) comparada à Carga Prevista e Realizada e nível de reservatórios (EAR %).' },
      { id: 'pld_curtailment', label: 'PLD & Curtailment', title: 'Preço de Liquidação das Diferenças (PLD R$/MWh) & Restrição Eólica/Solar (Constrained-off)', desc: 'Monitoramento conjunto de spread horário de PLD entre submercados (CCEE) e cortes de geração renovável (Constrained-off ONS) com impacto sobre ICSD de debêntures.' },
      { id: 'curtailment_usinas', label: '⚡ Usinas & Dívida 12.431 (Top 35)', title: 'Top 35 Complexos em Curtailment Severo + SPEs/Operador ONS & Debêntures Lei 12.431 (CVM)', desc: 'Ponte completa ONS S3 + CVM Ofertas: corte verificado em 30 dias, CEG, MW instalados, Operador ONS (SPE Project Finance vs. Utility) e emissões incentivadas vinculadas.' },
      { id: 'pipeline_energia', label: 'Pipeline Energia & Infra', title: 'Pipeline Dedicado de Special Situations em Energia & Infraestrutura ({ENERGY_COUNT} Casos)', desc: 'Dossiês setoriais destacando Código da Debênture, Agente Fiduciário, Status CCEE, Risco de Caducidade e Corte de Rating por Curtailment/ICSD.' }
    ]
  },
  mercado: {
    pageTitle: 'Mercado, Macro Analytics & Mapa Geográfico',
    pageSubtitle: 'Módulo executivo unificando Cartografia Interativa das 27 UFs, Exposição Setorial, Matriz Quantitativa, Tracking PREs YTD e Curva de Passivo.',
    showFilters: true,
    subtabs: [
      { id: 'geo_all', label: 'Mapa Geográfico Interativo (27 UFs)', title: 'Distribuição Cartográfica Nacional por Estado, Região e Fase Processual', desc: 'Mapa vetorial interativo das 27 UFs do Brasil com filtros regionais rápidos, polos municipais exatos e raio proporcional ao passivo em R$ MM.' },
      { id: 'visao_setorial', label: 'Visão Setorial & Funil', title: 'Concentração Setorial & Funil de Fases Concursais', desc: 'Análise comparativa do passivo acumulado (R$ MM) e volume de processos por Macro-Setor e modalidade da Lei 11.101/05.' },
      { id: 'matriz_setor', label: 'Matriz Quantitativa por Setor', title: 'Scorecard Setorial de Special Situations', desc: 'Tabela analítica de participação percentual, ticket médio, oportunidades de UPI e score forense médio por setor.' },
      { id: 'tracking_pres', label: 'Tracking PREs YTD & Safra MoM', title: 'Tracking de Recuperações Extrajudiciais (YTD 2026) & Safra Mensal de Originação', desc: 'Monitoramento dedicado da aba Tracking PREs YTD (2026) da Planilha Mestre combinado à evolução mensal (MoM) de novos casos e passivo.' },
      { id: 'curva_porte', label: 'Curva de Passivo & Top Deals', title: 'Estratificação por Faixa de Passivo & Maiores Exposições', desc: 'Distribuição dos casos entre Sub-30M, Mid-Market, Upper-Mid, Large Cap e Mega Cases no recorte selecionado.' }
    ]
  },
  precificacao: {
    pageTitle: 'Modelagem Financeira, Sala de Reunião & Proposta Comercial',
    pageSubtitle: 'Honorários com Ratchet/VPL/DIP/UPI, Simuladores de Caixa 13 Semanas e Capacidade ICSD/PGFN, Waterfall, Quórum AGC, Carta-Proposta A4 e Pitch .PPTX Nativo.',
    showFilters: false,
    subtabs: [
      { id: 'calc_haircut', label: '💰 Fee, Ratchet & Tranches', title: 'Calculadora Institucional de Honorários (Retainer, Ratchet Progressivo, VPL, DIP & UPI)', desc: 'Estrutura completa de remuneração com ROI de Economia ao Cliente (Xx), opção de Ratchet em 3 faixas, base em VPL (Amend & Extend), Tranches de DIP/UPI e Escalonamento de Marcos.' },
      { id: 'sim_caixa_13w', label: '📉 Caixa 13 Semanas & DIP', title: 'Simulador de Ruptura de Caixa 13 Semanas, Travas Fiduciárias (Art. 49 §3º) & DIP Sizing', desc: 'Curva semanal comparando queima inercial com retenção em travas bancárias vs. alívio de Standstill/Cautelar Art. 20-B vs. injeção de DIP Superprioritário (Arts. 69-A a 69-F).' },
      { id: 'sim_icsd_pgfn', label: '🧮 Capacidade ICSD & PGFN', title: 'Simulador de Dívida Sustentável (ICSD Alvo) & Transação Tributária PGFN (Lei 13.988/20)', desc: 'Determina matematicamente a dívida sustentável pela geração operacional (EBITDA - Capex - IR), o Haircut ótimo e o ganho na Transação PGFN em até 120 meses.' },
      { id: 'waterfall_classes', label: 'Waterfall (RJ vs. Falência)', title: 'Cascata de Alocação de Valor de Ativos por Classe & Identificação da Classe Fulcrum', desc: 'Comparativo percentual digitável de recuperação por classe (Extraconcursal, Fiscal, Classe I, Classe II, Classe III e Classe IV) em Liquidação Forçada vs. Plano RJ.' },
      { id: 'quorum_agc', label: 'Quórum AGC & Cram Down', title: 'Simulador de Votação em Assembleia Geral de Credores (Art. 45 e Art. 58, §1º)', desc: 'Cálculo interativo de aprovação ordinária por classe (Cabeça e Valor), requisitos cumulativos de Cram Down e posição de bloqueio.' },
      { id: 'benchmarks_setor', label: 'Benchmarks Setoriais', title: 'Tabela de Referência de Mercado: % de Haircut e % de Recuperação por Macro-Setor', desc: 'Parâmetros médios observados nos {COUNT} casos monitorados para calibragem rápida de propostas, modelagem de planos e avaliação de colateral.' },
      { id: 'mandate_letter', label: '📝 Carta-Proposta (A4 PDF)', title: 'Gerador de Carta-Proposta Formal / Term Sheet de Mandato (Folha A4 Timbrada)', desc: 'Minuta executiva pronta para assinatura (Escopo em 3 Fases, Tabela de Remuneração, Proteção Extraconcursal Art. 84, Tail Period, Não-Sobreposição Jurídica e NDA).' },
      { id: 'pitch_pptx', label: '📊 Estúdio Pitch (.PPTX + 16:9)', title: 'Estúdio Ao Vivo 16:9 & Exportador Nativo PowerPoint (.PPTX — Modo Cliente vs. IC Memo)', desc: 'Apresentação widescreen com Tabelas e Gráficos Nativos (Waterfall + Debt Bridge + Precedentes), Tombstones Setoriais Anonimizados e Modo Tela Cheia para reuniões.' }
    ]
  }
};


const CITY_COORDINATES = {
  'Buritis,MG': [-15.6178, -46.4233],
  'Pinhais,PR': [-25.4344, -49.1925],
  'São José dos Pinhais,PR': [-25.5349, -49.2063],
  'Guarapuava,PR': [-25.3907, -51.4628],
  'Tangará da Serra,MT': [-14.6225, -57.4933],
  'Novo Horizonte do Norte,MT': [-11.4119, -57.3508],
  'Guiratinga,MT': [-16.3475, -53.7583],
  'Vila Rica,MT': [-10.0117, -51.1164],
  'São Paulo,SP': [-23.5505, -46.6333],
  'Guarulhos,SP': [-23.4543, -46.5337],
  'Barueri,SP': [-23.5105, -46.8761],
  'São Bernardo do Campo,SP': [-23.6944, -46.5654],
  'São Caetano do Sul,SP': [-23.6229, -46.5552],
  'Campinas,SP': [-22.9099, -47.0626],
  'Sorocaba,SP': [-23.5015, -47.4526],
  'Piracicaba,SP': [-22.7253, -47.6492],
  'Limeira,SP': [-22.5644, -47.4017],
  'Salto,SP': [-23.2008, -47.2869],
  'Olímpia,SP': [-20.7381, -48.9142],
  'Cotia,SP': [-23.6022, -46.9189],
  'São José do Rio Preto,SP': [-20.8113, -49.3758],
  'Penápolis,SP': [-21.4197, -50.0775],
  'Luiziânia,SP': [-21.6756, -50.3267],
  'Santa Cruz do Rio Pardo,SP': [-22.8989, -49.6328],
  'Rio de Janeiro,RJ': [-22.9068, -43.1729],
  'Nilópolis,RJ': [-22.8058, -43.4189],
  'Belford Roxo,RJ': [-22.7642, -43.3992],
  'São João da Barra,RJ': [-21.6403, -41.0514],
  'Belo Horizonte,MG': [-19.9167, -43.9345],
  'Patos de Minas,MG': [-18.5789, -46.5181],
  'Sete Lagoas,MG': [-19.4658, -44.2467],
  'Montes Claros,MG': [-16.735, -43.8617],
  'Vitória,ES': [-20.3155, -40.3128],
  'Viana,ES': [-20.3906, -40.4958],
  'Curitiba,PR': [-25.4284, -49.2733],
  'Londrina,PR': [-23.3045, -51.1696],
  'Maringá,PR': [-23.421, -51.9331],
  'Porto Alegre,RS': [-30.0346, -51.2177],
  'Pelotas,RS': [-31.7654, -52.3376],
  'Santa Rosa,RS': [-27.8708, -54.4814],
  'Marcelino Ramos,RS': [-27.4619, -51.9056],
  'Novo Hamburgo,RS': [-29.6783, -51.1306],
  'Caxias do Sul,RS': [-29.1678, -51.1794],
  'Canoas,RS': [-29.9177, -51.1836],
  'Passo Fundo,RS': [-28.2628, -52.4067],
  'Ibirubá,RS': [-28.6275, -53.0897],
  'Esteio,RS': [-29.8525, -51.1828],
  'Florianópolis,SC': [-27.5954, -48.548],
  'Joinville,SC': [-26.3044, -48.8464],
  'Jaraguá do Sul,SC': [-26.4853, -49.0667],
  'Araquari,SC': [-26.37, -48.7222],
  'Cuiabá,MT': [-15.601, -56.0974],
  'Sinop,MT': [-11.8608, -55.5097],
  'Primavera do Leste,MT': [-15.5586, -54.2961],
  'Rondonópolis,MT': [-16.4674, -54.6368],
  'Nova Bandeirantes,MT': [-9.8653, -57.8578],
  'Sorriso,MT': [-12.5428, -55.7214],
  'Dourados,MS': [-22.2211, -54.8056],
  'Sidrolândia,MS': [-20.9317, -54.9614],
  'Ponta Porã,MS': [-22.5361, -55.7256],
  'Goiânia,GO': [-16.6869, -49.2648],
  'Mineiros,GO': [-17.5694, -52.5511],
  'Vila Boa,GO': [-15.0383, -47.0589],
  'Flores de Goiás,GO': [-14.4486, -47.0503],
  'Itaberaí,GO': [-16.0203, -49.8092],
  'Salvador,BA': [-12.9714, -38.5014],
  'Recife,PE': [-8.0476, -34.877],
  'Fortaleza,CE': [-3.7172, -38.5433],
  'Caucaia,CE': [-3.736, -38.6531],
  'Teresina,PI': [-5.0892, -42.8016],
  'São Luís,MA': [-2.5307, -44.3068],
  'Itinga do Maranhão,MA': [-4.4503, -47.5256],
  'Belém,PA': [-1.4558, -48.4902],
  'Redenção,PA': [-8.0258, -50.0317],
  'Ananindeua,PA': [-1.3656, -48.3744],
  'Paragominas,PA': [-2.9972, -47.3533],
  'Palmas,TO': [-10.1844, -48.3336],
  'Araguacema,TO': [-8.8086, -49.5564],
  'Manaus,AM': [-3.119, -60.0217],
  'Laranjal Paulista,SP': [-23.0497, -47.8367],
  'São Manuel,SP': [-22.7311, -48.5706],
  'Medianeira,PR': [-25.2953, -54.0939],
  'Campo Largo,PR': [-25.4594, -49.5275],
  'São Gabriel,RS': [-30.3364, -54.3200],
  'Parobé,RS': [-29.6286, -50.8350],
  'Natal,RN': [-5.7945, -35.2110],
  'Porangatu,GO': [-13.4408, -49.1486],
  'Jataí,GO': [-17.8814, -51.7144],
  'Maracaju,MS': [-21.6144, -55.1683],
  'Campo Grande,MS': [-20.4697, -54.6201],
  'Paranatinga,MT': [-14.4319, -54.0511],
  'Formoso,BA': [-11.0489, -45.1931],
  'Formoso do Rio Preto,BA': [-11.0489, -45.1931],
  'João Pessoa,PB': [-7.1195, -34.8450],
  'Maceió,AL': [-9.6658, -35.7353],
  'Aracaju,SE': [-10.9472, -37.0731],
  'Porto Velho,RO': [-8.7619, -63.9039],
  'Rio Branco,AC': [-9.9754, -67.8249],
  'Macapá,AP': [0.0349, -51.0694],
  'Boa Vista,RR': [2.8235, -60.6758],
  'Santo André,SP': [-23.6639, -46.5383],
  'Aparecida do Taboado,MS': [-20.0867, -51.0939],
  'Jaborandi,BA': [-13.6197, -44.4328],
  'Cáceres,MT': [-16.0764, -57.6817],
  'Itapira,SP': [-22.4358, -46.8222],
  'Sacramento,MG': [-19.8653, -47.4400],
  'Três Lagoas,MS': [-20.7847, -51.7008],
  'Coribe,BA': [-13.8286, -44.4536],
  'Alta Floresta,MT': [-9.8756, -56.0861],
  'Campo Verde,MT': [-15.5450, -55.1625],
  'Alto Boa Vista,MT': [-11.6739, -51.3858],
  'Uberlândia,MG': [-18.9186, -48.2772],
  'Nova Era,MG': [-19.7542, -43.0378],
  'Bom Jesus,RS': [-28.6686, -50.4167],
  'Brusque,SC': [-27.0977, -48.9107],
  'Timbó,SC': [-26.8233, -49.2717],
  'Schroeder,SC': [-26.4125, -49.0731],
  'Tijucas,SC': [-27.2414, -48.6336],
  'Gurupi,TO': [-11.7292, -49.0686],
  'Barretos,SP': [-20.5572, -48.5678],
  'Palmares,PE': [-8.6842, -35.5892],
  'Corumbá,MS': [-19.0089, -57.6511],
  'Perdões,MG': [-21.0908, -45.0914],
  'Teixeira de Freitas,BA': [-17.5350, -39.7419],
  'Paranaguá,PR': [-25.5205, -48.5095]
};

let _cityCoordNormalizedIndex = null;
function lookupCityCoordinates(cidade, uf) {
  if (!cidade || !uf) return null;
  const directKey = `${String(cidade).trim()},${String(uf).trim().toUpperCase()}`;
  if (CITY_COORDINATES[directKey]) return CITY_COORDINATES[directKey];
  if (!_cityCoordNormalizedIndex) {
    _cityCoordNormalizedIndex = new Map();
    Object.entries(CITY_COORDINATES).forEach(([k, coord]) => {
      const normK = k.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
      _cityCoordNormalizedIndex.set(normK, coord);
    });
  }
  const normTarget = directKey.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
  return _cityCoordNormalizedIndex.get(normTarget) || null;
}

const UF_TO_REGION = {
  'SP': 'Sudeste', 'RJ': 'Sudeste', 'MG': 'Sudeste', 'ES': 'Sudeste',
  'PR': 'Sul', 'SC': 'Sul', 'RS': 'Sul',
  'MT': 'Centro-Oeste', 'MS': 'Centro-Oeste', 'GO': 'Centro-Oeste', 'DF': 'Centro-Oeste',
  'BA': 'Nordeste', 'PE': 'Nordeste', 'CE': 'Nordeste', 'RN': 'Nordeste', 'PB': 'Nordeste',
  'AL': 'Nordeste', 'SE': 'Nordeste', 'MA': 'Nordeste', 'PI': 'Nordeste',
  'AM': 'Norte', 'PA': 'Norte', 'RO': 'Norte', 'TO': 'Norte', 'AC': 'Norte', 'AP': 'Norte', 'RR': 'Norte'
};

const TICKER_MAP = {
  'Aeris Energy': 'AERI3',
  'Alliança Saúde': 'AALR3',
  'Raízen': 'RAIZ4',
  'Paranapanema': 'PMAM3',
  'OSX Brasil': 'OSXB3',
  'Lupatech': 'LUPA3',
  'Grupo Pão de Açúcar': 'PCAR3',
  'Oncoclínicas': 'ONCO3',
  'Braskem': 'BRKM5',
  'Fertilizantes Heringer': 'FHER3',
  'Grupo Toky': 'MBLY3',
  'AgroGalaxy': 'AGXY3',
  'GDS Subholding': 'GDSS11',
  'Casas Bahia': 'BHIA3',
  'Gol': 'GOLL4',
  'Ambipar': 'AMBP3',
  'Portobello': 'PTBL3'
};

// Helper de Data e Hora no Fuso Horário Oficial de Brasília (America/Sao_Paulo)
function getBrazilTodayIso() {
  try {
    return new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
  } catch (e) {
    const d = new Date(Date.now() - 3 * 60 * 60 * 1000);
    return d.toISOString().slice(0, 10);
  }
}

function formatBrazilNowDateTime() {
  try {
    const parts = new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).formatToParts(new Date());
    const map = {};
    parts.forEach(p => { map[p.type] = p.value; });
    if (map.day && map.month && map.year) {
      const hh = map.hour === '24' ? '00' : (map.hour || '12');
      return `${map.day}/${map.month}/${map.year} ${hh}:${map.minute || '00'}`;
    }
  } catch (e) {}
  const brt = new Date(Date.now() - 3 * 3600 * 1000);
  return `${String(brt.getUTCDate()).padStart(2, '0')}/${String(brt.getUTCMonth() + 1).padStart(2, '0')}/${brt.getUTCFullYear()} ${String(brt.getUTCHours()).padStart(2, '0')}:${String(brt.getUTCMinutes()).padStart(2, '0')}`;
}

// Application State
let currentMainSection = 'operacao';
let currentSubTab = 'all';
let currentProcessType = '';
let currentUf = '';
let currentSetor = '';
let currentPorte = '';
const DEFAULT_SORT = 'inclusao_desc';
let currentSort = DEFAULT_SORT;
let userHasCustomSort = false;
let _pipelineResizeObserver = null;
let _pipelineWinResizeBound = false;
let searchTerm = '';
let searchDebounceTimer = null;
let passivoCutoffDebounceTimer = null;
let viewMode = 'table';
let currentPage = 1;
let pageSize = 50;

// Dynamic Passivo Floor & Ceiling (R$ MM)
let minPassivoMM = 30;
let maxPassivoMM = null;
let activeQuickToggle = 'all';

// Structured Entity Filter State (Ecossistema / Bancômetro / UF)
let activeEntityFilter = null; // { label: string, category: string, dealIds: Set<string> }
const entityFilterRegistry = new Map();

// Backend Router Capability & Initial Load State
let gasSupportsActionRouter = null; // null = unknown, true = v5.0 router, false = legacy single-sheet
let initialLoadFailed = false;
let isInitialBootLoading = true;

// v5.0 Watchlist, Stakeholder Sub-Filter & Regional Map Filter States
const WATCHLIST_STORAGE_KEY = 'vk_watchlist_ids_v1';
let watchlistDealIds = new Set();
let stakeholderBankSubFilter = 'all'; // 'all' | 'cred_privados' | 'cred_publicos'
let currentMapRegionFilter = 'all'; // 'all' | 'Sudeste' | 'Sul' | 'Centro-Oeste' | 'NorteNordeste'

// Map & Charts State
let leafletMapInstance = null;
let leafletGeoJsonLayer = null;
let leafletMarkersLayer = null;
let leafletCapitalsLayer = null;
let currentModalItem = null;
let currentModalTab = 'visao';
let activeCharts = [];
let pendingChartTimers = [];

// News Filter State
let newsSourceFilter = '';
let newsSetorFilter = '';
let newsCategoriaFilter = '';
let newsSearchQuery = '';
let newsSearchDebounceTimer = null;
let newsScopeFilter = 'all'; // 'all' | 'mercado' | 'pipeline' | 'cvm'
let liveRssNewsItems = [];
let newsFeedSyncStatus = 'Sincronizando Planilha & RSS Distressed Debt...';

// Energy Live Telemetry State (ONS AWS S3 OpenData + CCEE Oficial)
let liveEnergyData = null;
let userManuallySelectedSinDate = false;
let energyTelemetryStatus = 'Sincronizando ONS AWS OpenData & CCEE...';
let energyLastSyncTime = formatBrazilNowDateTime();
let energyLiveOverrides = {};

// Energy SIN Panel State (Inicializado automaticamente na última data consolidada do ONS)
let selectedSinSubmarket = 'SIN';
let selectedSinDate = getBrazilTodayIso();
let upiSortMode = 'valuation_desc';

// v5.0 Module States — Calculadora de Honorários (Success Fee & Retainer)
let selectedModelDealId = 1;
let selectedTier0CalcTarget = null;
let modelCustomPassivo = 1000;
let modelHaircutPct = 55;
let modelSecondaryDiscountPct = 35;
let modelFeeBasis = 'passivo_total'; // 'passivo_total' | 'haircut_economia' | 'credito_recuperado'
let modelMandateMonths = 12;
let modelRetainerOffsetPct = 50;
let modelEvAtivos = 550;
let modelLiqDiscountPct = 40;
let pitchCreditorExposureMM = 200;
let pitchMandateType = 'Debtor-Side / Financial Advisory & Turnaround';
let pitchTargetRecipient = 'Conselho de Administração / Diretoria Financeira ou Comitê de Credores';
let pitchRetainerMensal = 95;
let pitchSuccessFeePct = 2.0;

// AGC Quorum State (Art. 45 & Art. 58 §1º — Cabeça e Valor)
let agcVotes = {
  c1_val_yes: 85, c1_head_yes: 85,
  c2_val_yes: 62, c2_head_yes: 60,
  c3_val_yes: 46, c3_head_yes: 54,
  c4_val_yes: 72, c4_head_yes: 72
};

// Calendar State
let calSelectedMonth = getBrazilTodayIso().slice(0, 7);
let calFilterUrgency = '';
let calFilterMarcoType = '';

// Side-by-Side Case Comparator (Comps) State (up to 4 deals)
let selectedCompIds = [];

let lastNewsAutoSyncTs = 0;
let sheetLiveNewsItems = [];
const STATIC_BUNDLE_VERSION = '20261229v74';
let curatedBaseReadyPromise = null;
let hasHydratedFromLiveSheet = false;
let liveLeadsData = null;
const runtimeQsaCache = {};
let curtailmentPlantFonteFilter = 'all';
let cvmTier0SignalFilter = 'all';
let cvmTier0OnlyNew = false;
let currentOutreachPersona = 'credor';

// v7.0 States — Ratchet/VPL/Tranches, 13-Week Cash, ICSD/PGFN, Pitch Deck Mode, Client-Safe & Mini-CRM
let modelUseRatchet = false;
let modelRatchetT1Pct = 1.5;
let modelRatchetT2Pct = 2.5;
let modelRatchetT3Pct = 3.5;
let modelNpvGainPct = 42;
let modelSigningFeeMil = 0;
let modelDipFeePct = 0;
let modelDipTargetMM = 80;
let modelUpiFeePct = 0;
let modelUpiTargetMM = 180;
let modelMilestoneStandstillPct = 25;

let sim13wState = {
  caixaInicialMM: 38,
  geracaoOperSemMM: 6.5,
  servicoDividaSemMM: 9.2,
  travaRecebiveisPct: 35,
  semanaStandstill: 3,
  dipChequeMM: 65,
  semanaDip: 5,
  valorColateralDipMM: 130
};

let simIcsdState = {
  ebitdaNormMM: 140,
  capexManutMM: 32,
  aliquotaIrPct: 24,
  custoPosPlanoPct: 12.5,
  icsdAlvo: 1.30,
  prazoAmortAnos: 8,
  descontoPgfnPct: 58,
  prazoPgfnMeses: 120
};

let pitchDeckMode = 'client_external'; // 'client_external' | 'internal_ic'
let pitchActiveSlideIdx = 0;
let isClientSafeMode = false;
let isMorningBriefingOpen = false;
let ecoOnlyWithoutFaSweetSpot = false;
let _memoCombinedNews = null;
let _memoCombinedNewsKey = '';

const TACTICAL_CRM_STORAGE_KEY = 'vk_tactical_crm_v1';
const BRIEFING_SEEN_STORAGE_KEY = 'vk_briefing_seen_v1';
const TOMBSTONES_STORAGE_KEY = 'vk_tombstones_v1';
const DEFAULT_ANONYMIZED_TOMBSTONES = [
  { setor: 'Energia & Infraestrutura', porte: 'R$ 1,2 Bi', estrutura: 'Reperfilamento Extrajudicial de Debêntures Lei 12.431, Standstill de Conta Reserva & Reequilíbrio de ICSD' },
  { setor: 'Agronegócio & Bioenergia', porte: 'R$ 850 MM', estrutura: 'Estruturação de DIP Superprioritário (Art. 69-A), Liberação de Travas de CPR/Recebíveis & Alongamento Sindicalizado' },
  { setor: 'Indústria & Logística', porte: 'R$ 620 MM', estrutura: 'Assessoria Debtor-Side em RJ, Alienação de UPI Livre de Sucessão (Art. 141) & Transação Tributária PGFN (62% Deságio)' },
  { setor: 'Saúde, Varejo & Serviços', porte: 'R$ 1,5 Bi', estrutura: 'Mandato Creditor-Side & Watchdog Independente de Caixa 13 Semanas p/ Pool de Bancos e Debenturistas' }
];

function decodeHtmlEntities(str) {
  if (!str) return '';
  let out = String(str);
  for (let pass = 0; pass < 2; pass++) {
    out = out
      .replace(/&amp;(nbsp|quot|apos|ndash|mdash|lt|gt|#\d+|#x[0-9a-f]+);/gi, '&$1;')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&#039;|&apos;/gi, "'")
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&#8211;|&ndash;/gi, '–')
      .replace(/&#8212;|&mdash;/gi, '—')
      .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
        const cp = parseInt(hex, 16);
        return (!isNaN(cp) && cp > 0 && cp <= 0x10ffff) ? String.fromCodePoint(cp) : '';
      })
      .replace(/&#(\d+);/g, (_, dec) => {
        const cp = Number(dec);
        return (!isNaN(cp) && cp > 0 && cp <= 0x10ffff) ? String.fromCodePoint(cp) : '';
      });
  }
  return out
    .replace(/\u00a0/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function loadWatchlistFromStorage() {
  try {
    const raw = localStorage.getItem(WATCHLIST_STORAGE_KEY);
    if (!raw) return;
    const arr = JSON.parse(raw);
    if (Array.isArray(arr)) {
      watchlistDealIds = new Set(arr.map(Number).filter(n => !isNaN(n) && n > 0));
    }
  } catch (e) {}
}

function saveWatchlistToStorage() {
  try {
    localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify([...watchlistDealIds]));
  } catch (e) {}
}

function isDealWatchlisted(dealId) {
  return watchlistDealIds.has(Number(dealId));
}

function syncModalWatchlistButton(dealId) {
  const btn = document.getElementById('modalWatchlistBtn');
  if (!btn) return;
  const active = isDealWatchlisted(dealId);
  btn.classList.toggle('active', active);
  btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  btn.textContent = active ? '★ Na Watchlist' : '☆ Favoritar';
  btn.title = active ? 'Remover da Minha Watchlist' : 'Adicionar à Minha Watchlist';
}

function toggleWatchlistDeal(dealId, evt) {
  if (evt && typeof evt.stopPropagation === 'function') {
    evt.stopPropagation();
  }
  const targetId = dealId !== undefined && dealId !== null ? Number(dealId) : (currentModalItem ? Number(currentModalItem.id) : 0);
  if (!targetId || isNaN(targetId)) return;
  const dealObj = DEALS_DATA.find(d => Number(d.id) === targetId);
  const label = dealObj ? dealObj.empresa : `Caso #${targetId}`;
  if (watchlistDealIds.has(targetId)) {
    watchlistDealIds.delete(targetId);
    showToast(`Removido da Minha Watchlist: ${label}`);
  } else {
    watchlistDealIds.add(targetId);
    showToast(`★ Adicionado à Minha Watchlist: ${label}`);
  }
  saveWatchlistToStorage();
  if (currentModalItem && Number(currentModalItem.id) === targetId) {
    syncModalWatchlistButton(targetId);
  }
  renderSubTabs();
  if (currentMainSection === 'operacao') {
    renderSectionContent();
  }
}

function normalizeLegacySectionAndSub(secRaw, subRaw) {
  let sec = String(secRaw || 'operacao').trim();
  let sub = subRaw ? String(subRaw).trim() : '';

  stakeholderBankSubFilter = 'all';
  currentMapRegionFilter = 'all';

  if (sec === 'bancometro') {
    sec = 'stakeholders';
    if (sub === 'cred_privados') {
      stakeholderBankSubFilter = 'cred_privados';
      sub = 'cred_bancos';
    } else if (sub === 'cred_publicos') {
      stakeholderBankSubFilter = 'cred_publicos';
      sub = 'cred_bancos';
    } else if (sub === 'cred_dcm') {
      sub = 'cred_dcm';
    } else {
      sub = 'cred_all';
    }
  } else if (sec === 'ecossistema') {
    sec = 'stakeholders';
    if (sub === 'eco_fiduciarios') {
      sub = 'cred_dcm';
    } else if (sub === 'eco_aj') {
      sub = 'eco_ajs';
    } else if (sub !== 'eco_bancas' && sub !== 'eco_ajs' && sub !== 'eco_varas') {
      sub = 'eco_bancas';
    }
  } else if (sec === 'dashboards') {
    if (sub === 'benchmarks_setor') {
      sec = 'precificacao';
      sub = 'benchmarks_setor';
    } else {
      sec = 'mercado';
      if (!['visao_setorial', 'matriz_setor', 'tracking_pres', 'curva_porte'].includes(sub)) {
        sub = 'visao_setorial';
      }
    }
  } else if (sec === 'mapa') {
    sec = 'mercado';
    if (sub === 'geo_Sudeste') currentMapRegionFilter = 'Sudeste';
    else if (sub === 'geo_Sul') currentMapRegionFilter = 'Sul';
    else if (sub === 'geo_Centro-Oeste') currentMapRegionFilter = 'Centro-Oeste';
    else if (sub === 'geo_NorteNordeste') currentMapRegionFilter = 'NorteNordeste';
    else currentMapRegionFilter = 'all';
    sub = 'geo_all';
  } else if (sec === 'energia' && sub) {
    if (sub === 'pld_horario' || sub === 'risco_curtailment') sub = 'pld_curtailment';
    else if (sub === 'hidrologia_ena' || sub === 'outorgas_aneel') sub = 'sin_tempo_real';
  }

  if (!SECTION_CONFIG[sec]) sec = 'operacao';
  const cfg = SECTION_CONFIG[sec] || SECTION_CONFIG.operacao;
  const resolvedSub = (sub && cfg.subtabs.some(s => s.id === sub)) ? sub : cfg.subtabs[0].id;
  return { sec, sub: resolvedSub };
}

function shouldShowFilterConsole(secId, subId) {
  if (secId === 'operacao') {
    return subId !== 'mandatos_crm';
  }
  if (secId === 'mercado') {
    return subId === 'geo_all';
  }
  const cfg = SECTION_CONFIG[secId];
  return Boolean(cfg && cfg.showFilters);
}

// ==========================================================================
// On-Demand CDN Lazy Script Loader (SheetJS .xlsx & PptxGenJS .pptx)
// ==========================================================================
const SHEETJS_PRIMARY_URL = 'https://cdn.sheetjs.com/xlsx-0.20.2/package/dist/xlsx.full.min.js';
const SHEETJS_PRIMARY_SRI = 'sha384-gx12pQMMYnabkTgbCHqqrT65RwDnXI/f/dU2H9JUmT0KUeiMF5bf+yroQBmX0Nuk';
const SHEETJS_FALLBACK_URL = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
const SHEETJS_FALLBACK_SRI = 'sha384-vtjasyidUo0kW94K5MXDXntzOJpQgBKXmE7e2Ga4LG0skTTLeBi97eFAXsqewJjw';
const PPTXGEN_CDN_URL = 'https://cdn.jsdelivr.net/npm/pptxgenjs@3.12.0/dist/pptxgen.bundle.js';
const PPTXGEN_CDN_SRI = 'sha384-Cck14aA9cifjYolcnjebXRfWGkz5ltHMBiG4px/j8GS+xQcb7OhNQWZYyWjQ+UwQ';
const _externalScriptPromises = new Map();

function loadExternalScriptOnce(src, integrity) {
  if (!src || !integrity) return Promise.reject(new Error('Missing script src or SRI integrity hash'));
  if (_externalScriptPromises.has(src)) {
    return _externalScriptPromises.get(src);
  }
  const p = new Promise((resolve, reject) => {
    if (typeof document === 'undefined' || !document.head) {
      reject(new Error('DOM unavailable'));
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.integrity = integrity;
    script.crossOrigin = 'anonymous';
    script.onload = () => resolve(true);
    script.onerror = () => {
      _externalScriptPromises.delete(src);
      try { script.remove(); } catch (e) {}
      reject(new Error(`Failed to load ${src}`));
    };
    document.head.appendChild(script);
  });
  _externalScriptPromises.set(src, p);
  return p;
}

async function ensureSheetJsLoaded() {
  if (typeof XLSX !== 'undefined') return true;
  showToast('Carregando motor Excel (.xlsx)...');
  try {
    await loadExternalScriptOnce(SHEETJS_PRIMARY_URL, SHEETJS_PRIMARY_SRI);
  } catch (primaryErr) {
    await loadExternalScriptOnce(SHEETJS_FALLBACK_URL, SHEETJS_FALLBACK_SRI);
  }
  return typeof XLSX !== 'undefined';
}

async function ensurePptxGenLoaded() {
  if (typeof PptxGenJS !== 'undefined') return true;
  showToast('Carregando motor PowerPoint (.pptx)...');
  try {
    await loadExternalScriptOnce(PPTXGEN_CDN_URL, PPTXGEN_CDN_SRI);
  } catch (e) {
    return false;
  }
  return typeof PptxGenJS !== 'undefined';
}

function isRecentNewsDate(dataHoraStr, maxAgeDays = 75) {
  const ts = parseNewsTimestamp(dataHoraStr);
  if (!ts || ts <= 0) return false;
  const dt = new Date(ts);
  if (dt.getFullYear() < 2026) return false;
  const ageMs = Date.now() - ts;
  if (ageMs > maxAgeDays * 24 * 60 * 60 * 1000) return false;
  return true;
}

function sanitizeIncomingStaticNewsItem(it) {
  if (!it || !it.titulo || isBlockedEntityToken(it.titulo) || isBlockedEntityToken(it.empresa_nome)) return null;
  const cleanFonte = decodeHtmlEntities(it.fonte || '');
  const normalizedFonte = String(cleanFonte || '').trim().toUpperCase() === 'PIPELINE' ? 'Pipeline Valor' : cleanFonte;
  const cleanEmpresa = decodeHtmlEntities(it.empresa_nome || '').trim();
  const copy = {
    ...it,
    titulo: decodeHtmlEntities(it.titulo),
    resumo: decodeHtmlEntities(it.resumo || ''),
    fonte: normalizedFonte,
    empresa_nome: cleanEmpresa || (normalizedFonte ? `Radar Ao Vivo // ${normalizedFonte}` : 'Radar de Mercado')
  };
  return copy;
}

function isGoogleNewsUrl(url) {
  const s = String(url || '').trim().toLowerCase();
  return /^https?:\/\/news\.google\.com(?:\/|$|\?)/i.test(s);
}

function extractCleanDomain(url) {
  try {
    const host = new URL(String(url || '').trim()).hostname.toLowerCase();
    return host.replace(/^www\./, '');
  } catch (e) {
    return '';
  }
}

function dedupeSanitizedNewsArray(itemsArr) {
  const merged = [];
  const seenByKey = new Map();
  (itemsArr || []).forEach(raw => {
    const clean = sanitizeIncomingStaticNewsItem(raw);
    if (!clean) return;
    const key = String(clean.titulo || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 80);
    if (!key) return;
    if (!seenByKey.has(key)) {
      seenByKey.set(key, clean);
      merged.push(clean);
    } else {
      const existing = seenByKey.get(key);
      const existingIsGnews = !existing.url || isGoogleNewsUrl(existing.url);
      const candidateIsDirect = Boolean(clean.url) && !isGoogleNewsUrl(clean.url);
      if (existingIsGnews && candidateIsDirect) {
        existing.url = clean.url;
      }
      if (!existing.source_url && clean.source_url && !isGoogleNewsUrl(clean.source_url)) {
        existing.source_url = clean.source_url;
      }
      if (!existing.deal_id && clean.deal_id) {
        existing.deal_id = clean.deal_id;
      }
    }
  });
  return merged;
}

async function fetchLiveNewsJson(cacheBust = false) {
  const localUrl = cacheBust ? `./live-news.json?_cb=${Date.now()}` : `./live-news.json?v=${STATIC_BUNDLE_VERSION}`;
  const rawGhUrl = 'https://raw.githubusercontent.com/jmtddr/valknut-radar/main/live-news.json';

  const extractArr = val => {
    if (!val) return [];
    if (Array.isArray(val)) return val;
    return Array.isArray(val.items) ? val.items : [];
  };

  const [localRes, rawGhRes] = await Promise.allSettled([
    fetchWithTimeout(localUrl, {}, 8000).then(r => (r && r.ok ? r.json() : [])),
    fetchWithTimeout(rawGhUrl, {}, 5000).then(r => (r && r.ok ? r.json() : [])).catch(() => [])
  ]);

  const ghItems = rawGhRes.status === 'fulfilled' ? extractArr(rawGhRes.value) : [];
  const localItems = localRes.status === 'fulfilled' ? extractArr(localRes.value) : [];

  // Prefer local release bundle first so curated items and fresh v5.0 entities match deterministically, then merge new Actions items
  return dedupeSanitizedNewsArray([...localItems, ...ghItems]);
}

const ENERGY_SNAPSHOT_STORAGE_KEY = 'vk_live_energy_v5';

function applyLiveEnergyPayload(energyObj, persistStorage = true) {
  if (!energyObj || typeof energyObj !== 'object' || !energyObj.history || !energyObj.reference_date) {
    return false;
  }
  liveEnergyData = energyObj;
  if (!userManuallySelectedSinDate || !energyObj.history[selectedSinDate]) {
    selectedSinDate = energyObj.reference_date;
  }
  energyLastSyncTime = energyObj.updated_at_br || formatBrazilNowDateTime();
  energyTelemetryStatus = 'Telemetria Oficial ONS AWS OpenData + CCEE Sincronizada';
  if (persistStorage) {
    try {
      localStorage.setItem(ENERGY_SNAPSHOT_STORAGE_KEY, JSON.stringify(energyObj));
    } catch (e) {}
  }
  return true;
}

function restoreEnergySnapshotFromStorage() {
  try {
    const raw = localStorage.getItem(ENERGY_SNAPSHOT_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return applyLiveEnergyPayload(parsed, false);
  } catch (e) {
    return false;
  }
}

const LEADS_SNAPSHOT_STORAGE_KEY = 'vk_live_leads_v6';

const MOCK_TIER0_CNPJS = new Set([
  '08412981000134',
  '14289442000189',
  '21733109000155',
  '05118774000192',
  '58910223000144',
  '18330145000118',
  '03771890000167',
  '10450881000122'
]);

const MOCK_TIER0_NAME_PATTERNS = [
  'grupo agroindustrial do cerrado',
  'rede hospitalar & operadora regional sul-sudeste',
  'renovare energia & comercializadora',
  'rede varejista moda & calcados brasil',
  'metalurgica autopecas & componentes pesados',
  'translog cargas pesadas & logistica rodoviaria',
  'engenharia & construtora infrabrasil',
  'concessionaria rodoviaria das colinas do tiete'
];

function isMockTier0Archetype(item) {
  if (!item) return false;
  const cnpjDigits = String(item.cnpj || '').replace(/\D/g, '');
  if (cnpjDigits && MOCK_TIER0_CNPJS.has(cnpjDigits)) return true;
  const nameNorm = normalizeTextNoAccents(item.empresa || item.nome || '');
  if (!nameNorm) return false;
  return MOCK_TIER0_NAME_PATTERNS.some(pat => nameNorm.includes(pat));
}

function applyLiveLeadsPayload(leadsObj, persistStorage = true) {
  if (!leadsObj || typeof leadsObj !== 'object' || !Array.isArray(leadsObj.tier0_leads)) {
    return false;
  }
  // Normalize tier0_leads fit_score strictly to 0-10
  leadsObj.tier0_leads = leadsObj.tier0_leads.map(l => ({
    ...l,
    fit_score: VK ? VK.normalizeFitTo10(l.fit_score) : (Number(l.fit_score || 0) > 10 ? Number(l.fit_score) / 10 : Number(l.fit_score || 0))
  }));
  liveLeadsData = leadsObj;
  const leadsTs = VK ? VK.formatDateTimeShortBR(leadsObj.updated_at_br || leadsObj.updated_at) : '';
  const cvmSrc = leadsObj.sources && (leadsObj.sources.cvm_ipe || leadsObj.sources.cvm_securit_cra_cri || leadsObj.sources.cvm_itr_contabil);
  SOURCE_FRESHNESS.cvm = {
    status: (cvmSrc && cvmSrc.status) || 'ok',
    updatedAt: leadsTs,
    note: 'CVM Dados Abertos (IPE + CRA/CRI + ITR 2026)'
  };
  const djenSrc = leadsObj.sources && leadsObj.sources.djen;
  SOURCE_FRESHNESS.djen = {
    status: (djenSrc && djenSrc.status) || 'unavailable',
    updatedAt: leadsTs,
    note: (djenSrc && djenSrc.note) || 'DJEN CNJ indisponível'
  };
  updateSourceFreshnessBar();
  if (persistStorage) {
    try {
      localStorage.setItem(LEADS_SNAPSHOT_STORAGE_KEY, JSON.stringify(leadsObj));
    } catch (e) {}
  }
  return true;
}

function restoreLeadsSnapshotFromStorage() {
  try {
    const raw = localStorage.getItem(LEADS_SNAPSHOT_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return applyLiveLeadsPayload(parsed, false);
  } catch (e) {
    return false;
  }
}

function getQsaForCnpj(cnpjRaw) {
  const c14 = String(cnpjRaw || '').replace(/\D/g, '');
  if (c14.length !== 14) return null;
  if (runtimeQsaCache[c14]) return runtimeQsaCache[c14];
  if (liveLeadsData && liveLeadsData.qsa_by_cnpj && liveLeadsData.qsa_by_cnpj[c14]) {
    return liveLeadsData.qsa_by_cnpj[c14];
  }
  return null;
}

async function fetchLiveQsaForDeal(cnpjRaw) {
  const c14 = String(cnpjRaw || '').replace(/\D/g, '');
  if (c14.length !== 14) {
    showToast('CNPJ inválido para consulta na Receita Federal.');
    return null;
  }
  showToast('Consultando QSA oficial na Receita Federal (BrasilAPI)...');
  try {
    const res = await fetchWithTimeout(`https://brasilapi.com.br/api/cnpj/v1/${c14}`, {}, 10000);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const d = await res.json();
    const record = {
      razao_social: String(d.razao_social || '').trim(),
      nome_fantasia: String(d.nome_fantasia || '').trim(),
      situacao: String(d.descricao_situacao_cadastral || '').trim(),
      data_inicio: String(d.data_inicio_atividade || '').slice(0, 10),
      capital_social: Number(d.capital_social || 0),
      porte: String(d.porte || '').trim(),
      cnae: String(d.cnae_fiscal_descricao || '').trim(),
      municipio: String(d.municipio || '').trim(),
      uf: String(d.uf || '').trim(),
      telefone: String(d.ddd_telefone_1 || '').trim(),
      qsa: (Array.isArray(d.qsa) ? d.qsa : []).slice(0, 12).map(s => ({
        nome: String(s.nome_socio || '').trim(),
        qualificacao: String(s.qualificacao_socio || '').trim()
      })).filter(s => s.nome),
      source: 'BrasilAPI (Ao Vivo)',
      fetched_at: getBrazilTodayIso()
    };
    runtimeQsaCache[c14] = record;
    if (liveLeadsData && liveLeadsData.qsa_by_cnpj) {
      liveLeadsData.qsa_by_cnpj[c14] = record;
    }
    showToast(`QSA carregado com sucesso (${record.qsa.length} sócios/administradores).`);
    if (currentModalItem && currentModalTab === 'abordagem') {
      setModalTab('abordagem');
    }
    return record;
  } catch (err) {
    showToast('Não foi possível consultar o QSA ao vivo neste momento. Tente novamente em instantes.');
    return null;
  }
}

async function loadStaticBaseData() {
  const extractArr = val => {
    if (!val) return [];
    if (Array.isArray(val)) return val;
    return Array.isArray(val.items) ? val.items : [];
  };

  const [dealsRes, newsRes, energyRes, leadsRes] = await Promise.allSettled([
    fetchWithTimeout(`./deals.json?v=${STATIC_BUNDLE_VERSION}`, {}, 8000).then(r => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    }),
    fetchWithTimeout(`./live-news.json?v=${STATIC_BUNDLE_VERSION}`, {}, 8000).then(r => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    }),
    fetchWithTimeout(`./live-energy.json?v=${STATIC_BUNDLE_VERSION}`, {}, 8000).then(r => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    }),
    fetchWithTimeout(`./live-leads.json?v=${STATIC_BUNDLE_VERSION}`, {}, 8000).then(r => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    })
  ]);

  if (leadsRes.status === 'fulfilled' && leadsRes.value) {
    applyLiveLeadsPayload(leadsRes.value);
  }

  if (dealsRes.status === 'fulfilled' && Array.isArray(dealsRes.value) && dealsRes.value.length > 0) {
    const cleanDeals = dealsRes.value.filter(d => d && !isBlockedEntityToken(d.empresa) && !isMockTier0Archetype(d));
    indexCuratedDeals(cleanDeals);
    if (!hasHydratedFromLiveSheet) {
      if (DEALS_DATA.length < cleanDeals.length || DEALS_DATA.some(isMockTier0Archetype)) {
        DEALS_DATA = cleanDeals.map(d => ({ ...d }));
        VALKNUT_DATA = DEALS_DATA;
        if (typeof window !== 'undefined') window.VALKNUT_DATA = DEALS_DATA;
        saveDealsSnapshotToStorage(DEALS_DATA);
      } else {
        const reconciled = reconcileDealsWithCuratedBase(DEALS_DATA);
        if (reconciled && reconciled.length > 0) {
          DEALS_DATA = reconciled;
          VALKNUT_DATA = DEALS_DATA;
          if (typeof window !== 'undefined') window.VALKNUT_DATA = DEALS_DATA;
          saveDealsSnapshotToStorage(DEALS_DATA);
        }
      }
    }
    if (!SOURCE_FRESHNESS.planilha.updatedAt) {
      const maxDate = cleanDeals.map(d => String(d.data_adicao || d.data_evento || '').slice(0, 10)).filter(s => /^\d{4}-\d{2}-\d{2}$/.test(s)).sort().pop() || '';
      if (maxDate && VK) {
        SOURCE_FRESHNESS.planilha = {
          status: 'static',
          updatedAt: VK.formatDateTimeShortBR(maxDate),
          note: `Seed estático deals.json (última inclusão ${formatDateBR(maxDate)})`
        };
      }
    }
    updateSourceFreshnessBar();
    isInitialBootLoading = false;
    initialLoadFailed = false;
  }

  if (newsRes.status === 'fulfilled') {
    const cleanNews = dedupeSanitizedNewsArray(extractArr(newsRes.value));
    if (cleanNews.length > 0 && baseStaticNewsItems.length === 0) {
      baseStaticNewsItems = cleanNews;
      const latestNewsTs = VK ? VK.formatDateTimeShortBR(cleanNews[0].data_hora) : '';
      if (latestNewsTs) {
        SOURCE_FRESHNESS.noticias = {
          status: 'ok',
          updatedAt: latestNewsTs,
          note: `Última notícia capturada em ${cleanNews[0].data_hora} (live-news.json)`
        };
      }
      updateSourceFreshnessBar();
    }
  }

  if (energyRes.status === 'fulfilled' && energyRes.value) {
    applyLiveEnergyPayload(energyRes.value);
  }
}

function reconcileDealsWithCuratedBase(incomingArr) {
  if (!Array.isArray(incomingArr) || incomingArr.length === 0) return null;
  const seenCuratedIds = new Set();
  const seenCnpj = new Set();
  const seenStem = new Set();
  let nextNewId = Math.max(180, MAX_CURATED_DEAL_ID) + 1;
  const merged = [];

  incomingArr.forEach(item => {
    if (!item || !item.empresa || isBlockedEntityToken(item.empresa) || isMockTier0Archetype(item)) return;
    const digits = String(item.cnpj || '').replace(/\D/g, '');
    const hasValidCnpj = digits.length >= 11;
    const stem = normalizeCompanyStem(item.empresa);
    if (hasValidCnpj && seenCnpj.has(digits)) return;
    if (!hasValidCnpj && stem && seenStem.has(stem)) return;

    const curated = findCuratedDeal(item.cnpj, item.empresa);
    let finalDeal;
    if (curated) {
      if (seenCuratedIds.has(curated.id)) return;
      seenCuratedIds.add(curated.id);
      finalDeal = mergeDealWithCurated({ ...item, id: curated.id }, curated);
    } else {
      finalDeal = { ...item, id: item.id || nextNewId++ };
    }
    if (hasValidCnpj) seenCnpj.add(digits);
    if (stem) seenStem.add(stem);
    merged.push(finalDeal);
  });

  // Garante que todos os casos curados de deals.json permaneçam presentes
  BASE_CURATED_BY_CNPJ.forEach(curated => {
    if (curated && !seenCuratedIds.has(curated.id) && !isBlockedEntityToken(curated.empresa) && !isMockTier0Archetype(curated)) {
      seenCuratedIds.add(curated.id);
      merged.push({ ...curated });
    }
  });
  BASE_CURATED_BY_STEM.forEach(curated => {
    if (curated && !seenCuratedIds.has(curated.id) && !isBlockedEntityToken(curated.empresa) && !isMockTier0Archetype(curated)) {
      seenCuratedIds.add(curated.id);
      merged.push({ ...curated });
    }
  });

  return merged;
}

function loadDealsSnapshotFromStorage() {
  try {
    localStorage.removeItem('vk_deals_snapshot_v2');
    localStorage.removeItem('vk_deals_snapshot_v3');
    localStorage.removeItem('vk_deals_snapshot_v4');
    localStorage.removeItem('vk_deals_snapshot_v6');
    const rawDealsSnap = localStorage.getItem('vk_deals_snapshot_v5');
    if (rawDealsSnap) {
      const parsedDeals = JSON.parse(rawDealsSnap);
      const totalSnapPassivo = Array.isArray(parsedDeals) ? parsedDeals.reduce((s, x) => s + Number(x.passivo_mm || 0), 0) : 0;
      if (Array.isArray(parsedDeals) && parsedDeals.length > 0 && totalSnapPassivo > 0 && totalSnapPassivo < 500000) {
        const cleanSnap = parsedDeals.filter(d => d && !isBlockedEntityToken(d.empresa) && !isMockTier0Archetype(d));
        if (cleanSnap.length > 0) {
          DEALS_DATA = cleanSnap;
          VALKNUT_DATA = DEALS_DATA;
          if (typeof window !== 'undefined') window.VALKNUT_DATA = DEALS_DATA;
          isInitialBootLoading = false;
          initialLoadFailed = false;
          return true;
        }
      }
    }
  } catch (e) {}
  return false;
}

function loadCachedLiveNewsFromStorage() {
  try {
    localStorage.removeItem('vk_live_rss_cache_v4');
    localStorage.removeItem('vk_live_rss_cache_v5');
    const raw = localStorage.getItem('vk_live_rss_cache_v6');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        liveRssNewsItems = parsed
          .map(sanitizeIncomingStaticNewsItem)
          .filter(it => it && isRecentNewsDate(it.data_hora, 75));
      }
    }
  } catch (e) {}
}

function saveCachedLiveNewsToStorage(items) {
  try {
    if (Array.isArray(items) && items.length > 0) {
      const clean = items
        .map(sanitizeIncomingStaticNewsItem)
        .filter(it => it && !isBlockedEntityToken(it.titulo) && isRecentNewsDate(it.data_hora, 75));
      localStorage.setItem('vk_live_rss_cache_v6', JSON.stringify(clean.slice(0, 28)));
    }
  } catch (e) {}
}

async function fetchWithTimeout(url, optionsOrTimeout = {}, timeoutMs = 6500) {
  let opts = {};
  let ms = timeoutMs;
  if (typeof optionsOrTimeout === 'number') {
    ms = optionsOrTimeout;
  } else if (optionsOrTimeout && typeof optionsOrTimeout === 'object') {
    opts = optionsOrTimeout;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { ...opts, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function normalizeIsoDateStr(raw, fallback = '2026-10-25') {
  if (!raw) return fallback;
  const s = String(raw).trim();
  if (!s || s.toUpperCase() === 'TBD') return fallback;
  if (/^\d{5}(\.\d+)?$/.test(s)) {
    const serial = parseFloat(s);
    if (serial > 40000 && serial < 60000) {
      const utcMs = Math.round((serial - 25569) * 86400 * 1000);
      const dtSerial = new Date(utcMs);
      return `${dtSerial.getUTCFullYear()}-${String(dtSerial.getUTCMonth() + 1).padStart(2, '0')}-${String(dtSerial.getUTCDate()).padStart(2, '0')}`;
    }
  }
  const mIso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (mIso) return `${mIso[1]}-${mIso[2]}-${mIso[3]}`;
  const mBr = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (mBr) {
    return `${mBr[3]}-${String(mBr[2]).padStart(2, '0')}-${String(mBr[1]).padStart(2, '0')}`;
  }
  const dt = new Date(s);
  if (!isNaN(dt.getTime()) && dt.getFullYear() >= 2020 && dt.getFullYear() <= 2035) {
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  }
  return fallback;
}

function shiftWeekendToNextBusinessDay(isoStr) {
  const clean = normalizeIsoDateStr(isoStr, '2026-11-16');
  const parts = clean.split('-').map(Number);
  if (parts.length !== 3 || isNaN(parts[0])) return clean;
  const dt = new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
  const dow = dt.getDay();
  if (dow === 6) dt.setDate(dt.getDate() + 2);
  else if (dow === 0) dt.setDate(dt.getDate() + 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function saveDealsSnapshotToStorage(dealsArr) {
  try {
    if (Array.isArray(dealsArr) && dealsArr.length > 0) {
      localStorage.setItem('vk_deals_snapshot_v5', JSON.stringify(dealsArr));
    }
  } catch (e) {}
}

let isApplyingUrlHash = false;
function syncUrlHash(pushHistory = false) {
  if (isApplyingUrlHash || typeof window === 'undefined' || !window.history) return;
  const params = new URLSearchParams();
  if (currentMainSection && currentMainSection !== 'operacao') params.set('sec', currentMainSection);
  if (currentSubTab && currentSubTab !== 'all') params.set('sub', currentSubTab);
  if (currentModalItem && currentModalItem.id) params.set('deal', String(currentModalItem.id));
  if (searchTerm) params.set('q', searchTerm);
  if (currentUf) params.set('uf', currentUf);
  if (currentSetor) params.set('setor', currentSetor);
  if (currentPorte) params.set('porte', currentPorte);
  if (currentProcessType) params.set('proc', currentProcessType);
  if (minPassivoMM !== 30) params.set('min', String(minPassivoMM));
  if (maxPassivoMM !== null) params.set('max', String(maxPassivoMM));
  if (currentSort && currentSort !== DEFAULT_SORT) params.set('sort', currentSort);
  const newHash = params.toString() ? `#${params.toString()}` : '';
  const currentHash = window.location.hash === '#' ? '' : (window.location.hash || '');
  if (currentHash !== newHash) {
    const targetUrl = newHash || (window.location.pathname + window.location.search);
    try {
      if (pushHistory) {
        window.history.pushState(null, '', targetUrl);
      } else {
        window.history.replaceState(null, '', targetUrl);
      }
    } catch (e) {}
  }
}
const updateUrlHash = syncUrlHash;

function syncFilterDomControlsFromState() {
  const sIn = document.getElementById('searchInput');
  if (sIn) sIn.value = searchTerm || '';
  const ufEl = document.getElementById('selectUf');
  if (ufEl) ufEl.value = currentUf || '';
  const setEl = document.getElementById('selectSetor');
  if (setEl) setEl.value = currentSetor || '';
  const pEl = document.getElementById('selectPorte');
  if (pEl) pEl.value = currentPorte || '';
  const sortEl = document.getElementById('selectSort');
  if (sortEl) sortEl.value = currentSort || DEFAULT_SORT;
  const minEl = document.getElementById('inputMinPassivo');
  if (minEl) minEl.value = String(minPassivoMM ?? 30);
  const maxEl = document.getElementById('inputMaxPassivo');
  if (maxEl) maxEl.value = maxPassivoMM !== null ? String(maxPassivoMM) : '';

  document.querySelectorAll('.phase-chip[id^="proc-"]').forEach(b => {
    b.classList.remove('active');
    b.setAttribute('aria-pressed', 'false');
  });
  const procMap = {
    '': 'proc-all',
    'PRJ': 'proc-prj',
    'Cautelar / Pré-RJ': 'proc-cautelar',
    'PRE': 'proc-pre',
    'Falência / Liquidação': 'proc-falencia',
    'Tier 0': 'proc-tier0'
  };
  const activeProcBtn = document.getElementById(procMap[currentProcessType] || 'proc-all');
  if (activeProcBtn) {
    activeProcBtn.classList.add('active');
    activeProcBtn.setAttribute('aria-pressed', 'true');
  }

  document.querySelectorAll('.quick-toggle-btn[id^="qtoggle-"]').forEach(b => {
    b.classList.remove('active');
    b.setAttribute('aria-pressed', 'false');
  });
  let activeQuickEl = null;
  if ((minPassivoMM === 0 || minPassivoMM === 30) && maxPassivoMM === null) {
    activeQuickEl = document.getElementById('qtoggle-all');
  } else if (minPassivoMM === 30 && maxPassivoMM === 10000) {
    activeQuickEl = document.getElementById('qtoggle-no_outliers');
  } else if (minPassivoMM === 30 && maxPassivoMM === 500) {
    activeQuickEl = document.getElementById('qtoggle-middle');
  }
  if (activeQuickEl) {
    activeQuickEl.classList.add('active');
    activeQuickEl.setAttribute('aria-pressed', 'true');
  }
  if (typeof updateMobileFilterToolbar === 'function') {
    updateMobileFilterToolbar();
  }
}

function applyUrlHash(fromPopOrHashEvent = false) {
  if (typeof window === 'undefined') return;
  const rawHash = (window.location.hash || '').replace(/^#/, '');

  // If initial boot has empty hash and we haven't navigated yet, keep default rendered state cleanly
  if (!rawHash && !fromPopOrHashEvent) return;

  let shouldCanonicalizeHash = false;
  isApplyingUrlHash = true;
  try {
    const params = new URLSearchParams(rawHash);
    const rawSec = params.get('sec') || 'operacao';
    const rawSub = params.get('sub') || '';
    const dealId = params.get('deal');

    // Redirect transparente para rotas legadas (#sec=bancometro, #sec=ecossistema, #sec=dashboards, #sec=mapa)
    const normalizedRoute = normalizeLegacySectionAndSub(rawSec, rawSub);
    const sec = normalizedRoute.sec;
    const sub = normalizedRoute.sub;
    if (rawHash && (rawSec !== sec || (rawSub && rawSub !== sub))) {
      shouldCanonicalizeHash = true;
    }

    // Reset filters to defaults whenever omitted in URL hash (supports browser Back to default state)
    searchTerm = params.has('q') ? params.get('q').trim().toLowerCase() : '';
    currentUf = params.has('uf') ? params.get('uf') : '';
    currentSetor = params.has('setor') ? params.get('setor') : '';
    currentPorte = params.has('porte') ? params.get('porte') : '';
    currentProcessType = params.has('proc') ? params.get('proc') : '';
    minPassivoMM = 30;
    maxPassivoMM = null;
    if (params.has('min')) {
      const minVal = parseFloat(params.get('min'));
      if (!isNaN(minVal) && minVal >= 0) minPassivoMM = minVal;
    } else if (currentPorte === 'small') {
      minPassivoMM = 0;
    }
    if (params.has('max')) {
      const maxVal = parseFloat(params.get('max'));
      if (!isNaN(maxVal) && maxVal > 0) maxPassivoMM = maxVal;
    }
    if (params.has('sort')) {
      currentSort = params.get('sort') || DEFAULT_SORT;
      userHasCustomSort = currentSort !== DEFAULT_SORT;
    } else {
      currentSort = DEFAULT_SORT;
      userHasCustomSort = false;
    }

    if (!rawHash && activeEntityFilter) {
      activeEntityFilter = null;
    }
    syncFilterDomControlsFromState();
    if (typeof renderActiveEntityFilterBar === 'function') {
      renderActiveEntityFilterBar();
    }

    if (!(sec === 'mercado' && sub === 'geo_all') && leafletMapInstance) {
      try { leafletMapInstance.remove(); } catch (e) {}
      leafletMapInstance = null;
    }

    currentMainSection = sec;
    currentSubTab = sub;
    currentPage = 1;
    document.querySelectorAll('.nav-link-btn').forEach(b => {
      b.classList.remove('active');
      b.setAttribute('aria-selected', 'false');
    });
    const activeNav = document.getElementById(`nav-${sec}`);
    if (activeNav) {
      activeNav.classList.add('active');
      activeNav.setAttribute('aria-selected', 'true');
    }

    const cfg = SECTION_CONFIG[sec] || SECTION_CONFIG.operacao;
    const titleEl = document.getElementById('pageMainTitle');
    const subEl = document.getElementById('pageMainSubtitle');
    const filterEl = document.getElementById('filterConsole');
    if (titleEl) titleEl.textContent = resolveDynamicCaseText(cfg.pageTitle);
    if (subEl) subEl.textContent = resolveDynamicCaseText(cfg.pageSubtitle);
    if (filterEl) filterEl.style.display = shouldShowFilterConsole(sec, sub) ? 'flex' : 'none';

    renderSubTabs();
    renderSectionContent();

    if (dealId) {
      const numId = Number(dealId);
      if (!isNaN(numId)) openDossier(numId);
    } else {
      if (currentModalItem) closeModal();
      if (typeof closeCompsModal === 'function') closeCompsModal();
    }
  } catch (e) {} finally {
    isApplyingUrlHash = false;
  }
  if (shouldCanonicalizeHash) {
    syncUrlHash(false);
  }
}

async function retryInitialDataLoad() {
  initialLoadFailed = false;
  isInitialBootLoading = true;
  updateDynamicNavCounts();
  const container = document.getElementById('sectionContentArea');
  if (container) {
    container.innerHTML = `<div style="text-align:center; padding:48px; color:var(--text-muted);">Reconectando e sincronizando base concursal...</div>`;
  }
  curatedBaseReadyPromise = loadStaticBaseData();
  await curatedBaseReadyPromise;
  loadCachedLiveNewsFromStorage();
  if (DEALS_DATA.length === 0) {
    await fetchLiveSheetInBackground(true);
  }
  isInitialBootLoading = false;
  if (DEALS_DATA.length === 0) {
    initialLoadFailed = true;
    updateDynamicNavCounts();
    renderSectionContent();
    return;
  }
  initialLoadFailed = false;
  enrichAllDeals();
  if (DEALS_DATA[0]) calibrateAdvisoryDefaultsForDeal(DEALS_DATA[0]);
  populateDropdownFilters();
  updateDynamicNavCounts();
  renderSubTabs();
  renderSectionContent();
  showToast(`Base sincronizada com sucesso (${DEALS_DATA.length} casos)!`);
}

let _hasBootedValknutApp = false;
async function bootValknutApp() {
  if (_hasBootedValknutApp) return;
  _hasBootedValknutApp = true;

  loadWatchlistFromStorage();
  loadCachedLiveNewsFromStorage();
  restoreEnergySnapshotFromStorage();
  restoreLeadsSnapshotFromStorage();

  // Camada 1 (0ms — localStorage vk_deals_snapshot_v5)
  const hydratedFromStorage = loadDealsSnapshotFromStorage();
  if (hydratedFromStorage && DEALS_DATA.length > 0) {
    isInitialBootLoading = false;
    enrichAllDeals();
    if (DEALS_DATA[0]) calibrateAdvisoryDefaultsForDeal(DEALS_DATA[0]);
    populateDropdownFilters();
    updateDynamicNavCounts();
    renderSubTabs();
    renderSectionContent();
    if (typeof renderCompsFloatingBar === 'function') renderCompsFloatingBar();
    applyUrlHash(false);
  } else {
    updateDynamicNavCounts();
    renderSubTabs();
    renderSectionContent();
  }

  // Camada 2 (< 80ms — Seed JSON Estático na CDN do GitHub Pages) & Camada 3 concorrentes
  const prevCount = DEALS_DATA.length;
  curatedBaseReadyPromise = loadStaticBaseData();
  const bgRevalidateTask = fetchLiveSheetInBackground(false);
  fetchLiveDistressedNews(false);
  fetchEnergyMarketData(selectedSinSubmarket, selectedSinDate);

  await curatedBaseReadyPromise;
  if (DEALS_DATA.length > 0) {
    isInitialBootLoading = false;
    initialLoadFailed = false;
    enrichAllDeals();
    if (!hydratedFromStorage && DEALS_DATA[0]) {
      calibrateAdvisoryDefaultsForDeal(DEALS_DATA[0]);
    }
    populateDropdownFilters();
    updateDynamicNavCounts();
    renderSubTabs();
    if (!hydratedFromStorage || DEALS_DATA.length !== prevCount || baseStaticNewsItems.length > 0 || currentMainSection === 'energia') {
      renderSectionContent();
    }
    if (typeof renderCompsFloatingBar === 'function') renderCompsFloatingBar();
    if (!hydratedFromStorage) {
      applyUrlHash(false);
    }
  } else {
    await bgRevalidateTask;
    isInitialBootLoading = false;
    if (DEALS_DATA.length === 0) {
      initialLoadFailed = true;
      updateDynamicNavCounts();
      renderSectionContent();
    } else if (!hydratedFromStorage) {
      applyUrlHash(false);
    }
  }

  window.addEventListener('hashchange', () => applyUrlHash(true));
  window.addEventListener('popstate', () => applyUrlHash(true));

  // Global keyboard shortcut: '/' or Ctrl+K / Cmd+K focuses #searchInput
  window.addEventListener('keydown', e => {
    const isCmdK = (e.ctrlKey || e.metaKey) && String(e.key || '').toLowerCase() === 'k';
    const isSlash = e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey;
    if (!isCmdK && !isSlash) return;

    const active = document.activeElement;
    const tag = active && active.tagName ? active.tagName.toUpperCase() : '';
    const isTypingField = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(active && active.isContentEditable);
    if (isTypingField) return;

    const detailOpen = document.getElementById('detailModal')?.style.display === 'flex';
    const compsOpen = document.getElementById('compsModal')?.style.display === 'flex';
    const dirOpen = document.getElementById('diretrizesModal')?.style.display === 'flex';
    if (detailOpen || compsOpen || dirOpen) return;

    e.preventDefault();
    if (!shouldShowFilterConsole(currentMainSection, currentSubTab)) {
      switchMainSection('operacao');
    }
    const searchEl = document.getElementById('searchInput');
    if (searchEl) {
      searchEl.focus();
      if (typeof searchEl.select === 'function') searchEl.select();
    }
  });

  // Auto-refresh loop: atualiza automaticamente a cada 5 minutos em background quando a aba está visível
  setInterval(() => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    fetchLiveDistressedNews(false);
    fetchLiveSheetInBackground(false);
  }, 5 * 60 * 1000);

  // Atualiza automaticamente sempre que o usuário volta para a aba após > 3 min
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && (Date.now() - lastNewsAutoSyncTs > 3 * 60 * 1000)) {
      fetchLiveDistressedNews(false);
      fetchLiveSheetInBackground(false);
    }
  });
}

// Boot invocation is placed at the bottom of app.js after all module constants initialize.

// ==========================================================================
// 1. Data Enrichment & Smart Thesis Regex Parser
// ==========================================================================
function parseThesisRegex(teseStr) {
  const raw = String(teseStr || '').trim();
  if (!raw) {
    return {
      causa: 'Histórico operacional e financeiro em consolidação documental.',
      gargalo: 'Monitoramento de prazos concursais, stay period e editais de assembleia.',
      mandato: 'Avaliação de oportunidade para Creditor-Side Advisory, Watchdog ou M&A de UPI.'
    };
  }
  const m1 = raw.match(/\(1\)\s*(?:Causa da crise:\s*)?([\s\S]*?)(?=\s*;\s*\(2\)|\s*\(2\)|$)/i);
  const m2 = raw.match(/\(2\)\s*(?:Gargalo imediato:\s*)?([\s\S]*?)(?=\s*;\s*\(3\)|\s*\(3\)|$)/i);
  const m3 = raw.match(/\(3\)\s*(?:Oportunidade de mandato:\s*|Tese de mandato:\s*)?([\s\S]*?)$/i);

  if (m1 && m2 && m3) {
    return {
      causa: VK ? VK.cleanThesisLabel(m1[1], 'causa') : m1[1].trim().replace(/;$/, ''),
      gargalo: VK ? VK.cleanThesisLabel(m2[1], 'gargalo') : m2[1].trim().replace(/;$/, ''),
      mandato: VK ? VK.cleanThesisLabel(m3[1], 'mandato') : m3[1].trim().replace(/;$/, '')
    };
  }
  return {
    causa: raw,
    gargalo: 'Acompanhamento de prazos processuais, impugnações de créditos e deliberações em assembleia.',
    mandato: raw
  };
}

const RX_REIT_SEC = /\breit\s+securitizadora\b/i;
const RX_VERT_SEC = /\bvert\s+(?:securitizadora|cia\.?\s+securitizadora|companhia\s+securitizadora)\b/i;
const RX_EURO_SEC = /\beuro\s+securitizadora\b/i;

function extractStrictSecuritizadorasList(text) {
  const blob = String(text || '');
  if (!blob) return [];
  const rules = [
    { name: 'Opea Securitizadora', rx: /\bopea(?:\s+securitizadora)?\b/i },
    { name: 'Vert Securitizadora', rx: RX_VERT_SEC },
    { name: 'Virgo Companhia de Securitização', rx: /\bvirgo(?:\s+(?:securitizadora|cia|companhia))?\b/i },
    { name: 'Reit Securitizadora', rx: RX_REIT_SEC },
    { name: 'Audax Securitizadora', rx: /\baudax(?:\s+securitizadora)?\b/i },
    { name: 'True Securitizadora', rx: /\btrue\s+securitizadora\b/i },
    { name: 'Bari Securitizadora', rx: /\bbari\s+securitizadora\b/i },
    { name: 'Isec Securitizadora', rx: /\bisec(?:\s+securitizadora)?\b/i },
    { name: 'Euro Securitizadora', rx: RX_EURO_SEC },
    { name: 'Ignis Securitizadora', rx: /\bignis(?:\s+securitizadora)?\b/i }
  ];
  const found = [];
  rules.forEach(r => {
    if (r.rx.test(blob)) found.push(r.name);
  });
  return found;
}

function extractStakeholdersFromText(credoresStr, teseStr, extraStr = '') {
  const blob = `${credoresStr || ''} ${teseStr || ''} ${extraStr || ''}`;
  const fiduciarios = [];
  [
    { label: 'Vórtx DTVM', rx: /\bv[oó]rtx\b/i },
    { label: 'Pentágono DTVM', rx: /\bpent[aá]gono\b/i },
    { label: 'Oliveira Trust DTVM', rx: /\boliveira\s+trust\b/i },
    { label: 'Simplific Pavarini DTVM', rx: /\bsimplific\s+pavarini\b/i },
    { label: 'Planner Trustee DTVM', rx: /\bplanner(?:\s+trustee|\s+dtvm|\s+corretora)?\b/i }
  ].forEach(ag => {
    if (ag.rx.test(blob)) fiduciarios.push(ag.label);
  });
  const securitizadoras = extractStrictSecuritizadorasList(blob);
  return {
    fiduciarios: fiduciarios.length > 0 ? fiduciarios.join(' • ') : 'N/A (Dívida Bancária / Bilaterais)',
    securitizadoras: securitizadoras.length > 0 ? securitizadoras.join(' • ') : 'N/A (Sem Emissão Securitizada Reportada)'
  };
}

function reconcileSixBucketSplit(rawObj) {
  const src = rawObj || {};
  const hasExplicit = (
    src.extra !== undefined || src.extraconcursal_pct !== undefined || src.extraconcursal_fiduciario !== undefined ||
    src.fiscal !== undefined || src.fiscal_pct !== undefined || src.fiscal_tributario !== undefined ||
    src.c1 !== undefined || src.classe_i_pct !== undefined || src.c1_trabalhista !== undefined ||
    src.c2 !== undefined || src.classe_ii_pct !== undefined || src.c2_garantia_real !== undefined ||
    src.c3 !== undefined || src.classe_iii_pct !== undefined || src.c3_quirografario !== undefined ||
    src.c4 !== undefined || src.classe_iv_pct !== undefined || src.c4_me_epp !== undefined
  );
  if (!hasExplicit) {
    return { extra: 18, fiscal: 7, c1: 3, c2: 42, c3: 27, c4: 3 };
  }
  let extra = Math.max(0, Number(src.extraconcursal_pct ?? src.extraconcursal_fiduciario ?? src.extra ?? 0) || 0);
  let fiscal = Math.max(0, Number(src.fiscal_pct ?? src.fiscal_tributario ?? src.fiscal ?? 0) || 0);
  let c1 = Math.max(0, Number(src.classe_i_pct ?? src.c1_trabalhista ?? src.c1 ?? 0) || 0);
  let c2 = Math.max(0, Number(src.classe_ii_pct ?? src.c2_garantia_real ?? src.c2 ?? 0) || 0);
  let c3 = Math.max(0, Number(src.classe_iii_pct ?? src.c3_quirografario ?? src.c3 ?? 0) || 0);
  let c4 = Math.max(0, Number(src.classe_iv_pct ?? src.c4_me_epp ?? src.c4 ?? 0) || 0);

  const sum = extra + fiscal + c1 + c2 + c3 + c4;
  if (sum <= 0) {
    return { extra: 18, fiscal: 7, c1: 3, c2: 42, c3: 27, c4: 3 };
  }
  if (Math.abs(sum - 100) < 0.05) {
    return { extra, fiscal, c1, c2, c3, c4 };
  }
  // Proportional normalization to exact 100% with largest-bucket residual adjustment
  const keys = ['extra', 'fiscal', 'c1', 'c2', 'c3', 'c4'];
  const rawVals = { extra, fiscal, c1, c2, c3, c4 };
  const rounded = {};
  let rSum = 0;
  let maxKey = 'c2';
  let maxVal = -1;
  keys.forEach(k => {
    const scaled = Math.round((rawVals[k] / sum) * 1000) / 10;
    rounded[k] = scaled;
    rSum += scaled;
    if (scaled > maxVal) {
      maxVal = scaled;
      maxKey = k;
    }
  });
  const diff = Math.round((100 - rSum) * 10) / 10;
  if (diff !== 0) {
    rounded[maxKey] = Math.max(0, Math.round((rounded[maxKey] + diff) * 10) / 10);
  }
  return rounded;
}

function resolveTicker(empresaName) {
  const emp = String(empresaName || '');
  const parenMatch = emp.match(/\(([A-Z]{4}\d{1,2})\)/) || emp.match(/\([^)]*\b([A-Z]{4}(?:3|4|5|6|11))\b[^)]*\)/);
  if (parenMatch) return parenMatch[1];
  for (const [k, v] of Object.entries(TICKER_MAP)) {
    const escapedKey = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rx = new RegExp(`(?:^|[^a-zA-Z0-9À-ÿ])${escapedKey}(?:$|[^a-zA-Z0-9À-ÿ])`, 'i');
    if (rx.test(emp)) return v;
  }
  return '';
}

function parseCreditorsList(rawStr) {
  if (!rawStr || typeof rawStr !== 'string') return [];
  return rawStr
    .split(/,(?!\s*\d)|;|\s+\+\s+/g)
    .map(s => s.trim())
    .filter(Boolean);
}

function parseDateBR(dateStr) {
  if (!dateStr) return null;
  const clean = String(dateStr).trim();
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(clean)) {
    const [d, m, y] = clean.split('/').map(Number);
    return new Date(y, m - 1, d, 12, 0, 0);
  }
  if (/^\d{4}-\d{2}-\d{2}/.test(clean)) {
    const [y, m, d] = clean.slice(0, 10).split('-').map(Number);
    return new Date(y, m - 1, d, 12, 0, 0);
  }
  const parsed = new Date(clean);
  return isNaN(parsed.getTime()) ? null : parsed;
}

function calcDaysRemaining(targetDateStr) {
  const target = parseDateBR(targetDateStr);
  if (!target) return null;
  const today = parseDateBR(typeof getBrazilTodayIso === 'function' ? getBrazilTodayIso() : '') || new Date();
  today.setHours(12, 0, 0, 0);
  return Math.ceil((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function isNegatedBankruptcyPhase(faseStr) {
  return /fal[eê]ncia\s+revertida|revers[aã]o\s+de\s+fal[eê]ncia|afasta\s+fal[eê]ncia|suspende\s+fal[eê]ncia|risco\s+de\s+convola[cç][aã]o|fal[eê]ncia\s+pode\s+ser/i.test(String(faseStr || ''));
}

function computeDynamicRecovery(d) {
  const setor = String(d.setor_macro || '').toLowerCase();
  const fase = String(d.fase || '').toLowerCase();
  const tier = String(d.tier || '').toLowerCase();
  const colateral = String((d.perfil_passivo || '') + ' ' + (d.tese || '')).toLowerCase();

  let recup = 42;
  if (setor.includes('energia')) recup = 58;
  else if (setor.includes('construção') || setor.includes('real estate') || setor.includes('imobili')) recup = 52;
  else if (setor.includes('agronegócio') || setor.includes('agro')) recup = 48;
  else if (setor.includes('saúde')) recup = 46;
  else if (setor.includes('logística') || setor.includes('transporte')) recup = 41;
  else if (setor.includes('indústria')) recup = 39;
  else if (setor.includes('financeiros') || setor.includes('securitiz')) recup = 34;
  else if (setor.includes('varejo')) recup = 29;
  else if (setor.includes('tecnologia') || setor.includes('serviços b2b') || setor.includes('serviços')) recup = 22;

  if (tier.includes('tier 0') && !setor.includes('tecnologia')) recup += 12;
  else if (tier.includes('tier 1') && !setor.includes('tecnologia')) recup += 8;
  else if (fase.includes('extrajudicial') || fase.includes('128') || fase.includes('12154')) recup += 10;
  else if ((fase.includes('falência') || fase.includes('falencia') || fase.includes('110') || fase.includes('liquidação') || fase.includes('liquidacao')) && !isNegatedBankruptcyPhase(fase)) recup -= 16;

  if (colateral.includes('alienação fiduciária') || colateral.includes('garantia real') || colateral.includes('hipoteca') || colateral.includes('project finance')) {
    recup += 5;
  }
  if (colateral.includes('upi') || colateral.includes('sale & leaseback') || colateral.includes('silos') || colateral.includes('parque fabril')) {
    recup += 3;
  }

  const offset = ((Number(d.id || 1) * 7) % 5) - 2;
  recup = Math.min(82, Math.max(15, recup + offset));
  return { recupPct: recup, haircutPct: 100 - recup };
}

function computeDynamicCalendarMeta(d) {
  const existing = d.calendar_meta || {};
  const textBlob = `${d.fase || ''} ${d.tese || ''} ${d.proximas_acoes || ''}`;
  const explicitDateMatch = textBlob.match(/\b(\d{2})\/(\d{2})\/(202\d)\b/);
  let dataMarcoIso = '';
  let isFixed = Boolean(existing.is_fixed_edital);

  if (isFixed) {
    const rawExisting = existing.data_marco_iso || existing.data_limite || existing.data_marco || '';
    const normExisting = normalizeIsoDateStr(rawExisting, '');
    if (normExisting && /^\d{4}-\d{2}-\d{2}$/.test(normExisting)) {
      dataMarcoIso = normExisting;
    }
  }

  if (!dataMarcoIso && explicitDateMatch) {
    const dd = Number(explicitDateMatch[1]);
    const mm = Number(explicitDateMatch[2]);
    const yy = Number(explicitDateMatch[3]);
    if (dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12) {
      dataMarcoIso = `${yy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
      isFixed = true;
    }
  }

  const hasRealDate = Boolean(dataMarcoIso);
  const dataMarcoBr = hasRealDate ? formatDateBR(dataMarcoIso) : 'sem data';
  const diasRestantes = hasRealDate ? calcDaysRemaining(dataMarcoIso) : null;
  let tipoMarco = existing.marco_label || existing.marco_principal || existing.tipo_marco || '';
  if (!tipoMarco || !hasRealDate) {
    tipoMarco = hasRealDate
      ? 'Prazo / Edital Mapeado'
      : 'Prazo não mapeado';
  }

  return {
    ...existing,
    data_limite: dataMarcoIso,
    data_marco_iso: dataMarcoIso,
    data_marco: dataMarcoIso,
    data_marco_br: dataMarcoBr,
    marco_principal: tipoMarco,
    tipo_marco: tipoMarco,
    marco_label: tipoMarco,
    is_fixed_edital: isFixed,
    has_real_date: hasRealDate,
    dias_restantes: diasRestantes
  };
}

function enrichAllDeals() {
  const todayIso = typeof getBrazilTodayIso === 'function' ? getBrazilTodayIso() : '';
  if (VK && DEALS_DATA.length > 0) {
    const dedupRes = VK.deduplicateDealsToGroups(DEALS_DATA);
    DEALS_DATA = dedupRes.deals;
    if (dedupRes.report.length > 0) {
      LAST_DEDUP_REPORT = dedupRes.report;
    }
    VALKNUT_DATA = DEALS_DATA;
    if (typeof window !== 'undefined') {
      window.VALKNUT_DATA = DEALS_DATA;
      window.LAST_DEDUP_REPORT = LAST_DEDUP_REPORT;
    }
  }
  const allNewsForRec = typeof getAllCombinedNews === 'function' ? getAllCombinedNews() : [];
  DEALS_DATA.forEach(d => {
    d.data_evento = normalizeIsoDateStr(d.data_evento, '');
    d.data_adicao = normalizeIsoDateStr(d.data_adicao, d.data_evento || '');

    if (typeof resolveGeoFromRegiaoAndTribunal === 'function' && (!d.uf || (d.uf === 'SP' && d.cidade === 'São Paulo'))) {
      const geo = resolveGeoFromRegiaoAndTribunal(d.regiao, d.tribunal, d.empresa);
      if (geo && geo.uf) {
        d.cidade = geo.cidade;
        d.uf = geo.uf;
        d.coordenadas = geo.coord;
        d.regiao_macro = UF_TO_REGION[geo.uf] || d.regiao_macro || 'Sudeste';
      }
    }

    const enrichedRef = ENRICHED_BY_COMPANY[d.empresa];
    if (enrichedRef) {
      if (!d.tese || !d.tese.includes('(1)')) d.tese = enrichedRef.tese;
      if (!d.energy_meta && enrichedRef.energy_meta) d.energy_meta = enrichedRef.energy_meta;
      if (!d.descricao_empresa && enrichedRef.descricao_empresa) d.descricao_empresa = enrichedRef.descricao_empresa;
      if (!d.model_params && enrichedRef.model_params) d.model_params = enrichedRef.model_params;
      if (!d.agro_meta && enrichedRef.agro_meta) d.agro_meta = enrichedRef.agro_meta;
      if (!d.calendar_meta && enrichedRef.calendar_meta && (enrichedRef.calendar_meta.data_marco_iso || '') >= todayIso) {
        d.calendar_meta = enrichedRef.calendar_meta;
      }
      if (!d.url_noticia && enrichedRef.url_noticia) d.url_noticia = enrichedRef.url_noticia;
      if (!d.url_tribunal_cvm && enrichedRef.url_tribunal_cvm) d.url_tribunal_cvm = enrichedRef.url_tribunal_cvm;
    }

    const parsed = parseThesisRegex(d.tese);
    d.causa_crise = parsed.causa;
    d.gargalo_imediato = parsed.gargalo;
    d.tese_mandato = parsed.mandato;

    if (!d.descricao_empresa) {
      const pDisp = VK ? VK.formatPassivoBR(d.passivo_mm) : `R$ ${formatNumberBR(d.passivo_mm)} MM`;
      d.descricao_empresa = `Grupo empresarial brasileiro atuante em ${d.setor_detalhe || d.setor_macro} com operação sediada em ${d.cidade}/${d.uf} e passivo monitorado de ${pDisp}.`;
    } else if (VK) {
      d.descricao_empresa = VK.sanitizeDescricaoPassivo(d.descricao_empresa, d.passivo_mm);
    }

    const dynRec = computeDynamicRecovery(d);
    const p = Number(d.passivo_mm || 100);
    const valRecMm = Math.round(p * (dynRec.recupPct / 100.0));
    if (!d.model_params) {
      const defSplit = { extra: 18, fiscal: 7, c1: 3, c2: 42, c3: 27, c4: 3 };
      d.model_params = {
        haircut_pct: dynRec.haircutPct,
        recuperacao_pct: dynRec.recupPct,
        haircut_estimado_pct: dynRec.haircutPct,
        recuperacao_estimada_pct: dynRec.recupPct,
        desconto_secundario_pct: 35,
        valor_recuperado_mm: valRecMm,
        ev_estimado_mm: valRecMm,
        liquidez_forcada_desconto_pct: 40,
        split_classes: {
          extraconcursal_pct: defSplit.extra,
          fiscal_pct: defSplit.fiscal,
          classe_i_pct: defSplit.c1,
          classe_ii_pct: defSplit.c2,
          classe_iii_pct: defSplit.c3,
          classe_iv_pct: defSplit.c4
        },
        classes_pct: {
          extraconcursal_fiduciario: defSplit.extra,
          fiscal_tributario: defSplit.fiscal,
          c1_trabalhista: defSplit.c1,
          c2_garantia_real: defSplit.c2,
          c3_quirografario: defSplit.c3,
          c4_me_epp: defSplit.c4,
          passivo_fiscal_estimado_mm: Math.round(p * (defSplit.fiscal / 100) * 10) / 10
        },
        dip_necessidade_mm: Math.round(Math.max(15, p * 0.12)),
        upi_valuation_estimado_mm: Math.round(p * 0.35)
      };
    } else {
      const curatedHaircut = Number(d.model_params.haircut_pct ?? d.model_params.haircut_estimado_pct);
      const effHaircut = (!isNaN(curatedHaircut) && curatedHaircut > 0 && curatedHaircut < 100)
        ? curatedHaircut
        : dynRec.haircutPct;
      const effRecup = Math.max(0, Number((100 - effHaircut).toFixed(1)));
      d.model_params.haircut_estimado_pct = effHaircut;
      d.model_params.recuperacao_estimada_pct = effRecup;
      d.model_params.haircut_pct = effHaircut;
      d.model_params.recuperacao_pct = effRecup;
      d.model_params.valor_recuperado_mm = Math.round(p * (effRecup / 100) * 10) / 10;
      const recSplit = reconcileSixBucketSplit(d.model_params.split_classes || d.model_params.classes_pct);
      d.model_params.split_classes = {
        extraconcursal_pct: recSplit.extra,
        fiscal_pct: recSplit.fiscal,
        classe_i_pct: recSplit.c1,
        classe_ii_pct: recSplit.c2,
        classe_iii_pct: recSplit.c3,
        classe_iv_pct: recSplit.c4
      };
      d.model_params.classes_pct = {
        ...(d.model_params.classes_pct || {}),
        extraconcursal_fiduciario: recSplit.extra,
        fiscal_tributario: recSplit.fiscal,
        c1_trabalhista: recSplit.c1,
        c2_garantia_real: recSplit.c2,
        c3_quirografario: recSplit.c3,
        c4_me_epp: recSplit.c4,
        passivo_fiscal_estimado_mm: Math.round(p * (recSplit.fiscal / 100) * 10) / 10
      };
      if (typeof d.model_params.upi_valuation_estimado_mm !== 'number' || d.model_params.upi_valuation_estimado_mm <= 0) {
        d.model_params.upi_valuation_estimado_mm = Math.round(p * 0.35);
      }
    }

    const faseL = (d.fase || '').toLowerCase();
    if ((faseL.includes('falência') || faseL.includes('falencia') || faseL.includes('autofalência') || faseL.includes('liquidação') || faseL.includes('liquidacao') || faseL.includes('classe 110')) && !isNegatedBankruptcyPhase(faseL)) {
      d.subtipo_processo = 'Falência / Liquidação';
    } else {
      d.subtipo_processo = d.tipo_processo || 'PRJ';
    }

    d.calendar_meta = computeDynamicCalendarMeta(d);

    const st = extractStakeholdersFromText(d.credores, d.tese, d.perfil_passivo);
    const realFid = (st.fiduciarios && !/^n\/a\b/i.test(String(st.fiduciarios).trim())) ? st.fiduciarios : '';
    const empLow = normalizeTextNoAccents(d.empresa || '');
    if (d.setor_macro === 'Energia & Infraestrutura') {
      if (!d.energy_meta) {
        if (empLow.includes('rio alto')) {
          d.energy_meta = {
            submercado: 'Nordeste (NE) — Complexo Solar Santa Luzia (PB)',
            debenture_codigo: 'Debêntures da Holding (R$ 1,09B BTG) + 8 Planos PRE',
            agente_fiduciario: realFid || 'BTG Pactual / Sindicato Credor',
            inadimplemento_ccee: 'Notificação de desligamento CCEE (27/10/2026) para 5 usinas',
            risco_caducidade: 'Outorgas UFVs Santa Luzia I–IX sob defesa regulatória',
            corte_rating_curtailment: 'Curtailment severo ONS (> 40% perda de geração de caixa) & compra no MCP'
          };
        } else if (empLow.includes('invepar')) {
          d.energy_meta = {
            submercado: 'Sudeste / Centro-Oeste (SE/CO)',
            debenture_codigo: '5ª Emissão IVPR15 (R$ 1,37B orig. / IPCA+12,64%) & 3ª Emissão',
            agente_fiduciario: realFid || 'Pentágono / Vórtx / Bradesco (Mandatário)',
            inadimplemento_ccee: 'Concessões de Infraestrutura (Lamsa, ViaRio e GRU Airport)',
            risco_caducidade: 'Ato de Concentração CADE (12/11/2026) p/ dação de Lamsa e ViaRio',
            corte_rating_curtailment: 'Rating D (S&P / Fitch) & vencimento antecipado declarado por Mubadala'
          };
        } else if (empLow.includes('via brasil')) {
          d.energy_meta = {
            submercado: 'Sudeste / Centro-Oeste (SE/CO — MT-320/338)',
            debenture_codigo: '3ª Emissão Sênior VIMT13 (ISIN BRVIMTDBS001 — R$ 158,0M)',
            agente_fiduciario: 'Vórtx DTVM Ltda.',
            inadimplemento_ccee: 'Concessão Rodoviária Estadual (SINFRA-MT / AGER-MT)',
            risco_caducidade: 'Suspensão judicial do 4º Termo Aditivo & postergação de Capex',
            corte_rating_curtailment: 'PL negativo (R$ 18,2M), tráfego -3% vs. base e pressão sobre DSCR >= 1,3x'
          };
        } else {
          const codeMatch = String(d.processo || '').match(/\b([A-Z]{4}\d{1,2})\b/);
          d.energy_meta = {
            submercado: d.regiao_macro === 'Nordeste' ? 'Nordeste (NE)' : (d.regiao_macro === 'Sul' ? 'Sul (S)' : (d.regiao_macro === 'Norte' ? 'Norte (N)' : 'Sudeste / Centro-Oeste (SE/CO)')),
            debenture_codigo: codeMatch ? `Debêntures ${codeMatch[1]}` : (d.processo || 'Project Finance / Debêntures de Infraestrutura'),
            agente_fiduciario: realFid || 'Vórtx / Pentágono / Oliveira Trust',
            inadimplemento_ccee: 'Monitoramento MCP / CCEE & Concessões',
            risco_caducidade: 'Outorga / Concessão sob acompanhamento regulatório',
            corte_rating_curtailment: 'Pressão de ICSD / DSCR por alavancagem operacional'
          };
        }
      } else if (/^n\/a\b/i.test(String(d.energy_meta.agente_fiduciario || '').trim())) {
        if (empLow.includes('rio alto')) d.energy_meta.agente_fiduciario = realFid || 'BTG Pactual / Sindicato Credor';
        else if (empLow.includes('invepar')) d.energy_meta.agente_fiduciario = realFid || 'Pentágono / Vórtx / Bradesco (Mandatário)';
        else if (empLow.includes('via brasil')) d.energy_meta.agente_fiduciario = 'Vórtx DTVM Ltda.';
        else d.energy_meta.agente_fiduciario = realFid || 'Vórtx / Pentágono / Oliveira Trust';
      }
    }
    d.agentes_fiduciarios = (d.energy_meta && d.energy_meta.agente_fiduciario) ? d.energy_meta.agente_fiduciario : (d.agentes_fiduciarios && !/^n\/a\b/i.test(String(d.agentes_fiduciarios).trim()) ? d.agentes_fiduciarios : (realFid || st.fiduciarios));
    if (!d.securitizadoras || /^n\/a\b/i.test(String(d.securitizadoras).trim())) {
      d.securitizadoras = st.securitizadoras;
    } else {
      // Sanitize any legacy non-contextual Reit/Vert/Euro token if raw deal fields lack contextual match
      const rawEvidence = `${d.credores || ''} ${d.tese || ''} ${d.perfil_passivo || ''} ${d.descricao_empresa || ''}`;
      const tokens = String(d.securitizadoras).split(/\s*(?:•|,|;|\/)\s*/).filter(Boolean).filter(tok => {
        if (/^reit\b/i.test(tok) && !RX_REIT_SEC.test(rawEvidence) && !RX_REIT_SEC.test(tok)) return false;
        if (/^vert\b/i.test(tok) && !RX_VERT_SEC.test(rawEvidence) && !RX_VERT_SEC.test(tok)) return false;
        if (/^euro\b/i.test(tok) && !RX_EURO_SEC.test(rawEvidence) && !RX_EURO_SEC.test(tok)) return false;
        return true;
      });
      d.securitizadoras = tokens.length > 0 ? tokens.join(' • ') : st.securitizadoras;
    }
    if (d.ticker === 'GOLL4' && !/(?:^|[^a-zA-Z0-9À-ÿ])gol(?:$|[^a-zA-Z0-9À-ÿ])/i.test(d.empresa || '')) {
      d.ticker = '';
    }
    d.ticker = d.ticker || resolveTicker(d.empresa);

    const fit = computeOriginationFitScore(d);
    d.fit_score = fit.score;
    d.fit_tier = fit.tier;
    d.fit_reasons = fit.reasons;
    d.is_sweet_spot = fit.isSweetSpot;
    d.is_mega_deal = fit.isMegaDeal;
    d._reconciliation = VK ? VK.computeDealReconciliation(d, allNewsForRec) : { revisar: false, reasons: [], details: {} };
    d._searchBlob = normalizeTextNoAccents([
      d.empresa, d.cnpj, d.credores, d.tribunal,
      d.processo, d.tese, d.setor_macro, d.cidade,
      d.uf, d.perfil_passivo, d.advocacia, d.aj,
      d.agentes_fiduciarios, d.securitizadoras, d.ticker,
      d.descricao_empresa, ...(d.watchdog_triggers || [])
    ].join(' '));
  });

  updateDynamicNavCounts();
}

function computeOriginationFitScore(d) {
  const passivo = Number(d.passivo_mm || 0);
  const isSweetSpot = passivo >= 100 && passivo <= 2500;
  const isMegaDeal = passivo > 3000;
  let score = 30;
  const reasons = [];

  if (isSweetSpot) {
    score += 28;
    reasons.push('Sweet Spot (R$ 100M–2,5B)');
  } else if ((passivo >= 50 && passivo < 100) || (passivo > 2500 && passivo <= 3000)) {
    score += 16;
    reasons.push(passivo < 100 ? 'Mid-Market Adjacente' : 'Upper Large Cap');
  } else if (passivo >= 30 && passivo < 50) {
    score += 8;
  } else if (isMegaDeal) {
    score -= 8;
    reasons.push('Mega-Deal (> R$ 3B)');
  }

  const tipo = String(d.tipo_processo || '').toLowerCase();
  const subtipo = String(d.subtipo_processo || '').toLowerCase();
  if (tipo.includes('tier 0') || tipo.includes('cautelar') || tipo === 'pre') {
    score += 20;
    reasons.push('Janela Aberta (Pré-RJ / 20-B / PRE)');
  } else if (subtipo.includes('falência') || subtipo.includes('falencia') || subtipo.includes('liquidação')) {
    const hasUpi = typeof isUpiEligible === 'function' && isUpiEligible(d);
    score += hasUpi ? 11 : 4;
    if (hasUpi) reasons.push('Ativos / UPI em Liquidação');
  } else {
    score += 12;
    reasons.push('RJ em Estruturação / AGC');
  }

  const hasUpi = typeof isUpiEligible === 'function' && isUpiEligible(d);
  const keySectors = ['Energia & Infraestrutura', 'Agronegócio & Silvicultura', 'Indústria & Manufatura', 'Saúde & Farma'];
  if (hasUpi) {
    score += 12;
    reasons.push('Ativos / UPI Monetizáveis');
  } else if (keySectors.includes(d.setor_macro)) {
    score += 8;
    reasons.push(`Setor-Alvo (${d.setor_macro.split('&')[0].trim()})`);
  }

  const hasDcm = typeof isDebenturesEligible === 'function' && isDebenturesEligible(d);
  const credStr = String(d.credores || '').toLowerCase();
  const hasTier1Cred = /(itaú|itau|bradesco|santander|btg|safra|banco do brasil|bb\b|bndes|vórtx|vortx|pentágono|pentagono|oliveira trust|opea|virgo|daycoval)/i.test(credStr);
  if (hasDcm) {
    score += 10;
    reasons.push('DCM / Agente Fiduciário');
  } else if (hasTier1Cred) {
    score += 7;
    reasons.push('Credores Institucionais');
  }

  const qsaRec = typeof getQsaForCnpj === 'function' ? getQsaForCnpj(d.cnpj) : null;
  if (qsaRec && Array.isArray(qsaRec.qsa) && qsaRec.qsa.length > 0) {
    score += 5;
    reasons.push('QSA Mapeado');
  }

  const todayIso = typeof getBrazilTodayIso === 'function' ? getBrazilTodayIso() : '2026-11-19';
  const evtIso = normalizeIsoDateStr(d.data_evento, '2026-01-01');
  try {
    const diffDays = (new Date(todayIso) - new Date(evtIso)) / 86400000;
    if (!isNaN(diffDays) && diffDays >= 0 && diffDays <= 45) {
      score += 5;
      reasons.push('Movimento Recente');
    }
  } catch (e) {}

  const score10 = Math.max(0, Math.min(10, Math.round(Math.max(25, Math.min(99, score))) / 10));
  const tier = score10 >= 7.8 ? 'Alta Aderência' : (score10 >= 6.0 ? 'Aderente' : 'Seletivo');
  return { score: score10, tier, reasons: reasons.slice(0, 5), isSweetSpot, isMegaDeal };
}

function getFitPillClass(fitScore) {
  const n = VK ? VK.normalizeFitTo10(fitScore) : (Number(fitScore || 0) > 10 ? Number(fitScore) / 10 : Number(fitScore || 0));
  if (n >= 7.8) return 'fit-high';
  if (n >= 6.0) return 'fit-mid';
  return 'fit-low';
}

function showToast(msg) {
  const t = document.getElementById('toastBanner');
  if (!t) return;
  t.textContent = msg;
  t.style.display = 'block';
  if (typeof window !== 'undefined') {
    clearTimeout(window._toastTimer);
    window._toastTimer = setTimeout(() => { t.style.display = 'none'; }, 3200);
  }
}

// ==========================================================================
// 2. Dynamic Liability Cutoff Controls & Structured Entity Filter
// ==========================================================================
function matchesPassivoCutoff(item) {
  const val = Number(item.passivo_mm || 0);
  if (minPassivoMM !== null && !isNaN(minPassivoMM) && val < minPassivoMM) return false;
  if (maxPassivoMM !== null && !isNaN(maxPassivoMM) && val > maxPassivoMM) return false;
  return true;
}

function applyPassivoCutoffImmediate() {
  const minEl = document.getElementById('inputMinPassivo');
  const maxEl = document.getElementById('inputMaxPassivo');

  const rawMin = minEl ? minEl.value.trim() : '';
  const rawMax = maxEl ? maxEl.value.trim() : '';

  minPassivoMM = rawMin === '' ? 0 : parseFloat(rawMin);
  if (isNaN(minPassivoMM) || minPassivoMM < 0) minPassivoMM = 0;

  maxPassivoMM = rawMax === '' ? null : parseFloat(rawMax);
  if (maxPassivoMM !== null && (isNaN(maxPassivoMM) || maxPassivoMM <= 0)) maxPassivoMM = null;

  document.querySelectorAll('.quick-toggle-btn').forEach(b => {
    b.classList.remove('active');
    b.setAttribute('aria-pressed', 'false');
  });
  let matchedQuickBtn = null;
  if ((minPassivoMM === 0 || minPassivoMM === 30) && maxPassivoMM === null) {
    matchedQuickBtn = document.getElementById('qtoggle-all');
  } else if (minPassivoMM === 100 && maxPassivoMM === 2500) {
    matchedQuickBtn = document.getElementById('qtoggle-sweet_spot');
  } else if (minPassivoMM === 30 && maxPassivoMM === 3000) {
    matchedQuickBtn = document.getElementById('qtoggle-no_mega');
  } else if (minPassivoMM === 30 && maxPassivoMM === 10000) {
    matchedQuickBtn = document.getElementById('qtoggle-no_outliers');
  } else if (minPassivoMM === 30 && maxPassivoMM === 500) {
    matchedQuickBtn = document.getElementById('qtoggle-middle');
  }
  if (matchedQuickBtn) {
    matchedQuickBtn.classList.add('active');
    matchedQuickBtn.setAttribute('aria-pressed', 'true');
  }

  currentPage = 1;
  renderSubTabs();
  renderSectionContent();
  syncUrlHash(false);
}

function handlePassivoCutoffInput() {
  clearTimeout(passivoCutoffDebounceTimer);
  passivoCutoffDebounceTimer = setTimeout(applyPassivoCutoffImmediate, 120);
}

function setPassivoQuickToggle(mode) {
  activeQuickToggle = mode;
  if (!userHasCustomSort) currentSort = DEFAULT_SORT;
  currentPage = 1;
  const minEl = document.getElementById('inputMinPassivo');
  const maxEl = document.getElementById('inputMaxPassivo');

  document.querySelectorAll('.quick-toggle-btn').forEach(b => {
    b.classList.remove('active');
    b.setAttribute('aria-pressed', 'false');
  });
  const btn = document.getElementById(`qtoggle-${mode}`);
  if (btn) {
    btn.classList.add('active');
    btn.setAttribute('aria-pressed', 'true');
  }

  if (mode === 'all') {
    minPassivoMM = 30;
    maxPassivoMM = null;
    if (minEl) minEl.value = '30';
    if (maxEl) maxEl.value = '';
    showToast('Recorte atualizado: Piso padrão de R$ 30 MM (sem teto de passivo).');
  } else if (mode === 'sweet_spot') {
    minPassivoMM = 100;
    maxPassivoMM = 2500;
    if (minEl) minEl.value = '100';
    if (maxEl) maxEl.value = '2500';
    showToast('🎯 Recorte Sweet Spot ativo: R$ 100 MM a R$ 2,5 Bi (alta aderência de mandato).');
  } else if (mode === 'no_mega') {
    minPassivoMM = 30;
    maxPassivoMM = 3000;
    if (minEl) minEl.value = '30';
    if (maxEl) maxEl.value = '3000';
    showToast('Recorte atualizado: Sem Mega-Deals (R$ 30 MM a R$ 3.000 MM).');
  } else if (mode === 'no_outliers') {
    minPassivoMM = 30;
    maxPassivoMM = 10000;
    if (minEl) minEl.value = '30';
    if (maxEl) maxEl.value = '10000';
    showToast('Recorte atualizado: Sem Outliers (R$ 30 MM a R$ 10.000 MM).');
  } else if (mode === 'middle') {
    minPassivoMM = 30;
    maxPassivoMM = 500;
    if (minEl) minEl.value = '30';
    if (maxEl) maxEl.value = '500';
    showToast('Recorte atualizado: Middle Market (R$ 30 MM a R$ 500 MM).');
  }

  renderSubTabs();
  renderSectionContent();
  syncUrlHash(false);
}

function renderActiveEntityFilterBar() {
  const bar = document.getElementById('activeEntityFilterBar');
  if (!bar) return;
  if (!activeEntityFilter || !activeEntityFilter.dealIds) {
    bar.style.display = 'none';
    bar.innerHTML = '';
    return;
  }
  const cnt = activeEntityFilter.dealIds.size;
  bar.style.display = 'flex';
  bar.innerHTML = `
    <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
      <span style="font-size:11px; font-weight:800; color:#063630; text-transform:uppercase; letter-spacing:0.04em;">Filtro de Entidade Ativo:</span>
      <span class="entity-filter-chip">
        <span>${escapeHtml(activeEntityFilter.category)} &mdash; ${escapeHtml(activeEntityFilter.label)} (${cnt} ${cnt === 1 ? 'caso' : 'casos'})</span>
        <button type="button" class="entity-chip-dismiss" onclick="clearEntityFilter()" aria-label="Remover filtro de entidade">&#10005;</button>
      </span>
    </div>
    <button type="button" class="btn-action" style="padding:3px 10px; font-size:11px;" onclick="clearEntityFilter()">&#10005; Limpar</button>
  `;
}

function clearEntityFilter() {
  activeEntityFilter = null;
  currentPage = 1;
  renderActiveEntityFilterBar();
  renderSubTabs();
  renderSectionContent();
  syncUrlHash(true);
  showToast('Filtro de entidade removido.');
}

function activateEntityFilter(category, label, dealIdsIterable) {
  const dealIds = new Set(Array.from(dealIdsIterable || [], id => String(id)));
  activeEntityFilter = {
    category: String(category || 'Entidade'),
    label: String(label || ''),
    dealIds
  };

  // Ensure no secondary filter or passivo cutoff hides any of the exact N matched cases
  currentProcessType = '';
  currentUf = '';
  currentSetor = '';
  currentPorte = '';
  searchTerm = '';

  const matchedDeals = DEALS_DATA.filter(d => dealIds.has(String(d.id)));
  const hasBelowFloor = matchedDeals.some(d => Number(d.passivo_mm || 0) < (minPassivoMM || 0));
  const hasAboveCeil = maxPassivoMM !== null && matchedDeals.some(d => Number(d.passivo_mm || 0) > maxPassivoMM);
  if (hasBelowFloor) {
    minPassivoMM = 0;
  }
  if (hasAboveCeil) {
    maxPassivoMM = null;
  }

  syncFilterDomControlsFromState();
  renderActiveEntityFilterBar();
  switchMainSection('operacao');
  showToast(`${activeEntityFilter.category}: ${activeEntityFilter.label} (${dealIds.size} ${dealIds.size === 1 ? 'caso' : 'casos'})`);
}

function activateEntityFilterFromCard(regKey) {
  const entry = entityFilterRegistry.get(regKey) || entityFilterRegistry[regKey];
  if (!entry) return;
  activateEntityFilter(entry.category, entry.label, entry.dealIds);
}

function resetAllFilters() {
  currentProcessType = '';
  currentUf = '';
  currentSetor = '';
  currentPorte = '';
  if (!userHasCustomSort) currentSort = DEFAULT_SORT;
  searchTerm = '';
  minPassivoMM = 30;
  maxPassivoMM = null;
  activeQuickToggle = 'all';
  activeEntityFilter = null;
  currentPage = 1;

  syncFilterDomControlsFromState();
  renderActiveEntityFilterBar();
  renderSubTabs();
  renderSectionContent();
  syncUrlHash(true);
  showToast('Todos os filtros foram limpos (Piso restaurado para R$ 30 MM).');
}

// ==========================================================================
// 3. Helpers & Classifiers
// ==========================================================================
function isUpiEligible(d) {
  const blob = [d.tese || '', d.perfil_passivo || '', d.fase || '', ...(d.watchdog_triggers || [])].join(' ').toLowerCase();
  return ['upi', 'alienação', 'desinvestimento', 'leilão', 'fazenda', 'silo', 'armazém', 'marca', 'usina', 'parque fabril', 'campi', 'sale & leaseback', 'imóve'].some(k => blob.includes(k));
}

function getUpiCategory(d) {
  const s = (d.setor_macro || '').toLowerCase();
  const blob = ((d.tese || '') + ' ' + (d.perfil_passivo || '')).toLowerCase();
  if (s.includes('agro') || /\b(fazendas?|silos?|armaz[eé]ns?|terras\s+rurais|gr[aã]os|usinas?\s+sucro|sementes|biol[oó]gicos|cprs?)\b/.test(blob)) {
    return 'upi_agro';
  }
  if (
    s.includes('indústria') ||
    s.includes('varejo') ||
    s.includes('financeiros') ||
    s.includes('logística') ||
    /\b(parque\s+fabril|f[aá]bricas?|planta\s+industrial|maquin[aá]rios?|marcas?|frotas?|carteiras?\s+de\s+cr[eé]dito|carteiras?\s+de\s+receb[ií]veis|ccbs?|direitos\s+credit[oó]rios|estoques?)\b/.test(blob)
  ) {
    if (!/\b(campi|campus|hospital|shopping|concess[aã]o|hidrel[eé]trica|e[oó]lica|solar|linha\s+de\s+transmiss[aã]o|subesta[cç][aã]o|spe\s+imobili[aá]ria|edif[ií]cio|incorporadora)\b/.test(blob)) {
      return 'upi_ind';
    }
  }
  return 'upi_imob';
}

function isDebenturesEligible(d) {
  const perfilClean = String(d.perfil_passivo || '').replace(/bancário\s*[+/]\s*mercado de capitais/gi, '');
  const afClean = String(d.agentes_fiduciarios || '').replace(/monitoramento via escrituras\s*\/\s*n\/a/gi, '').replace(/n\/a\s*\([^)]*\)/gi, '');
  const secClean = String(d.securitizadoras || '').replace(/sem securitizadora reportada[^,]*/gi, '').replace(/n\/a\s*\([^)]*\)/gi, '');
  const blob = [perfilClean, d.credores || '', d.tese || '', d.processo || '', d.tribunal || '', afClean, secClean, ...(d.watchdog_triggers || [])].join(' ');
  const dcmRegex = /\b(deb[eê]ntures?|debenturistas?|cras?|cris?|fidcs?|cvm|agds?|notas?\s+comerciais|v[oó]rtx|pent[aá]gono|oliveira\s+trust|virgo|opea|vert\s+(?:cia\.?\s+|companhia\s+)?securitizadora|reit\s+securitizadora|euro\s+securitizadora|audax|covenants?|waivers?|standstill|fitch|moody|bonds?|bondholders?)\b/i;
  return dcmRegex.test(blob);
}

function hasScheduledAssemblyOrAuction(d) {
  if (d && d.calendar_meta && d.calendar_meta.is_fixed_edital) return true;
  const rawBlob = `${d.tese || ''} ${d.proximas_acoes || ''} ${d.fase || ''}`;
  const blob = rawBlob.toLowerCase();
  if (/\b(agc|agd|assembleia|leil[aã]o|hasta\s+p[uú]blica|media[cç][aã]o)\b/i.test(blob)) return true;

  const todayDt = parseDateBR(getBrazilTodayIso()) || new Date();
  // Require either an explicit 4-digit year (DD/MM/202X) OR a date preposition before DD/MM, excluding legal quorum fractions (1/3, 2/3, 3/4)
  const dateRegex = /(?:(\b\d{1,2})\/(\d{1,2})\/(202\d)\b)|(?:\b(?:dia|em|para|data|realizar-se\s+em|marcada\s+para)\s+(\d{1,2})\/(\d{1,2})(?:\/(202\d))?\b)/gi;
  let m;
  while ((m = dateRegex.exec(rawBlob)) !== null) {
    const day = parseInt(m[1] || m[4], 10);
    const mon = parseInt(m[2] || m[5], 10);
    const yrRaw = m[3] || m[6];
    if (day < 1 || day > 31 || mon < 1 || mon > 12) continue;
    const prefixCtx = rawBlob.slice(Math.max(0, m.index - 24), m.index).toLowerCase();
    if (/(?:qu[oó]rum|mais\s+de|m[ií]nimo\s+de|aprova[cç][aã]o\s+de)\s*$/.test(prefixCtx) && !yrRaw) continue;
    const yr = yrRaw ? parseInt(yrRaw, 10) : todayDt.getFullYear();
    const cand = new Date(yr, mon - 1, day, 12, 0, 0);
    if (cand.getFullYear() !== yr || cand.getMonth() !== mon - 1 || cand.getDate() !== day) continue;
    const diffDays = Math.round((cand.getTime() - todayDt.getTime()) / 86400000);
    if (diffDays >= -7 && diffDays <= 120) return true;
  }
  return false;
}

function formatNumberBR(val) {
  if (isNaN(val) || val === null || val === undefined) return '0';
  return Math.round(Number(val)).toLocaleString('pt-BR');
}

function formatScoreBR(val) {
  const n = Number(val || 8.5);
  return n.toFixed(1).replace('.', ',');
}

function formatPassivoBR(valMm, opts = {}) {
  if (VK) return VK.formatPassivoBR(valMm, opts);
  const n = Number(valMm);
  if (!Number.isFinite(n) || n < 0 || (n === 0 && !opts.allowZero)) return 'não mapeado';
  if (n >= 1000) return `R$ ${(n / 1000.0).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} Bi`;
  return `R$ ${Math.round(n).toLocaleString('pt-BR')} MM`;
}

function formatFitBR(val) {
  return VK ? VK.formatFitBR(val) : (Number(val || 0) > 10 ? Number(val) / 10 : Number(val || 0)).toFixed(1).replace('.', ',');
}

function formatDataAgeBR(isoDate) {
  return VK ? VK.formatDataAgeBR(isoDate, getBrazilTodayIso()) : 'sem data';
}

function formatKpiScale(val) {
  if (VK) return VK.formatPassivoScale(val, { allowZero: true });
  if (isNaN(val) || !val) return '0 MM';
  if (val >= 1000) {
    return `${(val / 1000.0).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} Bi`;
  }
  return `${Math.round(val).toLocaleString('pt-BR')} MM`;
}

function formatDateBR(dateStr) {
  if (!dateStr) return 'sem data';
  const clean = String(dateStr).split('T')[0].trim();
  if (!clean || clean.toUpperCase() === 'N/D' || clean.toUpperCase() === 'TBD') return 'sem data';
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(clean)) return clean;
  const parts = clean.split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : clean;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// ==========================================================================
// 4. Main Section & Sub-Tab Navigation + Tier 0 Deduplication
// ==========================================================================
function switchMainSection(secId, explicitSubId = '') {
  const normalized = normalizeLegacySectionAndSub(secId, explicitSubId);
  const resolvedSec = normalized.sec;
  const resolvedSub = normalized.sub;

  if (!(resolvedSec === 'mercado' && resolvedSub === 'geo_all') && leafletMapInstance) {
    try { leafletMapInstance.remove(); } catch (e) {}
    leafletMapInstance = null;
  }
  currentMainSection = resolvedSec;
  currentSubTab = resolvedSub;
  if (!userHasCustomSort) currentSort = DEFAULT_SORT;
  currentPage = 1;
  document.querySelectorAll('.nav-link-btn').forEach(b => {
    b.classList.remove('active');
    b.setAttribute('aria-selected', 'false');
  });
  const activeNav = document.getElementById(`nav-${resolvedSec}`);
  if (activeNav) {
    activeNav.classList.add('active');
    activeNav.setAttribute('aria-selected', 'true');
  }

  const cfg = SECTION_CONFIG[resolvedSec] || SECTION_CONFIG.operacao;
  const titleEl = document.getElementById('pageMainTitle');
  const subEl = document.getElementById('pageMainSubtitle');
  const filterEl = document.getElementById('filterConsole');
  if (titleEl) titleEl.textContent = resolveDynamicCaseText(cfg.pageTitle);
  if (subEl) subEl.textContent = resolveDynamicCaseText(cfg.pageSubtitle);
  if (filterEl) filterEl.style.display = shouldShowFilterConsole(resolvedSec, resolvedSub) ? 'flex' : 'none';

  renderSubTabs();
  renderSectionContent();
  syncUrlHash(true);
}

function selectSubTab(subId) {
  if (!(currentMainSection === 'mercado' && subId === 'geo_all') && leafletMapInstance) {
    try { leafletMapInstance.remove(); } catch (e) {}
    leafletMapInstance = null;
  }
  currentSubTab = subId;
  if (!userHasCustomSort) currentSort = DEFAULT_SORT;
  currentPage = 1;
  const cfg = SECTION_CONFIG[currentMainSection] || SECTION_CONFIG.operacao;
  const st = cfg.subtabs.find(s => s.id === subId);
  if (st) {
    const titleEl = document.getElementById('subSectionTitle');
    const descEl = document.getElementById('subSectionDesc');
    if (titleEl) titleEl.textContent = resolveDynamicCaseText(st.title);
    if (descEl) descEl.textContent = resolveDynamicCaseText(st.desc);
  }
  const filterEl = document.getElementById('filterConsole');
  if (filterEl) filterEl.style.display = shouldShowFilterConsole(currentMainSection, subId) ? 'flex' : 'none';

  renderSubTabs();
  renderSectionContent();
  syncUrlHash(true);
}

function getMergedTier0Targets() {
  if (!Array.isArray(LIVE_TIER0_DATA) || LIVE_TIER0_DATA.length === 0) return [];
  const existingCnpjs = new Set();
  const existingBaseNames = new Set();
  const existingStems = new Set();

  (DEALS_DATA || []).forEach(d => {
    if (!d) return;
    const digits = String(d.cnpj || '').replace(/\D/g, '');
    if (digits.length >= 11) existingCnpjs.add(digits);
    const baseName = normalizeTextNoAccents(String(d.empresa || '').split('(')[0].trim());
    if (baseName.length >= 3) existingBaseNames.add(baseName);
    const stem = normalizeCompanyStem(d.empresa);
    if (stem.length >= 3) existingStems.add(stem);
  });

  const uniqueTargets = [];
  LIVE_TIER0_DATA.forEach((t0, origIdx) => {
    if (!t0 || !t0.empresa || isBlockedEntityToken(t0.empresa) || isMockTier0Archetype(t0)) return;
    const digits = String(t0.cnpj || '').replace(/\D/g, '');
    const baseName = normalizeTextNoAccents(String(t0.empresa || '').split('(')[0].trim());
    const stem = normalizeCompanyStem(t0.empresa);
    if (digits.length >= 11 && existingCnpjs.has(digits)) return;
    if (baseName.length >= 3 && existingBaseNames.has(baseName)) return;
    if (stem.length >= 3 && existingStems.has(stem)) return;

    if (digits.length >= 11) existingCnpjs.add(digits);
    if (baseName.length >= 3) existingBaseNames.add(baseName);
    if (stem.length >= 3) existingStems.add(stem);
    uniqueTargets.push({ ...t0, _origIdx: origIdx });
  });
  return uniqueTargets;
}

function getFilteredCvmTier0Leads() {
  if (activeEntityFilter && activeEntityFilter.dealIds) return [];
  const raw = Array.isArray(liveLeadsData?.tier0_leads) ? liveLeadsData.tier0_leads : [];
  if (raw.length === 0) return [];
  return raw.filter(lead => {
    if (!lead || !lead.empresa || isBlockedEntityToken(lead.empresa)) return false;
    if (cvmTier0OnlyNew && lead.in_pipeline) return false;
    if (cvmTier0SignalFilter && cvmTier0SignalFilter !== 'all') {
      const sigLow = normalizeTextNoAccents(lead.signal_type || '');
      const origins = Array.isArray(lead.origins) ? lead.origins : [lead.lead_origin || 'CVM IPE'];
      if (cvmTier0SignalFilter === 'ipe' && !origins.some(o => String(o).includes('IPE'))) return false;
      if (cvmTier0SignalFilter === 'cra_cri' && !origins.some(o => String(o).includes('CRA') || String(o).includes('CRI'))) return false;
      if (cvmTier0SignalFilter === 'itr' && !origins.some(o => String(o).includes('ITR'))) return false;
      if (cvmTier0SignalFilter === 'agd' && !sigLow.includes('agd') && !sigLow.includes('waiver')) return false;
      if (cvmTier0SignalFilter === 'cautelar' && !sigLow.includes('cautelar') && !sigLow.includes('pre')) return false;
      if (cvmTier0SignalFilter === 'default' && !sigLow.includes('vencimento') && !sigLow.includes('default') && !sigLow.includes('atraso')) return false;
      if (cvmTier0SignalFilter === 'carveout' && !sigLow.includes('carve') && !sigLow.includes('desinvestimento')) return false;
    }
    if (currentUf !== '' && lead.uf && String(lead.uf).toUpperCase() !== currentUf) return false;
    if (searchTerm !== '') {
      const blob = normalizeTextNoAccents([
        lead.empresa, lead.cnpj, lead.signal_type, lead.assunto,
        lead.categoria_cvm, lead.uf, lead.municipio, lead.securitizadora, lead.agente_fiduciario,
        ...(lead.qsa_preview || []), ...(lead.shared_qsa_peers || [])
      ].join(' '));
      if (!blob.includes(searchTerm)) return false;
    }
    return true;
  });
}

function setCvmTier0Filter(sigType, onlyNewVal) {
  if (sigType !== undefined && sigType !== null) cvmTier0SignalFilter = sigType;
  if (onlyNewVal !== undefined && onlyNewVal !== null) cvmTier0OnlyNew = Boolean(onlyNewVal);
  renderSectionContent();
}

function getFilteredTier0Targets() {
  if (activeEntityFilter && activeEntityFilter.dealIds) return [];
  const merged = getMergedTier0Targets();
  if (merged.length === 0) return [];
  return merged.filter(t0 => {
    if (!matchesPassivoCutoff(t0)) return false;
    if (currentSetor !== '') {
      const sMatch = t0.setor_macro === currentSetor
        || (currentSetor === 'Imobiliário & Construção' && String(t0.setor_macro || '').includes('Construção'));
      if (!sMatch) return false;
    }
    if (currentUf !== '') {
      const regUpper = String(t0.regiao || '').toUpperCase();
      if (!new RegExp(`\\b${currentUf}\\b`).test(regUpper)) return false;
    }
    if (currentPorte !== '') {
      const p = Number(t0.passivo_mm || 0);
      if (currentPorte === 'small' && p >= 30) return false;
      if (currentPorte === 'mid' && (p < 30 || p >= 100)) return false;
      if (currentPorte === 'upper' && (p < 100 || p >= 500)) return false;
      if (currentPorte === 'large' && (p < 500 || p >= 1000)) return false;
      if (currentPorte === 'mega' && p < 1000) return false;
    }
    if (searchTerm !== '') {
      const blob = normalizeTextNoAccents([t0.empresa, t0.cnpj, t0.setor_macro, t0.regiao, t0.vetores, t0.tese, t0.fontes].join(' '));
      if (!blob.includes(searchTerm)) return false;
    }
    return true;
  });
}

function renderSubTabs() {
  const cfg = SECTION_CONFIG[currentMainSection] || SECTION_CONFIG.operacao;
  const bar = document.getElementById('subtabPillsBar');
  if (!bar) return;
  const stillBooting = typeof isInitialBootLoading !== 'undefined' && isInitialBootLoading && DEALS_DATA.length === 0;
  const baseDeals = DEALS_DATA.filter(d => {
    if (activeEntityFilter && activeEntityFilter.dealIds && !activeEntityFilter.dealIds.has(String(d.id))) return false;
    return matchesPassivoCutoff(d);
  });

  let html = '';
  cfg.subtabs.forEach(st => {
    const isActive = st.id === currentSubTab;
    let countBadge = '';
    if (currentMainSection === 'operacao') {
      if (st.id === 'mandatos_crm') {
        const crmCnt = Array.isArray(LIVE_MANDATOS_DATA) ? LIVE_MANDATOS_DATA.length : 0;
        countBadge = `<span class="pill-count" id="subtab-count-${st.id}">${crmCnt}</span>`;
      } else if (st.id === 'watchlist') {
        const wlCnt = stillBooting ? '--' : baseDeals.filter(d => isDealWatchlisted(d.id)).length;
        countBadge = `<span class="pill-count" id="subtab-count-${st.id}">${wlCnt}</span>`;
      } else {
        let cnt = baseDeals.filter(d => {
          if (st.id === 'all') return true;
          if (st.id === 'debentures') return isDebenturesEligible(d);
          return d.strategy_id === st.id;
        }).length;
        if (st.id === 'precursor' && !activeEntityFilter) {
          cnt += getMergedTier0Targets().filter(matchesPassivoCutoff).length;
          cnt += Array.isArray(liveLeadsData?.tier0_leads) ? liveLeadsData.tier0_leads.length : 0;
        }
        countBadge = `<span class="pill-count" id="subtab-count-${st.id}">${stillBooting ? '--' : cnt}</span>`;
      }
    } else if (currentMainSection === 'upis') {
      const upis = baseDeals.filter(isUpiEligible);
      const cnt = st.id === 'upi_all' ? upis.length : upis.filter(d => getUpiCategory(d) === st.id).length;
      countBadge = `<span class="pill-count" id="subtab-count-${st.id}">${stillBooting ? '--' : cnt}</span>`;
    } else if (currentMainSection === 'prazos') {
      const cnt = baseDeals.filter(d => {
        if (st.id === 'prazos_all' || st.id === 'prazos_calendario' || st.id === 'prazos_mensal') return true;
        if (st.id === 'prazos_agc') return hasScheduledAssemblyOrAuction(d);
        if (st.id === 'prazos_cautelar') return d.tipo_processo === 'Cautelar / Pré-RJ';
        return true;
      }).length;
      countBadge = `<span class="pill-count" id="subtab-count-${st.id}">${stillBooting ? '--' : cnt}</span>`;
    } else if (currentMainSection === 'noticias' && typeof getAllCombinedNews === 'function') {
      const allN = getAllCombinedNews();
      const cnt = allN.filter(n => {
        if (st.id === 'news_all') return true;
        if (st.id === 'news_rj') return n.categoria === 'Pedido de RJ' || n.categoria === 'Cautelar 20-B';
        if (st.id === 'news_dcm') return n.categoria === 'Waiver / AGD' || n.categoria === 'Downgrade Rating';
        if (st.id === 'news_upi_falencia') return n.categoria === 'Leilão de UPI' || n.categoria === 'Falência';
        return true;
      }).length;
      countBadge = `<span class="pill-count" id="subtab-count-${st.id}">${stillBooting && allN.length === 0 ? '--' : cnt}</span>`;
    } else if (currentMainSection === 'energia' && st.id === 'curtailment_usinas') {
      const plantCnt = Array.isArray(liveEnergyData?.top_curtailment_plants) ? liveEnergyData.top_curtailment_plants.length : 0;
      countBadge = `<span class="pill-count" id="subtab-count-${st.id}">${plantCnt || '--'}</span>`;
    } else if (currentMainSection === 'energia' && st.id === 'pipeline_energia') {
      const engCnt = DEALS_DATA.filter(d => d.setor_macro === 'Energia & Infraestrutura').length;
      countBadge = `<span class="pill-count" id="subtab-count-${st.id}">${stillBooting ? '--' : engCnt}</span>`;
    } else if (currentMainSection === 'mercado') {
      if (st.id === 'geo_all') {
        countBadge = `<span class="pill-count" id="subtab-count-${st.id}">${stillBooting ? '--' : baseDeals.length}</span>`;
      } else if (st.id === 'tracking_pres') {
        countBadge = `<span class="pill-count" id="subtab-count-${st.id}">${TRACKING_PRES_YTD_DATA.length}</span>`;
      }
    }

    html += `
      <button class="subtab-pill ${isActive ? 'active' : ''}" role="tab" aria-selected="${isActive ? 'true' : 'false'}" id="subtab-pill-${st.id}" onclick="selectSubTab('${st.id}')">
        <span>${escapeHtml(resolveDynamicCaseText(st.label))}</span>
        ${countBadge}
      </button>
    `;

    if (isActive) {
      const titleEl = document.getElementById('subSectionTitle');
      const descEl = document.getElementById('subSectionDesc');
      if (titleEl) titleEl.textContent = resolveDynamicCaseText(st.title);
      if (descEl) descEl.textContent = resolveDynamicCaseText(st.desc);
    }
  });

  bar.innerHTML = html;
  if (typeof syncNewsCounters === 'function') {
    syncNewsCounters();
  }
}

// ==========================================================================
// 5. Filtering, Sorting & KPI Recalculation Engine
// ==========================================================================
function matchesEnergySubmarketFilter(item) {
  if (!selectedSinSubmarket || selectedSinSubmarket === 'SIN') return true;
  const subMeta = String(item.energy_meta?.submercado || '').toLowerCase();
  const reg = String(item.regiao_macro || '').toLowerCase();
  const uf = String(item.uf || '').toUpperCase();
  if (selectedSinSubmarket === 'SE') {
    return subMeta.includes('sudeste') || subMeta.includes('se/co') || reg === 'sudeste' || reg === 'centro-oeste' || ['SP', 'RJ', 'MG', 'ES', 'GO', 'MT', 'MS', 'DF'].includes(uf);
  }
  if (selectedSinSubmarket === 'S') {
    return subMeta.includes('sul') || reg === 'sul' || ['PR', 'SC', 'RS'].includes(uf);
  }
  if (selectedSinSubmarket === 'NE') {
    return subMeta.includes('nordeste') || reg === 'nordeste' || ['BA', 'CE', 'PE', 'RN', 'PB', 'AL', 'SE', 'PI'].includes(uf);
  }
  if (selectedSinSubmarket === 'N') {
    return subMeta.includes('norte') || reg === 'norte' || ['PA', 'AM', 'TO', 'MA', 'RO', 'AP', 'RR', 'AC'].includes(uf);
  }
  return true;
}

function getFilteredDeals() {
  const base = DEALS_DATA.filter(item => {
    if (activeEntityFilter && activeEntityFilter.dealIds) {
      if (!activeEntityFilter.dealIds.has(String(item.id))) return false;
    }

    if (currentMainSection === 'energia') {
      if (item.setor_macro !== 'Energia & Infraestrutura') return false;
      if (!matchesEnergySubmarketFilter(item)) return false;
      return true;
    }

    if (!matchesPassivoCutoff(item)) return false;

    if (currentMainSection === 'operacao') {
      if (currentSubTab === 'watchlist') {
        if (!isDealWatchlisted(item.id)) return false;
      } else if (currentSubTab === 'mandatos_crm') {
        return true;
      } else if (currentSubTab !== 'all') {
        if (currentSubTab === 'debentures' && !isDebenturesEligible(item)) return false;
        if (currentSubTab !== 'debentures' && item.strategy_id !== currentSubTab) return false;
      }
    } else if (currentMainSection === 'upis') {
      if (!isUpiEligible(item)) return false;
      if (currentSubTab !== 'upi_all' && getUpiCategory(item) !== currentSubTab) return false;
    } else if (currentMainSection === 'prazos') {
      if (currentSubTab === 'prazos_agc' && !(Boolean(item.calendar_meta?.is_fixed_edital) || hasScheduledAssemblyOrAuction(item))) return false;
      if (currentSubTab === 'prazos_cautelar' && item.tipo_processo !== 'Cautelar / Pré-RJ') return false;
    } else if (currentMainSection === 'mercado' && currentSubTab === 'geo_all') {
      if (currentMapRegionFilter === 'Sudeste' && item.regiao_macro !== 'Sudeste') return false;
      if (currentMapRegionFilter === 'Sul' && item.regiao_macro !== 'Sul') return false;
      if (currentMapRegionFilter === 'Centro-Oeste' && item.regiao_macro !== 'Centro-Oeste') return false;
      if (currentMapRegionFilter === 'NorteNordeste' && item.regiao_macro !== 'Norte' && item.regiao_macro !== 'Nordeste') return false;
    }

    if (shouldShowFilterConsole(currentMainSection, currentSubTab)) {
      if (currentProcessType !== '') {
        if (currentProcessType === 'Falência / Liquidação') {
          if (item.subtipo_processo !== 'Falência / Liquidação') return false;
        } else if (currentProcessType === 'PRJ') {
          if (item.tipo_processo !== 'PRJ' || item.subtipo_processo === 'Falência / Liquidação') return false;
        } else if (item.tipo_processo !== currentProcessType) {
          return false;
        }
      }
      if (currentUf !== '' && item.uf !== currentUf) return false;
      if (currentSetor !== '' && item.setor_macro !== currentSetor) return false;
      if (currentPorte !== '') {
        const p = item.passivo_mm || 0;
        if (currentPorte === 'small' && p >= 30) return false;
        if (currentPorte === 'mid' && (p < 30 || p >= 100)) return false;
        if (currentPorte === 'upper' && (p < 100 || p >= 500)) return false;
        if (currentPorte === 'large' && (p < 500 || p >= 1000)) return false;
        if (currentPorte === 'mega' && p < 1000) return false;
      }
      if (searchTerm !== '') {
        const blob = item._searchBlob || normalizeTextNoAccents([
          item.empresa, item.cnpj, item.credores, item.tribunal,
          item.processo, item.tese, item.setor_macro, item.cidade,
          item.uf, item.perfil_passivo, item.advocacia, item.aj,
          item.agentes_fiduciarios, item.securitizadoras, item.ticker,
          item.descricao_empresa, ...(item.watchdog_triggers || [])
        ].join(' '));
        if (!blob.includes(searchTerm)) return false;
      }
    }
    return true;
  });

  return base.sort((a, b) => {
    if (currentSort === 'fit_desc') return (b.fit_score || 0) - (a.fit_score || 0) || (b.score || 0) - (a.score || 0);
    if (currentSort === 'fit_asc') return (a.fit_score || 0) - (b.fit_score || 0);
    if (currentSort === 'passivo_desc') return (b.passivo_mm || 0) - (a.passivo_mm || 0);
    if (currentSort === 'passivo_asc') return (a.passivo_mm || 0) - (b.passivo_mm || 0);
    if (currentSort === 'score_desc') return (b.score || 0) - (a.score || 0);
    if (currentSort === 'score_asc') return (a.score || 0) - (b.score || 0);
    if (currentSort === 'empresa_asc') return String(a.empresa || '').localeCompare(String(b.empresa || ''));
    if (currentSort === 'empresa_desc') return String(b.empresa || '').localeCompare(String(a.empresa || ''));
    if (currentSort === 'cnpj_asc') return String(a.cnpj || '').localeCompare(String(b.cnpj || ''));
    if (currentSort === 'cnpj_desc') return String(b.cnpj || '').localeCompare(String(a.cnpj || ''));
    if (currentSort === 'setor_asc') return String(a.setor_macro || '').localeCompare(String(b.setor_macro || ''));
    if (currentSort === 'setor_desc') return String(b.setor_macro || '').localeCompare(String(a.setor_macro || ''));
    const aEvt = normalizeIsoDateStr(a.data_evento, '');
    const bEvt = normalizeIsoDateStr(b.data_evento, '');
    const aAdd = normalizeIsoDateStr(a.data_adicao, aEvt);
    const bAdd = normalizeIsoDateStr(b.data_adicao, bEvt);
    if (currentSort === 'inclusao_desc') {
      const cmp = (bAdd || '0000-00-00').localeCompare(aAdd || '0000-00-00');
      return cmp !== 0 ? cmp : (bEvt || '0000-00-00').localeCompare(aEvt || '0000-00-00');
    }
    if (currentSort === 'inclusao_asc') {
      const cmp = (aAdd || '9999-99-99').localeCompare(bAdd || '9999-99-99');
      return cmp !== 0 ? cmp : (aEvt || '9999-99-99').localeCompare(bEvt || '9999-99-99');
    }
    if (currentSort === 'movimento_asc') {
      return aEvt.localeCompare(bEvt);
    }
    return bEvt.localeCompare(aEvt);
  });
}

function toggleTableColumnSort(colKey) {
  if (colKey === 'movimento') {
    currentSort = currentSort === 'movimento_desc' ? 'movimento_asc' : 'movimento_desc';
  } else if (colKey === 'fit') {
    currentSort = currentSort === 'fit_desc' ? 'fit_asc' : 'fit_desc';
  } else if (colKey === 'inclusao') {
    currentSort = currentSort === 'inclusao_desc' ? 'inclusao_asc' : 'inclusao_desc';
  } else if (colKey === 'passivo') {
    currentSort = currentSort === 'passivo_desc' ? 'passivo_asc' : 'passivo_desc';
  } else if (colKey === 'score') {
    currentSort = currentSort === 'score_desc' ? 'score_asc' : 'score_desc';
  } else if (colKey === 'empresa') {
    currentSort = currentSort === 'empresa_asc' ? 'empresa_desc' : 'empresa_asc';
  } else if (colKey === 'cnpj') {
    currentSort = currentSort === 'cnpj_asc' ? 'cnpj_desc' : 'cnpj_asc';
  } else if (colKey === 'setor') {
    currentSort = currentSort === 'setor_asc' ? 'setor_desc' : 'setor_asc';
  }
  userHasCustomSort = true;
  currentPage = 1;
  const sel = document.getElementById('selectSort');
  if (sel && [...sel.options].some(o => o.value === currentSort)) {
    sel.value = currentSort;
  }
  renderSectionContent();
  syncUrlHash(false);
}

function updateExecutiveKPIs(deals) {
  if (typeof isInitialBootLoading !== 'undefined' && isInitialBootLoading && DEALS_DATA.length === 0 && !initialLoadFailed) {
    const setShimmer = id => {
      const el = document.getElementById(id);
      if (el) el.innerHTML = '<span class="skeleton-shimmer">--</span>';
    };
    setShimmer('kpiTotalVolume');
    setShimmer('kpiActiveDeals');
    setShimmer('kpiAvgTicket');
    setShimmer('kpiMaxPassivo');
    setShimmer('kpiJurisdictions');
    ['proc-count-all', 'proc-count-prj', 'proc-count-cautelar', 'proc-count-pre', 'proc-count-falencia', 'proc-count-tier0'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.textContent = '--';
    });
    return;
  }

  const tier0Extra = (currentMainSection === 'operacao' && currentSubTab === 'precursor') ? getFilteredTier0Targets() : [];
  const combinedForKpi = tier0Extra.length > 0 ? [...deals, ...tier0Extra] : deals;
  const totalVol = combinedForKpi.reduce((s, d) => s + (d.passivo_mm || 0), 0);
  const avgVol = combinedForKpi.length > 0 ? totalVol / combinedForKpi.length : 0;
  let maxDeal = { empresa: 'N/A', passivo_mm: 0 };
  combinedForKpi.forEach(d => {
    if ((d.passivo_mm || 0) > maxDeal.passivo_mm) maxDeal = d;
  });
  const ufs = new Set(deals.map(d => d.uf).filter(Boolean));
  const upiCount = deals.filter(isUpiEligible).length;

  let cutoffDesc = `Piso >= R$ ${formatNumberBR(minPassivoMM)} MM`;
  if (maxPassivoMM !== null) {
    cutoffDesc += ` | Teto <= R$ ${formatNumberBR(maxPassivoMM)} MM`;
  } else {
    cutoffDesc += ` | Sem teto`;
  }

  const kpiVolEl = document.getElementById('kpiTotalVolume');
  if (kpiVolEl) kpiVolEl.textContent = `R$ ${formatKpiScale(totalVol)}`;
  const kpiSubEl = document.getElementById('kpiVolumeSub');
  if (kpiSubEl) kpiSubEl.textContent = cutoffDesc;
  const kpiDealsEl = document.getElementById('kpiActiveDeals');
  if (kpiDealsEl) kpiDealsEl.textContent = combinedForKpi.length;
  const kpiAvgEl = document.getElementById('kpiAvgTicket');
  if (kpiAvgEl) kpiAvgEl.textContent = `R$ ${formatKpiScale(avgVol)}`;
  const kpiMaxEl = document.getElementById('kpiMaxPassivo');
  if (kpiMaxEl) kpiMaxEl.textContent = `R$ ${formatKpiScale(maxDeal.passivo_mm)}`;
  const kpiMaxCompEl = document.getElementById('kpiMaxCompany');
  if (kpiMaxCompEl) kpiMaxCompEl.textContent = maxDeal.empresa;
  const kpiJurEl = document.getElementById('kpiJurisdictions');
  if (kpiJurEl) kpiJurEl.textContent = VK ? VK.formatPluralBR(ufs.size, 'UF', 'UFs') : `${ufs.size} ${ufs.size === 1 ? 'UF' : 'UFs'}`;
  const kpiUpiEl = document.getElementById('kpiUpiCountSub');
  if (kpiUpiEl) kpiUpiEl.textContent = upiCount === 1 ? '1 caso com UPI mapeada' : `${upiCount} casos com UPIs mapeadas`;

  const baseWithoutPhase = DEALS_DATA.filter(d => {
    if (activeEntityFilter && activeEntityFilter.dealIds && !activeEntityFilter.dealIds.has(String(d.id))) return false;
    if (!matchesPassivoCutoff(d)) return false;
    if (currentMainSection === 'operacao') {
      if (currentSubTab === 'watchlist' && !isDealWatchlisted(d.id)) return false;
      if (currentSubTab !== 'all' && currentSubTab !== 'watchlist' && currentSubTab !== 'mandatos_crm') {
        if (currentSubTab === 'debentures' && !isDebenturesEligible(d)) return false;
        if (currentSubTab !== 'debentures' && d.strategy_id !== currentSubTab) return false;
      }
    }
    if (shouldShowFilterConsole(currentMainSection, currentSubTab)) {
      if (currentUf !== '' && d.uf !== currentUf) return false;
      if (currentSetor !== '' && d.setor_macro !== currentSetor) return false;
      if (currentPorte !== '') {
        const p = d.passivo_mm || 0;
        if (currentPorte === 'small' && p >= 30) return false;
        if (currentPorte === 'mid' && (p < 30 || p >= 100)) return false;
        if (currentPorte === 'upper' && (p < 100 || p >= 500)) return false;
        if (currentPorte === 'large' && (p < 500 || p >= 1000)) return false;
        if (currentPorte === 'mega' && p < 1000) return false;
      }
      if (searchTerm !== '') {
        const blob = d._searchBlob || normalizeTextNoAccents([
          d.empresa, d.cnpj, ...(d.cnpjs || []), d.credores, d.tribunal,
          d.processo, d.tese, d.setor_macro, d.cidade, d.uf, d.descricao_empresa
        ].join(' '));
        if (!blob.includes(searchTerm)) return false;
      }
    }
    return true;
  });
  const setTxt = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
  setTxt('proc-count-all', baseWithoutPhase.length);
  setTxt('proc-count-prj', baseWithoutPhase.filter(d => d.tipo_processo === 'PRJ' && d.subtipo_processo !== 'Falência / Liquidação').length);
  setTxt('proc-count-cautelar', baseWithoutPhase.filter(d => d.tipo_processo === 'Cautelar / Pré-RJ').length);
  setTxt('proc-count-pre', baseWithoutPhase.filter(d => d.tipo_processo === 'PRE').length);
  setTxt('proc-count-falencia', baseWithoutPhase.filter(d => d.subtipo_processo === 'Falência / Liquidação').length);
  setTxt('proc-count-tier0', baseWithoutPhase.filter(d => d.tipo_processo === 'Tier 0').length);
}

// ==========================================================================
// 6. Section Dispatcher & Chart Lifecycle Guard
// ==========================================================================
function scheduleChartInit(fn, delayMs = 40) {
  const timerId = setTimeout(() => {
    pendingChartTimers = pendingChartTimers.filter(t => t !== timerId);
    try { fn(); } catch (e) {}
  }, delayMs);
  pendingChartTimers.push(timerId);
  return timerId;
}

function createManagedChart(canvasOrId, config) {
  if (typeof Chart === 'undefined') return null;
  const canvas = typeof canvasOrId === 'string' ? document.getElementById(canvasOrId) : canvasOrId;
  if (!canvas) return null;
  activeCharts = activeCharts.filter(c => {
    if (!c || !c.canvas || !c.canvas.isConnected || c.canvas === canvas) {
      try { c.destroy(); } catch (e) {}
      return false;
    }
    return true;
  });
  try {
    if (typeof Chart.getChart === 'function') {
      const existing = Chart.getChart(canvas);
      if (existing) existing.destroy();
    }
  } catch (e) {}
  const chart = new Chart(canvas, config);
  activeCharts.push(chart);
  return chart;
}

function openCalculatorForMandato(idx, targetSub = 'calc_haircut') {
  const m = Array.isArray(LIVE_MANDATOS_DATA) ? LIVE_MANDATOS_DATA[idx] : null;
  if (!m) return;
  const subDest = targetSub === 'pitch_pptx' ? 'pitch_pptx' : 'calc_haircut';

  const applyParsedCrmFeeOverrides = () => {
    const honStr = String(m.honorarios_estimados || '');
    const mRet = honStr.match(/R\$\s*(\d+(?:[.,]\d+)?)\s*(?:k|mil)\b/i);
    if (mRet) {
      const v = parseFloat(mRet[1].replace(',', '.'));
      if (!isNaN(v) && v > 0) pitchRetainerMensal = v;
    }
    const mSucc = honStr.match(/(\d+(?:[.,]\d+)?)\s*%/);
    if (mSucc) {
      const s = parseFloat(mSucc[1].replace(',', '.'));
      if (!isNaN(s) && s > 0) pitchSuccessFeePct = s;
    }
    if (m.tipo_mandato) pitchMandateType = m.tipo_mandato;
  };

  const matched = findCuratedDeal('', m.empresa);
  if (matched) {
    closeModal();
    selectedTier0CalcTarget = null;
    selectedModelDealId = Number(matched.id);
    const dealObj = DEALS_DATA.find(x => Number(x.id) === selectedModelDealId) || matched;
    calibrateAdvisoryDefaultsForDeal(dealObj);
    applyParsedCrmFeeOverrides();
    switchMainSection('precificacao', subDest);
    showToast(`Mandato CRM carregado em ${subDest === 'pitch_pptx' ? 'Proposta (.pptx)' : 'Calculadora de Fee'}: ${m.empresa}`);
    return;
  }
  const todayIso = getBrazilTodayIso();
  selectedTier0CalcTarget = {
    id: 'tier0',
    empresa: m.empresa || 'Mandato em Prospecção',
    cnpj: 'Mandato Ativo (CRM)',
    setor_macro: mapSectorMacro(m.setor || 'Agronegócio'),
    uf: 'SP',
    cidade: 'São Paulo',
    tribunal: `CRM Valknut • Estágio: ${m.estagio || 'Contato Inicial'}`,
    processo: m.tipo_mandato || 'Financial Advisory',
    fase: `Mandato em Abordagem (${m.estagio || 'CRM'})`,
    tier: 'CRM',
    tipo_processo: 'Cautelar / Pré-RJ',
    subtipo_processo: m.tipo_mandato || 'Mandato Alvo',
    passivo_mm: 180,
    score: 9.0,
    credores: `Sócio Líder: ${m.socio_lider || 'Mesa Valknut'} • Equipe: ${m.equipe || 'Equipe Core'}`,
    perfil_passivo: m.honorarios_estimados || 'Retainer + Success Fee',
    advocacia: 'Em definição no mandato',
    aj: 'N/A',
    proximas_acoes: m.proximos_passos || 'Alinhamento comercial e assinatura de NDA',
    tese: `(1) Causa da crise: Abordagem executiva ativa (${m.tipo_mandato || 'Financial Advisory'}); (2) Gargalo imediato: ${m.proximos_passos || 'Alinhamento comercial'}; (3) Tese de mandato: ${m.tipo_mandato || 'Advisory'} (${m.honorarios_estimados || 'Retainer + Success Fee'}).`,
    descricao_empresa: `${m.empresa} — Mandato ativo em estágio "${m.estagio}" liderado por ${m.socio_lider}.`,
    data_evento: todayIso,
    data_adicao: todayIso
  };
  calibrateAdvisoryDefaultsForDeal(selectedTier0CalcTarget);
  applyParsedCrmFeeOverrides();
  switchMainSection('precificacao', subDest);
  showToast(`Mandato CRM carregado em ${subDest === 'pitch_pptx' ? 'Proposta (.pptx)' : 'Calculadora de Fee'}: ${m.empresa}`);
}

function renderMandatosCrmView(container) {
  const sheetMandatos = Array.isArray(LIVE_MANDATOS_DATA) ? LIVE_MANDATOS_DATA : [];
  const localCrmMap = typeof getTacticalCrmMap === 'function' ? getTacticalCrmMap() : {};
  const localEntries = Object.entries(localCrmMap)
    .map(([key, rec]) => ({ key, ...rec }))
    .filter(r => r && (r.estagio || r.notas || r.followup || r.socio))
    .sort((a, b) => String(a.followup || '9999').localeCompare(String(b.followup || '9999')));
  const todayIso = getBrazilTodayIso();
  const overdueCount = localEntries.filter(r => r.followup && r.followup <= todayIso && r.estagio !== 'Descartado').length;

  const sociosUnicos = new Set([
    ...sheetMandatos.map(m => m.socio_lider).filter(Boolean),
    ...localEntries.map(r => r.socio).filter(Boolean)
  ]);
  const setoresUnicos = new Set([
    ...sheetMandatos.map(m => m.setor).filter(Boolean),
    ...localEntries.map(r => r.setor).filter(Boolean)
  ]);

  let html = `
    <div class="crm-sync-bar no-print">
      <div>
        <strong style="font-size:13px; color:var(--vk-forest); display:block;">🔄 Mesa Tática Portátil (Sync P2P entre Sócios via .JSON)</strong>
        <span style="font-size:11.5px; color:var(--text-secondary);">Salve anotações, estágio e follow-up em qualquer Ficha (Tear Sheet) e compartilhe o arquivo <code>.json</code> com os demais sócios sem servidor externo.</span>
      </div>
      <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
        <button type="button" class="btn-action" onclick="promptNewTacticalCrmTarget()">＋ Novo Alvo Avulso</button>
        <button type="button" class="btn-action" onclick="exportTacticalCrmJson()">⬇ Exportar Mesa (.json)</button>
        <label class="btn-solid" style="cursor:pointer; margin:0; padding:6px 12px; font-size:11.5px;">
          ⬆ Mesclar JSON de Sócio
          <input type="file" accept=".json,application/json" style="display:none;" onchange="importTacticalCrmJsonFile(this)">
        </label>
      </div>
    </div>

    <div class="crm-mandatos-kpi-strip">
      <div class="ts-kpi-card">
        <div class="ts-kpi-label">Mandatos Planilha + Mesa Local</div>
        <div class="ts-kpi-value">${sheetMandatos.length + localEntries.length}</div>
        <div class="ts-kpi-sub">${sheetMandatos.length} Planilha Mestre &bull; ${localEntries.length} Mini-CRM Local</div>
      </div>
      <div class="ts-kpi-card">
        <div class="ts-kpi-label">Follow-ups Vencendo / Hoje</div>
        <div class="ts-kpi-value" style="color:${overdueCount > 0 ? '#991B1B' : 'var(--vk-teal)'};">${overdueCount}</div>
        <div class="ts-kpi-sub">Data de retorno &le; ${formatDateBR(todayIso)}</div>
      </div>
      <div class="ts-kpi-card">
        <div class="ts-kpi-label">Sócios Líderes Envolvidos</div>
        <div class="ts-kpi-value">${sociosUnicos.size}</div>
        <div class="ts-kpi-sub">${escapeHtml([...sociosUnicos].join(', ') || 'Mesa Valknut')}</div>
      </div>
      <div class="ts-kpi-card">
        <div class="ts-kpi-label">Frentes Setoriais</div>
        <div class="ts-kpi-value">${setoresUnicos.size}</div>
        <div class="ts-kpi-sub">${escapeHtml([...setoresUnicos].slice(0, 4).join(', ') || 'Multi-setorial')}</div>
      </div>
    </div>
  `;

  if (localEntries.length > 0) {
    html += `
      <div style="margin-bottom:18px;">
        <div style="font-family:var(--font-mono); font-size:11px; font-weight:800; color:var(--vk-forest); text-transform:uppercase; margin-bottom:8px;">
          📌 Alvos em Acompanhamento no Mini-CRM Local da Mesa (${localEntries.length})
        </div>
        <div class="table-wrap">
          <table class="clean-table">
            <thead>
              <tr>
                <th>Empresa / Alvo</th>
                <th>Estágio Tático</th>
                <th>Sócio Líder</th>
                <th>Follow-up</th>
                <th>Notas Confidenciais &amp; Porta de Entrada</th>
                <th style="text-align:center;">Ações</th>
              </tr>
            </thead>
            <tbody>
              ${localEntries.map(r => {
                const isDue = r.followup && r.followup <= todayIso && r.estagio !== 'Descartado';
                return `
                  <tr>
                    <td>
                      <strong style="color:var(--vk-forest); cursor:pointer;" onclick="${r.dealId ? `openDossier(${Number(r.dealId)})` : ''}">${escapeHtml(r.empresa || r.key)}</strong>
                      ${r.passivo_mm ? `<div class="td-company-meta">R$ ${formatNumberBR(r.passivo_mm)} MM</div>` : ''}
                    </td>
                    <td><span class="crm-stage-badge">${escapeHtml(r.estagio || 'Mapeado')}</span></td>
                    <td style="font-weight:700; color:var(--vk-header-start);">${escapeHtml(r.socio || 'Mesa Valknut')}</td>
                    <td style="font-family:var(--font-mono); font-size:11.5px; font-weight:700; color:${isDue ? '#991B1B' : 'var(--text-body)'};">
                      ${r.followup ? `${isDue ? '⚠️ ' : ''}${formatDateBR(r.followup)}` : '—'}
                    </td>
                    <td style="font-size:11.5px; color:var(--text-secondary);">${escapeHtml(r.notas || '—')}</td>
                    <td style="text-align:center; white-space:nowrap;">
                      ${r.dealId ? `<button type="button" class="btn-action" onclick="openDossier(${Number(r.dealId)})">Ficha</button> ` : ''}
                      ${r.dealId ? `<button type="button" class="btn-action" onclick="openMandateLetterForDeal(${Number(r.dealId)})">📝 Carta</button> ` : ''}
                      <button type="button" class="btn-action" style="color:#991B1B;" onclick="removeTacticalCrmEntry('${escapeHtml(r.key)}')" title="Remover anotação">✕</button>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  if (sheetMandatos.length === 0 && localEntries.length === 0) {
    html += `<div style="text-align:center; padding:42px; color:var(--text-muted);">Nenhum mandato cadastrado no momento. Abra qualquer Tear Sheet para registrar estágio, sócio líder e follow-up no Mini-CRM.</div>`;
    container.innerHTML = html;
    return;
  }

  if (sheetMandatos.length > 0) {
    html += `
      <div style="font-family:var(--font-mono); font-size:11px; font-weight:800; color:var(--vk-forest); text-transform:uppercase; margin-bottom:8px;">
        📊 Mandatos Sincronizados da Planilha Mestre (${sheetMandatos.length})
      </div>
      <div class="table-wrap" style="margin-bottom:18px;">
        <table class="clean-table">
          <thead>
            <tr>
              <th>Empresa Alvo</th>
              <th>Setor</th>
              <th>Tipo de Mandato Alvo</th>
              <th>Estágio da Abordagem</th>
              <th>Sócio Líder</th>
              <th>Equipe Alocada</th>
              <th>Estrutura de Honorários Estimada</th>
              <th>Próximos Passos</th>
              <th style="text-align:center;">Modelagem</th>
            </tr>
          </thead>
          <tbody>
            ${sheetMandatos.map((m, idx) => `
              <tr>
                <td><strong style="color:var(--vk-header-start);">${escapeHtml(m.empresa)}</strong></td>
                <td><span class="td-sector-pill">${escapeHtml(m.setor)}</span></td>
                <td><span class="status-badge badge-prj" style="margin-left:0;">${escapeHtml(m.tipo_mandato)}</span></td>
                <td><span class="crm-stage-badge">${escapeHtml(m.estagio)}</span></td>
                <td style="font-weight:700; color:var(--vk-header-start);">${escapeHtml(m.socio_lider)}</td>
                <td style="font-size:11.5px; color:var(--text-secondary);">${escapeHtml(m.equipe)}</td>
                <td style="font-family:var(--font-mono); font-size:11.5px; font-weight:700; color:#065F46;">${escapeHtml(m.honorarios_estimados)}</td>
                <td style="font-size:11.5px; color:var(--text-secondary);">${escapeHtml(m.proximos_passos)}</td>
                <td style="text-align:center; white-space:nowrap;">
                  <button type="button" class="btn-action" onclick="openCalculatorForMandato(${idx}, 'calc_haircut')">⚡ Simular Fee / PPTX</button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }
  container.innerHTML = html;
}

function renderSectionContent() {
  pendingChartTimers.forEach(t => clearTimeout(t));
  pendingChartTimers = [];
  activeCharts.forEach(c => { try { c.destroy(); } catch (e) {} });
  activeCharts = [];

  if (typeof renderMorningBriefingCockpit === 'function') {
    renderMorningBriefingCockpit();
  }
  renderActiveEntityFilterBar();
  const deals = getFilteredDeals();
  updateExecutiveKPIs(deals);
  updateMobileFilterToolbar();
  const container = document.getElementById('sectionContentArea');
  if (!container) return;

  if (DEALS_DATA.length === 0 && isInitialBootLoading && !initialLoadFailed && currentMainSection !== 'noticias' && !(currentMainSection === 'operacao' && currentSubTab === 'mandatos_crm')) {
    container.innerHTML = `
      <div class="skeleton-table-wrap" role="status" aria-busy="true">
        <div class="skeleton-caption">Sincronizando casos concursais e sinais forenses...</div>
        <div class="skeleton-row"></div>
        <div class="skeleton-row"></div>
        <div class="skeleton-row"></div>
        <div class="skeleton-row"></div>
        <div class="skeleton-row"></div>
        <div class="skeleton-row"></div>
      </div>
    `;
    return;
  }

  if (DEALS_DATA.length === 0 && initialLoadFailed && currentMainSection !== 'noticias') {
    container.innerHTML = `
      <div style="max-width:560px; margin:36px auto; background:#FFFFFF; border:1px solid #FCA5A5; border-radius:12px; padding:28px 24px; text-align:center; box-shadow:0 4px 16px rgba(153,27,27,0.06);">
        <div style="font-size:12px; font-weight:800; color:#991B1B; text-transform:uppercase; letter-spacing:0.06em; margin-bottom:8px;">Offline &bull; Falha ao Carregar Base</div>
        <h3 style="font-size:16px; color:var(--vk-header-start); margin:0 0 8px;">Não foi possível carregar os dossiês concursais</h3>
        <p style="font-size:12.5px; color:var(--text-secondary); line-height:1.5; margin:0 0 18px;">Verifique sua conexão de rede ou tente sincronizar novamente com o repositório estático e a planilha mestre.</p>
        <button type="button" class="btn-action" style="padding:8px 18px; font-size:12.5px;" onclick="retryInitialDataLoad()">&#8635; Tentar Novamente</button>
      </div>
    `;
    return;
  }

  if (currentMainSection === 'operacao') {
    if (currentSubTab === 'mandatos_crm') {
      renderMandatosCrmView(container);
    } else if (isMobileViewport()) {
      renderMobilePipelineCards(deals, container);
    } else if (viewMode === 'table') {
      renderTableView(deals, container);
    } else {
      renderCardsView(deals, container);
    }
  } else if (currentMainSection === 'noticias') {
    renderNoticiasSection(container);
  } else if (currentMainSection === 'stakeholders') {
    renderStakeholdersSection(deals, container);
  } else if (currentMainSection === 'upis') {
    renderUpisSection(deals, container);
  } else if (currentMainSection === 'prazos') {
    renderPrazosSection(deals, container);
  } else if (currentMainSection === 'energia') {
    renderEnergiaSection(container);
  } else if (currentMainSection === 'mercado') {
    if (currentSubTab === 'geo_all') {
      renderMapaSection(deals, container);
    } else {
      renderDashboardsSection(deals, container);
    }
  } else if (currentMainSection === 'precificacao') {
    renderPrecificacaoSection(container);
  }
}

function buildNewerDealNewsAlertMap() {
  const alertMap = new Map();
  if (typeof getAllCombinedNews !== 'function') return alertMap;
  const allNews = getAllCombinedNews();
  const dealById = new Map(DEALS_DATA.map(d => [Number(d.id), d]));
  const latestValidByDeal = new Map();
  for (let i = 0; i < allNews.length; i++) {
    const n = allNews[i];
    const dId = Number(n && n.deal_id);
    if (!dId || latestValidByDeal.has(dId)) continue;
    const deal = dealById.get(dId);
    if (!deal) continue;
    if (VK && !VK.validateNewsMatchesDeal(n, deal).valid) continue;
    latestValidByDeal.set(dId, n);
  }
  DEALS_DATA.forEach(d => {
    const latestNews = latestValidByDeal.get(Number(d.id));
    if (!latestNews) return;
    const newsTs = parseNewsTimestamp(latestNews.data_hora);
    const dealEvtIso = normalizeIsoDateStr(d.data_evento, '');
    const dealEvtTs = dealEvtIso ? (parseDateBR(dealEvtIso)?.getTime() || 0) : 0;
    if (!dealEvtTs || newsTs > dealEvtTs + 12 * 3600 * 1000) {
      alertMap.set(Number(d.id), latestNews);
    }
  });
  return alertMap;
}

function getNewerDealNewsAlert(item) {
  if (!item || !item.id || typeof getAllCombinedNews !== 'function') return null;
  const allNews = getAllCombinedNews();
  const dealNews = allNews.filter(n => {
    if (!n || Number(n.deal_id) !== Number(item.id)) return false;
    return VK ? VK.validateNewsMatchesDeal(n, item).valid : true;
  });
  if (dealNews.length === 0) return null;
  const latestNews = dealNews[0];
  const newsTs = parseNewsTimestamp(latestNews.data_hora);
  const dealEvtIso = normalizeIsoDateStr(item.data_evento, '');
  const dealEvtTs = dealEvtIso ? (parseDateBR(dealEvtIso)?.getTime() || 0) : 0;
  if (!dealEvtTs || newsTs > dealEvtTs + 12 * 3600 * 1000) {
    return latestNews;
  }
  return null;
}

function getBadgeVisual(item) {
  if (item.subtipo_processo === 'Falência / Liquidação') {
    return { cls: 'badge-falencia', label: 'FALÊNCIA / LIQUIDAÇÃO (CL. 110)' };
  }
  if (item.tipo_processo === 'PRJ') {
    return { cls: 'badge-prj', label: 'RECUPERAÇÃO JUDICIAL (PRJ)' };
  }
  if (item.tipo_processo === 'PRE') {
    return { cls: 'badge-pre', label: 'RECUPERAÇÃO EXTRAJUDICIAL (PRE)' };
  }
  if (item.tipo_processo === 'Cautelar / Pré-RJ') {
    return { cls: 'badge-cautelar', label: 'CAUTELAR ANTECEDENTE (ART. 20-B)' };
  }
  return { cls: 'badge-tier0', label: 'SINAL FORENSE (TIER 0)' };
}

// ==========================================================================
// 7. Section: Operação & Originação (Table, Cards, Mobile v74, Tier 0 & Pagination)
// ==========================================================================
let lastRenderedIsMobile = (typeof window !== 'undefined' && window.innerWidth <= 768);
let mobileDraftQuickToggle = 'all';
let mobileDraftProc = '';
let mobileSheetOpenerEl = null;

function isMobileViewport() {
  return typeof window !== 'undefined' && window.innerWidth <= 768;
}

function getMobileSortShortLabel(sortKey) {
  const map = {
    inclusao_desc: 'Inclusão ↓',
    inclusao_asc: 'Inclusão ↑',
    movimento_desc: 'Movimento ↓',
    movimento_asc: 'Movimento ↑',
    passivo_desc: 'Passivo ↓',
    passivo_asc: 'Passivo ↑',
    fit_desc: 'Fit ↓',
    fit_asc: 'Fit ↑',
    score_desc: 'Score ↓',
    score_asc: 'Score ↑',
    empresa_asc: 'A–Z ↑',
    empresa_desc: 'Z–A ↓',
    cnpj_asc: 'CNPJ ↑',
    cnpj_desc: 'CNPJ ↓',
    setor_asc: 'Setor ↑',
    setor_desc: 'Setor ↓'
  };
  return map[sortKey || DEFAULT_SORT] || 'Inclusão ↓';
}

function countActiveMobileFilters() {
  let count = 0;
  if (searchTerm) count += 1;
  if (currentUf) count += 1;
  if (currentSetor) count += 1;
  if (currentPorte) count += 1;
  if (currentProcessType) count += 1;
  if (Number(minPassivoMM) !== 30) count += 1;
  if (maxPassivoMM !== null) count += 1;
  return count;
}

function updateMobileFilterToolbar() {
  const toolbar = document.getElementById('mobileFilterToolbar');
  if (toolbar) {
    const show = shouldShowFilterConsole(currentMainSection, currentSubTab);
    toolbar.classList.toggle('is-hidden-section', !show);
  }
  const badge = document.getElementById('mobileFilterCountBadge');
  if (badge) {
    const n = countActiveMobileFilters();
    badge.textContent = String(n);
    badge.style.display = n > 0 ? 'inline-flex' : 'none';
  }
  const sortLabel = document.getElementById('mobileSortChipLabel');
  if (sortLabel) {
    sortLabel.textContent = getMobileSortShortLabel(currentSort);
  }
}

function syncMobileSheetChipStates() {
  document.querySelectorAll('#mobileQuickToggleChips .mobile-chip-opt').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.qt === mobileDraftQuickToggle);
  });
  document.querySelectorAll('#mobilePhaseChips .mobile-chip-opt').forEach(btn => {
    btn.classList.toggle('active', (btn.dataset.proc || '') === (mobileDraftProc || ''));
  });
}

function syncMobileSheetControlsFromState() {
  const sEl = document.getElementById('mobileSearchInput');
  if (sEl) sEl.value = searchTerm || '';
  const sortEl = document.getElementById('mobileSelectSort');
  if (sortEl) sortEl.value = currentSort || DEFAULT_SORT;
  const minEl = document.getElementById('mobileMinPassivo');
  if (minEl) minEl.value = String(minPassivoMM ?? 30);
  const maxEl = document.getElementById('mobileMaxPassivo');
  if (maxEl) maxEl.value = maxPassivoMM !== null ? String(maxPassivoMM) : '';
  const ufEl = document.getElementById('mobileSelectUf');
  if (ufEl) ufEl.value = currentUf || '';
  const porteEl = document.getElementById('mobileSelectPorte');
  if (porteEl) porteEl.value = currentPorte || '';
  const setorEl = document.getElementById('mobileSelectSetor');
  if (setorEl) setorEl.value = currentSetor || '';

  mobileDraftProc = currentProcessType || '';
  if (minPassivoMM === 100 && maxPassivoMM === 2500) mobileDraftQuickToggle = 'sweet_spot';
  else if (minPassivoMM === 30 && maxPassivoMM === 3000) mobileDraftQuickToggle = 'no_mega';
  else if (minPassivoMM === 30 && maxPassivoMM === 10000) mobileDraftQuickToggle = 'no_outliers';
  else if (minPassivoMM === 30 && maxPassivoMM === 500) mobileDraftQuickToggle = 'middle';
  else if ((minPassivoMM === 0 || minPassivoMM === 30) && maxPassivoMM === null) mobileDraftQuickToggle = 'all';
  else mobileDraftQuickToggle = activeQuickToggle || 'all';

  syncMobileSheetChipStates();
}

function openMobileFiltersSheet() {
  populateDropdownFilters();
  syncMobileSheetControlsFromState();
  const sheet = document.getElementById('mobileFilterSheet');
  const backdrop = document.getElementById('mobileFilterSheetBackdrop');
  const trigger = document.getElementById('btnMobileFilters');
  mobileSheetOpenerEl = document.activeElement;
  if (sheet) {
    sheet.classList.add('open');
    sheet.setAttribute('aria-hidden', 'false');
  }
  if (backdrop) {
    backdrop.classList.add('open');
    backdrop.setAttribute('aria-hidden', 'false');
  }
  if (trigger) trigger.setAttribute('aria-expanded', 'true');
  document.body.classList.add('mobile-sheet-open');
  document.body.style.overflow = 'hidden';
}

function closeMobileFiltersSheet() {
  const sheet = document.getElementById('mobileFilterSheet');
  const backdrop = document.getElementById('mobileFilterSheetBackdrop');
  const trigger = document.getElementById('btnMobileFilters');
  if (sheet) {
    sheet.classList.remove('open');
    sheet.setAttribute('aria-hidden', 'true');
  }
  if (backdrop) {
    backdrop.classList.remove('open');
    backdrop.setAttribute('aria-hidden', 'true');
  }
  if (trigger) trigger.setAttribute('aria-expanded', 'false');
  document.body.classList.remove('mobile-sheet-open');
  const anyModalOpen = ['detailModal', 'diretrizesModal', 'compsModal'].some(id => {
    const el = document.getElementById(id);
    return el && el.style.display === 'flex';
  });
  if (!anyModalOpen) document.body.style.overflow = '';
  if (mobileSheetOpenerEl && typeof mobileSheetOpenerEl.focus === 'function') {
    try { mobileSheetOpenerEl.focus(); } catch (e) {}
  }
  mobileSheetOpenerEl = null;
}

function selectMobileQuickToggle(mode) {
  mobileDraftQuickToggle = mode;
  const minEl = document.getElementById('mobileMinPassivo');
  const maxEl = document.getElementById('mobileMaxPassivo');
  if (mode === 'all') {
    if (minEl) minEl.value = '30';
    if (maxEl) maxEl.value = '';
  } else if (mode === 'sweet_spot') {
    if (minEl) minEl.value = '100';
    if (maxEl) maxEl.value = '2500';
  } else if (mode === 'no_mega') {
    if (minEl) minEl.value = '30';
    if (maxEl) maxEl.value = '3000';
  } else if (mode === 'no_outliers') {
    if (minEl) minEl.value = '30';
    if (maxEl) maxEl.value = '10000';
  } else if (mode === 'middle') {
    if (minEl) minEl.value = '30';
    if (maxEl) maxEl.value = '500';
  }
  syncMobileSheetChipStates();
}

function selectMobilePhase(proc) {
  mobileDraftProc = proc || '';
  syncMobileSheetChipStates();
}

function applyMobileFiltersSheet() {
  const sEl = document.getElementById('mobileSearchInput');
  const sortEl = document.getElementById('mobileSelectSort');
  const minEl = document.getElementById('mobileMinPassivo');
  const maxEl = document.getElementById('mobileMaxPassivo');
  const ufEl = document.getElementById('mobileSelectUf');
  const porteEl = document.getElementById('mobileSelectPorte');
  const setorEl = document.getElementById('mobileSelectSetor');

  searchTerm = (sEl?.value || '').trim().toLowerCase();
  currentUf = ufEl?.value || '';
  currentSetor = setorEl?.value || '';
  currentPorte = porteEl?.value || '';
  currentProcessType = mobileDraftProc || '';
  activeQuickToggle = mobileDraftQuickToggle || 'all';

  const nextSort = sortEl?.value || DEFAULT_SORT;
  if (nextSort !== currentSort) {
    currentSort = nextSort;
    userHasCustomSort = nextSort !== DEFAULT_SORT;
  }

  const rawMin = parseFloat(minEl?.value);
  minPassivoMM = (!isNaN(rawMin) && rawMin >= 0) ? rawMin : 30;
  const rawMaxStr = (maxEl?.value || '').trim();
  if (rawMaxStr === '') {
    maxPassivoMM = null;
  } else {
    const rawMax = parseFloat(rawMaxStr);
    maxPassivoMM = (!isNaN(rawMax) && rawMax >= 0) ? rawMax : null;
  }

  currentPage = 1;
  syncFilterDomControlsFromState();
  updateMobileFilterToolbar();
  renderSubTabs();
  renderSectionContent();
  syncUrlHash(true);
  closeMobileFiltersSheet();
  const count = getFilteredDeals().length;
  showToast(`Filtros aplicados: ${count} ${count === 1 ? 'caso' : 'casos'} no recorte.`);
}

function clearMobileFiltersSheet() {
  resetAllFilters();
  syncMobileSheetControlsFromState();
  updateMobileFilterToolbar();
  closeMobileFiltersSheet();
}

function renderMobileSimplePaginationHtml(totalItems, position = 'top') {
  if (totalItems <= 0) return '';
  const effectiveSize = pageSize > 0 ? pageSize : totalItems;
  const totalPages = pageSize > 0 ? Math.max(1, Math.ceil(totalItems / pageSize)) : 1;
  const startIdx = pageSize > 0 ? (currentPage - 1) * pageSize + 1 : 1;
  const endIdx = pageSize > 0 ? Math.min(totalItems, currentPage * effectiveSize) : totalItems;
  const anchorId = position === 'top' ? 'id="mobilePipelineTop"' : '';

  return `
    <div class="mobile-simple-pagination" ${anchorId} data-pagination-pos="${position}" role="navigation" aria-label="Paginação ${position === 'top' ? 'superior' : 'inferior'}">
      <button type="button" class="mobile-page-btn" data-page-action="prev" ${currentPage <= 1 ? 'disabled' : ''} onclick="goToPage(${currentPage - 1})">&lsaquo; Anterior</button>
      <div class="mobile-page-info" aria-live="polite">${startIdx}–${endIdx} de ${totalItems}</div>
      <button type="button" class="mobile-page-btn" data-page-action="next" ${currentPage >= totalPages ? 'disabled' : ''} onclick="goToPage(${currentPage + 1})">Próxima &rsaquo;</button>
    </div>
  `;
}

function renderMobilePipelineCards(deals, container) {
  const tier0PanelHtml = renderTier0ForensicPanelHtml();
  if (deals.length === 0) {
    if (tier0PanelHtml) {
      container.innerHTML = tier0PanelHtml;
      return;
    }
    if (currentMainSection === 'operacao' && currentSubTab === 'watchlist' && watchlistDealIds.size === 0) {
      container.innerHTML = renderWatchlistEmptyStateHtml();
      return;
    }
    container.innerHTML = `<div style="text-align:center; padding:32px 16px; color:var(--text-muted); font-size:14px;">Nenhum caso encontrado para os filtros selecionados.<br><button type="button" class="mobile-page-btn" style="margin-top:12px;" onclick="clearMobileFiltersSheet()">Limpar filtros</button></div>`;
    return;
  }

  const pagedDeals = paginateDeals(deals);
  const topPagerHtml = renderMobileSimplePaginationHtml(deals.length, 'top');
  const bottomPagerHtml = renderMobileSimplePaginationHtml(deals.length, 'bottom');

  let cardsHtml = '';
  pagedDeals.forEach(item => {
    const passivoDisplay = formatPassivoBR(item.passivo_mm);
    const b = getBadgeVisual(item);
    const rec = item._reconciliation || { revisar: false, reasons: [] };
    const movAge = formatDataAgeBR(item.data_evento);
    const incAge = formatDataAgeBR(item.data_adicao);
    const fitVal10 = VK ? VK.normalizeFitTo10(item.fit_score) : Number(item.fit_score || 6.5);
    const groupCount = Array.isArray(item.cnpjs) ? item.cnpjs.length : 1;
    const ufLabel = item.uf || 'não mapeado';
    const cityLabel = item.cidade ? `${item.cidade}` : '';

    cardsHtml += `
      <article class="mobile-deal-card" role="button" tabindex="0" data-deal-id="${item.id}" onclick="openDossier(${item.id})" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();openDossier(${item.id});}" aria-label="Abrir Tear Sheet de ${escapeHtml(item.empresa)}">
        <div class="mdc-top-row">
          <div class="mdc-title-col">
            <h3 class="mdc-company-name">${escapeHtml(item.empresa)}</h3>
            <div class="mdc-flags-row">
              ${rec.revisar ? `<span class="badge-revisar" title="${escapeHtml((rec.reasons || []).join(' | '))}">⚠ revisar</span>` : ''}
              ${groupCount > 1 ? `<span class="cnpj-group-pill">${groupCount} CNPJs</span>` : ''}
            </div>
          </div>
          <span class="status-badge mdc-phase-badge ${b.cls}">${escapeHtml(item.subtipo_processo || item.tipo_processo || 'Monitorado')}</span>
        </div>

        <div class="mdc-value-row">
          <div class="mdc-passivo-block">
            <div class="mdc-micro-label">Passivo Estimado</div>
            <div class="mdc-passivo-val">${escapeHtml(passivoDisplay)}</div>
          </div>
          <div class="mdc-score-box score-sensitive-el">
            <div class="mdc-micro-label">Score / Fit</div>
            <div class="mdc-score-val">${formatScoreBR(item.score)}/10</div>
            <div class="mdc-meta-sub" style="color:var(--vk-teal); font-weight:700;">Fit ${formatFitBR(fitVal10)}/10</div>
          </div>
        </div>

        <div class="mdc-meta-grid">
          <div class="mdc-meta-cell">
            <div class="mdc-micro-label">Inclusão</div>
            <div class="mdc-meta-val">${escapeHtml(formatDateBR(item.data_adicao))}</div>
            <div class="mdc-meta-sub">${escapeHtml(incAge)}</div>
          </div>
          <div class="mdc-meta-cell">
            <div class="mdc-micro-label">Movimento</div>
            <div class="mdc-meta-val">${escapeHtml(formatDateBR(item.data_evento))}</div>
            <div class="mdc-meta-sub">${escapeHtml(movAge)}</div>
          </div>
          <div class="mdc-meta-cell">
            <div class="mdc-micro-label">UF / Polo</div>
            <div class="mdc-meta-val">${escapeHtml(ufLabel)}</div>
            ${cityLabel ? `<div class="mdc-meta-sub">${escapeHtml(cityLabel)}</div>` : ''}
          </div>
        </div>

        <div class="mdc-footer-row">
          <span class="mdc-sector-text">${escapeHtml(item.setor_macro || 'Setor não mapeado')}</span>
          <span class="mdc-cta-text">Tear Sheet &rsaquo;</span>
        </div>
      </article>
    `;
  });

  container.innerHTML = `${tier0PanelHtml}${topPagerHtml}<div class="mobile-deals-list">${cardsHtml}</div>${bottomPagerHtml}`;
}

function paginateDeals(deals) {
  if (!pageSize || pageSize <= 0 || deals.length <= pageSize) {
    currentPage = 1;
    return deals;
  }
  const totalPages = Math.max(1, Math.ceil(deals.length / pageSize));
  if (currentPage > totalPages) currentPage = totalPages;
  if (currentPage < 1) currentPage = 1;
  const start = (currentPage - 1) * pageSize;
  return deals.slice(start, start + pageSize);
}

function goToPage(p) {
  currentPage = Math.max(1, Number(p || 1));
  renderSectionContent();
  try {
    const target = document.getElementById('mobilePipelineTop') || document.getElementById('pipelineTableTopBar') || document.getElementById('sectionContentArea');
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (e) {}
}

function setPageSize(sz) {
  pageSize = Number(sz);
  currentPage = 1;
  renderSectionContent();
}

function renderPaginationBarHtml(totalItems, position = 'bottom') {
  if (totalItems <= 0) return '';
  const effectiveSize = pageSize > 0 ? pageSize : totalItems;
  const totalPages = pageSize > 0 ? Math.max(1, Math.ceil(totalItems / pageSize)) : 1;
  const startIdx = pageSize > 0 ? (currentPage - 1) * pageSize + 1 : 1;
  const endIdx = pageSize > 0 ? Math.min(totalItems, currentPage * effectiveSize) : totalItems;

  let pageBtnsHtml = '';
  if (totalPages > 1) {
    pageBtnsHtml += `<button type="button" class="page-btn" data-page-action="prev" ${currentPage <= 1 ? 'disabled' : ''} onclick="goToPage(${currentPage - 1})">&lsaquo; Anterior</button>`;
    for (let p = 1; p <= totalPages; p++) {
      if (totalPages <= 7 || p === 1 || p === totalPages || Math.abs(p - currentPage) <= 1) {
        pageBtnsHtml += `<button type="button" class="page-btn ${p === currentPage ? 'active' : ''}" data-page-num="${p}" aria-current="${p === currentPage ? 'page' : 'false'}" onclick="goToPage(${p})">${p}</button>`;
      } else if (p === currentPage - 2 || p === currentPage + 2) {
        pageBtnsHtml += `<span style="padding:0 4px; color:var(--text-muted); font-size:11px;">&hellip;</span>`;
      }
    }
    pageBtnsHtml += `<button type="button" class="page-btn" data-page-action="next" ${currentPage >= totalPages ? 'disabled' : ''} onclick="goToPage(${currentPage + 1})">Próxima &rsaquo;</button>`;
  }

  return `
    <div class="pagination-bar" data-pagination-pos="${position}" role="navigation" aria-label="Paginação ${position === 'top' ? 'superior' : 'inferior'}">
      <div class="pagination-info">
        Exibindo <strong>${startIdx}&ndash;${endIdx}</strong> de <strong>${totalItems}</strong> casos no recorte
      </div>
      <div class="pagination-controls">
        <span style="font-size:11px; color:var(--text-muted); margin-right:4px;">Por página:</span>
        <button type="button" class="page-btn ${pageSize === 50 ? 'active' : ''}" data-page-size="50" onclick="setPageSize(50)">50</button>
        <button type="button" class="page-btn ${pageSize === 100 ? 'active' : ''}" data-page-size="100" onclick="setPageSize(100)">100</button>
        <button type="button" class="page-btn ${pageSize === 0 ? 'active' : ''}" data-page-size="0" onclick="setPageSize(0)">Todos</button>
        ${pageBtnsHtml ? `<span style="margin:0 6px; color:var(--border-medium);">|</span>${pageBtnsHtml}` : ''}
      </div>
    </div>
  `;
}

function updateStickyNavOffsetVar() {
  try {
    const nav = document.querySelector('.top-navbar');
    const h = nav ? Math.ceil(nav.getBoundingClientRect().height) : 62;
    document.documentElement.style.setProperty('--sticky-nav-offset', `${h}px`);
  } catch (e) {}
}

function updateTopScrollbarMetrics() {
  const track = document.getElementById('pipelineTopScroll');
  const thumb = document.getElementById('pipelineTopScrollThumb');
  const topWrap = document.getElementById('pipelineTopScrollWrap');
  const tableWrap = document.getElementById('pipelineTableWrap');
  if (!track || !thumb || !topWrap || !tableWrap) return;
  const sw = tableWrap.scrollWidth;
  const cw = tableWrap.clientWidth;
  const hasOverflow = sw > cw + 1;
  topWrap.classList.toggle('has-overflow', hasOverflow);
  if (!hasOverflow) {
    thumb.style.width = '100%';
    thumb.style.transform = 'translateX(0px)';
    track.setAttribute('aria-valuenow', '0');
    track.setAttribute('aria-valuemax', '0');
    return;
  }
  const trackW = Math.max(1, track.clientWidth - 2);
  const thumbW = Math.min(trackW, Math.max(48, Math.round((cw / sw) * trackW)));
  const maxTableScroll = Math.max(1, sw - cw);
  const maxThumbTravel = Math.max(0, trackW - thumbW);
  const ratio = Math.max(0, Math.min(1, tableWrap.scrollLeft / maxTableScroll));
  const thumbX = Math.round(ratio * maxThumbTravel);
  thumb.style.width = `${thumbW}px`;
  thumb.style.transform = `translateX(${thumbX}px)`;
  track.setAttribute('aria-valuemax', String(Math.round(maxTableScroll)));
  track.setAttribute('aria-valuenow', String(Math.round(tableWrap.scrollLeft)));
}

function bindPipelineTopBarSync() {
  updateStickyNavOffsetVar();
  const track = document.getElementById('pipelineTopScroll');
  const thumb = document.getElementById('pipelineTopScrollThumb');
  const tableWrap = document.getElementById('pipelineTableWrap');
  if (!track || !thumb || !tableWrap) return;

  if (!tableWrap._syncBound) {
    tableWrap._syncBound = true;
    let isDraggingThumb = false;
    let dragStartX = 0;
    let dragStartScrollLeft = 0;

    tableWrap.addEventListener('scroll', () => {
      updateTopScrollbarMetrics();
    }, { passive: true });

    thumb.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      isDraggingThumb = true;
      dragStartX = e.clientX;
      dragStartScrollLeft = tableWrap.scrollLeft;
      thumb.classList.add('is-dragging');
      try { thumb.setPointerCapture(e.pointerId); } catch (err) {}
    });

    const onPointerMove = (e) => {
      if (!isDraggingThumb) return;
      const sw = tableWrap.scrollWidth;
      const cw = tableWrap.clientWidth;
      const maxTableScroll = Math.max(0, sw - cw);
      const trackW = Math.max(1, track.clientWidth - 2);
      const thumbW = Math.min(trackW, Math.max(48, Math.round((cw / sw) * trackW)));
      const maxThumbTravel = Math.max(1, trackW - thumbW);
      const deltaX = e.clientX - dragStartX;
      const nextScroll = Math.max(0, Math.min(maxTableScroll, dragStartScrollLeft + (deltaX / maxThumbTravel) * maxTableScroll));
      tableWrap.scrollLeft = nextScroll;
      updateTopScrollbarMetrics();
    };

    const onPointerUp = (e) => {
      if (!isDraggingThumb) return;
      isDraggingThumb = false;
      thumb.classList.remove('is-dragging');
      try { thumb.releasePointerCapture(e.pointerId); } catch (err) {}
    };

    thumb.addEventListener('pointermove', onPointerMove);
    thumb.addEventListener('pointerup', onPointerUp);
    thumb.addEventListener('pointercancel', onPointerUp);

    track.addEventListener('pointerdown', (e) => {
      if (e.target === thumb) return;
      const rect = track.getBoundingClientRect();
      const sw = tableWrap.scrollWidth;
      const cw = tableWrap.clientWidth;
      const maxTableScroll = Math.max(0, sw - cw);
      const trackW = Math.max(1, rect.width - 2);
      const thumbW = Math.min(trackW, Math.max(48, Math.round((cw / sw) * trackW)));
      const maxThumbTravel = Math.max(1, trackW - thumbW);
      const clickX = e.clientX - rect.left - thumbW / 2;
      const ratio = Math.max(0, Math.min(1, clickX / maxThumbTravel));
      tableWrap.scrollLeft = ratio * maxTableScroll;
      updateTopScrollbarMetrics();
    });
  }

  updateTopScrollbarMetrics();

  if (typeof ResizeObserver === 'function') {
    if (_pipelineResizeObserver) {
      try { _pipelineResizeObserver.disconnect(); } catch (e) {}
    }
    _pipelineResizeObserver = new ResizeObserver(() => {
      updateStickyNavOffsetVar();
      updateTopScrollbarMetrics();
    });
    _pipelineResizeObserver.observe(tableWrap);
    const tbl = tableWrap.querySelector('table');
    if (tbl) _pipelineResizeObserver.observe(tbl);
    const nav = document.querySelector('.top-navbar');
    if (nav) _pipelineResizeObserver.observe(nav);
  }

  if (!_pipelineWinResizeBound && typeof window !== 'undefined') {
    _pipelineWinResizeBound = true;
    window.addEventListener('resize', () => {
      updateStickyNavOffsetVar();
      updateTopScrollbarMetrics();
    }, { passive: true });
  }
}
if (typeof window !== 'undefined') {
  window.bindPipelineTopBarSync = bindPipelineTopBarSync;
  window.updateTopScrollbarMetrics = updateTopScrollbarMetrics;
}

function renderTier0ForensicPanelHtml() {
  if (currentSubTab !== 'precursor' && currentProcessType !== 'Tier 0') return '';

  const cvmLeads = getFilteredCvmTier0Leads();
  const sheetTargets = getFilteredTier0Targets();
  const totalCvmAll = Array.isArray(liveLeadsData?.tier0_leads) ? liveLeadsData.tier0_leads.length : 0;
  const totalCvmNew = Number(liveLeadsData?.stats?.tier0_new_unmapped || 0);
  const byOrigin = liveLeadsData?.stats?.by_origin || {};
  const cntIpe = Number(byOrigin['CVM IPE'] || 0);
  const cntSec = Number(byOrigin['CVM CRA/CRI'] || 0);
  const cntItr = Number(byOrigin['CVM ITR Contábil'] || 0);
  const crossLinks = Array.isArray(liveLeadsData?.qsa_shared_links) ? liveLeadsData.qsa_shared_links : [];
  const crossBrandLinks = crossLinks.filter(x => x.cross_brand_group);
  const cvmUpdatedBr = liveLeadsData?.updated_at_br || '';

  let html = '';

  if (totalCvmAll > 0 || cvmLeads.length > 0) {
    html += `
      <div class="cvm-tier0-panel">
        <div class="cvm-tier0-banner">
          <div>
            <div style="font-family:var(--font-mono); font-size:10px; font-weight:800; color:var(--vk-sage); text-transform:uppercase; letter-spacing:0.8px;">
              3 MOTORES PRÉ-MÍDIA OFICIAIS // CVM IPE + SECURITIZADORAS (CRA/CRI LTDA.) + ITR CONTÁBIL &amp; GRAFO QSA
            </div>
            <strong style="font-size:15px; color:#FFFFFF; display:block; margin-top:3px;">
              ${cvmLeads.length} Alvos Pré-Mídia no Recorte (${totalCvmNew} Inéditos Fora do Pipeline &bull; ${crossBrandLinks.length || crossLinks.length} Pontes Societárias Cross-QSA)
            </strong>
            <div style="font-size:11.5px; color:#C8CEB0; margin-top:2px;">
              Cobertura simultânea de cias abertas (AGDs, Waivers, ITR Dívida CP &gt; Caixa) e <strong>empresas fechadas Ltda./S.A.</strong> com CRAs/CRIs em atraso ou PDD relevante. ${cvmUpdatedBr ? `Última coleta: ${escapeHtml(cvmUpdatedBr)}.` : ''}
            </div>
          </div>
          <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
            <span class="ticker-pill">IPE (${cntIpe}) &bull; CRA/CRI (${cntSec}) &bull; ITR (${cntItr})</span>
          </div>
        </div>

        ${crossBrandLinks.length > 0 ? `
          <div class="cross-qsa-panel">
            <div style="font-family:var(--font-mono); font-size:10.5px; font-weight:800; color:#92400E; text-transform:uppercase; margin-bottom:6px;">
              🔗 Grafo Societário Cross-QSA — Contágio de Grupo Econômico &amp; Administradores Compartilhados
            </div>
            <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(min(100%, 320px), 1fr)); gap:8px;">
              ${crossBrandLinks.slice(0, 6).map(lk => `
                <div style="background:#FFFFFF; border:1px solid #FDE68A; border-radius:6px; padding:7px 10px; font-size:11.5px;">
                  <div style="display:flex; justify-content:space-between; gap:6px;">
                    <strong style="color:var(--vk-forest);">${escapeHtml(lk.socio)}</strong>
                    <span class="cross-qsa-badge">${lk.is_holding_pj ? 'HOLDING PJ' : 'EXEC/SÓCIO'}</span>
                  </div>
                  <div style="font-size:11px; color:var(--text-secondary); margin-top:3px;">
                    Conecta: ${lk.empresas.map(e => e.deal_id ? `<a href="javascript:void(0)" onclick="openDossier(${Number(e.deal_id)})" style="color:var(--vk-teal); font-weight:700;">${escapeHtml(e.empresa)}</a>` : `<strong>${escapeHtml(e.empresa)}</strong>`).join(' &harr; ')}
                  </div>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}

        <div class="inline-subfilter-bar" role="region" aria-label="Filtros dos 3 Motores Pré-Mídia CVM">
          <span style="font-family:var(--font-mono); font-size:10.5px; font-weight:800; color:var(--vk-forest); text-transform:uppercase;">Fonte / Sinal:</span>
          <button type="button" class="phase-chip ${cvmTier0SignalFilter === 'all' ? 'active' : ''}" onclick="setCvmTier0Filter('all', null)">Todos (${totalCvmAll})</button>
          <button type="button" class="phase-chip ${cvmTier0SignalFilter === 'cra_cri' ? 'active' : ''}" onclick="setCvmTier0Filter('cra_cri', null)">🌾🏢 CRA &amp; CRI em Atraso (${cntSec})</button>
          <button type="button" class="phase-chip ${cvmTier0SignalFilter === 'itr' ? 'active' : ''}" onclick="setCvmTier0Filter('itr', null)">📉 ITR Pré-Colapso (${cntItr})</button>
          <button type="button" class="phase-chip ${cvmTier0SignalFilter === 'ipe' ? 'active' : ''}" onclick="setCvmTier0Filter('ipe', null)">📄 CVM IPE (${cntIpe})</button>
          <button type="button" class="phase-chip ${cvmTier0SignalFilter === 'agd' ? 'active' : ''}" onclick="setCvmTier0Filter('agd', null)">AGD / Waiver / PIK</button>
          <button type="button" class="phase-chip ${cvmTier0SignalFilter === 'cautelar' ? 'active' : ''}" onclick="setCvmTier0Filter('cautelar', null)">20-B / PRE / RJ</button>
          <button type="button" class="quick-toggle-btn quick-toggle-sweet ${cvmTier0OnlyNew ? 'active' : ''}" style="margin-left:auto;" onclick="setCvmTier0Filter(null, !cvmTier0OnlyNew)">
            ${cvmTier0OnlyNew ? '✓ ' : ''}Somente Inéditos (${totalCvmNew})
          </button>
        </div>

        ${cvmLeads.length === 0
          ? `<div style="text-align:center; padding:28px; background:var(--bg-subtle); border:1px dashed var(--border-medium); border-radius:8px; color:var(--text-muted); font-size:12.5px;">Nenhum sinal oficial CVM corresponde aos filtros selecionados.</div>`
          : `<div class="cvm-tier0-grid">
              ${cvmLeads.map(lead => {
                const sigLow = normalizeTextNoAccents(lead.signal_type || '');
                const sigCls = (sigLow.includes('cautelar') || sigLow.includes('vencimento') || sigLow.includes('default') || sigLow.includes('atraso'))
                  ? 'sig-urgent'
                  : (sigLow.includes('carve') ? 'sig-carveout' : 'sig-agd');
                const fitCls = getFitPillClass(lead.fit_score);
                const qsaNames = Array.isArray(lead.qsa_preview) && lead.qsa_preview.length > 0
                  ? lead.qsa_preview.join(' • ')
                  : 'Consultar QSA no Tear Sheet / BrasilAPI';
                const capStr = Number(lead.capital_social || 0) > 0
                  ? `Capital Social: R$ ${formatNumberBR(Number(lead.capital_social) / 1e6)} MM`
                  : '';
                const originsArr = Array.isArray(lead.origins) ? lead.origins : [lead.lead_origin || 'CVM IPE'];
                const sharedPeers = Array.isArray(lead.shared_qsa_peers) ? lead.shared_qsa_peers : [];
                const cvmUrl = safeExternalUrl(lead.link_download, 'https://www.rad.cvm.gov.br/ENET/frmConsultaExternaCVM.aspx');
                const lnkSearch = `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(String(lead.empresa || '').split(' ')[0] + ' CFO OR Diretor Financeiro OR Socio')}`;
                return `
                  <div class="cvm-lead-card ${!lead.in_pipeline ? 'is-new-lead' : ''}">
                    <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
                      <div style="min-width:0;">
                        <strong style="font-size:13px; color:var(--vk-forest); display:block; line-height:1.3;">${escapeHtml(lead.empresa)}</strong>
                        <span class="td-company-meta">${escapeHtml(lead.cnpj || 'CVM')}${lead.uf ? ` &bull; ${escapeHtml(lead.municipio ? `${lead.municipio}/${lead.uf}` : lead.uf)}` : ''}</span>
                      </div>
                      <span class="fit-pill ${fitCls}" title="Origination Fit Pré-Mídia CVM (0 a 10)">Fit ${formatFitBR(lead.fit_score)}/10</span>
                    </div>

                    <div style="display:flex; flex-wrap:wrap; gap:5px; align-items:center;">
                      <span class="cvm-signal-badge ${sigCls}">${escapeHtml(lead.signal_type)}</span>
                      ${lead.multi_signal ? `<span class="cross-qsa-badge" title="Detectado simultaneamente em múltiplos motores CVM">⚡ ${escapeHtml(originsArr.join(' + '))}</span>` : `<span class="td-sector-pill" style="font-size:9.5px;">${escapeHtml(originsArr[0])}</span>`}
                      ${!lead.in_pipeline
                        ? `<span class="badge-sweetspot" style="margin-left:0;">INÉDITO</span>`
                        : `<span class="status-badge badge-pre" style="margin-left:0; font-size:9px;">NO PIPELINE${lead.deal_passivo_mm ? ` • ${formatPassivoBR(lead.deal_passivo_mm)}` : ''}</span>`}
                      <span style="font-family:var(--font-mono); font-size:10px; color:var(--text-muted); margin-left:auto;">${formatDateBR(lead.data_entrega)}</span>
                    </div>

                    <div style="font-size:11.5px; color:var(--text-body); background:var(--bg-subtle); border-left:3px solid var(--vk-olive); padding:7px 9px; border-radius:4px; line-height:1.42;">
                      <strong style="color:var(--vk-forest); font-size:10.5px; text-transform:uppercase; display:block; margin-bottom:2px;">${escapeHtml(lead.categoria_cvm || 'Sinal Oficial CVM')}</strong>
                      ${escapeHtml(lead.assunto)}
                    </div>

                    <div style="font-size:11px; color:var(--text-secondary); line-height:1.4;">
                      <strong style="color:var(--vk-forest);">QSA / Diretoria:</strong> ${escapeHtml(qsaNames)}
                      ${capStr ? `<div style="font-family:var(--font-mono); font-size:10px; color:var(--text-muted); margin-top:2px;">${escapeHtml(capStr)}</div>` : ''}
                      ${sharedPeers.length > 0 ? `<div style="margin-top:4px;"><span class="cross-qsa-badge">🔗 Rede QSA: ${escapeHtml(sharedPeers[0].slice(0, 62))}</span></div>` : ''}
                    </div>

                    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; border-top:1px solid var(--border-light); padding-top:8px; margin-top:auto;">
                      <div style="display:flex; gap:5px; flex-wrap:wrap;">
                        <a href="${escapeHtml(cvmUrl)}" target="_blank" rel="noopener noreferrer" class="btn-action" style="text-decoration:none; padding:4px 8px; font-size:10.5px;">📄 Fonte CVM ↗</a>
                        <a href="${escapeHtml(lnkSearch)}" target="_blank" rel="noopener noreferrer" class="btn-action" style="text-decoration:none; padding:4px 8px; font-size:10.5px;">LinkedIn ↗</a>
                      </div>
                      <div style="display:flex; gap:5px;">
                        ${lead.in_pipeline && lead.deal_id
                          ? `<button type="button" class="btn-action" style="padding:4px 9px; font-size:10.5px;" onclick="openDossier(${Number(lead.deal_id)})">Ficha</button>`
                          : ''}
                        <button type="button" class="btn-solid" style="padding:4px 9px; font-size:10.5px;" onclick="openCalculatorForCvmLead('${escapeHtml(String(lead.id))}')">⚡ Modelar / Pitch</button>
                      </div>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>`
        }
      </div>
    `;
  }

  if (sheetTargets.length > 0) {
    const totalT0Passivo = sheetTargets.reduce((s, t) => s + Number(t.passivo_mm || 0), 0);
    html += `
      <div class="tier0-section-wrap">
        <div style="background:#FFFBEB; border:1px solid #FCD34D; border-radius:8px; padding:12px 16px; margin-bottom:12px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
          <div>
            <strong style="font-size:13px; color:#92400E;">Radar Preditivo Forense (Aba Planilha Ao Vivo) — ${sheetTargets.length} Alvos Extras (R$ ${formatNumberBR(totalT0Passivo)} MM)</strong>
            <div style="font-size:11.5px; color:#78350F; margin-top:2px;">Companhias reais da aba Tier 0 sem RJ ajuizada (CENPROT, PGFN, CVM, CCEE e agências reguladoras).</div>
          </div>
          <span class="status-badge badge-tier0">JANELA ANTECEDENTE: 30 A 90 DIAS</span>
        </div>
        <div class="tier0-cards-grid">
    `;

    sheetTargets.forEach(t0 => {
      const vectors = String(t0.vetores || '').split(/\r?\n/).map(v => v.trim()).filter(Boolean);
      html += `
        <div class="tier0-card">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
            <div>
              <strong style="font-size:13.5px; color:var(--vk-header-start); display:block;">${escapeHtml(t0.empresa)}</strong>
              <span class="td-company-meta">${escapeHtml(t0.regiao)} &bull; ${escapeHtml(t0.cnpj)}</span>
            </div>
            <span class="status-badge badge-tier0" style="white-space:nowrap;">⏱ ${escapeHtml(t0.janela)}</span>
          </div>
          <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; background:#FFFBEB; border:1px solid #FDE68A; border-radius:6px; padding:6px 10px;">
            <div>
              <span style="font-size:10px; color:#92400E; font-weight:700; text-transform:uppercase; display:block;">Passivo Estimado</span>
              <strong style="font-family:var(--font-mono); font-size:13px; color:#78350F;">R$ ${formatNumberBR(t0.passivo_mm)} MM</strong>
            </div>
            <div style="text-align:right;">
              <span style="font-size:10px; color:#92400E; font-weight:700; text-transform:uppercase; display:block;">Score Forense</span>
              <strong style="font-family:var(--font-mono); font-size:13px; color:#B45309;">${formatScoreBR(t0.score)} / 10</strong>
            </div>
          </div>
          <div>
            <div style="font-size:10px; font-weight:800; color:#92400E; text-transform:uppercase; margin-bottom:4px;">Vetores Forenses Capturados</div>
            <div>
              ${vectors.map(v => `<div class="tier0-vector-pill">${escapeHtml(v)}</div>`).join('')}
            </div>
          </div>
          <div style="font-size:11px; color:var(--text-secondary); line-height:1.4;">
            <strong style="color:var(--vk-header-start);">Credores Expostos:</strong> ${escapeHtml(t0.tese)}<br>
            <strong style="color:var(--vk-header-start);">Natureza da Dívida:</strong> ${escapeHtml(t0.fontes)}
          </div>
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; border-top:1px solid #FDE68A; padding-top:8px; margin-top:auto;">
            <span class="td-sector-pill">${escapeHtml(t0.setor_macro)}</span>
            <button type="button" class="btn-action" style="padding:4px 10px; font-size:11px;" onclick="openCalculatorForTier0(${t0._origIdx})">⚡ Simular Mandato</button>
          </div>
        </div>
      `;
    });

    html += `</div></div>`;
  }

  return html;
}

function formatProcessSubLineHtml(processoRaw) {
  const proc = String(processoRaw || '').trim();
  if (!proc || /^em\s+autua/i.test(proc) || /^a\s+verificar/i.test(proc) || /^sob\s+segredo/i.test(proc)) {
    return `<div style="margin-top:3px;"><span class="status-badge badge-proc-autuacao" style="margin-left:0;">${escapeHtml(proc || 'Em autuação / Segredo de justiça')}</span></div>`;
  }
  if (/deb[eê]ntur|cra\b|cri\b|fidc|agd|cvm|standstill|extraconcursal|s[eé]rie|[A-Z]{4}\d{1,2}/i.test(proc) && !/\d{7}-\d{2}\.\d{4}/.test(proc)) {
    return `<div style="margin-top:3px;"><span class="status-badge badge-proc-dcm" style="margin-left:0;">DCM / Extra</span><span style="font-size:10px; color:var(--text-muted); font-family:var(--font-mono);">${escapeHtml(proc)}</span></div>`;
  }
  return `<div style="font-size: 10px; color: var(--text-muted); font-family: var(--font-mono); margin-top: 3px;">${escapeHtml(proc)}</div>`;
}

function renderWatchlistEmptyStateHtml() {
  return `
    <div style="max-width:540px; margin:32px auto; background:var(--bg-subtle); border:1px dashed var(--border-medium); border-radius:10px; padding:28px 24px; text-align:center;">
      <div style="font-size:24px; color:#D97706; margin-bottom:6px;">☆</div>
      <h3 style="font-size:15.5px; font-weight:800; color:var(--vk-header-start); margin:0 0 6px;">Sua Watchlist Prioritária está vazia</h3>
      <p style="font-size:12.5px; color:var(--text-secondary); line-height:1.5; margin:0 0 16px;">Clique na estrela <strong>☆</strong> na coluna de ações da tabela, nos cards ou dentro de qualquer Tear Sheet para fixar grupos econômicos estratégicos no acompanhamento diário da mesa.</p>
      <button type="button" class="btn-solid" style="padding:7px 16px; font-size:12px;" onclick="selectSubTab('all')">Explorar Pipeline Consolidado</button>
    </div>
  `;
}

function renderTableView(deals, container) {
  const tier0PanelHtml = renderTier0ForensicPanelHtml();
  if (deals.length === 0) {
    if (tier0PanelHtml) {
      container.innerHTML = tier0PanelHtml;
      return;
    }
    if (currentMainSection === 'operacao' && currentSubTab === 'watchlist' && watchlistDealIds.size === 0) {
      container.innerHTML = renderWatchlistEmptyStateHtml();
      return;
    }
    container.innerHTML = `<div style="text-align:center; padding: 48px; color: var(--text-muted);">Nenhum caso encontrado para os filtros e limites de passivo selecionados.</div>`;
    return;
  }

  const pagedDeals = paginateDeals(deals);
  const newsAlertMap = buildNewerDealNewsAlertMap();
  const compSet = new Set(selectedCompIds.map(Number));

  const empArrow = currentSort === 'empresa_asc' ? '↑' : (currentSort === 'empresa_desc' ? '↓' : '↕');
  const cnpjArrow = currentSort === 'cnpj_asc' ? '↑' : (currentSort === 'cnpj_desc' ? '↓' : '↕');
  const setArrow = currentSort === 'setor_asc' ? '↑' : (currentSort === 'setor_desc' ? '↓' : '↕');
  const movArrow = currentSort === 'movimento_desc' ? '↓' : (currentSort === 'movimento_asc' ? '↑' : '↕');
  const incArrow = currentSort === 'inclusao_desc' ? '↓' : (currentSort === 'inclusao_asc' ? '↑' : '↕');
  const pasArrow = currentSort === 'passivo_desc' ? '↓' : (currentSort === 'passivo_asc' ? '↑' : '↕');
  const fitArrow = currentSort === 'fit_desc' ? '↓' : (currentSort === 'fit_asc' ? '↑' : '↕');
  const getAriaSort = (ascKey, descKey) => currentSort === ascKey ? 'ascending' : (currentSort === descKey ? 'descending' : 'none');

  let html = tier0PanelHtml;

  const isSortCol = prefix => String(currentSort || '').startsWith(prefix);
  html += `
    <div class="table-sticky-top-bar" id="pipelineTableTopBar">
      ${renderPaginationBarHtml(deals.length, 'top')}
      <div class="table-top-scrollbar-wrap" id="pipelineTopScrollWrap">
        <span class="table-top-scrollbar-hint" aria-hidden="true">Arraste para rolar ↔</span>
        <div class="table-top-scrollbar-track" id="pipelineTopScroll" role="scrollbar" aria-controls="pipelineTableWrap" aria-orientation="horizontal" aria-valuemin="0" aria-valuemax="0" aria-valuenow="0" aria-label="Barra de rolagem horizontal sincronizada com a tabela">
          <div class="table-top-scrollbar-thumb" id="pipelineTopScrollThumb"></div>
        </div>
      </div>
    </div>
    <div class="table-wrap has-sticky-top-bar" id="pipelineTableWrap">
      <table class="clean-table pipeline-table">
        <thead>
          <tr>
            <th class="sortable-th ${isSortCol('empresa_') ? 'sort-active' : ''}" tabindex="0" aria-sort="${getAriaSort('empresa_asc', 'empresa_desc')}" style="width: 24%;" onclick="toggleTableColumnSort('empresa')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();toggleTableColumnSort('empresa');}" title="Ordenar por Empresa">
              Empresa &amp; Grupo <span class="sort-indicator">${empArrow}</span>
            </th>
            <th class="sortable-th ${isSortCol('setor_') ? 'sort-active' : ''}" tabindex="0" aria-sort="${getAriaSort('setor_asc', 'setor_desc')}" style="width: 11%;" onclick="toggleTableColumnSort('setor')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();toggleTableColumnSort('setor');}" title="Ordenar por Macro-Setor">
              Setor <span class="sort-indicator">${setArrow}</span>
            </th>
            <th style="width: 15%;">Fase &amp; Autos</th>
            <th class="sortable-th ${isSortCol('inclusao_') ? 'sort-active' : ''}" tabindex="0" aria-sort="${getAriaSort('inclusao_asc', 'inclusao_desc')}" style="width: 9%;" onclick="toggleTableColumnSort('inclusao')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();toggleTableColumnSort('inclusao');}" title="Ordenar por Data de Inclusão">
              Inclusão <span class="sort-indicator">${incArrow}</span>
            </th>
            <th class="sortable-th ${isSortCol('movimento_') ? 'sort-active' : ''}" tabindex="0" aria-sort="${getAriaSort('movimento_asc', 'movimento_desc')}" style="width: 9%;" onclick="toggleTableColumnSort('movimento')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();toggleTableColumnSort('movimento');}" title="Ordenar por Data do Último Movimento">
              Últ. Mov. <span class="sort-indicator">${movArrow}</span>
            </th>
            <th style="width: 9%;">UF / Juízo</th>
            <th class="sortable-th ${isSortCol('passivo_') ? 'sort-active' : ''}" tabindex="0" aria-sort="${getAriaSort('passivo_asc', 'passivo_desc')}" style="width: 9%; text-align: right;" onclick="toggleTableColumnSort('passivo')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();toggleTableColumnSort('passivo');}" title="Ordenar por Passivo">
              Passivo <span class="sort-indicator">${pasArrow}</span>
            </th>
            <th class="sortable-th col-fit-score ${isSortCol('fit_') ? 'sort-active' : ''}" tabindex="0" aria-sort="${getAriaSort('fit_asc', 'fit_desc')}" style="width: 7%; text-align: center;" onclick="toggleTableColumnSort('fit')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();toggleTableColumnSort('fit');}" title="Ordenar por Fit de Originação (0 a 10)">
              Fit / Score <span class="sort-indicator">${fitArrow}</span>
            </th>
            <th style="width: 7%; text-align: center;">Ações</th>
          </tr>
        </thead>
        <tbody>
  `;

  pagedDeals.forEach(item => {
    const passivoDisplay = formatPassivoBR(item.passivo_mm);
    const b = getBadgeVisual(item);
    const upiTag = isUpiEligible(item) ? `<span class="status-badge badge-upi" title="Contém ativos/UPIs elegíveis">UPI</span>` : '';
    const sizeTag = item.is_mega_deal
      ? `<span class="badge-megadeal" title="Passivo acima de R$ 3 Bi">Mega-Deal</span>`
      : (item.is_sweet_spot ? `<span class="badge-sweetspot" title="Sweet Spot de Originação (R$ 100M–2,5B)">Sweet Spot</span>` : '');
    const rec = item._reconciliation || (VK ? VK.computeDealReconciliation(item, getAllCombinedNews()) : { revisar: false, reasons: [] });
    const revisarTag = rec.revisar
      ? `<span class="badge-revisar" title="Revisão recomendada: ${escapeHtml((rec.reasons || []).join(' | '))}">⚠ revisar</span>`
      : '';
    const groupCnpjs = Array.isArray(item.cnpjs) && item.cnpjs.length > 0 ? item.cnpjs : (item.cnpj ? [item.cnpj] : []);
    const groupTag = groupCnpjs.length > 1
      ? `<span class="cnpj-group-pill" title="Grupo econômico consolidado (${groupCnpjs.length} CNPJs): ${escapeHtml(groupCnpjs.join(', '))}">${groupCnpjs.length} CNPJs</span>`
      : '';
    const tickerBadge = item.ticker ? `<span style="font-family:var(--font-mono); font-size:9px; background:#E6E9DC; color:#063630; padding:1px 4px; border-radius:3px; font-weight:800; margin-left:4px;">${escapeHtml(item.ticker)}</span>` : '';
    const newerAlert = newsAlertMap.get(Number(item.id)) || null;
    const alertBadgeHtml = newerAlert
      ? `<div style="margin-top:3px;"><span class="status-badge badge-cautelar" style="margin-left:0; font-size:8.5px; cursor:pointer;" onclick="event.stopPropagation(); openDossier(${item.id})" title="Fato Relevante Recente (${escapeHtml(newerAlert.data_hora)}): ${escapeHtml(newerAlert.titulo)}">⚡ Fato Relevante (${escapeHtml(newerAlert.data_hora.slice(0, 5))})</span></div>`
      : '';
    const isCompSelected = compSet.has(Number(item.id));
    const isWatched = isDealWatchlisted(item.id);
    const isExpanded = expandedDealIds.has(Number(item.id));
    const fitVal10 = VK ? VK.normalizeFitTo10(item.fit_score) : Number(item.fit_score || 6.5);
    const fitCls = getFitPillClass(fitVal10);
    const fitTip = (item.fit_reasons || []).join(' • ');
    const dataAge = formatDataAgeBR(item.data_evento);
    const baseConsult = SOURCE_FRESHNESS.planilha.updatedAt || 'não informada';
    const parsed = parseThesisRegex(item.tese);
    const cnpjDisplay = VK ? VK.formatFieldOrUnmapped(item.cnpj, 'Base/Receita', baseConsult) : (item.cnpj || 'não mapeado');
    const procDisplay = VK ? VK.formatFieldOrUnmapped(item.processo, 'DataJud/DJEN', baseConsult) : (item.processo || 'não mapeado');
    const advDisplay = VK ? VK.formatFieldOrUnmapped(item.advocacia, 'DJEN/Autos', baseConsult) : (item.advocacia || 'não mapeado');
    const ajDisplay = VK ? VK.formatFieldOrUnmapped(item.aj, 'DJEN/Autos', baseConsult) : (item.aj || 'não mapeado');
    const safeDescTip = VK ? VK.sanitizeDescricaoPassivo(item.descricao_empresa, item.passivo_mm) : (item.descricao_empresa || '');

    html += `
      <tr>
        <td>
          <div style="display:flex; align-items:flex-start; gap:7px;">
            <button type="button" class="btn-row-expand" aria-expanded="${isExpanded ? 'true' : 'false'}" aria-label="${isExpanded ? 'Recolher detalhes' : 'Expandir detalhes'} de ${escapeHtml(item.empresa)}" onclick="toggleDealRowExpand(${item.id}, event)">${isExpanded ? '▾' : '▸'}</button>
            <div style="min-width:0; flex:1;">
              <span class="td-company-name" style="font-size:12px; line-height:1.25;" onclick="openDossier(${item.id})" title="${escapeHtml(safeDescTip)}">${escapeHtml(item.empresa)}${tickerBadge}</span>
              <div style="margin-top:2px; display:flex; flex-wrap:wrap; align-items:center; gap:2px;">
                ${sizeTag}${revisarTag}${groupTag}
              </div>
              <div class="td-company-meta" style="margin-top:2px; font-size:9.5px;">${escapeHtml(cnpjDisplay.length > 26 ? cnpjDisplay.slice(0, 26) + '…' : cnpjDisplay)}</div>
              ${alertBadgeHtml}
            </div>
          </div>
        </td>
        <td><span class="td-sector-pill" style="font-size:10px; white-space:normal;">${escapeHtml(item.setor_macro)}</span></td>
        <td>
          <div><span class="status-badge ${b.cls}" style="font-size:8.5px; white-space:normal;">${escapeHtml(b.label)}</span>${upiTag}</div>
          ${formatProcessSubLineHtml(item.processo)}
        </td>
        <td class="td-date-inc" style="white-space:normal; font-family:var(--font-mono); font-size:11px;">
          <div><strong>${formatDateBR(item.data_adicao)}</strong></div>
          <span class="data-age-tag">${escapeHtml(formatDataAgeBR(item.data_adicao))}</span>
        </td>
        <td class="td-date-cell" style="white-space:normal;">
          <div>${formatDateBR(item.data_evento)}</div>
          <span class="data-age-tag">${escapeHtml(dataAge)}</span>
        </td>
        <td>
          <div style="font-weight: 700; color: var(--text-body); font-size: 11px;">${escapeHtml(item.cidade)}, ${escapeHtml(item.uf)}</div>
          <div style="font-size: 9.5px; color: var(--text-muted); line-height:1.2;" title="${escapeHtml(item.tribunal)}">${escapeHtml(String(item.tribunal || 'não mapeado').slice(0, 28))}${String(item.tribunal || '').length > 28 ? '…' : ''}</div>
        </td>
        <td class="td-passivo" style="font-size:12px; white-space:nowrap;" title="Unidade interna: ${escapeHtml(String(item.passivo_mm || 0))} R$ MM">${escapeHtml(passivoDisplay)}</td>
        <td class="td-score col-fit-score">
          <span class="fit-pill ${fitCls}" style="font-size:9.5px; padding:2px 5px;" title="Fit de Originação 0–10 (${escapeHtml(item.fit_tier || '')}): ${escapeHtml(fitTip)}">Fit ${formatFitBR(fitVal10)}</span>
          <div class="score-sensitive-el" style="font-size:9.5px; color:var(--text-muted); margin-top:2px;">${formatScoreBR(item.score)}/10</div>
        </td>
        <td style="text-align: center; white-space: nowrap;">
          <div style="display:inline-flex; align-items:center; gap:3px; flex-wrap:nowrap;">
            <button type="button" class="btn-watchlist-star ${isWatched ? 'active' : ''}" style="padding:2px 4px; font-size:12px;" onclick="toggleWatchlistDeal(${item.id}, event)" title="${isWatched ? 'Remover da Minha Watchlist' : 'Adicionar à Minha Watchlist'}" aria-label="${isWatched ? 'Remover da Minha Watchlist' : 'Adicionar à Minha Watchlist'}" aria-pressed="${isWatched ? 'true' : 'false'}">${isWatched ? '★' : '☆'}</button>
            <button type="button" class="btn-comp-toggle ${isCompSelected ? 'active' : ''}" style="padding:2px 4px; font-size:10px;" onclick="toggleCompDeal(${item.id}, event)" title="${isCompSelected ? 'Remover do Comparador (Comps)' : 'Adicionar ao Comparador Lado a Lado (até 4 casos)'}" aria-label="${isCompSelected ? 'Remover do Comparador (Comps)' : 'Adicionar ao Comparador Lado a Lado (até 4 casos)'}" aria-pressed="${isCompSelected ? 'true' : 'false'}">⚖️</button>
            <button type="button" class="btn-action" style="padding:3px 6px; font-size:10px;" onclick="openDossier(${item.id})">Ficha</button>
          </div>
        </td>
      </tr>
    `;
    if (isExpanded) {
      html += `
        <tr class="table-expand-row">
          <td colspan="9">
            <div class="expand-detail-grid">
              ${rec.revisar ? `<div class="expand-revisar-box"><strong>⚠ Reconciliação / Revisar:</strong> ${escapeHtml((rec.reasons || []).join(' • '))}</div>` : ''}
              <div>
                <div class="expand-detail-label">CNPJ(s) do Grupo Econômico (${groupCnpjs.length || 0})</div>
                <div style="font-family:var(--font-mono); font-size:11px;">${escapeHtml(groupCnpjs.length > 0 ? groupCnpjs.join(' • ') : cnpjDisplay)}</div>
              </div>
              <div>
                <div class="expand-detail-label">Inclusão &amp; Idade do Dado</div>
                <div>Inclusão: <strong>${formatDateBR(item.data_adicao)}</strong> &bull; Movimento: <strong>${formatDateBR(item.data_evento)}</strong> (${escapeHtml(dataAge)})</div>
              </div>
              <div>
                <div class="expand-detail-label">Processo / Autos Completos</div>
                <div style="font-family:var(--font-mono); font-size:11px;">${escapeHtml(procDisplay)}</div>
              </div>
              <div>
                <div class="expand-detail-label">Principais Credores</div>
                <div>${escapeHtml(item.credores || `não mapeado (fonte: Base/Autos, cons. ${baseConsult})`)}</div>
              </div>
              <div>
                <div class="expand-detail-label">Banca Jurídica &amp; AJ</div>
                <div><strong>Adv.:</strong> ${escapeHtml(advDisplay)}<br><strong>AJ:</strong> ${escapeHtml(ajDisplay)}</div>
              </div>
              <div>
                <div class="expand-detail-label">Gargalo</div>
                <div>${escapeHtml(parsed.gargalo)}</div>
              </div>
              ${Array.isArray(item.historico_unificacao) && item.historico_unificacao.length > 1 ? `
                <div style="grid-column: 1 / -1;">
                  <div class="expand-detail-label">Histórico de Consolidação (${item.historico_unificacao.length} registros unidos)</div>
                  <div style="font-family:var(--font-mono); font-size:10.5px; color:var(--text-secondary);">
                    ${item.historico_unificacao.map(h => `• ${escapeHtml(h.empresa)} (${escapeHtml(h.cnpj || 'não mapeado')}) — ${formatPassivoBR(h.passivo_mm)} • ${formatDateBR(h.data_evento)}`).join('<br>')}
                  </div>
                </div>
              ` : ''}
            </div>
          </td>
        </tr>
      `;
    }
  });

  html += `</tbody></table></div>` + renderPaginationBarHtml(deals.length, 'bottom');
  container.innerHTML = html;
  bindPipelineTopBarSync();
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => updateTopScrollbarMetrics());
  }
}

function toggleDealRowExpand(dealId, ev) {
  if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
  const idNum = Number(dealId);
  if (expandedDealIds.has(idNum)) expandedDealIds.delete(idNum);
  else expandedDealIds.add(idNum);
  renderSectionContent();
}

function renderCardsView(deals, container) {
  const tier0PanelHtml = renderTier0ForensicPanelHtml();
  if (deals.length === 0) {
    if (tier0PanelHtml) {
      container.innerHTML = tier0PanelHtml;
      return;
    }
    if (currentMainSection === 'operacao' && currentSubTab === 'watchlist' && watchlistDealIds.size === 0) {
      container.innerHTML = renderWatchlistEmptyStateHtml();
      return;
    }
    container.innerHTML = `<div style="text-align:center; padding: 48px; color: var(--text-muted);">Nenhum caso encontrado para os filtros selecionados.</div>`;
    return;
  }

  const pagedDeals = paginateDeals(deals);
  const compSet = new Set(selectedCompIds.map(Number));
  let html = tier0PanelHtml + `<div class="cards-grid">`;
  pagedDeals.forEach(item => {
    const passivoDisplay = formatPassivoBR(item.passivo_mm);
    const b = getBadgeVisual(item);
    const parsed = parseThesisRegex(item.tese);
    const isCompSelected = compSet.has(Number(item.id));
    const isWatched = isDealWatchlisted(item.id);
    const fitVal10 = VK ? VK.normalizeFitTo10(item.fit_score) : Number(item.fit_score || 6.5);
    const fitCls = getFitPillClass(fitVal10);
    const rec = item._reconciliation || { revisar: false, reasons: [] };
    const dataAge = formatDataAgeBR(item.data_evento);
    const safeDesc = VK ? VK.sanitizeDescricaoPassivo(item.descricao_empresa, item.passivo_mm) : (item.descricao_empresa || '');

    html += `
      <div class="clean-deal-card" onclick="openDossier(${item.id})">
        <div>
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; margin-bottom:6px;">
            <div>
              <strong style="font-size:14px; color:var(--vk-header-start); display:block;">${escapeHtml(item.empresa)}${rec.revisar ? `<span class="badge-revisar" title="${escapeHtml((rec.reasons || []).join(' | '))}">⚠ revisar</span>` : ''}</strong>
              <span class="td-company-meta">${escapeHtml(item.cidade)}, ${escapeHtml(item.uf)} &bull; ${escapeHtml(item.cnpj)} &bull; <span title="Idade do dado">${escapeHtml(dataAge)}</span></span>
            </div>
            <div style="display:flex; flex-direction:column; align-items:flex-end; gap:4px;">
              <span class="status-badge ${b.cls}">${escapeHtml(item.subtipo_processo)}</span>
              <span class="fit-pill ${fitCls}">Fit ${formatFitBR(fitVal10)}/10</span>
            </div>
          </div>
          <div style="font-size:11.5px; color:var(--text-secondary); background:var(--bg-subtle); border-left:3px solid var(--vk-sage); padding:6px 9px; border-radius:4px; margin:8px 0; line-height:1.4;">
            ${escapeHtml(safeDesc)}
          </div>
          <div class="card-metrics-strip">
            <div class="card-metric-cell">
              <div class="card-metric-label">Passivo</div>
              <div class="card-metric-val">${escapeHtml(passivoDisplay)}</div>
            </div>
            <div class="card-metric-cell score-sensitive-el">
              <div class="card-metric-label">Score</div>
              <div class="card-metric-val" style="color:var(--vk-teal);">${formatScoreBR(item.score)}/10</div>
            </div>
            <div class="card-metric-cell">
              <div class="card-metric-label">Movimento</div>
              <div class="card-metric-val" style="font-size:10.5px;">${formatDateBR(item.data_evento)}</div>
            </div>
            <div class="card-metric-cell">
              <div class="card-metric-label">Inclusão</div>
              <div class="card-metric-val" style="font-size:10.5px;">${formatDateBR(item.data_adicao)}</div>
            </div>
          </div>
          <div style="font-size:11.5px; color:var(--text-secondary); line-height:1.45; margin-bottom:10px;">
            <strong style="color:var(--vk-header-start);">Gargalo:</strong> ${escapeHtml(parsed.gargalo.length > 125 ? parsed.gargalo.substring(0, 125) + '...' : parsed.gargalo)}
          </div>
        </div>
        <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; border-top:1px solid var(--border-light); padding-top:10px;">
          <span class="td-sector-pill">${escapeHtml(item.setor_macro)}</span>
          <div style="display:inline-flex; align-items:center; gap:5px;">
            <button type="button" class="btn-watchlist-star ${isWatched ? 'active' : ''}" onclick="toggleWatchlistDeal(${item.id}, event)" title="${isWatched ? 'Remover da Minha Watchlist' : 'Adicionar à Minha Watchlist'}" aria-label="${isWatched ? 'Remover da Minha Watchlist' : 'Adicionar à Minha Watchlist'}" aria-pressed="${isWatched ? 'true' : 'false'}">${isWatched ? '★' : '☆'}</button>
            <button type="button" class="btn-comp-toggle ${isCompSelected ? 'active' : ''}" onclick="toggleCompDeal(${item.id}, event)" title="${isCompSelected ? 'Remover do Comparador' : 'Comparar Lado a Lado'}" aria-pressed="${isCompSelected ? 'true' : 'false'}">⚖️ Comps</button>
            <button type="button" class="btn-action">Abrir Tear Sheet</button>
          </div>
        </div>
      </div>
    `;
  });
  html += `</div>` + renderPaginationBarHtml(deals.length);
  container.innerHTML = html;
}


// ==========================================================================
// 8. Section: Dashboards & Mercado
// ==========================================================================
function renderDashboardsSection(deals, container) {
  const sectorMap = {};
  deals.forEach(d => {
    const s = d.setor_macro || 'Indústria & Manufatura';
    if (!sectorMap[s]) sectorMap[s] = { count: 0, volume: 0, scoreSum: 0, upis: 0 };
    sectorMap[s].count += 1;
    sectorMap[s].volume += (d.passivo_mm || 0);
    sectorMap[s].scoreSum += (d.score || 8.5);
    if (isUpiEligible(d)) sectorMap[s].upis += 1;
  });
  const sectorsSorted = Object.keys(sectorMap)
    .map(name => ({ name, ...sectorMap[name] }))
    .sort((a, b) => b.volume - a.volume);

  if (currentSubTab === 'matriz_setor') {
    const totalVol = deals.reduce((s, d) => s + (d.passivo_mm || 0), 0) || 1;
    let html = `
      <div class="table-wrap">
        <table class="clean-table">
          <thead>
            <tr>
              <th>Macro-Setor Oficial</th>
              <th style="text-align:center;">Nº de Casos</th>
              <th style="text-align:right;">Passivo Acumulado (R$ MM)</th>
              <th style="text-align:right;">Participação (%)</th>
              <th style="text-align:right;">Ticket Médio (R$ MM)</th>
              <th style="text-align:center;">Casos c/ UPI</th>
              <th style="text-align:center;">Score Médio</th>
              <th style="text-align:center;">Ação</th>
            </tr>
          </thead>
          <tbody>
    `;
    sectorsSorted.forEach(sec => {
      const share = ((sec.volume / totalVol) * 100).toFixed(1).replace('.', ',');
      const avg = Math.round(sec.volume / sec.count);
      const avgScore = (sec.scoreSum / sec.count).toFixed(1).replace('.', ',');
      html += `
        <tr>
          <td><strong style="color:var(--vk-header-start);">${escapeHtml(sec.name)}</strong></td>
          <td style="text-align:center; font-family:var(--font-mono); font-weight:700;">${sec.count}</td>
          <td class="td-passivo">R$ ${formatNumberBR(sec.volume)}</td>
          <td style="text-align:right; font-family:var(--font-mono);">${share}%</td>
          <td style="text-align:right; font-family:var(--font-mono);">R$ ${formatNumberBR(avg)}</td>
          <td style="text-align:center; font-family:var(--font-mono); color:var(--badge-upi-text); font-weight:700;">${sec.upis}</td>
          <td class="td-score">${avgScore}</td>
          <td style="text-align:center;">
            <button class="btn-action" data-sector="${escapeHtml(sec.name)}" onclick="drillDownSector(this.getAttribute('data-sector'))">Filtrar Setor</button>
          </td>
        </tr>
      `;
    });
    html += `</tbody></table></div>`;
    container.innerHTML = html;
    return;
  }

  if (currentSubTab === 'tracking_pres') {
    const totalPreVol = TRACKING_PRES_YTD_DATA.reduce((s, x) => s + Number(x.passivo_mm || 0), 0);
    let html = `
      <div class="dashboard-grid" style="margin-bottom:18px;">
        <div class="chart-panel full-span">
          <div class="chart-panel-header">
            <div>
              <h3>Evolução Mensal da Safra de Originação (MoM — Casos &amp; Passivo R$ Bi)</h3>
              <p>Curva histórica de entrada de processos concursais, cautelares Art. 20-B e recuperações extrajudiciais em 2026</p>
            </div>
            <span class="chart-tag">SAFRA MENSAL (MoM)</span>
          </div>
          <div class="chart-canvas-box" style="height:250px;"><canvas id="chartMonthlySafra"></canvas></div>
        </div>
      </div>
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:12px;">
        <div>
          <h3 style="font-size:15.5px; font-weight:800; color:var(--vk-header-start);">
            Aba Planilha Mestre: Tracking PREs YTD (2026) — ${TRACKING_PRES_YTD_DATA.length} Casos Monitorados
          </h3>
          <p style="font-size:12px; color:var(--text-secondary);">
            Consolidação das Recuperações Extrajudiciais (Art. 161 a 167 LRF) protocoladas e homologadas em 2026
          </p>
        </div>
        <span class="status-badge badge-pre">VOLUME PREs YTD: R$ ${formatKpiScale(totalPreVol)}</span>
      </div>
      <div class="table-wrap">
        <table class="clean-table">
          <thead>
            <tr>
              <th>Data</th>
              <th>Companhia / Emissor</th>
              <th>CNPJ</th>
              <th>Macro-Setor</th>
              <th style="text-align:right;">Passivo Sujeito (R$ MM)</th>
              <th>Status do Quórum (Art. 163)</th>
              <th>Principais Credores / Debenturistas</th>
              <th>Assessoria</th>
              <th style="text-align:center;">Dossiê</th>
            </tr>
          </thead>
          <tbody>
            ${TRACKING_PRES_YTD_DATA.map(row => `
              <tr>
                <td class="td-date-cell">${formatDateBR(row.data)}</td>
                <td><strong style="color:var(--vk-header-start);">${escapeHtml(row.empresa)}</strong></td>
                <td class="td-cnpj-mono">${escapeHtml(row.cnpj)}</td>
                <td><span class="td-sector-pill">${escapeHtml(row.setor)}</span></td>
                <td class="td-passivo">R$ ${formatNumberBR(row.passivo_mm)}</td>
                <td><span class="status-badge badge-pre" style="margin-left:0;">${escapeHtml(row.quorum_status)}</span></td>
                <td style="font-size:11px; color:var(--text-secondary);">${escapeHtml(row.credores)}</td>
                <td style="font-size:11px; color:var(--text-secondary);">${escapeHtml(row.assessor_legal)}</td>
                <td style="text-align:center;">
                  ${row.deal_id ? `<button class="btn-action" onclick="openDossier(${Number(row.deal_id)})">Tear Sheet</button>` : '-'}
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
    container.innerHTML = html;
    scheduleChartInit(() => initMonthlySafraChart(deals), 20);
    return;
  }

  if (currentSubTab === 'curva_porte') {
    container.innerHTML = `
      <div class="dashboard-grid">
        <div class="chart-panel">
          <div class="chart-panel-header">
            <div>
              <h3>Estratificação por Faixa de Passivo (Porte)</h3>
              <p>Quantidade de grupos econômicos por faixa de dívida no recorte atual</p>
            </div>
            <span class="chart-tag">DISTRIBUIÇÃO</span>
          </div>
          <div class="chart-canvas-box"><canvas id="chartPorteCount"></canvas></div>
        </div>
        <div class="chart-panel">
          <div class="chart-panel-header">
            <div>
              <h3>Top 12 Maiores Exposições no Recorte (R$ MM)</h3>
              <p>Grupos econômicos com maior passivo sujeito ou em reestruturação</p>
            </div>
            <span class="chart-tag">RANKING</span>
          </div>
          <div class="chart-canvas-box"><canvas id="chartTopDeals"></canvas></div>
        </div>
      </div>
    `;
    scheduleChartInit(() => initPorteAndTopCharts(deals), 20);
    return;
  }

  container.innerHTML = `
    <div class="dashboard-grid">
      <div class="chart-panel">
        <div class="chart-panel-header">
          <div>
            <h3>Passivo Acumulado por Macro-Setor (R$ MM)</h3>
            <p>Volume financeiro sob estresse em cada vertical da economia</p>
          </div>
          <span class="chart-tag">VOLUME R$ MM</span>
        </div>
        <div class="chart-canvas-box"><canvas id="chartSectorVolume"></canvas></div>
      </div>
      <div class="chart-panel">
        <div class="chart-panel-header">
          <div>
            <h3>Quantidade de Processos por Macro-Setor</h3>
            <p>Número de grupos devedores ativos monitorados por setor</p>
          </div>
          <span class="chart-tag">Nº DE CASOS</span>
        </div>
        <div class="chart-canvas-box"><canvas id="chartSectorCount"></canvas></div>
      </div>
      <div class="chart-panel">
        <div class="chart-panel-header">
          <div>
            <h3>Funil por Fase Concursal (Lei 11.101/05)</h3>
            <p>Divisão entre RJ, Cautelar Art. 20-B, Extrajudicial, Falência e Tier 0</p>
          </div>
          <span class="chart-tag">FASES</span>
        </div>
        <div class="chart-canvas-box"><canvas id="chartPhaseMix"></canvas></div>
      </div>
      <div class="chart-panel">
        <div class="chart-panel-header">
          <div>
            <h3>Distribuição Geográfica por Estado (Top 10 UFs)</h3>
            <p>Estados com maior número de processos concursais no radar</p>
          </div>
          <span class="chart-tag">JURISDIÇÕES</span>
        </div>
        <div class="chart-canvas-box"><canvas id="chartUfMix"></canvas></div>
      </div>
    </div>
  `;

  scheduleChartInit(() => initSectorAndPhaseCharts(deals, sectorsSorted), 20);
}

function initSectorAndPhaseCharts(deals, sectorsSorted) {
  if (typeof Chart === 'undefined') return;
  const labels = sectorsSorted.map(s => s.name);
  const volumes = sectorsSorted.map(s => Math.round(s.volume));
  const counts = sectorsSorted.map(s => s.count);
  const paletteColors = ['#063630', '#08332C', '#235C5B', '#38686A', '#A5AC82', '#C8CEB0', '#64748B'];

  createManagedChart('chartSectorVolume', {
    type: 'bar',
    data: { labels, datasets: [{ label: 'Passivo (R$ MM)', data: volumes, backgroundColor: '#063630', borderRadius: 5 }] },
    options: {
      indexAxis: 'y', responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { color: '#E2E8F0' }, ticks: { font: { family: 'JetBrains Mono', size: 10 } } },
        y: { grid: { display: false }, ticks: { font: { family: 'Plus Jakarta Sans', size: 11, weight: '600' }, color: '#063630' } }
      }
    }
  });

  createManagedChart('chartSectorCount', {
    type: 'bar',
    data: { labels, datasets: [{ label: 'Casos Ativos', data: counts, backgroundColor: '#38686A', borderRadius: 5 }] },
    options: {
      indexAxis: 'y', responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { color: '#E2E8F0' }, ticks: { stepSize: 2, font: { family: 'JetBrains Mono', size: 10 } } },
        y: { grid: { display: false }, ticks: { font: { family: 'Plus Jakarta Sans', size: 11, weight: '600' }, color: '#063630' } }
      }
    }
  });

  const prjCnt = deals.filter(d => d.tipo_processo === 'PRJ' && d.subtipo_processo !== 'Falência / Liquidação').length;
  const cautCnt = deals.filter(d => d.tipo_processo === 'Cautelar / Pré-RJ').length;
  const preCnt = deals.filter(d => d.tipo_processo === 'PRE').length;
  const falCnt = deals.filter(d => d.subtipo_processo === 'Falência / Liquidação').length;
  const t0Cnt = deals.filter(d => d.tipo_processo === 'Tier 0').length;

  createManagedChart('chartPhaseMix', {
    type: 'doughnut',
    data: {
      labels: ['Recuperação Judicial (PRJ)', 'Cautelar Art. 20-B / Pré-RJ', 'Recuperação Extrajudicial (PRE)', 'Sinais Forenses (Tier 0)', 'Falência / Liquidação'],
      datasets: [{ data: [prjCnt, cautCnt, preCnt, t0Cnt, falCnt], backgroundColor: ['#063630', '#38686A', '#A5AC82', '#C8CEB0', '#64748B'], borderWidth: 2, borderColor: '#FFFFFF' }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { position: 'right', labels: { font: { family: 'Plus Jakarta Sans', size: 11 }, color: '#1E293B' } } }
    }
  });

  const ufMap = {};
  deals.forEach(d => { if (d.uf) ufMap[d.uf] = (ufMap[d.uf] || 0) + 1; });
  const ufSorted = Object.entries(ufMap).sort((a, b) => b[1] - a[1]).slice(0, 10);
  createManagedChart('chartUfMix', {
    type: 'bar',
    data: { labels: ufSorted.map(u => u[0]), datasets: [{ label: 'Processos na UF', data: ufSorted.map(u => u[1]), backgroundColor: paletteColors, borderRadius: 5 }] },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        y: { grid: { color: '#E2E8F0' }, ticks: { font: { family: 'JetBrains Mono', size: 10 } } },
        x: { grid: { display: false }, ticks: { font: { family: 'JetBrains Mono', size: 11, weight: '700' }, color: '#063630' } }
      }
    }
  });
}

function initPorteAndTopCharts(deals) {
  if (typeof Chart === 'undefined') return;
  const sub30 = deals.filter(d => Number(d.passivo_mm || 0) < 30).length;
  const mid = deals.filter(d => Number(d.passivo_mm || 0) >= 30 && Number(d.passivo_mm || 0) < 100).length;
  const upper = deals.filter(d => Number(d.passivo_mm || 0) >= 100 && Number(d.passivo_mm || 0) < 500).length;
  const large = deals.filter(d => Number(d.passivo_mm || 0) >= 500 && Number(d.passivo_mm || 0) < 1000).length;
  const mega = deals.filter(d => Number(d.passivo_mm || 0) >= 1000).length;

  const labels = sub30 > 0
    ? ['Sub-30M (<30M)', 'Mid-Market (30M-100M)', 'Upper-Mid (100M-500M)', 'Large Cap (500M-1Bi)', 'Mega Cases (> 1Bi)']
    : ['Mid-Market (30M-100M)', 'Upper-Mid (100M-500M)', 'Large Cap (500M-1Bi)', 'Mega Cases (> 1Bi)'];
  const dataArr = sub30 > 0 ? [sub30, mid, upper, large, mega] : [mid, upper, large, mega];
  const bgArr = sub30 > 0 ? ['#E2E8F0', '#C8CEB0', '#A5AC82', '#38686A', '#063630'] : ['#C8CEB0', '#A5AC82', '#38686A', '#063630'];

  createManagedChart('chartPorteCount', {
    type: 'bar',
    data: {
      labels,
      datasets: [{ label: 'Nº de Casos', data: dataArr, backgroundColor: bgArr, borderRadius: 6 }]
    },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }
  });

  const top12 = [...deals].sort((a, b) => (b.passivo_mm || 0) - (a.passivo_mm || 0)).slice(0, 12);
  createManagedChart('chartTopDeals', {
    type: 'bar',
    data: {
      labels: top12.map(d => d.empresa.length > 26 ? d.empresa.substring(0, 26) + '...' : d.empresa),
      datasets: [{ label: 'Passivo (R$ MM)', data: top12.map(d => d.passivo_mm), backgroundColor: '#063630', borderRadius: 4 }]
    },
    options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }
  });
}

function initMonthlySafraChart(deals) {
  if (typeof Chart === 'undefined') return;
  const monthBuckets = {};
  deals.forEach(d => {
    const ym = normalizeIsoDateStr(d.data_evento, '2026-10-01').slice(0, 7);
    if (!monthBuckets[ym]) monthBuckets[ym] = { count: 0, passivoBi: 0 };
    monthBuckets[ym].count += 1;
    monthBuckets[ym].passivoBi += Number(d.passivo_mm || 0) / 1000.0;
  });
  const sortedMonths = Object.keys(monthBuckets).sort();
  const labels = sortedMonths.map(ym => {
    const [y, m] = ym.split('-');
    return `${m}/${y}`;
  });
  const counts = sortedMonths.map(ym => monthBuckets[ym].count);
  const vols = sortedMonths.map(ym => Number(monthBuckets[ym].passivoBi.toFixed(2)));
  createManagedChart('chartMonthlySafra', {
    type: 'bar',
    data: {
      labels,
      datasets: [
        { label: 'Nº de Casos na Safra', data: counts, backgroundColor: '#063630', borderRadius: 5, yAxisID: 'y' },
        { label: 'Passivo Acumulado (R$ Bi)', data: vols, type: 'line', borderColor: '#D97706', backgroundColor: 'rgba(217,119,6,0.15)', borderWidth: 2.5, tension: 0.3, yAxisID: 'y1' }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        y: { type: 'linear', position: 'left', title: { display: true, text: 'Nº de Casos' } },
        y1: { type: 'linear', position: 'right', grid: { drawOnChartArea: false }, title: { display: true, text: 'Passivo (R$ Bi)' } }
      }
    }
  });
}

function drillDownSector(sectorName) {
  activeEntityFilter = null;
  currentUf = '';
  currentPorte = '';
  currentProcessType = '';
  searchTerm = '';
  currentSetor = sectorName;
  syncFilterDomControlsFromState();
  renderActiveEntityFilterBar();
  switchMainSection('operacao');
  showToast(`Filtrando casos do setor: ${sectorName}`);
}

// ==========================================================================
// 9. Sections: UPIs, Bancômetro & Prazos
// ==========================================================================
function setUpiSortMode(mode) {
  upiSortMode = mode;
  renderSectionContent();
}

function renderUpisSection(deals, container) {
  if (deals.length === 0) {
    container.innerHTML = `<div style="text-align:center; padding: 48px; color: var(--text-muted);">Nenhum ativo/UPI encontrado para os filtros selecionados.</div>`;
    return;
  }

  const sortedUpis = [...deals].sort((a, b) => {
    const valA = a.model_params?.upi_valuation_estimado_mm || Math.round(Number(a.passivo_mm || 100) * 0.35);
    const valB = b.model_params?.upi_valuation_estimado_mm || Math.round(Number(b.passivo_mm || 100) * 0.35);
    if (upiSortMode === 'passivo_desc') return (b.passivo_mm || 0) - (a.passivo_mm || 0);
    if (upiSortMode === 'score_desc') return (b.score || 0) - (a.score || 0);
    return valB - valA;
  });

  const totalUpiValuation = sortedUpis.reduce((s, d) => s + (d.model_params?.upi_valuation_estimado_mm || Math.round(Number(d.passivo_mm || 100) * 0.35)), 0);

  let html = `
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; background:var(--bg-subtle); border:1px solid var(--border-light); border-radius:8px; padding:10px 14px; margin-bottom:14px;">
      <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
        <span style="font-family:var(--font-mono); font-size:10px; font-weight:800; color:var(--text-muted); text-transform:uppercase;">Ordenar Catálogo UPI:</span>
        <button class="phase-chip ${upiSortMode === 'valuation_desc' ? 'active' : ''}" onclick="setUpiSortMode('valuation_desc')">Maior Valuation UPI</button>
        <button class="phase-chip ${upiSortMode === 'passivo_desc' ? 'active' : ''}" onclick="setUpiSortMode('passivo_desc')">Maior Passivo do Grupo</button>
        <button class="phase-chip ${upiSortMode === 'score_desc' ? 'active' : ''}" onclick="setUpiSortMode('score_desc')">Maior Score Forense</button>
      </div>
      <span class="status-badge badge-upi">VALUATION AGREGADO DE UPIs: R$ ${formatKpiScale(totalUpiValuation)}</span>
    </div>
    <div class="cards-grid">
  `;
  sortedUpis.forEach(item => {
    const passivoStr = formatNumberBR(item.passivo_mm);
    const upiValNum = item.model_params?.upi_valuation_estimado_mm || Math.round(Number(item.passivo_mm || 100) * 0.35);
    const upiValStr = formatNumberBR(upiValNum);
    const b = getBadgeVisual(item);
    const parsed = parseThesisRegex(item.tese);
    const cm = computeDynamicCalendarMeta(item);
    const artLei = item.subtipo_processo === 'Falência / Liquidação' ? 'Art. 140 & 141, II LRF (Arrecadação / Leilão Livre de Sucessão)' : 'Art. 60 & 141, II LRF (UPI Livre de Sucessão Tributária/Trabalhista)';

    html += `
      <div class="clean-deal-card" tabindex="0" style="border-top-color: #065F46;" onclick="openDossier(${item.id})" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();openDossier(${item.id});}">
        <div>
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; margin-bottom:8px;">
            <div>
              <span class="status-badge badge-upi" style="margin-left:0; margin-bottom:4px;">ATIVO / UPI ELEGÍVEL</span>
              <strong style="font-size:14.5px; color:var(--vk-header-start); display:block;">${escapeHtml(item.empresa)}</strong>
              <span class="td-company-meta">${escapeHtml(item.cidade)}, ${escapeHtml(item.uf)} &bull; ${escapeHtml(item.setor_macro)}</span>
            </div>
            <span class="status-badge ${b.cls}">${escapeHtml(item.subtipo_processo)}</span>
          </div>

          <div style="background:#F0FDF4; border:1px solid #BBF7D0; border-radius:6px; padding:10px 12px; margin:10px 0;">
            <div style="font-family:var(--font-mono); font-size:9.5px; font-weight:700; color:#065F46; text-transform:uppercase; margin-bottom:3px;">Lastro &amp; Ativos Mapeados na Operação</div>
            <div style="font-size:12px; color:#064E3B; font-weight:600; line-height:1.4;">${escapeHtml(item.perfil_passivo)}</div>
            <div style="font-family:var(--font-mono); font-size:10px; color:#047857; margin-top:6px; padding-top:5px; border-top:1px dashed #A7F3D0;">
              ⚖️ ${escapeHtml(artLei)} &bull; Prazo/Edital: ${escapeHtml(cm.data_marco_br)}
            </div>
          </div>

          <p style="font-size:12px; color:var(--text-secondary); line-height:1.45; margin-bottom:10px;">
            <strong style="color:#065F46;">Tese de Mandato:</strong> ${escapeHtml(parsed.mandato)}
          </p>
        </div>

        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; border-top:1px solid var(--border-light); padding-top:10px;">
          <div>
            <span style="font-family:var(--font-mono); font-size:12px; font-weight:800; color:var(--vk-header-start); display:block;">Passivo: R$ ${passivoStr} MM</span>
            <span style="font-family:var(--font-mono); font-size:11px; font-weight:700; color:#065F46; display:block;">Valuation UPI Est.: R$ ${upiValStr} MM</span>
          </div>
          <button class="btn-action">Abrir Tear Sheet</button>
        </div>
      </div>
    `;
  });
  html += `</div>`;
  container.innerHTML = html;
}

function matchesCreditorKeyword(text, kw) {
  const cleanKw = String(kw || '').trim().toLowerCase();
  if (!cleanKw) return false;
  if (cleanKw === 'reit') return RX_REIT_SEC.test(text);
  if (cleanKw === 'vert') return RX_VERT_SEC.test(text);
  if (cleanKw === 'euro') return RX_EURO_SEC.test(text);
  const escaped = cleanKw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rx = new RegExp(`(?:^|[^a-zA-Z0-9À-ÿ])${escaped}(?:$|[^a-zA-Z0-9À-ÿ])`, 'i');
  return rx.test(text);
}

function setStakeholderBankSubFilter(val) {
  stakeholderBankSubFilter = val || 'all';
  renderSectionContent();
}

function renderStakeholdersSection(deals, container) {
  if (currentSubTab === 'eco_bancas' || currentSubTab === 'eco_ajs' || currentSubTab === 'eco_aj' || currentSubTab === 'eco_varas') {
    renderEcossistemaSection(deals, container);
    return;
  }
  renderBancometroSection(deals, container);
}

function renderBancometroSection(deals, container) {
  entityFilterRegistry.clear();
  const catalog = [
    { name: 'Banco do Brasil', group: 'cred_publicos', kw: ['banco do brasil', 'bb'] },
    { name: 'Itaú Unibanco / BBA', group: 'cred_privados', kw: ['itaú', 'itau'] },
    { name: 'Banco Bradesco', group: 'cred_privados', kw: ['bradesco'] },
    { name: 'Banco Santander', group: 'cred_privados', kw: ['santander'] },
    { name: 'Caixa Econômica Federal', group: 'cred_publicos', kw: ['caixa econômica', 'caixa economica', 'caixa', 'cef'] },
    { name: 'Sicredi / Cooperativas', group: 'cred_publicos', kw: ['sicredi', 'sicoob', 'unicred', 'cresol'] },
    { name: 'Banco Daycoval', group: 'cred_privados', kw: ['daycoval'] },
    { name: 'Banco Safra', group: 'cred_privados', kw: ['safra'] },
    { name: 'BTG Pactual', group: 'cred_privados', kw: ['btg'] },
    { name: 'Banco ABC Brasil & Votorantim (BV)', group: 'cred_privados', kw: ['abc brasil', 'banco abc', 'votorantim', 'banco bv'] },
    { name: 'Rabobank & Bancos Internacionais', group: 'cred_privados', kw: ['rabobank', 'citibank', 'citi', 'jpmorgan', 'dll'] },
    { name: 'BNDES / BRDE / BASA / BNB', group: 'cred_publicos', kw: ['bndes', 'brde', 'basa', 'banco da amazônia', 'bnb', 'banco do nordeste'] },
    { name: 'Banrisul', group: 'cred_publicos', kw: ['banrisul'] },
    { name: 'Bancos de Montadoras (John Deere / Scania / Volvo / Cat)', group: 'cred_privados', kw: ['john deere', 'scania', 'volvo', 'caterpillar', 'mercedes', 'cnh'] },
    { name: 'Agentes Fiduciários (Vórtx / Pentágono / Oliveira Trust)', group: 'cred_dcm', kw: ['vórtx', 'vortx', 'pentágono', 'pentagono', 'oliveira trust', 'simplific pavarini', 'planner trustee', 'debenturistas', 'debêntures', 'debentures'] },
    { name: 'Securitizadoras (Opea / Vert / Virgo / Euro / Ignis / CRAs / CRIs)', group: 'cred_dcm', kw: ['opea', 'vert securitizadora', 'virgo', 'reit securitizadora', 'euro securitizadora', 'ignis', 'audax securitizadora', 'true securitizadora', 'bari securitizadora', 'isec', 'securitizadora', 'cra', 'cras', 'cri', 'cris'] },
    { name: 'FIDCs & Fundos Estruturados', group: 'cred_dcm', kw: ['fidc', 'fidcs', 'farallon', 'banco master', 'genial', 'blackpartners'] },
    { name: 'Tradings & Multinacionais do Agro (Cargill / Bunge / COFCO / Syngenta)', group: 'cred_dcm', kw: ['cargill', 'bunge', 'cofco', 'nidera', 'corteva', 'mosaic', 'syngenta', 'adm', 'fiagril', 'input', 'iharga'] }
  ];

  const baseDeals = DEALS_DATA.filter(matchesPassivoCutoff);

  const results = catalog
    .filter(c => {
      if (currentSubTab === 'cred_all') return true;
      if (currentSubTab === 'cred_bancos') {
        if (stakeholderBankSubFilter === 'cred_privados') return c.group === 'cred_privados';
        if (stakeholderBankSubFilter === 'cred_publicos') return c.group === 'cred_publicos';
        return c.group === 'cred_privados' || c.group === 'cred_publicos';
      }
      return c.group === currentSubTab;
    })
    .map((c, catIdx) => {
      let casesCount = 0;
      let participatingPassivo = 0;
      let directMappedCredit = 0;
      const dealIds = new Set();

      baseDeals.forEach(d => {
        const afClean = String(d.agentes_fiduciarios || '').replace(/n\/a\s*\([^)]*\)/gi, '');
        const secClean = String(d.securitizadoras || '').replace(/n\/a\s*\([^)]*\)/gi, '');
        const text = `${d.credores || ''} ${d.perfil_passivo || ''} ${afClean} ${secClean}`.toLowerCase();
        if (c.kw.some(k => matchesCreditorKeyword(text, k))) {
          casesCount += 1;
          participatingPassivo += (d.passivo_mm || 0);
          dealIds.add(String(d.id));
          const credRaw = `${d.credores || ''} ; ${d.tese || ''}`;
          for (const k of c.kw) {
            const cleanK = k.trim();
            const rx = new RegExp(`(?:^|[^a-zA-Z0-9À-ÿ])(${cleanK.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})(?:$|[^a-zA-Z0-9À-ÿ])`, 'i');
            const mIdx = rx.exec(credRaw);
            if (mIdx) {
              const clause = credRaw.substring(mIdx.index, mIdx.index + 75).split(/[;/)]/)[0];
              const m = clause.match(/R\$\s*([\d.,]+)\s*(Bi|Bilh[oõ]es|B|MM|Milh[oõ]es|M)\b/i);
              if (m) {
                const rawNumStr = m[1].includes(',')
                  ? m[1].replace(/\./g, '').replace(',', '.')
                  : m[1];
                const val = parseFloat(rawNumStr);
                const unit = String(m[2] || 'M').toLowerCase();
                if (!isNaN(val) && val > 0) {
                  const mult = unit.startsWith('b') ? 1000 : 1;
                  directMappedCredit += val * mult;
                  break;
                }
              }
            }
          }
        }
      });

      const regKey = `banco_${catIdx}`;
      entityFilterRegistry.set(regKey, {
        category: 'Bancômetro',
        label: c.name,
        dealIds
      });

      return { ...c, regKey, dealIds, casesCount, participatingPassivo, directMappedCredit: Math.round(directMappedCredit) };
    })
    .filter(c => c.casesCount > 0)
    .sort((a, b) => b.casesCount - a.casesCount || b.participatingPassivo - a.participatingPassivo);

  const maxCases = results.length > 0 ? Math.max(...results.map(r => r.casesCount)) : 1;

  let html = '';
  if (currentSubTab === 'cred_bancos') {
    html += `
      <div class="inline-subfilter-bar">
        <span style="font-family:var(--font-mono); font-size:10.5px; font-weight:800; color:var(--text-muted); text-transform:uppercase;">Segmento Bancário:</span>
        <button type="button" class="phase-chip ${stakeholderBankSubFilter === 'all' ? 'active' : ''}" aria-pressed="${stakeholderBankSubFilter === 'all' ? 'true' : 'false'}" onclick="setStakeholderBankSubFilter('all')">Todos os Bancos</button>
        <button type="button" class="phase-chip ${stakeholderBankSubFilter === 'cred_privados' ? 'active' : ''}" aria-pressed="${stakeholderBankSubFilter === 'cred_privados' ? 'true' : 'false'}" onclick="setStakeholderBankSubFilter('cred_privados')">Bancos Privados &amp; Montadoras</button>
        <button type="button" class="phase-chip ${stakeholderBankSubFilter === 'cred_publicos' ? 'active' : ''}" aria-pressed="${stakeholderBankSubFilter === 'cred_publicos' ? 'true' : 'false'}" onclick="setStakeholderBankSubFilter('cred_publicos')">Bancos Públicos &amp; Cooperativas</button>
      </div>
    `;
  }

  html += `<div class="creditor-grid">`;
  results.forEach(r => {
    const pct = Math.min(Math.round((r.casesCount / maxCases) * 100), 100);
    const directBadge = r.directMappedCredit > 0
      ? `<span class="status-badge badge-upi" style="margin-left:0;">Crédito Nominal Desagregado: R$ ${formatNumberBR(r.directMappedCredit)} MM</span>`
      : `<span style="font-size:10.5px; color:var(--text-muted); font-family:var(--font-mono);">Exposição em Sindicato / Lista Geral</span>`;

    html += `
      <div class="creditor-card" tabindex="0" onclick="activateEntityFilterFromCard('${r.regKey}')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();activateEntityFilterFromCard('${r.regKey}');}" title="Clique para listar todos os ${r.casesCount} processos de ${escapeHtml(r.name)}">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
          <div>
            <strong style="font-size:14px; color:var(--vk-header-start); display:block;">${escapeHtml(r.name)}</strong>
            <span style="font-family:var(--font-mono); font-size:11px; color:var(--vk-teal); font-weight:700;">${r.casesCount} processos ativos no recorte</span>
          </div>
          <span class="btn-action" style="padding:3px 8px;">Ver Casos</span>
        </div>
        <div class="creditor-bar-bg">
          <div class="creditor-bar-fill" style="width:${pct}%;"></div>
        </div>
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-top:6px;">
          ${directBadge}
          <span style="font-family:var(--font-mono); font-size:11px; color:var(--text-secondary);">Passivo dos Casos: <strong>R$ ${formatKpiScale(r.participatingPassivo)}</strong></span>
        </div>
      </div>
    `;
  });
  html += `</div>`;

  // In cred_dcm, also render individual Fiduciary Agents & Securitizadoras ranking below institutional macro-groups
  if (currentSubTab === 'cred_dcm' && typeof ECO_FIDUCIARIOS_MATCHERS !== 'undefined') {
    const fidGroups = {};
    baseDeals.forEach(d => {
      const rawFiduciaryCorpus = [d.agentes_fiduciarios || '', d.securitizadoras || '', d.credores || '', d.perfil_passivo || '', d.tese || ''].join(' ');
      const normFiduciaryCorpus = normalizeTextNoAccents(rawFiduciaryCorpus);
      const dynRec = computeDynamicRecovery(d);
      ECO_FIDUCIARIOS_MATCHERS.forEach(m => {
        if (m.test(rawFiduciaryCorpus, normFiduciaryCorpus)) {
          if (!fidGroups[m.name]) fidGroups[m.name] = { name: m.name, count: 0, passivo: 0, deals: [], dealIds: new Set(), recupSum: 0 };
          const idStr = String(d.id);
          if (!fidGroups[m.name].dealIds.has(idStr)) {
            fidGroups[m.name].dealIds.add(idStr);
            fidGroups[m.name].count += 1;
            fidGroups[m.name].passivo += (d.passivo_mm || 0);
            fidGroups[m.name].deals.push(d);
            fidGroups[m.name].recupSum += dynRec.recupPct;
          }
        }
      });
    });
    const fidSorted = Object.values(fidGroups).sort((a, b) => b.count - a.count || b.passivo - a.passivo);
    if (fidSorted.length > 0) {
      html += `
        <div style="margin-top:24px; margin-bottom:12px; padding-top:16px; border-top:1px solid var(--border-light); display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
          <div>
            <strong style="font-size:13.5px; color:var(--vk-header-start);">Ranking Individual — Agentes Fiduciários &amp; Securitizadoras (DCM)</strong>
            <div style="font-size:11.5px; color:var(--text-secondary);">Exposição individual por DTVM e companhia securitizadora em emissões de debêntures, CRAs e CRIs</div>
          </div>
          <span class="status-badge badge-pre">${fidSorted.length} Casas Fiduciárias / Securitizadoras</span>
        </div>
        <div class="eco-cards-grid">
      `;
      fidSorted.forEach((g, idx) => {
        const avgRec = Math.round(g.recupSum / g.count);
        const avgHaircut = 100 - avgRec;
        const regKey = `eco_dcm_fid_${idx}`;
        entityFilterRegistry.set(regKey, {
          label: g.name,
          category: 'Ecossistema • Agente Fiduciário / Securitizadora',
          dealIds: new Set(g.dealIds)
        });
        html += `
          <div class="eco-player-card" style="cursor:pointer;" onclick="activateEntityFilterFromCard('${regKey}')">
            <div>
              <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; margin-bottom:8px;">
                <div>
                  <span style="font-family:var(--font-mono); font-size:10.5px; font-weight:800; color:var(--vk-teal);">#${idx + 1} DCM PLAYER</span>
                  <strong style="font-size:14px; color:var(--vk-header-start); display:block;">${escapeHtml(g.name)}</strong>
                </div>
                <span class="status-badge badge-upi">${g.count} ${g.count === 1 ? 'caso' : 'casos'}</span>
              </div>
              <div style="display:flex; justify-content:space-between; font-family:var(--font-mono); font-size:11.5px; color:var(--text-secondary); background:var(--bg-subtle); padding:8px 10px; border-radius:6px; margin-bottom:10px;">
                <span>Passivo: <strong>R$ ${formatKpiScale(g.passivo)}</strong></span>
                <span>Recup: <strong style="color:#065F46;">${avgRec}%</strong> | Haircut: <strong>${avgHaircut}%</strong></span>
              </div>
              <div style="font-size:11.5px; color:var(--text-secondary); margin-bottom:12px;">
                <strong>Casos:</strong> ${g.deals.slice(0, 4).map(x => escapeHtml(x.empresa)).join(' • ')}${g.deals.length > 4 ? ` (+${g.deals.length - 4})` : ''}
              </div>
            </div>
            <button type="button" class="btn-action" style="width:100%;" onclick="event.stopPropagation(); activateEntityFilterFromCard('${regKey}')">
              Filtrar Carteira deste Player (${g.count})
            </button>
          </div>
        `;
      });
      html += `</div>`;
    }
  }

  container.innerHTML = html;
}

function filterByCreditor(keyword) {
  const kwClean = String(keyword || '').trim();
  const matchedIds = new Set();
  DEALS_DATA.forEach(d => {
    const afClean = String(d.agentes_fiduciarios || '').replace(/n\/a\s*\([^)]*\)/gi, '');
    const secClean = String(d.securitizadoras || '').replace(/n\/a\s*\([^)]*\)/gi, '');
    const text = `${d.credores || ''} ${d.perfil_passivo || ''} ${afClean} ${secClean} ${d.tese || ''}`.toLowerCase();
    if (matchesCreditorKeyword(text, kwClean)) {
      matchedIds.add(String(d.id));
    }
  });
  if (matchedIds.size > 0) {
    activateEntityFilter('Credor', kwClean, matchedIds);
    return;
  }
  activeEntityFilter = null;
  currentSetor = '';
  currentUf = '';
  currentPorte = '';
  currentProcessType = '';
  searchTerm = kwClean.toLowerCase();
  syncFilterDomControlsFromState();
  renderActiveEntityFilterBar();
  switchMainSection('operacao');
  showToast(`Exibindo carteira de processos com exposição a: "${kwClean.toUpperCase()}"`);
}

// ==========================================================================
// 10. Section: Redesign do Mapa Geográfico (Oceano Azul #090d16 + GeoJSON Brasil)
// ==========================================================================
function setMapRegionFilter(reg) {
  currentMapRegionFilter = reg || 'all';
  if (currentMapRegionFilter !== 'all' && currentUf) {
    const ufReg = UF_TO_REGION[currentUf] || '';
    const matchesReg = currentMapRegionFilter === 'NorteNordeste'
      ? (ufReg === 'Norte' || ufReg === 'Nordeste')
      : ufReg === currentMapRegionFilter;
    if (!matchesReg) {
      currentUf = '';
      const sel = document.getElementById('selectUf');
      if (sel) sel.value = '';
    }
  }
  renderSectionContent();
}

function renderMapaSection(deals, container) {
  const ufStats = {};
  deals.forEach(d => {
    const u = d.uf || 'SP';
    if (!ufStats[u]) ufStats[u] = { count: 0, volume: 0 };
    ufStats[u].count += 1;
    ufStats[u].volume += (d.passivo_mm || 0);
  });
  const sortedUfs = Object.entries(ufStats).sort((a, b) => b[1].volume - a[1].volume);

  const regionBarHtml = `
    <div class="inline-subfilter-bar">
      <span style="font-family:var(--font-mono); font-size:10.5px; font-weight:800; color:var(--text-muted); text-transform:uppercase;">Recorte Macro-Regional:</span>
      <button type="button" class="phase-chip ${currentMapRegionFilter === 'all' ? 'active' : ''}" aria-pressed="${currentMapRegionFilter === 'all' ? 'true' : 'false'}" onclick="setMapRegionFilter('all')">Brasil (27 UFs)</button>
      <button type="button" class="phase-chip ${currentMapRegionFilter === 'Sudeste' ? 'active' : ''}" aria-pressed="${currentMapRegionFilter === 'Sudeste' ? 'true' : 'false'}" onclick="setMapRegionFilter('Sudeste')">Sudeste (SP/RJ/MG/ES)</button>
      <button type="button" class="phase-chip ${currentMapRegionFilter === 'Sul' ? 'active' : ''}" aria-pressed="${currentMapRegionFilter === 'Sul' ? 'true' : 'false'}" onclick="setMapRegionFilter('Sul')">Sul (PR/RS/SC)</button>
      <button type="button" class="phase-chip ${currentMapRegionFilter === 'Centro-Oeste' ? 'active' : ''}" aria-pressed="${currentMapRegionFilter === 'Centro-Oeste' ? 'true' : 'false'}" onclick="setMapRegionFilter('Centro-Oeste')">Centro-Oeste (MT/GO/MS/DF)</button>
      <button type="button" class="phase-chip ${currentMapRegionFilter === 'NorteNordeste' ? 'active' : ''}" aria-pressed="${currentMapRegionFilter === 'NorteNordeste' ? 'true' : 'false'}" onclick="setMapRegionFilter('NorteNordeste')">Norte &amp; Nordeste (Matopiba)</button>
    </div>
  `;

  let sidebarHtml = `
    <div class="uf-rank-item ${currentUf === '' ? 'active' : ''}" role="button" tabindex="0" aria-pressed="${currentUf === '' ? 'true' : 'false'}" onclick="filterMapByUf('')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();filterMapByUf('');}">
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <strong style="color:var(--vk-header-start); font-size:12.5px;">BRASIL (Todas as UFs)</strong>
        <span style="font-family:var(--font-mono); font-size:11px; font-weight:700; color:var(--vk-teal);">${deals.length} casos</span>
      </div>
    </div>
  `;
  sortedUfs.forEach(([uf, st]) => {
    const safeUf = escapeHtml(uf);
    const isUfActive = currentUf === uf;
    sidebarHtml += `
      <div class="uf-rank-item ${isUfActive ? 'active' : ''}" data-uf="${safeUf}" role="button" tabindex="0" aria-pressed="${isUfActive ? 'true' : 'false'}" onclick="filterMapByUf(this.getAttribute('data-uf'))" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();filterMapByUf(this.getAttribute('data-uf'));}">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <span style="font-family:var(--font-mono); font-weight:800; color:var(--vk-header-start); font-size:13px;">${safeUf}</span>
          <span style="font-size:11.5px; color:var(--text-secondary);">${st.count} casos</span>
          <span style="font-family:var(--font-mono); font-weight:700; font-size:12px; color:var(--vk-header-start);">R$ ${formatKpiScale(st.volume)}</span>
        </div>
      </div>
    `;
  });

  container.innerHTML = regionBarHtml + `
    <div class="geo-layout">
      <div class="uf-ranking-list">
        <div style="font-family:var(--font-mono); font-size:10.5px; font-weight:700; color:var(--text-muted); text-transform:uppercase; margin-bottom:10px;">
          Concentração por Estado (UF)
        </div>
        ${sidebarHtml}
      </div>
      <div class="map-wrapper-relative">
        <div id="map"></div>
        <div class="map-floating-legend" aria-label="Legenda do Mapa">
          <div class="legend-section-title">1. Fase Processual (Cores dos Pins)</div>
          <div class="legend-item"><span class="legend-dot" style="background:#D97706;"></span> Recuperação Judicial (PRJ)</div>
          <div class="legend-item"><span class="legend-dot" style="background:#38BDF8;"></span> Recuperação Extrajudicial (PRE)</div>
          <div class="legend-item"><span class="legend-dot" style="background:#F43F5E;"></span> Cautelar / Art. 20-B</div>
          <div class="legend-item"><span class="legend-dot" style="background:#94A3B8;"></span> Falência / Liquidação (Cl. 110)</div>
          <div class="legend-item"><span class="legend-dot" style="background:#A855F7;"></span> Distress Precursor (Tier 0)</div>

          <div class="legend-section-title" style="margin-top:8px;">2. Raio Proporcional ao Passivo</div>
          <div class="legend-radius-row">
            <div style="display:flex; align-items:center; gap:4px; font-family:var(--font-mono); font-size:9.5px;">
              <span class="legend-circle-sample" style="width:10px; height:10px;"></span> &lt; 100M
            </div>
            <div style="display:flex; align-items:center; gap:4px; font-family:var(--font-mono); font-size:9.5px;">
              <span class="legend-circle-sample" style="width:15px; height:15px;"></span> 100M–1Bi
            </div>
            <div style="display:flex; align-items:center; gap:4px; font-family:var(--font-mono); font-size:9.5px;">
              <span class="legend-circle-sample" style="width:22px; height:22px;"></span> &gt; R$ 1 Bi
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  scheduleChartInit(() => initGeoJsonBrazilMap(deals), 50);
}

function filterMapByUf(uf) {
  currentUf = uf;
  const sel = document.getElementById('selectUf');
  if (sel) sel.value = uf;
  renderSectionContent();
  syncUrlHash(true);
}

function initGeoJsonBrazilMap(deals) {
  if (typeof L === 'undefined') return;
  const mapEl = document.getElementById('map');
  if (!mapEl) return;

  mapEl.style.background = '#090d16';

  if (leafletMapInstance) {
    try { leafletMapInstance.remove(); } catch(e) {}
    leafletMapInstance = null;
  }

  leafletMapInstance = L.map('map', {
    center: [-14.8, -52.0],
    zoom: 4.3,
    zoomSnap: 0.25,
    minZoom: 3.5,
    maxZoom: 12,
    attributionControl: true
  });

  leafletGeoJsonLayer = L.geoJSON(BRAZIL_UFS_GEOJSON, {
    style: function(feature) {
      const isSelected = currentUf && feature.properties.uf === currentUf;
      return {
        fillColor: isSelected ? '#134e4a' : '#111827',
        fillOpacity: 1,
        color: isSelected ? '#A5AC82' : '#1e293b',
        weight: isSelected ? 2.2 : 1.4,
        opacity: 1
      };
    },
    onEachFeature: function(feature, layer) {
      layer.on({
        mouseover: function(e) {
          const l = e.target;
          if (currentUf !== feature.properties.uf) {
            l.setStyle({ fillColor: '#1f2937', color: '#38686A', weight: 2 });
          }
        },
        mouseout: function(e) {
          leafletGeoJsonLayer.resetStyle(e.target);
        },
        click: function() {
          const clickedUf = feature.properties.uf;
          filterMapByUf(currentUf === clickedUf ? '' : clickedUf);
        }
      });
    }
  }).addTo(leafletMapInstance);

  leafletCapitalsLayer = L.layerGroup().addTo(leafletMapInstance);
  BRAZIL_UFS_GEOJSON.features.forEach(feat => {
    const p = feat.properties;
    const icon = L.divIcon({
      className: 'uf-capital-label',
      html: `<div class="uf-capital-tag" style="background:rgba(15,23,42,0.85); color:#E2E8F0; border:1px solid #334155;"><span>${p.uf}</span><span class="cap-name" style="color:#94A3B8;">&bull; ${p.capital}</span></div>`,
      iconSize: [70, 16],
      iconAnchor: [35, 8]
    });
    L.marker([p.lat, p.lng], { icon, interactive: false }).addTo(leafletCapitalsLayer);
  });

  leafletMarkersLayer = L.layerGroup().addTo(leafletMapInstance);
  const bounds = [];

  const coordGroups = {};
  deals.forEach(d => {
    if (d.coordenadas && Array.isArray(d.coordenadas) && d.coordenadas.length === 2) {
      const k = `${d.coordenadas[0].toFixed(2)},${d.coordenadas[1].toFixed(2)}`;
      if (!coordGroups[k]) coordGroups[k] = [];
      coordGroups[k].push(d);
    }
  });

  const GOLDEN_ANGLE = 2.399963229728653;

  Object.keys(coordGroups).forEach(k => {
    const group = coordGroups[k];
    const baseLat = group[0].coordenadas[0];
    const baseLng = group[0].coordenadas[1];

    group.forEach((item, idx) => {
      let lat = baseLat;
      let lng = baseLng;
      if (group.length > 1 && idx > 0) {
        const theta = idx * GOLDEN_ANGLE;
        const r = 0.085 * Math.sqrt(idx);
        lat = baseLat + r * Math.sin(theta);
        lng = baseLng + r * Math.cos(theta);
      }

      let fillColor = '#D97706';
      if (item.subtipo_processo === 'Falência / Liquidação') fillColor = '#94A3B8';
      else if (item.tipo_processo === 'Cautelar / Pré-RJ') fillColor = '#F43F5E';
      else if (item.tipo_processo === 'PRE') fillColor = '#38BDF8';
      else if (item.tipo_processo === 'Tier 0') fillColor = '#A855F7';

      const passivoNum = item.passivo_mm || 0;
      const radiusPx = passivoNum >= 1000 ? 11 : (passivoNum >= 100 ? 8 : 5.5);

      const marker = L.circleMarker([lat, lng], {
        radius: radiusPx,
        fillColor,
        color: '#090d16',
        weight: 1.5,
        opacity: 0.95,
        fillOpacity: 0.65
      });

      marker.bindPopup(`
        <div style="font-family:var(--font-sans); min-width:205px; color:#0F172A;">
          <strong style="font-size:13px; color:#063630; display:block;">${escapeHtml(item.empresa)}</strong>
          <div style="font-size:11px; color:#64748B; margin-bottom:6px;">${escapeHtml(item.cidade)}, ${escapeHtml(item.uf)} &bull; ${escapeHtml(item.subtipo_processo)}</div>
          <div style="font-family:var(--font-mono); font-size:12px; font-weight:700; color:#063630; margin-bottom:8px;">Passivo: ${formatPassivoBR(passivoNum)}</div>
          <button onclick="openDossier(${item.id})" style="background:#063630; color:#E6E9DC; border:none; border-radius:4px; padding:6px 10px; font-size:11px; font-weight:700; cursor:pointer; width:100%;">Abrir Tear Sheet</button>
        </div>
      `);

      leafletMarkersLayer.addLayer(marker);
      bounds.push([lat, lng]);
    });
  });

  Object.keys(coordGroups).forEach(k => {
    const group = coordGroups[k];
    if (group.length >= 3) {
      const baseLat = group[0].coordenadas[0];
      const baseLng = group[0].coordenadas[1];
      const hubIcon = L.divIcon({
        className: 'uf-capital-label',
        html: `<div style="background:#063630; color:#E6E9DC; border:1px solid #A5AC82; border-radius:999px; padding:1px 6px; font-family:var(--font-mono); font-size:9.5px; font-weight:800; box-shadow:0 2px 6px rgba(0,0,0,0.45);">${group.length}</div>`,
        iconSize: [24, 16],
        iconAnchor: [12, 8]
      });
      L.marker([baseLat, baseLng], { icon: hubIcon, interactive: false }).addTo(leafletMarkersLayer);
    }
  });

  if ((currentUf !== '' || currentMapRegionFilter !== 'all') && bounds.length > 0) {
    leafletMapInstance.fitBounds(bounds, { padding: [45, 45], maxZoom: 6.5 });
  }

  if (typeof window !== 'undefined' && !window._vkMapResizeBound) {
    window._vkMapResizeBound = true;
    window.addEventListener('resize', () => {
      if (leafletMapInstance && ((currentMainSection === 'mercado' && currentSubTab === 'geo_all') || currentMainSection === 'mapa')) {
        try { leafletMapInstance.invalidateSize(); } catch (e) {}
      }
    });
  }
}

// ==========================================================================
// 11. Nova Aba: Notícias & Fatos Relevantes (Feed Híbrido Mercado + Pipeline + Multi-Stream RSS de Waivers/AGDs)
// ==========================================================================
const MIN_NEWS_RECENCY_TIMESTAMP = new Date(2026, 0, 1, 0, 0, 0).getTime(); // Bloqueia matérias antigas (< 2026, ex: 2024/2025)

function safeExternalUrl(raw, fallback = '') {
  if (!raw || typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
  } catch (e) {}
  return fallback;
}

function buildNewsItemUrl(item) {
  const directUrl = safeExternalUrl(item && item.url);
  if (directUrl && !isGoogleNewsUrl(directUrl)) return directUrl;

  // Se o item veio do Sheet/RSS ao vivo com link do Google News, tenta recuperar a URL direta já decodificada em live-news.json
  const titleKey = item && item.titulo ? normalizeTextNoAccents(item.titulo).slice(0, 62) : '';
  if (titleKey && Array.isArray(baseStaticNewsItems) && baseStaticNewsItems.length > 0) {
    const resolvedMatch = baseStaticNewsItems.find(
      b => b && b.titulo && b.url && !isGoogleNewsUrl(b.url) && normalizeTextNoAccents(b.titulo).slice(0, 62) === titleKey
    );
    if (resolvedMatch) {
      const mUrl = safeExternalUrl(resolvedMatch.url);
      if (mUrl) return mUrl;
    }
  }

  const deal = item && item.deal_id ? DEALS_DATA.find(d => Number(d.id) === Number(item.deal_id)) : null;
  const dealUrl = safeExternalUrl(deal && deal.url_noticia);
  if (dealUrl && !isGoogleNewsUrl(dealUrl)) return dealUrl;

  // Caso exista notícia curada em live-news.json para o mesmo deal_id com URL direta
  if (deal && Array.isArray(baseStaticNewsItems) && baseStaticNewsItems.length > 0) {
    const byDealNews = baseStaticNewsItems.find(
      b => b && Number(b.deal_id) === Number(deal.id) && b.url && !isGoogleNewsUrl(b.url)
    );
    if (byDealNews) {
      const dNewsUrl = safeExternalUrl(byDealNews.url);
      if (dNewsUrl) return dNewsUrl;
    }
  }

  // Fallback para o portal da fonte original (atributo <source url="..."> do RSS) antes de cair no Google News
  const srcPortalUrl = safeExternalUrl(item && item.source_url);
  if (srcPortalUrl && !isGoogleNewsUrl(srcPortalUrl)) return srcPortalUrl;

  // Para fatos sintéticos do pipeline sem matéria indexada na imprensa, direciona ao portal oficial do Tribunal/CVM
  if (deal && typeof resolveTribunalCvmUrl === 'function') {
    const tribFallback = safeExternalUrl(resolveTribunalCvmUrl(deal));
    if (tribFallback && !isGoogleNewsUrl(tribFallback)) return tribFallback;
  }

  if (directUrl) return directUrl;
  const queryTerms = item && item.empresa_nome
    ? `${item.empresa_nome.split('(')[0].trim()} ${item.categoria || 'recuperação judicial'}`
    : `${item ? item.titulo : 'recuperação judicial'}`;
  return `https://www.google.com/search?q=${encodeURIComponent(queryTerms)}`;
}

function normalizeTextNoAccents(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function parseNewsTimestamp(dataHoraStr) {
  if (!dataHoraStr) return 0;
  const s = String(dataHoraStr).trim();
  // Format: DD/MM/YYYY HH:MM or DD/MM/YYYY
  const m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2}))?/);
  if (m) {
    const day = parseInt(m[1], 10);
    const month = parseInt(m[2], 10) - 1;
    const year = parseInt(m[3], 10);
    const hour = m[4] ? parseInt(m[4], 10) : 12;
    const min = m[5] ? parseInt(m[5], 10) : 0;
    return new Date(year, month, day, hour, min).getTime();
  }
  const parsed = Date.parse(s);
  return isNaN(parsed) ? 0 : parsed;
}

function formatRssPubDateBR(pubDateRaw) {
  let rawStr = pubDateRaw ? String(pubDateRaw).trim() : '';
  // rss2json returns UTC timestamps as "YYYY-MM-DD HH:MM:SS" without "Z", which JS would otherwise parse as local time
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/.test(rawStr)) {
    rawStr = rawStr.replace(' ', 'T') + 'Z';
  }
  const dt = rawStr ? new Date(rawStr) : new Date();
  if (!isNaN(dt.getTime())) {
    try {
      const parts = new Intl.DateTimeFormat('pt-BR', {
        timeZone: 'America/Sao_Paulo',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      }).formatToParts(dt);
      const map = {};
      parts.forEach(p => { map[p.type] = p.value; });
      if (map.day && map.month && map.year) {
        const hh = map.hour === '24' ? '00' : (map.hour || '10');
        return `${map.day}/${map.month}/${map.year} ${hh}:${map.minute || '00'}`;
      }
    } catch (e) {}
    // Fallback determinístico em UTC-3 (America/Sao_Paulo)
    const brt = new Date(dt.getTime() - 3 * 3600 * 1000);
    const d = String(brt.getUTCDate()).padStart(2, '0');
    const m = String(brt.getUTCMonth() + 1).padStart(2, '0');
    const y = brt.getUTCFullYear();
    const hh = String(brt.getUTCHours()).padStart(2, '0');
    const mm = String(brt.getUTCMinutes()).padStart(2, '0');
    return `${d}/${m}/${y} ${hh}:${mm}`;
  }
  return formatDateBR(String(pubDateRaw).slice(0, 10));
}

function normalizeNewsSourceLabel(rawSource, blobNorm) {
  const s = normalizeTextNoAccents(rawSource);
  if (s.includes('valor') || s.includes('globo')) return 'Valor Econômico';
  if (s.includes('pipeline')) return 'Pipeline';
  if (s.includes('brazil journal') || s.includes('forbes') || s.includes('exame') || s.includes('neofeed')) return 'Brazil Journal';
  if (s.includes('fitch') || s.includes('moody') || s.includes('s&p') || s.includes('cvm') || s.includes('rad.cvm') || s.includes('infomoney') || s.includes('seu dinheiro')) return 'CVM / Fatos Relevantes';
  if (s.includes('vortx') || s.includes('pentagono') || s.includes('oliveira trust') || s.includes('opea') || s.includes('virgo') || s.includes('fiduciario') || RX_VERT_SEC.test(rawSource) || RX_REIT_SEC.test(rawSource) || RX_EURO_SEC.test(rawSource)) return 'Agentes Fiduciários';
  if (s.includes('jota') || s.includes('conjur') || s.includes('migalhas') || s.includes('folha') || s.includes('uol') || s.includes('tribunal') || s.includes('tj')) return 'Jota / Tribunais';
  if (blobNorm.includes('fitch') || blobNorm.includes('cvm') || blobNorm.includes('fato relevante')) return 'CVM / Fatos Relevantes';
  if (blobNorm.includes('vortx') || blobNorm.includes('pentagono') || blobNorm.includes('oliveira trust') || blobNorm.includes('agd') || blobNorm.includes('waiver') || RX_VERT_SEC.test(blobNorm) || RX_REIT_SEC.test(blobNorm) || RX_EURO_SEC.test(blobNorm)) return 'Agentes Fiduciários';
  return rawSource || 'Valor Econômico';
}

function classifyRssNewsItem(rawItem, defaultCategory = 'Pedido de RJ') {
  const rawTitleDecoded = decodeHtmlEntities(String(rawItem.title || ''));
  const rawTitle = rawTitleDecoded.replace(/\s+-\s+[^-]+$/, '').trim();
  if (isBlockedEntityToken(rawTitle)) return null;
  const sourceMatch = rawTitleDecoded.match(/-\s+([^-]+)$/);
  const rawSource = decodeHtmlEntities(rawItem.source || (sourceMatch ? sourceMatch[1].trim() : (rawItem.author || 'Google News BR')));
  const cleanDesc = decodeHtmlEntities(
    String(rawItem.description || '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
  );
  if (isBlockedEntityToken(cleanDesc)) return null;

  const blobNorm = normalizeTextNoAccents(`${rawTitle} ${cleanDesc} ${rawSource}`);

  let categoria = defaultCategory;
  if (
    blobNorm.includes('fitch') ||
    blobNorm.includes('moody') ||
    blobNorm.includes('s&p') ||
    blobNorm.includes('rebaixamento') ||
    blobNorm.includes('rebaixa') ||
    blobNorm.includes('downgrade') ||
    blobNorm.includes('rd(bra)') ||
    blobNorm.includes('ccc(bra)') ||
    blobNorm.includes('observacao negativa') ||
    (blobNorm.includes('rating') && (blobNorm.includes('corte') || blobNorm.includes('corta') || blobNorm.includes('debenture') || blobNorm.includes('cra') || blobNorm.includes('default')))
  ) {
    categoria = 'Downgrade Rating';
  } else if (
    blobNorm.includes('waiver') ||
    blobNorm.includes('covenant') ||
    blobNorm.includes('agd') ||
    blobNorm.includes('assembleia de debenturistas') ||
    blobNorm.includes('debenturista') ||
    blobNorm.includes('debenture') ||
    blobNorm.includes('vencimento antecipado') ||
    blobNorm.includes('standstill') ||
    blobNorm.includes('reperfilamento') ||
    blobNorm.includes('repactuacao') ||
    blobNorm.includes('recuperacao extrajudicial') ||
    blobNorm.includes('plano extrajudicial') ||
    blobNorm.includes('securitizadora') ||
    blobNorm.includes('agente fiduciario') ||
    blobNorm.includes('vortx') ||
    blobNorm.includes('pentagono') ||
    blobNorm.includes('oliveira trust') ||
    blobNorm.includes('opea') ||
    blobNorm.includes('virgo') ||
    RX_VERT_SEC.test(blobNorm) ||
    RX_REIT_SEC.test(blobNorm) ||
    RX_EURO_SEC.test(blobNorm) ||
    blobNorm.includes('cra ') ||
    blobNorm.includes('cras ') ||
    blobNorm.includes('cri ') ||
    blobNorm.includes('cris ') ||
    blobNorm.includes('fidc')
  ) {
    categoria = 'Waiver / AGD';
  } else if (
    blobNorm.includes('falencia') ||
    blobNorm.includes('autofalencia') ||
    blobNorm.includes('quebra decretada') ||
    blobNorm.includes('convolacao') ||
    blobNorm.includes('massa falida')
  ) {
    categoria = 'Falência';
  } else if (
    blobNorm.includes('upi') ||
    blobNorm.includes('leilao') ||
    blobNorm.includes('alienacao judicial') ||
    blobNorm.includes('sale & leaseback') ||
    blobNorm.includes('venda de ativos')
  ) {
    categoria = 'Leilão de UPI';
  } else if (
    blobNorm.includes('cautelar') ||
    blobNorm.includes('20-b') ||
    blobNorm.includes('tutela de urgencia') ||
    blobNorm.includes('cejusc')
  ) {
    categoria = 'Cautelar 20-B';
  }

  const matchedDeal = matchDealForNewsText(rawTitle, cleanDesc, '');

  const fonteMapped = normalizeNewsSourceLabel(rawSource, blobNorm);
  const escopo = (categoria === 'Waiver / AGD' || categoria === 'Downgrade Rating' || fonteMapped === 'CVM / Fatos Relevantes' || fonteMapped === 'Agentes Fiduciários')
    ? 'cvm'
    : (matchedDeal ? 'pipeline' : 'mercado');

  const resumoText = (cleanDesc && cleanDesc.length > 35 && normalizeTextNoAccents(cleanDesc) !== normalizeTextNoAccents(rawTitle))
    ? cleanDesc.slice(0, 235)
    : `Monitoramento ao vivo (${rawSource}): atualização sobre ${categoria === 'Waiver / AGD' ? 'negociação de waivers, covenants, AGDs e reestruturação de dívida no mercado de capitais' : (categoria === 'Downgrade Rating' ? 'ação de rating e crédito estruturado' : 'processo concursal e reestruturação de passivos')}.`;

  return {
    data_hora: formatRssPubDateBR(rawItem.pubDate),
    titulo: rawTitle || 'Atualização de Mercado Concursal & Crédito Privado',
    fonte: fonteMapped,
    fonte_original: rawSource,
    setor: matchedDeal ? matchedDeal.setor_macro : 'Mercado & Macro (RJ / Crédito)',
    categoria,
    escopo,
    resumo: resumoText,
    url: safeExternalUrl(rawItem.link) || buildNewsItemUrl({ titulo: rawTitle, source_url: rawItem.sourceUrl }),
    source_url: safeExternalUrl(rawItem.sourceUrl) || '',
    deal_id: matchedDeal ? matchedDeal.id : null,
    empresa_nome: matchedDeal ? matchedDeal.empresa : (categoria === 'Waiver / AGD' || categoria === 'Downgrade Rating' ? `Radar Live DCM // ${rawSource}` : `Radar Live RSS // ${rawSource}`)
  };
}

function parseRssXmlString(xmlString) {
  if (!xmlString || typeof xmlString !== 'string' || !xmlString.includes('<item')) return [];
  try {
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(xmlString, 'text/xml');
    const items = Array.from(xmlDoc.querySelectorAll('item'));
    return items.slice(0, 14).map(node => {
      const srcEl = node.querySelector('source');
      return {
        title: node.querySelector('title')?.textContent || '',
        link: node.querySelector('link')?.textContent || '',
        pubDate: node.querySelector('pubDate')?.textContent || '',
        source: srcEl?.textContent || '',
        sourceUrl: srcEl?.getAttribute('url') || '',
        description: node.querySelector('description')?.textContent || ''
      };
    }).filter(it => it.title && it.title.trim().length > 10);
  } catch (e) {
    return [];
  }
}

function filterValidRecentRssItems(rawList, defaultCategory) {
  return (rawList || [])
    .map(it => classifyRssNewsItem(it, defaultCategory))
    .filter(item => item && item.titulo && isRecentNewsDate(item.data_hora, 75));
}

async function fetchLiveNewsJsonMerged() {
  const localTask = fetchWithTimeout(`./live-news.json?_cb=${Date.now()}`, { cache: 'no-store' }, 4500)
    .then(r => (r && r.ok ? r.json() : []))
    .catch(() => []);
  const rawGhTask = fetchWithTimeout(`https://raw.githubusercontent.com/jmtddr/valknut-radar/main/live-news.json?_cb=${Date.now()}`, { cache: 'no-store' }, 5000)
    .then(r => (r && r.ok ? r.json() : []))
    .catch(() => []);
  const [localArr, ghArr] = await Promise.all([localTask, rawGhTask]);
  const combined = [...(Array.isArray(localArr) ? localArr : []), ...(Array.isArray(ghArr) ? ghArr : [])];
  const deduped = dedupeSanitizedNewsArray(combined);
  if (deduped.length > 0) {
    deduped.sort((a, b) => parseNewsTimestamp(b.data_hora) - parseNewsTimestamp(a.data_hora));
    baseStaticNewsItems = deduped;
  }
  return deduped;
}

async function fetchSingleRssStream(rssUrl, defaultCategory, forceFresh = false) {
  const targetUrl = forceFresh
    ? `${rssUrl}${rssUrl.includes('?') ? '&' : '?'}_cb=${Date.now()}`
    : rssUrl;

  // Google Apps Script Backend RSS Proxy (allowlisted server-side; live-news.json GitHub Actions serves as primary static/CDN feed)
  if (gasSupportsActionRouter !== false && typeof APPS_SCRIPT_URL === 'string' && APPS_SCRIPT_URL.startsWith('http')) {
    try {
      const gasUrl = `${APPS_SCRIPT_URL}?action=rss&url=${encodeURIComponent(targetUrl)}${forceFresh ? '&nocache=1' : ''}`;
      const res = await fetchWithTimeout(gasUrl, 5500);
      if (res && res.ok) {
        const data = await res.json();
        if (data && Array.isArray(data.data) && !data.contents && !data.ons) {
          gasSupportsActionRouter = false;
        } else if (data && data.contents) {
          gasSupportsActionRouter = true;
          const valid = filterValidRecentRssItems(parseRssXmlString(data.contents), defaultCategory);
          if (valid.length > 0) return valid;
        }
      }
    } catch (e) {}
  }

  return [];
}

async function fetchLiveDistressedNews(forceToast = false) {
  const btn = document.getElementById('btnRefreshRss');
  if (btn) {
    btn.disabled = true;
    btn.textContent = '⏳ Atualizando Feeds & Planilha...';
  }
  if (forceToast) {
    newsFeedSyncStatus = 'Sincronizando Planilha Mestre + Feeds Ao Vivo (Waivers, AGDs, CVM & RJ)...';
    if (currentMainSection === 'noticias') renderSectionContent();
  }

  const rssStreams = [
    {
      url: 'https://news.google.com/rss/search?q=%28waiver+OR+covenants+OR+AGD+OR+debenturistas+OR+%22deb%C3%AAntures%22%29+%28reestrutura%C3%A7%C3%A3o+OR+inadimpl%C3%AAncia+OR+vencimento+OR+apoio%29+when%3A7d&hl=pt-BR&gl=BR&ceid=BR:pt-419',
      defaultCategory: 'Waiver / AGD'
    },
    {
      url: 'https://news.google.com/rss/search?q=waiver+OR+covenants+OR+AGD+OR+debenturistas+OR+deb%C3%AAntures+reestrutura%C3%A7%C3%A3o+when%3A30d&hl=pt-BR&gl=BR&ceid=BR:pt-419',
      defaultCategory: 'Waiver / AGD'
    },
    {
      url: 'https://news.google.com/rss/search?q=%22recupera%C3%A7%C3%A3o+extrajudicial%22+OR+%22vencimento+antecipado%22+OR+V%C3%B3rtx+OR+Pent%C3%A1gono+OR+%22Oliveira+Trust%22+deb%C3%AAntures+when%3A30d&hl=pt-BR&gl=BR&ceid=BR:pt-419',
      defaultCategory: 'Waiver / AGD'
    },
    {
      url: 'https://news.google.com/rss/search?q=rebaixamento+OR+rating+Fitch+OR+Moody%27s+deb%C3%AAntures+OR+CRA+OR+d%C3%ADvida+when%3A30d&hl=pt-BR&gl=BR&ceid=BR:pt-419',
      defaultCategory: 'Downgrade Rating'
    },
    {
      url: 'https://news.google.com/rss/search?q=%22recupera%C3%A7%C3%A3o+judicial%22+OR+%22tutela+cautelar%22+OR+%22pedido+de+fal%C3%AAncia%22+d%C3%ADvida+milh%C3%B5es+when%3A14d&hl=pt-BR&gl=BR&ceid=BR:pt-419',
      defaultCategory: 'Pedido de RJ'
    }
  ];

  try {
    lastNewsAutoSyncTs = Date.now();
    const repoJsonTask = fetchLiveNewsJsonMerged().then(() => []).catch(() => []);

    const tasks = [
      repoJsonTask,
      ...rssStreams.map(st => fetchSingleRssStream(st.url, st.defaultCategory, forceToast))
    ];
    if (forceToast && typeof fetchLiveSheetInBackground === 'function') {
      tasks.push(fetchLiveSheetInBackground(false).then(() => []));
    }

    const settled = await Promise.allSettled(tasks);
    const mergedRss = [];
    const seenTitles = new Set();

    settled.forEach(res => {
      if (res.status === 'fulfilled' && Array.isArray(res.value)) {
        res.value.forEach(item => {
          if (!item || !isRecentNewsDate(item.data_hora, 75) || isBlockedEntityToken(item.titulo)) return;
          const normKey = normalizeTextNoAccents(item.titulo).slice(0, 65);
          if (normKey && !seenTitles.has(normKey)) {
            seenTitles.add(normKey);
            mergedRss.push(item);
          }
        });
      }
    });

    if (mergedRss.length > 0) {
      mergedRss.sort((a, b) => parseNewsTimestamp(b.data_hora) - parseNewsTimestamp(a.data_hora));
      liveRssNewsItems = mergedRss.slice(0, 28).map((it, idx) => ({
        ...it,
        id: 800 + idx
      }));
      saveCachedLiveNewsToStorage(liveRssNewsItems);
    }
  } catch (e) {}

  if (btn) {
    btn.disabled = false;
    btn.textContent = '↻ Atualizar RSS';
  }

  const brNowFull = formatBrazilNowDateTime();
  const syncStamp = `${brNowFull.slice(0, 5)}${brNowFull.slice(10)}`;
  const allCombined = getAllCombinedNews();
  const dcmCount = allCombined.filter(n => n.categoria === 'Waiver / AGD' || n.categoria === 'Downgrade Rating').length;

  newsFeedSyncStatus = `Sincronizado (${syncStamp}) • ${allCombined.length} fatos (${dcmCount} de Waivers/AGDs/Ratings)`;
  if (forceToast) {
    showToast(`Feed sincronizado (${syncStamp}): ${allCombined.length} matérias (${dcmCount} eventos de Waivers/AGDs & Ratings)!`);
  }

  const navNews = document.getElementById('nav-count-noticias');
  if (navNews) navNews.textContent = allCombined.length;

  if (currentMainSection === 'noticias') {
    renderSubTabs();
    renderSectionContent();
  }
}

function resolveVerifiedDealForNews(item) {
  if (!item) return null;
  if (item.deal_id) {
    const byId = DEALS_DATA.find(d => d.id === Number(item.deal_id));
    if (byId) return byId;
  }
  const emp = String(item.empresa_nome || '').trim();
  if (emp && !/^(radar live|planilha mestre|panorama|mercado)/i.test(emp)) {
    return findCuratedDeal('', emp) || null;
  }
  return null;
}

function buildDynamicPipelineNews() {
  const coveredDealIds = new Set();
  (baseStaticNewsItems || []).forEach(n => { if (n && n.deal_id) coveredDealIds.add(Number(n.deal_id)); });
  (sheetLiveNewsItems || []).forEach(n => { if (n && n.deal_id) coveredDealIds.add(Number(n.deal_id)); });
  (liveRssNewsItems || []).forEach(n => { if (n && n.deal_id) coveredDealIds.add(Number(n.deal_id)); });

  const dynamicItems = [];
  const ratingStrictRegex = /\b(fitch|moody|s&p|rebaixamento|downgrade|rd\(bra\)|ccc\(bra\)|observa[cç][aã]o\s+negativa)\b/i;

  DEALS_DATA.forEach(d => {
    if (coveredDealIds.has(Number(d.id))) return;
    if (/^(Rede Varejista|Metalúrgica Autopeças|Grupo Agroindustrial do Cerrado)/i.test(d.empresa || '')) return;

    const parsedPre = parseThesisRegex(d.tese);
    const coreDebtBlob = `${d.fase || ''} ${d.processo || ''} ${d.credores || ''} ${d.perfil_passivo || ''} ${parsedPre.causa || ''} ${parsedPre.gargalo || ''}`;
    const textBlob = `${coreDebtBlob} ${d.tese || ''}`;
    const hasDcmSignal = /\b(waivers?|covenants?|agds?|deb[eê]ntures?|debenturistas?|cras?|cris?|notas?\s+comerciais|v[oó]rtx|pent[aá]gono|oliveira\s+trust|opea|virgo|ignis|standstill|bonds?|bondholders?)\b/i.test(coreDebtBlob)
      || RX_VERT_SEC.test(coreDebtBlob)
      || RX_REIT_SEC.test(coreDebtBlob)
      || RX_EURO_SEC.test(coreDebtBlob)
      || d.tipo_processo === 'PRE';
    const hasRatingSignal = ratingStrictRegex.test(textBlob);
    const isRecentDeal = String(d.data_adicao || '') >= '2026-10-18' || String(d.data_evento || '') >= '2026-10-18';
    const isOctDcm = (hasDcmSignal || hasRatingSignal) && (String(d.data_evento || '') >= '2026-10-01' || String(d.data_adicao || '') >= '2026-10-01');

    if (!isRecentDeal && !isOctDcm && d.id <= 98) return;

    const parsed = parseThesisRegex(d.tese);
    let categoria = 'Pedido de RJ';
    if (hasRatingSignal) {
      categoria = 'Downgrade Rating';
    } else if (d.subtipo_processo === 'Falência / Liquidação' || /\b(fal[eê]ncia|convola[cç][aã]o|quebra)\b/i.test(d.fase || '')) {
      categoria = 'Falência';
    } else if (d.tipo_processo === 'PRE' || hasDcmSignal) {
      categoria = 'Waiver / AGD';
    } else if (d.tipo_processo === 'Cautelar / Pré-RJ') {
      categoria = 'Cautelar 20-B';
    } else if (isUpiEligible(d) && /\b(leil[aã]o|edital\s+de\s+aliena[cç][aã]o)\b/i.test(textBlob)) {
      categoria = 'Leilão de UPI';
    }

    const evIso = String(d.data_evento || '');
    const adIso = String(d.data_adicao || '');
    const rawDate = (adIso && evIso) ? (adIso > evIso ? adIso : evIso) : (adIso || evIso || getBrazilTodayIso());
    const dtStr = formatDateBR(rawDate);
    const fonte = (categoria === 'Waiver / AGD' || categoria === 'Downgrade Rating')
      ? ((d.agentes_fiduciarios && !d.agentes_fiduciarios.includes('N/A')) || (d.securitizadoras && !d.securitizadoras.includes('N/A') && !d.securitizadoras.includes('Sem securitizadora')) ? 'Agentes Fiduciários' : 'CVM / Fatos Relevantes')
      : 'Jota / Tribunais';

    const cleanGargalo = String(parsed.gargalo || d.fase || '')
      .replace(/^gargalo\s+imediato(?:\s+de\s+liquidez)?\s*:\s*/i, '')
      .trim();

    dynamicItems.push({
      id: 500 + Number(d.id || 0),
      data_hora: `${dtStr} 10:30`,
      titulo: `${d.empresa.split('(')[0].trim()} — ${cleanGargalo.slice(0, 145)}${cleanGargalo.length > 145 ? '...' : ''} (${formatPassivoBR(d.passivo_mm)})`,
      fonte,
      setor: d.setor_macro || 'Indústria & Manufatura',
      categoria,
      escopo: (categoria === 'Waiver / AGD' || categoria === 'Downgrade Rating') ? 'cvm' : 'pipeline',
      resumo: `${parsed.causa ? parsed.causa + '. ' : ''}Credores mapeados: ${d.credores || 'Em apuração'}.`,
      url: d.url_noticia || buildNewsItemUrl({ deal_id: d.id, empresa_nome: d.empresa, categoria }),
      deal_id: d.id,
      empresa_nome: d.empresa
    });
  });

  return dynamicItems;
}

function getAllCombinedNews() {
  const cacheSig = `${DEALS_DATA.length}|${(baseStaticNewsItems || []).length}|${(sheetLiveNewsItems || []).length}|${(liveRssNewsItems || []).length}|${(baseStaticNewsItems && baseStaticNewsItems[0] && baseStaticNewsItems[0].id) || ''}`;
  if (_memoCombinedNews && _memoCombinedNewsKey === cacheSig) {
    return _memoCombinedNews;
  }
  const staticMapped = (baseStaticNewsItems || []).map(n => ({
    ...n,
    escopo: n.escopo || ((n.fonte === 'CVM / Fatos Relevantes' || n.fonte === 'Agentes Fiduciários' || n.categoria === 'Waiver / AGD' || n.categoria === 'Downgrade Rating') ? 'cvm' : (n.deal_id ? 'pipeline' : 'mercado')),
    url: buildNewsItemUrl(n)
  }));
  const dynamicFromDeals = buildDynamicPipelineNews();
  const validLiveRss = (liveRssNewsItems || []).filter(it => it && isRecentNewsDate(it.data_hora, 75));

  // Ordem de precedência favorece links diretos já decodificados (live-news.json + planilha) antes do RSS bruto de navegador
  const rawAll = [
    ...staticMapped,
    ...(sheetLiveNewsItems || []),
    ...validLiveRss,
    ...dynamicFromDeals
  ];
  const deduped = [];
  const seenByKey = new Map();

  rawAll.forEach(item => {
    if (!item || !item.titulo || isBlockedEntityToken(item.titulo) || isBlockedEntityToken(item.empresa_nome)) return;
    const key = normalizeTextNoAccents(item.titulo).slice(0, 62);
    if (!key) return;
    const resolvedUrl = buildNewsItemUrl(item);
    if (!seenByKey.has(key)) {
      const normalizedItem = { ...item, url: resolvedUrl };
      seenByKey.set(key, normalizedItem);
      deduped.push(normalizedItem);
    } else {
      const existing = seenByKey.get(key);
      const existingIsGnews = !existing.url || isGoogleNewsUrl(existing.url);
      const candidateIsDirect = Boolean(resolvedUrl) && !isGoogleNewsUrl(resolvedUrl);
      if (existingIsGnews && candidateIsDirect) {
        existing.url = resolvedUrl;
      }
      if (!existing.deal_id && item.deal_id) {
        existing.deal_id = item.deal_id;
        if (item.empresa_nome && !String(item.empresa_nome).startsWith('Radar')) {
          existing.empresa_nome = item.empresa_nome;
        }
      }
    }
  });

  _memoCombinedNews = deduped.sort((a, b) => parseNewsTimestamp(b.data_hora) - parseNewsTimestamp(a.data_hora));
  _memoCombinedNewsKey = cacheSig;
  return _memoCombinedNews;
}
function syncNewsCounters(providedNewsList) {
  const newsList = Array.isArray(providedNewsList) ? providedNewsList : getAllCombinedNews();
  const total = newsList.length;
  const stillBootingNews = typeof isInitialBootLoading !== 'undefined' && isInitialBootLoading && total === 0 && !initialLoadFailed;

  const navNews = document.getElementById('nav-count-noticias');
  if (navNews) {
    if (stillBootingNews) {
      navNews.innerHTML = '<span class="skeleton-shimmer">--</span>';
    } else {
      navNews.textContent = total;
    }
  }

  const subAll = document.getElementById('subtab-count-news_all');
  if (subAll) subAll.textContent = stillBootingNews ? '--' : total;

  const subRj = document.getElementById('subtab-count-news_rj');
  if (subRj) {
    subRj.textContent = stillBootingNews ? '--' : newsList.filter(n => n.categoria === 'Pedido de RJ' || n.categoria === 'Cautelar 20-B').length;
  }

  const subDcm = document.getElementById('subtab-count-news_dcm');
  if (subDcm) {
    subDcm.textContent = stillBootingNews ? '--' : newsList.filter(n => n.categoria === 'Waiver / AGD' || n.categoria === 'Downgrade Rating').length;
  }

  const subUpi = document.getElementById('subtab-count-news_upi_falencia');
  if (subUpi) {
    subUpi.textContent = stillBootingNews ? '--' : newsList.filter(n => n.categoria === 'Leilão de UPI' || n.categoria === 'Falência').length;
  }

  const scopeAllBtn = document.getElementById('news-scope-btn-all');
  if (scopeAllBtn) {
    scopeAllBtn.textContent = `Todas as Notícias (${stillBootingNews ? '--' : total})`;
  }

  const scopeMercadoBtn = document.getElementById('news-scope-btn-mercado');
  if (scopeMercadoBtn) {
    const countMercado = newsList.filter(n => n.escopo === 'mercado').length;
    scopeMercadoBtn.textContent = `Mercado & Macro (${stillBootingNews ? '--' : countMercado})`;
  }

  const scopePipelineBtn = document.getElementById('news-scope-btn-pipeline');
  if (scopePipelineBtn) {
    const countPipeline = newsList.filter(n => Boolean(n.deal_id) || n.escopo === 'pipeline' || String(n.fonte).toUpperCase() === 'PIPELINE').length;
    scopePipelineBtn.textContent = `Empresas do Pipeline (${stillBootingNews ? '--' : countPipeline})`;
  }

  const scopeCvmBtn = document.getElementById('news-scope-btn-cvm');
  if (scopeCvmBtn) {
    const countCvm = newsList.filter(n => n.escopo === 'cvm').length;
    scopeCvmBtn.textContent = `CVM, Waivers & Fatos Relevantes (${stillBootingNews ? '--' : countCvm})`;
  }
}

function renderNoticiasSection(container) {
  const newsList = getAllCombinedNews();
  syncNewsCounters(newsList);

  const baseSources = ['PIPELINE', 'Valor Econômico', 'Brazil Journal', 'CVM / Fatos Relevantes', 'Agentes Fiduciários', 'Jota / Tribunais', 'AgFeed'];
  const sources = [...baseSources];
  newsList.forEach(n => {
    const f = String(n.fonte || '').trim();
    if (f && !sources.some(s => normalizeTextNoAccents(s) === normalizeTextNoAccents(f))) {
      sources.push(f);
    }
  });

  const categorias = ['Pedido de RJ', 'Cautelar 20-B', 'Waiver / AGD', 'Downgrade Rating', 'Leilão de UPI', 'Falência'];
  const setores = [...new Set(newsList.map(n => n.setor).filter(Boolean))].sort();

  const filteredNews = newsList.filter(n => {
    if (currentSubTab === 'news_rj' && n.categoria !== 'Pedido de RJ' && n.categoria !== 'Cautelar 20-B') return false;
    if (currentSubTab === 'news_dcm' && n.categoria !== 'Waiver / AGD' && n.categoria !== 'Downgrade Rating') return false;
    if (currentSubTab === 'news_upi_falencia' && n.categoria !== 'Leilão de UPI' && n.categoria !== 'Falência') return false;

    const isPipelineItem = Boolean(n.deal_id) || n.escopo === 'pipeline' || String(n.fonte).toUpperCase() === 'PIPELINE';
    if (newsScopeFilter === 'mercado' && n.escopo !== 'mercado') return false;
    if (newsScopeFilter === 'pipeline' && !isPipelineItem) return false;
    if (newsScopeFilter === 'cvm' && n.escopo !== 'cvm') return false;

    if (newsSourceFilter !== '' && normalizeTextNoAccents(n.fonte) !== normalizeTextNoAccents(newsSourceFilter)) return false;
    if (newsSetorFilter !== '' && n.setor !== newsSetorFilter) return false;
    if (newsCategoriaFilter !== '' && n.categoria !== newsCategoriaFilter) return false;
    if (newsSearchQuery !== '') {
      const blob = normalizeTextNoAccents(`${n.titulo} ${n.resumo} ${n.empresa_nome} ${n.fonte} ${n.setor} ${n.categoria}`);
      if (!blob.includes(normalizeTextNoAccents(newsSearchQuery))) return false;
    }
    return true;
  });

  const countMercado = newsList.filter(n => n.escopo === 'mercado').length;
  const countPipeline = newsList.filter(n => Boolean(n.deal_id) || n.escopo === 'pipeline' || String(n.fonte).toUpperCase() === 'PIPELINE').length;
  const countCvm = newsList.filter(n => n.escopo === 'cvm').length;

  let html = `
    <div class="news-filter-bar">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px; padding-bottom:8px; border-bottom:1px solid var(--border-light);">
        <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
          <span class="phase-label">Escopo do Feed:</span>
          <button type="button" id="news-scope-btn-all" class="phase-chip ${newsScopeFilter === 'all' ? 'active' : ''}" aria-pressed="${newsScopeFilter === 'all' ? 'true' : 'false'}" onclick="handleNewsScopeFilter('all')">Todas as Notícias (${newsList.length})</button>
          <button type="button" id="news-scope-btn-mercado" class="phase-chip ${newsScopeFilter === 'mercado' ? 'active' : ''}" aria-pressed="${newsScopeFilter === 'mercado' ? 'true' : 'false'}" onclick="handleNewsScopeFilter('mercado')">Mercado &amp; Macro (${countMercado})</button>
          <button type="button" id="news-scope-btn-pipeline" class="phase-chip ${newsScopeFilter === 'pipeline' ? 'active' : ''}" aria-pressed="${newsScopeFilter === 'pipeline' ? 'true' : 'false'}" onclick="handleNewsScopeFilter('pipeline')">Empresas do Pipeline (${countPipeline})</button>
          <button type="button" id="news-scope-btn-cvm" class="phase-chip ${newsScopeFilter === 'cvm' ? 'active' : ''}" aria-pressed="${newsScopeFilter === 'cvm' ? 'true' : 'false'}" onclick="handleNewsScopeFilter('cvm')">CVM, Waivers &amp; Fatos Relevantes (${countCvm})</button>
        </div>
        <div style="display:flex; align-items:center; gap:8px;">
          <span style="font-family:var(--font-mono); font-size:10.5px; color:var(--vk-teal); font-weight:700;">● ${escapeHtml(newsFeedSyncStatus)}</span>
          <button type="button" id="btnRefreshRss" class="btn-action" style="padding:3px 9px; font-size:10.5px;" onclick="fetchLiveDistressedNews(true)">↻ Atualizar RSS</button>
        </div>
      </div>

      <div class="filter-row-top">
        <div class="search-field-wrap">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
          <input type="text" aria-label="Buscar notícias e fatos relevantes" value="${escapeHtml(newsSearchQuery)}" placeholder="Buscar por palavra-chave, waiver, covenant, empresa, fundo, debênture ou tribunal..." oninput="handleNewsSearch(this.value)">
        </div>
        <div class="filter-select-group">
          <select class="clean-select" aria-label="Filtrar notícias por Macro-Setor" onchange="handleNewsSetorFilter(this.value)">
            <option value="">Todos os Macro-Setores</option>
            ${setores.map(s => `<option value="${escapeHtml(s)}" ${newsSetorFilter === s ? 'selected' : ''}>${escapeHtml(s)}</option>`).join('')}
          </select>
          <select class="clean-select" aria-label="Filtrar notícias por Categoria" onchange="handleNewsCategoriaFilter(this.value)">
            <option value="">Todas as Categorias</option>
            ${categorias.map(c => `<option value="${escapeHtml(c)}" ${newsCategoriaFilter === c ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="news-source-pills">
        <span class="phase-label">Fonte:</span>
        <button type="button" class="phase-chip ${newsSourceFilter === '' ? 'active' : ''}" aria-pressed="${newsSourceFilter === '' ? 'true' : 'false'}" onclick="handleNewsSourceFilter('')">Todas as Fontes</button>
        ${sources.map(src => {
          const isSrcActive = normalizeTextNoAccents(newsSourceFilter) === normalizeTextNoAccents(src) && newsSourceFilter !== '';
          return `
            <button type="button" class="phase-chip ${isSrcActive ? 'active' : ''}" aria-pressed="${isSrcActive ? 'true' : 'false'}" data-news-source="${escapeHtml(src)}" onclick="handleNewsSourceFilter(this.getAttribute('data-news-source'))">${escapeHtml(src)}</button>
          `;
        }).join('')}
      </div>
    </div>
  `;

  if (filteredNews.length === 0) {
    html += `<div style="text-align:center; padding:48px; color:var(--text-muted);">Nenhuma notícia ou fato relevante encontrado para os filtros aplicados.</div>`;
    container.innerHTML = html;
    return;
  }

  html += `<div class="news-feed-grid">`;
  filteredNews.forEach(item => {
    let catClass = 'badge-prj';
    if (item.categoria === 'Cautelar 20-B') catClass = 'badge-cautelar';
    else if (item.categoria === 'Waiver / AGD') catClass = 'badge-pre';
    else if (item.categoria === 'Downgrade Rating') catClass = 'badge-tier0';
    else if (item.categoria === 'Leilão de UPI') catClass = 'badge-upi';
    else if (item.categoria === 'Falência') catClass = 'badge-falencia';

    const targetUrl = buildNewsItemUrl(item);
    const targetDomain = extractCleanDomain(targetUrl);
    const readLabel = targetDomain && !isGoogleNewsUrl(targetUrl) && !targetDomain.includes('google.com')
      ? `Ler em ${targetDomain} ↗`
      : 'Ler Notícia ↗';

    html += `
      <article class="news-card">
        <div>
          <div class="news-meta-top">
            <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
              <span class="news-source-tag">${escapeHtml(item.fonte)}</span>
              <span class="status-badge ${catClass}" style="margin-left:0;">${escapeHtml(item.categoria)}</span>
            </div>
            <span class="news-timestamp">🕒 ${escapeHtml(item.data_hora)}</span>
          </div>
          <h3 class="news-title">
            <a href="${escapeHtml(targetUrl)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(targetUrl)}" style="color:inherit; text-decoration:none;">
              ${escapeHtml(item.titulo)} <span style="font-size:12px; color:var(--vk-teal);">↗</span>
            </a>
          </h3>
          <p class="news-summary">${escapeHtml(item.resumo)}</p>
        </div>
        <div class="news-footer">
          <div>
            <span style="font-family:var(--font-mono); font-size:10px; color:var(--text-muted); display:block;">${item.deal_id ? 'GRUPO MONITORADO' : 'RADAR DE MERCADO'} // ${escapeHtml(item.setor)}</span>
            <strong style="font-size:12px; color:var(--vk-header-start);">${escapeHtml(item.empresa_nome)}</strong>
          </div>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            <a href="${escapeHtml(targetUrl)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(targetUrl)}" class="btn-action" style="text-decoration:none; display:inline-flex; align-items:center; gap:4px; padding:6px 10px; font-size:11px;">
              ${escapeHtml(readLabel)}
            </a>
            ${item.deal_id ? `
              <button class="btn-solid" style="padding:6px 11px; font-size:11px;" data-deal-id="${item.deal_id}" data-empresa-nome="${escapeHtml(item.empresa_nome)}" onclick="openDossierByCompanyOrId(Number(this.getAttribute('data-deal-id')), this.getAttribute('data-empresa-nome'))">
                Abrir Ficha da Empresa
              </button>
            ` : ''}
          </div>
        </div>
      </article>
    `;
  });
  html += `</div>`;
  container.innerHTML = html;
}

function handleNewsScopeFilter(sc) {
  newsScopeFilter = sc;
  renderSectionContent();
}
function handleNewsSourceFilter(src) {
  newsSourceFilter = src || '';
  renderSectionContent();
}
function handleNewsSetorFilter(setor) {
  newsSetorFilter = setor;
  renderSectionContent();
}
function handleNewsCategoriaFilter(cat) {
  newsCategoriaFilter = cat;
  renderSectionContent();
}
function handleNewsSearch(q) {
  newsSearchQuery = String(q || '').trim().toLowerCase();
  if (newsSearchDebounceTimer) clearTimeout(newsSearchDebounceTimer);
  newsSearchDebounceTimer = setTimeout(() => {
    renderSectionContent();
  }, 180);
}

function openDossierByCompanyOrId(dealId, empresaNome) {
  let found = dealId ? DEALS_DATA.find(d => d.id === Number(dealId)) : null;
  if (empresaNome && !/^(radar live|planilha mestre|panorama|mercado)/i.test(empresaNome)) {
    const byStem = findCuratedDeal('', empresaNome);
    if (byStem && (!found || found.id !== byStem.id)) {
      const stemTarget = normalizeCompanyStem(empresaNome);
      const stemFound = found ? normalizeCompanyStem(found.empresa) : '';
      if (!stemFound || (stemTarget.length >= 4 && !stemFound.includes(stemTarget) && !stemTarget.includes(stemFound))) {
        found = byStem;
      }
    }
    if (!found) {
      const key = normalizeCompanyStem(empresaNome);
      if (key.length >= 3) {
        found = DEALS_DATA.find(d => normalizeCompanyStem(d.empresa).includes(key));
      }
    }
  }
  if (found) {
    openDossier(found.id);
  } else {
    showToast('Empresa em monitoramento de mercado (sem processo autuado no pipeline).');
  }
}

// ==========================================================================
// 12. Nova Aba: Energia & Infra (Vertical Setorial ONS / CCEE / ANEEL c/ API CKAN & Links Oficiais)
// ==========================================================================
const ONS_SUBMARKET_SERIES = {
  'SIN': {
    label: 'Sistema Interligado Nacional (SIN)',
    carga_mw: '88.470 MWmed',
    renovavel_pct: '86,7%',
    ear_pct: '57,5%',
    pld_medio: 'R$ 252,06 / MWh',
    curtailment_mw: '96 MWmed (70% REL)',
    hidro: [61069, 58627, 57044, 56247, 56448, 56331, 52583, 47319, 42787, 37873, 35922, 34862, 33366, 37227, 43797, 50604, 59042, 65314, 68755, 71876, 71962, 71844, 71983, 68314],
    termica: [10441, 10523, 10395, 10216, 10073, 9959, 9987, 9031, 8828, 8818, 8766, 8761, 8846, 9273, 9664, 9878, 9915, 10490, 12573, 13025, 13242, 13311, 11637, 10847],
    nuclear: [1354, 1354, 1354, 1354, 1354, 1354, 1354, 1354, 1354, 1354, 1354, 1354, 1354, 1354, 1354, 1354, 1354, 1354, 1354, 1354, 1354, 1354, 1354, 1354],
    eolica: [6319, 5843, 5550, 5361, 5123, 5058, 4980, 6158, 7109, 7155, 7986, 8791, 9842, 10451, 11121, 12543, 13703, 12264, 10784, 10150, 9658, 8678, 7711, 7015],
    solar: [0, 0, 0, 0, 6, 685, 3486, 6867, 9547, 11818, 13128, 13930, 13097, 12273, 10337, 7078, 3682, 1033, 71, 4, 0, 0, 0, 0],
    mmgd: [0, 0, 0, 0, 9, 1036, 6047, 12679, 18261, 23206, 26367, 28591, 28168, 25951, 22036, 16018, 9234, 3304, 259, 8, 0, 0, 0, 0],
    carga: [79183, 76347, 74344, 73178, 73013, 74422, 78438, 83408, 87886, 90224, 93523, 96289, 94673, 96530, 98309, 97475, 96930, 93743, 94202, 97517, 97317, 96124, 92684, 87530],
    pld_hora: [62.34, 61.79, 60.46, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 61.39, 703.74, 1265.81, 1259.39, 781.36, 481.19, 509.63],
    curt_eolica: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 478, 584, 447, 197, 0, 0, 0, 0, 0, 0, 0, 0],
    curt_solar: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 5, 566, 29, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0]
  },
  'SE': {
    label: 'Submercado Sudeste / Centro-Oeste',
    carga_mw: '47.679 MWmed',
    renovavel_pct: '84,6%',
    ear_pct: '55,1%',
    pld_medio: 'R$ 290,60 / MWh',
    curtailment_mw: '0 MWmed (Sem corte)',
    hidro: [37294, 36525, 35258, 34164, 34448, 34225, 31940, 27185, 23709, 20244, 19626, 19459, 19141, 21814, 26020, 29273, 33005, 36399, 37492, 39727, 40582, 40573, 40824, 39140],
    termica: [5862, 5914, 5920, 5861, 5835, 5807, 5842, 5006, 4839, 4790, 4757, 4740, 4746, 4789, 4893, 4923, 4932, 5290, 6612, 6864, 6906, 6909, 5802, 5466],
    nuclear: [1354, 1354, 1354, 1354, 1354, 1354, 1354, 1354, 1354, 1354, 1354, 1354, 1354, 1354, 1354, 1354, 1354, 1354, 1354, 1354, 1354, 1354, 1354, 1354],
    eolica: [9, 4, 9, 19, 16, 59, 24, 33, 34, 46, 75, 80, 100, 74, 38, 46, 62, 52, 62, 42, 26, 42, 49, 33],
    solar: [0, 0, 0, 0, 3, 200, 1295, 2725, 3840, 5002, 5599, 6092, 6090, 5602, 4941, 3662, 2157, 801, 61, 2, 0, 0, 0, 0],
    mmgd: [0, 0, 0, 0, 6, 422, 2732, 5748, 8100, 10552, 11811, 12851, 12847, 11818, 10423, 7725, 4550, 1689, 128, 5, 0, 0, 0, 0],
    carga: [42859, 41170, 39980, 39280, 39507, 40817, 43217, 45536, 47298, 48517, 50416, 51938, 51265, 52029, 52939, 52401, 52220, 50384, 51225, 52804, 52480, 51314, 48883, 45827],
    pld_hora: [57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 703.11, 1265.13, 1256.47, 956.0, 850.36, 911.72],
    curt_eolica: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    curt_solar: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
  },
  'S': {
    label: 'Submercado Sul',
    carga_mw: '15.973 MWmed',
    renovavel_pct: '93,5%',
    ear_pct: '81,5%',
    pld_medio: 'R$ 205,80 / MWh',
    curtailment_mw: '0 MWmed (Sem corte)',
    hidro: [14681, 14034, 13894, 13872, 13879, 14097, 13660, 13872, 12942, 11287, 10090, 9223, 8062, 9192, 11423, 13778, 15635, 15783, 15966, 16011, 16001, 15968, 15969, 15929],
    termica: [1423, 1421, 1335, 1229, 1105, 1103, 1107, 1107, 1104, 1109, 1104, 1108, 1104, 1104, 1104, 1106, 1096, 1102, 1125, 1129, 1128, 1130, 1115, 1101],
    nuclear: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    eolica: [707, 648, 570, 513, 521, 565, 546, 512, 514, 488, 489, 496, 474, 494, 518, 549, 589, 642, 742, 784, 861, 931, 975, 1004],
    solar: [0, 0, 0, 0, 0, 8, 60, 135, 208, 265, 313, 355, 373, 343, 288, 225, 149, 68, 7, 0, 0, 0, 0, 0],
    mmgd: [0, 0, 0, 0, 0, 160, 1131, 2572, 3944, 5029, 5950, 6745, 7082, 6517, 5473, 4279, 2835, 1287, 124, 0, 0, 0, 0, 0],
    carga: [12635, 12043, 11738, 11624, 11670, 12233, 13738, 14987, 15822, 16114, 16960, 17845, 17273, 18099, 18394, 18508, 18797, 18068, 17483, 18914, 18853, 18392, 17293, 15878],
    pld_hora: [57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 703.1, 1265.13, 1256.47, 568.22, 57.31, 57.31],
    curt_eolica: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    curt_solar: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
  },
  'NE': {
    label: 'Submercado Nordeste',
    carga_mw: '15.315 MWmed',
    renovavel_pct: '96,7%',
    ear_pct: '59,0%',
    pld_medio: 'R$ 205,92 / MWh',
    curtailment_mw: '96 MWmed (70% REL)',
    hidro: [4168, 3549, 3413, 3456, 3375, 3444, 3226, 3037, 3027, 3095, 3061, 3036, 3065, 3070, 3170, 4288, 6847, 8222, 8505, 8446, 8398, 8393, 8001, 6522],
    termica: [496, 495, 514, 506, 512, 502, 504, 405, 384, 401, 395, 385, 376, 381, 361, 372, 378, 538, 1031, 1115, 1129, 1140, 932, 528],
    nuclear: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    eolica: [5287, 4880, 4637, 4506, 4299, 4158, 4180, 5438, 6409, 6507, 7290, 8105, 9180, 9813, 10467, 11814, 12916, 11449, 9859, 9242, 8694, 7576, 6536, 5783],
    solar: [0, 0, 0, 0, 3, 475, 2111, 3956, 5415, 6439, 7082, 7340, 6493, 6207, 5010, 3120, 1339, 154, 3, 2, 0, 0, 0, 0],
    mmgd: [0, 0, 0, 0, 3, 406, 1805, 3384, 4631, 5507, 6057, 6278, 5554, 5309, 4285, 2668, 1145, 131, 2, 2, 0, 0, 0, 0],
    carga: [14511, 14056, 13765, 13551, 13340, 12960, 13172, 14145, 15289, 15586, 15846, 16076, 15909, 16047, 16605, 16428, 16092, 15934, 16218, 16230, 16324, 16619, 16646, 16205],
    pld_hora: [57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 703.1, 1265.13, 1256.47, 571.17, 57.31, 57.31],
    curt_eolica: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 478, 584, 447, 197, 0, 0, 0, 0, 0, 0, 0, 0],
    curt_solar: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 5, 566, 29, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0]
  },
  'N': {
    label: 'Submercado Norte',
    carga_mw: '9.503 MWmed',
    renovavel_pct: '64,8%',
    ear_pct: '54,2%',
    pld_medio: 'R$ 220,14 / MWh',
    curtailment_mw: '0 MWmed (Sem corte)',
    hidro: [4927, 4518, 4480, 4755, 4746, 4564, 3758, 3225, 3109, 3247, 3145, 3144, 3098, 3151, 3184, 3266, 3556, 4911, 6793, 7693, 6981, 6911, 7188, 6723],
    termica: [2661, 2693, 2626, 2622, 2621, 2547, 2535, 2513, 2500, 2518, 2510, 2529, 2621, 2999, 3306, 3477, 3509, 3561, 3806, 3917, 4079, 4133, 3789, 3752],
    nuclear: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    eolica: [317, 311, 334, 323, 287, 277, 231, 175, 152, 113, 131, 110, 87, 70, 98, 134, 135, 120, 122, 82, 77, 129, 151, 196],
    solar: [0, 0, 0, 0, 0, 2, 20, 51, 84, 112, 134, 143, 141, 121, 98, 71, 37, 10, 0, 0, 0, 0, 0, 0],
    mmgd: [0, 0, 0, 0, 0, 47, 379, 975, 1587, 2119, 2547, 2718, 2685, 2308, 1855, 1346, 704, 197, 5, 0, 0, 0, 0, 0],
    carga: [9178, 9078, 8861, 8724, 8496, 8412, 8311, 8739, 9477, 10007, 10300, 10430, 10226, 10355, 10372, 10138, 9820, 9358, 9276, 9569, 9660, 9800, 9863, 9619],
    pld_hora: [100.69, 95.02, 83.72, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 57.31, 98.15, 709.54, 1272.01, 1285.84, 623.38, 110.12, 102.65],
    curt_eolica: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    curt_solar: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
  }
};

async function fetchEnergyMarketData(submercado = 'SIN', dataOperativa = selectedSinDate, notifyUser = false) {
  if (!notifyUser && curatedBaseReadyPromise) {
    try { await curatedBaseReadyPromise; } catch (e) {}
  }
  let synced = Boolean(liveEnergyData && liveEnergyData.history);

  // 1. Camada Primária Estática Dinâmica: ./live-energy.json + fallback raw.githubusercontent.com
  if (notifyUser || !synced) {
    try {
      const energyRes = await fetchWithTimeout(`./live-energy.json?_cb=${Date.now()}`, { cache: 'no-store' }, 6500);
      if (energyRes && energyRes.ok) {
        const energyJson = await energyRes.json();
        if (applyLiveEnergyPayload(energyJson)) {
          synced = true;
        }
      }
    } catch (e) {}

    if (notifyUser || !synced) {
      try {
        const rawGhRes = await fetchWithTimeout(`https://raw.githubusercontent.com/jmtddr/valknut-radar/main/live-energy.json?_cb=${Date.now()}`, { cache: 'no-store' }, 5500);
        if (rawGhRes && rawGhRes.ok) {
          const ghJson = await rawGhRes.json();
          if (!liveEnergyData || String(ghJson?.reference_date || '') >= String(liveEnergyData?.reference_date || '')) {
            if (applyLiveEnergyPayload(ghJson)) {
              synced = true;
            }
          }
        }
      } catch (e) {}
    }
  }

  // 2. Revalidação Ao Vivo via Google Apps Script (?action=ons_ccee&nocache=1) sob demanda ou caso live-energy.json falhe
  if ((notifyUser || !synced) && gasSupportsActionRouter !== false && typeof APPS_SCRIPT_URL === 'string' && APPS_SCRIPT_URL.startsWith('http')) {
    const sep = APPS_SCRIPT_URL.includes('?') ? '&' : '?';
    const targetDate = liveEnergyData?.reference_date || dataOperativa;
    const gasProxyUrl = `${APPS_SCRIPT_URL}${sep}action=ons_ccee&submercado=${encodeURIComponent(submercado)}&data=${encodeURIComponent(targetDate)}&nocache=1&_t=${Date.now()}`;
    try {
      const proxyRes = await fetchWithTimeout(gasProxyUrl, { cache: 'no-store' }, 6500);
      if (proxyRes && proxyRes.ok) {
        const proxyJson = await proxyRes.json();
        if (proxyJson && Array.isArray(proxyJson.data) && !proxyJson.contents && !proxyJson.ons && !proxyJson.ccee) {
          gasSupportsActionRouter = false;
        } else if (proxyJson && (proxyJson.status === 'ok' || proxyJson.status === 'success')) {
          gasSupportsActionRouter = true;
          synced = true;
          const pldBySub = proxyJson.ccee?.pldBySubmarket || {};
          const proxyRefDate = String(proxyJson.ccee?.reference_date || proxyJson.date || '');
          const earBySub = proxyJson.ear || {};
          const onsBySub = proxyJson.onsSummary || {};

          if (proxyJson.ons && Object.keys(onsBySub).length === 0) {
            const rawOns = proxyJson.ons;
            const regMap = { SE: 'sudesteECentroOeste', S: 'sul', NE: 'nordeste', N: 'norte' };
            let sinL = 0, sinR = 0, sinT = 0;
            Object.keys(regMap).forEach(k => {
              const nd = rawOns[regMap[k]];
              if (!nd) return;
              const g = nd.geracao || {};
              const ld = Number(nd.cargaVerificada || 0);
              const ren = Number(g.hidraulica || 0) + Number(g.itaipu50HzBrasil || 0) + Number(g.itaipu60Hz || 0) + Number(g.eolica || 0) + Number(g.solar || 0) + Number(g.mmgd || 0);
              const tot = ren + Number(g.termica || 0) + Number(g.nuclear || 0);
              sinL += ld; sinR += ren; sinT += tot;
              onsBySub[k] = { carga_mw_num: Math.round(ld), renovavel_pct_num: tot > 0 ? Math.round((ren / tot) * 1000) / 10 : null };
            });
            if (sinL > 0) {
              onsBySub.SIN = { carga_mw_num: Math.round(sinL), renovavel_pct_num: sinT > 0 ? Math.round((sinR / sinT) * 1000) / 10 : null };
            }
          }

          const proxyHasNewerDay = !liveEnergyData || (proxyRefDate && proxyRefDate > String(liveEnergyData.reference_date || ''));
          ['SIN', 'SE', 'S', 'NE', 'N'].forEach(k => {
            const ov = { ...(energyLiveOverrides[k] || {}) };
            if (proxyHasNewerDay && typeof pldBySub[k] === 'number' && pldBySub[k] > 0) {
              ov.pld_medio = `R$ ${pldBySub[k].toFixed(2).replace('.', ',')} / MWh`;
            }
            if (proxyHasNewerDay && typeof earBySub[k] === 'number' && earBySub[k] > 0) {
              ov.ear_pct = `${earBySub[k].toFixed(1).replace('.', ',')}%`;
            }
            if (!liveEnergyData && onsBySub[k]?.carga_mw_num > 0) {
              ov.carga_mw = `${onsBySub[k].carga_mw_num.toLocaleString('pt-BR')} MW`;
              if (onsBySub[k].renovavel_pct_num !== null) {
                ov.renovavel_pct = `${onsBySub[k].renovavel_pct_num.toFixed(1).replace('.', ',')}%`;
              }
            }
            if (Object.keys(ov).length > 0) {
              energyLiveOverrides[k] = ov;
            }
          });
        }
      }
    } catch (gasErr) {}
  }

  if (synced) {
    energyTelemetryStatus = liveEnergyData
      ? 'Telemetria Oficial ONS AWS OpenData + CCEE Sincronizada'
      : 'Telemetria ONS / CCEE Sincronizada';
    if (!liveEnergyData) {
      energyLastSyncTime = formatBrazilNowDateTime();
    }
    if (notifyUser) showToast(`${energyTelemetryStatus} (${energyLastSyncTime})!`);
  } else {
    energyTelemetryStatus = 'Referência Operacional Verificada (ONS / CCEE Nov/2026)';
    if (notifyUser) showToast('Operando com série operacional verificada do ONS/CCEE.');
  }

  if (currentMainSection === 'energia') {
    renderSectionContent();
  }
}

function resolveEffectiveSinDate(requestedDate) {
  if (!liveEnergyData || !liveEnergyData.history) {
    return '2026-11-16';
  }
  if (requestedDate && liveEnergyData.history[requestedDate]) {
    return requestedDate;
  }
  const availableDates = Object.keys(liveEnergyData.history).sort();
  if (availableDates.length === 0) return liveEnergyData.reference_date || requestedDate;
  if (!requestedDate || requestedDate >= availableDates[availableDates.length - 1]) {
    return availableDates[availableDates.length - 1];
  }
  if (requestedDate <= availableDates[0]) {
    return availableDates[0];
  }
  const prior = availableDates.filter(d => d <= requestedDate);
  return prior.length > 0 ? prior[prior.length - 1] : availableDates[availableDates.length - 1];
}

function getDynamicSubmarketConfig(subKey, dateKey = selectedSinDate) {
  const cleanSub = ONS_SUBMARKET_SERIES[subKey] ? subKey : 'SIN';
  const effectiveDate = resolveEffectiveSinDate(dateKey);
  const histDay = liveEnergyData?.history?.[effectiveDate] || null;
  const base = (histDay && histDay[cleanSub])
    || liveEnergyData?.submarkets?.[cleanSub]
    || ONS_SUBMARKET_SERIES[cleanSub]
    || ONS_SUBMARKET_SERIES.SIN;

  const isLatestRef = !liveEnergyData || effectiveDate === liveEnergyData.reference_date;
  const ov = isLatestRef ? (energyLiveOverrides[cleanSub] || {}) : {};

  const refDayMap = histDay || liveEnergyData?.submarkets || ONS_SUBMARKET_SERIES;
  const pldSeries = Array.isArray(base.pld_hora) ? [...base.pld_hora] : (Array.isArray(base.pld) ? [...base.pld] : []);

  return {
    ...base,
    effective_date: effectiveDate,
    carga_mw: ov.carga_mw || base.carga_mw,
    renovavel_pct: ov.renovavel_pct || base.renovavel_pct,
    ear_pct: ov.ear_pct || base.ear_pct,
    pld_medio: ov.pld_medio || base.pld_medio,
    curtailment_mw: ov.curtailment_mw || base.curtailment_mw,
    hidro: [...(base.hidro || [])],
    termica: [...(base.termica || [])],
    nuclear: [...(base.nuclear || [])],
    eolica: [...(base.eolica || [])],
    solar: [...(base.solar || [])],
    mmgd: [...(base.mmgd || [])],
    carga: Array.isArray(base.carga) ? [...base.carga] : [],
    pld: pldSeries,
    pld_hora: pldSeries,
    curt_eolica: Array.isArray(base.curt_eolica) ? [...base.curt_eolica] : [],
    curt_solar: Array.isArray(base.curt_solar) ? [...base.curt_solar] : [],
    pld_se: Array.isArray(refDayMap.SE?.pld_hora) ? [...refDayMap.SE.pld_hora] : [...ONS_SUBMARKET_SERIES.SE.pld_hora],
    pld_ne: Array.isArray(refDayMap.NE?.pld_hora) ? [...refDayMap.NE.pld_hora] : [...ONS_SUBMARKET_SERIES.NE.pld_hora],
    pld_s: Array.isArray(refDayMap.S?.pld_hora) ? [...refDayMap.S.pld_hora] : [...ONS_SUBMARKET_SERIES.S.pld_hora],
    pld_n: Array.isArray(refDayMap.N?.pld_hora) ? [...refDayMap.N.pld_hora] : [...ONS_SUBMARKET_SERIES.N.pld_hora]
  };
}

function renderEnergiaSection(container) {
  const subCfg = getDynamicSubmarketConfig(selectedSinSubmarket, selectedSinDate);
  const displayDate = subCfg.effective_date || selectedSinDate;
  const minDateAttr = liveEnergyData?.min_date || '2026-11-16';
  const maxDateAttr = liveEnergyData?.max_date || '2026-11-16';
  const energyDeals = getFilteredDeals().filter(d => d.setor_macro === 'Energia & Infraestrutura' && matchesEnergySubmarketFilter(d));

  const isSynced = Boolean(liveEnergyData) || energyTelemetryStatus.includes('Sincronizada');

  let html = `
    <div class="ons-control-bar">
      <div>
        <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
          <span style="font-family:var(--font-mono); font-size:10px; font-weight:800; color:var(--vk-sage); text-transform:uppercase; letter-spacing:0.8px;">
            SISTEMA INTERLIGADO NACIONAL (SIN) // TELEMETRIA &amp; RISCO SETORIAL
          </span>
          <span style="font-family:var(--font-mono); font-size:10px; font-weight:700; padding:2px 8px; border-radius:999px; background:${isSynced ? 'rgba(16,185,129,0.2)' : 'rgba(245,158,11,0.22)'}; color:${isSynced ? '#A7F3D0' : '#FDE68A'};">
            ● ${escapeHtml(energyTelemetryStatus)} (${escapeHtml(energyLastSyncTime)})
          </span>
          <button type="button" class="header-pill-btn" style="padding:2px 8px; font-size:10px;" onclick="fetchEnergyMarketData(selectedSinSubmarket, selectedSinDate, true)">
            ↻ Sincronizar ONS/CCEE
          </button>
        </div>
        <div style="font-size:15px; font-weight:800; color:#FFFFFF; margin-top:4px;">
          ${escapeHtml(subCfg.label)} &bull; Data Operacional Consolidada ONS/CCEE: ${formatDateBR(displayDate)}
        </div>
      </div>
      <div class="ons-control-group">
        <div>
          <label for="sinDateInput" style="font-family:var(--font-mono); font-size:9.5px; color:var(--vk-sage); display:block; text-transform:uppercase;">Data Operacional ONS/CCEE</label>
          <input type="date" id="sinDateInput" class="ons-date-input" value="${escapeHtml(displayDate)}" min="${escapeHtml(minDateAttr)}" max="${escapeHtml(maxDateAttr)}" onchange="handleSinDateChange(this.value)">
        </div>
        <div>
          <label for="sinSubmarketSelect" style="font-family:var(--font-mono); font-size:9.5px; color:var(--vk-sage); display:block; text-transform:uppercase;">Submercado / Região</label>
          <select id="sinSubmarketSelect" class="ons-select" onchange="handleSinSubmarketChange(this.value)">
            <option value="SIN" ${selectedSinSubmarket === 'SIN' ? 'selected' : ''}>Sistema Interligado (SIN)</option>
            <option value="SE" ${selectedSinSubmarket === 'SE' ? 'selected' : ''}>Sudeste / Centro-Oeste (SE/CO)</option>
            <option value="S" ${selectedSinSubmarket === 'S' ? 'selected' : ''}>Sul (S)</option>
            <option value="NE" ${selectedSinSubmarket === 'NE' ? 'selected' : ''}>Nordeste (NE)</option>
            <option value="N" ${selectedSinSubmarket === 'N' ? 'selected' : ''}>Norte (N)</option>
          </select>
        </div>
      </div>
    </div>

    <div class="ons-kpi-row">
      <div class="ons-mini-kpi">
        <div class="ons-mini-kpi-label">Carga Referencial</div>
        <div class="ons-mini-kpi-val">${escapeHtml(subCfg.carga_mw)}</div>
        <div style="font-size:10.5px; margin-top:3px;">
          <a href="https://www.ons.org.br/paginas/energia-agora/carga-e-geracao" target="_blank" rel="noopener noreferrer" style="color:var(--vk-teal); font-weight:700; text-decoration:none;">ONS Energia Agora ↗</a>
        </div>
      </div>
      <div class="ons-mini-kpi">
        <div class="ons-mini-kpi-label">Matriz Renovável</div>
        <div class="ons-mini-kpi-val">${escapeHtml(subCfg.renovavel_pct)}</div>
        <div style="font-size:10.5px; margin-top:3px;">
          <a href="https://dadosabertos.aneel.gov.br/" target="_blank" rel="noopener noreferrer" style="color:var(--vk-teal); font-weight:700; text-decoration:none;">ANEEL Dados Abertos ↗</a>
        </div>
      </div>
      <div class="ons-mini-kpi">
        <div class="ons-mini-kpi-label">Nível Reservatórios (EAR)</div>
        <div class="ons-mini-kpi-val">${escapeHtml(subCfg.ear_pct)}</div>
        <div style="font-size:10.5px; margin-top:3px;">
          <a href="https://www.ons.org.br/paginas/energia-agora/reservatorios" target="_blank" rel="noopener noreferrer" style="color:var(--vk-teal); font-weight:700; text-decoration:none;">ONS Reservatórios ↗</a>
        </div>
      </div>
      <div class="ons-mini-kpi">
        <div class="ons-mini-kpi-label">PLD Horário Médio</div>
        <div class="ons-mini-kpi-val">${escapeHtml(subCfg.pld_medio)}</div>
        <div style="font-size:10.5px; margin-top:3px;">
          <a href="https://www.ccee.org.br/precos/painel-precos" target="_blank" rel="noopener noreferrer" style="color:var(--vk-teal); font-weight:700; text-decoration:none;">CCEE Painel de Preços ↗</a>
        </div>
      </div>
      <div class="ons-mini-kpi" style="border-left-color:#B45309;">
        <div class="ons-mini-kpi-label">Curtailment (Constrained-off)</div>
        <div class="ons-mini-kpi-val" style="color:#B45309;">${escapeHtml(subCfg.curtailment_mw)}</div>
        <div style="font-size:10.5px; margin-top:3px;">
          <a href="https://dados.ons.org.br/dataset/restricao_coff_eolica_tm" target="_blank" rel="noopener noreferrer" style="color:#B45309; font-weight:700; text-decoration:none;">ONS Dados Abertos ↗</a>
        </div>
      </div>
    </div>
  `;

  if (currentSubTab === 'curtailment_usinas') {
    const allPlants = Array.isArray(liveEnergyData?.top_curtailment_plants) ? liveEnergyData.top_curtailment_plants : [];
    const filteredPlants = allPlants.filter(p => {
      if (selectedSinSubmarket && selectedSinSubmarket !== 'SIN' && String(p.submercado || '').toUpperCase() !== selectedSinSubmarket) {
        return false;
      }
      if (curtailmentPlantFonteFilter !== 'all' && String(p.fonte || '').toLowerCase() !== curtailmentPlantFonteFilter.toLowerCase()) {
        return false;
      }
      return true;
    });
    const totalLossMm = filteredPlants.reduce((s, p) => s + Number(p.est_rev_loss_mm || 0), 0);
    const totalMwmed = filteredPlants.reduce((s, p) => s + Number(p.curt_mwmed || 0), 0);
    const avgCurtPct = filteredPlants.length > 0
      ? filteredPlants.reduce((s, p) => s + Number(p.curt_pct || 0), 0) / filteredPlants.length
      : 0;
    const relCount = filteredPlants.filter(p => String(p.dominant_reason || '').toUpperCase() === 'REL').length;

    html += `
      <div class="curtailment-plants-toolbar">
        <div>
          <strong style="font-size:14px; color:var(--vk-forest); display:block;">
            Radar de Usinas em Curtailment Severo — ${filteredPlants.length} Complexos (${escapeHtml(selectedSinSubmarket)})
          </strong>
          <div style="font-size:11.5px; color:var(--text-secondary); margin-top:2px;">
            Agregação real de 30 dias direto do S3 ONS (Eólica + Solar). Perda estimada a R$ 180/MWh:
            <strong style="color:#991B1B;">R$ ${formatNumberBR(totalLossMm)} MM</strong> &bull;
            Corte médio: <strong>${totalMwmed.toFixed(1).replace('.', ',')} MWmed</strong> (${avgCurtPct.toFixed(1).replace('.', ',')}% da ref.) &bull;
            ${relCount} com razão predominante <strong>REL</strong> (Restrição Elétrica).
          </div>
        </div>
        <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
          <span style="font-family:var(--font-mono); font-size:10px; font-weight:800; color:var(--vk-forest); text-transform:uppercase;">Fonte:</span>
          <button type="button" class="phase-chip ${curtailmentPlantFonteFilter === 'all' ? 'active' : ''}" onclick="curtailmentPlantFonteFilter='all'; renderSectionContent();">Todas (${allPlants.length})</button>
          <button type="button" class="phase-chip ${curtailmentPlantFonteFilter === 'Eólica' ? 'active' : ''}" onclick="curtailmentPlantFonteFilter='Eólica'; renderSectionContent();">💨 Eólica</button>
          <button type="button" class="phase-chip ${curtailmentPlantFonteFilter === 'Solar' ? 'active' : ''}" onclick="curtailmentPlantFonteFilter='Solar'; renderSectionContent();">☀️ Solar</button>
        </div>
      </div>

      ${filteredPlants.length === 0
        ? `<div style="text-align:center; padding:36px; background:var(--bg-subtle); border:1px dashed var(--border-medium); border-radius:8px; color:var(--text-muted); margin-bottom:20px;">Nenhum complexo de geração encontrado para o submercado <strong>${escapeHtml(selectedSinSubmarket)}</strong> e fonte selecionados. Selecione <strong>SIN</strong> acima para visualizar o ranking nacional completo.</div>`
        : `<div class="table-wrap" style="margin-bottom:24px;">
            <table class="clean-table">
              <thead>
                <tr>
                  <th style="width:3%; text-align:center;">#</th>
                  <th style="width:19%;">Complexo / Conjunto (ONS)</th>
                  <th style="width:7%;">UF / Subm.</th>
                  <th style="width:7%;">Fonte</th>
                  <th style="width:14%;">Operador ONS &amp; Potência</th>
                  <th style="width:12%;">% Curtailment (30d)</th>
                  <th style="width:9%; text-align:right;">Perda 30d</th>
                  <th style="width:18%;">Debêntures Lei 12.431 (CVM)</th>
                  <th style="width:11%; text-align:center;">Ações SPE</th>
                </tr>
              </thead>
              <tbody>
                ${filteredPlants.map((p, idx) => {
                  const pct = Math.min(100, Math.max(0, Number(p.curt_pct || 0)));
                  const reason = String(p.dominant_reason || 'ENE').toUpperCase();
                  const reasonCls = reason === 'REL' ? 'reason-rel' : (reason === 'CNF' ? 'reason-cnf' : 'reason-ene');
                  const cleanName = String(p.usina || '').replace(/^Conj\.\s*/i, '').trim();
                  const aneelUrl = `https://www.google.com/search?q=${encodeURIComponent(`"${cleanName}" ${p.uf || ''} energia controlador debêntures SPE ANEEL`)}`;
                  const isPfSpe = String(p.perfil_risco || '').includes('Project Finance');
                  const hasDeb = Number(p.debenture_vol_mm || 0) > 0;
                  return `
                    <tr>
                      <td style="text-align:center; font-family:var(--font-mono); font-weight:800; color:var(--text-muted);">${idx + 1}</td>
                      <td>
                        <strong style="color:var(--vk-forest); font-size:12.5px;">${escapeHtml(p.usina)}</strong>
                        <div style="font-family:var(--font-mono); font-size:10px; color:var(--text-muted);">
                          ${p.ceg && p.ceg !== 'N/D' ? `CEG: ${escapeHtml(p.ceg)}${p.spes_count > 1 ? ` (+${p.spes_count - 1} SPEs)` : ''}` : `${formatNumberBR(Math.round(p.curt_mwh || 0))} MWh cortados`}
                        </div>
                      </td>
                      <td>
                        <strong style="font-size:12px;">${escapeHtml(p.uf || '-')}</strong>
                        <span class="td-sector-pill" style="margin-left:3px; font-size:9.5px;">${escapeHtml(p.submercado || '-')}</span>
                      </td>
                      <td>
                        <span class="status-badge ${p.fonte === 'Solar' ? 'badge-prj' : 'badge-pre'}" style="margin-left:0;">${p.fonte === 'Solar' ? '☀️ Solar' : '💨 Eólica'}</span>
                      </td>
                      <td>
                        <strong style="font-size:11.5px; color:var(--vk-header-start); display:block;">${escapeHtml(p.operador_ons || 'Em mapeamento')}</strong>
                        <span style="font-family:var(--font-mono); font-size:10px; color:${isPfSpe ? '#92400E' : 'var(--text-muted)'}; font-weight:${isPfSpe ? '700' : '500'};">
                          ${p.potencia_mw ? `${Number(p.potencia_mw).toFixed(0)} MW • ` : ''}${escapeHtml(p.perfil_risco || 'SPE')}
                        </span>
                      </td>
                      <td>
                        <div style="display:flex; align-items:center;">
                          <span class="curtailment-severity-track"><span class="curtailment-severity-fill" style="width:${pct}%;"></span></span>
                          <strong style="font-family:var(--font-mono); font-size:11.5px; color:${pct >= 30 ? '#991B1B' : 'var(--vk-forest)'};">${pct.toFixed(1).replace('.', ',')}%</strong>
                        </div>
                        <div style="font-family:var(--font-mono); font-size:9.5px; color:var(--text-muted); margin-top:2px;">
                          <span class="reason-pill ${reasonCls}" style="padding:1px 5px; font-size:9px;">${escapeHtml(reason)} ${Number(p.dominant_reason_pct || 0)}%</span> &bull; ${Number(p.curt_mwmed || 0).toFixed(1).replace('.', ',')} MWm
                        </div>
                      </td>
                      <td style="text-align:right; font-family:var(--font-mono); font-weight:800; color:#991B1B;">R$ ${Number(p.est_rev_loss_mm || 0).toFixed(2).replace('.', ',')}M</td>
                      <td style="font-size:11px;">
                        ${hasDeb
                          ? `<strong style="color:#065F46; font-family:var(--font-mono);">R$ ${formatNumberBR(p.debenture_vol_mm)} MM</strong>
                             <div style="font-size:10px; color:var(--text-secondary); line-height:1.25;">${escapeHtml(String(p.debenture_emissor || '').slice(0, 38))}${p.agente_fiduciario ? ` • AF: ${escapeHtml(String(p.agente_fiduciario).split(' ')[0])}` : ''}</div>`
                          : `<span style="color:var(--text-muted); font-size:10.5px;">Project Finance BNDES/BNB ou Bilaterais</span>`}
                      </td>
                      <td style="text-align:center; white-space:nowrap;">
                        <div style="display:inline-flex; gap:4px;">
                          ${p.deal_id ? `<button type="button" class="btn-action" style="padding:3px 7px; font-size:10px;" onclick="openDossier(${Number(p.deal_id)})">Ficha</button>` : ''}
                          <button type="button" class="btn-solid" style="padding:3px 7px; font-size:10px;" onclick="openCalculatorForCurtailmentPlant(${idx})" title="Modelar impacto de ICSD e proposta para este complexo">⚡ Modelar</button>
                          <a href="${escapeHtml(aneelUrl)}" target="_blank" rel="noopener noreferrer" class="btn-action" style="text-decoration:none; padding:3px 6px; font-size:10px;" title="Consultar outorga e escrituras">↗</a>
                        </div>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>`
      }
    `;
  } else if (currentSubTab === 'pld_curtailment') {
    const topPlantsCount = Array.isArray(liveEnergyData?.top_curtailment_plants) ? liveEnergyData.top_curtailment_plants.length : 0;
    html += `
      ${topPlantsCount > 0 ? `
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; background:#ECEFE4; border:1px solid #C8CEB0; border-left:4px solid var(--vk-forest); border-radius:8px; padding:10px 14px; margin-bottom:14px;">
          <div style="font-size:12px; color:var(--vk-forest);">
            <strong>⚡ Radar por Complexo Gerador (ONS S3):</strong> ${topPlantsCount} usinas eólicas e solares com maior corte nos últimos 30 dias mapeadas com perda estimada de receita (R$ MM).
          </div>
          <button type="button" class="btn-solid" style="padding:5px 12px; font-size:11.5px;" onclick="selectSubTab('curtailment_usinas')">Ver Top ${topPlantsCount} Usinas em Curtailment →</button>
        </div>
      ` : ''}
      <div class="dashboard-grid" style="margin-bottom:22px;">
        <div class="chart-panel">
          <div class="chart-panel-header">
            <div>
              <h3>PLD Horário por Submercado (R$/MWh) — ${formatDateBR(displayDate)}</h3>
              <p>Spread horário entre Sudeste/CO, Nordeste, Sul e Norte e gatilhos de chamada de margem MCP</p>
            </div>
            <span class="chart-tag">CCEE / DESSEM PLD HORÁRIO</span>
          </div>
          <div class="chart-canvas-box" style="height:310px;"><canvas id="chartOnsPld"></canvas></div>
        </div>
        <div class="chart-panel">
          <div class="chart-panel-header">
            <div>
              <h3>Restrição Eólica &amp; Solar — Curtailment (${escapeHtml(selectedSinSubmarket)})</h3>
              <p>Constrained-off apurado pelo ONS (MW médios cortados por hora) e pressão sobre ICSD de debêntures</p>
            </div>
            <span class="chart-tag">ONS CONSTRAINED-OFF</span>
          </div>
          <div class="chart-canvas-box" style="height:310px;"><canvas id="chartOnsCurtailment"></canvas></div>
        </div>
      </div>
    `;
  } else if (currentSubTab !== 'pipeline_energia') {
    html += `
      <div class="chart-panel full-span" style="margin-bottom:22px;">
        <div class="chart-panel-header">
          <div>
            <h3 id="onsChartTitle">Geração por Fonte (MW) vs. Carga &amp; Hidrologia — ${escapeHtml(subCfg.label)}</h3>
            <p>Curva horária empilhada (Geração Hidráulica, Térmica, Nuclear, Eólica, Solar Centralizada e MMGD) confrontada com Carga Verificada ONS</p>
          </div>
          <span class="chart-tag">ONS / CCEE PERFIL HORÁRIO</span>
        </div>
        <div class="chart-canvas-box" style="height:340px;"><canvas id="chartOnsOperation"></canvas></div>
      </div>
    `;
  }

  html += `
    <div style="margin-top: 8px;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; flex-wrap:wrap; gap:10px;">
        <div>
          <h3 style="font-size:16.5px; font-weight:800; color:var(--vk-header-start);">
            Pipeline Integrado de Special Situations — Energia &amp; Infraestrutura (${energyDeals.length} Casos no Submercado)
          </h3>
          <p style="font-size:12px; color:var(--text-secondary);">
            Gatilhos setoriais críticos: Código da Debênture de Infraestrutura, Agente Fiduciário, Inadimplemento CCEE, Risco de Caducidade de Outorga e Corte de Rating por Curtailment/ICSD.
          </p>
        </div>
        <span class="status-badge badge-pre">PASSIVO SETORIAL: R$ ${formatNumberBR(energyDeals.reduce((s, d) => s + (d.passivo_mm || 0), 0))} MM</span>
      </div>

      <div class="cards-grid">
  `;

  energyDeals.forEach(item => {
    const em = item.energy_meta || {
      debenture_codigo: item.processo || 'Emissão Privada / Project Finance',
      agente_fiduciario: item.agentes_fiduciarios || 'Vórtx / Pentágono / Oliveira Trust',
      inadimplemento_ccee: 'Monitoramento MCP / CCEE',
      risco_caducidade: 'Concessão / Autorização ANEEL sob acompanhamento',
      corte_rating_curtailment: 'Pressão de ICSD por alavancagem operacional'
    };
    const b = getBadgeVisual(item);
    const outorgaSearchUrl = `https://www.google.com/search?q=${encodeURIComponent(item.empresa + ' ' + item.cnpj + ' ANEEL CCEE outorga debêntures')}`;

    html += `
      <div class="energy-deal-card">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; margin-bottom:8px;">
          <div>
            <strong style="font-size:14.5px; color:var(--vk-header-start); display:block;">${escapeHtml(item.empresa)}</strong>
            <span class="td-company-meta">${escapeHtml(item.cidade)}, ${escapeHtml(item.uf)} &bull; ${escapeHtml(item.cnpj)}</span>
          </div>
          <span class="status-badge ${b.cls}">${escapeHtml(item.subtipo_processo)}</span>
        </div>

        <div class="energy-trigger-grid">
          <div class="energy-trigger-item">
            <span>Debênture / Dívida Infra</span>
            <strong>${escapeHtml(em.debenture_codigo)}</strong>
          </div>
          <div class="energy-trigger-item">
            <span>Agente Fiduciário</span>
            <strong>${escapeHtml(em.agente_fiduciario)}</strong>
          </div>
          <div class="energy-trigger-item">
            <span>Status / Inadimplemento CCEE</span>
            <strong style="color:#9F1239;">${escapeHtml(em.inadimplemento_ccee)}</strong>
          </div>
          <div class="energy-trigger-item">
            <span>Risco de Caducidade (ANEEL/ARTESP)</span>
            <strong>${escapeHtml(em.risco_caducidade)}</strong>
          </div>
          <div class="energy-trigger-item" style="grid-column: 1 / -1; border-top:1px dashed var(--border-light); padding-top:6px;">
            <span>Corte de Rating / Curtailment / ICSD</span>
            <strong style="color:#92400E;">${escapeHtml(em.corte_rating_curtailment)}</strong>
          </div>
        </div>

        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; padding-top:8px; border-top:1px solid var(--border-light);">
          <div>
            <span style="font-family:var(--font-mono); font-size:12.5px; font-weight:800; color:var(--vk-header-start);">Passivo: ${escapeHtml(formatPassivoBR(item.passivo_mm))}</span>
            <span style="font-family:var(--font-mono); font-size:11px; color:var(--vk-teal); margin-left:8px; font-weight:700;">Score: ${formatScoreBR(item.score)}</span>
          </div>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            <a href="${escapeHtml(outorgaSearchUrl)}" target="_blank" rel="noopener noreferrer" class="btn-action" style="text-decoration:none; padding:5px 9px; font-size:10.5px;">
              Consultar Outorga ANEEL / CCEE ↗
            </a>
            <button class="btn-solid" style="padding:5px 11px; font-size:11px;" onclick="openDossier(${Number(item.id)})">Abrir Tear Sheet</button>
          </div>
        </div>
      </div>
    `;
  });

  html += `</div></div>`;
  container.innerHTML = html;

  if (currentSubTab !== 'pipeline_energia' && currentSubTab !== 'curtailment_usinas') {
    scheduleChartInit(() => initOnsStackedChart(subCfg), 30);
  }
}

function handleSinSubmarketChange(val) {
  selectedSinSubmarket = val;
  renderSectionContent();
  if (!liveEnergyData) {
    fetchEnergyMarketData(selectedSinSubmarket, selectedSinDate, false);
  }
}

function handleSinDateChange(val) {
  if (!val) return;
  userManuallySelectedSinDate = true;
  const resolved = resolveEffectiveSinDate(val);
  selectedSinDate = resolved;
  if (resolved !== val) {
    showToast(`Data ajustada para o dia operacional ONS disponível (${formatDateBR(resolved)}).`);
  }
  renderSectionContent();
  if (!liveEnergyData) {
    fetchEnergyMarketData(selectedSinSubmarket, selectedSinDate, false);
  }
}

function initOnsStackedChart(subCfg) {
  if (typeof Chart === 'undefined') return;
  const hours = Array.from({ length: 24 }, (_, i) => `${String(i).padStart(2, '0')}:00`);

  const destroyExistingCanvasChart = canvasEl => {
    if (!canvasEl) return;
    try {
      const existing = typeof Chart.getChart === 'function' ? Chart.getChart(canvasEl) : null;
      if (existing) existing.destroy();
    } catch (e) {}
  };

  if (currentSubTab === 'pld_curtailment') {
    const ctxPld = document.getElementById('chartOnsPld');
    if (ctxPld) {
      const pldSE = Array.isArray(subCfg.pld_se) && subCfg.pld_se.length === 24 ? subCfg.pld_se : ONS_SUBMARKET_SERIES.SE.pld_hora;
      const pldNE = Array.isArray(subCfg.pld_ne) && subCfg.pld_ne.length === 24 ? subCfg.pld_ne : ONS_SUBMARKET_SERIES.NE.pld_hora;
      const pldS  = Array.isArray(subCfg.pld_s)  && subCfg.pld_s.length === 24  ? subCfg.pld_s  : ONS_SUBMARKET_SERIES.S.pld_hora;
      const pldN  = Array.isArray(subCfg.pld_n)  && subCfg.pld_n.length === 24  ? subCfg.pld_n  : ONS_SUBMARKET_SERIES.N.pld_hora;
      destroyExistingCanvasChart(ctxPld);
      const pldChart = new Chart(ctxPld, {
        type: 'line',
        data: {
          labels: hours,
          datasets: [
            { label: 'PLD Sudeste/CO (R$/MWh)', data: pldSE, borderColor: '#063630', backgroundColor: 'rgba(6,54,48,0.1)', borderWidth: 2.5, pointRadius: 1.5, tension: 0.3 },
            { label: 'PLD Nordeste (R$/MWh)', data: pldNE, borderColor: '#D97706', backgroundColor: 'rgba(217,119,6,0.1)', borderWidth: 2.5, pointRadius: 1.5, tension: 0.3 },
            { label: 'PLD Sul (R$/MWh)', data: pldS, borderColor: '#0284C7', backgroundColor: 'rgba(2,132,199,0.1)', borderWidth: 2, borderDash: [5, 4], pointRadius: 1, tension: 0.3 },
            { label: 'PLD Norte (R$/MWh)', data: pldN, borderColor: '#7C3AED', backgroundColor: 'rgba(124,58,237,0.08)', borderWidth: 1.8, borderDash: [3, 3], pointRadius: 1, tension: 0.3 }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          scales: {
            y: {
              ticks: { font: { family: 'JetBrains Mono', size: 10 }, callback: v => `R$ ${Number(v).toLocaleString('pt-BR')}` }
            }
          }
        }
      });
      activeCharts.push(pldChart);
    }

    const ctxCurt = document.getElementById('chartOnsCurtailment');
    if (ctxCurt) {
      const curtEolica = Array.isArray(subCfg.curt_eolica) && subCfg.curt_eolica.length === 24
        ? subCfg.curt_eolica
        : ONS_SUBMARKET_SERIES.SIN.curt_eolica;
      const curtSolar = Array.isArray(subCfg.curt_solar) && subCfg.curt_solar.length === 24
        ? subCfg.curt_solar
        : ONS_SUBMARKET_SERIES.SIN.curt_solar;
      destroyExistingCanvasChart(ctxCurt);
      const curtChart = new Chart(ctxCurt, {
        type: 'bar',
        data: {
          labels: hours,
          datasets: [
            { label: 'Curtailment Eólico (MW Cortados)', data: curtEolica, backgroundColor: '#0284C7', stack: 'curt' },
            { label: 'Curtailment Solar UFVs (MW Cortados)', data: curtSolar, backgroundColor: '#D97706', stack: 'curt' }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          scales: {
            x: { stacked: true },
            y: {
              stacked: true,
              beginAtZero: true,
              ticks: { font: { family: 'JetBrains Mono', size: 10 }, callback: v => `${Number(v).toLocaleString('pt-BR')} MW` }
            }
          }
        }
      });
      activeCharts.push(curtChart);
    }
    return;
  }

  const ctx = document.getElementById('chartOnsOperation');
  if (!ctx) return;

  const geracaoTotal = hours.map((_, i) => subCfg.hidro[i] + subCfg.termica[i] + subCfg.nuclear[i] + subCfg.eolica[i] + subCfg.solar[i] + subCfg.mmgd[i]);
  const cargaVerificada = Array.isArray(subCfg.carga) && subCfg.carga.length === 24
    ? subCfg.carga
    : geracaoTotal;

  destroyExistingCanvasChart(ctx);
  const opChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: hours,
      datasets: [
        {
          label: 'Carga Verificada ONS (MW)',
          data: cargaVerificada,
          borderColor: '#042420',
          backgroundColor: 'transparent',
          borderWidth: 2.8,
          pointRadius: 2,
          fill: false,
          stack: 'carga_real',
          order: 1
        },
        {
          label: 'Geração Total Subsistema (MW)',
          data: geracaoTotal,
          borderColor: '#E11D48',
          backgroundColor: 'transparent',
          borderWidth: 2.0,
          borderDash: [6, 4],
          pointRadius: 0,
          fill: false,
          stack: 'geracao_tot',
          order: 2
        },
        {
          label: 'Geração Hidráulica',
          data: subCfg.hidro,
          backgroundColor: 'rgba(2, 132, 199, 0.55)',
          borderColor: '#0284C7',
          borderWidth: 1.2,
          pointRadius: 0,
          fill: true,
          stack: 'gen',
          tension: 0.3,
          order: 3
        },
        {
          label: 'Geração Térmica',
          data: subCfg.termica,
          backgroundColor: 'rgba(100, 116, 139, 0.60)',
          borderColor: '#475569',
          borderWidth: 1.2,
          pointRadius: 0,
          fill: true,
          stack: 'gen',
          tension: 0.3,
          order: 4
        },
        {
          label: 'Geração Nuclear',
          data: subCfg.nuclear,
          backgroundColor: 'rgba(124, 58, 237, 0.55)',
          borderColor: '#7C3AED',
          borderWidth: 1.2,
          pointRadius: 0,
          fill: true,
          stack: 'gen',
          tension: 0.3,
          order: 5
        },
        {
          label: 'Geração Eólica',
          data: subCfg.eolica,
          backgroundColor: 'rgba(16, 185, 129, 0.55)',
          borderColor: '#059669',
          borderWidth: 1.2,
          pointRadius: 0,
          fill: true,
          stack: 'gen',
          tension: 0.3,
          order: 6
        },
        {
          label: 'Geração Solar Centralizada',
          data: subCfg.solar,
          backgroundColor: 'rgba(245, 158, 11, 0.65)',
          borderColor: '#D97706',
          borderWidth: 1.2,
          pointRadius: 0,
          fill: true,
          stack: 'gen',
          tension: 0.3,
          order: 7
        },
        {
          label: 'Geração MMGD (Distribuída)',
          data: subCfg.mmgd,
          backgroundColor: 'rgba(165, 172, 130, 0.75)',
          borderColor: '#A5AC82',
          borderWidth: 1.2,
          pointRadius: 0,
          fill: true,
          stack: 'gen',
          tension: 0.3,
          order: 8
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          position: 'top',
          labels: { font: { family: 'Plus Jakarta Sans', size: 11, weight: '600' }, usePointStyle: true }
        }
      },
      scales: {
        x: { grid: { color: '#E2E8F0' }, ticks: { font: { family: 'JetBrains Mono', size: 10 } } },
        y: {
          stacked: true,
          grid: { color: '#E2E8F0' },
          ticks: { font: { family: 'JetBrains Mono', size: 10 }, callback: v => `${v.toLocaleString('pt-BR')} MW` }
        }
      }
    }
  });
  activeCharts.push(opChart);
}

// ==========================================================================
// 13. Filter Controls & Dropdown Handlers
// ==========================================================================
function setProcessFilter(proc) {
  currentProcessType = proc;
  currentPage = 1;
  document.querySelectorAll('.phase-chip').forEach(c => {
    c.classList.remove('active');
    c.setAttribute('aria-pressed', 'false');
  });
  const activeMap = {
    '': 'proc-all',
    'PRJ': 'proc-prj',
    'Cautelar / Pré-RJ': 'proc-cautelar',
    'PRE': 'proc-pre',
    'Falência / Liquidação': 'proc-falencia',
    'Tier 0': 'proc-tier0'
  };
  const targetBtn = document.getElementById(activeMap[proc] || 'proc-all');
  if (targetBtn) {
    targetBtn.classList.add('active');
    targetBtn.setAttribute('aria-pressed', 'true');
  }
  renderSectionContent();
  updateUrlHash();
}

function handleSearch(val) {
  searchTerm = normalizeTextNoAccents(val || '');
  currentPage = 1;
  if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
  searchDebounceTimer = setTimeout(() => {
    renderSectionContent();
    updateUrlHash();
  }, 180);
}

function handleUfChange(val) {
  currentUf = val;
  currentPage = 1;
  renderSectionContent();
  updateUrlHash();
}

function handleSetorChange(val) {
  currentSetor = val;
  currentPage = 1;
  renderSectionContent();
  updateUrlHash();
}

function handlePorteChange(val) {
  currentPorte = val;
  currentPage = 1;
  const minEl = document.getElementById('inputMinPassivo');
  const maxEl = document.getElementById('inputMaxPassivo');

  if (val === 'small' && minPassivoMM >= 30) {
    minPassivoMM = 0;
    if (minEl) minEl.value = '0';
    document.querySelectorAll('.quick-toggle-btn').forEach(b => {
      b.classList.remove('active');
      b.setAttribute('aria-pressed', 'false');
    });
    showToast('Piso ajustado para R$ 0 MM para exibir casos Sub-30M (< R$ 30 MM).');
  } else if (val === 'mid' && (minPassivoMM >= 100 || (maxPassivoMM !== null && maxPassivoMM < 30))) {
    minPassivoMM = 30;
    if (maxPassivoMM !== null && maxPassivoMM < 30) maxPassivoMM = null;
    if (minEl) minEl.value = '30';
    if (maxEl && maxPassivoMM === null) maxEl.value = '';
  } else if (val === 'upper' && (minPassivoMM >= 500 || (maxPassivoMM !== null && maxPassivoMM < 100))) {
    if (minPassivoMM >= 500) { minPassivoMM = 30; if (minEl) minEl.value = '30'; }
    if (maxPassivoMM !== null && maxPassivoMM < 100) { maxPassivoMM = null; if (maxEl) maxEl.value = ''; }
  } else if (val === 'large' && (minPassivoMM >= 1000 || (maxPassivoMM !== null && maxPassivoMM < 500))) {
    if (minPassivoMM >= 1000) { minPassivoMM = 30; if (minEl) minEl.value = '30'; }
    if (maxPassivoMM !== null && maxPassivoMM < 500) { maxPassivoMM = null; if (maxEl) maxEl.value = ''; }
  } else if (val === 'mega' && maxPassivoMM !== null && maxPassivoMM < 1000) {
    maxPassivoMM = null;
    if (maxEl) maxEl.value = '';
  }

  renderSubTabs();
  renderSectionContent();
  updateUrlHash();
}

function handleSortChange(val) {
  currentSort = val || DEFAULT_SORT;
  userHasCustomSort = true;
  currentPage = 1;
  renderSectionContent();
  updateUrlHash();
}

function setViewMode(mode) {
  viewMode = mode;
  const tblBtn = document.getElementById('btnViewTable');
  const grdBtn = document.getElementById('btnViewGrid');
  if (tblBtn) {
    tblBtn.classList.toggle('active', mode === 'table');
    tblBtn.setAttribute('aria-pressed', mode === 'table' ? 'true' : 'false');
  }
  if (grdBtn) {
    grdBtn.classList.toggle('active', mode === 'grid');
    grdBtn.setAttribute('aria-pressed', mode === 'grid' ? 'true' : 'false');
  }
  renderSectionContent();
}

function populateDropdownFilters() {
  const ufSelect = document.getElementById('selectUf');
  const setorSelect = document.getElementById('selectSetor');
  const mUfSelect = document.getElementById('mobileSelectUf');
  const mSetorSelect = document.getElementById('mobileSelectSetor');
  const ufs = [...new Set(DEALS_DATA.map(d => d.uf).filter(Boolean))].sort();
  const setores = [...new Set(DEALS_DATA.map(d => d.setor_macro).filter(Boolean))].sort();

  const ufOpts = '<option value="">Todas as UFs</option>' + ufs.map(u => `<option value="${escapeHtml(u)}" ${currentUf === u ? 'selected' : ''}>${escapeHtml(u)}</option>`).join('');
  const setorOpts = '<option value="">Todos os Macro-Setores</option>' + setores.map(s => `<option value="${escapeHtml(s)}" ${currentSetor === s ? 'selected' : ''}>${escapeHtml(s)}</option>`).join('');

  if (ufSelect) ufSelect.innerHTML = ufOpts;
  if (setorSelect) setorSelect.innerHTML = setorOpts;
  if (mUfSelect) mUfSelect.innerHTML = ufOpts;
  if (mSetorSelect) mSetorSelect.innerHTML = setorOpts;
}

// ==========================================================================
// MÓDULO 4: Calendário Tático Completo dos Casos Monitorados + Exportação .ICS
// ==========================================================================
function buildDynamicCalendarMonths() {
  const monthNamesPt = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  const brIso = getBrazilTodayIso();
  const [brY, brM] = brIso.split('-').map(Number);
  const baseYear = brY >= 2026 ? brY : 2026;
  const baseMonthIdx = brY >= 2026 ? Math.max(0, (brM - 1) - 1) : 9;
  const list = [];
  for (let i = 0; i < 6; i++) {
    const dt = new Date(baseYear, baseMonthIdx + i, 1);
    const y = dt.getFullYear();
    const mIdx = dt.getMonth();
    const key = `${y}-${String(mIdx + 1).padStart(2, '0')}`;
    const days = new Date(y, mIdx + 1, 0).getDate();
    const startDow = dt.getDay();
    list.push({
      key,
      label: `${monthNamesPt[mIdx]} ${y}`,
      days,
      startDow
    });
  }
  return list;
}

function renderPrazosSection(deals, container) {
  if (deals.length === 0) {
    container.innerHTML = `<div style="text-align:center; padding: 48px; color: var(--text-muted);">Nenhum prazo encontrado para o filtro selecionado.</div>`;
    return;
  }

  // Enrich calendar events for each deal with exact Date diff calculation
  const enrichedEvents = deals.map(d => {
    const cm = computeDynamicCalendarMeta(d);
    d.calendar_meta = cm;
    const parsed = parseThesisRegex(d.tese);
    let dataMarco = cm.data_marco_iso || '';
    let tipoMarco = cm.marco_label || cm.marco_principal || cm.tipo_marco || 'Prazo não mapeado';
    const hasRealDate = Boolean(dataMarco);
    const calcDays = hasRealDate ? calcDaysRemaining(dataMarco) : null;
    let diasRestantes = hasRealDate ? calcDays : null;
    const isFixed = Boolean(cm.is_fixed_edital) || hasScheduledAssemblyOrAuction(d);
    let urgencia = 'SEM DATA';
    if (hasRealDate && diasRestantes !== null) {
      urgencia = ((isFixed && diasRestantes <= 30) || diasRestantes <= 15) ? 'CRÍTICA' : ((isFixed || diasRestantes <= 40) ? 'ALTA' : 'MÉDIA');
    }
    return { deal: d, dataMarco, hasRealDate, tipoMarco, urgencia, diasRestantes, isFixed, gargalo: parsed.gargalo };
  }).filter(ev => {
    if (calFilterMarcoType === 'FIXO' && !ev.isFixed) return false;
    if (calFilterMarcoType === 'LEGAL' && ev.isFixed) return false;
    return true;
  }).sort((a, b) => {
    if (a.hasRealDate && !b.hasRealDate) return -1;
    if (!a.hasRealDate && b.hasRealDate) return 1;
    return String(a.dataMarco || '').localeCompare(String(b.dataMarco || ''));
  });

  const totalEventsCount = enrichedEvents.length;
  const critCount = enrichedEvents.filter(e => e.urgencia === 'CRÍTICA').length;
  const altaCount = enrichedEvents.filter(e => e.urgencia === 'ALTA').length;

  const visibleEvents = calFilterUrgency !== ''
    ? enrichedEvents.filter(ev => ev.urgencia === calFilterUrgency)
    : enrichedEvents;

  let filterBarHtml = `
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; background:var(--bg-subtle); border:1px solid var(--border-light); border-radius:8px; padding:12px 16px; margin-bottom:16px;">
      <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
        <span style="font-family:var(--font-mono); font-size:10px; font-weight:800; color:var(--text-muted); text-transform:uppercase;">Urgência:</span>
        <button type="button" class="phase-chip ${calFilterUrgency === '' ? 'active' : ''}" aria-pressed="${calFilterUrgency === '' ? 'true' : 'false'}" onclick="setCalUrgencyFilter('')">Todos (${totalEventsCount})</button>
        <button type="button" class="phase-chip ${calFilterUrgency === 'CRÍTICA' ? 'active' : ''}" aria-pressed="${calFilterUrgency === 'CRÍTICA' ? 'true' : 'false'}" onclick="setCalUrgencyFilter('CRÍTICA')">🔴 Crítica / Editais (${critCount})</button>
        <button type="button" class="phase-chip ${calFilterUrgency === 'ALTA' ? 'active' : ''}" aria-pressed="${calFilterUrgency === 'ALTA' ? 'true' : 'false'}" onclick="setCalUrgencyFilter('ALTA')">🟠 Alta (${altaCount})</button>
        <button type="button" class="phase-chip ${calFilterUrgency === 'MÉDIA' ? 'active' : ''}" aria-pressed="${calFilterUrgency === 'MÉDIA' ? 'true' : 'false'}" onclick="setCalUrgencyFilter('MÉDIA')">🟢 Monitoramento</button>
      </div>
      <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
        <button type="button" class="btn-solid" style="padding:6px 12px; font-size:11.5px;" onclick="exportCalendarICS()">
          📅 Exportar Todos os Prazos (.ics Outlook/Google)
        </button>
      </div>
    </div>
  `;

  if (currentSubTab === 'prazos_calendario' || currentSubTab === 'prazos_mensal') {
    const months = buildDynamicCalendarMonths();
    const mCfg = months.find(m => m.key === calSelectedMonth) || months[1] || months[0];
    calSelectedMonth = mCfg.key;

    let monthSwitchHtml = `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; flex-wrap:wrap; gap:10px;">
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          ${months.map(m => `
            <button type="button" class="quick-toggle-btn ${m.key === calSelectedMonth ? 'active' : ''}" aria-pressed="${m.key === calSelectedMonth ? 'true' : 'false'}" onclick="setCalMonth('${m.key}')">${m.label}</button>
          `).join('')}
        </div>
        <span style="font-family:var(--font-mono); font-size:11px; color:var(--vk-header-start); font-weight:700;">
          Clique em qualquer evento no calendário para abrir o Tear Sheet
        </span>
      </div>
    `;

    const dows = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
    let gridHtml = `<div class="cal-month-grid">`;
    dows.forEach(w => { gridHtml += `<div class="cal-dow-header">${w}</div>`; });

    for (let b = 0; b < mCfg.startDow; b++) {
      gridHtml += `<div class="cal-day-cell" style="background:#F8FAFC;"></div>`;
    }

    for (let day = 1; day <= mCfg.days; day++) {
      const dateIso = `${mCfg.key}-${String(day).padStart(2, '0')}`;
      const dayEvents = visibleEvents.filter(e => e.dataMarco === dateIso);
      const hasEv = dayEvents.length > 0;
      gridHtml += `
        <div class="cal-day-cell ${hasEv ? 'has-events' : ''}">
          <div class="cal-day-num">${String(day).padStart(2, '0')}/${mCfg.key.split('-')[1]}</div>
          ${dayEvents.map(ev => `
            <span class="cal-event-chip ${ev.urgencia === 'CRÍTICA' ? 'urgent' : ''}" role="button" tabindex="0" onclick="openDossier(${ev.deal.id})" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();openDossier(${ev.deal.id});}" title="${escapeHtml(ev.deal.empresa)} — ${escapeHtml(ev.tipoMarco)}">
              ${escapeHtml(ev.deal.empresa.substring(0, 18))}
            </span>
          `).join('')}
        </div>
      `;
    }
    gridHtml += `</div>`;
    container.innerHTML = filterBarHtml + monthSwitchHtml + gridHtml;
    return;
  }

  let html = filterBarHtml + `<div>`;
  visibleEvents.forEach(ev => {
    const d = ev.deal;
    const passivoDisplay = formatPassivoBR(d.passivo_mm);
    const b = getBadgeVisual(d);

    let pillCls = 'badge-upi';
    if (ev.urgencia === 'CRÍTICA') pillCls = 'badge-cautelar';
    else if (ev.urgencia === 'ALTA') pillCls = 'badge-prj';
    else if (!ev.hasRealDate) pillCls = 'badge-tier0';

    const diasText = !ev.hasRealDate || ev.diasRestantes === null
      ? 'sem data'
      : (ev.diasRestantes <= 0 ? 'VENCIDO / HOJE' : `Faltam ${ev.diasRestantes} ${ev.diasRestantes === 1 ? 'dia' : 'dias'}`);

    html += `
      <div class="timeline-row" onclick="openDossier(${d.id})">
        <div style="flex:1;">
          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:4px;">
            <span class="status-badge ${b.cls}">${escapeHtml(d.subtipo_processo)}</span>
            <span class="status-badge ${pillCls}">${escapeHtml(ev.urgencia)} &bull; ${diasText}</span>
            <strong style="font-size:14px; color:var(--vk-header-start);">${escapeHtml(d.empresa)}</strong>
            <span class="td-sector-pill">${escapeHtml(d.setor_macro)}</span>
          </div>
          <div style="font-size:12px; color:var(--vk-header-start); font-weight:700; margin-bottom:3px;">
            📌 Marco Concursal: ${escapeHtml(ev.tipoMarco)}
          </div>
          <div style="font-size:12px; color:var(--text-secondary); margin-bottom:4px;">
            <strong>Gargalo Imediato:</strong> ${escapeHtml(ev.gargalo)}
          </div>
          <div style="font-family:var(--font-mono); font-size:10.5px; color:var(--text-muted);">
            ${escapeHtml(d.cidade)}, ${escapeHtml(d.uf)} &bull; ${escapeHtml(d.tribunal)} &bull; Autos: ${escapeHtml(d.processo)}
          </div>
        </div>

        <div style="display:flex; align-items:center; gap:16px; flex-wrap:wrap;">
          <div style="text-align:right;">
            <div style="font-family:var(--font-mono); font-size:9.5px; color:var(--text-muted); text-transform:uppercase;">Último Movimento</div>
            <div style="font-family:var(--font-mono); font-size:12px; font-weight:700; color:var(--text-body);">${formatDateBR(d.data_evento)}</div>
          </div>
          <div style="text-align:right;">
            <div style="font-family:var(--font-mono); font-size:9.5px; color:var(--text-muted); text-transform:uppercase;">Data do Prazo / AGC</div>
            <div style="font-family:var(--font-mono); font-size:12.5px; font-weight:800; color:${ev.hasRealDate ? '#9F1239' : 'var(--text-muted)'};">${ev.hasRealDate ? formatDateBR(ev.dataMarco) : 'sem data'}</div>
          </div>
          <div style="text-align:right; min-width:100px;">
            <div style="font-family:var(--font-mono); font-size:9.5px; color:var(--text-muted); text-transform:uppercase;">Passivo</div>
            <div style="font-family:var(--font-mono); font-size:13px; font-weight:800; color:var(--vk-header-start);">${escapeHtml(passivoDisplay)}</div>
          </div>
          <button class="btn-action" onclick="event.stopPropagation(); exportSingleDealICS(${d.id})">📅 .ICS</button>
          <button class="btn-solid" style="padding:5px 10px; font-size:11px;">Tear Sheet</button>
        </div>
      </div>
    `;
  });
  html += `</div>`;
  container.innerHTML = html;
}

function setCalUrgencyFilter(u) {
  calFilterUrgency = u;
  renderSectionContent();
}

function setCalMonth(mKey) {
  calSelectedMonth = mKey;
  renderSectionContent();
}

function exportSingleDealICS(dealId) {
  const d = DEALS_DATA.find(x => x.id === dealId);
  if (!d) return;
  downloadICSFromDeals([d], `valknut_prazo_${d.id}.ics`);
}

function exportCalendarICS() {
  const deals = getFilteredDeals();
  if (deals.length === 0) {
    showToast('Nenhum prazo selecionado para exportar.');
    return;
  }
  downloadICSFromDeals(deals, `valknut_calendario_concursal_${ deals.length }_casos.ics`);
}

function escapeIcsText(str) {
  return String(str || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n|\r/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function downloadICSFromDeals(dealsList, filename) {
  let ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Valknut Special Situations//Calendario Concursal//PT-BR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH'
  ];

  const dtStamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

  let skippedNoDate = 0;
  dealsList.forEach(d => {
    const cm = computeDynamicCalendarMeta(d);
    const isoDate = normalizeIsoDateStr(cm.data_marco_iso, '');
    if (!isoDate) {
      skippedNoDate++;
      return;
    }
    const [yy, mm, dd] = isoDate.split('-').map(Number);
    const dtRaw = isoDate.replace(/-/g, '');
    const nextUtc = new Date(Date.UTC(yy || 2026, (mm || 1) - 1, (dd || 1) + 1));
    const dtEndRaw = `${nextUtc.getUTCFullYear()}${String(nextUtc.getUTCMonth() + 1).padStart(2, '0')}${String(nextUtc.getUTCDate()).padStart(2, '0')}`;
    const parsed = parseThesisRegex(d.tese);
    const summaryTxt = escapeIcsText(`[VALKNUT] ${d.empresa} — ${cm.marco_label || cm.tipo_marco || 'Prazo Concursal'} (${formatPassivoBR(d.passivo_mm)})`);
    const descTxt = escapeIcsText(`Empresa: ${d.empresa} (${d.cnpj})\nPassivo: ${formatPassivoBR(d.passivo_mm)}\nJuízo: ${d.tribunal} | Autos: ${d.processo}\nGargalo: ${parsed.gargalo}`);
    const locTxt = escapeIcsText(`${d.tribunal} - ${d.cidade}/${d.uf}`);
    ics.push(
      'BEGIN:VEVENT',
      `UID:valknut-deal-${d.id}-${dtRaw}@valknut.specialsits`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART;VALUE=DATE:${dtRaw}`,
      `DTEND;VALUE=DATE:${dtEndRaw}`,
      `SUMMARY:${summaryTxt}`,
      `DESCRIPTION:${descTxt}`,
      `LOCATION:${locTxt}`,
      'END:VEVENT'
    );
  });

  const exportedCount = dealsList.length - skippedNoDate;
  if (exportedCount <= 0) {
    showToast('Nenhum caso com data real de prazo para exportar (.ics).');
    return;
  }
  ics.push('END:VCALENDAR');
  const blob = new Blob([ics.join('\r\n')], { type: 'text/calendar;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast(`Calendário (.ics) exportado com ${exportedCount} ${exportedCount === 1 ? 'evento' : 'eventos'}${skippedNoDate > 0 ? ` (${skippedNoDate} sem data ignorados)` : ''}!`);
}

// ==========================================================================
// MÓDULO 1: Calculadora de Success Fee & Retainer (100% Digitável em %) + Waterfall + Quórum AGC + Benchmarks Setoriais + Pitch .PPTX
// ==========================================================================
let waterfallSplitPcts = {
  extra: 18,
  fiscal: 7,
  c1: 3,
  c2: 42,
  c3: 27,
  c4: 3
};

function getActiveModelingDeal() {
  if (selectedTier0CalcTarget) {
    return selectedTier0CalcTarget;
  }
  return DEALS_DATA.find(x => Number(x.id) === Number(selectedModelDealId)) || DEALS_DATA[0] || null;
}

function calibrateAdvisoryDefaultsForDeal(d) {
  if (!d) return;
  const passivo = Number(d.passivo_mm || 100);
  const mp = d.model_params || {};
  modelCustomPassivo = passivo;
  pitchCreditorExposureMM = Math.max(5, Math.round(passivo * 0.25));
  modelHaircutPct = typeof mp.haircut_estimado_pct === 'number' ? mp.haircut_estimado_pct : 55;
  modelSecondaryDiscountPct = typeof mp.desconto_secundario_pct === 'number' ? mp.desconto_secundario_pct : 35;
  const rawEv = mp.ev_estimado_mm ?? mp.ev_ativos_mm;
  const rawLiq = mp.liquidez_forcada_desconto_pct ?? mp.desagio_liquidacao_pct;
  modelEvAtivos = typeof rawEv === 'number' ? rawEv : Math.round(passivo * 0.55);
  modelLiqDiscountPct = typeof rawLiq === 'number' ? rawLiq : 40;
  modelRetainerOffsetPct = 50;

  const sc = mp.split_classes || mp.classes_pct || {};
  const rec = reconcileSixBucketSplit({
    extra: sc.extraconcursal_pct ?? sc.extraconcursal_fiduciario ?? 18,
    fiscal: sc.fiscal_pct ?? sc.fiscal_tributario ?? 7,
    c1: sc.classe_i_pct ?? sc.c1_trabalhista ?? 3,
    c2: sc.classe_ii_pct ?? sc.c2_garantia_real ?? 42,
    c3: sc.classe_iii_pct ?? sc.c3_quirografario ?? 27,
    c4: sc.classe_iv_pct ?? sc.c4_me_epp ?? 3
  });
  waterfallSplitPcts = {
    extra: rec.extra,
    fiscal: rec.fiscal,
    c1: rec.c1,
    c2: rec.c2,
    c3: rec.c3,
    c4: rec.c4
  };

  if (passivo >= 2000) {
    pitchRetainerMensal = 180;
    pitchSuccessFeePct = 1.25;
    modelMandateMonths = 14;
  } else if (passivo >= 500) {
    pitchRetainerMensal = 120;
    pitchSuccessFeePct = 1.75;
    modelMandateMonths = 12;
  } else if (passivo >= 150) {
    pitchRetainerMensal = 75;
    pitchSuccessFeePct = 2.50;
    modelMandateMonths = 10;
  } else {
    pitchRetainerMensal = 45;
    pitchSuccessFeePct = 3.25;
    modelMandateMonths = 8;
  }

  if (d.strategy_id === 'watchdog') {
    modelFeeBasis = 'credito_recuperado';
    pitchMandateType = 'Creditor-Side & Watchdog Independente';
    pitchTargetRecipient = 'Comitê de Credores Institucionais / Sindicato Bancário';
  } else if (d.strategy_id === 'dip') {
    modelFeeBasis = 'passivo_total';
    pitchMandateType = 'Estruturação de DIP Financing & M&A Distressed (UPI)';
    pitchTargetRecipient = 'Conselho de Administração & Investidores Special Situations';
  } else {
    modelFeeBasis = 'haircut_economia';
    pitchMandateType = 'Debtor-Side / Financial Advisory & Turnaround (RJ/PRE)';
    pitchTargetRecipient = 'Acionistas Controladores & Diretoria Financeira (CFO)';
  }

  modelDipTargetMM = Math.max(10, Math.round(Number(d.model_params?.dip_necessidade_mm || passivo * 0.12)));
  modelUpiTargetMM = Math.max(15, Math.round(Number(d.model_params?.upi_valuation_estimado_mm || passivo * 0.35)));

  // Calibra automaticamente simuladores de 13 Semanas e ICSD/PGFN para o porte real do caso
  sim13wState.caixaInicialMM = Math.max(5, Math.round(passivo * 0.045 * 10) / 10);
  sim13wState.geracaoOperSemMM = Math.max(0.8, Math.round(passivo * 0.0075 * 10) / 10);
  sim13wState.servicoDividaSemMM = Math.max(1.2, Math.round(passivo * 0.0105 * 10) / 10);
  sim13wState.dipChequeMM = modelDipTargetMM;
  sim13wState.valorColateralDipMM = Math.round(modelDipTargetMM * 2.0);

  simIcsdState.ebitdaNormMM = Math.max(12, Math.round(passivo * 0.14));
  simIcsdState.capexManutMM = Math.max(3, Math.round(passivo * 0.032));
}

function computeAdvisoryFeeMetrics() {
  const passivoMM = Math.max(1, Number(modelCustomPassivo || 100));
  const haircutPct = Math.min(99, Math.max(0, Number(modelHaircutPct || 0)));
  const npvGainPct = Math.min(95, Math.max(5, Number(modelNpvGainPct || 42)));
  const recupPct = Math.max(0, Number((100 - haircutPct).toFixed(2)));
  const economiaMM = (passivoMM * haircutPct) / 100.0;
  const economiaVplMM = (passivoMM * npvGainPct) / 100.0;
  const creditoRecupMM = (passivoMM * recupPct) / 100.0;
  const creditorExposureMM = Math.max(1, Number(pitchCreditorExposureMM || Math.round(passivoMM * 0.25)));
  const creditorRecoveredMM = (creditorExposureMM * recupPct) / 100.0;

  let baseCalculoMM = passivoMM;
  let baseLabel = 'Passivo Total Reestruturado (Debtor-Side)';
  let baseShortLabel = 'Passivo Total';
  if (modelFeeBasis === 'haircut_economia') {
    baseCalculoMM = economiaMM;
    baseLabel = `Economia Nominal de Dívida Obtida (Haircut ${haircutPct}%)`;
    baseShortLabel = `Economia Nominal (${haircutPct}%)`;
  } else if (modelFeeBasis === 'vpl_reducao') {
    baseCalculoMM = economiaVplMM;
    baseLabel = `Ganho em VPL / Desconto Econômico de Alongamento (${npvGainPct}% VPL)`;
    baseShortLabel = `Economia em VPL (${npvGainPct}%)`;
  } else if (modelFeeBasis === 'credito_recuperado') {
    baseCalculoMM = creditorRecoveredMM;
    baseLabel = `Crédito Recuperado pelo Credor (${recupPct}% s/ Exposição R$ ${formatNumberBR(creditorExposureMM)}M)`;
    baseShortLabel = `Créd. Recuperado (${recupPct}%)`;
  }

  const retainerMensalMil = Math.max(0, Number(pitchRetainerMensal || 0));
  const signingFeeMil = Math.max(0, Number(modelSigningFeeMil || 0));
  const mesesMandato = Math.max(1, Number(modelMandateMonths || 12));
  const retainerTotalMM = ((retainerMensalMil * mesesMandato) + signingFeeMil) / 1000.0;

  let successFeePct = Math.max(0, Number(pitchSuccessFeePct || 0));
  let successBrutoMM = 0;

  if (modelUseRatchet && (modelFeeBasis === 'haircut_economia' || modelFeeBasis === 'vpl_reducao')) {
    const effRedPct = modelFeeBasis === 'vpl_reducao' ? npvGainPct : haircutPct;
    const t1MM = passivoMM * (Math.min(30, effRedPct) / 100.0);
    const t2MM = passivoMM * (Math.max(0, Math.min(50, effRedPct) - 30) / 100.0);
    const t3MM = passivoMM * (Math.max(0, effRedPct - 50) / 100.0);
    successBrutoMM = (t1MM * (Number(modelRatchetT1Pct || 1.5) / 100.0))
      + (t2MM * (Number(modelRatchetT2Pct || 2.5) / 100.0))
      + (t3MM * (Number(modelRatchetT3Pct || 3.5) / 100.0));
    successFeePct = baseCalculoMM > 0 ? (successBrutoMM / baseCalculoMM) * 100.0 : successFeePct;
  } else {
    successBrutoMM = (baseCalculoMM * successFeePct) / 100.0;
  }

  const offsetPct = Math.min(100, Math.max(0, Number(modelRetainerOffsetPct || 0)));
  const offsetDeduzidoMM = Math.min(successBrutoMM, retainerTotalMM * (offsetPct / 100.0));
  const successLiquidoCoreMM = Math.max(0, successBrutoMM - offsetDeduzidoMM);

  const dipFeeMM = (Math.max(0, Number(modelDipTargetMM || 0)) * Math.max(0, Number(modelDipFeePct || 0))) / 100.0;
  const upiFeeMM = (Math.max(0, Number(modelUpiTargetMM || 0)) * Math.max(0, Number(modelUpiFeePct || 0))) / 100.0;
  const tranchesExtrasMM = dipFeeMM + upiFeeMM;
  const successLiquidoMM = successLiquidoCoreMM + tranchesExtrasMM;

  const milestoneStandstillPct = Math.min(60, Math.max(0, Number(modelMilestoneStandstillPct || 25)));
  const successNoStandstillMM = successLiquidoCoreMM * (milestoneStandstillPct / 100.0);
  const successNaHomologacaoMM = Math.max(0, successLiquidoCoreMM - successNoStandstillMM);

  const totalHonorariosMM = retainerTotalMM + successLiquidoMM;
  const refExposureForTakeRate = modelFeeBasis === 'credito_recuperado' ? creditorExposureMM : passivoMM;
  const takeRatePassivoPct = refExposureForTakeRate > 0 ? (totalHonorariosMM / refExposureForTakeRate) * 100.0 : 0;
  const shareVariavelPct = totalHonorariosMM > 0 ? Math.round((successLiquidoMM / totalHonorariosMM) * 100) : 0;
  const shareFixoPct = 100 - shareVariavelPct;
  const valueCreatedForRoi = modelFeeBasis === 'credito_recuperado'
    ? creditorRecoveredMM
    : (modelFeeBasis === 'vpl_reducao' ? economiaVplMM : economiaMM);
  const roiClienteEconomia = totalHonorariosMM > 0 ? (valueCreatedForRoi / totalHonorariosMM) : 0;

  return {
    passivoMM,
    creditorExposureMM,
    creditorRecoveredMM,
    haircutPct,
    npvGainPct,
    recupPct,
    economiaMM,
    economiaVplMM,
    creditoRecupMM,
    baseCalculoMM,
    baseLabel,
    baseShortLabel,
    retainerMensalMil,
    signingFeeMil,
    mesesMandato,
    retainerTotalMM,
    successFeePct,
    successBrutoMM,
    offsetPct,
    offsetDeduzidoMM,
    dipFeeMM,
    upiFeeMM,
    tranchesExtrasMM,
    milestoneStandstillPct,
    successNoStandstillMM,
    successNaHomologacaoMM,
    successLiquidoMM,
    totalHonorariosMM,
    takeRatePassivoPct,
    shareVariavelPct,
    shareFixoPct,
    roiClienteEconomia
  };
}

function selectDealForCalculator(dealId) {
  if (dealId === 'tier0') return;
  selectedTier0CalcTarget = null;
  selectedModelDealId = Number(dealId);
  const d = DEALS_DATA.find(x => x.id === selectedModelDealId);
  if (d) {
    calibrateAdvisoryDefaultsForDeal(d);
  }
  renderSectionContent();
}

function openCalculatorForDeal(dealId) {
  closeModal();
  selectedTier0CalcTarget = null;
  selectedModelDealId = Number(dealId);
  const d = DEALS_DATA.find(x => x.id === selectedModelDealId);
  if (d) calibrateAdvisoryDefaultsForDeal(d);
  switchMainSection('precificacao', 'calc_haircut');
  showToast('Caso carregado na Calculadora de Honorários & Tranches!');
}

function openMandateLetterForDeal(dealId) {
  closeModal();
  selectedTier0CalcTarget = null;
  selectedModelDealId = Number(dealId);
  const d = DEALS_DATA.find(x => x.id === selectedModelDealId);
  if (d) calibrateAdvisoryDefaultsForDeal(d);
  switchMainSection('precificacao', 'mandate_letter');
  showToast('Minuta de Carta-Proposta / Term Sheet (A4) gerada para o caso!');
}

function openCalculatorForTier0(idx) {
  const t0 = Array.isArray(LIVE_TIER0_DATA) ? LIVE_TIER0_DATA[idx] : null;
  if (!t0) return;
  closeModal();
  const ufMatch = String(t0.regiao || 'SP').match(/\b([A-Z]{2})\b/);
  const passivoNum = Math.max(10, Number(t0.passivo_mm || 150));
  const cleanVetores = String(t0.vetores || '').replace(/\r?\n/g, ' • ').trim();
  const todayIso = getBrazilTodayIso();

  selectedTier0CalcTarget = {
    id: 'tier0',
    empresa: t0.empresa || 'Alvo Radar Preditivo Tier 0',
    cnpj: t0.cnpj || 'Em apuração (Tier 0)',
    setor_macro: t0.setor_macro || 'Indústria & Manufatura',
    uf: ufMatch ? ufMatch[1] : 'SP',
    cidade: String(t0.regiao || 'São Paulo').split('/')[0].split('(')[0].trim() || 'São Paulo',
    tribunal: 'Radar Pré-Concursal (Fase Antecedente — Sem RJ Ajuizada)',
    processo: t0.fontes || 'Monitoramento Forense Antecedente',
    fase: 'Sinal Precursor (Tier 0)',
    tier: 'Tier 0',
    score: Number(t0.score || 9.0),
    tipo_processo: 'Tier 0',
    subtipo_processo: `Tier 0 (${t0.janela || '30-60 dias'})`,
    passivo_mm: passivoNum,
    data_evento: todayIso,
    data_adicao: todayIso,
    credores: t0.tese || 'Credores Financeiros & Mercado de Capitais',
    perfil_passivo: t0.fontes || 'Bancário + Mercado de Capitais',
    agentes_fiduciarios: 'Monitoramento Preventivo CVM / Escrituras',
    securitizadoras: 'Sem securitizadora reportada',
    advocacia: 'Mandato Preventivo em Prospecção',
    aj: 'Não aplicável (Fase Pré-Processual)',
    proximas_acoes: `Abordagem confidencial na janela antecedente (${t0.janela || '30-60 dias'}) para diagnóstico de liquidez, standstill e mediação pré-processual.`,
    tese: `(1) Contexto e Causa da Crise: ${cleanVetores || ' Deterioração de liquidez capturada por sinais antecedentes.'} (2) Gargalo Imediato: Janela crítica de ${t0.janela || '30-60 dias'} sob pressão de ${t0.fontes || 'dívida bancária e mercado de capitais'}. (3) Tese de Mandato: Estruturação preventiva de standstill / reperfilamento extrajudicial junto a ${t0.tese || 'credores financeiros'}.`,
    descricao_empresa: cleanVetores || 'Companhia monitorada preventivamente pelo Radar Forense Tier 0.',
    bancos_credores: t0.tese || 'Credores Financeiros & Mercado de Capitais',
    model_params: {
      haircut_estimado_pct: 42,
      desconto_secundario_pct: 32,
      ev_estimado_mm: Math.round(passivoNum * 0.62),
      liquidez_forcada_desconto_pct: 38,
      split_classes: { extraconcursal_pct: 20, fiscal_pct: 10, classe_i_pct: 4, classe_ii_pct: 36, classe_iii_pct: 27, classe_iv_pct: 3 }
    }
  };
  calibrateAdvisoryDefaultsForDeal(selectedTier0CalcTarget);
  modelCustomPassivo = passivoNum;
  modelHaircutPct = 42;
  modelFeeBasis = 'haircut_economia';
  modelMandateMonths = 9;
  modelRetainerOffsetPct = 50;
  pitchMandateType = 'Turnaround Pré-Concursal & Mediação Antecedente (Tier 0)';
  pitchTargetRecipient = 'Acionistas Controladores & Sindicato de Credores';
  pitchRetainerMensal = Math.max(65, Math.min(220, Math.round(modelCustomPassivo * 0.35)));
  pitchSuccessFeePct = 2.0;
  switchMainSection('precificacao', 'calc_haircut');
  showToast(`Alvo Tier 0 carregado na Calculadora: ${t0.empresa} (R$ ${formatNumberBR(t0.passivo_mm)} MM)!`);
}

function openCalculatorForCvmLead(leadId) {
  const leads = Array.isArray(liveLeadsData?.tier0_leads) ? liveLeadsData.tier0_leads : [];
  const lead = leads.find(x => String(x.id) === String(leadId));
  if (!lead) return;
  closeModal();
  const qsa = getQsaForCnpj(lead.cnpj);
  const itrDebt = Number(lead.itr_metrics?.divida_bruta_mm || 0);
  const craDebt = Number(lead.exposicao_cra_cri_mm || 0);
  const estPassivo = Number(lead.deal_passivo_mm || 0) > 0
    ? Number(lead.deal_passivo_mm)
    : (itrDebt > 0 ? Math.round(itrDebt) : (craDebt > 0 ? Math.round(craDebt * 1.25) : (Math.max(120, Math.min(1800, Math.round((Number(lead.capital_social || 0) / 1e6) * 1.1) || 250)))));
  const todayIso = getBrazilTodayIso();

  selectedTier0CalcTarget = {
    id: 'tier0',
    empresa: lead.empresa,
    cnpj: lead.cnpj || 'CVM / Em apuração',
    setor_macro: (qsa && qsa.cnae) ? qsa.cnae.slice(0, 48) : 'Mercado de Capitais / Special Situations',
    uf: lead.uf || (qsa && qsa.uf) || 'SP',
    cidade: lead.municipio || (qsa && qsa.municipio) || 'São Paulo',
    tribunal: `Radar Pré-Mídia Oficial (${lead.source || 'CVM 2026'})`,
    processo: `${lead.categoria_cvm || 'CVM'} (${lead.data_entrega || todayIso})`,
    fase: `Sinal Pré-Mídia — ${lead.signal_type}`,
    tier: 'Tier 0 (CVM)',
    score: Math.min(9.9, VK ? VK.normalizeFitTo10(lead.fit_score || 8.5) : 8.5),
    fit_score: VK ? VK.normalizeFitTo10(lead.fit_score || 8.5) : 8.5,
    fit_tier: (VK ? VK.normalizeFitTo10(lead.fit_score || 8.5) : 8.5) >= 7.8 ? 'Alta Aderência' : 'Aderente',
    fit_reasons: [lead.source || 'CVM 2026', lead.signal_type, !lead.in_pipeline ? 'Lead Inédito Pré-Mídia' : 'Em Monitoramento'],
    tipo_processo: 'Tier 0',
    subtipo_processo: lead.signal_type,
    passivo_mm: estPassivo,
    data_evento: lead.data_entrega || todayIso,
    data_adicao: todayIso,
    credores: lead.securitizadora ? `Investidores de CRA/CRI (${lead.securitizadora}) e Bancos` : 'Debenturistas, Agentes Fiduciários, Bancos Relacionais e Investidores Institucionais',
    perfil_passivo: `${lead.categoria_cvm || 'Emissão CVM'} — ${lead.assunto}`,
    agentes_fiduciarios: lead.agente_fiduciario || 'Monitoramento via Escrituras & Atas AGD CVM',
    securitizadoras: lead.securitizadora || 'Mercado de Capitais (Debêntures / CRI / CRA)',
    advocacia: 'Mandato Preventivo em Prospecção',
    aj: 'Não aplicável (Fase Pré-Processual / CVM)',
    proximas_acoes: `Abordagem estruturada na janela de ${lead.signal_type}: diagnóstico de caixa de 13 semanas, standstill com fiduciários/securitizadoras e reperfilamento preventivo.`,
    tese: `(1) Contexto e Causa da Crise: Sinal oficial CVM (${lead.data_entrega}) classificado em ${lead.signal_type}: ${lead.assunto}. (2) Gargalo Imediato: Pressão de liquidez de curto prazo e covenants/amortizações iminentes antes do ajuizamento concursal. (3) Tese de Mandato: Assessoria financeira independente em renegociação estruturada, waiver/PIK, funding DIP/ponte ou carve-out de ativos non-core.`,
    descricao_empresa: `${lead.empresa} — companhia monitorada via ${lead.source || 'CVM 2026'} (${lead.signal_type}). ${qsa && qsa.cnae ? `Atividade principal: ${qsa.cnae}.` : ''}`,
    model_params: {
      haircut_estimado_pct: 38,
      desconto_secundario_pct: 28,
      ev_estimado_mm: Math.round(estPassivo * 0.72),
      liquidez_forcada_desconto_pct: 35,
      split_classes: { extraconcursal_pct: 22, fiscal_pct: 8, classe_i_pct: 4, classe_ii_pct: 38, classe_iii_pct: 25, classe_iv_pct: 3 }
    }
  };
  calibrateAdvisoryDefaultsForDeal(selectedTier0CalcTarget);
  modelCustomPassivo = estPassivo;
  modelHaircutPct = 38;
  modelFeeBasis = 'haircut_economia';
  modelMandateMonths = 9;
  modelRetainerOffsetPct = 50;
  pitchMandateType = 'Debtor-Side / Financial Advisory & Turnaround (RJ/PRE)';
  pitchTargetRecipient = 'Diretoria Financeira (CFO), Conselho de Administração & Credores';
  pitchRetainerMensal = Math.max(70, Math.min(220, Math.round(modelCustomPassivo * 0.12)));
  pitchSuccessFeePct = 2.25;
  switchMainSection('precificacao', 'pitch_pptx');
  showToast(`Lead pré-mídia carregado no Estúdio de Pitch (.pptx + 16:9): ${lead.empresa}!`);
}

function openPitchGeneratorForDeal(dealId) {
  closeModal();
  selectedTier0CalcTarget = null;
  selectedModelDealId = Number(dealId);
  const d = DEALS_DATA.find(x => x.id === selectedModelDealId);
  if (d) calibrateAdvisoryDefaultsForDeal(d);
  switchMainSection('precificacao', 'pitch_pptx');
  showToast('Caso carregado no Estúdio de Pitch (.pptx + Live 16:9)!');
}

function buildFeeCalculatorRightPaneHtml(m) {
  const feeRateScenarios = [1.0, 1.5, 2.0, 2.5, 3.0, 3.5, 4.0, 5.0];
  const takeRateLabel = modelFeeBasis === 'credito_recuperado' ? 's/ Exposição Credor' : 's/ Passivo Total';
  const refDenom = modelFeeBasis === 'credito_recuperado' ? m.creditorExposureMM : m.passivoMM;
  return `
    <div class="calc-results-strip">
      <div class="calc-res-card">
        <div class="calc-res-label result-kpi-label">Retainer + Signing Fixo</div>
        <div class="calc-res-val">R$ ${m.retainerTotalMM.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}M</div>
        <div class="calc-res-sub">R$ ${m.retainerMensalMil}k &times; ${m.mesesMandato}m${m.signingFeeMil > 0 ? ` + R$ ${m.signingFeeMil}k D+0` : ''} (${m.shareFixoPct}%)</div>
      </div>
      <div class="calc-res-card">
        <div class="calc-res-label result-kpi-label">${modelUseRatchet ? 'Success Ratchet Progressivo' : `Success Bruto (${m.successFeePct.toFixed(2).replace('.', ',')}%)`}</div>
        <div class="calc-res-val">R$ ${m.successBrutoMM.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}M</div>
        <div class="calc-res-sub">Base: R$ ${m.baseCalculoMM.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}M (${escapeHtml(m.baseShortLabel)})</div>
      </div>
      <div class="calc-res-card">
        <div class="calc-res-label result-kpi-label">Êxito Líquido + Tranches DIP/UPI</div>
        <div class="calc-res-val" style="color:var(--vk-teal);">R$ ${m.successLiquidoMM.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}M</div>
        <div class="calc-res-sub">Offset (&minus;R$ ${m.offsetDeduzidoMM.toFixed(2).replace('.', ',')}M)${m.tranchesExtrasMM > 0 ? ` + DIP/UPI R$ ${m.tranchesExtrasMM.toFixed(2).replace('.', ',')}M` : ''}</div>
      </div>
      <div class="calc-res-card" style="border-top:3px solid #065F46;">
        <div class="calc-res-label result-kpi-label">Honorários Totais &amp; ROI Cliente</div>
        <div class="calc-res-val" style="color:#065F46;">R$ ${m.totalHonorariosMM.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}M</div>
        <div class="calc-res-sub">Take Rate: <strong>${m.takeRatePassivoPct.toFixed(2).replace('.', ',')}%</strong> &bull; <strong style="color:#065F46;">ROI Cliente: ${m.roiClienteEconomia.toFixed(1).replace('.', ',')}x</strong></div>
      </div>
    </div>

    <div style="background:#ECEFE4; border:1px solid #C8CEB0; border-left:4px solid #063630; border-radius:6px; padding:9px 14px; margin-bottom:14px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; font-size:11.5px;">
      <div>
        <strong style="color:var(--vk-forest);"> Marcos de Desembolso do Êxito &amp; Proteção Art. 84 LRF:</strong>
        <span>${m.milestoneStandstillPct}% no Standstill/Protocolo (<strong>R$ ${m.successNoStandstillMM.toFixed(2).replace('.', ',')}M</strong>) + ${100 - m.milestoneStandstillPct}% na Homologação (<strong>R$ ${m.successNaHomologacaoMM.toFixed(2).replace('.', ',')}M</strong>)${m.tranchesExtrasMM > 0 ? ` + Tranches DIP/UPI no Closing (<strong>R$ ${m.tranchesExtrasMM.toFixed(2).replace('.', ',')}M</strong>)` : ''}.</span>
      </div>
      <div style="display:flex; gap:6px;">
        <button type="button" class="btn-action" style="padding:4px 10px; font-size:11px;" onclick="selectSubTab('mandate_letter')">📝 Gerar Carta-Proposta A4</button>
        <button type="button" class="btn-solid" style="padding:4px 10px; font-size:11px;" onclick="selectSubTab('pitch_pptx')">📊 Abrir Estúdio .PPTX</button>
      </div>
    </div>

    <div class="dashboard-grid" style="margin-bottom:0;">
      <div class="chart-panel">
        <div class="chart-panel-header">
          <div>
            <h3>Composição da Remuneração da Assessoria (R$ MM)</h3>
            <p>Fixo Acumulado vs. Success Bruto, Offset, Tranches (DIP/UPI) e Honorários Totais</p>
          </div>
          <span class="chart-tag">ROI ${m.roiClienteEconomia.toFixed(1).replace('.', ',')}x P/ CLIENTE</span>
        </div>
        <div class="chart-canvas-box" style="height:245px;"><canvas id="chartSimpleRecovery"></canvas></div>
      </div>

      <div class="chart-panel">
        <div class="chart-panel-header">
          <div>
            <h3>Matriz de Sensibilidade de Success Fee (${escapeHtml(m.baseShortLabel)})</h3>
            <p>Simulação de honorários totais líquidos e múltiplo de ROI de economia p/ o cliente</p>
          </div>
          <span class="chart-tag">BENCHMARK MANDATO</span>
        </div>
        <div class="table-wrap" style="max-height:245px; overflow-y:auto;">
          <table class="clean-table" style="font-size:11.5px;">
            <thead>
              <tr>
                <th>Taxa (%)</th>
                <th style="text-align:right;">Success Líq.</th>
                <th style="text-align:right;">Fee Total (+DIP/UPI)</th>
                <th style="text-align:right;">Take Rate</th>
                <th style="text-align:right;">ROI Cliente</th>
              </tr>
            </thead>
            <tbody>
              ${feeRateScenarios.map(rate => {
                const sBruto = (m.baseCalculoMM * rate) / 100.0;
                const sDed = Math.min(sBruto, m.retainerTotalMM * (m.offsetPct / 100.0));
                const sLiq = Math.max(0, sBruto - sDed) + m.tranchesExtrasMM;
                const totFee = m.retainerTotalMM + sLiq;
                const effPct = refDenom > 0 ? (totFee / refDenom) * 100.0 : 0;
                const roiX = totFee > 0 ? (m.economiaMM / totFee) : 0;
                const isCurrent = Math.abs(rate - m.successFeePct) < 0.22;
                return `
                  <tr style="${isCurrent ? 'background:#DCE7E7; font-weight:700;' : ''}">
                    <td style="font-family:var(--font-mono);">${rate.toFixed(2).replace('.', ',')}%</td>
                    <td style="text-align:right; font-family:var(--font-mono); color:var(--vk-teal);">R$ ${sLiq.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}M</td>
                    <td style="text-align:right; font-family:var(--font-mono); color:#065F46; font-weight:800;">R$ ${totFee.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}M</td>
                    <td style="text-align:right; font-family:var(--font-mono);">${effPct.toFixed(2).replace('.', ',')}%</td>
                    <td style="text-align:right; font-family:var(--font-mono); font-weight:700; color:#065F46;">${roiX.toFixed(1).replace('.', ',')}x</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

function drawFeeCalculatorChart(m) {
  if (typeof Chart === 'undefined') return;
  const ctx = document.getElementById('chartSimpleRecovery');
  if (ctx) {
    createManagedChart(ctx, {
      type: 'bar',
      data: {
        labels: [
          `Fixo (${m.mesesMandato}m)`,
          `Success Bruto`,
          `Offset (-${m.offsetPct}%)`,
          `DIP + UPI Fee`,
          `Honorários Totais`
        ],
        datasets: [{
          label: 'R$ MM',
          data: [
            Number(m.retainerTotalMM.toFixed(2)),
            Number(m.successBrutoMM.toFixed(2)),
            Number(m.offsetDeduzidoMM.toFixed(2)),
            Number(m.tranchesExtrasMM.toFixed(2)),
            Number(m.totalHonorariosMM.toFixed(2))
          ],
          backgroundColor: ['#38686A', '#A5AC82', '#9F1239', '#D97706', '#063630'],
          borderRadius: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          y: { grid: { color: '#E2E8F0' }, ticks: { font: { family: 'JetBrains Mono', size: 10 } } },
          x: { grid: { display: false }, ticks: { font: { family: 'Plus Jakarta Sans', size: 10.5, weight: '700' } } }
        }
      }
    });
  }
}

function parseNonDestructiveDecimal(rawVal) {
  if (rawVal === null || rawVal === undefined) return null;
  const s = String(rawVal).trim().replace(',', '.');
  if (!s || s === '-' || s === '.' || s.endsWith('.')) return null;
  const parsed = parseFloat(s);
  return isNaN(parsed) ? null : parsed;
}

function updateSimpleCalcLive(field, val) {
  if (field === 'basis') {
    modelFeeBasis = String(val);
    renderSectionContent();
    return;
  } else if (field === 'use_ratchet') {
    modelUseRatchet = Boolean(val);
    renderSectionContent();
    return;
  } else {
    const num = parseNonDestructiveDecimal(val);
    if (num === null || isNaN(num)) return;
    if (field === 'passivo' || field === 'credito') modelCustomPassivo = Math.max(1, num);
    else if (field === 'creditor_exposure') pitchCreditorExposureMM = Math.max(1, num);
    else if (field === 'haircut') modelHaircutPct = Math.min(99, Math.max(0, num));
    else if (field === 'npv_gain') modelNpvGainPct = Math.min(95, Math.max(5, num));
    else if (field === 'retainer') pitchRetainerMensal = Math.max(0, num);
    else if (field === 'signing_mil') modelSigningFeeMil = Math.max(0, num);
    else if (field === 'meses') modelMandateMonths = Math.min(60, Math.max(1, Math.round(num)));
    else if (field === 'success_pct') pitchSuccessFeePct = Math.min(25, Math.max(0, num));
    else if (field === 'ratchet_t1') modelRatchetT1Pct = Math.min(15, Math.max(0, num));
    else if (field === 'ratchet_t2') modelRatchetT2Pct = Math.min(15, Math.max(0, num));
    else if (field === 'ratchet_t3') modelRatchetT3Pct = Math.min(20, Math.max(0, num));
    else if (field === 'offset_pct') modelRetainerOffsetPct = Math.min(100, Math.max(0, num));
    else if (field === 'dip_fee_pct') modelDipFeePct = Math.min(15, Math.max(0, num));
    else if (field === 'dip_target_mm') modelDipTargetMM = Math.max(0, num);
    else if (field === 'upi_fee_pct') modelUpiFeePct = Math.min(15, Math.max(0, num));
    else if (field === 'upi_target_mm') modelUpiTargetMM = Math.max(0, num);
    else if (field === 'milestone_pct') modelMilestoneStandstillPct = Math.min(60, Math.max(0, Math.round(num)));
  }

  const m = computeAdvisoryFeeMetrics();

  const bPassivo = document.getElementById('badge-fee-passivo');
  if (bPassivo) bPassivo.textContent = `${formatPassivoBR(m.passivoMM)}`;
  const bCredExp = document.getElementById('badge-fee-cred-exp');
  if (bCredExp) bCredExp.textContent = `R$ ${formatNumberBR(m.creditorExposureMM)} MM`;
  const bBasis = document.getElementById('badge-fee-basis');
  if (bBasis) bBasis.textContent = `R$ ${m.baseCalculoMM.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} MM`;
  const bHaircut = document.getElementById('badge-fee-haircut');
  if (bHaircut) bHaircut.textContent = `Recup. Implícita: ${m.recupPct}%`;
  const bRet = document.getElementById('badge-fee-retainer');
  if (bRet) bRet.textContent = `R$ ${m.retainerMensalMil}k/mês`;
  const bMeses = document.getElementById('badge-fee-meses');
  if (bMeses) bMeses.textContent = `${m.mesesMandato} meses`;
  const bSucc = document.getElementById('badge-fee-success');
  if (bSucc) bSucc.textContent = `Bruto: R$ ${m.successBrutoMM.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}M`;
  const bOff = document.getElementById('badge-fee-offset');
  if (bOff) bOff.textContent = `Deduz: R$ ${m.offsetDeduzidoMM.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}M`;

  const rightPane = document.getElementById('feeCalcRightPane');
  if (rightPane) {
    rightPane.innerHTML = buildFeeCalculatorRightPaneHtml(m);
    drawFeeCalculatorChart(m);
  }
}

function renderPrecificacaoSection(container) {
  const d = getActiveModelingDeal();
  if (!d) {
    container.innerHTML = `<div style="text-align:center; padding:48px; color:var(--text-muted);">Carregando base de casos...</div>`;
    return;
  }

  const selectorBar = `
    <div class="ons-control-bar" style="background:linear-gradient(90deg, #063630 0%, #0D4B43 100%); color:#E6E9DC; border-radius:10px; padding:14px 18px; margin-bottom:18px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:14px;">
      <div style="min-width:0; max-width:100%;">
        <div style="font-family:var(--font-mono); font-size:10px; font-weight:800; color:var(--vk-sage); text-transform:uppercase; letter-spacing:0.6px;">
          CASO SELECIONADO PARA MODELAGEM DIRETA, SIMULAÇÃO DE SALA &amp; PROPOSTA COMERCIAL
        </div>
        <div style="font-size:15px; font-weight:800; color:#FFFFFF; margin-top:2px; word-break:break-word;">
          ${escapeHtml(d.empresa)} <span style="font-family:var(--font-mono); font-size:12px; color:var(--vk-sage);">(${escapeHtml(d.cnpj)} &bull; Passivo: R$ ${formatNumberBR(d.passivo_mm)} MM &bull; ${escapeHtml(d.subtipo_processo)})</span>
        </div>
      </div>
      <div class="ons-control-group" style="display:flex; align-items:center; gap:10px; flex-wrap:wrap; flex:1 1 320px; min-width:0; max-width:100%; justify-content:flex-end;">
        <select class="ons-select" style="flex:1 1 280px; width:100%; max-width:min(520px, 100%); overflow:hidden;" onchange="selectDealForCalculator(this.value)" title="${escapeHtml(d.empresa)} (${formatPassivoBR(d.passivo_mm)})" aria-label="Selecionar caso para cálculo">
          ${selectedTier0CalcTarget ? `<option value="tier0" selected>[Tier 0] ${escapeHtml(selectedTier0CalcTarget.empresa)} (R$ ${formatNumberBR(selectedTier0CalcTarget.passivo_mm)} MM)</option>` : ''}
          ${DEALS_DATA.map(item => `
            <option value="${item.id}" ${!selectedTier0CalcTarget && item.id === d.id ? 'selected' : ''}>
              #${item.id} — ${escapeHtml(item.empresa)} (R$ ${formatNumberBR(item.passivo_mm)} MM)
            </option>
          `).join('')}
        </select>
        ${!selectedTier0CalcTarget && d.id ? `<button class="header-pill-btn btn-xlsx" onclick="openDossier(${Number(d.id)})">📄 Ver Tear Sheet</button>` : ''}
      </div>
    </div>
  `;

  if (currentSubTab === 'sim_caixa_13w') {
    renderCash13WeekSubmodule(d, selectorBar, container);
    return;
  }
  if (currentSubTab === 'sim_icsd_pgfn') {
    renderIcsdPgfnSubmodule(d, selectorBar, container);
    return;
  }
  if (currentSubTab === 'waterfall_classes') {
    renderWaterfallSubmodule(d, selectorBar, container);
    return;
  }
  if (currentSubTab === 'quorum_agc') {
    renderQuorumAgcSubmodule(d, selectorBar, container);
    return;
  }
  if (currentSubTab === 'benchmarks_setor') {
    container.innerHTML = selectorBar + `<div id="benchmarksPrecContainer"></div>`;
    renderHaircutBenchmarksTable(document.getElementById('benchmarksPrecContainer'));
    return;
  }
  if (currentSubTab === 'mandate_letter') {
    renderMandateLetterSubmodule(d, selectorBar, container);
    return;
  }
  if (currentSubTab === 'pitch_pptx') {
    renderPitchPptxSubmodule(d, selectorBar, container);
    return;
  }

  const m = computeAdvisoryFeeMetrics();

  container.innerHTML = selectorBar + `
    <div class="calc-layout-grid">
      <div class="calc-controls-panel">
        <div style="font-family:var(--font-mono); font-size:11px; font-weight:800; color:var(--vk-header-start); text-transform:uppercase; margin-bottom:12px; padding-bottom:8px; border-bottom:1px solid var(--border-light);">
          Parâmetros do Mandato (Retainer, Ratchet, VPL &amp; Tranches)
        </div>

        <div class="calc-field-group">
          <div class="calc-field-label">
            <span>1. Passivo Total da Devedora (R$ MM)</span>
            <span class="val-badge" id="badge-fee-passivo">${formatPassivoBR(m.passivoMM)}</span>
          </div>
          <input type="text" inputmode="decimal" class="calc-num-input" aria-label="Passivo Total da Devedora em R$ milhões" value="${m.passivoMM}" oninput="updateSimpleCalcLive('passivo', this.value)">
        </div>

        <div class="calc-field-group">
          <div class="calc-field-label">
            <span>2. Base de Incidência do Success Fee</span>
            <span class="val-badge" id="badge-fee-basis">R$ ${m.baseCalculoMM.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} MM</span>
          </div>
          <select class="clean-select" style="width:100%;" aria-label="Base de Cálculo do Success Fee" onchange="updateSimpleCalcLive('basis', this.value)">
            <option value="haircut_economia" ${modelFeeBasis === 'haircut_economia' ? 'selected' : ''}>Debtor-Side: Economia Nominal Obtida (Haircut Face)</option>
            <option value="vpl_reducao" ${modelFeeBasis === 'vpl_reducao' ? 'selected' : ''}>Debtor-Side: Ganho em VPL (Amend &amp; Extend / Carência + Juros)</option>
            <option value="passivo_total" ${modelFeeBasis === 'passivo_total' ? 'selected' : ''}>Debtor-Side: Passivo Total Reestruturado (100% da Dívida)</option>
            <option value="credito_recuperado" ${modelFeeBasis === 'credito_recuperado' ? 'selected' : ''}>Creditor-Side: Crédito Efetivamente Recuperado pelo Credor</option>
          </select>
        </div>

        <div class="calc-field-group" id="creditorExposureFieldWrap" style="display:${modelFeeBasis === 'credito_recuperado' ? 'block' : 'none'};">
          <div class="calc-field-label">
            <span>2B. Exposição do Credor / Pool Assessorado (R$ MM)</span>
            <span class="val-badge" id="badge-fee-cred-exp">R$ ${formatNumberBR(m.creditorExposureMM)} MM</span>
          </div>
          <input type="text" inputmode="decimal" class="calc-num-input" value="${m.creditorExposureMM}" oninput="updateSimpleCalcLive('creditor_exposure', this.value)">
        </div>

        ${modelFeeBasis === 'vpl_reducao' ? `
          <div class="calc-field-group">
            <div class="calc-field-label">
              <span>3. Redução Econômica em VPL (% Alongamento)</span>
              <span class="val-badge">${m.npvGainPct}% VPL</span>
            </div>
            <input type="text" inputmode="decimal" class="calc-num-input" value="${m.npvGainPct}" oninput="updateSimpleCalcLive('npv_gain', this.value)">
          </div>
        ` : `
          <div class="calc-field-group">
            <div class="calc-field-label">
              <span>3. Haircut / Deságio Estimado (%)</span>
              <span class="val-badge" id="badge-fee-haircut">Recup. Implícita: ${m.recupPct}%</span>
            </div>
            <div class="pct-input-wrap">
              <input type="text" inputmode="decimal" class="calc-num-input" aria-label="Haircut ou Deságio Estimado percentual" value="${m.haircutPct}" oninput="updateSimpleCalcLive('haircut', this.value)">
              <span class="pct-suffix">%</span>
            </div>
          </div>
        `}

        <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:8px;">
          <div class="calc-field-group">
            <div class="calc-field-label"><span>Retainer (R$k)</span></div>
            <input type="text" inputmode="decimal" class="calc-num-input" aria-label="Retainer mensal em R$ mil" value="${m.retainerMensalMil}" oninput="updateSimpleCalcLive('retainer', this.value)">
          </div>
          <div class="calc-field-group">
            <div class="calc-field-label"><span>Prazo (m)</span></div>
            <input type="text" inputmode="numeric" class="calc-num-input" aria-label="Prazo estimado em meses" value="${m.mesesMandato}" oninput="updateSimpleCalcLive('meses', this.value)">
          </div>
          <div class="calc-field-group">
            <div class="calc-field-label"><span>Signing (R$k)</span></div>
            <input type="text" inputmode="decimal" class="calc-num-input" title="Signing / Mobilization Fee D+0 em R$ mil" value="${m.signingFeeMil}" oninput="updateSimpleCalcLive('signing_mil', this.value)">
          </div>
        </div>

        <div style="margin:6px 0 10px; padding:8px 10px; background:#FFFFFF; border:1px solid var(--border-light); border-radius:6px;">
          <label style="display:flex; align-items:center; gap:7px; font-size:11.5px; font-weight:700; color:var(--vk-forest); cursor:pointer;">
            <input type="checkbox" ${modelUseRatchet ? 'checked' : ''} onchange="updateSimpleCalcLive('use_ratchet', this.checked)">
            Usar Ratchet Progressivo de Êxito (3 Faixas de Alinhamento)
          </label>
          ${modelUseRatchet ? `
            <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:6px; margin-top:8px;">
              <div><span style="font-size:10px; color:var(--text-muted);">Até 30% (%)</span><input type="text" class="calc-num-input" value="${modelRatchetT1Pct}" oninput="updateSimpleCalcLive('ratchet_t1', this.value)"></div>
              <div><span style="font-size:10px; color:var(--text-muted);">30–50% (%)</span><input type="text" class="calc-num-input" value="${modelRatchetT2Pct}" oninput="updateSimpleCalcLive('ratchet_t2', this.value)"></div>
              <div><span style="font-size:10px; color:var(--text-muted);">&gt;50% (%)</span><input type="text" class="calc-num-input" value="${modelRatchetT3Pct}" oninput="updateSimpleCalcLive('ratchet_t3', this.value)"></div>
            </div>
          ` : ''}
        </div>

        <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
          <div class="calc-field-group">
            <div class="calc-field-label"><span>Success Fee (%)</span><span class="val-badge" id="badge-fee-success">R$ ${m.successBrutoMM.toFixed(2).replace('.', ',')}M</span></div>
            <input type="text" inputmode="decimal" class="calc-num-input" ${modelUseRatchet ? 'disabled' : ''} value="${m.successFeePct.toFixed(2)}" oninput="updateSimpleCalcLive('success_pct', this.value)">
          </div>
          <div class="calc-field-group">
            <div class="calc-field-label"><span>Offset Fixo (%)</span><span class="val-badge" id="badge-fee-offset">&minus;R$ ${m.offsetDeduzidoMM.toFixed(2).replace('.', ',')}M</span></div>
            <input type="text" inputmode="decimal" class="calc-num-input" value="${m.offsetPct}" oninput="updateSimpleCalcLive('offset_pct', this.value)">
          </div>
        </div>

        <div style="border-top:1px dashed var(--border-medium); padding-top:10px; margin-top:4px;">
          <div style="font-family:var(--font-mono); font-size:10px; font-weight:800; color:var(--vk-teal); text-transform:uppercase; margin-bottom:6px;">
            Tranches Opcionais (Captação DIP Art. 69-A &amp; Venda de UPI Art. 141)
          </div>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
            <div class="calc-field-group" style="margin-bottom:6px;">
              <div class="calc-field-label"><span>DIP Alvo (R$ MM)</span></div>
              <input type="text" class="calc-num-input" value="${modelDipTargetMM}" oninput="updateSimpleCalcLive('dip_target_mm', this.value)">
            </div>
            <div class="calc-field-group" style="margin-bottom:6px;">
              <div class="calc-field-label"><span>Fee DIP (%)</span></div>
              <input type="text" class="calc-num-input" placeholder="Ex: 2.5" value="${modelDipFeePct}" oninput="updateSimpleCalcLive('dip_fee_pct', this.value)">
            </div>
            <div class="calc-field-group" style="margin-bottom:0;">
              <div class="calc-field-label"><span>UPI Alvo (R$ MM)</span></div>
              <input type="text" class="calc-num-input" value="${modelUpiTargetMM}" oninput="updateSimpleCalcLive('upi_target_mm', this.value)">
            </div>
            <div class="calc-field-group" style="margin-bottom:0;">
              <div class="calc-field-label"><span>Fee M&amp;A/UPI (%)</span></div>
              <input type="text" class="calc-num-input" placeholder="Ex: 3.0" value="${modelUpiFeePct}" oninput="updateSimpleCalcLive('upi_fee_pct', this.value)">
            </div>
          </div>
        </div>
      </div>

      <div id="feeCalcRightPane">
        ${buildFeeCalculatorRightPaneHtml(m)}
      </div>
    </div>
  `;

  scheduleChartInit(() => drawFeeCalculatorChart(m), 20);
}

// ==========================================================================
// SUB-MÓDULO 2: Waterfall de Classes (RJ vs. Falência — Lei 11.101/05 & Lei 14.112/20)
// ==========================================================================
function computeWaterfallMetrics(d) {
  const targetDeal = d || getActiveModelingDeal() || { id: 0, empresa: 'Caso em Modelagem', passivo_mm: 100 };
  const passivoTotal = Math.max(0.1, Number(modelCustomPassivo || targetDeal.passivo_mm || 100));
  const evBruto = Math.max(0, Number(modelEvAtivos || 0));
  const liqDisc = Math.min(99, Math.max(0, Number(modelLiqDiscountPct || 0)));
  const massaLiquida = Number((evBruto * (1 - liqDisc / 100.0)).toFixed(2));

  const pctExtra = Math.max(0, Number(waterfallSplitPcts.extra ?? 0));
  const pctFiscal = Math.max(0, Number(waterfallSplitPcts.fiscal ?? 0));
  const pctC1 = Math.max(0, Number(waterfallSplitPcts.c1 ?? 0));
  const pctC2 = Math.max(0, Number(waterfallSplitPcts.c2 ?? 0));
  const pctC3 = Math.max(0, Number(waterfallSplitPcts.c3 ?? 0));
  const pctC4 = Math.max(0, Number(waterfallSplitPcts.c4 ?? 0));
  const totalSplitPct = Math.round((pctExtra + pctFiscal + pctC1 + pctC2 + pctC3 + pctC4) * 10) / 10;

  const cExtra = Number(((passivoTotal * pctExtra) / 100.0).toFixed(2));
  const cFiscal = Number(((passivoTotal * pctFiscal) / 100.0).toFixed(2));
  const c1 = Number(((passivoTotal * pctC1) / 100.0).toFixed(2));
  const c2 = Number(((passivoTotal * pctC2) / 100.0).toFixed(2));
  const c3 = Number(((passivoTotal * pctC3) / 100.0).toFixed(2));
  const c4 = Number(((passivoTotal * pctC4) / 100.0).toFixed(2));

  // Ordem legal estrita na Liquidação Forçada / Falência (Lei 14.112/20 Arts. 49 §3º, 83 e 84):
  // 1º Extraconcursal / Fiduciário (Arts. 49 §3º e 84) -> 2º Classe I (Art. 83, I) -> 3º Classe II (Art. 83, II)
  // -> 4º Fiscal / Tributário ANTES dos quirografários (Art. 83, III) -> 5º Classe III + IV PARI PASSU (Art. 83, VI)
  let rem = massaLiquida;
  const payExtra = Number(Math.min(rem, cExtra).toFixed(2));
  rem = Math.max(0, Number((rem - payExtra).toFixed(2)));

  const payC1 = Number(Math.min(rem, c1).toFixed(2));
  rem = Math.max(0, Number((rem - payC1).toFixed(2)));

  const payC2 = Number(Math.min(rem, c2).toFixed(2));
  rem = Math.max(0, Number((rem - payC2).toFixed(2)));

  const payFiscal = Number(Math.min(rem, cFiscal).toFixed(2));
  rem = Math.max(0, Number((rem - payFiscal).toFixed(2)));

  const unsecuredPoolClaim = Number((c3 + c4).toFixed(2));
  let payC3 = 0;
  let payC4 = 0;
  if (unsecuredPoolClaim > 0 && rem > 0) {
    if (rem >= unsecuredPoolClaim) {
      payC3 = c3;
      payC4 = c4;
      rem = Math.max(0, Number((rem - unsecuredPoolClaim).toFixed(2)));
    } else {
      payC3 = Number((rem * (c3 / unsecuredPoolClaim)).toFixed(2));
      payC4 = Math.max(0, Number((rem - payC3).toFixed(2)));
      rem = 0;
    }
  }

  const rows = [
    { key: 'extra', order: '1º', pct: pctExtra, label: 'Extraconcursal / Fiduciário (Arts. 49 §3º e 84)', claim: cExtra, paid: payExtra, isConcursal: false },
    { key: 'c1', order: '2º', pct: pctC1, label: 'Classe I — Trabalhista (Art. 83, I)', claim: c1, paid: payC1, isConcursal: true },
    { key: 'c2', order: '3º', pct: pctC2, label: 'Classe II — Garantia Real (Art. 83, II)', claim: c2, paid: payC2, isConcursal: true },
    { key: 'fiscal', order: '4º', pct: pctFiscal, label: 'Fiscal / Tributário — PGFN (Art. 83, III / Art. 6º §7º-B)', claim: cFiscal, paid: payFiscal, isConcursal: false },
    { key: 'c3', order: '5º (Pari Passu)', pct: pctC3, label: 'Classe III — Quirografários (Art. 83, VI — Pari Passu)', claim: c3, paid: payC3, isConcursal: true },
    { key: 'c4', order: '5º (Pari Passu)', pct: pctC4, label: 'Classe IV — ME / EPP (Art. 83, VI — Pari Passu c/ Cl. III)', claim: c4, paid: payC4, isConcursal: true }
  ];

  const totalClaimsAll = Number((cExtra + cFiscal + c1 + c2 + c3 + c4).toFixed(2));
  const totalClaimsConcursais = Number((c1 + c2 + c3 + c4).toFixed(2));
  const totalRecovered = Number((payExtra + payFiscal + payC1 + payC2 + payC3 + payC4).toFixed(2));
  const totalRecoveredConcursal = Number((payC1 + payC2 + payC3 + payC4).toFixed(2));

  const globalRecupPct = passivoTotal > 0 ? Math.min(100, Math.round((totalRecovered / passivoTotal) * 1000) / 10) : 0;
  const concursalRecupPct = totalClaimsConcursais > 0 ? Math.min(100, Math.round((totalRecoveredConcursal / totalClaimsConcursais) * 1000) / 10) : 0;

  return {
    passivoTotal, evBruto, liqDisc, massaLiquida, rows,
    totalClaimsAll, totalClaimsConcursais, totalRecovered, totalRecoveredConcursal,
    globalRecupPct, concursalRecupPct, totalSplitPct
  };
}
const computeWaterfallModel = computeWaterfallMetrics;

function normalizeWaterfallSplitTo100() {
  waterfallSplitPcts = { ...reconcileSixBucketSplit(waterfallSplitPcts) };
  renderSectionContent();
  showToast('Estrutura de capital reconciliada proporcionalmente para 100,0%!');
}

function buildWaterfallRightPaneHtml(wf) {
  let fulcrumClass = 'N/A (Cobertura Integral)';
  const partialLabels = [];
  for (const r of wf.rows) {
    if (r.claim <= 0) continue;
    const recPct = (r.paid / r.claim) * 100;
    if (recPct < 99.95 && recPct > 0.05) {
      partialLabels.push(r.label.split('—')[0].split('(')[0].trim());
    }
  }
  if (partialLabels.length > 0) {
    fulcrumClass = partialLabels.join(' + ');
  } else {
    const firstZero = wf.rows.find(r => r.claim > 0 && r.paid <= 0);
    if (firstZero) fulcrumClass = firstZero.label.split('—')[0].split('(')[0].trim();
  }

  const splitDiff = Math.round((wf.totalSplitPct - 100) * 10) / 10;
  const splitAlertBanner = Math.abs(splitDiff) >= 0.1
    ? `<div role="alert" style="margin-bottom:12px; padding:10px 14px; background:#FEF2F2; border:1px solid #FECDD3; border-left:4px solid #9F1239; border-radius:6px; font-size:12px; color:#9F1239; display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
         <span><strong>⚠️ Alerta de Reconciliação de Classes:</strong> Soma atual das 6 faixas = <strong>${String(wf.totalSplitPct).replace('.', ',')}%</strong> (${splitDiff > 0 ? `+${String(splitDiff).replace('.', ',')}% acima` : `${String(splitDiff).replace('.', ',')}% abaixo`} de 100%).</span>
         <div style="display:flex; align-items:center; gap:8px;">
           <span class="status-badge badge-cautelar">Soma: ${String(wf.totalSplitPct).replace('.', ',')}%</span>
           <button type="button" class="btn-action" style="padding:4px 10px; font-size:11px;" onclick="normalizeWaterfallSplitTo100()">Reconciliar p/ 100%</button>
         </div>
       </div>`
    : `<div style="margin-bottom:12px; padding:8px 14px; background:#F0FDF4; border:1px solid #BBF7D0; border-left:4px solid #065F46; border-radius:6px; font-size:11.5px; color:#065F46; display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
         <span>✓ Estrutura de capital 100% reconciliada (6 faixas: Extraconcursal + Fiscal + Classes I a IV = R$ ${formatNumberBR(wf.passivoTotal)} MM) sob Lei 14.112/20 (Arts. 83 e 84).</span>
         <span class="status-badge badge-upi">Soma: 100%</span>
       </div>`;

  return `
    ${splitAlertBanner}
    <div class="calc-results-strip">
      <div class="calc-res-card">
        <div class="calc-res-label result-kpi-label">Ativos (EV) &amp; Massa Líquida</div>
        <div class="calc-res-val">R$ ${formatNumberBR(wf.massaLiquida)} MM</div>
        <div class="calc-res-sub">EV R$ ${formatNumberBR(wf.evBruto)}M (&minus;${wf.liqDisc}% deságio forçado)</div>
      </div>
      <div class="calc-res-card">
        <div class="calc-res-label result-kpi-label">Recup. Global (s/ Passivo Total)</div>
        <div class="calc-res-val" style="color:#065F46;">${wf.globalRecupPct.toFixed(1).replace('.', ',')}%</div>
        <div class="calc-res-sub">R$ ${formatNumberBR(wf.totalRecovered)}M de R$ ${formatNumberBR(wf.passivoTotal)}M totais</div>
      </div>
      <div class="calc-res-card">
        <div class="calc-res-label result-kpi-label">Recup. Concursal (Classes I–IV)</div>
        <div class="calc-res-val" style="color:var(--vk-header-start);">${wf.concursalRecupPct.toFixed(1).replace('.', ',')}%</div>
        <div class="calc-res-sub">R$ ${formatNumberBR(wf.totalRecoveredConcursal)}M de R$ ${formatNumberBR(wf.totalClaimsConcursais)}M concursais</div>
      </div>
      <div class="calc-res-card">
        <div class="calc-res-label result-kpi-label">Classe Fulcrum (Corte de Valor)</div>
        <div class="calc-res-val" style="font-size:14.5px; color:var(--vk-teal);">${escapeHtml(fulcrumClass)}</div>
        <div class="calc-res-sub">Onde a massa líquida se esgota</div>
      </div>
    </div>

    <div class="table-wrap">
      <table class="clean-table">
        <thead>
          <tr>
            <th style="text-align:center;">Ordem Legal</th>
            <th>Faixa / Classe (Lei 14.112/20)</th>
            <th style="text-align:right;">% Passivo</th>
            <th style="text-align:right;">Crédito (R$ MM)</th>
            <th style="text-align:right;">Recuperado (R$ MM)</th>
            <th style="text-align:right;">% Recuperação</th>
            <th style="text-align:right;">% Haircut</th>
            <th style="text-align:center;">Status na Cascata</th>
          </tr>
        </thead>
        <tbody>
          ${wf.rows.map(r => {
            const recPct = r.claim > 0 ? Math.round((r.paid / r.claim) * 1000) / 10 : 100;
            const hPct = Math.max(0, Math.round((100 - recPct) * 10) / 10);
            const statusTag = r.claim <= 0
              ? '<span class="status-badge" style="background:#F1F5F9; color:#64748B;">SEM SALDO (0%)</span>'
              : (recPct >= 99.95
                ? '<span class="status-badge badge-upi">INTEGRAL (100%)</span>'
                : (recPct > 0 ? '<span class="status-badge badge-prj">CLASSE FULCRUM</span>' : '<span class="status-badge badge-cautelar">ZERO RECUP. (0%)</span>'));
            return `
              <tr>
                <td style="text-align:center; font-family:var(--font-mono); font-size:11px; color:var(--text-secondary);">${escapeHtml(r.order)}</td>
                <td><strong>${escapeHtml(r.label)}</strong></td>
                <td style="text-align:right; font-family:var(--font-mono); color:var(--text-secondary);">${String(r.pct).replace('.', ',')}%</td>
                <td style="text-align:right; font-family:var(--font-mono);">R$ ${formatNumberBR(r.claim)} MM</td>
                <td style="text-align:right; font-family:var(--font-mono); font-weight:700; color:#065F46;">R$ ${formatNumberBR(r.paid)} MM</td>
                <td style="text-align:right; font-family:var(--font-mono); font-weight:800;">${r.claim > 0 ? `${recPct.toFixed(1).replace('.', ',')}%` : '—'}</td>
                <td style="text-align:right; font-family:var(--font-mono); color:#9F1239;">${r.claim > 0 ? `${hPct.toFixed(1).replace('.', ',')}%` : '—'}</td>
                <td style="text-align:center;">${statusTag}</td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    </div>
    <div style="margin-top:10px; font-size:11px; color:var(--text-secondary); line-height:1.45;">
      <strong>Premissa Legal (Lei 11.101/05, Arts. 83 e 84 — redação Lei 14.112/20):</strong> Na falência, créditos trabalhistas (Art. 83, I) limitam-se a 150 salários-mínimos por credor (o saldo excedente é reclassificado para quirografário — Art. 83, VI, &lsquo;c&rsquo;), seguidos de Garantia Real até o limite do bem gravado (II), Tributários sem multas (III) e Quirografários/ME-EPP unificados (VI).
    </div>
  `;
}

function updateWaterfallLive(field, val) {
  const num = parseNonDestructiveDecimal(val);
  if (num === null) return;
  if (field === 'ev') modelEvAtivos = Math.max(0, num);
  else if (field === 'liq_disc') modelLiqDiscountPct = Math.min(99, Math.max(0, num));
  else if (field in waterfallSplitPcts) waterfallSplitPcts[field] = Math.min(100, Math.max(0, num));

  const d = getActiveModelingDeal();
  const wf = computeWaterfallMetrics(d);

  const bEv = document.getElementById('badge-wf-ev');
  if (bEv) bEv.textContent = `R$ ${formatNumberBR(wf.evBruto)} MM`;
  const bDisc = document.getElementById('badge-wf-disc');
  if (bDisc) bDisc.textContent = `${wf.liqDisc}%`;
  const bMassa = document.getElementById('badge-wf-massa');
  if (bMassa) bMassa.textContent = `R$ ${formatNumberBR(wf.massaLiquida)} MM`;

  const rightPane = document.getElementById('waterfallRightPane');
  if (rightPane) {
    rightPane.innerHTML = buildWaterfallRightPaneHtml(wf);
  }
}

function renderWaterfallSubmodule(d, selectorBar, container) {
  const wf = computeWaterfallMetrics(d);

  container.innerHTML = selectorBar + `
    <div class="calc-layout-grid">
      <div class="calc-controls-panel">
        <div style="font-family:var(--font-mono); font-size:11px; font-weight:800; color:var(--vk-header-start); text-transform:uppercase; margin-bottom:14px; padding-bottom:8px; border-bottom:1px solid var(--border-light);">
          Parâmetros de Ativos &amp; Liquidação Forçada (Lei 14.112/20)
        </div>

        <div class="calc-field-group">
          <div class="calc-field-label">
            <span>1. Valor Estimado dos Ativos / EV (R$ MM)</span>
            <span class="val-badge" id="badge-wf-ev">R$ ${formatNumberBR(wf.evBruto)} MM</span>
          </div>
          <input type="text" inputmode="decimal" class="calc-num-input" aria-label="Valor Estimado dos Ativos EV em R$ milhões" value="${wf.evBruto}" oninput="updateWaterfallLive('ev', this.value)">
        </div>

        <div class="calc-field-group">
          <div class="calc-field-label">
            <span>2. Deságio de Liquidação Forçada (%)</span>
            <span class="val-badge" id="badge-wf-disc">${wf.liqDisc}%</span>
          </div>
          <div class="pct-input-wrap">
            <input type="text" inputmode="decimal" class="calc-num-input" aria-label="Deságio de Liquidação Forçada percentual" value="${wf.liqDisc}" oninput="updateWaterfallLive('liq_disc', this.value)">
            <span class="pct-suffix">%</span>
          </div>
        </div>

        <div style="background:#FFFFFF; border:1px solid var(--border-light); border-left:3px solid var(--vk-header-start); border-radius:6px; padding:10px 12px; margin-bottom:14px; font-size:12px; display:flex; justify-content:space-between; align-items:center;">
          <strong>Massa Líquida Distribuível:</strong>
          <span id="badge-wf-massa" style="font-family:var(--font-mono); font-weight:800; font-size:13.5px; color:var(--vk-header-start);">R$ ${formatNumberBR(wf.massaLiquida)} MM</span>
        </div>

        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; padding-top:6px; border-top:1px dashed var(--border-medium);">
          <span style="font-family:var(--font-mono); font-size:10.5px; font-weight:800; color:var(--text-secondary); text-transform:uppercase;">
            Estrutura de Capital — 6 Faixas (% Digitável)
          </span>
          <button type="button" class="btn-action" style="padding:2px 8px; font-size:10.5px;" onclick="normalizeWaterfallSplitTo100()">100%</button>
        </div>

        <div class="wf-grid-responsive">
          <div class="calc-field-group" style="margin-bottom:6px;">
            <div class="calc-field-label"><span>Extraconcursal / Fid. (%)</span></div>
            <div class="pct-input-wrap">
              <input type="text" inputmode="decimal" class="calc-num-input" aria-label="Percentual Extraconcursal e Fiduciário" value="${waterfallSplitPcts.extra}" oninput="updateWaterfallLive('extra', this.value)">
              <span class="pct-suffix">%</span>
            </div>
          </div>
          <div class="calc-field-group" style="margin-bottom:6px;">
            <div class="calc-field-label"><span>Fiscal / Trib. (Art. 83 III)</span></div>
            <div class="pct-input-wrap">
              <input type="text" inputmode="decimal" class="calc-num-input" aria-label="Percentual Fiscal e Tributário" value="${waterfallSplitPcts.fiscal}" oninput="updateWaterfallLive('fiscal', this.value)">
              <span class="pct-suffix">%</span>
            </div>
          </div>
          <div class="calc-field-group" style="margin-bottom:6px;">
            <div class="calc-field-label"><span>Classe I Trab. (%)</span></div>
            <div class="pct-input-wrap">
              <input type="text" inputmode="decimal" class="calc-num-input" aria-label="Percentual Classe I Trabalhista" value="${waterfallSplitPcts.c1}" oninput="updateWaterfallLive('c1', this.value)">
              <span class="pct-suffix">%</span>
            </div>
          </div>
          <div class="calc-field-group" style="margin-bottom:6px;">
            <div class="calc-field-label"><span>Classe II Real (%)</span></div>
            <div class="pct-input-wrap">
              <input type="text" inputmode="decimal" class="calc-num-input" aria-label="Percentual Classe II Garantia Real" value="${waterfallSplitPcts.c2}" oninput="updateWaterfallLive('c2', this.value)">
              <span class="pct-suffix">%</span>
            </div>
          </div>
          <div class="calc-field-group" style="margin-bottom:6px;">
            <div class="calc-field-label"><span>Classe III Quirog. (%)</span></div>
            <div class="pct-input-wrap">
              <input type="text" inputmode="decimal" class="calc-num-input" aria-label="Percentual Classe III Quirografários" value="${waterfallSplitPcts.c3}" oninput="updateWaterfallLive('c3', this.value)">
              <span class="pct-suffix">%</span>
            </div>
          </div>
          <div class="calc-field-group" style="margin-bottom:6px;">
            <div class="calc-field-label"><span>Classe IV ME/EPP (%)</span></div>
            <div class="pct-input-wrap">
              <input type="text" inputmode="decimal" class="calc-num-input" aria-label="Percentual Classe IV ME e EPP" value="${waterfallSplitPcts.c4}" oninput="updateWaterfallLive('c4', this.value)">
              <span class="pct-suffix">%</span>
            </div>
          </div>
        </div>
      </div>

      <div id="waterfallRightPane">
        ${buildWaterfallRightPaneHtml(wf)}
      </div>
    </div>
  `;
}

// ==========================================================================
// SUB-MÓDULO 3: Simulador de Quórum AGC & Cram Down (Art. 45 e Art. 58, §1º)
// ==========================================================================
function computeQuorumMetrics(d) {
  const targetDeal = d || getActiveModelingDeal() || { id: 0, empresa: 'Caso em Modelagem', passivo_mm: 100 };
  const passivoTotal = Math.max(0.1, Number(modelCustomPassivo || targetDeal.passivo_mm || 100));

  const rawC1 = Math.max(0, Number(waterfallSplitPcts.c1 ?? 3));
  const rawC2 = Math.max(0, Number(waterfallSplitPcts.c2 ?? 42));
  const rawC3 = Math.max(0, Number(waterfallSplitPcts.c3 ?? 27));
  const rawC4 = Math.max(0, Number(waterfallSplitPcts.c4 ?? 3));
  const concursalSum = rawC1 + rawC2 + rawC3 + rawC4;

  const allZero = concursalSum <= 0;
  const activeC1 = allZero || rawC1 > 0;
  const activeC2 = allZero || rawC2 > 0;
  const activeC3 = allZero || rawC3 > 0;
  const activeC4 = allZero || rawC4 > 0;

  const c1ValYes = Number(agcVotes.c1_val_yes ?? agcVotes.c1_head_yes ?? 0);
  const c1HeadYes = Number(agcVotes.c1_head_yes ?? 0);
  const c2ValYes = Number(agcVotes.c2_val_yes ?? 0);
  const c2HeadYes = Number(agcVotes.c2_head_yes ?? 0);
  const c3ValYes = Number(agcVotes.c3_val_yes ?? 0);
  const c3HeadYes = Number(agcVotes.c3_head_yes ?? 0);
  const c4ValYes = Number(agcVotes.c4_val_yes ?? agcVotes.c4_head_yes ?? 0);
  const c4HeadYes = Number(agcVotes.c4_head_yes ?? 0);

  // Quórum Ordinário (Art. 45 §§1º e 2º): Classes I e IV (>50% cabeça); Classes II e III (>50% valor E >50% cabeça)
  const c1Ok = c1HeadYes > 50;
  const c2Ok = c2ValYes > 50 && c2HeadYes > 50;
  const c3Ok = c3ValYes > 50 && c3HeadYes > 50;
  const c4Ok = c4HeadYes > 50;

  const activeFlags = [
    { key: 'c1', active: activeC1, ok: c1Ok },
    { key: 'c2', active: activeC2, ok: c2Ok },
    { key: 'c3', active: activeC3, ok: c3Ok },
    { key: 'c4', active: activeC4, ok: c4Ok }
  ];
  const votingClassesCount = activeFlags.filter(x => x.active).length;
  const classesApproved = activeFlags.filter(x => x.active && x.ok).length;
  const ordinaryApproved = votingClassesCount > 0 && classesApproved === votingClassesCount;

  // Cram Down — Art. 58, §1º, I a III:
  // I - voto favorável > 50% do VALOR de todos os créditos presentes à AGC;
  // II - aprovação de 3 das 4 classes (ou 2 de 3; ou 1 de 2);
  // III - na classe dissidente, > 1/3 (33,333...%) computado conforme §§1º e 2º do Art. 45.
  const wC1 = concursalSum > 0 ? rawC1 / concursalSum : 0.05;
  const wC2 = concursalSum > 0 ? rawC2 / concursalSum : 0.45;
  const wC3 = concursalSum > 0 ? rawC3 / concursalSum : 0.45;
  const wC4 = concursalSum > 0 ? rawC4 / concursalSum : 0.05;

  const weightedValVotePct = Number((
    c1ValYes * wC1 +
    c2ValYes * wC2 +
    c3ValYes * wC3 +
    c4ValYes * wC4
  ).toFixed(2));

  const cramDownReqI = weightedValVotePct > 50;
  const requiredClassesForCramDown = votingClassesCount >= 4 ? 3 : (votingClassesCount === 3 ? 2 : 1);
  const cramDownReqII = votingClassesCount >= 2 && classesApproved >= requiredClassesForCramDown;

  const ONE_THIRD = 100 / 3;
  const c1PassThird = !activeC1 || c1Ok || c1HeadYes > ONE_THIRD;
  const c2PassThird = !activeC2 || c2Ok || (c2ValYes > ONE_THIRD && c2HeadYes > ONE_THIRD);
  const c3PassThird = !activeC3 || c3Ok || (c3ValYes > ONE_THIRD && c3HeadYes > ONE_THIRD);
  const c4PassThird = !activeC4 || c4Ok || c4HeadYes > ONE_THIRD;
  const rejectedClassesPassOneThird = c1PassThird && c2PassThird && c3PassThird && c4PassThird;

  const cramDownEligible = !ordinaryApproved && cramDownReqI && cramDownReqII && rejectedClassesPassOneThird;

  const c2ClaimMM = Math.round(passivoTotal * (rawC2 / 100.0));
  const c3ClaimMM = Math.round(passivoTotal * (rawC3 / 100.0));
  const blockingC2MM = Math.round(c2ClaimMM * (2 / 3));
  const blockingC3MM = Math.round(c3ClaimMM * (2 / 3));

  return {
    c1Ok, c2Ok, c3Ok, c4Ok,
    activeC1, activeC2, activeC3, activeC4,
    c1ValYes, c1HeadYes, c2ValYes, c2HeadYes, c3ValYes, c3HeadYes, c4ValYes, c4HeadYes,
    c1PassThird, c2PassThird, c3PassThird, c4PassThird,
    votingClassesCount, requiredClassesForCramDown, classesApproved, ordinaryApproved,
    weightedValVotePct, cramDownReqI, cramDownReqII, rejectedClassesPassOneThird, cramDownEligible,
    c2ClaimMM, c3ClaimMM, blockingC2MM, blockingC3MM
  };
}

function buildQuorumRightPaneHtml(d, q) {
  const ONE_THIRD = 100 / 3;
  const classRows = [
    {
      nome: 'Classe I — Trabalhista (Art. 45, §2º)',
      active: q.activeC1,
      regra: 'Maioria simples (> 50%) por Cabeça (Valor compõe Art. 58 §1º, I)',
      votoValor: `${q.c1ValYes}%`,
      votoCabeca: `${q.c1HeadYes}%`,
      cramDownMin: !q.activeC1 ? 'Sem créditos' : (q.c1HeadYes > ONE_THIRD ? 'Atende (> 33,33%)' : 'Bloqueia (&le; 33,33%)'),
      ok: q.c1Ok
    },
    {
      nome: 'Classe II — Garantia Real (Art. 45, §1º)',
      active: q.activeC2,
      regra: 'Dupla maioria (> 50% Valor E > 50% Cabeça)',
      votoValor: `${q.c2ValYes}%`,
      votoCabeca: `${q.c2HeadYes}%`,
      cramDownMin: !q.activeC2 ? 'Sem créditos' : ((q.c2ValYes > ONE_THIRD && q.c2HeadYes > ONE_THIRD) ? 'Atende (> 33,33%)' : 'Bloqueia (&le; 33,33%)'),
      ok: q.c2Ok
    },
    {
      nome: 'Classe III — Quirografários (Art. 45, §1º)',
      active: q.activeC3,
      regra: 'Dupla maioria (> 50% Valor E > 50% Cabeça)',
      votoValor: `${q.c3ValYes}%`,
      votoCabeca: `${q.c3HeadYes}%`,
      cramDownMin: !q.activeC3 ? 'Sem créditos' : ((q.c3ValYes > ONE_THIRD && q.c3HeadYes > ONE_THIRD) ? 'Atende (> 33,33%)' : 'Bloqueia (&le; 33,33%)'),
      ok: q.c3Ok
    },
    {
      nome: 'Classe IV — ME e EPP (Art. 45, §2º)',
      active: q.activeC4,
      regra: 'Maioria simples (> 50%) por Cabeça (Valor compõe Art. 58 §1º, I)',
      votoValor: `${q.c4ValYes}%`,
      votoCabeca: `${q.c4HeadYes}%`,
      cramDownMin: !q.activeC4 ? 'Sem créditos' : (q.c4HeadYes > ONE_THIRD ? 'Atende (> 33,33%)' : 'Bloqueia (&le; 33,33%)'),
      ok: q.c4Ok
    }
  ];

  let cramBlockReason = `Exige >= ${q.requiredClassesForCramDown}/${q.votingClassesCount} classes + >50% valor + >1/3 dissidente`;
  if (!q.ordinaryApproved && !q.cramDownEligible) {
    const reasons = [];
    if (!q.cramDownReqI) reasons.push(`Inc. I: valor ${q.weightedValVotePct.toFixed(1).replace('.', ',')}% <= 50%`);
    if (!q.cramDownReqII) {
      reasons.push(q.votingClassesCount < 2
        ? 'Inc. II: Cram Down exige >= 2 classes votantes'
        : `Inc. II: ${q.classesApproved}/${q.votingClassesCount} classes (mín. ${q.requiredClassesForCramDown})`);
    }
    if (!q.rejectedClassesPassOneThird) reasons.push('Inc. III: dissidente <= 1/3');
    cramBlockReason = reasons.join(' • ');
  }

  return `
    <div class="calc-results-strip">
      <div class="calc-res-card">
        <div class="calc-res-label result-kpi-label">Quórum Ordinário (Art. 45)</div>
        <div class="calc-res-val" style="color:${q.ordinaryApproved ? '#065F46' : '#9F1239'};">${q.ordinaryApproved ? `APROVADO (${q.classesApproved}/${q.votingClassesCount})` : `REJEITADO (${q.classesApproved}/${q.votingClassesCount})`}</div>
        <div class="calc-res-sub">Unanimidade das ${q.votingClassesCount} classes votantes</div>
      </div>
      <div class="calc-res-card">
        <div class="calc-res-label result-kpi-label">Cram Down (Art. 58, §1º, I–III)</div>
        <div class="calc-res-val" style="color:${q.cramDownEligible || q.ordinaryApproved ? '#065F46' : '#9F1239'};">${q.ordinaryApproved ? 'DESNECESSÁRIO' : (q.cramDownEligible ? `VIÁVEL (${q.classesApproved}/${q.votingClassesCount})` : 'BLOQUEADO')}</div>
        <div class="calc-res-sub">${escapeHtml(cramBlockReason)}</div>
      </div>
      <div class="calc-res-card">
        <div class="calc-res-label result-kpi-label">Voto Geral por Valor (Inc. I)</div>
        <div class="calc-res-val" style="color:${q.cramDownReqI ? '#065F46' : '#9F1239'};">${q.weightedValVotePct.toFixed(1).replace('.', ',')}%</div>
        <div class="calc-res-sub">Ponderado nas classes concursais (&gt; 50,0%)</div>
      </div>
      <div class="calc-res-card">
        <div class="calc-res-label result-kpi-label">Minoria de Bloqueio (Veto 2/3)</div>
        <div class="calc-res-val" style="font-size:15.5px;">Cl. II: R$ ${formatNumberBR(q.blockingC2MM)}M | Cl. III: R$ ${formatNumberBR(q.blockingC3MM)}M</div>
        <div class="calc-res-sub">&ge; 66,67% da classe barra Cram Down (Inc. III)</div>
      </div>
    </div>

    <div class="table-wrap">
      <table class="clean-table">
        <thead>
          <tr>
            <th>Classe da Assembleia (AGC)</th>
            <th>Critério Legal (Art. 45 &amp; Art. 58 §1º)</th>
            <th style="text-align:center;">% Voto Valor</th>
            <th style="text-align:center;">% Voto Cabeça</th>
            <th style="text-align:center;">Piso Cram Down (&gt; 1/3)</th>
            <th style="text-align:center;">Deliberação</th>
          </tr>
        </thead>
        <tbody>
          ${classRows.map(r => `
            <tr style="${!r.active ? 'opacity:0.55;' : ''}">
              <td><strong>${r.nome}</strong></td>
              <td style="font-size:11.5px; color:var(--text-secondary);">${r.regra}</td>
              <td style="text-align:center; font-family:var(--font-mono); font-weight:700;">${r.votoValor}</td>
              <td style="text-align:center; font-family:var(--font-mono); font-weight:700;">${r.votoCabeca}</td>
              <td style="text-align:center; font-family:var(--font-mono); font-size:11px;">${r.cramDownMin}</td>
              <td style="text-align:center;">
                ${!r.active
                  ? '<span class="status-badge" style="background:#F1F5F9; color:#64748B;">INATIVA (0%)</span>'
                  : (r.ok
                    ? '<span class="status-badge badge-upi">APROVADA (&gt; 50%)</span>'
                    : '<span class="status-badge badge-cautelar">REJEITADA (&le; 50%)</span>')}
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
    <div style="margin-top:10px; font-size:11px; color:var(--text-secondary); line-height:1.45;">
      <strong>Nota Legal (Lei 11.101/05, Art. 45 §§1º–2º e Art. 58 §1º, I–III):</strong> O Cram Down exige cumulativamente (I) voto favorável &gt; 50% dos créditos presentes, (II) aprovação em 3 de 4 classes (ou 2 de 3 / 1 de 2 se houver menos classes votantes), (III) mais de 1/3 (&gt; 33,33%) de aprovação na classe dissidente apurada na forma do Art. 45, e ausência de tratamento diferenciado entre credores da classe que rejeitou (§2º).
    </div>
  `;
}

function updateQuorumLive(field, val) {
  const num = parseNonDestructiveDecimal(val);
  if (num === null) return;
  const clamped = Math.min(100, Math.max(0, num));
  agcVotes[field] = clamped;

  const d = getActiveModelingDeal();
  const q = computeQuorumMetrics(d);

  const b1 = document.getElementById('badge-q-c1');
  if (b1) b1.textContent = !q.activeC1 ? 'INATIVA' : (q.c1Ok ? 'APROVADA' : 'REJEITADA');
  const b2 = document.getElementById('badge-q-c2');
  if (b2) b2.textContent = !q.activeC2 ? 'INATIVA' : (q.c2Ok ? 'APROVADA' : 'REJEITADA');
  const b3 = document.getElementById('badge-q-c3');
  if (b3) b3.textContent = !q.activeC3 ? 'INATIVA' : (q.c3Ok ? 'APROVADA' : 'REJEITADA');
  const b4 = document.getElementById('badge-q-c4');
  if (b4) b4.textContent = !q.activeC4 ? 'INATIVA' : (q.c4Ok ? 'APROVADA' : 'REJEITADA');

  const rightPane = document.getElementById('quorumRightPane');
  if (rightPane) {
    rightPane.innerHTML = buildQuorumRightPaneHtml(d, q);
  }
}

function renderQuorumAgcSubmodule(d, selectorBar, container) {
  const q = computeQuorumMetrics(d);

  container.innerHTML = selectorBar + `
    <div class="calc-layout-grid">
      <div class="calc-controls-panel">
        <div style="font-family:var(--font-mono); font-size:11px; font-weight:800; color:var(--vk-header-start); text-transform:uppercase; margin-bottom:12px; padding-bottom:8px; border-bottom:1px solid var(--border-light);">
          Simulação de Votos por Classe (Art. 45 &amp; Art. 58, §1º)
        </div>

        <div class="quorum-class-box">
          <div class="quorum-class-header">
            <span>Classe I — Trabalhista</span>
            <span class="val-badge" id="badge-q-c1">${!q.activeC1 ? 'INATIVA' : (q.c1Ok ? 'APROVADA' : 'REJEITADA')}</span>
          </div>
          <div class="quorum-grid-responsive">
            <div>
              <div class="calc-field-label"><span>% Cabeça (Art. 45 §2º)</span></div>
              <div class="pct-input-wrap">
                <input type="text" inputmode="decimal" class="calc-num-input" aria-label="Classe I Trabalhista percentual por cabeça" value="${agcVotes.c1_head_yes}" oninput="updateQuorumLive('c1_head_yes', this.value)">
                <span class="pct-suffix">%</span>
              </div>
            </div>
            <div>
              <div class="calc-field-label"><span>% Valor (Art. 58 §1º, I)</span></div>
              <div class="pct-input-wrap">
                <input type="text" inputmode="decimal" class="calc-num-input" aria-label="Classe I Trabalhista percentual por valor" value="${agcVotes.c1_val_yes}" oninput="updateQuorumLive('c1_val_yes', this.value)">
                <span class="pct-suffix">%</span>
              </div>
            </div>
          </div>
        </div>

        <div class="quorum-class-box">
          <div class="quorum-class-header">
            <span>Classe II — Garantia Real</span>
            <span class="val-badge" id="badge-q-c2">${!q.activeC2 ? 'INATIVA' : (q.c2Ok ? 'APROVADA' : 'REJEITADA')}</span>
          </div>
          <div class="quorum-grid-responsive">
            <div>
              <div class="calc-field-label"><span>% por Valor</span></div>
              <div class="pct-input-wrap">
                <input type="text" inputmode="decimal" class="calc-num-input" aria-label="Classe II Garantia Real percentual por valor" value="${agcVotes.c2_val_yes}" oninput="updateQuorumLive('c2_val_yes', this.value)">
                <span class="pct-suffix">%</span>
              </div>
            </div>
            <div>
              <div class="calc-field-label"><span>% por Cabeça</span></div>
              <div class="pct-input-wrap">
                <input type="text" inputmode="decimal" class="calc-num-input" aria-label="Classe II Garantia Real percentual por cabeça" value="${agcVotes.c2_head_yes}" oninput="updateQuorumLive('c2_head_yes', this.value)">
                <span class="pct-suffix">%</span>
              </div>
            </div>
          </div>
        </div>

        <div class="quorum-class-box">
          <div class="quorum-class-header">
            <span>Classe III — Quirografários</span>
            <span class="val-badge" id="badge-q-c3">${!q.activeC3 ? 'INATIVA' : (q.c3Ok ? 'APROVADA' : 'REJEITADA')}</span>
          </div>
          <div class="quorum-grid-responsive">
            <div>
              <div class="calc-field-label"><span>% por Valor</span></div>
              <div class="pct-input-wrap">
                <input type="text" inputmode="decimal" class="calc-num-input" aria-label="Classe III Quirografários percentual por valor" value="${agcVotes.c3_val_yes}" oninput="updateQuorumLive('c3_val_yes', this.value)">
                <span class="pct-suffix">%</span>
              </div>
            </div>
            <div>
              <div class="calc-field-label"><span>% por Cabeça</span></div>
              <div class="pct-input-wrap">
                <input type="text" inputmode="decimal" class="calc-num-input" aria-label="Classe III Quirografários percentual por cabeça" value="${agcVotes.c3_head_yes}" oninput="updateQuorumLive('c3_head_yes', this.value)">
                <span class="pct-suffix">%</span>
              </div>
            </div>
          </div>
        </div>

        <div class="quorum-class-box" style="margin-bottom:0;">
          <div class="quorum-class-header">
            <span>Classe IV — ME / EPP</span>
            <span class="val-badge" id="badge-q-c4">${!q.activeC4 ? 'INATIVA' : (q.c4Ok ? 'APROVADA' : 'REJEITADA')}</span>
          </div>
          <div class="quorum-grid-responsive">
            <div>
              <div class="calc-field-label"><span>% Cabeça (Art. 45 §2º)</span></div>
              <div class="pct-input-wrap">
                <input type="text" inputmode="decimal" class="calc-num-input" aria-label="Classe IV ME e EPP percentual por cabeça" value="${agcVotes.c4_head_yes}" oninput="updateQuorumLive('c4_head_yes', this.value)">
                <span class="pct-suffix">%</span>
              </div>
            </div>
            <div>
              <div class="calc-field-label"><span>% Valor (Art. 58 §1º, I)</span></div>
              <div class="pct-input-wrap">
                <input type="text" inputmode="decimal" class="calc-num-input" aria-label="Classe IV ME e EPP percentual por valor" value="${agcVotes.c4_val_yes}" oninput="updateQuorumLive('c4_val_yes', this.value)">
                <span class="pct-suffix">%</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div id="quorumRightPane">
        ${buildQuorumRightPaneHtml(d, q)}
      </div>
    </div>
  `;
}

// ==========================================================================
// SUB-MÓDULO 4: Tabela de Referência de Mercado: Benchmarks de Haircut por Macro-Setor
// (Relocada de Comps Concursais para Precificação & Modelagem e Dashboards & Mercado)
// ==========================================================================
function renderHaircutBenchmarksTable(container) {
  if (!container) return;
  const defaultCollateralBySector = {
    'Agronegócio & Silvicultura': 'Alienação Fiduciária de Terras / CPRs (Lei 13.986/20) & Silos',
    'Varejo, Consumo & Atacado': 'Travas de Recebíveis de Cartão / Pontos Comerciais & Estoques',
    'Varejo & Consumo': 'Travas de Recebíveis de Cartão / Pontos Comerciais & Estoques',
    'Indústria & Manufatura': 'Imóveis Fabris / Maquinário Pesado / Duplicatas FIDC',
    'Logística & Transporte': 'Frota Pesada / Concessões Portuárias & Contratos de Frete',
    'Energia & Infraestrutura': 'Project Finance / Cessão Fiduciária de PPAs e Recebíveis CCEE',
    'Construção, Real Estate & Incorporação': 'Patrimônio de Afetação / SPEs Imobiliárias e Terrenos (CRI)',
    'Construção Civil & Real Estate': 'Patrimônio de Afetação / SPEs Imobiliárias e Terrenos (CRI)',
    'Saúde & Hospitais': 'Recebíveis de Operadoras / Unidades Hospitalares & Diagnóstico',
    'Saúde & Farma': 'Recebíveis de Operadoras / Unidades Hospitalares & Diagnóstico',
    'TMT, Tecnologia & Serviços': 'Contratos B2B Recorrentes / Redes de Fibra & Ativos Intangíveis',
    'Tecnologia & Serviços B2B': 'Contratos B2B Recorrentes / Ativos Imobiliários Educacionais',
    'Serviços Financeiros & Crédito': 'Carteiras de Recebíveis / CCBs, FIDCs e Estruturas Securitizadas'
  };

  const baseDeals = Array.isArray(DEALS_DATA) && DEALS_DATA.length > 0 ? DEALS_DATA.filter(matchesPassivoCutoff) : [];
  const grouped = {};
  baseDeals.forEach(d => {
    const s = d.setor_macro || 'Indústria & Manufatura';
    if (!grouped[s]) grouped[s] = { setor: s, casos: 0, haircutSum: 0 };
    grouped[s].casos += 1;
    const dyn = computeDynamicRecovery(d);
    grouped[s].haircutSum += dyn.haircutPct;
  });

  const sectorBench = Object.values(grouped)
    .sort((a, b) => b.casos - a.casos)
    .map(g => {
      const haircutNum = g.casos > 0 ? Math.round(g.haircutSum / g.casos) : 55;
      const recupNum = 100 - haircutNum;
      return {
        setor: g.setor,
        casos: g.casos,
        haircutNum,
        haircutMedio: `${haircutNum}%`,
        recupMedia: `${recupNum}%`,
        garantia: defaultCollateralBySector[g.setor] || 'Garantias Reais / Cessão Fiduciária de Recebíveis & Ativos Operacionais'
      };
    });

  container.innerHTML = `
    <div class="table-wrap">
      <table class="clean-table">
        <thead>
          <tr>
            <th>Macro-Setor Oficial</th>
            <th style="text-align:center;">Casos na Base (${baseDeals.length})</th>
            <th style="text-align:center;">Haircut Médio Praticado (%)</th>
            <th style="text-align:center;">% de Recuperação Média</th>
            <th>Padrão de Colateral &amp; Garantias</th>
            <th style="text-align:center;">Aplicar na Calculadora</th>
          </tr>
        </thead>
        <tbody>
          ${sectorBench.map(b => `
            <tr>
              <td><strong style="color:var(--vk-header-start);">${escapeHtml(b.setor)}</strong></td>
              <td style="text-align:center; font-family:var(--font-mono); font-weight:700;">${b.casos}</td>
              <td style="text-align:center; font-family:var(--font-mono); color:#9F1239; font-weight:700;">${b.haircutMedio}</td>
              <td style="text-align:center; font-family:var(--font-mono); color:#065F46; font-weight:800;">${b.recupMedia}</td>
              <td>${escapeHtml(b.garantia)}</td>
              <td style="text-align:center;">
                <button class="btn-action" data-bench-setor="${escapeHtml(b.setor)}" data-bench-haircut="${b.haircutNum}" onclick="applyBenchmarkHaircutToCalc(this.getAttribute('data-bench-setor'), Number(this.getAttribute('data-bench-haircut')))">Usar ${b.haircutMedio} na Calc.</button>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

function applyBenchmarkHaircutToCalc(setorName, haircutNum) {
  modelHaircutPct = Number(haircutNum);
  switchMainSection('precificacao', 'calc_haircut');
  showToast(`Benchmark de ${setorName} (Haircut ${haircutNum}%) aplicado na Calculadora!`);
}

function renderPitchPptxSubmodule(d, selectorBar, container) {
  const m = computeAdvisoryFeeMetrics();
  const isClientExternal = pitchDeckMode !== 'internal_ic';
  const slidesPreview = typeof buildLivePitchSlidesSpec === 'function' ? buildLivePitchSlidesSpec(d, m, isClientExternal) : [];
  const activeIdx = Math.min(Math.max(0, Number(pitchActiveSlideIdx || 0)), Math.max(0, slidesPreview.length - 1));
  const activeSlide = slidesPreview[activeIdx] || { num: 1, kicker: 'VALKNUT', title: d.empresa, bodyHtml: '' };

  container.innerHTML = selectorBar + `
    <div class="calc-layout-grid">
      <div class="calc-controls-panel">
        <div style="font-family:var(--font-mono); font-size:11px; font-weight:800; color:var(--vk-header-start); text-transform:uppercase; margin-bottom:10px;">
          Configurar Proposta (.PPTX Nativo &amp; Sala 16:9)
        </div>

        <div class="calc-field-group">
          <div class="calc-field-label">
            <span>1. Modo de Governança do Deck</span>
            <span class="val-badge" style="background:${isClientExternal ? '#ECFDF5' : '#FEF3C7'}; color:${isClientExternal ? '#065F46' : '#92400E'};">${isClientExternal ? 'CLIENT-SAFE' : 'USO INTERNO'}</span>
          </div>
          <select class="clean-select" style="width:100%;" aria-label="Modo de Governança da Apresentação" onchange="pitchDeckMode=this.value; renderSectionContent();">
            <option value="client_external" ${isClientExternal ? 'selected' : ''}>🛡️ Proposta Comercial Externa (Cliente / Conselho / Credor)</option>
            <option value="internal_ic" ${!isClientExternal ? 'selected' : ''}>🔎 Dossiê Interno de Originação (IC Memo — Mesa Valknut)</option>
          </select>
          <div style="font-size:10.5px; color:var(--text-muted); margin-top:4px; line-height:1.35;">
            ${isClientExternal
              ? 'Remove Fit Score interno e o Mapa de 3 Portas; insere Governança do Turnaround e 4 Tombstones Setoriais Anonimizados.'
              : 'Mantém Fit Score de Originação, QSA completo e Estratégia das 3 Portas para comitê interno da mesa.'}
          </div>
        </div>

        <div class="calc-field-group">
          <div class="calc-field-label"><span>2. Ângulo do Mandato Valknut</span></div>
          <select class="clean-select" style="width:100%;" aria-label="Ângulo do Mandato Valknut" onchange="pitchMandateType=this.value; renderSectionContent();">
            <option value="Debtor-Side / Financial Advisory & Turnaround (RJ/PRE)" ${pitchMandateType.includes('Debtor') ? 'selected' : ''}>Debtor-Side / Financial Advisory &amp; Turnaround (RJ/PRE)</option>
            <option value="Creditor-Side & Watchdog Independente" ${pitchMandateType.includes('Creditor') && !pitchMandateType.includes('Carve-out') ? 'selected' : ''}>Creditor-Side &amp; Watchdog Independente</option>
            <option value="Estruturação de DIP Financing & M&A Distressed (UPI)" ${pitchMandateType.includes('DIP') ? 'selected' : ''}>Estruturação de DIP Financing &amp; M&amp;A Distressed (UPI)</option>
            <option value="Gestão Interina (CRO) & Renegociação Bancária" ${pitchMandateType.includes('CRO') && !pitchMandateType.includes('Carve-out') ? 'selected' : ''}>Gestão Interina (CRO) &amp; Renegociação Bancária</option>
            <option value="Carve-out de Ativos & Estabilização Pós-Execução (Credor / CRO)" ${pitchMandateType.includes('Carve-out') ? 'selected' : ''}>Carve-out de Ativos &amp; Estabilização Pós-Execução (Credor / CRO)</option>
            <option value="Monetização de Ativos Non-Core (UPIs, Legal Claims, Carbono & Funding Estruturado)" ${pitchMandateType.includes('Non-Core') ? 'selected' : ''}>Monetização de Ativos Non-Core (UPIs, Legal Claims, Carbono &amp; Funding)</option>
          </select>
        </div>

        <div class="calc-field-group">
          <div class="calc-field-label"><span>3. Destinatário / Cliente-Alvo</span></div>
          <input type="text" class="calc-num-input" aria-label="Destinatário ou Cliente-Alvo da proposta" value="${escapeHtml(pitchTargetRecipient)}" onchange="pitchTargetRecipient=this.value; renderSectionContent();">
        </div>

        <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
          <div class="calc-field-group">
            <div class="calc-field-label"><span>Retainer (R$k)</span><span class="val-badge">R$ ${m.retainerMensalMil}k</span></div>
            <input type="number" class="calc-num-input" aria-label="Retainer Mensal em R$ mil" value="${m.retainerMensalMil}" step="5" onchange="pitchRetainerMensal=Number(this.value)||0; renderSectionContent();">
          </div>
          <div class="calc-field-group">
            <div class="calc-field-label"><span>Prazo (Meses)</span><span class="val-badge">${m.mesesMandato}m</span></div>
            <input type="number" class="calc-num-input" aria-label="Prazo do mandato em meses" value="${m.mesesMandato}" step="1" onchange="modelMandateMonths=Number(this.value)||12; renderSectionContent();">
          </div>
        </div>

        <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
          <div class="calc-field-group">
            <div class="calc-field-label"><span>Success Fee (%)</span><span class="val-badge">${m.successFeePct.toFixed(2).replace('.', ',')}%</span></div>
            <input type="number" class="calc-num-input" aria-label="Success Fee percentual na proposta" value="${Number(m.successFeePct.toFixed(2))}" step="0.25" onchange="pitchSuccessFeePct=Number(this.value)||0; renderSectionContent();">
          </div>
          <div class="calc-field-group">
            <div class="calc-field-label"><span>Offset (%)</span><span class="val-badge">${m.offsetPct}%</span></div>
            <input type="number" class="calc-num-input" aria-label="Offset de Retainer percentual na proposta" value="${m.offsetPct}" step="5" min="0" max="100" onchange="modelRetainerOffsetPct=Number(this.value)||0; renderSectionContent();">
          </div>
        </div>

        <div style="display:flex; flex-direction:column; gap:7px; margin-top:6px;">
          <button type="button" class="btn-solid" style="width:100%; justify-content:center; padding:11px; font-size:12.5px;" onclick="generatePitchDeckPptx('${escapeHtml(String(d.id))}')">
            📊 Baixar .PPTX Nativo (Tabelas + Gráficos — 8 Slides)
          </button>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px;">
            <button type="button" class="btn-action" style="justify-content:center; padding:7px;" onclick="selectSubTab('mandate_letter')">📝 Carta-Proposta A4</button>
            <button type="button" class="btn-action" style="justify-content:center; padding:7px;" onclick="promptEditAnonymizedTombstones()">🏛️ Editar Tombstones</button>
          </div>
        </div>
      </div>

      <div class="chart-panel">
        <div class="chart-panel-header">
          <div>
            <h3>Palco Ao Vivo 16:9 — ${isClientExternal ? 'Proposta Externa (Client-Safe)' : 'Dossiê Interno (IC Memo)'}</h3>
            <p>Apresente direto na reunião (Zoom/Teams) ou exporte em PowerPoint nativo com gráficos Waterfall &amp; Debt Bridge</p>
          </div>
          <div style="display:flex; gap:6px; align-items:center;">
            <button type="button" class="btn-action" style="padding:4px 9px; font-size:11px;" onclick="stepPitchSlide(-1)">&lsaquo;</button>
            <span class="chart-tag">SLIDE ${activeIdx + 1} / ${slidesPreview.length || 8}</span>
            <button type="button" class="btn-action" style="padding:4px 9px; font-size:11px;" onclick="stepPitchSlide(1)">&rsaquo;</button>
            <button type="button" class="btn-solid" style="padding:4px 10px; font-size:11px;" onclick="enterPitchFullscreenStage()">🖥️ Tela Cheia</button>
          </div>
        </div>

        <div class="pitch-live-stage-wrap">
          <div class="pitch-slide-canvas-16x9" id="pitchLiveStageCanvas">
            ${activeSlide.bodyHtml}
          </div>
          <div class="pitch-thumb-strip" role="tablist" aria-label="Miniaturas dos 8 Slides">
            ${slidesPreview.map((sl, i) => `
              <button type="button" class="pitch-thumb-btn ${i === activeIdx ? 'active' : ''}" onclick="pitchActiveSlideIdx=${i}; renderSectionContent();" title="${escapeHtml(sl.title)}">
                ${i + 1}. ${escapeHtml(sl.shortTab)}
              </button>
            `).join('')}
          </div>
        </div>
      </div>
    </div>
  `;
}

async function generatePitchDeckPptx(dealId) {
  const ok = await ensurePptxGenLoaded();
  if (!ok || typeof PptxGenJS === 'undefined') {
    showToast('Não foi possível carregar o motor PowerPoint (.pptx). Verifique sua conexão.');
    return;
  }

  let d = null;
  if (typeof selectedTier0CalcTarget !== 'undefined' && selectedTier0CalcTarget && (String(dealId) === 'tier0' || String(selectedTier0CalcTarget.id) === String(dealId))) {
    d = selectedTier0CalcTarget;
  } else if (dealId !== undefined && dealId !== null && String(dealId) !== '') {
    d = DEALS_DATA.find(x => String(x.id) === String(dealId)) || null;
  }
  if (!d) d = getActiveModelingDeal();
  if (!d) {
    showToast('Selecione um caso válido antes de gerar a apresentação.');
    return;
  }

  const safeStr = (val, fb) => {
    const s = val === undefined || val === null ? '' : String(val).trim();
    return (!s || s === 'undefined' || s === 'null') ? fb : s;
  };

  const isClientExternal = pitchDeckMode !== 'internal_ic';
  const empresaNome = safeStr(d.empresa, 'Caso em Monitoramento');
  const cnpjTxt = safeStr(d.cnpj, 'Em apuração cadastral');
  const setorTxt = safeStr(d.setor_macro, 'Corporate / Special Situations');
  const cidadeTxt = safeStr(d.cidade, 'São Paulo');
  const ufTxt = safeStr(d.uf, 'SP');
  const descEmpresa = safeStr(d.descricao_empresa, `${empresaNome} — operação estruturada no segmento de ${setorTxt}.`);
  const faseTxt = safeStr(d.fase, 'Reestruturação Financeira');
  const tribunalTxt = safeStr(d.tribunal, 'Foro Competente / Mercado de Capitais');
  const processoTxt = safeStr(d.processo, 'Negociação Estruturada');
  const advTxt = safeStr(d.advocacia, 'Assessoria Jurídica Constituída');
  const ajTxt = safeStr(d.aj, 'Não aplicável / Aguardando');
  const credoresTxt = safeStr(d.credores, 'Instituições financeiras, investidores de mercado de capitais e fornecedores estratégicos.');
  const perfilPassivoTxt = safeStr(d.perfil_passivo, 'Passivo financeiro sujeito a alongamento e adequação à geração de caixa operacional.');
  const afTxt = safeStr(d.agentes_fiduciarios, 'Conforme escrituras de emissão');
  const secTxt = safeStr(d.securitizadoras, 'Crédito Bancário / Mercado de Capitais');
  const proxAcoesTxt = safeStr(d.proximas_acoes, 'Diagnóstico de caixa de 13 semanas, preservação de liquidez operacional e negociação coordenada.');
  const passivoNum = Number(d.passivo_mm || modelCustomPassivo || 100);
  const scoreNum = Number(d.score || 8.5);
  const fitObj = typeof computeOriginationFitScore === 'function' ? computeOriginationFitScore(d) : { score: 7.8, tier: 'Alta Aderência', reasons: [] };
  const fitScoreNum = VK ? VK.normalizeFitTo10(d.fit_score || fitObj.score || 7.8) : Number(d.fit_score || 7.8);
  const qsaRec = getQsaForCnpj(d.cnpj);
  const qsaList = (qsaRec && Array.isArray(qsaRec.qsa)) ? qsaRec.qsa.slice(0, 5) : [];

  const parsed = parseThesisRegex(safeStr(d.tese, descEmpresa));
  const m = computeAdvisoryFeeMetrics();
  const wf = typeof computeWaterfallMetrics === 'function' ? computeWaterfallMetrics(d) : null;
  const tombstones = typeof getAnonymizedTombstones === 'function' ? getAnonymizedTombstones() : DEFAULT_ANONYMIZED_TOMBSTONES;

  const monthNamesPt = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  const isoToday = getBrazilTodayIso();
  const [yrStr, moStr] = isoToday.split('-');
  const mesAnoAtual = `${monthNamesPt[Math.max(0, (Number(moStr) || 1) - 1)]}/${yrStr}`;

  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.author = 'VALKNUT — SPECIAL SITUATIONS';
  pptx.company = 'Valknut Special Situations';
  pptx.title = `${isClientExternal ? 'Proposta Comercial' : 'IC Memo'} - ${empresaNome}`;

  const footerConfidential = isClientExternal
    ? 'ESTRITAMENTE CONFIDENCIAL — SUJEITO A NDA // VALKNUT SPECIAL SITUATIONS — Assessoria estritamente econômico-financeira (sem sobreposição jurídica / OAB).'
    : 'USO INTERNO EXCLUSIVO — COMITÊ DE ORIGINAÇÃO VALKNUT SPECIAL SITUATIONS // DADOS FORENSES & ESTRATÉGIA DE ABORDAGEM.';

  pptx.defineSlideMaster({
    title: 'VALKNUT_MASTER',
    background: { color: 'F4F5F2' },
    slideNumber: { x: 12.45, y: 7.12, w: 0.55, h: 0.25, fontSize: 8.5, bold: true, color: '063630', fontFace: 'Arial' },
    objects: [
      { rect: { x: 0, y: 7.06, w: '100%', h: 0.44, fill: { color: 'E6E9DC' } } },
      { rect: { x: 0, y: 7.04, w: '100%', h: 0.025, fill: { color: 'A5AC82' } } },
      { text: { text: footerConfidential, options: { x: 0.45, y: 7.12, w: 11.8, h: 0.26, fontSize: 7.5, color: '475569', fontFace: 'Arial' } } }
    ]
  });

  function addMasterSlide(actionTitle, kickerSub) {
    const sl = pptx.addSlide({ masterName: 'VALKNUT_MASTER' });
    sl.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: '100%', h: 0.88, fill: { color: '063630' } });
    sl.addShape(pptx.ShapeType.rect, { x: 0, y: 0.88, w: '100%', h: 0.045, fill: { color: '9EA581' } });
    sl.addText('VALKNUT — SPECIAL SITUATIONS', { x: 0.45, y: 0.11, w: 7, h: 0.22, fontSize: 9.5, bold: true, color: 'A5AC82', fontFace: 'Arial' });
    sl.addText(actionTitle, { x: 0.45, y: 0.34, w: 12.3, h: 0.42, fontSize: 16.5, bold: true, color: 'E6E9DC', fontFace: 'Arial' });
    if (kickerSub) {
      sl.addText(kickerSub, { x: 0.45, y: 0.98, w: 12.4, h: 0.26, fontSize: 10.5, italic: true, color: '475569', fontFace: 'Arial' });
    }
    return sl;
  }

  // Slide 1: Capa Institucional
  const s1 = pptx.addSlide();
  s1.background = { color: '063630' };
  s1.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 0.24, h: '100%', fill: { color: '9EA581' } });
  s1.addText('VALKNUT', { x: 0.8, y: 1.25, w: 10, h: 0.65, fontSize: 38, bold: true, color: 'E6E9DC', charSpacing: 6, fontFace: 'Arial' });
  s1.addText('SPECIAL SITUATIONS // ASSESSORIA FINANCEIRA, TURNAROUND & DISTRESSED M&A', { x: 0.8, y: 1.92, w: 11.5, h: 0.35, fontSize: 12, bold: true, color: 'A5AC82', fontFace: 'Arial' });
  s1.addShape(pptx.ShapeType.rect, { x: 0.8, y: 2.45, w: 3.2, h: 0.04, fill: { color: 'A5AC82' } });
  s1.addText(`${isClientExternal ? 'PROPOSTA DE ASSESSORIA FINANCEIRA ESTRATÉGICA' : 'DOSSIÊ DE ORIGINAÇÃO (IC MEMO INTERNO)'}:\n${empresaNome}`, { x: 0.8, y: 2.75, w: 11.5, h: 1.35, fontSize: 23, bold: true, color: 'FFFFFF', fontFace: 'Arial' });
  const coverMetaLine = isClientExternal
    ? `Escopo Proposto: ${safeStr(pitchMandateType, 'Financial Advisory & Turnaround')}\nEndereçado a: ${safeStr(pitchTargetRecipient, 'Conselho de Administração & Diretoria Executiva')}\nPassivo de Referência: R$ ${formatNumberBR(passivoNum)} Milhões  |  Data: ${mesAnoAtual}  |  Estritamente Confidencial (Sujeito a NDA)`
    : `Ângulo Tático: ${safeStr(pitchMandateType, 'Financial Advisory')}\nAlvo: ${safeStr(pitchTargetRecipient, 'Comitê')}\nPassivo: ${formatPassivoBR(passivoNum)}  |  Origination Fit Interno: ${formatFitBR(fitScoreNum)}/10  |  Score Forense: ${formatScoreBR(scoreNum)}/10  |  ${mesAnoAtual}`;
  s1.addText(coverMetaLine, { x: 0.8, y: 4.65, w: 11.5, h: 1.35, fontSize: 12.5, color: 'E6E9DC', fontFace: 'Arial' });

  // Slide 2: Executive Summary + KPI Cards + Precedentes Setoriais (Tabela Nativa)
  const s2 = addMasterSlide(`1. Sumário Executivo & Contexto Setorial — ${empresaNome}`, `${cnpjTxt}  |  ${setorTxt}  |  ${cidadeTxt}/${ufTxt}`);
  const kpiCards = [
    ['PASSIVO MONITORADO', formatPassivoBR(passivoNum), faseTxt.slice(0, 28)],
    ['ECONOMIA / REDUÇÃO ALVO', `R$ ${m.economiaMM.toFixed(1).replace('.', ',')} MM`, `Haircut / Alongamento: ${m.haircutPct}%`],
    ['DÍVIDA PÓS-PLANO', `R$ ${m.creditoRecupMM.toFixed(1).replace('.', ',')} MM`, `Recuperação Implícita: ${m.recupPct}%`],
    ['HORIZONTE DE EXECUÇÃO', `${m.mesesMandato} Meses`, `ROI Estimado: ${m.roiClienteEconomia.toFixed(1).replace('.', ',')}x s/ Fee`]
  ];
  kpiCards.forEach((kc, idx) => {
    const xPos = 0.45 + idx * 3.16;
    s2.addShape(pptx.ShapeType.rect, { x: xPos, y: 1.32, w: 2.98, h: 1.15, fill: { color: 'FFFFFF' }, line: { color: 'C8CEB0', pt: 1 } });
    s2.addText(kc[0], { x: xPos + 0.12, y: 1.40, w: 2.74, h: 0.22, fontSize: 8.5, bold: true, color: '38686A', fontFace: 'Arial' });
    s2.addText(kc[1], { x: xPos + 0.12, y: 1.64, w: 2.74, h: 0.38, fontSize: 15.5, bold: true, color: '063630', fontFace: 'Arial' });
    s2.addText(kc[2], { x: xPos + 0.12, y: 2.06, w: 2.74, h: 0.28, fontSize: 9, color: '64748B', fontFace: 'Arial' });
  });
  s2.addText([
    { text: 'VISÃO GERAL DA OPERAÇÃO & ENQUADRAMENTO:\n', options: { bold: true, color: '063630', fontSize: 11 } },
    { text: `${descEmpresa}\n• Foro / Referência: ${tribunalTxt} (${processoTxt})\n• Assessoria Jurídica Mapeada: ${advTxt}`, options: { color: '1E293B', fontSize: 10.5 } }
  ], { x: 0.45, y: 2.62, w: 12.42, h: 1.55, fill: { color: 'FFFFFF' }, line: { color: 'CBD5E1', pt: 0.8 }, margin: 10, fontFace: 'Arial' });

  // Precedentes do Comparador (selectedCompIds) ou pares do mesmo setor
  const peerPool = selectedCompIds.length > 0
    ? selectedCompIds.map(id => DEALS_DATA.find(x => Number(x.id) === Number(id))).filter(Boolean)
    : DEALS_DATA.filter(x => x.setor_macro === d.setor_macro && x.id !== d.id).slice(0, 3);
  const compRows = [
    [
      { text: 'Precedente / Benchmark Setorial', options: { bold: true, fill: { color: '063630' }, color: 'E6E9DC' } },
      { text: 'UF / Modalidade', options: { bold: true, fill: { color: '063630' }, color: 'E6E9DC' } },
      { text: 'Passivo (R$ MM)', options: { bold: true, fill: { color: '063630' }, color: 'E6E9DC', align: 'right' } },
      { text: 'Haircut Ref.', options: { bold: true, fill: { color: '063630' }, color: 'E6E9DC', align: 'center' } }
    ],
    ...(peerPool.length > 0 ? peerPool.slice(0, 3) : [d]).map(p => {
      const pRec = computeDynamicRecovery(p);
      return [
        { text: String(p.empresa || '').slice(0, 44), options: { fill: { color: 'FFFFFF' }, color: '0F172A', bold: true } },
        { text: `${p.uf || 'BR'} • ${p.subtipo_processo || p.tipo_processo || 'RJ/PRE'}`, options: { fill: { color: 'FFFFFF' }, color: '475569' } },
        { text: `R$ ${formatNumberBR(p.passivo_mm)} MM`, options: { fill: { color: 'FFFFFF' }, color: '063630', align: 'right' } },
        { text: `${pRec.haircutPct}%`, options: { fill: { color: 'FFFFFF' }, color: '991B1B', align: 'center', bold: true } }
      ];
    })
  ];
  s2.addTable(compRows, { x: 0.45, y: 4.35, w: 12.42, colW: [5.4, 3.0, 2.2, 1.82], fontSize: 9.5, border: { pt: 0.5, color: 'CBD5E1' }, fontFace: 'Arial', rowH: 0.42 });

  // Slide 3: Diagnóstico em 3 Pilares
  const s3 = addMasterSlide('2. Diagnóstico Estruturado & Tese de Preservação de Valor', 'Leitura independente das causas operacionais/financeiras, pressão de curto prazo e alavancas de solução');
  const pillars = [
    ['1. ORIGEM & ESTRUTURA DE CAPITAL', safeStr(parsed.causa, descEmpresa), 'FFFFFF', '063630'],
    ['2. PRESSÃO DE LIQUIDEZ CURTO PRAZO', safeStr(parsed.gargalo, faseTxt), 'FFFBEB', 'B45309'],
    ['3. PLANO DE AÇÃO & CRIAÇÃO DE VALOR', safeStr(parsed.mandato, proxAcoesTxt), 'ECEFE4', '063630']
  ];
  pillars.forEach((pl, idx) => {
    const xP = 0.45 + idx * 4.21;
    s3.addShape(pptx.ShapeType.rect, { x: xP, y: 1.40, w: 4.0, h: 0.44, fill: { color: pl[3] } });
    s3.addText(pl[0], { x: xP + 0.12, y: 1.45, w: 3.76, h: 0.32, fontSize: 10, bold: true, color: 'FFFFFF', fontFace: 'Arial' });
    s3.addText(pl[1], { x: xP, y: 1.84, w: 4.0, h: 4.85, fill: { color: pl[2] }, line: { color: pl[3], pt: 1.2 }, fontSize: 11, color: '1E293B', valign: 'top', margin: 12, fontFace: 'Arial' });
  });

  // Slide 4: Estrutura de Capital 6 Faixas (Tabela Nativa + Classe Fulcrum)
  const s4 = addMasterSlide('3. Mapa de Stakeholders & Estrutura do Passivo por Classe', `Credores, Agentes Fiduciários (${afTxt.slice(0, 42)}) e cascata da Lei 11.101/05`);
  const wfRowsData = wf && Array.isArray(wf.classes) ? wf.classes : [];
  const fulcrumName = wf && wf.fulcrumClass ? wf.fulcrumClass : 'Classe III — Quirografários';
  const bucketTableRows = [
    [
      { text: 'Faixa / Classe de Crédito', options: { bold: true, fill: { color: '063630' }, color: 'E6E9DC' } },
      { text: '% Passivo', options: { bold: true, fill: { color: '063630' }, color: 'E6E9DC', align: 'right' } },
      { text: 'Exposição (R$ MM)', options: { bold: true, fill: { color: '063630' }, color: 'E6E9DC', align: 'right' } },
      { text: 'Recup. Liquidação', options: { bold: true, fill: { color: '063630' }, color: 'E6E9DC', align: 'center' } },
      { text: 'Status / Fulcrum', options: { bold: true, fill: { color: '063630' }, color: 'E6E9DC', align: 'center' } }
    ],
    ...(wfRowsData.length > 0 ? wfRowsData.map(c => {
      const isFulcrum = fulcrumName.includes(c.shortLabel || c.label);
      const bg = isFulcrum ? 'FEF3C7' : 'FFFFFF';
      return [
        { text: c.label, options: { fill: { color: bg }, bold: isFulcrum, color: '0F172A' } },
        { text: `${Number(c.pctPassivo || 0).toFixed(1)}%`, options: { fill: { color: bg }, align: 'right', color: '334155' } },
        { text: `R$ ${Number(c.exposureMM || 0).toFixed(1).replace('.', ',')}M`, options: { fill: { color: bg }, align: 'right', bold: true, color: '063630' } },
        { text: `${Number(c.liqRecupPct || 0).toFixed(0)}%`, options: { fill: { color: bg }, align: 'center', color: '991B1B' } },
        { text: isFulcrum ? '★ CLASSE FULCRUM' : 'Mapeada', options: { fill: { color: bg }, align: 'center', bold: isFulcrum, color: isFulcrum ? '92400E' : '64748B' } }
      ];
    }) : [])
  ];
  if (bucketTableRows.length > 1) {
    s4.addTable(bucketTableRows, { x: 0.45, y: 1.38, w: 7.55, colW: [2.55, 1.0, 1.45, 1.2, 1.35], fontSize: 9.2, border: { pt: 0.5, color: 'CBD5E1' }, fontFace: 'Arial', rowH: 0.43 });
  }
  s4.addText([
    { text: 'CREDORES & AGENTES FIDUCIÁRIOS:\n', options: { bold: true, color: '063630', fontSize: 10.5 } },
    { text: `${credoresTxt.slice(0, 320)}\n\n`, options: { color: '1E293B', fontSize: 10 } },
    { text: 'GARANTIAS & COLATERAL:\n', options: { bold: true, color: '063630', fontSize: 10.5 } },
    { text: `${perfilPassivoTxt.slice(0, 260)}\n• Securitizadoras: ${secTxt}`, options: { color: '1E293B', fontSize: 10 } }
  ], { x: 8.18, y: 1.38, w: 4.68, h: 5.25, fill: { color: 'FFFFFF' }, line: { color: '063630', pt: 1.2 }, valign: 'top', margin: 11, fontFace: 'Arial' });

  // Slide 5: DIFERENCIADO POR MODO (Proposta Externa c/ Tombstones Anonimizados vs. IC Memo c/ 3 Portas)
  if (isClientExternal) {
    const s5 = addMasterSlide('4. Governança do Turnaround & Credenciais em Situações Especiais', 'Atuação independente ao lado da Diretoria e da Assessoria Jurídica, com histórico comprovado em transações complexas');
    s5.addText([
      { text: 'ARQUITETURA DE GOVERNANÇA DO MANDATO:\n\n', options: { bold: true, color: '063630', fontSize: 11.5 } },
      { text: '1. Preservação de Caixa & Operação (PMO 13 Semanas):\n', options: { bold: true, color: '063630', fontSize: 10.5 } },
      { text: 'Controle diário de liquidez, liberação técnica de travas fiduciárias e blindagem do capital de giro essencial.\n\n', options: { color: '1E293B', fontSize: 10 } },
      { text: '2. Interlocução Única com Bancos & Mercado de Capitais:\n', options: { bold: true, color: '063630', fontSize: 10.5 } },
      { text: `Modelagem econômico-financeira auditável (ICSD, VPL e Waterfall) para negociação com sindicato bancário e agentes fiduciários.\n\n`, options: { color: '1E293B', fontSize: 10 } },
      { text: '3. Alinhamento Integral com a Banca Jurídica:\n', options: { bold: true, color: '063630', fontSize: 10.5 } },
      { text: ` Escopo 100% financeiro e negocial, atuando em sinergia com ${advTxt} sem qualquer sobreposição jurídica.`, options: { color: '1E293B', fontSize: 10 } }
    ], { x: 0.45, y: 1.38, w: 5.75, h: 5.25, fill: { color: 'FFFFFF' }, line: { color: '063630', pt: 1.2 }, valign: 'top', margin: 12, fontFace: 'Arial' });

    tombstones.slice(0, 4).forEach((tb, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const xT = 6.42 + col * 3.24;
      const yT = 1.38 + row * 2.68;
      s5.addShape(pptx.ShapeType.rect, { x: xT, y: yT, w: 3.08, h: 2.48, fill: { color: 'ECEFE4' }, line: { color: '9EA581', pt: 1.2 } });
      s5.addShape(pptx.ShapeType.rect, { x: xT, y: yT, w: 3.08, h: 0.36, fill: { color: '063630' } });
      s5.addText(safeStr(tb.setor, 'Special Situations').toUpperCase(), { x: xT + 0.1, y: yT + 0.06, w: 2.88, h: 0.24, fontSize: 8.5, bold: true, color: 'E6E9DC', fontFace: 'Arial' });
      s5.addText(safeStr(tb.porte, 'R$ 500+ MM'), { x: xT + 0.12, y: yT + 0.46, w: 2.84, h: 0.36, fontSize: 15, bold: true, color: '063630', fontFace: 'Arial' });
      s5.addText(safeStr(tb.estrutura, 'Reestruturação de Passivo & Liquidez'), { x: xT + 0.12, y: yT + 0.88, w: 2.84, h: 1.45, fontSize: 9.5, color: '1E293B', valign: 'top', fontFace: 'Arial' });
    });
  } else {
    const s5 = addMasterSlide('4. [IC MEMO] QSA, Governança & Mapa das 3 Portas de Entrada', `Origination Fit Valknut: ${formatFitBR(fitScoreNum)}/10  |  Uso Exclusivo Interno da Mesa`);
    const qsaBullets = qsaList.length > 0
      ? qsaList.map(s => `• ${s.nome} (${s.qualificacao || 'Administrador'})`).join('\n')
      : '• Consultar QSA atualizado via BrasilAPI / Formulário de Referência CVM.';
    s5.addText(`QUADRO SOCIETÁRIO OFICIAL (RECEITA FEDERAL):\n\n${qsaBullets}`, { x: 0.45, y: 1.38, w: 5.8, h: 5.25, fill: { color: 'FFFFFF' }, line: { color: '063630', pt: 1.2 }, fontSize: 11, color: '1E293B', valign: 'top', margin: 12, fontFace: 'Arial' });
    s5.addText(`ESTRATÉGIA TÁTICA DE ABORDAGEM (3 PORTAS):\n\n1. Porta Credores & Fiduciários:\nMesas especiais e agentes (${afTxt}) p/ Creditor-Side ou Watchdog.\n\n2. Porta Banca Jurídica (${advTxt}):\nParceria complementar de modelagem econômico-financeira, DIP e UPI.\n\n3. Porta C-Level / Acionistas (QSA):\nAbordagem confidencial p/ diagnóstico de 13 semanas e standstill.`, { x: 6.45, y: 1.38, w: 6.4, h: 5.25, fill: { color: 'ECEFE4' }, line: { color: '9EA581', pt: 1.2 }, fontSize: 11, color: '063630', valign: 'top', margin: 12, fontFace: 'Arial' });
  }

  // Slide 6: Gráfico Nativo Debt Bridge + Comparativo Waterfall (PptxGenJS addChart!)
  const s6 = addMasterSlide('5. Ponte de Desalavancagem (Debt Bridge) & Geração de Valor', `Redução projetada de R$ ${m.economiaMM.toFixed(1).replace('.', ',')} MM (${m.haircutPct}%) rumo à Dívida Sustentável`);
  const chartDataBridge = [
    {
      name: 'R$ Milhões',
      labels: ['Passivo Atual', 'Deságio / VPL Plano', 'Venda UPI / PGFN', 'Dívida Pós-Plano'],
      values: [
        Number(m.passivoMM.toFixed(1)),
        Number((m.economiaMM * 0.72).toFixed(1)),
        Number((m.economiaMM * 0.28).toFixed(1)),
        Number(m.creditoRecupMM.toFixed(1))
      ]
    }
  ];
  s6.addChart(pptx.ChartType.bar, chartDataBridge, {
    x: 0.45, y: 1.42, w: 7.45, h: 5.15,
    barDir: 'col',
    chartColors: ['063630', '9EA581', '38686A', '0F766E'],
    showValue: true,
    showLegend: false,
    valAxisMinVal: 0,
    catAxisLabelFontSize: 9.5,
    valAxisLabelFontSize: 9
  });
  s6.addText([
    { text: 'SÍNTESE QUANTITATIVA DO PLANO:\n\n', options: { bold: true, color: '063630', fontSize: 11.5 } },
    { text: `• Passivo Endereçado: ${formatPassivoBR(m.passivoMM)}\n`, options: { bold: true, color: '1E293B', fontSize: 10.5 } },
    { text: `• Economia / Alívio Gerado: R$ ${m.economiaMM.toFixed(1).replace('.', ',')} MM (${m.haircutPct}%)\n`, options: { bold: true, color: '065F46', fontSize: 10.5 } },
    { text: `• Passivo Reperfilado: R$ ${m.creditoRecupMM.toFixed(1).replace('.', ',')} MM\n`, options: { color: '1E293B', fontSize: 10.5 } },
    { text: `• Liquidez / DIP Estimado: R$ ${formatNumberBR(modelDipTargetMM)} MM\n`, options: { color: '1E293B', fontSize: 10.5 } },
    { text: `• Potencial M&A / UPIs: R$ ${formatNumberBR(modelUpiTargetMM)} MM\n\n`, options: { color: '1E293B', fontSize: 10.5 } },
    { text: 'Proteção Legal:\n', options: { bold: true, color: '063630', fontSize: 10.5 } },
    { text: 'Alienação de ativos livre de sucessão (Arts. 60 e 141) e superprioridade para Dinheiro Novo (Arts. 69-A a 69-F da Lei 11.101/05).', options: { color: '475569', fontSize: 9.5 } }
  ], { x: 8.1, y: 1.42, w: 4.76, h: 5.15, fill: { color: 'FFFFFF' }, line: { color: '063630', pt: 1.2 }, valign: 'top', margin: 12, fontFace: 'Arial' });

  // Slide 7: Roadmap Executivo em 3 Fases (Chevrons Visuais) + Marcos Legais
  const s7 = addMasterSlide('6. Plano de Trabalho & Cronograma Executivo em 3 Fases', `Execução disciplinada ao longo de ${m.mesesMandato} meses com entregáveis semanais`);
  const cm = computeDynamicCalendarMeta(d);
  const marcoDt = safeStr(cm.data_marco_br || formatDateBR(cm.data_marco_iso), formatDateBR(isoToday));
  const marcoDesc = safeStr(cm.marco_label || cm.marco_principal || cm.tipo_marco, 'Marco Processual / Negocial');
  const chevShape = pptx.ShapeType.chevron || pptx.ShapeType.rect;
  const phases = [
    ['FASE I — SEMANAS 1 A 3', 'Estabilização & Caixa 13w', '• Implantação do Cash PMO 13 semanas\n• Data room financeiro e diagnóstico de travas\n• Tese de Standstill / Cautelar Art. 20-B', '063630'],
    ['FASE II — SEMANAS 4 A 10', 'Modelagem, DIP & Term Sheet', '• Laudo de capacidade de pagamento (ICSD)\n• Roadshow competitivo de DIP / venda de UPI\n• Negociação de Term Sheet com bancos e AFs', '38686A'],
    [`FASE III — ATÉ MÊS ${m.mesesMandato}`, 'Adesão, AGC & Homologação', '• Coleta de quórum qualificado (PRE / AGC)\n• Transação tributária PGFN (Lei 13.988/20)\n• Fechamento e homologação judicial', '6B7445']
  ];
  phases.forEach((ph, idx) => {
    const xPh = 0.45 + idx * 4.21;
    s7.addShape(chevShape, { x: xPh, y: 1.42, w: 4.02, h: 0.68, fill: { color: ph[3] } });
    s7.addText(`${ph[0]}\n${ph[1]}`, { x: xPh + 0.18, y: 1.46, w: 3.55, h: 0.58, fontSize: 9.8, bold: true, color: 'FFFFFF', fontFace: 'Arial' });
    s7.addText(ph[2], { x: xPh, y: 2.18, w: 4.02, h: 2.85, fill: { color: 'FFFFFF' }, line: { color: ph[3], pt: 1 }, fontSize: 10.2, color: '1E293B', valign: 'top', margin: 11, fontFace: 'Arial' });
  });
  s7.addText(`📌 PRÓXIMO MARCO CRÍTICO MAPEADO: ${marcoDt} — ${marcoDesc}\n• Foco Imediato: ${proxAcoesTxt}`, { x: 0.45, y: 5.22, w: 12.42, h: 1.38, fill: { color: 'ECEFE4' }, line: { color: '063630', pt: 1 }, fontSize: 10.5, bold: true, color: '063630', valign: 'middle', margin: 11, fontFace: 'Arial' });

  // Slide 8: Proposta de Honorários (Tabela Nativa + Callout de ROI p/ Cliente!)
  const safeMandate = safeStr(pitchMandateType, 'Debtor-Side / Financial Advisory & Turnaround');
  const s8 = addMasterSlide('7. Proposta Comercial & Alinhamento de Incentivos', `Modalidade: ${safeMandate}`);
  const feeRows = [
    [
      { text: 'Componente de Remuneração', options: { bold: true, fill: { color: '063630' }, color: 'E6E9DC' } },
      { text: 'Parâmetro / Base de Cálculo', options: { bold: true, fill: { color: '063630' }, color: 'E6E9DC' } },
      { text: 'Valor Estimado (R$ MM)', options: { bold: true, fill: { color: '063630' }, color: 'E6E9DC', align: 'right' } }
    ],
    [
      { text: '1. Retainer Fixo Mensal (Pró-Labore)', options: { bold: true, fill: { color: 'FFFFFF' } } },
      { text: `R$ ${m.retainerMensalMil} mil/mês × ${m.mesesMandato} meses${m.signingFeeMil > 0 ? ` (+ R$ ${m.signingFeeMil}k Signing)` : ''}`, options: { fill: { color: 'FFFFFF' } } },
      { text: `R$ ${m.retainerTotalMM.toFixed(2).replace('.', ',')} MM`, options: { fill: { color: 'FFFFFF' }, align: 'right', bold: true } }
    ],
    [
      { text: `2. Taxa de Êxito (${modelUseRatchet ? 'Ratchet Progressivo' : `${m.successFeePct.toFixed(2).replace('.', ',')}%`})`, options: { bold: true, fill: { color: 'FFFFFF' } } },
      { text: `${m.baseLabel}`, options: { fill: { color: 'FFFFFF' } } },
      { text: `R$ ${m.successBrutoMM.toFixed(2).replace('.', ',')} MM`, options: { fill: { color: 'FFFFFF' }, align: 'right', bold: true } }
    ],
    [
      { text: `3. Cláusula de Offset (${m.offsetPct}% do Retainer)`, options: { bold: true, fill: { color: 'FFFFFF' }, color: '991B1B' } },
      { text: `Deduzido integralmente da Taxa de Êxito na homologação`, options: { fill: { color: 'FFFFFF' }, color: '991B1B' } },
      { text: `- R$ ${m.offsetDeduzidoMM.toFixed(2).replace('.', ',')} MM`, options: { fill: { color: 'FFFFFF' }, align: 'right', bold: true, color: '991B1B' } }
    ],
    ...(m.tranchesExtrasMM > 0 ? [[
      { text: '4. Tranches Específicas (Captação DIP / M&A UPI)', options: { bold: true, fill: { color: 'FFFFFF' } } },
      { text: `Pagas exclusivamente no desembolso do New Money ou fechamento da UPI`, options: { fill: { color: 'FFFFFF' } } },
      { text: `R$ ${m.tranchesExtrasMM.toFixed(2).replace('.', ',')} MM`, options: { fill: { color: 'FFFFFF' }, align: 'right', bold: true } }
    ]] : []),
    [
      { text: 'REMUNERAÇÃO TOTAL LÍQUIDA ESTIMADA', options: { bold: true, fill: { color: 'ECEFE4' }, color: '063630' } },
      { text: `Equivalente a ${m.takeRatePassivoPct.toFixed(2).replace('.', ',')}% do passivo (${m.milestoneStandstillPct}% Standstill / ${100 - m.milestoneStandstillPct}% Homologação)`, options: { bold: true, fill: { color: 'ECEFE4' }, color: '063630' } },
      { text: `R$ ${m.totalHonorariosMM.toFixed(2).replace('.', ',')} MM`, options: { bold: true, fill: { color: 'ECEFE4' }, color: '063630', align: 'right' } }
    ]
  ];
  s8.addTable(feeRows, { x: 0.45, y: 1.40, w: 8.55, colW: [3.1, 3.65, 1.8], fontSize: 9.8, border: { pt: 0.6, color: 'CBD5E1' }, fontFace: 'Arial', rowH: 0.58 });

  // Callout de ROI p/ o Cliente + Governança Contratual
  s8.addShape(pptx.ShapeType.rect, { x: 9.2, y: 1.40, w: 3.66, h: 2.35, fill: { color: '063630' } });
  s8.addText('RETORNO ESTIMADO AO CLIENTE', { x: 9.35, y: 1.54, w: 3.36, h: 0.25, fontSize: 9, bold: true, color: 'A5AC82', align: 'center', fontFace: 'Arial' });
  s8.addText(`${m.roiClienteEconomia.toFixed(1).replace('.', ',')}x`, { x: 9.35, y: 1.85, w: 3.36, h: 0.85, fontSize: 36, bold: true, color: 'E6E9DC', align: 'center', fontFace: 'Arial' });
  s8.addText(`Múltiplo de geração de valor / economia de dívida (R$ ${m.economiaMM.toFixed(1).replace('.', ',')} MM) sobre os honorários totais.`, { x: 9.35, y: 2.78, w: 3.36, h: 0.8, fontSize: 9.5, color: 'FFFFFF', align: 'center', fontFace: 'Arial' });

  s8.addText([
    { text: 'TERMOS DE GOVERNANÇA:\n', options: { bold: true, color: '063630', fontSize: 10 } },
    { text: '• Extraconcursalidade: créditos protegidos nos termos dos Arts. 67 e 84 da Lei 11.101/05.\n• Tail Period: 18 meses pós-encerramento para transações estruturadas durante o mandato.\n• Despesas reembolsáveis mediante aprovação prévia.', options: { color: '334155', fontSize: 9.2 } }
  ], { x: 9.2, y: 3.92, w: 3.66, h: 2.55, fill: { color: 'FFFFFF' }, line: { color: '9EA581', pt: 1.2 }, valign: 'top', margin: 10, fontFace: 'Arial' });

  const filePrefix = isClientExternal ? 'Valknut_Proposta_Comercial' : 'Valknut_IC_Memo_Interno';
  await pptx.writeFile({ fileName: `${filePrefix}_${empresaNome.replace(/[^a-zA-Z0-9]/g, '_').substring(0, 25)}.pptx` });
  showToast(`${isClientExternal ? 'Proposta Comercial Externa' : 'IC Memo Interno'} (.pptx nativo — 8 slides) gerado para ${empresaNome}!`);
}

// ==========================================================================
// MÓDULO 2: Ecossistema & Players (Bancas, AJs, Agentes Fiduciários & Varas — Saneado)
// ==========================================================================
function isGenericPlaceholderPlayer(str) {
  if (!str) return true;
  const s = String(str).toLowerCase().trim();
  const ignorePatterns = [
    'aguardando', 'em apuração', 'em apuracao', 'n/a', 'n/d', 'não informado', 'nao informado', 'sigilo',
    'monitoramento', 'em consulta', 'em sondagem', 'em tratativas',
    'em prospecção', 'em estruturação', 'em definição', 'a ser nomeado', 'a nomear', 'pelo juízo', 'pelo juizo',
    'em substituição', 'em eleição', 'em recurso', 'agravo', 'perante o tj', 'suspens', 'massa falida',
    'administrador judicial nomeado', 'perícia prévia nomeada',
    'banca especializada', 'assessoria financeira', 'assessoria jurídica', 'assessoria juridica',
    'escritório especializado', 'escritorio especializado', 'mandato preventivo'
  ];
  return ignorePatterns.some(p => s.includes(p));
}

function normalizeCanonicalPlayerName(rawName, tabType) {
  if (!rawName) return '';
  let s = String(rawName).replace(/\s+/g, ' ').trim();
  s = s.replace(/\s*\((?:Banca|Devedora|Credores|AJ|Perito|Sindicância|Substituto)[^)]*\)/gi, '').trim();
  s = s.replace(/\s+(?:Ltda\.?|S\/S|S\.A\.|Sociedade de Advogados)\s*$/i, '').trim();

  const lower = normalizeTextNoAccents(s);

  if (tabType === 'eco_ajs' || tabType === 'eco_aj') {
    if (lower.includes('laspro')) return 'Laspro Consultores';
    if (lower.includes('brizola') && lower.includes('japur')) return 'Brizola e Japur Administração Judicial';
    if (lower.includes('exm partners')) return 'EXM Partners';
    if (lower.includes('alvarez') && lower.includes('marsal')) return 'Alvarez & Marsal Administração Judicial';
    if (lower.includes('kroll')) return 'Kroll Administração Judicial';
    if (lower.includes('deloitte')) return 'Deloitte Touche Tohmatsu';
    if (lower.includes('pwc') || lower.includes('pricewaterhouse')) return 'PwC Brasil';
    if (lower.includes('kpmg')) return 'KPMG Corporate Finance';
    if (/\bey\b/.test(lower) || lower.includes('ernst & young')) return 'EY Turnaround & Restructuring';
    if (lower.includes('valor judicial')) return 'Valor Judicial';
    if (lower.includes('brasil trustee')) return 'Brasil Trustee Assessoria e Consultoria';
    if (lower.includes('quadra')) return 'Quadra Administração Judicial';
    if (lower.includes('wald')) return 'Wald Administração de Falências e Empresas em Recuperação Judicial';
  } else if (tabType === 'eco_bancas') {
    if (lower.includes('munhoz') || lower.includes('mattos filho')) return 'Mattos Filho, Veiga Filho, Marrey Jr e Quiroga Advogados';
    if (lower.includes('pinheiro neto')) return 'Pinheiro Neto Advogados';
    if (lower.includes('felsberg')) return 'Felsberg Advogados';
    if (lower.includes('bumachar') || lower.includes('padis')) return 'Padis Mattar Advogados';
    if (/\btwk\b/.test(lower)) return 'TWK Advogados';
    if (lower.includes('galdino') || lower.includes('coelho')) return 'Galdino & Coelho Advogados';
    if (lower.includes('tozzinifreire') || lower.includes('tozzini freire')) return 'TozziniFreire Advogados';
    if (lower.includes('machado meyer')) return 'Machado Meyer Advogados';
    if (lower.includes('lefosse')) return 'Lefosse Advogados';
    if (lower.includes('cescon')) return 'Cescon, Barrieu, Flesch & Barreto Advogados';
    if (lower.includes('veirano')) return 'Veirano Advogados';
    if (/\bbma\b/.test(lower) || lower.includes('barbosa mussnich')) return 'BMA — Barbosa Müssnich Aragão';
    if (lower.includes('stocche forbes')) return 'Stocche Forbes Advogados';
    if (lower.includes('tauil') || lower.includes('chequer')) return 'Tauil & Chequer Advogados (Mayer Brown)';
    if (lower.includes('demarest')) return 'Demarest Advogados';
  } else if (tabType === 'eco_varas') {
    const lowerOrd = lower.replace(/ª/g, 'a').replace(/º/g, 'o');
    if (lowerOrd.includes('tjsp') && lowerOrd.includes('1a vara') && lowerOrd.includes('falencias')) return 'TJSP - 1ª Vara de Falências e RJs da Capital';
    if (lowerOrd.includes('tjsp') && lowerOrd.includes('2a vara') && lowerOrd.includes('falencias')) return 'TJSP - 2ª Vara de Falências e RJs da Capital';
    if (lowerOrd.includes('tjsp') && lowerOrd.includes('3a vara') && lowerOrd.includes('falencias')) return 'TJSP - 3ª Vara de Falências e RJs da Capital';
    if (lowerOrd.includes('tjrj') && lowerOrd.includes('varas empresariais')) return 'TJRJ - Varas Empresariais da Capital';
  }
  return s;
}

const ECO_FIDUCIARIOS_MATCHERS = [
  { name: 'Vórtx DTVM', test: (raw, norm) => norm.includes('vortx') },
  { name: 'Pentágono DTVM', test: (raw, norm) => norm.includes('pentagono') },
  { name: 'Oliveira Trust DTVM', test: (raw, norm) => norm.includes('oliveira trust') },
  { name: 'Simplific Pavarini DTVM', test: (raw, norm) => norm.includes('pavarini') || norm.includes('simplific') },
  { name: 'Opea Securitizadora', test: (raw, norm) => /\bopea\b/.test(norm) },
  { name: 'Vert Securitizadora', test: (raw) => RX_VERT_SEC.test(raw) },
  { name: 'Virgo Securitizadora', test: (raw, norm) => /\bvirgo\b/.test(norm) },
  { name: 'Reit Securitizadora', test: (raw) => RX_REIT_SEC.test(raw) },
  { name: 'Euro Securitizadora', test: (raw) => RX_EURO_SEC.test(raw) },
  { name: 'True Securitizadora', test: (raw, norm) => /\btrue\s+securitizadora\b/.test(norm) },
  { name: 'Habitasec Securitizadora', test: (raw, norm) => /\bhabitasec\b/.test(norm) },
  { name: 'Canal Securitizadora', test: (raw, norm) => /\bcanal\s+securitizadora\b/.test(norm) },
  { name: 'Isec Securitizadora', test: (raw, norm) => /\bisec\b/.test(norm) },
  { name: 'Ignis Securitizadora', test: (raw, norm) => /\bignis\s+securitizadora\b/.test(norm) },
  { name: 'Audax Securitizadora', test: (raw, norm) => /\baudax\s+securitizadora\b/.test(norm) }
];

function renderEcossistemaSection(deals, container) {
  const baseDeals = DEALS_DATA.filter(matchesPassivoCutoff);
  const groups = {};
  let unmappedDealsCount = 0;

  const categoryMap = {
    eco_bancas: 'Ecossistema • Banca Jurídica',
    eco_ajs: 'Ecossistema • Administrador Judicial',
    eco_aj: 'Ecossistema • Administrador Judicial',
    eco_fiduciarios: 'Ecossistema • Agente Fiduciário / Securitizadora',
    eco_varas: 'Ecossistema • Juízo / Vara Empresarial'
  };
  const categoryLabel = categoryMap[currentSubTab] || 'Ecossistema';

  baseDeals.forEach(d => {
    let keyList = [];
    if (currentSubTab === 'eco_ajs' || currentSubTab === 'eco_aj') {
      const ajRaw = (d.aj || d.administrador_judicial || d.adm_judicial || '').trim();
      if (ajRaw && !isGenericPlaceholderPlayer(ajRaw)) {
        keyList = ajRaw.split(/\s*(?:\/\/|\+|;|\s+\/\s+)\s*/).map(s => normalizeCanonicalPlayerName(s.trim(), currentSubTab)).filter(s => s && !isGenericPlaceholderPlayer(s));
      } else {
        unmappedDealsCount += 1;
      }
    } else if (currentSubTab === 'eco_bancas') {
      const advRaw = (d.advocacia || '').trim();
      if (advRaw && !isGenericPlaceholderPlayer(advRaw)) {
        keyList = advRaw.split(/\s*(?:\/\/|\+|;|\s+\/\s+)\s*/).map(s => normalizeCanonicalPlayerName(s.trim(), currentSubTab)).filter(s => s && !isGenericPlaceholderPlayer(s));
      } else {
        unmappedDealsCount += 1;
      }
    } else if (currentSubTab === 'eco_fiduciarios') {
      const rawFiduciaryCorpus = [d.agentes_fiduciarios || '', d.securitizadoras || '', d.credores || '', d.perfil_passivo || '', d.tese || ''].join(' ');
      const normFiduciaryCorpus = normalizeTextNoAccents(rawFiduciaryCorpus);
      ECO_FIDUCIARIOS_MATCHERS.forEach(m => {
        if (m.test(rawFiduciaryCorpus, normFiduciaryCorpus)) {
          keyList.push(m.name);
        }
      });
    } else if (currentSubTab === 'eco_varas') {
      if (d.tribunal) keyList = [normalizeCanonicalPlayerName(d.tribunal, currentSubTab)];
    }

    const dynRec = computeDynamicRecovery(d);
    const hasMappedFa = /\b(?:br\s*partners|lazard|rothschild|moelis|houlihan|btg\s+assessor|itau\s+bba\s+assessor|g5\s+partners|igc\s+partners|seneca\s+evercore|alvarez\s*&\s*marsal\s+fa)\b/i.test(`${d.tese || ''} ${d.proximas_acoes || ''}`);
    const isSweetWithoutFa = (d.passivo_mm >= 100 && d.passivo_mm <= 2500) && !hasMappedFa;
    const uniqueKeys = [...new Set(keyList)];
    uniqueKeys.forEach(k => {
      if (!groups[k]) groups[k] = { name: k, count: 0, passivo: 0, deals: [], dealIds: new Set(), recupSum: 0, sweetNoFaCount: 0 };
      const idStr = String(d.id);
      if (!groups[k].dealIds.has(idStr)) {
        groups[k].dealIds.add(idStr);
        groups[k].count += 1;
        groups[k].passivo += (d.passivo_mm || 0);
        groups[k].deals.push(d);
        groups[k].recupSum += dynRec.recupPct;
        if (isSweetWithoutFa) groups[k].sweetNoFaCount += 1;
      }
    });
  });

  let sorted = Object.values(groups).sort((a, b) => b.count - a.count || b.passivo - a.passivo);
  if (currentSubTab === 'eco_bancas' && ecoOnlyWithoutFaSweetSpot) {
    sorted = sorted.filter(g => g.sweetNoFaCount > 0).sort((a, b) => b.sweetNoFaCount - a.sweetNoFaCount || b.passivo - a.passivo);
  }

  let html = '';
  if (currentSubTab === 'eco_bancas') {
    html += `
      <div style="margin-bottom:14px; padding:10px 14px; background:#ECEFE4; border:1px solid #C8CEB0; border-left:4px solid var(--vk-forest); border-radius:6px; font-size:12px; color:var(--vk-forest); display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
        <div>
          <strong>🤝 Máquina de Parcerias B2B com Bancas Jurídicas:</strong> Identifique escritórios com casos no <em>Sweet Spot (R$ 100M–2,5B)</em> sem assessor financeiro de IB mapeado para abordagem conjunta sem sobreposição jurídica.
        </div>
        <button type="button" class="quick-toggle-btn quick-toggle-sweet ${ecoOnlyWithoutFaSweetSpot ? 'active' : ''}" onclick="ecoOnlyWithoutFaSweetSpot=!ecoOnlyWithoutFaSweetSpot; renderSectionContent();">
          ${ecoOnlyWithoutFaSweetSpot ? '✓ ' : ''}🎯 Só Bancas c/ Sweet Spot sem FA (${Object.values(groups).filter(g => g.sweetNoFaCount > 0).length})
        </button>
      </div>
    `;
  } else if (unmappedDealsCount > 0 && currentSubTab === 'eco_ajs') {
    html += `
      <div style="margin-bottom:14px; padding:10px 14px; background:var(--bg-subtle); border:1px solid var(--border-light); border-radius:6px; font-size:12px; color:var(--text-secondary); display:flex; justify-content:space-between; align-items:center;">
        <span>Exibindo no ranking numerado apenas players identificados nominalmente nos autos (excluídos ${unmappedDealsCount} processos em fase prévia/cautelar ou aguardando nomeação).</span>
        <span class="status-badge badge-prj">${sorted.length} Players Identificados</span>
      </div>
    `;
  }

  entityFilterRegistry.clear();
  html += `<div class="eco-cards-grid">`;
  sorted.forEach((g, idx) => {
    const avgRec = Math.round(g.recupSum / g.count);
    const avgHaircut = 100 - avgRec;
    const regKey = `eco_${currentSubTab}_${idx}`;
    entityFilterRegistry.set(regKey, {
      label: g.name,
      category: categoryLabel,
      dealIds: new Set(g.dealIds)
    });

    html += `
      <div class="eco-player-card" style="cursor:pointer;" onclick="activateEntityFilterFromCard('${regKey}')">
        <div>
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; margin-bottom:8px;">
            <div>
              <span style="font-family:var(--font-mono); font-size:10.5px; font-weight:800; color:var(--vk-teal);">#${idx + 1} RANKING</span>
              <strong style="font-size:14px; color:var(--vk-header-start); display:block;">${escapeHtml(g.name)}</strong>
            </div>
            <div style="display:flex; flex-direction:column; align-items:flex-end; gap:3px;">
              <span class="status-badge badge-upi">${g.count} ${g.count === 1 ? 'caso' : 'casos'}</span>
              ${currentSubTab === 'eco_bancas' && g.sweetNoFaCount > 0 ? `<span class="badge-sweetspot" style="margin:0;">🎯 ${g.sweetNoFaCount} Sweet Spot s/ FA</span>` : ''}
            </div>
          </div>
          <div style="display:flex; justify-content:space-between; font-family:var(--font-mono); font-size:11.5px; color:var(--text-secondary); background:var(--bg-subtle); padding:8px 10px; border-radius:6px; margin-bottom:10px;">
            <span>Passivo: <strong>R$ ${formatKpiScale(g.passivo)}</strong></span>
            <span>Recup: <strong style="color:#065F46;">${avgRec}%</strong> | Haircut: <strong>${avgHaircut}%</strong></span>
          </div>
          <div style="font-size:11.5px; color:var(--text-secondary); margin-bottom:12px;">
            <strong>Casos:</strong> ${g.deals.slice(0, 4).map(x => escapeHtml(x.empresa)).join(' • ')}${g.deals.length > 4 ? ` (+${g.deals.length - 4})` : ''}
          </div>
        </div>
        <button type="button" class="btn-action" style="width:100%;" onclick="event.stopPropagation(); activateEntityFilterFromCard('${regKey}')">
          Filtrar Carteira deste Player (${g.count})
        </button>
      </div>
    `;
  });
  html += `</div>`;
  container.innerHTML = html;
}

// ==========================================================================
// 14. Reformulação Completa do Dossiê / "Ficha" (Tear Sheet Institucional com Perfil da Empresa)
// ==========================================================================
let lastFocusedElementBeforeModal = null;

function resolveTribunalCvmUrl(d) {
  if (!d) return 'https://comunica.pje.jus.br/';
  const explicitUrl = safeExternalUrl(d.url_tribunal_cvm);
  if (explicitUrl) return explicitUrl;
  const trib = String(d.tribunal || '').toUpperCase();
  const proc = String(d.processo || '').toUpperCase();
  if (trib.includes('CVM') || proc.includes('CVM') || proc.includes('AGD') || (!trib.includes('TJ') && d.tipo_processo === 'Tier 0')) {
    return 'https://rad.cvm.gov.br/ENET/frmConsultaExternaCVM.aspx';
  }
  if (trib.includes('TJSP') || d.uf === 'SP') return 'https://esaj.tjsp.jus.br/cpopg/open.do';
  if (trib.includes('TJRJ') || d.uf === 'RJ') return 'https://www3.tjrj.jus.br/consultaprocessual/';
  if (trib.includes('TJRS') || d.uf === 'RS') return 'https://eproc1g.tjrs.jus.br/eproc/externo_controlador.php?acao=processo_consulta_publica';
  if (trib.includes('TJPR') || d.uf === 'PR') return 'https://consulta.tjpr.jus.br/projudi_consulta/';
  if (trib.includes('TJSC') || d.uf === 'SC') return 'https://eproc1g.tjsc.jus.br/eproc/externo_controlador.php?acao=processo_consulta_publica';
  if (trib.includes('TJMT') || d.uf === 'MT') return 'https://pje.tjmt.jus.br/pje/ConsultaPublica/listView.seam';
  if (trib.includes('TJGO') || d.uf === 'GO') return 'https://projudi.tjgo.jus.br/BuscaProcessoPublica';
  if (trib.includes('TJMG') || d.uf === 'MG') return 'https://eproc-consulta-publica-1g.tjmg.jus.br/eproc/externo_controlador.php?acao=processo_consulta_publica';
  if (trib.includes('TJCE') || d.uf === 'CE') return 'https://esaj.tjce.jus.br/cpopg/open.do';
  if (trib.includes('TJBA') || d.uf === 'BA') return 'https://consultapublicapje.tjba.jus.br/pje/ConsultaPublica/listView.seam';
  if (trib.includes('TJPE') || d.uf === 'PE') return 'https://pje.cloud.tjpe.jus.br/1g/ConsultaPublica/listView.seam';
  if (trib.includes('TJES') || d.uf === 'ES') return 'https://sistemas.tjes.jus.br/pje/ConsultaPublica/listView.seam';
  if (trib.includes('TJPA') || d.uf === 'PA') return 'https://consultas.tjpa.jus.br/consultaunificada/';
  return 'https://comunica.pje.jus.br/';
}

function openDossier(id) {
  const item = DEALS_DATA.find(d => Number(d.id) === Number(id));
  if (!item) return;
  currentModalItem = item;
  const modalEl = document.getElementById('detailModal');
  if (!modalEl || modalEl.style.display !== 'flex') {
    lastFocusedElementBeforeModal = document.activeElement;
  }

  document.getElementById('modalCompany').textContent = item.empresa;
  const tickerEl = document.getElementById('modalTicker');
  if (tickerEl) {
    if (item.ticker) {
      tickerEl.textContent = item.ticker;
      tickerEl.style.display = 'inline-block';
    } else {
      tickerEl.style.display = 'none';
    }
  }
  syncModalWatchlistButton(item.id);

  const tribUrl = resolveTribunalCvmUrl(item);
  const subGrid = document.getElementById('modalSubheaderGrid');
  if (subGrid) {
    subGrid.innerHTML = `
      <span class="tearsheet-meta-item"><strong>CNPJ:</strong> ${escapeHtml(item.cnpj)}</span>
      <span class="tearsheet-meta-item"><strong>Macro-Setor:</strong> ${escapeHtml(item.setor_macro)}</span>
      <span class="tearsheet-meta-item"><strong>Polo:</strong> ${escapeHtml(item.cidade)}/${escapeHtml(item.uf)}</span>
      <span class="tearsheet-meta-item"><strong>Juízo:</strong> ${escapeHtml(item.tribunal)}</span>
      <span class="tearsheet-meta-item">
        <strong>Autos:</strong> ${escapeHtml(item.processo)}
        <button type="button" class="btn-copy-autos" data-proc="${escapeHtml(item.processo)}" onclick="copyProcessNumber(this.getAttribute('data-proc'))">📋 Copiar Autos</button>
        <a href="${escapeHtml(tribUrl)}" target="_blank" rel="noopener noreferrer" class="btn-header-tribunal">⚖️ Consultar Autos / CVM ↗</a>
      </span>
    `;
  }

  const footerTribBtn = document.getElementById('modalFooterTribunalBtn');
  if (footerTribBtn) {
    footerTribBtn.href = tribUrl;
    footerTribBtn.style.display = 'inline-flex';
  }

  setModalTab('visao');
  if (typeof syncModalPrevNextButtons === 'function') {
    syncModalPrevNextButtons(item.id);
  }
  if (modalEl) {
    modalEl.style.display = 'flex';
    const firstTab = document.getElementById('modal-tab-visao');
    if (firstTab) setTimeout(() => firstTab.focus(), 20);
  }
  document.body.classList.toggle('modal-open', true);
  document.body.style.overflow = 'hidden';
  syncUrlHash(true);
}

function copyProcessNumber(procStr) {
  try {
    navigator.clipboard.writeText(procStr || '').then(() => showToast(`Número dos autos copiado: ${procStr}`));
  } catch (e) {
    showToast(`Autos: ${procStr}`);
  }
}

function closeModal() {
  const modalEl = document.getElementById('detailModal');
  if (modalEl) modalEl.style.display = 'none';
  document.body.classList.toggle('modal-open', false);
  const compsOpen = document.getElementById('compsModal')?.style.display === 'flex';
  const dirOpen = document.getElementById('diretrizesModal')?.style.display === 'flex';
  if (!compsOpen && !dirOpen) {
    document.body.style.overflow = '';
  }
  currentModalItem = null;
  syncUrlHash(true);
  if (lastFocusedElementBeforeModal && typeof lastFocusedElementBeforeModal.focus === 'function') {
    try { lastFocusedElementBeforeModal.focus(); } catch (e) { /* ignore */ }
    lastFocusedElementBeforeModal = null;
  }
}

function handleOverlayClick(e) {
  if (e.target.id === 'detailModal') closeModal();
}

let lastFocusedBeforeDiretrizes = null;

function renderDiretrizesModalBody() {
  const bodyEl = document.getElementById('diretrizesModalBody');
  if (!bodyEl) return;
  const rows = Array.isArray(LIVE_DIRETRIZES_DATA) && LIVE_DIRETRIZES_DATA.length > 0 ? LIVE_DIRETRIZES_DATA : [];
  const totalVol = DEALS_DATA.reduce((s, d) => s + Number(d.passivo_mm || 0), 0);
  const newsCount = typeof getAllCombinedNews === 'function' ? getAllCombinedNews().length : 0;
  const cvmCount = Array.isArray(liveLeadsData?.tier0_leads) ? liveLeadsData.tier0_leads.length : 0;
  const qsaCount = liveLeadsData?.stats?.qsa_enriched_cnpjs || Object.keys(liveLeadsData?.qsa_by_cnpj || {}).length || 0;
  const plantCount = Array.isArray(liveEnergyData?.top_curtailment_plants) ? liveEnergyData.top_curtailment_plants.length : 0;

  bodyEl.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; background:var(--bg-subtle); border:1px solid var(--border-light); border-left:4px solid var(--vk-header-start); border-radius:8px; padding:12px 16px; margin-bottom:16px;">
      <div>
        <div style="font-family:var(--font-mono); font-size:10.5px; font-weight:800; color:var(--vk-teal); text-transform:uppercase;">Carimbo de Governança &amp; Sincronização</div>
        <div style="font-size:13.5px; font-weight:800; color:var(--vk-header-start); margin-top:2px;">
          Release v6.0 &bull; Sincronizado (${STATIC_BUNDLE_VERSION})
        </div>
      </div>
      <div style="display:flex; gap:6px; flex-wrap:wrap;">
        <span class="status-badge badge-upi">${DEALS_DATA.length} Grupos Consolidados</span>
        <span class="status-badge badge-prj">${formatPassivoBR(totalVol, { allowZero: true })} Monitorados</span>
        ${LAST_DEDUP_REPORT.length > 0 ? `<span class="status-badge badge-cautelar">${LAST_DEDUP_REPORT.length} Mesclagens de Grupo</span>` : ''}
        <span class="status-badge badge-pre">${newsCount > 0 ? newsCount : 154} Fatos &amp; RSS</span>
        ${cvmCount > 0 ? `<span class="status-badge badge-tier0">${cvmCount} Sinais CVM IPE</span>` : ''}
        ${qsaCount > 0 ? `<span class="fit-pill fit-mid">${qsaCount} QSAs Receita</span>` : ''}
        ${plantCount > 0 ? `<span class="fit-pill fit-high">${plantCount} Usinas ONS S3</span>` : ''}
      </div>
    </div>

    <div class="table-wrap">
      <table class="clean-table">
        <thead>
          <tr>
            <th style="width:28%;">Parâmetro / Critério Metodológico</th>
            <th>Regra Aplicada &amp; Escopo de Cobertura</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(r => `
            <tr>
              <td><strong style="color:var(--vk-header-start);">${escapeHtml(r.criterio)}</strong></td>
              <td style="font-size:12.5px; color:var(--text-body); line-height:1.5;">${escapeHtml(r.detalhe)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
    ${LAST_DEDUP_REPORT.length > 0 ? `
      <div style="margin-top:16px;">
        <h3 style="font-size:13px; color:var(--vk-header-start); margin-bottom:8px;">Relatório de Deduplicação — Grupos Econômicos Consolidados (${LAST_DEDUP_REPORT.length})</h3>
        <div class="table-wrap">
          <table class="clean-table">
            <thead><tr><th>Grupo Econômico</th><th>CNPJs Consolidados</th><th>Registros</th><th>Critério</th></tr></thead>
            <tbody>
              ${LAST_DEDUP_REPORT.map(r => `
                <tr>
                  <td><strong>${escapeHtml(r.grupo_economico)}</strong></td>
                  <td style="font-family:var(--font-mono); font-size:11px;">${escapeHtml((r.cnpjs || []).join(' • ') || 'não mapeado')}</td>
                  <td style="text-align:center;">${r.registros_unidos}</td>
                  <td style="font-family:var(--font-mono); font-size:10.5px;">${escapeHtml((r.motivos || []).join(', '))}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    ` : ''}
  `;
}

function openDiretrizesModal() {
  const modalEl = document.getElementById('diretrizesModal');
  if (!modalEl) return;
  if (modalEl.style.display !== 'flex') {
    lastFocusedBeforeDiretrizes = document.activeElement;
  }
  renderDiretrizesModalBody();
  modalEl.style.display = 'flex';
  document.body.classList.toggle('diretrizes-modal-open', true);
  document.body.style.overflow = 'hidden';
  const closeBtn = modalEl.querySelector('button');
  if (closeBtn) setTimeout(() => closeBtn.focus(), 20);
}

function closeDiretrizesModal() {
  const modalEl = document.getElementById('diretrizesModal');
  if (modalEl) modalEl.style.display = 'none';
  document.body.classList.toggle('diretrizes-modal-open', false);
  const detailOpen = document.getElementById('detailModal')?.style.display === 'flex';
  const compsOpen = document.getElementById('compsModal')?.style.display === 'flex';
  if (!detailOpen && !compsOpen) {
    document.body.style.overflow = '';
  }
  if (lastFocusedBeforeDiretrizes && typeof lastFocusedBeforeDiretrizes.focus === 'function') {
    try { lastFocusedBeforeDiretrizes.focus(); } catch (e) {}
    lastFocusedBeforeDiretrizes = null;
  }
}

function handleDiretrizesOverlayClick(e) {
  if (e && e.target && e.target.id === 'diretrizesModal') {
    closeDiretrizesModal();
  }
}

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('keydown', e => {
    if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && document.activeElement && document.activeElement.getAttribute('role') === 'tab') {
      const tablist = document.activeElement.closest('[role="tablist"]');
      if (tablist) {
        const tabs = Array.from(tablist.querySelectorAll('[role="tab"]'));
        const idx = tabs.indexOf(document.activeElement);
        if (idx !== -1 && tabs.length > 1) {
          e.preventDefault();
          const nextIdx = e.key === 'ArrowRight' ? (idx + 1) % tabs.length : (idx - 1 + tabs.length) % tabs.length;
          tabs[nextIdx].focus();
          tabs[nextIdx].click();
        }
      }
      return;
    }

    const mobileSheetEl = document.getElementById('mobileFilterSheet');
    if (e.key === 'Escape' && mobileSheetEl && mobileSheetEl.classList.contains('open')) {
      closeMobileFiltersSheet();
      return;
    }

    const diretrizesModalEl = document.getElementById('diretrizesModal');
    const isDiretrizesOpen = Boolean(diretrizesModalEl && diretrizesModalEl.style.display === 'flex');
    const compsModalEl = document.getElementById('compsModal');
    const isCompsOpen = Boolean(compsModalEl && compsModalEl.style.display === 'flex');
    const modalEl = document.getElementById('detailModal');
    const isModalOpen = Boolean(modalEl && modalEl.style.display === 'flex');

    const activeOverlay = isDiretrizesOpen ? diretrizesModalEl : (isCompsOpen ? compsModalEl : (isModalOpen ? modalEl : null));
    if (!activeOverlay) return;

    if (e.key === 'Escape') {
      if (isDiretrizesOpen) closeDiretrizesModal();
      else if (isCompsOpen) closeCompsModal();
      else closeModal();
      return;
    }

    if (e.key === 'Tab') {
      const dialog = activeOverlay.querySelector('.modal-box, .modal-dialog') || activeOverlay;
      const focusables = Array.from(
        dialog.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')
      ).filter(el => {
        if (el.hasAttribute('disabled') || el.getAttribute('aria-hidden') === 'true') return false;
        const st = typeof window.getComputedStyle === 'function' ? window.getComputedStyle(el) : null;
        if (st && (st.display === 'none' || st.visibility === 'hidden')) return false;
        return true;
      });
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const insideDialog = dialog.contains(document.activeElement);
      if (!insideDialog) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      } else if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  });
}

function buildSixBucketStripHtml(d) {
  const sc = d.model_params?.split_classes || {};
  const cp = d.model_params?.classes_pct || {};
  const split = reconcileSixBucketSplit({
    extra: sc.extraconcursal_pct ?? cp.extraconcursal_fiduciario ?? 18,
    fiscal: sc.fiscal_pct ?? cp.fiscal_tributario ?? 7,
    c1: sc.classe_i_pct ?? cp.c1_trabalhista ?? 3,
    c2: sc.classe_ii_pct ?? cp.c2_garantia_real ?? 42,
    c3: sc.classe_iii_pct ?? cp.c3_quirografario ?? 27,
    c4: sc.classe_iv_pct ?? cp.c4_me_epp ?? 3
  });
  const items = [
    { label: 'Extraconcursal / Fid.', pct: split.extra, color: '#063630' },
    { label: 'Fiscal / Tributário', pct: split.fiscal, color: '#92400E' },
    { label: 'Classe I (Trab.)', pct: split.c1, color: '#1E40AF' },
    { label: 'Classe II (Real)', pct: split.c2, color: '#0F766E' },
    { label: 'Classe III (Quirog.)', pct: split.c3, color: '#475569' },
    { label: 'Classe IV (ME/EPP)', pct: split.c4, color: '#6D28D9' }
  ];
  return `
    <div style="margin-top:10px; padding:10px 12px; background:var(--bg-subtle); border:1px solid var(--border-light); border-radius:6px;">
      <div style="display:flex; justify-content:space-between; align-items:center; font-family:var(--font-mono); font-size:10.5px; font-weight:800; color:var(--vk-header-start); margin-bottom:6px;">
        <span>ESTRUTURA DE CAPITAL ESTIMADA — 6 FAIXAS (LEI 11.101/05 &amp; LEI 14.112/20)</span>
        <span class="status-badge badge-upi" style="font-size:9.5px;">Soma: 100%</span>
      </div>
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(125px, 1fr)); gap:6px;">
        ${items.map(it => `
          <div style="background:#FFFFFF; border:1px solid var(--border-light); border-left:3px solid ${it.color}; border-radius:4px; padding:5px 8px;">
            <div style="font-size:10px; color:var(--text-secondary);">${it.label}</div>
            <div style="font-family:var(--font-mono); font-size:12.5px; font-weight:800; color:${it.color};">${String(it.pct).replace('.', ',')}%</div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

function setModalTab(tab) {
  currentModalTab = tab;
  document.querySelectorAll('.modal-tab-item').forEach(b => {
    b.classList.remove('active');
    b.setAttribute('aria-selected', 'false');
    b.setAttribute('tabindex', '-1');
  });
  const activeBtn = document.getElementById(`modal-tab-${tab}`);
  if (activeBtn) {
    activeBtn.classList.add('active');
    activeBtn.setAttribute('aria-selected', 'true');
    activeBtn.setAttribute('tabindex', '0');
  }

  const body = document.getElementById('modalBody');
  if (body) body.setAttribute('aria-labelledby', `modal-tab-${tab}`);
  const d = currentModalItem;
  if (!d) return;

  const passivoDisplay = formatPassivoBR(d.passivo_mm);
  const scoreNum = Number(d.score || 8.5);
  const scorePct = Math.min(Math.round(scoreNum * 10), 100);
  const parsed = parseThesisRegex(d.tese);
  const b = getBadgeVisual(d);
  const hPct = d.model_params?.haircut_estimado_pct || 55;
  const rPct = 100 - hPct;
  const tribUrl = resolveTribunalCvmUrl(d);
  const isCompSelected = selectedCompIds.map(Number).includes(Number(d.id));
  const rec = d._reconciliation || (VK ? VK.computeDealReconciliation(d, getAllCombinedNews()) : { revisar: false, reasons: [] });
  const fitVal10 = VK ? VK.normalizeFitTo10(d.fit_score || computeOriginationFitScore(d).score) : Number(d.fit_score || 6.5);
  const safeDesc = VK ? VK.sanitizeDescricaoPassivo(d.descricao_empresa, d.passivo_mm) : (d.descricao_empresa || '');
  const groupCnpjs = Array.isArray(d.cnpjs) && d.cnpjs.length > 0 ? d.cnpjs : (d.cnpj ? [d.cnpj] : []);
  const dataAge = formatDataAgeBR(d.data_evento);
  const baseConsult = SOURCE_FRESHNESS.planilha.updatedAt || 'não informada';

  const credChips = parseCreditorsList(d.credores);

  if (tab === 'visao') {
    const newerAlert = getNewerDealNewsAlert(d);
    const crmStripHtml = typeof buildTacticalCrmStripHtml === 'function' ? buildTacticalCrmStripHtml(d) : '';
    const crossQsaHtml = typeof buildDealCrossQsaBannerHtml === 'function' ? buildDealCrossQsaBannerHtml(d) : '';
    const revisarBannerHtml = rec.revisar
      ? `<div class="revisar-banner"><strong>⚠ Selo revisar — Reconciliação pendente:</strong> ${escapeHtml((rec.reasons || []).join(' • '))}</div>`
      : '';
    const modalAlertBanner = newerAlert
      ? `<div style="margin-bottom:14px; padding:10px 14px; background:#FFFBEB; border:1px solid #FDE68A; border-left:4px solid #D97706; border-radius:6px; font-size:12px; color:#92400E; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
           <div>
             <strong>⚡ Fato Relevante Recente Capturado (${escapeHtml(newerAlert.data_hora)} — ${escapeHtml(newerAlert.fonte)}):</strong><br>
             <span>${escapeHtml(newerAlert.titulo)}</span>
           </div>
           <a href="${escapeHtml(buildNewsItemUrl(newerAlert))}" target="_blank" rel="noopener noreferrer" class="btn-action" style="text-decoration:none; padding:4px 10px;">Ler Fato Relevante ↗</a>
         </div>`
      : '';
    const groupHistoryHtml = Array.isArray(d.historico_unificacao) && d.historico_unificacao.length > 1
      ? `<div style="margin-top:8px; padding-top:8px; border-top:1px dashed var(--border-medium); font-size:11px; color:var(--text-secondary);">
           <strong>Grupo econômico consolidado (${groupCnpjs.length} CNPJs • ${d.historico_unificacao.length} registros unidos):</strong> ${escapeHtml(groupCnpjs.join(' • '))}
           <div style="font-family:var(--font-mono); font-size:10px; margin-top:4px;">${d.historico_unificacao.map(h => `• ${escapeHtml(h.empresa)} (${escapeHtml(h.cnpj || 'não mapeado')}) — ${formatPassivoBR(h.passivo_mm)} • ${formatDateBR(h.data_evento)}`).join('<br>')}</div>
         </div>`
      : '';
    body.innerHTML = `
      ${crmStripHtml}
      ${revisarBannerHtml}
      ${crossQsaHtml}
      ${modalAlertBanner}
      <div class="company-intro-banner">
        <div class="company-intro-label">
          <span>🏢 PERFIL &amp; INTRODUÇÃO DA EMPRESA</span>
          <span style="margin-left:auto; display:inline-flex; gap:6px; flex-wrap:wrap;">
            <button type="button" class="btn-comp-toggle ${isCompSelected ? 'active' : ''}" style="padding:3px 9px; font-size:10.5px;" onclick="toggleCompDeal(${d.id}, event); setModalTab('visao');">⚖️ ${isCompSelected ? 'No Comps ✓' : 'Comparar'}</button>
            <button type="button" class="btn-action client-sensitive-el" style="padding:3px 9px; font-size:10.5px;" onclick="setModalTab('abordagem')">🎯 Decisores (QSA) &bull; Fit ${formatFitBR(fitVal10)}/10</button>
            <a href="${escapeHtml(tribUrl)}" target="_blank" rel="noopener noreferrer" class="btn-tribunal-link">⚖️ Consultar Autos / CVM ↗</a>
            <button type="button" class="btn-action" style="padding:3px 9px; font-size:10.5px;" onclick="openCalculatorForDeal(${d.id})">⚡ Simular Fee &amp; Caixa 13w</button>
            <button type="button" class="btn-action" style="padding:3px 9px; font-size:10.5px;" onclick="openMandateLetterForDeal(${d.id})">📝 Carta-Proposta A4</button>
            <button type="button" class="btn-solid" style="padding:3px 9px; font-size:10.5px;" onclick="openPitchGeneratorForDeal(${d.id})">📊 Estúdio Pitch (.pptx)</button>
          </span>
        </div>
        <div class="company-intro-text">${escapeHtml(safeDesc)}</div>
        ${groupHistoryHtml}
      </div>

      <div class="tearsheet-kpi-row">
        <div class="ts-kpi-card">
          <div class="ts-kpi-label">1. Passivo Total Estimado</div>
          <div class="ts-kpi-value">${escapeHtml(passivoDisplay)}</div>
          <div class="ts-kpi-sub">Recup. Estimada: <strong>${rPct}%</strong> (Haircut ${hPct}%)</div>
        </div>
        <div class="ts-kpi-card score-sensitive-el">
          <div class="ts-kpi-label">2. Score Forense &amp; Tier</div>
          <div class="ts-kpi-value" style="color:var(--vk-teal);">${formatScoreBR(scoreNum)} / 10,0 <span style="font-size:12px; color:var(--vk-header-start);">(${escapeHtml(d.tier)})</span></div>
          <div class="score-bar-track"><div class="score-bar-fill" style="width:${scorePct}%;"></div></div>
          <div class="ts-kpi-sub" style="font-size:10px;">Fit Originação: ${formatFitBR(fitVal10)}/10 &bull; Ativos: ${isUpiEligible(d) ? 'UPI Mapeada' : 'Giro'}</div>
        </div>
        <div class="ts-kpi-card">
          <div class="ts-kpi-label">3. Fase Concursal (Classe CNJ)</div>
          <div style="margin:4px 0;"><span class="status-badge ${b.cls}">${escapeHtml(d.fase)}</span></div>
          <div class="ts-kpi-sub">${escapeHtml(VK ? VK.formatFieldOrUnmapped(d.tribunal, 'DataJud/DJEN', baseConsult) : (d.tribunal || 'não mapeado'))}</div>
        </div>
        <div class="ts-kpi-card">
          <div class="ts-kpi-label">4. Cronologia Processual</div>
          <div style="font-family:var(--font-mono); font-size:12.5px; font-weight:800; color:var(--vk-header-start);">Movimento: ${formatDateBR(d.data_evento)} <span class="data-age-tag">(${escapeHtml(dataAge)})</span></div>
          <div style="font-family:var(--font-mono); font-size:11.5px; font-weight:600; color:var(--text-secondary); margin-top:3px;">Inclusão: ${formatDateBR(d.data_adicao)}</div>
          <div class="ts-kpi-sub">Prazo/AGC: ${d.calendar_meta && d.calendar_meta.has_real_date ? formatDateBR(d.calendar_meta.data_marco_iso) : 'sem data'}</div>
        </div>
      </div>

      <div class="thesis-blocks-grid">
        <div class="thesis-diagnostic-card">
          <div class="thesis-block-num">1. Contexto &amp; Causa Raiz da Crise</div>
          <div class="thesis-block-text">${escapeHtml(parsed.causa)}</div>
        </div>
        <div class="thesis-diagnostic-card block-gargalo">
          <div class="thesis-block-num">2. Gargalo Imediato &amp; Gatilho Concursal</div>
          <div class="thesis-block-text">${escapeHtml(parsed.gargalo)}</div>
        </div>
        <div class="thesis-diagnostic-card block-mandato">
          <div class="thesis-block-num">3. Tese de Mandato &amp; Atuação Recomendada</div>
          <div class="thesis-block-text">${escapeHtml(parsed.mandato)}</div>
        </div>
      </div>

      <div class="stakeholder-board">
        <div class="stakeholder-board-title">Quadro Integral de Credores, Exposições &amp; Stakeholders Fiduciários</div>
        <div style="font-size:13px; font-weight:600; color:var(--text-body); line-height:1.55; margin-bottom:8px;">
          ${escapeHtml(d.credores)}
        </div>
        <div class="creditor-exposure-chips">
          ${credChips.map(c => `<span class="creditor-chip">${escapeHtml(c)}</span>`).join('')}
        </div>

        ${buildSixBucketStripHtml(d)}

        <div class="dossier-grid" style="margin-top:12px;">
          <div class="dossier-cell">
            <div class="dossier-cell-label">Agentes Fiduciários Mapeados</div>
            <div class="dossier-cell-val" style="color:var(--vk-header-start);">${escapeHtml(d.agentes_fiduciarios || 'Monitoramento via escrituras / N/A')}</div>
          </div>
          <div class="dossier-cell">
            <div class="dossier-cell-label">Securitizadoras (CRA / CRI / Debêntures)</div>
            <div class="dossier-cell-val" style="color:var(--vk-header-start);">${escapeHtml(d.securitizadoras || 'Sem securitizadora reportada / Crédito Bancário Direto')}</div>
          </div>
          <div class="dossier-cell">
            <div class="dossier-cell-label">Perfil do Passivo, Garantias &amp; UPIs</div>
            <div class="dossier-cell-val">${escapeHtml(d.perfil_passivo)}</div>
          </div>
          <div class="dossier-cell">
            <div class="dossier-cell-label">Banca Jurídica &amp; Administrador Judicial (AJ)</div>
            <div class="dossier-cell-val"><strong>Advocacia:</strong> ${escapeHtml(d.advocacia)}<br><strong>AJ:</strong> ${escapeHtml(d.aj)}</div>
          </div>
        </div>
      </div>

      <div class="dossier-cell full-width" style="border-left:4px solid var(--vk-header-start);">
        <div class="dossier-cell-label">Plano de Ação Imediato para Originação</div>
        <div class="dossier-cell-val">${escapeHtml(d.proximas_acoes)}</div>
      </div>
    `;
  } else if (tab === 'credores') {
    body.innerHTML = `
      <div class="stakeholder-board">
        <div class="stakeholder-board-title">Relação Integral de Credores e Exposições Individuais (Sem Truncamento)</div>
        <div style="font-size:13.5px; font-weight:600; color:var(--text-body); line-height:1.6; margin-bottom:12px;">
          ${escapeHtml(d.credores)}
        </div>
        <div class="creditor-exposure-chips">
          ${credChips.map(c => `<span class="creditor-chip">${escapeHtml(c)}</span>`).join('')}
        </div>
        ${buildSixBucketStripHtml(d)}
      </div>
      <div class="dossier-grid">
        <div class="dossier-cell">
          <div class="dossier-cell-label">Agentes Fiduciários (Vórtx / Pentágono / Oliveira Trust)</div>
          <div class="dossier-cell-val">${escapeHtml(d.agentes_fiduciarios)}</div>
        </div>
        <div class="dossier-cell">
          <div class="dossier-cell-label">Securitizadoras Envolvidas (Opea / Vert / Virgo / Reit)</div>
          <div class="dossier-cell-val">${escapeHtml(d.securitizadoras)}</div>
        </div>
        <div class="dossier-cell full-width">
          <div class="dossier-cell-label">Perfil do Passivo, Colateral &amp; Ativos/UPIs Vinculados</div>
          <div class="dossier-cell-val">${escapeHtml(d.perfil_passivo)}</div>
        </div>
      </div>
    `;
  } else if (tab === 'processo') {
    body.innerHTML = `
      <div class="dossier-grid">
        <div class="dossier-cell full-width">
          <div class="dossier-cell-label">Perfil &amp; Introdução da Empresa</div>
          <div class="dossier-cell-val">${escapeHtml(d.descricao_empresa)}</div>
        </div>
        <div class="dossier-cell">
          <div class="dossier-cell-label">Tribunal &amp; Vara Empresarial Competente</div>
          <div class="dossier-cell-val">${escapeHtml(d.tribunal)}</div>
        </div>
        <div class="dossier-cell">
          <div class="dossier-cell-label">Número dos Autos / Emissão &amp; Portal Oficial</div>
          <div class="dossier-cell-val" style="font-family:var(--font-mono); display:flex; align-items:center; flex-wrap:wrap; gap:6px;">
            <span>${escapeHtml(d.processo)}</span>
            <button type="button" class="btn-action" style="padding:2px 8px;" data-proc="${escapeHtml(d.processo)}" onclick="copyProcessNumber(this.getAttribute('data-proc'))">Copiar</button>
            <a href="${escapeHtml(tribUrl)}" target="_blank" rel="noopener noreferrer" class="btn-tribunal-link">⚖️ Consultar Autos / CVM ↗</a>
          </div>
        </div>
        <div class="dossier-cell">
          <div class="dossier-cell-label">Escritório / Banca da Devedora</div>
          <div class="dossier-cell-val">${escapeHtml(d.advocacia)}</div>
        </div>
        <div class="dossier-cell">
          <div class="dossier-cell-label">Administrador Judicial (AJ) / Perito</div>
          <div class="dossier-cell-val">${escapeHtml(d.aj)}</div>
        </div>
        <div class="dossier-cell">
          <div class="dossier-cell-label">Último Movimento Processual</div>
          <div class="dossier-cell-val" style="font-family:var(--font-mono);">${formatDateBR(d.data_evento)}</div>
        </div>
        <div class="dossier-cell">
          <div class="dossier-cell-label">Data de Inclusão no Radar Valknut</div>
          <div class="dossier-cell-val" style="font-family:var(--font-mono);">${formatDateBR(d.data_adicao)}</div>
        </div>
      </div>
    `;
  } else if (tab === 'gatilhos') {
    const triggers = d.watchdog_triggers || [];
    body.innerHTML = `
      <div class="thesis-blocks-grid">
        <div class="thesis-diagnostic-card">
          <div class="thesis-block-num">1. Contexto &amp; Causa Raiz da Crise</div>
          <div class="thesis-block-text">${escapeHtml(parsed.causa)}</div>
        </div>
        <div class="thesis-diagnostic-card block-gargalo">
          <div class="thesis-block-num">2. Gargalo Imediato &amp; Gatilho Concursal</div>
          <div class="thesis-block-text">${escapeHtml(parsed.gargalo)}</div>
        </div>
        <div class="thesis-diagnostic-card block-mandato">
          <div class="thesis-block-num">3. Tese de Mandato &amp; Atuação Recomendada</div>
          <div class="thesis-block-text">${escapeHtml(parsed.mandato)}</div>
        </div>
      </div>
      <div class="dossier-cell full-width">
        <div class="dossier-cell-label">Gatilhos Forenses Mapeados</div>
        <div style="margin-top:8px;">
          ${triggers.map(t => `<div style="padding:6px 0; border-bottom:1px solid var(--border-light); font-size:13px; color:var(--text-body);">• ${escapeHtml(t)}</div>`).join('')}
        </div>
      </div>
    `;
  } else if (tab === 'abordagem') {
    const qsaRec = getQsaForCnpj(d.cnpj);
    const cnpjDigits = String(d.cnpj || '').replace(/\D/g, '');
    const fitObj = {
      score: Number(d.fit_score || computeOriginationFitScore(d).score),
      tier: d.fit_tier || computeOriginationFitScore(d).tier,
      reasons: Array.isArray(d.fit_reasons) && d.fit_reasons.length > 0 ? d.fit_reasons : computeOriginationFitScore(d).reasons
    };
    const fitCls = getFitPillClass(fitObj.score);
    const shortCompany = String(d.empresa || '').split('(')[0].trim();
    const topCreds = credChips.slice(0, 3);
    const credFocusLabel = topCreds.length > 0 ? topCreds.join(', ') : (d.agentes_fiduciarios || 'Sindicato de Credores / Fiduciários');
    const firstCredQuery = topCreds[0] || (d.agentes_fiduciarios || 'Reestruturação');
    const bancaLabel = (!isGenericPlaceholderPlayer(d.advocacia) && d.advocacia) ? d.advocacia : 'Em mapeamento processual';
    const ajLabel = (!isGenericPlaceholderPlayer(d.aj) && d.aj) ? d.aj : 'Em definição pelo juízo';

    const lnkCredorUrl = `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(`${firstCredQuery} Reestruturação OR Special Situations OR Crédito`)}`;
    const lnkBancaUrl = `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(`${bancaLabel.split('/')[0].split(',')[0]} Reestruturação OR Insolvência`)}`;
    const lnkExecUrl = `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(`${shortCompany} CEO OR CFO OR Diretor Financeiro`)}`;

    const qsaList = qsaRec && Array.isArray(qsaRec.qsa) ? qsaRec.qsa : [];
    const capMm = qsaRec && Number(qsaRec.capital_social || 0) > 0
      ? `R$ ${formatNumberBR(Number(qsaRec.capital_social) / 1e6)} MM`
      : 'N/D';
    const draftMsg = buildOutreachDraftMessage(d, currentOutreachPersona, qsaRec);

    body.innerHTML = `
      <div class="fit-breakdown-banner">
        <div>
          <div style="font-family:var(--font-mono); font-size:10px; font-weight:800; color:var(--vk-teal); text-transform:uppercase;">
            Origination Fit Score Valknut // Diagnóstico de Aderência de Mandato
          </div>
          <div style="font-size:14px; font-weight:800; color:var(--vk-forest); margin-top:2px;">
            ${escapeHtml(fitObj.tier)} &mdash; ${formatFitBR(fitObj.score)} / 10
          </div>
          <div class="fit-reason-chips">
            ${fitObj.reasons.map(r => `<span class="fit-reason-chip">✓ ${escapeHtml(r)}</span>`).join('')}
          </div>
        </div>
        <span class="fit-pill ${fitCls}" style="font-size:13px; padding:5px 12px;">Fit ${formatFitBR(fitObj.score)}/10</span>
      </div>

      <div class="approach-doors-grid">
        <div class="door-card door-1">
          <div class="door-card-kicker">Porta 1 &bull; Credores &amp; Fiduciários</div>
          <div class="door-card-title">Mesas de Crédito, Bancos Âncora &amp; Agentes Fiduciários</div>
          <div class="door-card-body">
            <strong>Alvos prioritários:</strong> ${escapeHtml(credFocusLabel)}<br>
            <strong>Fiduciário / DCM:</strong> ${escapeHtml(d.agentes_fiduciarios || 'N/A')}<br>
            <strong>Ângulo:</strong> Assessoria Creditor-Side, Watchdog Independente, Carve-out ou estabilização pós-execução de garantias.
          </div>
          <div class="door-card-actions">
            <a href="${escapeHtml(lnkCredorUrl)}" target="_blank" rel="noopener noreferrer" class="btn-action" style="text-decoration:none; padding:4px 9px; font-size:10.5px;">Buscar Mesa no LinkedIn ↗</a>
            <button type="button" class="btn-action" style="padding:4px 9px; font-size:10.5px;" onclick="setOutreachPersona('credor')">Usar Roteiro</button>
          </div>
        </div>

        <div class="door-card door-2">
          <div class="door-card-kicker">Porta 2 &bull; Ecossistema Concursal</div>
          <div class="door-card-title">Banca Jurídica &amp; Administrador Judicial (Parceria Complementar)</div>
          <div class="door-card-body">
            <strong>Banca da Devedora:</strong> ${escapeHtml(bancaLabel)}<br>
            <strong>AJ / Perito:</strong> ${escapeHtml(ajLabel)}<br>
            <strong>Ângulo:</strong> Atuação estritamente financeira e independente (sem sobreposição jurídica) para modelagem de plano, DIP, UPIs e negociação com credores.
          </div>
          <div class="door-card-actions">
            <a href="${escapeHtml(lnkBancaUrl)}" target="_blank" rel="noopener noreferrer" class="btn-action" style="text-decoration:none; padding:4px 9px; font-size:10.5px;">Buscar Sócios da Banca ↗</a>
            <button type="button" class="btn-action" style="padding:4px 9px; font-size:10.5px;" onclick="setOutreachPersona('banca')">Usar Roteiro</button>
          </div>
        </div>

        <div class="door-card door-3">
          <div class="door-card-kicker">Porta 3 &bull; Decisores Diretos</div>
          <div class="door-card-title">Acionistas (QSA), Conselho &amp; Diretoria (CEO / CFO)</div>
          <div class="door-card-body">
            <strong>QSA mapeado:</strong> ${qsaList.length > 0 ? escapeHtml(qsaList.slice(0, 2).map(s => s.nome).join(', ')) : 'Acione a consulta Receita/QSA abaixo'}<br>
            <strong>Ângulo:</strong> Preservação de valor ao acionista, diagnóstico rápido de caixa (13 semanas), standstill e monetização de ativos non-core.
          </div>
          <div class="door-card-actions">
            <a href="${escapeHtml(lnkExecUrl)}" target="_blank" rel="noopener noreferrer" class="btn-action" style="text-decoration:none; padding:4px 9px; font-size:10.5px;">LinkedIn CEO / CFO ↗</a>
            <button type="button" class="btn-action" style="padding:4px 9px; font-size:10.5px;" onclick="setOutreachPersona('executivo')">Usar Roteiro</button>
          </div>
        </div>
      </div>

      <div class="qsa-board">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
          <div>
            <div style="font-family:var(--font-mono); font-size:10.5px; font-weight:800; color:var(--vk-forest); text-transform:uppercase;">
              Quadro de Sócios e Administradores (QSA Oficial — Receita Federal)
            </div>
            <div style="font-size:11.5px; color:var(--text-secondary); margin-top:2px;">
              ${qsaRec
                ? `<strong>${escapeHtml(qsaRec.razao_social || d.empresa)}</strong> &bull; Situação: <strong>${escapeHtml(qsaRec.situacao || 'N/D')}</strong> &bull; Capital Social: <strong>${escapeHtml(capMm)}</strong>${qsaRec.data_inicio ? ` &bull; Abertura: ${formatDateBR(qsaRec.data_inicio)}` : ''}${qsaRec.cnae ? ` &bull; CNAE: ${escapeHtml(qsaRec.cnae)}` : ''}`
                : 'CNPJ ainda sem snapshot em cache local. Clique no botão ao lado para consultar o QSA sob demanda.'}
            </div>
          </div>
          ${cnpjDigits.length === 14
            ? `<button type="button" class="btn-action" style="padding:5px 10px; font-size:11px;" onclick="fetchLiveQsaForDeal('${escapeHtml(cnpjDigits)}')">↻ ${qsaRec ? 'Atualizar QSA Ao Vivo' : 'Consultar QSA Ao Vivo (Receita)'}</button>`
            : ''}
        </div>

        ${qsaList.length > 0
          ? `<div class="qsa-partners-grid">
              ${qsaList.map(s => {
                const pLnk = `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(`${s.nome} ${shortCompany.split(' ')[0]}`)}`;
                return `
                  <div class="qsa-partner-card">
                    <div style="min-width:0;">
                      <strong style="font-size:12px; color:var(--vk-forest); display:block; line-height:1.25;">${escapeHtml(s.nome)}</strong>
                      <span style="font-size:10.5px; color:var(--text-muted);">${escapeHtml(s.qualificacao || 'Sócio / Administrador')}</span>
                    </div>
                    <a href="${escapeHtml(pLnk)}" target="_blank" rel="noopener noreferrer" class="btn-action" style="text-decoration:none; padding:3px 7px; font-size:10px; flex-shrink:0;">LinkedIn ↗</a>
                  </div>
                `;
              }).join('')}
            </div>`
          : `<div style="font-size:12px; color:var(--text-muted); margin-top:10px; padding:10px; background:#FFFFFF; border:1px dashed var(--border-medium); border-radius:6px;">
              ${qsaRec ? 'Companhia aberta / estrutura societária sem lista nominal individualizada no QSA público da Receita Federal (consulte Formulário de Referência CVM / LinkedIn C-Level).' : 'Clique em "Consultar QSA Ao Vivo (Receita)" para buscar os sócios e administradores via BrasilAPI.'}
            </div>`
        }
      </div>

      <div class="outreach-studio-box">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
          <div>
            <div style="font-family:var(--font-mono); font-size:10.5px; font-weight:800; color:var(--vk-forest); text-transform:uppercase;">
              Estúdio de Abordagem Executiva (1 Clique para Copiar)
            </div>
            <div style="font-size:11.5px; color:var(--text-secondary);">Selecione a porta de entrada para gerar um texto sob medida, técnico e confidencial para e-mail ou LinkedIn.</div>
          </div>
          <button type="button" class="btn-solid" style="padding:6px 12px; font-size:11.5px;" onclick="copyOutreachDraft()">📋 Copiar Mensagem</button>
        </div>

        <div class="outreach-persona-tabs" role="tablist" aria-label="Perfil do destinatário da abordagem">
          <button type="button" class="outreach-persona-btn ${currentOutreachPersona === 'credor' ? 'active' : ''}" onclick="setOutreachPersona('credor')">🏦 Credor / Fiduciário</button>
          <button type="button" class="outreach-persona-btn ${currentOutreachPersona === 'banca' ? 'active' : ''}" onclick="setOutreachPersona('banca')">⚖️ Banca Jurídica</button>
          <button type="button" class="outreach-persona-btn ${currentOutreachPersona === 'executivo' ? 'active' : ''}" onclick="setOutreachPersona('executivo')">🏢 CEO / CFO / QSA</button>
          <button type="button" class="outreach-persona-btn ${currentOutreachPersona === 'investidor' ? 'active' : ''}" onclick="setOutreachPersona('investidor')">💎 Investidor DIP / UPI</button>
        </div>

        <textarea id="outreachDraftTextarea" class="outreach-textarea" aria-label="Rascunho de mensagem de abordagem">${escapeHtml(draftMsg)}</textarea>
      </div>
    `;
  }
}

function buildOutreachDraftMessage(d, persona, qsaRec) {
  const emp = String(d.empresa || 'a companhia').trim();
  const passivo = formatPassivoBR(d.passivo_mm);
  const fase = String(d.fase || d.subtipo_processo || 'reestruturação').trim();
  const parsed = parseThesisRegex(d.tese || '');
  const gargaloCurto = String(parsed.gargalo || fase).slice(0, 175).trim();
  const firstPartner = (qsaRec && Array.isArray(qsaRec.qsa) && qsaRec.qsa[0]?.nome) ? qsaRec.qsa[0].nome : '';
  const cm = typeof computeDynamicCalendarMeta === 'function' ? computeDynamicCalendarMeta(d) : null;
  const marcoHook = cm && cm.data_marco_br ? ` (próximo marco mapeado em ${cm.data_marco_br})` : '';

  if (persona === 'investidor') {
    const dipEst = Number(d.model_params?.dip_necessidade_mm || Math.round(Number(d.passivo_mm || 100) * 0.12));
    const upiEst = Number(d.model_params?.upi_valuation_estimado_mm || Math.round(Number(d.passivo_mm || 100) * 0.35));
    return [
      `Assunto: Confidencial // Tese de DIP Superprioritário & UPI — ${emp} (${d.setor_macro || 'Special Situations'})`,
      ``,
      `Olá,`,
      ``,
      `Mapeamos na mesa da Valknut Special Situations uma janela estruturada envolvendo ${emp} (${fase}, passivo de ${passivo})${marcoHook}.`,
      ``,
      `Estimamos necessidade de liquidez superprioritária (DIP Arts. 69-A a 69-F) na ordem de R$ ${formatNumberBR(dipEst)} MM e potencial carve-out/UPI livre de sucessão (Arts. 60 e 141) próximo a R$ ${formatNumberBR(upiEst)} MM, em meio ao gargalo atual (${gargaloCurto}).`,
      ``,
      `Caso o mandato tenha aderência ao bolso atual do fundo, podemos compartilhar o sumário técnico de colateral e waterfall em call de 15 minutos.`,
      ``,
      `Abs,`,
      `Mesa de Special Situations — Valknut`
    ].join('\n');
  }

  if (persona === 'banca') {
    const bancaNome = (!isGenericPlaceholderPlayer(d.advocacia) && d.advocacia) ? d.advocacia : 'sua equipe';
    return [
      `Assunto: Parceria Financeira Complementar (Sem Sobreposição Jurídica) — Caso ${emp}`,
      ``,
      `Olá, time de ${bancaNome},`,
      ``,
      `Acompanhamos de perto o desdobramento do caso ${emp} (${fase}, passivo monitorado de ${passivo})${marcoHook} e o gargalo atual envolvendo ${gargaloCurto}.`,
      ``,
      `Atuamos na Valknut Special Situations de forma estritamente econômico-financeira e independente — sem qualquer sobreposição jurídica — apoiando bancas líderes no PMO de caixa de 13 semanas, laudo de capacidade de pagamento (ICSD), captação competitiva de DIP/UPIs e negociação técnica com bancos e agentes fiduciários.`,
      ``,
      `Caso faça sentido somar fôlego financeiro nessa frente, podemos alinhar em uma conversa confidencial de 15 minutos nesta semana.`,
      ``,
      `Abs,`,
      `Mesa de Special Situations — Valknut`
    ].join('\n');
  }

  if (persona === 'executivo') {
    const saudacao = firstPartner ? `Prezado(a) ${firstPartner},` : `Prezado(a) Diretor(a),`;
    return [
      `Assunto: Estritamente Confidencial // Preservação de Liquidez & Estrutura de Capital — ${emp}`,
      ``,
      saudacao,
      ``,
      `Acompanhamos o momento de ${emp} no segmento de ${d.setor_macro || 'mercado corporativo'} (${fase}, passivo mapeado de ${passivo})${marcoHook}.`,
      ``,
      `Na Valknut Special Situations, apoiamos acionistas e diretorias financeiras em janelas críticas de liquidez — combinando blindagem imediata de caixa (13 semanas e liberação de travas), reperfilamento coordenado com bancos/debenturistas e estruturação de liquidez (DIP / monetização de ativos non-core) com foco na preservação de valor ao acionista.`,
      ``,
      `Gostaria de propor uma conversa breve e estritamente confidencial (sob NDA) para compartilhar nossa leitura quantitativa de cenários.`,
      ``,
      `Atenciosamente,`,
      `Mesa de Special Situations — Valknut`
    ].join('\n');
  }

  // Default: credor / fiduciário
  const credRef = d.agentes_fiduciarios && !/^n\/a\b/i.test(d.agentes_fiduciarios) ? d.agentes_fiduciarios : 'a mesa de crédito';
  return [
    `Assunto: Leitura de Recuperação, Waterfall & Monitoramento Independente — Exposição ${emp}`,
    ``,
    `Olá,`,
    ``,
    `Acompanhamos a exposição em ${emp} (${fase}, passivo estimado em ${passivo})${marcoHook} e os eventos recentes envolvendo ${gargaloCurto}.`,
    ``,
    `Na Valknut Special Situations, apoiamos credores institucionais, bancos e agentes fiduciários (${credRef}) em mandatos Creditor-Side, monitoramento independente de caixa (Watchdog), avaliação da classe fulcrum/garantias e estruturação de saída organizada.`,
    ``,
    `Se estiverem revisando estratégias de maximização de recuperação em VPL para essa posição, podemos compartilhar nossa modelagem preliminar em 15 minutos.`,
    ``,
    `Abs,`,
    `Mesa de Special Situations — Valknut`
  ].join('\n');
}

function setOutreachPersona(persona) {
  currentOutreachPersona = persona || 'credor';
  if (currentModalItem && currentModalTab === 'abordagem') {
    setModalTab('abordagem');
  }
}

function copyOutreachDraft() {
  const ta = document.getElementById('outreachDraftTextarea');
  const text = ta ? ta.value : '';
  if (!text) return;
  try {
    navigator.clipboard.writeText(text).then(() => showToast('Mensagem de abordagem copiada para a área de transferência!'));
  } catch (e) {
    if (ta) {
      ta.select();
      try { document.execCommand('copy'); } catch (err) {}
    }
    showToast('Mensagem de abordagem copiada!');
  }
}

function buildDossierSummaryText(d, compact = false) {
  if (!d) return '';
  const parsed = parseThesisRegex(d.tese);
  const scorePart = isClientSafeMode ? '' : ` | Score Forense: ${formatScoreBR(d.score)} (${d.tier})`;
  const officialUrl = resolveTribunalCvmUrl(d);
  if (compact) {
    return [
      `VALKNUT — ${d.empresa}${d.ticker ? ` [${d.ticker}]` : ''}`,
      `Fase: ${d.subtipo_processo || d.fase} | Passivo: ${formatPassivoBR(d.passivo_mm)}${scorePart}`,
      `Local: ${d.cidade}/${d.uf} | Setor: ${d.setor_macro}`,
      `Último Movimento: ${formatDateBR(d.data_evento)} | Inclusão: ${formatDateBR(d.data_adicao)}`,
      `Gargalo: ${parsed.gargalo}`,
      officialUrl ? `Consulta Oficial: ${officialUrl}` : ''
    ].filter(Boolean).join('\n');
  }
  return [
    `VALKNUT — SPECIAL SITUATIONS // TEAR SHEET INSTITUCIONAL`,
    `Empresa: ${d.empresa} ${d.ticker ? `[${d.ticker}]` : ''} | CNPJ: ${d.cnpj}`,
    `Perfil da Empresa: ${d.descricao_empresa}`,
    `Macro-Setor: ${d.setor_macro} | Polo: ${d.cidade}/${d.uf}`,
    `Juízo: ${d.tribunal} | Autos: ${d.processo}`,
    `Consulta Oficial (Tribunal/CVM): ${officialUrl}`,
    `Passivo Total Estimado: ${formatPassivoBR(d.passivo_mm)}${scorePart}`,
    `Fase Concursal: ${d.fase}`,
    `Cronologia: Último Movimento ${formatDateBR(d.data_evento)} | Inclusão ${formatDateBR(d.data_adicao)}`,
    `1. Causa da Crise: ${parsed.causa}`,
    `2. Gargalo Imediato: ${parsed.gargalo}`,
    `3. Tese de Mandato: ${parsed.mandato}`,
    `Principais Credores: ${d.credores}`,
    `Agentes Fiduciários: ${d.agentes_fiduciarios} | Securitizadoras: ${d.securitizadoras}`
  ].join('\n');
}

function copyTextWithFallback(text, successMsg) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    navigator.clipboard.writeText(text).then(
      () => showToast(successMsg),
      () => {
        try {
          const ta = document.createElement('textarea');
          ta.value = text;
          ta.setAttribute('readonly', '');
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          document.body.removeChild(ta);
          showToast(successMsg);
        } catch (err) {
          showToast('Não foi possível copiar automaticamente.');
        }
      }
    );
    return;
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
    showToast(successMsg);
  } catch (err) {
    showToast('Não foi possível copiar automaticamente.');
  }
}

function copyDossierSummary() {
  const d = currentModalItem;
  if (!d) return;
  const text = buildDossierSummaryText(d, false);
  copyTextWithFallback(text, 'Tear Sheet copiado para a área de transferência!');
}

function shareDossierWhatsApp() {
  const d = currentModalItem;
  if (!d) return;
  const text = buildDossierSummaryText(d, true);
  const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
  window.open(url, '_blank', 'noopener,noreferrer');
}

function shareDossierEmail() {
  const d = currentModalItem;
  if (!d) return;
  const subject = `VALKNUT Tear Sheet — ${d.empresa} (${formatPassivoBR(d.passivo_mm)})`;
  const body = buildDossierSummaryText(d, false);
  window.location.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

function printDossier() {
  document.body.classList.toggle('modal-open', true);
  setModalTab('visao');
  setTimeout(() => window.print(), 80);
}

// ==========================================================================
// 14B. Comparador Lado a Lado de Casos Concursais (Comps — Até 4 Casos)
// ==========================================================================
function toggleCompDeal(dealId, evt) {
  if (evt && typeof evt.stopPropagation === 'function') {
    evt.stopPropagation();
  }
  const numId = Number(dealId);
  if (!numId || isNaN(numId)) return;

  const existingIdx = selectedCompIds.findIndex(x => Number(x) === numId);
  if (existingIdx !== -1) {
    selectedCompIds.splice(existingIdx, 1);
  } else {
    if (selectedCompIds.length >= 4) {
      showToast('Limite máximo de 4 casos no comparador (Comps) atingido.');
      return;
    }
    selectedCompIds.push(numId);
  }

  renderCompsFloatingBar();
  const compsModalEl = document.getElementById('compsModal');
  if (compsModalEl && compsModalEl.style.display === 'flex') {
    if (selectedCompIds.length === 0) {
      closeCompsModal();
    } else {
      openCompsModal();
    }
  }
  if (currentMainSection === 'operacao' || currentMainSection === 'precursor' || currentMainSection === 'upis') {
    renderSectionContent();
  }
}

function removeCompDeal(dealId) {
  const numId = Number(dealId);
  selectedCompIds = selectedCompIds.filter(x => Number(x) !== numId);
  renderCompsFloatingBar();
  const compsModalEl = document.getElementById('compsModal');
  if (compsModalEl && compsModalEl.style.display === 'flex') {
    if (selectedCompIds.length === 0) closeCompsModal();
    else openCompsModal();
  }
  if (currentMainSection === 'operacao' || currentMainSection === 'precursor' || currentMainSection === 'upis') {
    renderSectionContent();
  }
}

function clearCompSelection() {
  selectedCompIds = [];
  closeCompsModal();
  renderCompsFloatingBar();
  if (currentMainSection === 'operacao' || currentMainSection === 'precursor' || currentMainSection === 'upis') {
    renderSectionContent();
  }
}
const clearCompDeals = clearCompSelection;

function renderCompsFloatingBar() {
  const bar = document.getElementById('compsFloatingBar');
  if (!bar) return;

  const validDeals = selectedCompIds
    .map(id => DEALS_DATA.find(d => Number(d.id) === Number(id)))
    .filter(Boolean);

  if (validDeals.length === 0) {
    bar.style.display = 'none';
    bar.innerHTML = '';
    return;
  }

  bar.style.display = 'flex';
  bar.innerHTML = `
    <div class="comps-chips-list">
      <strong style="font-family:var(--font-mono); font-size:11.5px; color:#E6E9DC; white-space:nowrap;">⚖️ COMPS (${validDeals.length}/4):</strong>
      ${validDeals.map(d => `
        <span class="comps-chip">
          <span>${escapeHtml(d.empresa.length > 26 ? d.empresa.slice(0, 26) + '…' : d.empresa)}</span>
          <button type="button" class="comps-chip-remove" onclick="removeCompDeal(${d.id})" title="Remover ${escapeHtml(d.empresa)}" aria-label="Remover ${escapeHtml(d.empresa)}">&times;</button>
        </span>
      `).join('')}
    </div>
    <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
      <button type="button" class="btn-solid" style="padding:6px 12px; font-size:11.5px;" onclick="openCompsModal()">
        ⚖️ Comparar Lado a Lado (${validDeals.length})
      </button>
      <button type="button" class="btn-action" style="padding:5px 10px; font-size:11px; background:#FFFFFF;" onclick="exportCompsXlsx()">
        📊 Excel (.xlsx)
      </button>
      <button type="button" class="btn-reset" style="padding:5px 10px; font-size:11px; color:#FEE2E2;" onclick="clearCompSelection()">
        ✕ Limpar
      </button>
    </div>
  `;
}

let lastFocusedBeforeComps = null;

function openCompsModal() {
  const validDeals = selectedCompIds
    .map(id => DEALS_DATA.find(d => Number(d.id) === Number(id)))
    .filter(Boolean);

  if (validDeals.length === 0) {
    showToast('Selecione ao menos 1 caso no botão ⚖️ para abrir o comparador.');
    return;
  }

  const modalEl = document.getElementById('compsModal');
  const titleEl = document.getElementById('compsModalTitle');
  const bodyEl = document.getElementById('compsModalBody');
  if (!modalEl || !bodyEl) return;

  const wasOpen = modalEl.style.display === 'flex';
  if (!wasOpen && typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
    lastFocusedBeforeComps = document.activeElement;
  }

  if (titleEl) {
    const totalPassivo = validDeals.reduce((acc, d) => acc + (Number(d.passivo_mm) || 0), 0);
    titleEl.textContent = `Comparativo Lado a Lado (${validDeals.length} ${validDeals.length === 1 ? 'Caso' : 'Casos'} • Passivo Agregado: R$ ${formatNumberBR(Math.round(totalPassivo))} MM)`;
  }

  const dealCols = validDeals.map(d => {
    const dyn = computeDynamicRecovery(d);
    const parsed = parseThesisRegex(d.tese);
    const sc = d.model_params?.split_classes || {};
    const cp = d.model_params?.classes_pct || {};
    const split = reconcileSixBucketSplit({
      extra: sc.extraconcursal_pct ?? cp.extraconcursal_fiduciario ?? 18,
      fiscal: sc.fiscal_pct ?? cp.fiscal_tributario ?? 7,
      c1: sc.classe_i_pct ?? cp.c1_trabalhista ?? 3,
      c2: sc.classe_ii_pct ?? cp.c2_garantia_real ?? 42,
      c3: sc.classe_iii_pct ?? cp.c3_quirografario ?? 27,
      c4: sc.classe_iv_pct ?? cp.c4_me_epp ?? 3
    });
    const evEst = Math.round(Number(d.model_params?.ev_estimado_mm ?? d.model_params?.ev_ativos_mm ?? (Number(d.passivo_mm || 100) * 0.58)));
    const liqDisc = Number(d.model_params?.liquidez_forcada_desconto_pct ?? d.model_params?.desagio_liquidacao_pct ?? 38);
    const massaEst = Math.round(evEst * (1 - liqDisc / 100));
    const badge = getBadgeVisual(d);
    return { d, dyn, parsed, split, evEst, liqDisc, massaEst, badge };
  });

  bodyEl.innerHTML = `
    <div class="comps-matrix-wrap">
      <table class="comps-matrix-table">
        <thead>
          <tr>
            <th style="min-width:170px;">Métrica / Dimensão Forense</th>
            ${dealCols.map(c => `
              <th style="min-width:220px;">
                <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:6px;">
                  <div>
                    <button type="button" class="comps-company-trigger" onclick="closeCompsModal(); openDossier(${c.d.id});">${escapeHtml(c.d.empresa)}</button>
                    <div style="font-family:var(--font-mono); font-size:10px; color:#C8CEB0; font-weight:500; margin-top:2px;">${escapeHtml(c.d.cnpj)} • ${escapeHtml(c.d.setor_macro)}</div>
                  </div>
                  <button type="button" class="comps-col-remove-btn" style="background:rgba(255,255,255,0.14); border:1px solid rgba(230,233,220,0.35); color:#FFFFFF; border-radius:4px; padding:2px 6px; font-size:11px; cursor:pointer;" onclick="removeCompDeal(${c.d.id})" title="Remover coluna" aria-label="Remover ${escapeHtml(c.d.empresa)}">&times;</button>
                </div>
              </th>
            `).join('')}
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><strong>1. Passivo Total Estimado</strong></td>
            ${dealCols.map(c => `<td class="comp-num" data-numeric="true" style="font-weight:800; font-size:13.5px;">${escapeHtml(formatPassivoBR(c.d.passivo_mm))}</td>`).join('')}
          </tr>
          <tr>
            <td><strong>2. Fase / Classe CNJ</strong></td>
            ${dealCols.map(c => `<td><span class="status-badge ${c.badge.cls}">${escapeHtml(c.d.fase)}</span><div style="font-family:var(--font-mono); font-size:10.5px; color:var(--text-muted); margin-top:4px;">${escapeHtml(c.d.processo || 'Em autuação')}</div></td>`).join('')}
          </tr>
          <tr>
            <td><strong>3. Polo &amp; Juízo Competente</strong></td>
            ${dealCols.map(c => `<td><strong>${escapeHtml(c.d.cidade)}/${escapeHtml(c.d.uf)}</strong><br><span style="font-size:11.5px; color:var(--text-secondary);">${escapeHtml(c.d.tribunal)}</span></td>`).join('')}
          </tr>
          <tr>
            <td><strong>4. Score Forense &amp; Tier</strong></td>
            ${dealCols.map(c => `<td class="comp-num" data-numeric="true"><strong>${formatScoreBR(c.d.score)} / 10,0</strong> <span class="status-badge badge-upi">${escapeHtml(c.d.tier)}</span></td>`).join('')}
          </tr>
          <tr>
            <td><strong>5. Haircut &amp; % Recuperação</strong></td>
            ${dealCols.map(c => `<td class="comp-num" data-numeric="true"><span style="color:#9F1239; font-weight:700;">Haircut: ${c.dyn.haircutPct}%</span><br><span style="color:#065F46; font-weight:800;">Recup. Implícita: ${c.dyn.recupPct}%</span></td>`).join('')}
          </tr>
          <tr>
            <td><strong>6. EV &amp; Massa Líquida Est.</strong></td>
            ${dealCols.map(c => `<td class="comp-num" data-numeric="true" style="font-size:11.5px;">EV Ativos: <strong>R$ ${formatNumberBR(c.evEst)} MM</strong><br>Massa (&minus;${c.liqDisc}%): <strong>R$ ${formatNumberBR(c.massaEst)} MM</strong> ${isUpiEligible(c.d) ? '<span class="status-badge badge-upi">UPI</span>' : ''}</td>`).join('')}
          </tr>
          <tr>
            <td><strong>7. Estrutura de Capital (100%)</strong></td>
            ${dealCols.map(c => `<td class="comp-num" data-numeric="true" style="font-size:11px; line-height:1.5;">
              Extra/Fid: <strong>${c.split.extra}%</strong> | Fiscal: <strong>${c.split.fiscal}%</strong><br>
              Cl. I: <strong>${c.split.c1}%</strong> | Cl. II: <strong>${c.split.c2}%</strong><br>
              Cl. III: <strong>${c.split.c3}%</strong> | Cl. IV: <strong>${c.split.c4}%</strong>
            </td>`).join('')}
          </tr>
          <tr>
            <td><strong>8. Principais Credores</strong></td>
            ${dealCols.map(c => `<td style="font-size:11.5px; line-height:1.45;">${escapeHtml(c.d.credores || 'Em apuração')}</td>`).join('')}
          </tr>
          <tr>
            <td><strong>9. Fiduciários &amp; Securitizadoras</strong></td>
            ${dealCols.map(c => `<td style="font-size:11.5px;"><strong>AF:</strong> ${escapeHtml(c.d.agentes_fiduciarios || 'N/A')}<br><strong>Sec.:</strong> ${escapeHtml(c.d.securitizadoras || 'N/A')}</td>`).join('')}
          </tr>
          <tr>
            <td><strong>10. Banca &amp; Adm. Judicial</strong></td>
            ${dealCols.map(c => `<td style="font-size:11.5px;"><strong>Banca:</strong> ${escapeHtml(c.d.advocacia || 'Em definição')}<br><strong>AJ:</strong> ${escapeHtml(c.d.aj || 'Aguardando nomeação')}</td>`).join('')}
          </tr>
          <tr>
            <td><strong>11. Gargalo &amp; Tese de Mandato</strong></td>
            ${dealCols.map(c => `<td style="font-size:11.5px; line-height:1.45;"><strong>Gargalo:</strong> ${escapeHtml(c.parsed.gargalo)}<br><br><strong>Mandato:</strong> ${escapeHtml(c.parsed.mandato)}</td>`).join('')}
          </tr>
          <tr class="comps-actions-row">
            <td><strong>12. Ações Executivas</strong></td>
            ${dealCols.map(c => `<td>
              <div style="display:flex; gap:6px; flex-wrap:wrap;">
                <button type="button" class="btn-action" style="font-size:11px;" onclick="closeCompsModal(); openDossier(${c.d.id});">Abrir Ficha</button>
                <button type="button" class="btn-solid" style="font-size:11px;" onclick="closeCompsModal(); openCalculatorForDeal(${c.d.id});">Modelar</button>
              </div>
            </td>`).join('')}
          </tr>
        </tbody>
      </table>
    </div>
  `;

  modalEl.style.display = 'flex';
  document.body.classList.toggle('comps-modal-open', true);
  document.body.style.overflow = 'hidden';
  if (!wasOpen) {
    const closeBtn = modalEl.querySelector('.modal-close-x');
    if (closeBtn && typeof closeBtn.focus === 'function') {
      setTimeout(() => closeBtn.focus(), 10);
    }
  }
}

function closeCompsModal() {
  const modalEl = document.getElementById('compsModal');
  const wasOpen = Boolean(modalEl && modalEl.style.display === 'flex');
  if (modalEl) modalEl.style.display = 'none';
  document.body.classList.toggle('comps-modal-open', false);
  if (!document.body.classList.contains('modal-open') && !document.body.classList.contains('diretrizes-modal-open')) {
    document.body.style.overflow = '';
  }
  if (wasOpen && lastFocusedBeforeComps && document.contains(lastFocusedBeforeComps)) {
    try { lastFocusedBeforeComps.focus(); } catch (e) {}
    lastFocusedBeforeComps = null;
  }
}

async function exportCompsXlsx() {
  const validDeals = selectedCompIds
    .map(id => DEALS_DATA.find(d => Number(d.id) === Number(id)))
    .filter(Boolean);
  if (validDeals.length === 0) {
    showToast('Selecione casos no comparador (Comps) antes de exportar.');
    return;
  }
  const ok = await ensureSheetJsLoaded();
  if (!ok || typeof XLSX === 'undefined') {
    showToast('Não foi possível carregar o motor Excel (.xlsx).');
    return;
  }
  const rows = [
    ['Métrica / Campo', ...validDeals.map(d => d.empresa)],
    ['CNPJ', ...validDeals.map(d => d.cnpj || '')],
    ['Macro-Setor', ...validDeals.map(d => d.setor_macro || '')],
    ['Passivo Total (R$ MM)', ...validDeals.map(d => Number(d.passivo_mm || 0))],
    ['Fase Concursal', ...validDeals.map(d => d.fase || '')],
    ['Polo (Cidade/UF)', ...validDeals.map(d => `${d.cidade || ''}/${d.uf || ''}`)],
    ['Juízo / Vara', ...validDeals.map(d => d.tribunal || '')],
    ['Autos', ...validDeals.map(d => d.processo || '')],
    ['Score Forense', ...validDeals.map(d => Number(d.score || 0))],
    ['Haircut Estimado (%)', ...validDeals.map(d => computeDynamicRecovery(d).haircutPct)],
    ['Recuperação Implícita (%)', ...validDeals.map(d => computeDynamicRecovery(d).recupPct)],
    ['Principais Credores', ...validDeals.map(d => d.credores || '')],
    ['Agentes Fiduciários', ...validDeals.map(d => d.agentes_fiduciarios || '')],
    ['Securitizadoras', ...validDeals.map(d => d.securitizadoras || '')],
    ['Banca Jurídica', ...validDeals.map(d => d.advocacia || '')],
    ['Administrador Judicial (AJ)', ...validDeals.map(d => d.aj || '')],
    ['Próximas Ações', ...validDeals.map(d => d.proximas_acoes || '')]
  ];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [{ wch: 28 }, ...validDeals.map(() => ({ wch: 36 }))];
  XLSX.utils.book_append_sheet(wb, ws, 'Comps Lado a Lado');
  XLSX.writeFile(wb, `Valknut_Comps_Concursais_${getBrazilTodayIso()}.xlsx`);
  showToast(`Matriz comparativa (.xlsx) exportada com ${validDeals.length} casos!`);
}


// ==========================================================================
// 15. Live Google Sheets Sync
// ==========================================================================
async function forceSyncData() {
  showToast('Sincronizando com a planilha mestre (nocache)...');
  await fetchLiveSheetInBackground(true);
}

const GENERIC_ENTITY_STOPWORDS = new Set([
  'grupo', 'holding', 'participacoes', 'investimentos', 'empreendimentos', 'brasil', 'nacional',
  'companhia', 'industria', 'comercio', 'servicos', 'solucoes', 'logistica', 'transporte', 'transportes',
  'energia', 'infraestrutura', 'agronegocio', 'agricola', 'agro', 'agropecuaria', 'alimentos', 'graos',
  'sementes', 'fazenda', 'usina', 'construtora', 'engenharia', 'incorporadora', 'imobiliaria', 'varejo',
  'rede', 'lojas', 'banco', 'fundo', 'securitizadora', 'fidc', 'spe', 'nova', 'novo', 'sul', 'norte',
  'leste', 'oeste', 'central', 'uniao', 'alianca', 'estrela', 'ouro', 'prata', 'real', 'geral', 'total',
  'prime', 'plus', 'master', 'global', 'internacional', 'essencial', 'princesa', 'ouro verde'
]);

function matchDealForNewsText(titulo, resumo = '', empAlt = '') {
  if (!Array.isArray(DEALS_DATA) || DEALS_DATA.length === 0) return null;
  if (empAlt) {
    const cleanEmpAlt = normalizeCompanyStem(empAlt);
    if (cleanEmpAlt && !GENERIC_ENTITY_STOPWORDS.has(cleanEmpAlt)) {
      const direct = findCuratedDeal('', empAlt);
      if (direct && DEALS_DATA.some(d => d.id === direct.id)) {
        return DEALS_DATA.find(d => d.id === direct.id) || direct;
      }
    }
  }

  const rawCorpus = `${empAlt || ''} ${titulo || ''} ${resumo || ''}`;
  const normCorpus = normalizeTextNoAccents(rawCorpus);

  // 1. Explicit 14-digit CNPJ or 20-digit CNJ process number in news text
  const cnpjMatches = rawCorpus.match(/\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g);
  if (cnpjMatches) {
    for (const cm of cnpjMatches) {
      const d14 = cm.replace(/\D/g, '');
      const hit = DEALS_DATA.find(d => String(d.cnpj || '').replace(/\D/g, '') === d14);
      if (hit) return hit;
    }
  }
  const cnjMatches = rawCorpus.match(/\b\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}\b/g);
  if (cnjMatches) {
    for (const cnj of cnjMatches) {
      const hitCnj = DEALS_DATA.find(d => String(d.processo || '').includes(cnj));
      if (hitCnj) return hitCnj;
    }
  }

  // 2. Explicit corporate aliases & tickers for multi-subsidiary / acronym groups
  const explicitAliasRules = [
    { rx: /\bgpa\b|\bp[aã]o\s+de\s+a[cç][uú]car\b|\bpcar\d*\b/i, matchEmp: /p[aã]o de a[cç][uú]car|\bgpa\b/i },
    { rx: /\bcorinthians\b/i, matchEmp: /corinthians/i },
    { rx: /\binvepar\b|\bivpr\d*\b/i, matchEmp: /invepar|investimentos e participa[cç][oõ]es em infra/i },
    { rx: /\bportobello\b|\bpbg\s+s\.?a\.?\b|\bptbl\d*\b/i, matchEmp: /portobello|\bpbg\b/i },
    { rx: /\bvia\s+brasil\s+mt[\s-]*320\b|\bvimt\d*\b/i, matchEmp: /via brasil mt 320/i },
    { rx: /\btec\s+forja\b/i, matchEmp: /tec forja/i },
    { rx: /\bsopetra\b/i, matchEmp: /sopetra/i },
    { rx: /\btahto\b|\bbrasilcenter\b/i, matchEmp: /tahto|\boi\s+s\.?a|\btelemar\b/i },
    { rx: /\bgrupo\s+abg\b|\bneo\s+rodas\b/i, matchEmp: /grupo abg|neo rodas/i },
    { rx: /\bgrupo\s+jmt\b|\bjmt\s+servi[cç]os\b/i, matchEmp: /grupo jmt|jmt servi/i },
    { rx: /\bsantaconstancia\b/i, matchEmp: /santaconstancia|grupo sta\./i },
    { rx: /\bb[oó]ca\s+mafra\b|\bambr[oó]sio\s+mafra\b/i, matchEmp: /mafra/i },
    { rx: /\brio\s+alto\b/i, matchEmp: /rio alto/i },
    { rx: /\bfazend[aã]o\b/i, matchEmp: /fazend[aã]o/i },
    { rx: /\bconsentini\b/i, matchEmp: /consentini/i },
    { rx: /\btombini\b/i, matchEmp: /tombini/i },
    { rx: /\bgrupo\s+nova\b|\bnova\s+agr[ií]cola\b/i, matchEmp: /^grupo nova\b/i },
    { rx: /\bgrupo\s+essencial\b/i, matchEmp: /grupo essencial/i },
    { rx: /\bgrupo\s+princesa\b|\bsupermercados?\s+princesa\b/i, matchEmp: /grupo princesa/i },
    { rx: /\balian[cç]a\s+agr[ií]cola\b/i, matchEmp: /alian[cç]a agr[ií]cola/i },
    { rx: /\broot\s+brasil\b|\bgrupo\s+root\b/i, matchEmp: /root brasil|grupo root/i },
    { rx: /\bgrupo\s+modesto\b|\bmodesto\s+agro/i, matchEmp: /modesto/i }
  ];
  for (const rule of explicitAliasRules) {
    if (rule.rx.test(rawCorpus)) {
      const found = DEALS_DATA.find(d => rule.matchEmp.test(String(d.empresa || '')) || rule.matchEmp.test(String(d.descricao_empresa || '')));
      if (found) return found;
    }
  }

  // 3. Ticker, parenthetical aliases, and company stems (longest non-generic alias wins)
  let bestDeal = null;
  let bestLen = 0;
  for (const d of DEALS_DATA) {
    const tickerNorm = normalizeTextNoAccents(d.ticker || '');
    if (tickerNorm.length >= 4 && new RegExp(`(?:^|[^a-z0-9])${tickerNorm}(?:$|[^a-z0-9])`).test(normCorpus)) {
      return d;
    }

    const empStr = String(d.empresa || '');
    const candidates = [];
    const parenMatches = empStr.match(/\(([^)]+)\)/g) || [];
    for (const pm of parenMatches) {
      const inner = pm.slice(1, -1);
      inner.split(/[/,&•\-]/).forEach(part => {
        const s = normalizeCompanyStem(part);
        if (s.length >= 4 && !GENERIC_ENTITY_STOPWORDS.has(s)) candidates.push(s);
      });
    }

    const stem = normalizeCompanyStem(empStr);
    if (stem.length >= 4 && !GENERIC_ENTITY_STOPWORDS.has(stem)) {
      candidates.push(stem);
      const stemWords = stem.split(/\s+/).filter(Boolean);
      if (stemWords.length >= 3) {
        const twoWordPrefix = `${stemWords[0]} ${stemWords[1]}`;
        if (twoWordPrefix.length >= 8 && !GENERIC_ENTITY_STOPWORDS.has(stemWords[0])) {
          candidates.push(twoWordPrefix);
        }
      }
    }

    for (const cand of candidates) {
      const escaped = cand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const isSingleWord = !cand.includes(' ');
      const hit = (isSingleWord || cand.length <= 6)
        ? new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`).test(normCorpus)
        : normCorpus.includes(cand);
      if (hit && cand.length > bestLen) {
        bestDeal = d;
        bestLen = cand.length;
      }
    }
  }
  return bestDeal;
}

function parseSheetNoticiasRows(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return [];
  const out = [];
  const firstRowStr = rows[0] ? String(rows[0][0] || '') + ' ' + String(rows[0][6] || '') : '';
  const startIdx = /data\s*e\s*hora|título\s*analítico/i.test(firstRowStr) ? 1 : 0;

  for (let i = startIdx; i < rows.length; i++) {
    const r = rows[i];
    if (!r || r.length < 3) continue;
    const c0 = String(r[0] || '').trim();
    const c6 = String(r[6] || '').trim();
    const isAltSchema = /^\d+(\.0)?$/.test(c0) && /^https?:\/\//i.test(c6);

    const rawDate = isAltSchema ? String(r[1] || '').trim() : c0;
    let dtStr = rawDate;
    if (/^\d{5}(\.\d+)?$/.test(dtStr)) {
      const serial = parseFloat(dtStr);
      const utcMs = Math.round((serial - 25569) * 86400 * 1000);
      dtStr = formatRssPubDateBR(new Date(utcMs).toISOString());
    } else if (dtStr.includes('T') || /^\d{4}-\d{2}-\d{2}/.test(dtStr)) {
      dtStr = formatRssPubDateBR(dtStr);
    } else if (/^\d{2}\/\d{2}\/\d{4}$/.test(dtStr)) {
      dtStr = `${dtStr} 10:00`;
    }

    const fonte = decodeHtmlEntities(
      isAltSchema
        ? String(r[5] || 'Tribunal / Pipeline').trim()
        : String(r[1] || 'CVM / Fatos Relevantes').trim()
    );
    const tagCurta = decodeHtmlEntities(
      isAltSchema
        ? String(r[8] || 'RJ / 20-B').split(',')[0].trim().toUpperCase()
        : String(r[2] || 'FATOS').trim()
    );
    const catAba = decodeHtmlEntities(
      isAltSchema
        ? String(r[8] || 'rj').trim()
        : String(r[3] || 'rj').trim()
    );
    const escopoRaw = isAltSchema
      ? 'pipeline'
      : normalizeTextNoAccents(String(r[4] || 'pipeline'));
    const rawSetor = decodeHtmlEntities(
      isAltSchema
        ? String(r[4] || 'Agronegócio & Silvicultura').trim()
        : String(r[5] || 'Mercado & Macro (RJ / Crédito)').trim()
    );
    const sLow = normalizeTextNoAccents(rawSetor);
    let setorRaw = rawSetor;
    if (sLow.includes('agro') || sLow.includes('insumos') || sLow.includes('silvicultura')) setorRaw = 'Agronegócio & Silvicultura';
    else if (sLow.includes('tecnologia') || sLow.includes('servicos b2b')) setorRaw = 'Tecnologia & Serviços B2B';

    const titulo = decodeHtmlEntities(isAltSchema ? String(r[2] || '').trim() : c6);
    const empAlt = decodeHtmlEntities(isAltSchema ? String(r[3] || '').trim() : '');
    const resumo = decodeHtmlEntities(String(r[7] || '').trim());
    const rawUrl = isAltSchema ? c6 : String(r[8] || '').trim();
    const urlOrig = /^https?:\/\//i.test(rawUrl) ? rawUrl : '';

    if (!titulo || titulo.toLowerCase().includes('título analítico') || isBlockedEntityToken(titulo) || isBlockedEntityToken(empAlt)) continue;

    // NLP Category Precedence: evaluate specific Tag Curta + Título FIRST before generic catAba
    const specific = normalizeTextNoAccents(`${tagCurta} ${titulo}`);
    const catAbaNorm = normalizeTextNoAccents(catAba);
    const negatedFalencia = /reversao de falencia|falencia revertida|afasta falencia|suspende falencia|evitar falencia|risco de convolacao|falencia pode ser/.test(specific);
    let categoria = 'Pedido de RJ';
    if (specific.includes('downgrade') || specific.includes('rebaixa') || specific.includes('fitch') || specific.includes('moody')) {
      categoria = 'Downgrade Rating';
    } else if (negatedFalencia) {
      categoria = 'Pedido de RJ';
    } else if (specific.includes('falencia') || specific.includes('autofalencia') || specific.includes('convolacao') || specific.includes('quebra decretada')) {
      categoria = 'Falência';
    } else if (specific.includes('leilao') || /\bupis?\b/.test(specific) || specific.includes('alienacao judicial') || specific.includes('venda de ativos')) {
      categoria = 'Leilão de UPI';
    } else if (specific.includes('cautelar') || specific.includes('20-b') || specific.includes('tutela de urgencia')) {
      categoria = 'Cautelar 20-B';
    } else if (
      specific.includes('waiver') ||
      specific.includes('agd') ||
      specific.includes('debenture') ||
      specific.includes('covenant') ||
      specific.includes('extrajudicial') ||
      specific.includes('notas comerciais') ||
      specific.includes('standstill') ||
      /\b(cra|cras|cri|cris|fidc|fidcs)\b/.test(specific)
    ) {
      categoria = 'Waiver / AGD';
    } else if (specific.includes('deferimento') || specific.includes('recuperacao judicial') || specific.includes('pedido de rj') || specific.includes('stay period')) {
      categoria = 'Pedido de RJ';
    } else if (catAbaNorm.includes('dcm') || catAbaNorm.includes('waiver') || catAbaNorm.includes('agd')) {
      categoria = 'Waiver / AGD';
    } else if (catAbaNorm.includes('falencia')) {
      categoria = 'Falência';
    } else if (/\bupis?\b/.test(catAbaNorm) || catAbaNorm.includes('leilao')) {
      categoria = 'Leilão de UPI';
    } else if (catAbaNorm.includes('cautelar') || catAbaNorm.includes('20-b')) {
      categoria = 'Cautelar 20-B';
    }

    const matchedDeal = matchDealForNewsText(titulo, resumo, empAlt);

    const escopo = (escopoRaw.includes('cvm') || categoria === 'Waiver / AGD' || categoria === 'Downgrade Rating')
      ? 'cvm'
      : (matchedDeal || escopoRaw.includes('pipeline') ? 'pipeline' : 'mercado');

    out.push({
      id: 1100 + i,
      data_hora: dtStr || formatBrazilNowDateTime(),
      titulo,
      fonte: fonte.toUpperCase() === 'PIPELINE' ? 'Pipeline Valor' : fonte,
      setor: matchedDeal ? matchedDeal.setor_macro : setorRaw,
      categoria,
      escopo,
      resumo,
      url: urlOrig || buildNewsItemUrl({ titulo, empresa_nome: matchedDeal ? matchedDeal.empresa : empAlt }),
      deal_id: matchedDeal ? matchedDeal.id : null,
      empresa_nome: matchedDeal ? matchedDeal.empresa : (empAlt || `Planilha Mestre // ${fonte}`)
    });
  }
  return out;
}

// Radar Preditivo Tier 0 alimentado em produção por sinais oficiais CVM IPE 2026 (live-leads.json) e alvos reais da Planilha Mestre
let LIVE_TIER0_DATA = [];

const BLOCKED_ENTITY_TOKEN_FNV1A = new Set(['cc2636e1']);

function fnv1a32Hex(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

function isBlockedEntityToken(text) {
  if (!text) return false;
  const norm = String(text)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  const tokens = norm.split(/[^a-z0-9]+/).filter(Boolean);
  for (let i = 0; i < tokens.length; i++) {
    if (BLOCKED_ENTITY_TOKEN_FNV1A.has(fnv1a32Hex(tokens[i]))) return true;
  }
  return false;
}

function normalizeCompanyStem(name) {
  return String(name || '')
    .split('(')[0]
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(grupo|rede|s\.a\.|s\/a|sa|ltda|industria|comercio|participacoes|holding|do brasil|brasil)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function indexCuratedDeals(dealsArr) {
  BASE_CURATED_BY_CNPJ.clear();
  BASE_CURATED_BY_STEM.clear();
  let maxId = 0;
  (dealsArr || []).forEach(d => {
    if (!d || isBlockedEntityToken(d.empresa)) return;
    const numId = Number(d.id || 0);
    if (numId > maxId) maxId = numId;
    if (d.empresa) {
      ENRICHED_BY_COMPANY[d.empresa] = d;
      const preParen = normalizeTextNoAccents(String(d.empresa).split('(')[0].trim());
      if (preParen.length >= 3 && !BASE_CURATED_BY_STEM.has(preParen)) {
        BASE_CURATED_BY_STEM.set(preParen, d);
      }
      const stem = normalizeCompanyStem(d.empresa);
      if (stem.length >= 3 && !BASE_CURATED_BY_STEM.has(stem)) {
        BASE_CURATED_BY_STEM.set(stem, d);
      }
    }
    const digits = String(d.cnpj || '').replace(/\D/g, '');
    if (digits.length >= 11 && !BASE_CURATED_BY_CNPJ.has(digits)) {
      BASE_CURATED_BY_CNPJ.set(digits, d);
    }
    if (digits.length === 14 && !BASE_CURATED_BY_CNPJ.has(`root:${digits.slice(0, 8)}`)) {
      BASE_CURATED_BY_CNPJ.set(`root:${digits.slice(0, 8)}`, d);
    }
  });
  if (maxId > 0) MAX_CURATED_DEAL_ID = maxId;
}

function findCuratedDeal(cnpj, empresa) {
  const digits = String(cnpj || '').replace(/\D/g, '');
  if (digits.length >= 11 && BASE_CURATED_BY_CNPJ.has(digits)) {
    return BASE_CURATED_BY_CNPJ.get(digits);
  }
  if (digits.length === 14 && BASE_CURATED_BY_CNPJ.has(`root:${digits.slice(0, 8)}`)) {
    return BASE_CURATED_BY_CNPJ.get(`root:${digits.slice(0, 8)}`);
  }
  if (empresa && ENRICHED_BY_COMPANY[empresa]) {
    return ENRICHED_BY_COMPANY[empresa];
  }
  const preParen = normalizeTextNoAccents(String(empresa || '').split('(')[0].trim());
  if (preParen.length >= 3 && BASE_CURATED_BY_STEM.has(preParen)) {
    return BASE_CURATED_BY_STEM.get(preParen);
  }
  const stem = normalizeCompanyStem(empresa);
  if (stem.length >= 3 && BASE_CURATED_BY_STEM.has(stem)) {
    return BASE_CURATED_BY_STEM.get(stem);
  }
  return null;
}

function mergeDealWithCurated(liveItem, curated) {
  if (!curated) return liveItem;
  const merged = { ...curated, ...liveItem };
  merged.id = curated.id;

  if (curated.data_evento && (!liveItem.data_evento || curated.data_evento > liveItem.data_evento)) {
    merged.data_evento = curated.data_evento;
  }
  if (curated.data_adicao && (!liveItem.data_adicao || curated.data_adicao > liveItem.data_adicao)) {
    merged.data_adicao = curated.data_adicao;
  }
  if ((!liveItem.passivo_mm || liveItem.passivo_mm <= 0) && curated.passivo_mm > 0) {
    merged.passivo_mm = curated.passivo_mm;
    merged.passivo_display = formatPassivoBR(curated.passivo_mm);
  }
  if ((liveItem.score === null || liveItem.score === undefined || liveItem._scoreCorrupted) && Number(curated.score) > 0 && Number(curated.score) <= 10) {
    merged.score = Number(curated.score);
    merged._scoreCorrupted = false;
  }
  if ((!liveItem.processo || liveItem.processo === 'Em autuação') && curated.processo) {
    merged.processo = curated.processo;
  }
  if ((!liveItem.credores || liveItem.credores === 'Mapeamento em curso') && curated.credores) {
    merged.credores = curated.credores;
  }
  if ((!liveItem.advocacia || liveItem.advocacia === 'Em apuração') && curated.advocacia) {
    merged.advocacia = curated.advocacia;
  }
  if ((!liveItem.aj || liveItem.aj === 'N/A ou A Nomear') && curated.aj) {
    merged.aj = curated.aj;
  }

  // Preserve rich curated intelligence not stored in the 19-col sheet
  if (!liveItem.descricao_empresa && curated.descricao_empresa) {
    merged.descricao_empresa = curated.descricao_empresa;
  }
  if (!liveItem.energy_meta && curated.energy_meta) {
    merged.energy_meta = curated.energy_meta;
  }
  if (!liveItem.agro_meta && curated.agro_meta) {
    merged.agro_meta = curated.agro_meta;
  }
  if (!liveItem.model_params && curated.model_params) {
    merged.model_params = curated.model_params;
  }
  if (!liveItem.calendar_meta && curated.calendar_meta) {
    merged.calendar_meta = curated.calendar_meta;
  }
  if (!liveItem.url_noticia && curated.url_noticia) {
    merged.url_noticia = curated.url_noticia;
  }
  if (!liveItem.url_tribunal_cvm && curated.url_tribunal_cvm) {
    merged.url_tribunal_cvm = curated.url_tribunal_cvm;
  }
  if (!liveItem.agentes_fiduciarios && curated.agentes_fiduciarios) {
    merged.agentes_fiduciarios = curated.agentes_fiduciarios;
  }
  if (!liveItem.securitizadoras && curated.securitizadoras) {
    merged.securitizadoras = curated.securitizadoras;
  }
  if (Array.isArray(curated.watchdog_triggers) && curated.watchdog_triggers.length > 0) {
    merged.watchdog_triggers = curated.watchdog_triggers;
  }
  if (curated.tese && curated.tese.includes('(1)') && (!liveItem.tese || !liveItem.tese.includes('(1)'))) {
    merged.tese = curated.tese;
  }

  const liveRegTrim = String(liveItem.regiao || '').trim().toUpperCase();
  const isBareUfReg = Boolean(liveRegTrim && UF_TO_REGION[liveRegTrim]);
  const liveCapCity = UF_CAPITAL_FALLBACKS[liveItem.uf] && UF_CAPITAL_FALLBACKS[liveItem.uf][0];
  if (curated.uf && curated.cidade && isBareUfReg && liveItem.cidade === liveCapCity && curated.uf === liveItem.uf && curated.cidade !== liveCapCity) {
    merged.cidade = curated.cidade;
    merged.coordenadas = lookupCityCoordinates(curated.cidade, curated.uf) || curated.coordenadas || liveItem.coordenadas;
  }

  return merged;
}

function parseSheetMandatosRows(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return [];
  const firstCell = String((rows[0] && rows[0][0]) || '').toLowerCase();
  const startIdx = firstCell.includes('empresa') ? 1 : 0;
  const out = [];
  for (let i = startIdx; i < rows.length; i++) {
    const r = rows[i];
    if (!r || !r[0]) continue;
    const emp = decodeHtmlEntities(String(r[0] || '').trim());
    if (!emp || emp.toLowerCase().includes('empresa alvo') || isBlockedEntityToken(emp)) continue;
    out.push({
      empresa: emp,
      setor: decodeHtmlEntities(String(r[1] || 'Special Situations').trim()),
      tipo_mandato: decodeHtmlEntities(String(r[2] || 'Financial Advisory').trim()),
      estagio: decodeHtmlEntities(String(r[3] || 'Em Prospecção').trim()),
      socio_lider: decodeHtmlEntities(String(r[4] || 'Mesa Valknut').trim()),
      equipe: decodeHtmlEntities(String(r[5] || 'Equipe Core').trim()),
      honorarios_estimados: decodeHtmlEntities(String(r[6] || 'Sob modelagem').trim()),
      proximos_passos: decodeHtmlEntities(String(r[7] || 'Acompanhamento executivo').trim())
    });
  }
  return out;
}

function parseSheetDiretrizesRows(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return [];
  const out = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (!r) continue;
    const c0 = decodeHtmlEntities(String(r[0] || '').trim());
    const c1 = decodeHtmlEntities(String(r[1] || '').trim());
    if (!c0 || !c1) continue;
    if (/par[aâ]metro\s*\/\s*crit[eé]rio|crit[eé]rio\s*\/\s*fonte|diretrizes\s+de\s+monitoramento/i.test(c0)) continue;
    out.push({ criterio: c0, detalhe: c1 });
  }
  return out;
}

async function fetchLiveSheetInBackground(notifyUser = false) {
  const pill = document.getElementById('lastUpdateTime');
  try {
    const reqUrl = `${APPS_SCRIPT_URL}?_cb=${Date.now()}${notifyUser ? '&nocache=1' : ''}`;
    const res = await fetchWithTimeout(reqUrl, 8500);
    if (!res.ok) {
      if (DEALS_DATA.length === 0) {
        isInitialBootLoading = false;
        initialLoadFailed = true;
        if (pill) pill.textContent = 'Offline • Falha ao carregar base';
        renderSectionContent();
      }
      return;
    }
    const json = await res.json();

    const hasModernRouter = Boolean(json && (json.version || Array.isArray(json.noticias) || Array.isArray(json.tier0) || Array.isArray(json.mandatos)));
    gasSupportsActionRouter = hasModernRouter;

    let changed = false;

    if (json && json.timestamp && VK) {
      const gasTs = VK.formatDateTimeShortBR(json.timestamp);
      if (gasTs) {
        SOURCE_FRESHNESS.planilha = {
          status: 'ok',
          updatedAt: gasTs,
          note: `Planilha Mestre Apps Script (${json.timestamp})`
        };
      }
    }
    if (json && json.status === 'success' && Array.isArray(json.data) && json.data.length > 0) {
      if (curatedBaseReadyPromise) {
        try { await curatedBaseReadyPromise; } catch (e) {}
      }
      const parsed = parseSheetRows(json.data);
      if (parsed.length > 0) {
        DEALS_DATA = parsed;
        VALKNUT_DATA = DEALS_DATA;
        if (typeof window !== 'undefined') window.VALKNUT_DATA = DEALS_DATA;
        hasHydratedFromLiveSheet = true;
        isInitialBootLoading = false;
        initialLoadFailed = false;
        enrichAllDeals();
        saveDealsSnapshotToStorage(DEALS_DATA);
        populateDropdownFilters();
        changed = true;
      }
    }

    if (json && json.status === 'success' && Array.isArray(json.mandatos)) {
      LIVE_MANDATOS_DATA = parseSheetMandatosRows(json.mandatos);
      changed = true;
    }

    if (json && json.status === 'success' && Array.isArray(json.diretrizes)) {
      const parsedDir = parseSheetDiretrizesRows(json.diretrizes);
      if (parsedDir.length > 0) {
        LIVE_DIRETRIZES_DATA = parsedDir;
        changed = true;
      }
    }

    const rawPresList = Array.isArray(json.tracking_pres) ? json.tracking_pres : (Array.isArray(json.pres) ? json.pres : []);
    if (json && json.status === 'success' && rawPresList.length > 0) {
      const parsedPres = [];
      const startIdx = String((rawPresList[0] && rawPresList[0][0]) || '').toLowerCase().includes('data') ? 1 : 0;
      const fallbackTodayIso = getBrazilTodayIso();
      for (let i = startIdx; i < rawPresList.length; i++) {
        const r = rawPresList[i];
        if (!r || !r[1]) continue;
        const emp = decodeHtmlEntities(String(r[1] || '').trim());
        if (!emp || emp.toLowerCase().includes('empresa') || isBlockedEntityToken(emp)) continue;
        const matched = findCuratedDeal('', emp) || DEALS_DATA.find(d => normalizeTextNoAccents(d.empresa).includes(normalizeTextNoAccents(emp.split('(')[0].trim())));
        const statusProcedimento = decodeHtmlEntities(String(r[5] || 'Em Negociação').trim());
        const quorumAdesao = decodeHtmlEntities(String(r[6] || '').trim());
        parsedPres.push({
          data: normalizeIsoDateStr(r[0], fallbackTodayIso),
          empresa: emp,
          cnpj: matched ? matched.cnpj : (emp.toLowerCase().includes('braskem') ? '42.150.391/0001-70' : 'Mercado de Capitais'),
          setor: decodeHtmlEntities(String(r[2] || (matched ? matched.setor_macro : 'Mercado de Capitais')).trim()),
          regiao: decodeHtmlEntities(String(r[3] || (matched ? `${matched.cidade}/${matched.uf}` : 'SP/Nacional')).trim()),
          passivo_mm: parsePassivoMmValue(r[4]),
          status: statusProcedimento,
          quorum: quorumAdesao || 'Em apuração',
          quorum_status: quorumAdesao && !statusProcedimento.includes(quorumAdesao)
            ? `${statusProcedimento} • ${quorumAdesao}`
            : statusProcedimento,
          credores: decodeHtmlEntities(String(r[7] || (matched ? matched.credores : 'N/D')).trim()),
          dip: decodeHtmlEntities(String(r[8] || 'Não').trim()),
          tese: decodeHtmlEntities(String(r[9] || '').trim()),
          obs: decodeHtmlEntities(String(r[10] || '').trim()),
          assessor_legal: matched && matched.advocacia && !isGenericPlaceholderPlayer(matched.advocacia)
            ? matched.advocacia
            : decodeHtmlEntities(String(r[9] || 'Creditor-Side / Advisory').trim()),
          deal_id: matched ? matched.id : null
        });
      }
      if (parsedPres.length > 0) {
        TRACKING_PRES_YTD_DATA = parsedPres;
        changed = true;
      }
    }

    if (json && json.status === 'success' && Array.isArray(json.tier0) && json.tier0.length > 0) {
      const t0Start = String((json.tier0[0] && json.tier0[0][0]) || '').toLowerCase().includes('empresa') ? 1 : 0;
      const parsedT0 = [];
      for (let i = t0Start; i < json.tier0.length; i++) {
        const r = json.tier0[i];
        if (!r || !r[0] || isBlockedEntityToken(r[0])) continue;
        const candT0 = {
          empresa: decodeHtmlEntities(String(r[0] || '').trim()),
          cnpj: String(r[1] || '').trim(),
          setor_macro: decodeHtmlEntities(String(r[2] || 'Indústria & Manufatura').trim()),
          regiao: decodeHtmlEntities(String(r[3] || 'SP').trim()),
          passivo_mm: parsePassivoMmValue(r[4]),
          score: parseFloat(String(r[5] || '9.0').replace(',', '.')) || 9.0,
          janela: decodeHtmlEntities(String(r[6] || '45-60 dias').trim()),
          vetores: decodeHtmlEntities(String(r[7] || '').trim()),
          tese: decodeHtmlEntities(String(r[9] || '').trim()),
          fontes: decodeHtmlEntities(String(r[10] || '').trim())
        };
        if (isMockTier0Archetype(candT0)) continue;
        parsedT0.push(candT0);
      }
      if (parsedT0.length > 0) {
        LIVE_TIER0_DATA = parsedT0;
        changed = true;
      }
    }

    if (json && json.status === 'success' && Array.isArray(json.noticias) && json.noticias.length > 0) {
      const fromSheetNews = parseSheetNoticiasRows(json.noticias);
      if (fromSheetNews.length > 0) {
        const mergedSeed = [...fromSheetNews, ...(sheetLiveNewsItems || [])];
        const dedup = [];
        const seenN = new Set();
        mergedSeed.forEach(it => {
          const k = normalizeTextNoAccents(it.titulo).slice(0, 62);
          if (k && !seenN.has(k)) {
            seenN.add(k);
            dedup.push(it);
          }
        });
        sheetLiveNewsItems = dedup;
        changed = true;
      }
    }

    if (changed) {
      updateDynamicNavCounts();
      renderSubTabs();
      renderSectionContent();
      if (document.getElementById('diretrizesModal')?.style.display === 'flex' && typeof renderDiretrizesModalBody === 'function') {
        renderDiretrizesModalBody();
      }
      const cfg = SECTION_CONFIG[currentMainSection] || SECTION_CONFIG.operacao;
      const pageTitleEl = document.getElementById('pageMainTitle');
      const pageSubEl = document.getElementById('pageMainSubtitle');
      if (pageTitleEl) pageTitleEl.textContent = resolveDynamicCaseText(cfg.pageTitle);
      if (pageSubEl) pageSubEl.textContent = resolveDynamicCaseText(cfg.pageSubtitle);
      const curSt = cfg.subtabs.find(s => s.id === currentSubTab);
      if (curSt) {
        const subTitleEl = document.getElementById('subSectionTitle');
        const subDescEl = document.getElementById('subSectionDesc');
        if (subTitleEl) subTitleEl.textContent = resolveDynamicCaseText(curSt.title);
        if (subDescEl) subDescEl.textContent = resolveDynamicCaseText(curSt.desc);
      }
      if (pill) pill.textContent = DEALS_DATA.length > 0 ? `Base: ${DEALS_DATA.length} ${DEALS_DATA.length === 1 ? 'grupo' : 'grupos'}` : 'Offline • Falha ao carregar base';
      updateSourceFreshnessBar();
      if (notifyUser) showToast(`Sincronizado: ${DEALS_DATA.length} casos ativos e ${getAllCombinedNews().length} notícias carregadas!`);
    } else if (DEALS_DATA.length === 0) {
      isInitialBootLoading = false;
      initialLoadFailed = true;
      if (pill) pill.textContent = 'Offline • Falha ao carregar base';
      renderSectionContent();
    }
  } catch (err) {
    if (DEALS_DATA.length > 0) {
      if (pill) pill.textContent = `Base Ativa: ${DEALS_DATA.length} leads`;
    } else {
      isInitialBootLoading = false;
      initialLoadFailed = true;
      if (pill) pill.textContent = 'Offline • Falha ao carregar base';
      renderSectionContent();
    }
  }
}
const syncFromGoogleSheets = fetchLiveSheetInBackground;

// Cobertura completa das 27 Unidades Federativas do Brasil
const UF_CAPITAL_FALLBACKS = {
  SP: ['São Paulo', [-23.5505, -46.6333]],
  RJ: ['Rio de Janeiro', [-22.9068, -43.1729]],
  MG: ['Belo Horizonte', [-19.9167, -43.9345]],
  ES: ['Vitória', [-20.3155, -40.3128]],
  PR: ['Curitiba', [-25.4284, -49.2733]],
  RS: ['Porto Alegre', [-30.0346, -51.2177]],
  SC: ['Florianópolis', [-27.5954, -48.5480]],
  MT: ['Cuiabá', [-15.6010, -56.0974]],
  MS: ['Campo Grande', [-20.4697, -54.6201]],
  GO: ['Goiânia', [-16.6869, -49.2648]],
  DF: ['Brasília', [-15.7975, -47.8919]],
  BA: ['Salvador', [-12.9714, -38.5014]],
  PE: ['Recife', [-8.0476, -34.8770]],
  CE: ['Fortaleza', [-3.7172, -38.5433]],
  MA: ['São Luís', [-2.5307, -44.3068]],
  PI: ['Teresina', [-5.0892, -42.8016]],
  RN: ['Natal', [-5.7945, -35.2110]],
  PB: ['João Pessoa', [-7.1195, -34.8450]],
  AL: ['Maceió', [-9.6658, -35.7353]],
  SE: ['Aracaju', [-10.9472, -37.0731]],
  PA: ['Belém', [-1.4558, -48.4902]],
  TO: ['Palmas', [-10.1844, -48.3336]],
  AM: ['Manaus', [-3.1190, -60.0217]],
  RO: ['Porto Velho', [-8.7619, -63.9039]],
  AC: ['Rio Branco', [-9.9754, -67.8249]],
  AP: ['Macapá', [0.0349, -51.0694]],
  RR: ['Boa Vista', [2.8235, -60.6758]]
};

function parsePassivoMmValue(rawVal) {
  if (typeof rawVal === 'number') return isNaN(rawVal) ? 0 : Math.round(rawVal * 100) / 100;
  const s = String(rawVal || '0').replace(/R\$/gi, '').trim();
  if (!s) return 0;
  let num = 0;
  if (s.includes(',') && s.includes('.')) {
    num = parseFloat(s.replace(/\./g, '').replace(',', '.'));
  } else if (s.includes(',')) {
    num = parseFloat(s.replace(',', '.'));
  } else {
    num = parseFloat(s);
  }
  return isNaN(num) ? 0 : Math.round(num * 100) / 100;
}

function finalizeParsedDealStructure(item) {
  if (!item) return item;
  const rawBlob = `${item.credores || ''} ${item.perfil_passivo || ''} ${item.tese || ''} ${item.securitizadoras || ''}`;
  const strictSecs = extractStrictSecuritizadorasList(rawBlob);
  if (strictSecs.length > 0) {
    item.securitizadoras = strictSecs.join(', ');
  } else if (item.securitizadoras && (/\breit\b/i.test(item.securitizadoras) || /\bvert\b/i.test(item.securitizadoras) || /\beuro\b/i.test(item.securitizadoras))) {
    item.securitizadoras = 'Sem securitizadora reportada / Crédito Bancário Direto';
  } else if (!item.securitizadoras) {
    item.securitizadoras = 'Sem securitizadora reportada / Crédito Bancário Direto';
  }

  const mp = item.model_params || {};
  const sc = mp.split_classes || {};
  const cp = mp.classes_pct || {};
  const split = reconcileSixBucketSplit({
    extra: sc.extraconcursal_pct ?? cp.extraconcursal_fiduciario ?? 18,
    fiscal: sc.fiscal_pct ?? cp.fiscal_tributario ?? 7,
    c1: sc.classe_i_pct ?? cp.c1_trabalhista ?? 3,
    c2: sc.classe_ii_pct ?? cp.c2_garantia_real ?? 42,
    c3: sc.classe_iii_pct ?? cp.c3_quirografario ?? 27,
    c4: sc.classe_iv_pct ?? cp.c4_me_epp ?? 3
  });
  const haircutEst = Number(mp.haircut_estimado_pct || 55);
  item.model_params = {
    ...mp,
    haircut_estimado_pct: haircutEst,
    recuperacao_estimada_pct: 100 - haircutEst,
    ev_ativos_mm: Number(mp.ev_ativos_mm || Math.max(10, Math.round((Number(item.passivo_mm) || 100) * 0.58))),
    desagio_liquidacao_pct: Number(mp.desagio_liquidacao_pct || 38),
    split_classes: {
      extraconcursal_pct: split.extra,
      fiscal_pct: split.fiscal,
      classe_i_pct: split.c1,
      classe_ii_pct: split.c2,
      classe_iii_pct: split.c3,
      classe_iv_pct: split.c4
    },
    classes_pct: {
      extraconcursal_fiduciario: split.extra,
      fiscal_tributario: split.fiscal,
      c1_trabalhista: split.c1,
      c2_garantia_real: split.c2,
      c3_quirografario: split.c3,
      c4_me_epp: split.c4
    }
  };
  return item;
}

function resolveGeoFromRegiaoAndTribunal(regRaw, tribRaw, empRaw) {
  const reg = String(regRaw || '').trim();
  const trib = String(tribRaw || '').trim();
  const empresa = String(empRaw || '').trim();
  const sortedCityKeys = Object.keys(CITY_COORDINATES).sort((a, b) => b.split(',')[0].length - a.split(',')[0].length);

  const mSlash = reg.toUpperCase().match(/(?:^|[/,\-\s(])([A-Z]{2})(?:\b|\s|\)|$)/);
  const mRegExact = reg.trim().toUpperCase().match(/^([A-Z]{2})$/);
  const mTj = trib.toUpperCase().match(/\bTJ([A-Z]{2})\b/);
  const mParenUf = trib.toUpperCase().match(/\(([A-Z]{2})\)/);
  let explicitUf = (mRegExact && UF_TO_REGION[mRegExact[1]] ? mRegExact[1] : null)
    || (mSlash && UF_TO_REGION[mSlash[1]] ? mSlash[1] : null)
    || (mTj && UF_TO_REGION[mTj[1]] ? mTj[1] : null)
    || (mParenUf && UF_TO_REGION[mParenUf[1]] ? mParenUf[1] : null);

  let cidade = '';
  let uf = explicitUf || '';

  for (const key of sortedCityKeys) {
    const [c, u] = key.split(',');
    if (explicitUf && u !== explicitUf) continue;
    if (reg.includes(c)) {
      cidade = c;
      uf = u;
      break;
    }
  }
  if (!cidade) {
    for (const key of sortedCityKeys) {
      const [c, u] = key.split(',');
      if (explicitUf && u !== explicitUf) continue;
      if (trib.includes(c)) {
        cidade = c;
        uf = u;
        break;
      }
    }
  }
  if (!cidade) {
    for (const key of sortedCityKeys) {
      const [c, u] = key.split(',');
      if (explicitUf && u !== explicitUf) continue;
      if (empresa.includes(c)) {
        cidade = c;
        uf = u;
        break;
      }
    }
  }
  if (!uf) uf = 'SP';
  if (!cidade) {
    const cleanReg = reg.replace(/\(.*?\)/g, '').trim();
    const firstPart = cleanReg.split(/[/,\-]/)[0].split(/\s+e\s+/i)[0].trim();
    if (firstPart.length >= 3 && !UF_TO_REGION[firstPart.toUpperCase()]) {
      cidade = firstPart;
    } else {
      cidade = (UF_CAPITAL_FALLBACKS[uf] && UF_CAPITAL_FALLBACKS[uf][0]) || 'São Paulo';
    }
  }

  const coord = lookupCityCoordinates(cidade, uf)
    || (UF_CAPITAL_FALLBACKS[uf] && UF_CAPITAL_FALLBACKS[uf][1])
    || [-23.5505, -46.6333];
  return { cidade, uf, coord, isBareStateReg: Boolean(mRegExact) };
}

function mapSectorMacro(rawSetor) {
  const raw = String(rawSetor || 'Indústria & Manufatura').trim();
  const sLow = normalizeTextNoAccents(raw);
  if (sLow.includes('agro') || sLow.includes('insumos') || sLow.includes('silvicultura') || sLow.includes('sementes') || sLow.includes('sucro') || sLow.includes('graos')) return 'Agronegócio & Silvicultura';
  if (sLow.includes('energia') || sLow.includes('infra') || sLow.includes('concess') || sLow.includes('rodovi')) return 'Energia & Infraestrutura';
  if (sLow.includes('varejo') || sLow.includes('consumo') || sLow.includes('hotel')) return 'Varejo & Consumo';
  if (sLow.includes('logistica') || sLow.includes('transporte')) return 'Logística & Transporte';
  if (sLow.includes('saude') || sLow.includes('farma') || sLow.includes('medicamento') || sLow.includes('hospit')) return 'Saúde & Farma';
  if (sLow.includes('imobili') || sLow.includes('constru') || sLow.includes('incorpor')) return 'Imobiliário & Construção';
  if (sLow.includes('tecnologia') || sLow.includes('servicos b2b') || sLow.includes('terceiriz') || sLow.includes('educac') || sLow.includes('telecom') || sLow.includes('esporte') || sLow.includes('entretenimento')) return 'Tecnologia & Serviços B2B';
  if (sLow.includes('financ') || sLow.includes('securitiz')) return 'Serviços Financeiros & Securitização';
  if (sLow.includes('industria') || sLow.includes('manufatura') || sLow.includes('metalurg') || sLow.includes('textil') || sLow.includes('quimic')) return 'Indústria & Manufatura';
  return raw;
}

function parseSheetRows(rows) {
  const rawList = [];
  const todayIso = getBrazilTodayIso();

  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    if (!row || row.length < 3) continue;
    const empresa = decodeHtmlEntities(String(row[2] || '').trim());
    if (!empresa || empresa.toLowerCase().includes('empresa/grupo') || isBlockedEntityToken(empresa)) continue;
    if (isMockTier0Archetype({ empresa, cnpj: String(row[3] || '').trim() })) continue;

    const passivoVal = parsePassivoMmValue(row[11]);
    const trib = decodeHtmlEntities(String(row[6] || ''));
    const reg = decodeHtmlEntities(String(row[5] || ''));
    const fase = decodeHtmlEntities(String(row[8] || ''));
    const tier = String(row[10] || '').trim();
    const tese = decodeHtmlEntities(String(row[16] || ''));
    const credoresStr = decodeHtmlEntities(String(row[12] || 'Mapeamento em curso'));

    const geo = resolveGeoFromRegiaoAndTribunal(reg, trib, empresa);
    const cidade = geo.cidade;
    const uf = geo.uf;
    const coord = geo.coord;
    const regiaoMacro = UF_TO_REGION[uf] || 'Sudeste';

    const faseLower = fase.toLowerCase();
    const tierLower = tier.toLowerCase();
    const tribLower = trib.toLowerCase();
    const isNegatedBankruptcy = /fal[eê]ncia\s+revertida|revers[aã]o\s+de\s+fal[eê]ncia|afasta\s+fal[eê]ncia|suspende\s+fal[eê]ncia|risco\s+de\s+convola[cç][aã]o|fal[eê]ncia\s+pode\s+ser/i.test(fase);
    let tipoProcesso = 'PRJ';
    let subtipoProcesso = 'PRJ';
    if (
      !isNegatedBankruptcy && (
        faseLower.includes('falência') ||
        faseLower.includes('falencia') ||
        faseLower.includes('autofalência') ||
        faseLower.includes('autofalencia') ||
        faseLower.includes('liquidação') ||
        faseLower.includes('liquidacao') ||
        faseLower.includes('classe 110') ||
        faseLower.includes('convolação') ||
        faseLower.includes('convolacao')
      )
    ) {
      tipoProcesso = 'PRJ';
      subtipoProcesso = 'Falência / Liquidação';
    } else if (faseLower.includes('extrajudicial') || faseLower.includes('classe 128') || /\b128\b/.test(faseLower) || faseLower.includes('12154') || /\bpre\b/i.test(faseLower)) {
      tipoProcesso = 'PRE';
      subtipoProcesso = 'PRE';
    } else if (faseLower.includes('classe 129') || /\b129\b/.test(faseLower) || /convertid[ao]\s+em\s+rj|rj\s+deferida|processamento\s+deferido/i.test(faseLower)) {
      tipoProcesso = 'PRJ';
      subtipoProcesso = 'PRJ';
    } else if (faseLower.includes('cautelar') || faseLower.includes('20-b') || faseLower.includes('pré-rj') || faseLower.includes('pre-rj') || faseLower.includes('tutela') || faseLower.includes('constatação prévia') || faseLower.includes('constatacao previa')) {
      tipoProcesso = 'Cautelar / Pré-RJ';
      subtipoProcesso = 'Cautelar / Pré-RJ';
    } else if (
      !faseLower.includes('judicial') && !faseLower.includes('128') && !faseLower.includes('129') && !faseLower.includes('liquida') && (
        faseLower.includes('precursor') ||
        faseLower.includes('execução') ||
        faseLower.includes('execucao') ||
        faseLower.includes('monitoramento') ||
        faseLower.includes('rating') ||
        faseLower.includes('rebaixamento') ||
        faseLower.includes('fitch') ||
        /\bccc\b|ccc\(bra\)/i.test(faseLower) ||
        tribLower.includes('mercado de capitais') ||
        tierLower.includes('tier 0')
      )
    ) {
      tipoProcesso = 'Tier 0';
      subtipoProcesso = 'Tier 0';
    }

    const teseLower = tese.toLowerCase();
    let stratId = 'watchdog';
    if (tipoProcesso === 'Tier 0') stratId = 'precursor';
    else if (teseLower.includes('dip') || teseLower.includes('upi') || teseLower.includes('m&a') || teseLower.includes('leilão')) stratId = 'dip';
    else if (tipoProcesso === 'PRE' || tipoProcesso === 'Cautelar / Pré-RJ') stratId = 'consensual';

    const rawScoreStr = String(row[9] ?? '').trim();
    const isDateCorruptedScore = /^\d{4}-\d{2}-\d{2}T/.test(rawScoreStr);
    let scoreVal = typeof row[9] === 'number' ? row[9] : parseFloat(rawScoreStr.replace(',', '.'));
    let scoreCorrupted = false;
    if (isDateCorruptedScore || isNaN(scoreVal) || scoreVal <= 0 || scoreVal > 10) {
      scoreVal = null;
      scoreCorrupted = isDateCorruptedScore;
    }

    const dataEvento = normalizeIsoDateStr(row[0], '');
    const dataAdicao = normalizeIsoDateStr(row[1], '');

    const rawSetor = String(row[4] || 'Indústria & Manufatura');
    const setorMacro = mapSectorMacro(rawSetor);

    rawList.push({
      id: rawList.length + 1,
      data_evento: dataEvento,
      data_adicao: dataAdicao,
      empresa,
      cnpj: String(row[3] || '').trim(),
      setor_detalhe: rawSetor,
      setor_macro: setorMacro,
      regiao: reg,
      cidade,
      uf,
      coordenadas: coord,
      regiao_macro: regiaoMacro,
      tribunal: trib,
      processo: decodeHtmlEntities(String(row[7] || 'Em autuação')),
      fase,
      tipo_processo: tipoProcesso,
      subtipo_processo: subtipoProcesso,
      score: scoreVal,
      _scoreCorrupted: scoreCorrupted,
      tier,
      passivo_mm: passivoVal,
      passivo_display: formatNumberBR(passivoVal),
      credores: credoresStr,
      perfil_passivo: decodeHtmlEntities(String(row[13] || 'Bancário + Mercado de Capitais')),
      advocacia: decodeHtmlEntities(String(row[14] || 'Em apuração')),
      aj: decodeHtmlEntities(String(row[15] || 'N/A ou A Nomear')),
      tese: tese || '',
      status: String(row[17] || 'Novo'),
      proximas_acoes: decodeHtmlEntities(String(row[18] || 'Acompanhamento processual')),
      strategy_id: stratId,
      _isBareStateReg: geo.isBareStateReg,
      watchdog_triggers: [
        'Monitoramento de Passivo e Garantias Fiduciárias',
        isUpiEligible({ tese, perfil_passivo: String(row[13] || '') }) ? 'Ativos / UPIs Elegíveis para M&A Distressed' : 'Acompanhamento de Prazos e Editais'
      ]
    });
  }

  // Deduplicação determinística de grupos econômicos (CNPJ raiz + nome normalizado + passivo/data)
  let dedupedList = rawList;
  let initialDedupReport = [];
  if (VK && rawList.length > 0) {
    const firstDedup = VK.deduplicateDealsToGroups(rawList);
    dedupedList = firstDedup.deals;
    initialDedupReport = firstDedup.report;
  }

  // Enriquecimento contra deals.json preservando IDs estáveis sem reinjetar linhas aposentadas quando a planilha completa (>= 150) está carregada
  const mergedList = [];
  const usedIds = new Set();
  const unmatchedItems = [];

  dedupedList.forEach(item => {
    delete item._isBareStateReg;
    const curated = findCuratedDeal(item.cnpj, item.empresa);
    if (curated && !usedIds.has(curated.id)) {
      usedIds.add(curated.id);
      mergedList.push(finalizeParsedDealStructure(mergeDealWithCurated(item, curated)));
    } else {
      unmatchedItems.push(finalizeParsedDealStructure(item));
    }
  });

  let nextId = 1;
  unmatchedItems.forEach(item => {
    while (usedIds.has(nextId)) nextId++;
    item.id = nextId;
    usedIds.add(nextId);
    mergedList.push(item);
  });

  if (VK && mergedList.length > 0) {
    const res = VK.deduplicateDealsToGroups(mergedList);
    LAST_DEDUP_REPORT = initialDedupReport.length >= res.report.length ? initialDedupReport : res.report;
    if (typeof window !== 'undefined') window.LAST_DEDUP_REPORT = LAST_DEDUP_REPORT;
    return res.deals;
  }
  LAST_DEDUP_REPORT = initialDedupReport;
  if (typeof window !== 'undefined') window.LAST_DEDUP_REPORT = LAST_DEDUP_REPORT;
  return mergedList;
}

// ==========================================================================
// 16. Exportação CSV (Padrão Excel PT-BR Cirúrgico) + Exportação XLSX Nativa
// ==========================================================================
function quoteCSVField(val) {
  const s = String(val === null || val === undefined ? '' : val).replace(/\r?\n|\r/g, ' ').trim();
  return `"${s.replace(/"/g, '""')}"`;
}

function exportCSV() {
  const deals = getFilteredDeals();
  if (deals.length === 0) {
    showToast('Nenhum registro no recorte para exportar.');
    return;
  }

  const headers = [
    'ID',
    'Data_Movimento',
    'Data_Inclusao',
    'Empresa',
    'CNPJ',
    'Macro_Setor',
    'Descricao_Empresa',
    'Cidade',
    'UF',
    'Tribunal_Vara',
    'Processo',
    'Fase_Concursal',
    'Passivo_MM',
    'Haircut_Estimado_Pct',
    'Recuperacao_Estimada_Pct',
    'Score',
    'Principais_Credores',
    'Agentes_Fiduciarios',
    'Securitizadoras',
    'Causa_da_Crise',
    'Gargalo_Imediato',
    'Tese_de_Mandato'
  ];

  const rows = deals.map(d => {
    const parsed = parseThesisRegex(d.tese);
    const scoreComma = Number(d.score || 8.5).toFixed(1).replace('.', ',');
    const hPct = d.model_params?.haircut_estimado_pct || 55;
    const rPct = 100 - hPct;
    return [
      d.id,
      quoteCSVField(formatDateBR(d.data_evento)),
      quoteCSVField(formatDateBR(d.data_adicao)),
      quoteCSVField(d.empresa),
      quoteCSVField(d.cnpj),
      quoteCSVField(d.setor_macro),
      quoteCSVField(d.descricao_empresa || ''),
      quoteCSVField(d.cidade),
      quoteCSVField(d.uf),
      quoteCSVField(d.tribunal),
      quoteCSVField(d.processo),
      quoteCSVField(d.fase),
      Math.round(Number(d.passivo_mm || 0)),
      hPct,
      rPct,
      quoteCSVField(scoreComma),
      quoteCSVField(d.credores),
      quoteCSVField(d.agentes_fiduciarios || ''),
      quoteCSVField(d.securitizadoras || ''),
      quoteCSVField(d.causa_crise || parsed.causa),
      quoteCSVField(d.gargalo_imediato || parsed.gargalo),
      quoteCSVField(d.tese_mandato || parsed.mandato)
    ];
  });

  const csvContent = '\uFEFF' + [headers.map(quoteCSVField).join(';'), ...rows.map(r => r.join(';'))].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `valknut_radar_${getBrazilTodayIso()}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast(`CSV PT-BR exportado com ${deals.length} casos!`);
}

async function exportXLSX() {
  const deals = getFilteredDeals();
  if (deals.length === 0) {
    showToast('Nenhum registro no recorte para exportar.');
    return;
  }

  const ok = await ensureSheetJsLoaded();

  const headers = [
    'ID',
    'Data_Movimento',
    'Data_Inclusao',
    'Empresa',
    'CNPJ',
    'Macro_Setor',
    'Descricao_Empresa',
    'Cidade',
    'UF',
    'Tribunal_Vara',
    'Processo',
    'Fase_Concursal',
    'Passivo_MM',
    'Haircut_Estimado_Pct',
    'Recuperacao_Estimada_Pct',
    'Extraconcursal_Pct',
    'Fiscal_Pct',
    'Classe_I_Pct',
    'Classe_II_Pct',
    'Classe_III_Pct',
    'Classe_IV_Pct',
    'Score',
    'Principais_Credores',
    'Agentes_Fiduciarios',
    'Securitizadoras',
    'Causa_da_Crise',
    'Gargalo_Imediato',
    'Tese_de_Mandato'
  ];

  const aoa = [headers];
  deals.forEach(d => {
    const parsed = parseThesisRegex(d.tese);
    const hPct = d.model_params?.haircut_estimado_pct || 55;
    const rPct = 100 - hPct;
    const sc = d.model_params?.split_classes || {};
    const cp = d.model_params?.classes_pct || {};
    const split = reconcileSixBucketSplit({
      extra: sc.extraconcursal_pct ?? cp.extraconcursal_fiduciario ?? 18,
      fiscal: sc.fiscal_pct ?? cp.fiscal_tributario ?? 7,
      c1: sc.classe_i_pct ?? cp.c1_trabalhista ?? 3,
      c2: sc.classe_ii_pct ?? cp.c2_garantia_real ?? 42,
      c3: sc.classe_iii_pct ?? cp.c3_quirografario ?? 27,
      c4: sc.classe_iv_pct ?? cp.c4_me_epp ?? 3
    });
    aoa.push([
      Number(d.id),
      formatDateBR(d.data_evento),
      formatDateBR(d.data_adicao),
      d.empresa || '',
      d.cnpj || '',
      d.setor_macro || '',
      d.descricao_empresa || '',
      d.cidade || '',
      d.uf || '',
      d.tribunal || '',
      d.processo || '',
      d.fase || '',
      Number(d.passivo_mm || 0),
      Number(hPct),
      Number(rPct),
      Number(split.extra),
      Number(split.fiscal),
      Number(split.c1),
      Number(split.c2),
      Number(split.c3),
      Number(split.c4),
      Number(Number(d.score || 8.5).toFixed(1)),
      d.credores || '',
      d.agentes_fiduciarios || '',
      d.securitizadoras || '',
      d.causa_crise || parsed.causa,
      d.gargalo_imediato || parsed.gargalo,
      d.tese_mandato || parsed.mandato
    ]);
  });

  if (ok && typeof XLSX !== 'undefined') {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(aoa);

    ws['!cols'] = [
      { wch: 6 },
      { wch: 15 },
      { wch: 15 },
      { wch: 38 },
      { wch: 20 },
      { wch: 28 },
      { wch: 60 },
      { wch: 18 },
      { wch: 6 },
      { wch: 34 },
      { wch: 26 },
      { wch: 32 },
      { wch: 16 },
      { wch: 14 },
      { wch: 14 },
      { wch: 14 },
      { wch: 12 },
      { wch: 12 },
      { wch: 12 },
      { wch: 12 },
      { wch: 12 },
      { wch: 9 },
      { wch: 55 },
      { wch: 35 },
      { wch: 35 },
      { wch: 55 },
      { wch: 55 },
      { wch: 55 }
    ];

    ws['!views'] = [{ state: 'frozen', xSplit: 0, ySplit: 1 }];

    for (let r = 1; r < aoa.length; r++) {
      const passCell = ws[XLSX.utils.encode_cell({ r, c: 12 })];
      if (passCell) passCell.z = '#,##0.00';
      const scoreCell = ws[XLSX.utils.encode_cell({ r, c: 21 })];
      if (scoreCell) scoreCell.z = '0.0';
    }

    wb.Props = {
      Title: 'VALKNUT — SPECIAL SITUATIONS // Base Concursal v7.0 (20261121v70)',
      Author: 'Valknut Special Situations'
    };

    XLSX.utils.book_append_sheet(wb, ws, 'Valknut Special Situations');
    XLSX.writeFile(wb, `valknut_radar_${getBrazilTodayIso()}.xlsx`);
    showToast(`Planilha Excel (.xlsx) exportada com ${deals.length} casos e estrutura em 6 faixas!`);
  } else {
    exportCSV();
  }
}

// ==========================================================================
// 17. RELEASE v7.0 EXECUTIVE MODULES:
//     Morning Briefing Cockpit, Client-Safe Mode (Alt+P), Mini-CRM P2P (.JSON),
//     Cross-QSA Contagion, 13-Week Cash/DIP, ICSD/PGFN, Mandate Letter A4 & Live 16:9 Pitch
// ==========================================================================

function safeSetUserStorage(key, jsonObj) {
  try {
    localStorage.setItem(key, JSON.stringify(jsonObj));
    return true;
  } catch (quotaErr) {
    // Evita apagar dados do usuário; limpa apenas caches pesados de telemetria recuperáveis
    try {
      localStorage.removeItem('vk_live_energy_v5');
      localStorage.removeItem('vk_live_leads_v6');
      localStorage.setItem(key, JSON.stringify(jsonObj));
      return true;
    } catch (e2) {
      showToast('Armazenamento local cheio. Exporte sua Mesa (.json) na aba CRM.');
      return false;
    }
  }
}

// 17.1 Client-Safe Screen-Share Mode (Alt+P) & Tear Sheet Prev/Next Navigation
function toggleClientSafeMode(forceState) {
  isClientSafeMode = typeof forceState === 'boolean' ? forceState : !isClientSafeMode;
  document.body.classList.toggle('client-safe-mode', isClientSafeMode);
  const btn = document.getElementById('btnClientSafeMode');
  if (btn) {
    btn.classList.toggle('active', isClientSafeMode);
    btn.setAttribute('aria-pressed', isClientSafeMode ? 'true' : 'false');
    btn.innerHTML = isClientSafeMode ? '🛡️ <span class="hide-on-mobile">Modo </span>Reunião: ATIVO' : '🛡️ <span class="hide-on-mobile">Modo </span>Reunião';
  }
  if (isClientSafeMode) {
    pitchDeckMode = 'client_external';
    if (currentModalItem && currentModalTab === 'abordagem') {
      setModalTab('visao');
    }
    if (currentMainSection === 'operacao' && (currentSubTab === 'mandatos_crm' || currentSubTab === 'watchlist')) {
      selectSubTab('all');
    }
    showToast('🛡️ Modo Reunião (Client-Safe) ativado: notas internas, Fit Score e scripts ocultos.');
  } else {
    showToast('Modo Interno da Mesa restaurado.');
  }
  if (currentMainSection === 'precificacao' && currentSubTab === 'pitch_pptx') {
    renderSectionContent();
  }
}

function getModalOrderedDealList() {
  const filtered = typeof getFilteredDeals === 'function' ? getFilteredDeals() : [];
  return filtered.length > 0 ? filtered : DEALS_DATA;
}

function syncModalPrevNextButtons(dealId) {
  const list = getModalOrderedDealList();
  const idx = list.findIndex(d => Number(d.id) === Number(dealId));
  const prevBtn = document.getElementById('btnModalPrevDeal');
  const nextBtn = document.getElementById('btnModalNextDeal');
  const posLbl = document.getElementById('modalDealPosLabel');
  if (posLbl) {
    posLbl.textContent = idx !== -1 ? `${idx + 1}/${list.length}` : '';
  }
  if (prevBtn) prevBtn.disabled = list.length <= 1;
  if (nextBtn) nextBtn.disabled = list.length <= 1;
}

function navigateModalDeal(delta) {
  if (!currentModalItem) return;
  const list = getModalOrderedDealList();
  if (list.length <= 1) return;
  const curIdx = list.findIndex(d => Number(d.id) === Number(currentModalItem.id));
  const baseIdx = curIdx === -1 ? 0 : curIdx;
  const nextIdx = (baseIdx + delta + list.length) % list.length;
  const target = list[nextIdx];
  if (target) openDossier(target.id);
}

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('keydown', e => {
    const tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : '';
    const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable);
    if (e.altKey && (e.key === 'p' || e.key === 'P')) {
      e.preventDefault();
      toggleClientSafeMode();
      return;
    }
    const isDetailOpen = document.getElementById('detailModal')?.style.display === 'flex';
    if (isDetailOpen && !isTyping) {
      if (e.key === '[' || (e.altKey && e.key === 'ArrowLeft')) {
        e.preventDefault();
        navigateModalDeal(-1);
      } else if (e.key === ']' || (e.altKey && e.key === 'ArrowRight')) {
        e.preventDefault();
        navigateModalDeal(1);
      }
    }
  });
}

// 17.2 Morning Briefing Cockpit (24h/7d Delta + Top 5 Priority Calls of the Day)
function computeMorningBriefingData() {
  const leads = Array.isArray(liveLeadsData?.tier0_leads) ? liveLeadsData.tier0_leads : [];
  let seenState = { seenLeadIds: [], lastSeenIso: '' };
  try {
    const raw = localStorage.getItem(BRIEFING_SEEN_STORAGE_KEY);
    if (raw) seenState = { ...seenState, ...JSON.parse(raw) };
  } catch (e) {}
  const seenSet = new Set(Array.isArray(seenState.seenLeadIds) ? seenState.seenLeadIds : []);
  const unreadLeads = leads.filter(l => !l.in_pipeline && !seenSet.has(String(l.id)));

  // Prazos críticos <= 10 dias ou casos da Watchlist
  const urgentDeals = DEALS_DATA
    .map(d => ({ deal: d, cm: d.calendar_meta || computeDynamicCalendarMeta(d) }))
    .filter(x => isDealWatchlisted(x.deal.id) || (x.cm.has_real_date && typeof x.cm.dias_restantes === 'number' && x.cm.dias_restantes >= 0 && x.cm.dias_restantes <= 10))
    .sort((a, b) => (a.cm.dias_restantes ?? 99) - (b.cm.dias_restantes ?? 99))
    .slice(0, 5);

  // Top 5 Ligações do Dia (Call Priority Score combinando Sweet Spot, Janela Aberta e Prazo)
  const crmMap = getTacticalCrmMap();
  const topCalls = DEALS_DATA
    .filter(d => d.passivo_mm >= 60 && d.passivo_mm <= 4500)
    .map(d => {
      const cm = d.calendar_meta || computeDynamicCalendarMeta(d);
      const crm = crmMap[`deal_${d.id}`];
      if (crm && crm.estagio === 'Descartado') return null;
      let callScore = (VK ? VK.normalizeFitTo10(d.fit_score || 7.0) : Number(d.fit_score || 7.0)) * 10;
      if (cm.has_real_date && typeof cm.dias_restantes === 'number' && cm.dias_restantes >= 0 && cm.dias_restantes <= 15) callScore += 14;
      if (d.tipo_processo === 'Cautelar / Pré-RJ' || d.tipo_processo === 'PRE' || d.tipo_processo === 'Tier 0') callScore += 10;
      if (crm && crm.followup && crm.followup <= getBrazilTodayIso()) callScore += 18;
      const bestDoor = (!isGenericPlaceholderPlayer(d.advocacia) && d.advocacia)
        ? `Banca: ${String(d.advocacia).split('//')[0].trim().slice(0, 24)}`
        : (d.agentes_fiduciarios && !/^n\/a/i.test(d.agentes_fiduciarios) ? `AF: ${String(d.agentes_fiduciarios).split('/')[0].trim().slice(0, 22)}` : 'Diretoria / QSA');
      return { deal: d, callScore, bestDoor, cm };
    })
    .filter(Boolean)
    .sort((a, b) => b.callScore - a.callScore)
    .slice(0, 5);

  return { unreadLeads, allNewLeads: leads.filter(l => !l.in_pipeline), urgentDeals, topCalls, seenState };
}

function updateBriefingNavBadge() {
  const badge = document.getElementById('briefingDeltaBadge');
  const btn = document.getElementById('btnMorningBriefing');
  if (!badge) return;
  const info = computeMorningBriefingData();
  const count = info.unreadLeads.length > 0 ? info.unreadLeads.length : info.topCalls.length;
  badge.textContent = String(count);
  if (btn) btn.classList.toggle('active', isMorningBriefingOpen);
}

function toggleMorningBriefingCockpit() {
  isMorningBriefingOpen = !isMorningBriefingOpen;
  if (isMorningBriefingOpen && currentMainSection !== 'operacao') {
    switchMainSection('operacao', 'all');
  } else {
    renderMorningBriefingCockpit();
  }
  updateBriefingNavBadge();
  if (isMorningBriefingOpen) {
    const scrollToPanel = () => {
      const mount = document.getElementById('morningBriefingMount');
      if (mount && mount.children.length > 0) {
        mount.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    };
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => requestAnimationFrame(scrollToPanel));
    } else {
      setTimeout(scrollToPanel, 40);
    }
  }
}

function markMorningBriefingSeen() {
  const leads = Array.isArray(liveLeadsData?.tier0_leads) ? liveLeadsData.tier0_leads : [];
  safeSetUserStorage(BRIEFING_SEEN_STORAGE_KEY, {
    seenLeadIds: leads.map(l => String(l.id)),
    lastSeenIso: getBrazilTodayIso()
  });
  isMorningBriefingOpen = false;
  renderMorningBriefingCockpit();
  updateBriefingNavBadge();
  showToast('✓ Briefing matinal marcado como revisado pela mesa.');
}

function renderMorningBriefingCockpit() {
  const mount = document.getElementById('morningBriefingMount');
  if (!mount) return;
  if (!isMorningBriefingOpen || isClientSafeMode || currentMainSection !== 'operacao') {
    mount.innerHTML = '';
    return;
  }
  const { unreadLeads, allNewLeads, urgentDeals, topCalls } = computeMorningBriefingData();
  const displayLeads = (unreadLeads.length > 0 ? unreadLeads : allNewLeads).slice(0, 5);

  mount.innerHTML = `
    <div class="briefing-cockpit-card">
      <div class="briefing-cockpit-top">
        <div>
          <div style="font-family:var(--font-mono); font-size:10px; font-weight:800; color:#A5AC82; text-transform:uppercase; letter-spacing:0.08em;">
            ⚡ COCKPIT MATINAL DE ORIGINAÇÃO // RADAR 24H &amp; PRIORIDADES DA MESA (${formatDateBR(getBrazilTodayIso())})
          </div>
          <strong style="font-size:14.5px; color:#FFFFFF;">
            ${unreadLeads.length} Sinais Pré-Mídia Não Lidos &bull; ${urgentDeals.length} Prazos/Watchlist Críticos &bull; Top 5 Ligações do Dia
          </strong>
        </div>
        <div style="display:flex; gap:7px; flex-wrap:wrap;">
          <button type="button" class="header-pill-btn" onclick="selectSubTab('precursor')">Abrir Radar Pré-Mídia →</button>
          <button type="button" class="header-pill-btn" onclick="markMorningBriefingSeen()">✓ Marcar Visto</button>
          <button type="button" class="header-pill-btn" onclick="toggleMorningBriefingCockpit()">✕ Recolher</button>
        </div>
      </div>

      <div class="briefing-3col-grid">
        <div class="briefing-col-box">
          <div class="briefing-col-title">
            <span>1. Radar Pré-Mídia Inédito (CVM / CRA / ITR)</span>
            <span class="status-badge badge-cautelar">${displayLeads.length}</span>
          </div>
          ${displayLeads.map(l => `
            <div class="briefing-item-row" onclick="openCalculatorForCvmLead('${escapeHtml(String(l.id))}')">
              <div style="min-width:0;">
                <strong style="color:var(--vk-forest); display:block; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(l.empresa)}</strong>
                <span style="font-size:10.5px; color:var(--text-muted);">${escapeHtml(l.lead_origin || 'CVM')} &bull; ${escapeHtml(String(l.signal_type || '').slice(0, 32))}</span>
              </div>
              <span class="fit-pill fit-high" style="flex-shrink:0;">Fit ${formatFitBR(l.fit_score || 8.5)}/10</span>
            </div>
          `).join('')}
        </div>

        <div class="briefing-col-box" style="border-top-color:#D97706;">
          <div class="briefing-col-title">
            <span>2. Prazos Fatais (&le;10d) &amp; Watchlist (★)</span>
            <span class="status-badge badge-tier0">${urgentDeals.length}</span>
          </div>
          ${urgentDeals.length > 0 ? urgentDeals.map(({ deal, cm }) => `
            <div class="briefing-item-row" onclick="openDossier(${Number(deal.id)})">
              <div style="min-width:0;">
                <strong style="color:var(--vk-forest); display:block; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${isDealWatchlisted(deal.id) ? '★ ' : ''}${escapeHtml(deal.empresa)}</strong>
                <span style="font-size:10.5px; color:#92400E;">${escapeHtml(cm.data_marco_br || '')} &bull; ${escapeHtml(String(cm.marco_label || cm.tipo_marco || '').slice(0, 30))}</span>
              </div>
              <span style="font-family:var(--font-mono); font-size:10.5px; font-weight:800; color:#991B1B; flex-shrink:0;">${escapeHtml(formatPassivoBR(deal.passivo_mm))}</span>
            </div>
          `).join('') : `<div style="font-size:11.5px; color:var(--text-muted); padding:8px;">Favorite casos com ★ para monitorar alertas diários aqui.</div>`}
        </div>

        <div class="briefing-col-box" style="border-top-color:#065F46;">
          <div class="briefing-col-title">
            <span>3. Top 5 Ligações de Maior Retorno Hoje</span>
            <span class="status-badge badge-upi">TOP 5</span>
          </div>
          ${topCalls.map(({ deal, bestDoor }) => `
            <div class="briefing-item-row" onclick="openDossier(${Number(deal.id)}); setModalTab('abordagem');">
              <div style="min-width:0;">
                <strong style="color:var(--vk-forest); display:block; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(deal.empresa)}</strong>
                <span style="font-size:10.5px; color:#065F46; font-weight:600;">Porta: ${escapeHtml(bestDoor)}</span>
              </div>
              <span style="font-family:var(--font-mono); font-size:10.5px; font-weight:800; color:var(--vk-forest); flex-shrink:0;">${escapeHtml(formatPassivoBR(deal.passivo_mm))}</span>
            </div>
          `).join('')}
        </div>
      </div>
    </div>
  `;
}

// 17.3 Tactical Local Mini-CRM + Portable P2P JSON Sync Between Partners
function getTacticalCrmMap() {
  try {
    const raw = localStorage.getItem(TACTICAL_CRM_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return (parsed && typeof parsed === 'object') ? parsed : {};
  } catch (e) {
    return {};
  }
}

function saveTacticalCrmField(dealKey, field, val, metaObj = {}) {
  const map = getTacticalCrmMap();
  const prev = map[dealKey] || {};
  map[dealKey] = {
    ...prev,
    ...metaObj,
    [field]: String(val || '').trim(),
    updatedAt: new Date().toISOString()
  };
  safeSetUserStorage(TACTICAL_CRM_STORAGE_KEY, map);
  const savedBadge = document.getElementById('tacticalCrmSavedHint');
  if (savedBadge) {
    savedBadge.textContent = '✓ Salvo localmente';
    setTimeout(() => { if (savedBadge) savedBadge.textContent = 'Sync .JSON ativo'; }, 1800);
  }
}

function removeTacticalCrmEntry(key) {
  const map = getTacticalCrmMap();
  delete map[key];
  safeSetUserStorage(TACTICAL_CRM_STORAGE_KEY, map);
  renderSectionContent();
  showToast('Registro removido do Mini-CRM local.');
}

function promptNewTacticalCrmTarget() {
  const emp = typeof window.prompt === 'function' ? window.prompt('Nome da Empresa / Alvo Confidencial para o Mini-CRM:') : '';
  if (!emp || !emp.trim()) return;
  const socio = window.prompt('Sócio Líder responsável:', 'Mesa Valknut') || 'Mesa Valknut';
  const notas = window.prompt('Próximo passo / Porta de entrada:', 'Mapear QSA e agendar call confidencial') || '';
  const key = `custom_${Date.now()}`;
  saveTacticalCrmField(key, 'notas', notas, {
    empresa: emp.trim(),
    estagio: 'Mapeado',
    socio: socio.trim(),
    followup: getBrazilTodayIso()
  });
  renderSectionContent();
  showToast(`Alvo adicionado à Mesa Tática: ${emp.trim()}`);
}

function buildTacticalCrmStripHtml(d) {
  const key = `deal_${d.id}`;
  const rec = getTacticalCrmMap()[key] || {};
  const stages = ['', 'Mapeado', 'Abordado (Frio/Rede)', 'Call Agendada', 'NDA / Data Room', 'Proposta Enviada', 'Mandato Ativo', 'Descartado'];
  const metaJson = `dealId:${Number(d.id)}`;
  return `
    <div class="tactical-crm-strip no-print" data-crm-meta="${metaJson}">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
        <span style="font-family:var(--font-mono); font-size:10px; font-weight:800; color:var(--vk-forest); text-transform:uppercase;">
          📌 MINI-CRM TÁTICO DA MESA (CONFIDENCIAL // OCULTO NO MODO REUNIÃO ALT+P)
        </span>
        <span id="tacticalCrmSavedHint" style="font-family:var(--font-mono); font-size:10px; color:#065F46; font-weight:700;">Sync .JSON ativo</span>
      </div>
      <div class="tactical-crm-grid">
        <div class="tactical-crm-field">
          <label>Estágio da Abordagem</label>
          <select aria-label="Estágio da Abordagem CRM" onchange="saveTacticalCrmField('${key}', 'estagio', this.value, { dealId: ${Number(d.id)}, empresa: '${escapeHtml(d.empresa).replace(/'/g, '')}', setor: '${escapeHtml(d.setor_macro).replace(/'/g, '')}', passivo_mm: ${Number(d.passivo_mm || 0)} })">
            ${stages.map(st => `<option value="${escapeHtml(st)}" ${(rec.estagio || '') === st ? 'selected' : ''}>${st || '— Definir Estágio —'}</option>`).join('')}
          </select>
        </div>
        <div class="tactical-crm-field">
          <label>Sócio Líder</label>
          <input type="text" placeholder="Ex: Sócio 1" value="${escapeHtml(rec.socio || '')}" onchange="saveTacticalCrmField('${key}', 'socio', this.value, { dealId: ${Number(d.id)}, empresa: '${escapeHtml(d.empresa).replace(/'/g, '')}', setor: '${escapeHtml(d.setor_macro).replace(/'/g, '')}', passivo_mm: ${Number(d.passivo_mm || 0)} })">
        </div>
        <div class="tactical-crm-field">
          <label>Data Follow-up</label>
          <input type="date" value="${escapeHtml(rec.followup || '')}" onchange="saveTacticalCrmField('${key}', 'followup', this.value, { dealId: ${Number(d.id)}, empresa: '${escapeHtml(d.empresa).replace(/'/g, '')}', setor: '${escapeHtml(d.setor_macro).replace(/'/g, '')}', passivo_mm: ${Number(d.passivo_mm || 0)} })">
        </div>
        <div class="tactical-crm-field">
          <label>Notas Confidenciais &amp; Interlocutor</label>
          <input type="text" placeholder="Ex: Falar c/ sócio da banca ou AF s/ waiver..." value="${escapeHtml(rec.notas || '')}" onchange="saveTacticalCrmField('${key}', 'notas', this.value, { dealId: ${Number(d.id)}, empresa: '${escapeHtml(d.empresa).replace(/'/g, '')}', setor: '${escapeHtml(d.setor_macro).replace(/'/g, '')}', passivo_mm: ${Number(d.passivo_mm || 0)} })">
        </div>
        <button type="button" class="btn-action" style="padding:5px 9px; font-size:10.5px;" onclick="closeModal(); switchMainSection('operacao', 'mandatos_crm');">Ver Mesa</button>
      </div>
    </div>
  `;
}

function exportTacticalCrmJson() {
  const payload = {
    schema: 'valknut_tactical_desk_v7',
    exported_at: new Date().toISOString(),
    watchlist_ids: [...watchlistDealIds],
    tactical_crm: getTacticalCrmMap(),
    tombstones: getAnonymizedTombstones()
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Valknut_Mesa_Tatica_${getBrazilTodayIso()}.json`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 250);
  showToast('⬇ Arquivo JSON da Mesa Tática + Watchlist exportado!');
}

function importTacticalCrmJsonFile(inputEl) {
  const file = inputEl && inputEl.files && inputEl.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const incoming = JSON.parse(String(reader.result || '{}'));
      if (Array.isArray(incoming.watchlist_ids)) {
        incoming.watchlist_ids.forEach(id => { if (Number(id) > 0) watchlistDealIds.add(Number(id)); });
        saveWatchlistToStorage();
      }
      if (incoming.tactical_crm && typeof incoming.tactical_crm === 'object') {
        const current = getTacticalCrmMap();
        Object.entries(incoming.tactical_crm).forEach(([k, rec]) => {
          if (!rec || typeof rec !== 'object') return;
          if (!current[k] || String(rec.updatedAt || '') >= String(current[k].updatedAt || '')) {
            current[k] = rec;
          }
        });
        safeSetUserStorage(TACTICAL_CRM_STORAGE_KEY, current);
      }
      renderSubTabs();
      renderSectionContent();
      showToast('⬆ Mesa Tática e Watchlist mescladas com sucesso!');
    } catch (err) {
      showToast('Arquivo JSON inválido para mesclagem.');
    }
    inputEl.value = '';
  };
  reader.readAsText(file, 'utf-8');
}

// 17.4 Cross-QSA Contagion Banner & Energy Curtailment Plant Modeling Bridge
function buildDealCrossQsaBannerHtml(d) {
  const c14 = String(d.cnpj || '').replace(/\D/g, '');
  if (c14.length !== 14 || !Array.isArray(liveLeadsData?.qsa_shared_links)) return '';
  const hits = liveLeadsData.qsa_shared_links.filter(lk => Array.isArray(lk.empresas) && lk.empresas.some(e => e.cnpj_digits === c14));
  if (hits.length === 0) return '';
  return `
    <div class="cross-qsa-panel">
      <div style="font-family:var(--font-mono); font-size:10px; font-weight:800; color:#92400E; text-transform:uppercase; margin-bottom:4px;">
        🔗 ALERTA DE CONTÁGIO SOCIETÁRIO CROSS-QSA (${hits.length} ${hits.length === 1 ? 'CONEXÃO' : 'CONEXÕES'} NA BASE)
      </div>
      <div style="font-size:12px; color:#78350F; line-height:1.45;">
        ${hits.slice(0, 3).map(lk => {
          const peers = lk.empresas.filter(e => e.cnpj_digits !== c14).map(e =>
            e.deal_id ? `<a href="javascript:void(0)" onclick="openDossier(${Number(e.deal_id)})" style="color:#063630; font-weight:800; text-decoration:underline;">${escapeHtml(e.empresa)}</a>` : `<strong>${escapeHtml(e.empresa)}</strong> (${escapeHtml(e.status || 'Pré-Mídia CVM')})`
          ).join(', ');
          return `<div>&bull; Sócio/Admin <strong>${escapeHtml(lk.socio)}</strong> também integra o QSA de: ${peers}</div>`;
        }).join('')}
      </div>
    </div>
  `;
}

function openCalculatorForCurtailmentPlant(idx) {
  const allPlants = Array.isArray(liveEnergyData?.top_curtailment_plants) ? liveEnergyData.top_curtailment_plants : [];
  const filteredPlants = allPlants.filter(p => {
    if (selectedSinSubmarket && selectedSinSubmarket !== 'SIN' && String(p.submercado || '').toUpperCase() !== selectedSinSubmarket) return false;
    if (curtailmentPlantFonteFilter !== 'all' && String(p.fonte || '').toLowerCase() !== curtailmentPlantFonteFilter.toLowerCase()) return false;
    return true;
  });
  const p = filteredPlants[idx] || allPlants[idx];
  if (!p) return;
  const estDebt = Number(p.debenture_vol_mm || 0) > 0
    ? Math.round(Number(p.debenture_vol_mm))
    : Math.max(120, Math.round(Number(p.potencia_mw || 150) * 3.2));
  const todayIso = getBrazilTodayIso();

  selectedTier0CalcTarget = {
    id: 'tier0',
    empresa: p.debenture_emissor || `${p.usina} (${p.operador_ons || 'SPE'})`,
    cnpj: p.debenture_cnpj || `CEG ${p.ceg || 'ONS'}`,
    setor_macro: 'Energia & Infraestrutura',
    uf: p.uf || 'NE',
    cidade: `Submercado ${p.submercado || 'NE'}`,
    tribunal: 'ONS S3 Constrained-Off + CVM Debêntures Lei 12.431',
    processo: p.ceg || 'Project Finance Renovável',
    fase: `Curtailment ${Number(p.curt_pct || 0).toFixed(1)}% (30d) — Pressão de ICSD`,
    tier: 'Tier 0 (Energia)',
    score: 9.1,
    fit_score: 9.1,
    tipo_processo: 'Tier 0',
    subtipo_processo: `Curtailment ${p.dominant_reason || 'REL'} (${Number(p.curt_pct || 0).toFixed(0)}%)`,
    passivo_mm: estDebt,
    data_evento: todayIso,
    data_adicao: todayIso,
    credores: p.debenture_vol_mm ? `Debenturistas Lei 12.431 (R$ ${formatNumberBR(p.debenture_vol_mm)} MM), BNDES/BNB` : 'BNDES, BNB e Bancos de Project Finance',
    perfil_passivo: `Project Finance (${p.potencia_mw || 'N/D'} MW) com perda estimada de R$ ${Number(p.est_rev_loss_mm || 0).toFixed(2)}M/mês por constrained-off ONS.`,
    agentes_fiduciarios: p.agente_fiduciario || 'Pentágono / Vórtx / Oliveira Trust',
    securitizadoras: 'Debêntures de Infraestrutura (Lei 12.431)',
    advocacia: 'Mandato Preventivo de Waiver / Reperfilamento',
    aj: 'Não aplicável (Fase Extrajudicial)',
    proximas_acoes: 'Modelar erosão de ICSD por curtailment, negociar waiver preventivo de covenant e liberação de Conta Reserva (DSRA).',
    tese: `(1) Contexto e Causa da Crise: Restrição operativa ONS (${p.dominant_reason || 'REL'}) cortando ${Number(p.curt_pct || 0).toFixed(1)}% da geração de ${p.usina} (${p.operador_ons || 'SPE'}). (2) Gargalo Imediato: Perda recorrente de receita comprando exposição no MCP e comprimindo o ICSD abaixo de 1,20x. (3) Tese de Mandato: Waiver preventivo, uso de DSRA, reprofiling de amortização das debêntures Lei 12.431 ou M&A do ativo.`,
    descricao_empresa: `Complexo ${p.fonte || 'Renovável'} ${p.usina} (${p.uf}) operado por ${p.operador_ons || 'SPE'}, com ${p.potencia_mw || 'N/D'} MW monitorados pelo ONS.`,
    model_params: {
      haircut_estimado_pct: 32,
      ev_estimado_mm: Math.round(estDebt * 0.85),
      liquidez_forcada_desconto_pct: 30,
      split_classes: { extraconcursal_pct: 35, fiscal_pct: 5, classe_i_pct: 2, classe_ii_pct: 48, classe_iii_pct: 9, classe_iv_pct: 1 }
    }
  };
  calibrateAdvisoryDefaultsForDeal(selectedTier0CalcTarget);
  modelCustomPassivo = estDebt;
  modelHaircutPct = 32;
  switchMainSection('precificacao', 'sim_icsd_pgfn');
  showToast(`Complexo ${p.usina} (R$ ${formatNumberBR(estDebt)}M) carregado no Simulador de ICSD!`);
}

// 17.5 Simulator 1: 13-Week Cash Runway, Fiduciary Traps (Art. 49 §3º) & DIP Sizing
function computeCash13WeekSeries() {
  const c0 = Math.max(0, Number(sim13wState.caixaInicialMM || 35));
  const opIn = Number(sim13wState.geracaoOperSemMM || 6);
  const debtOut = Math.max(0, Number(sim13wState.servicoDividaSemMM || 9));
  const trapPct = Math.min(90, Math.max(0, Number(sim13wState.travaRecebiveisPct || 35))) / 100.0;
  const wkStandstill = Math.min(13, Math.max(1, Math.round(Number(sim13wState.semanaStandstill || 3))));
  const dipMM = Math.max(0, Number(sim13wState.dipChequeMM || 60));
  const wkDip = Math.min(13, Math.max(1, Math.round(Number(sim13wState.semanaDip || 5))));
  const colatMM = Math.max(1, Number(sim13wState.valorColateralDipMM || 120));

  const labels = [];
  const curveInertial = [];
  const curveStandstill = [];
  const curvePostDip = [];

  let balInert = c0;
  let balStand = c0;
  let balDip = c0;
  let ruptureWeek = null;
  let minInertialCash = c0;

  for (let w = 1; w <= 13; w++) {
    labels.push(`S${w}`);
    const trappedCash = Math.max(0, opIn) * trapPct;
    const netInert = (opIn - trappedCash) - debtOut;
    balInert = Number((balInert + netInert).toFixed(2));
    if (balInert < 0 && ruptureWeek === null) ruptureWeek = w;
    if (balInert < minInertialCash) minInertialCash = balInert;

    const standActive = w >= wkStandstill;
    const netStand = standActive
      ? (opIn - trappedCash * 0.25) - (debtOut * 0.15)
      : netInert;
    balStand = Number((balStand + netStand).toFixed(2));

    const dipInflow = (w === wkDip) ? dipMM : 0;
    balDip = Number((balDip + netStand + dipInflow).toFixed(2));

    curveInertial.push(balInert);
    curveStandstill.push(balStand);
    curvePostDip.push(balDip);
  }

  const minDipRequiredMM = Math.max(15, Math.ceil(Math.abs(Math.min(0, minInertialCash)) + (debtOut * 2.5)));
  const ltvDipPct = (dipMM / colatMM) * 100.0;
  return { labels, curveInertial, curveStandstill, curvePostDip, ruptureWeek, minDipRequiredMM, ltvDipPct };
}

function updateSim13wField(field, rawVal) {
  const num = parseNonDestructiveDecimal(rawVal);
  if (num === null || isNaN(num)) return;
  sim13wState[field] = num;
  const pane = document.getElementById('sim13wRightPane');
  if (pane) {
    const res = computeCash13WeekSeries();
    pane.innerHTML = buildCash13WeekRightHtml(res);
    drawCash13WeekChart(res);
  }
}

function buildCash13WeekRightHtml(res) {
  const finalInert = res.curveInertial[12];
  const finalDip = res.curvePostDip[12];
  return `
    <div class="calc-results-strip">
      <div class="calc-res-card">
        <div class="calc-res-label result-kpi-label">Semana de Ruptura (Cash Cliff)</div>
        <div class="calc-res-val" style="color:${res.ruptureWeek ? '#991B1B' : '#065F46'};">${res.ruptureWeek ? `Semana ${res.ruptureWeek}` : 'Sem Ruptura'}</div>
        <div class="calc-res-sub">Caixa S13 Inercial: R$ ${finalInert.toFixed(1).replace('.', ',')} MM</div>
      </div>
      <div class="calc-res-card">
        <div class="calc-res-label result-kpi-label">Cheque Mínimo Recomendado (DIP)</div>
        <div class="calc-res-val" style="color:var(--vk-teal);">R$ ${formatNumberBR(res.minDipRequiredMM)} MM</div>
        <div class="calc-res-sub">Cobre vale de caixa + colchão operacional</div>
      </div>
      <div class="calc-res-card">
        <div class="calc-res-label result-kpi-label">LTV da Garantia DIP (Art. 69-A)</div>
        <div class="calc-res-val" style="color:${res.ltvDipPct <= 60 ? '#065F46' : '#B45309'};">${res.ltvDipPct.toFixed(1).replace('.', ',')}%</div>
        <div class="calc-res-sub">${res.ltvDipPct <= 60 ? 'Atrativo p/ Fundos Special Sits (≤60%)' : 'Exige reforço de alienação fiduciária'}</div>
      </div>
      <div class="calc-res-card">
        <div class="calc-res-label result-kpi-label">Caixa S13 Pós-Standstill + DIP</div>
        <div class="calc-res-val" style="color:#065F46;">R$ ${finalDip.toFixed(1).replace('.', ',')} MM</div>
        <div class="calc-res-sub">Ponte de liquidez estabilizada p/ AGC</div>
      </div>
    </div>

    <div class="chart-panel">
      <div class="chart-panel-header">
        <div>
          <h3>Curva de Liquidez 13 Semanas (R$ MM) — Impacto de Travas Fiduciárias &amp; DIP Financing</h3>
          <p>Comparativo ao vivo: Queima Inercial c/ Retenção Art. 49 §3º vs. Standstill/Cautelar Art. 20-B vs. Injeção de Dinheiro Novo</p>
        </div>
        <button type="button" class="btn-solid" style="padding:5px 11px; font-size:11px;" onclick="modelDipTargetMM=${Math.round(sim13wState.dipChequeMM)}; modelDipFeePct=modelDipFeePct||2.5; selectSubTab('calc_haircut'); showToast('Cheque DIP enviado para as Tranches de Honorários!');">
          ⚡ Enviar DIP (R$ ${formatNumberBR(sim13wState.dipChequeMM)}M) p/ Proposta
        </button>
      </div>
      <div class="chart-canvas-box" style="height:310px;"><canvas id="chartCash13Weeks"></canvas></div>
    </div>
  `;
}

function drawCash13WeekChart(res) {
  if (typeof Chart === 'undefined') return;
  const ctx = document.getElementById('chartCash13Weeks');
  if (!ctx) return;
  createManagedChart(ctx, {
    type: 'line',
    data: {
      labels: res.labels,
      datasets: [
        { label: '1. Cenário Inercial (c/ Travas Bancárias)', data: res.curveInertial, borderColor: '#991B1B', backgroundColor: 'rgba(153,27,27,0.08)', borderWidth: 2.5, borderDash: [5, 4], tension: 0.25, fill: true },
        { label: '2. Com Standstill / Cautelar Art. 20-B', data: res.curveStandstill, borderColor: '#D97706', backgroundColor: 'transparent', borderWidth: 2.4, tension: 0.25 },
        { label: '3. Pós-Standstill + DIP Superprioritário (Art. 69-A)', data: res.curvePostDip, borderColor: '#065F46', backgroundColor: 'rgba(6,95,70,0.10)', borderWidth: 3, tension: 0.25, fill: true }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      scales: {
        y: { grid: { color: '#E2E8F0' }, ticks: { font: { family: 'JetBrains Mono', size: 10 }, callback: v => `R$ ${v}M` } }
      }
    }
  });
}

function renderCash13WeekSubmodule(d, selectorBar, container) {
  const res = computeCash13WeekSeries();
  container.innerHTML = selectorBar + `
    <div class="calc-layout-grid">
      <div class="calc-controls-panel">
        <div style="font-family:var(--font-mono); font-size:11px; font-weight:800; color:var(--vk-header-start); text-transform:uppercase; margin-bottom:12px;">
          Premissas Semanais de Liquidez &amp; Travas (R$ MM)
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
          <div class="calc-field-group">
            <div class="calc-field-label"><span>Caixa Inicial D+0</span></div>
            <input type="text" class="calc-num-input" value="${sim13wState.caixaInicialMM}" oninput="updateSim13wField('caixaInicialMM', this.value)">
          </div>
          <div class="calc-field-group">
            <div class="calc-field-label"><span>Geração Oper./Sem.</span></div>
            <input type="text" class="calc-num-input" value="${sim13wState.geracaoOperSemMM}" oninput="updateSim13wField('geracaoOperSemMM', this.value)">
          </div>
          <div class="calc-field-group">
            <div class="calc-field-label"><span>Serviço Dívida/Sem.</span></div>
            <input type="text" class="calc-num-input" value="${sim13wState.servicoDividaSemMM}" oninput="updateSim13wField('servicoDividaSemMM', this.value)">
          </div>
          <div class="calc-field-group">
            <div class="calc-field-label"><span>Retenção Travas (%)</span></div>
            <input type="text" class="calc-num-input" value="${sim13wState.travaRecebiveisPct}" oninput="updateSim13wField('travaRecebiveisPct', this.value)">
          </div>
          <div class="calc-field-group">
            <div class="calc-field-label"><span>Semana Standstill</span></div>
            <input type="number" min="1" max="13" class="calc-num-input" value="${sim13wState.semanaStandstill}" oninput="updateSim13wField('semanaStandstill', this.value)">
          </div>
          <div class="calc-field-group">
            <div class="calc-field-label"><span>Semana Desemb. DIP</span></div>
            <input type="number" min="1" max="13" class="calc-num-input" value="${sim13wState.semanaDip}" oninput="updateSim13wField('semanaDip', this.value)">
          </div>
          <div class="calc-field-group">
            <div class="calc-field-label"><span>Cheque DIP (R$ MM)</span></div>
            <input type="text" class="calc-num-input" value="${sim13wState.dipChequeMM}" oninput="updateSim13wField('dipChequeMM', this.value)">
          </div>
          <div class="calc-field-group">
            <div class="calc-field-label"><span>Colateral DIP (R$ MM)</span></div>
            <input type="text" class="calc-num-input" value="${sim13wState.valorColateralDipMM}" oninput="updateSim13wField('valorColateralDipMM', this.value)">
          </div>
        </div>
      </div>
      <div id="sim13wRightPane">${buildCash13WeekRightHtml(res)}</div>
    </div>
  `;
  scheduleChartInit(() => drawCash13WeekChart(res), 20);
}

// 17.6 Simulator 2: Debt Capacity (ICSD / Sustainable Debt) & PGFN Tax Transaction (Lei 13.988/20)
function computeIcsdPgfnMetrics(d) {
  const passivoTotal = Math.max(1, Number(modelCustomPassivo || d?.passivo_mm || 200));
  const fiscalPct = Number(d?.model_params?.split_classes?.fiscal_pct ?? 10);
  const passivoFiscalMM = Math.max(0, passivoTotal * (fiscalPct / 100.0));
  const passivoFinanceiroMM = Math.max(1, passivoTotal - passivoFiscalMM);

  const ebitda = Math.max(0, Number(simIcsdState.ebitdaNormMM || 100));
  const capex = Math.max(0, Number(simIcsdState.capexManutMM || 25));
  const irPct = Math.min(40, Math.max(0, Number(simIcsdState.aliquotaIrPct || 24))) / 100.0;
  const fcfDisp = Math.max(0, (ebitda - capex) * (1 - irPct));

  const icsdTarget = Math.max(1.0, Number(simIcsdState.icsdAlvo || 1.3));
  const maxDebtServiceYear = fcfDisp / icsdTarget;
  const r = Math.max(0.04, Number(simIcsdState.custoPosPlanoPct || 12.5) / 100.0);
  const n = Math.max(1, Number(simIcsdState.prazoAmortAnos || 8));
  const annuityFactor = (1 - Math.pow(1 + r, -n)) / r;
  const dividaSustentavelMM = maxDebtServiceYear * annuityFactor;

  const haircutNecessarioPct = Math.min(92, Math.max(0, Math.round((1 - (dividaSustentavelMM / passivoFinanceiroMM)) * 100)));
  const pgfnDiscPct = Math.min(65, Math.max(0, Number(simIcsdState.descontoPgfnPct || 58)));
  const economiaPgfnMM = passivoFiscalMM * (pgfnDiscPct / 100.0);
  const saldoPgfnParceladoMM = Math.max(0, passivoFiscalMM - economiaPgfnMM);
  const parcelaMensalPgfnMil = (saldoPgfnParceladoMM * 1000.0) / Math.max(12, Number(simIcsdState.prazoPgfnMeses || 120));

  return {
    passivoTotal, passivoFiscalMM, passivoFinanceiroMM, fcfDisp, maxDebtServiceYear,
    dividaSustentavelMM, haircutNecessarioPct, pgfnDiscPct, economiaPgfnMM, saldoPgfnParceladoMM, parcelaMensalPgfnMil
  };
}

function updateSimIcsdField(field, rawVal) {
  const num = parseNonDestructiveDecimal(rawVal);
  if (num === null || isNaN(num)) return;
  simIcsdState[field] = num;
  const d = getActiveModelingDeal();
  const pane = document.getElementById('simIcsdRightPane');
  if (pane && d) pane.innerHTML = buildIcsdPgfnRightHtml(d, computeIcsdPgfnMetrics(d));
}

function applySustainableHaircutToProposal(haircutVal) {
  modelHaircutPct = Math.min(95, Math.max(5, Number(haircutVal || 50)));
  switchMainSection('precificacao', 'pitch_pptx');
  showToast(`Haircut Técnico Sustentável (${modelHaircutPct}%) aplicado na Proposta Comercial (.pptx)!`);
}

function buildIcsdPgfnRightHtml(d, mt) {
  return `
    <div class="calc-results-strip">
      <div class="calc-res-card">
        <div class="calc-res-label result-kpi-label">Geração Livre p/ Dívida (FCADS)</div>
        <div class="calc-res-val">R$ ${mt.fcfDisp.toFixed(1).replace('.', ',')}M/ano</div>
        <div class="calc-res-sub">Serviço Máx. (ICSD ${simIcsdState.icsdAlvo}x): R$ ${mt.maxDebtServiceYear.toFixed(1).replace('.', ',')}M/ano</div>
      </div>
      <div class="calc-res-card">
        <div class="calc-res-label result-kpi-label">Dívida Financeira Sustentável</div>
        <div class="calc-res-val" style="color:#065F46;">R$ ${mt.dividaSustentavelMM.toFixed(1).replace('.', ',')} MM</div>
        <div class="calc-res-sub">Contra Dívida Fin. Atual de R$ ${mt.passivoFinanceiroMM.toFixed(1).replace('.', ',')} MM</div>
      </div>
      <div class="calc-res-card">
        <div class="calc-res-label result-kpi-label">Haircut Técnico Necessário</div>
        <div class="calc-res-val" style="color:#991B1B;">${mt.haircutNecessarioPct}%</div>
        <div class="calc-res-sub">Equilibra estrutura em ${simIcsdState.prazoAmortAnos} anos a ${simIcsdState.custoPosPlanoPct}% a.a.</div>
      </div>
      <div class="calc-res-card">
        <div class="calc-res-label result-kpi-label">Ganho Transação PGFN (Lei 13.988)</div>
        <div class="calc-res-val" style="color:var(--vk-teal);">R$ ${mt.economiaPgfnMM.toFixed(1).replace('.', ',')} MM</div>
        <div class="calc-res-sub">Saldo em ${simIcsdState.prazoPgfnMeses}x de R$ ${Math.round(mt.parcelaMensalPgfnMil)}k/mês</div>
      </div>
    </div>

    <div class="chart-panel">
      <div class="chart-panel-header">
        <div>
          <h3>Laudo Executivo de Capacidade de Pagamento &amp; Regularização Fiscal</h3>
          <p>Fundamentação matemática (Art. 53, II da Lei 11.101/05) para sustentar deságio e carência perante bancos e debenturistas</p>
        </div>
        <button type="button" class="btn-solid" style="padding:6px 12px; font-size:11.5px;" onclick="applySustainableHaircutToProposal(${mt.haircutNecessarioPct})">
          📊 Usar Haircut Técnico (${mt.haircutNecessarioPct}%) no Pitch .PPTX
        </button>
      </div>
      <div class="table-wrap">
        <table class="clean-table">
          <thead>
            <tr><th>Bloco do Passivo</th><th style="text-align:right;">Saldo Atual</th><th style="text-align:right;">Alívio / Deságio</th><th style="text-align:right;">Saldo Pós-Reestruturação</th><th>Instrumento Jurídico-Financeiro</th></tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>Passivo Financeiro &amp; Fornecedores</strong></td>
              <td style="text-align:right; font-family:var(--font-mono);">R$ ${mt.passivoFinanceiroMM.toFixed(1).replace('.', ',')} MM</td>
              <td style="text-align:right; font-family:var(--font-mono); color:#065F46;">${mt.haircutNecessarioPct}%</td>
              <td style="text-align:right; font-family:var(--font-mono); font-weight:800;">R$ ${mt.dividaSustentavelMM.toFixed(1).replace('.', ',')} MM</td>
              <td>Plano RJ / PRE alinhado a ICSD &ge; ${simIcsdState.icsdAlvo}x</td>
            </tr>
            <tr>
              <td><strong>Passivo Tributário / PGFN Estimado</strong></td>
              <td style="text-align:right; font-family:var(--font-mono);">R$ ${mt.passivoFiscalMM.toFixed(1).replace('.', ',')} MM</td>
              <td style="text-align:right; font-family:var(--font-mono); color:#065F46;">${mt.pgfnDiscPct}% (Multa/Juros)</td>
              <td style="text-align:right; font-family:var(--font-mono); font-weight:800;">R$ ${mt.saldoPgfnParceladoMM.toFixed(1).replace('.', ',')} MM</td>
              <td>Transação Individual PGFN (Lei 13.988/20 — até 120m + CND Art. 57)</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderIcsdPgfnSubmodule(d, selectorBar, container) {
  const mt = computeIcsdPgfnMetrics(d);
  container.innerHTML = selectorBar + `
    <div class="calc-layout-grid">
      <div class="calc-controls-panel">
        <div style="font-family:var(--font-mono); font-size:11px; font-weight:800; color:var(--vk-header-start); text-transform:uppercase; margin-bottom:12px;">
          Premissas de Geração de Caixa (ICSD) &amp; PGFN
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
          <div class="calc-field-group"><div class="calc-field-label"><span>EBITDA Norm. (R$M)</span></div><input type="text" class="calc-num-input" value="${simIcsdState.ebitdaNormMM}" oninput="updateSimIcsdField('ebitdaNormMM', this.value)"></div>
          <div class="calc-field-group"><div class="calc-field-label"><span>Capex Manut. (R$M)</span></div><input type="text" class="calc-num-input" value="${simIcsdState.capexManutMM}" oninput="updateSimIcsdField('capexManutMM', this.value)"></div>
          <div class="calc-field-group"><div class="calc-field-label"><span>IR/CSLL Efetivo (%)</span></div><input type="text" class="calc-num-input" value="${simIcsdState.aliquotaIrPct}" oninput="updateSimIcsdField('aliquotaIrPct', this.value)"></div>
          <div class="calc-field-group"><div class="calc-field-label"><span>ICSD Mínimo Alvo (x)</span></div><input type="text" class="calc-num-input" value="${simIcsdState.icsdAlvo}" oninput="updateSimIcsdField('icsdAlvo', this.value)"></div>
          <div class="calc-field-group"><div class="calc-field-label"><span>Custo Pós-Plano (%)</span></div><input type="text" class="calc-num-input" value="${simIcsdState.custoPosPlanoPct}" oninput="updateSimIcsdField('custoPosPlanoPct', this.value)"></div>
          <div class="calc-field-group"><div class="calc-field-label"><span>Prazo Amort. (Anos)</span></div><input type="text" class="calc-num-input" value="${simIcsdState.prazoAmortAnos}" oninput="updateSimIcsdField('prazoAmortAnos', this.value)"></div>
          <div class="calc-field-group"><div class="calc-field-label"><span>Desconto PGFN (%)</span></div><input type="text" class="calc-num-input" value="${simIcsdState.descontoPgfnPct}" oninput="updateSimIcsdField('descontoPgfnPct', this.value)"></div>
          <div class="calc-field-group"><div class="calc-field-label"><span>Prazo PGFN (Meses)</span></div><input type="text" class="calc-num-input" value="${simIcsdState.prazoPgfnMeses}" oninput="updateSimIcsdField('prazoPgfnMeses', this.value)"></div>
        </div>
      </div>
      <div id="simIcsdRightPane">${buildIcsdPgfnRightHtml(d, mt)}</div>
    </div>
  `;
}

// 17.7 Formal Mandate Letter / Term Sheet Generator (A4 PDF Ready)
function renderMandateLetterSubmodule(d, selectorBar, container) {
  const m = computeAdvisoryFeeMetrics();
  const qsaRec = getQsaForCnpj(d.cnpj);
  const signatoryName = (qsaRec && Array.isArray(qsaRec.qsa) && qsaRec.qsa[0]?.nome) ? qsaRec.qsa[0].nome : 'Diretoria Executiva / Representante Legal';
  const advComplementar = (!isGenericPlaceholderPlayer(d.advocacia) && d.advocacia) ? d.advocacia : 'assessoria jurídica constituída pela Companhia';
  const refCode = `VK-${getBrazilTodayIso().replace(/-/g, '')}-${String(d.id || 'T0').padStart(3, '0')}`;

  container.innerHTML = selectorBar + `
    <div class="mandate-letter-layout">
      <div class="calc-controls-panel mandate-controls-col">
        <div style="font-family:var(--font-mono); font-size:11px; font-weight:800; color:var(--vk-header-start); text-transform:uppercase; margin-bottom:10px;">
          Controles da Carta-Proposta (Term Sheet A4)
        </div>
        <p style="font-size:11.5px; color:var(--text-secondary); line-height:1.45; margin-bottom:12px;">
          Minuta atualizada com os parâmetros de Retainer, Success Fee/Ratchet, Offset e Tranches configurados na Calculadora.
        </p>
        <div class="calc-field-group">
          <div class="calc-field-label"><span>Modalidade do Mandato</span></div>
          <input type="text" class="calc-num-input" value="${escapeHtml(pitchMandateType)}" onchange="pitchMandateType=this.value; renderSectionContent();">
        </div>
        <div class="calc-field-group">
          <div class="calc-field-label"><span>A/C Destinatário / Signatário</span></div>
          <input type="text" class="calc-num-input" value="${escapeHtml(signatoryName)}" onchange="pitchTargetRecipient=this.value; renderSectionContent();">
        </div>
        <div style="display:flex; flex-direction:column; gap:8px; margin-top:12px;">
          <button type="button" class="btn-solid" style="width:100%; justify-content:center; padding:10px;" onclick="printMandateLetterA4()">
            🖨️ Exportar Carta-Proposta em PDF (A4 Limpo)
          </button>
          <button type="button" class="btn-action" style="width:100%; justify-content:center; padding:9px;" onclick="copyMandateLetterText()">
            📋 Copiar Texto p/ Word / Google Docs
          </button>
          <button type="button" class="btn-action" style="width:100%; justify-content:center; padding:8px;" onclick="selectSubTab('calc_haircut')">
            ← Ajustar Taxas na Calculadora
          </button>
        </div>
      </div>

      <div class="mandate-a4-sheet" id="mandateLetterSheet">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; border-bottom:2px solid #063630; padding-bottom:14px; margin-bottom:18px;">
          <div>
            <div style="font-size:20px; font-weight:800; letter-spacing:0.16em; color:#063630;">VALKNUT</div>
            <div style="font-family:var(--font-mono); font-size:9.5px; font-weight:700; letter-spacing:0.20em; color:#64748B;">SPECIAL SITUATIONS // FINANCIAL ADVISORY &amp; TURNAROUND</div>
          </div>
          <div style="text-align:right; font-family:var(--font-mono); font-size:10.5px; color:#475569;">
            <div><strong>REF.: ${escapeHtml(refCode)}</strong></div>
            <div>Data: ${formatDateBR(getBrazilTodayIso())}</div>
            <div style="color:#991B1B; font-weight:700;">CONFIDENCIAL &bull; SUJEITO A NDA</div>
          </div>
        </div>

        <div style="margin-bottom:14px;">
          <strong>À ${escapeHtml(d.empresa)}</strong><br>
          <span style="font-size:11.5px; color:#475569;">CNPJ: ${escapeHtml(d.cnpj)} &bull; Sede: ${escapeHtml(d.cidade)}/${escapeHtml(d.uf)}</span><br>
          <span>A/C: <strong>${escapeHtml(pitchTargetRecipient || signatoryName)}</strong></span>
        </div>

        <p style="margin-bottom:10px;">
          <strong>Ref.: Proposta de Prestação de Serviços de Assessoria Econômico-Financeira Estratégica (${escapeHtml(pitchMandateType)})</strong>
        </p>

        <p style="margin-bottom:10px;">
          Prezados Senhores, a <strong>Valknut Special Situations</strong> ("Assessora") submete à apreciação de V.Sas. a presente Carta-Proposta ("Term Sheet") para atuação como assessora econômico-financeira exclusiva no contexto do equacionamento de passivos e preservação de liquidez da Companhia (passivo referencial mapeado de <strong>R$ ${formatNumberBR(m.passivoMM)} milhões</strong>).
        </p>

        <h4>1. Escopo Técnico em 3 Fases &amp; Não-Sobreposição Jurídica</h4>
        <p>
          <strong>(i) Fase I — Estabilização &amp; Caixa (Semanas 1–3):</strong> implantação do fluxo de caixa de 13 semanas, diagnóstico de retenções em travas fiduciárias e suporte técnico a medidas de <em>standstill</em>.<br>
          <strong>(ii) Fase II — Modelagem, Capacidade ICSD &amp; Liquidez (Semanas 4–10):</strong> elaboração da modelagem econômico-financeira de longo prazo, estruturação competitiva de <em>New Money / DIP Financing</em> e/ou alienação de ativos <em>non-core</em> / UPIs.<br>
          <strong>(iii) Fase III — Negociação &amp; Fechamento (Até Mês ${m.mesesMandato}):</strong> condução das tratativas financeiras perante instituições bancárias, agentes fiduciários e investidores até a aprovação/homologação.<br>
          <em>Parágrafo Único:</em> Os serviços têm natureza estritamente econômico-financeira e negocial, atuando em total sinergia e sem qualquer sobreposição às atribuições privativas de advocacia conduzidas por <strong>${escapeHtml(advComplementar)}</strong>.
        </p>

        <h4>2. Estrutura de Remuneração e Alinhamento de Incentivos</h4>
        <table class="clean-table" style="margin:8px 0 10px; font-size:11.5px;">
          <thead>
            <tr><th>Rubrica</th><th>Condição Comercial</th><th style="text-align:right;">Estimativa</th></tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>2.1. Retainer Fixo Mensal</strong></td>
              <td>R$ ${m.retainerMensalMil} mil/mês pelo prazo estimado de ${m.mesesMandato} meses${m.signingFeeMil > 0 ? ` (+ R$ ${m.signingFeeMil} mil na assinatura)` : ''}</td>
              <td style="text-align:right; font-family:var(--font-mono); font-weight:700;">R$ ${m.retainerTotalMM.toFixed(2).replace('.', ',')} MM</td>
            </tr>
            <tr>
              <td><strong>2.2. Taxa de Êxito (Success Fee)</strong></td>
              <td>${modelUseRatchet ? `Escalonada (Ratchet ${modelRatchetT1Pct}% / ${modelRatchetT2Pct}% / ${modelRatchetT3Pct}%)` : `${m.successFeePct.toFixed(2).replace('.', ',')}%`} sobre ${escapeHtml(m.baseLabel)} (${m.milestoneStandstillPct}% no Standstill/Protocolo e ${100 - m.milestoneStandstillPct}% na Homologação)</td>
              <td style="text-align:right; font-family:var(--font-mono); font-weight:700;">R$ ${m.successBrutoMM.toFixed(2).replace('.', ',')} MM</td>
            </tr>
            <tr>
              <td><strong>2.3. Cláusula de Abatimento (Offset)</strong></td>
              <td>Dedução de ${m.offsetPct}% dos Retainers efetivamente pagos contra a Taxa de Êxito devida</td>
              <td style="text-align:right; font-family:var(--font-mono); color:#991B1B;">&minus; R$ ${m.offsetDeduzidoMM.toFixed(2).replace('.', ',')} MM</td>
            </tr>
            ${m.tranchesExtrasMM > 0 ? `
              <tr>
                <td><strong>2.4. Fee de Captação DIP / Alienação UPI</strong></td>
                <td>${modelDipFeePct > 0 ? `${modelDipFeePct}% s/ DIP desembolsado ` : ''}${modelUpiFeePct > 0 ? `• ${modelUpiFeePct}% s/ UPI alienada` : ''}</td>
                <td style="text-align:right; font-family:var(--font-mono); font-weight:700;">R$ ${m.tranchesExtrasMM.toFixed(2).replace('.', ',')} MM</td>
              </tr>
            ` : ''}
            <tr style="background:#F4F6F0;">
              <td><strong>Remuneração Total Líquida Estimada</strong></td>
              <td>Equivalente a ${m.takeRatePassivoPct.toFixed(2).replace('.', ',')}% do passivo (Múltiplo de geração de valor ao cliente: <strong>${m.roiClienteEconomia.toFixed(1).replace('.', ',')}x</strong>)</td>
              <td style="text-align:right; font-family:var(--font-mono); font-weight:800; color:#063630;">R$ ${m.totalHonorariosMM.toFixed(2).replace('.', ',')} MM</td>
            </tr>
          </tbody>
        </table>

        <h4>3. Governança Contratual, Extraconcursalidade, Sigilo &amp; Tail Period</h4>
        <p style="font-size:11.5px;">
          <strong>3.1. Natureza Essencial e Extraconcursal:</strong> Em caso de procedimento regido pela Lei nº 11.101/2005, as partes reconhecem a essencialidade dos serviços prestados pós-pedido nos termos dos Arts. 67 e 84.<br>
          <strong>3.2. Período de Proteção (Tail Period):</strong> A Taxa de Êxito permanecerá devida caso a transação ou repactuação com credores/investidores abordados conclua-se em até <strong>18 (dezoito) meses</strong> após o término formal do mandato.<br>
          <strong>3.3. Sigilo &amp; Validade:</strong> Esta proposta é estritamente confidencial, válida por 15 (quinze) dias corridos.
        </p>

        <div class="mandate-sig-grid">
          <div class="mandate-sig-line">
            <strong>VALKNUT — SPECIAL SITUATIONS</strong><br>
            Sócio-Diretor // Mesa de Reestruturação
          </div>
          <div class="mandate-sig-line">
            <strong>DE ACORDO: ${escapeHtml(d.empresa)}</strong><br>
            Nome / Cargo: ___________________________
          </div>
        </div>
      </div>
    </div>
  `;
}

function printMandateLetterA4() {
  document.body.classList.add('mandate-print-mode');
  setTimeout(() => {
    window.print();
    setTimeout(() => document.body.classList.remove('mandate-print-mode'), 350);
  }, 60);
}

function copyMandateLetterText() {
  const el = document.getElementById('mandateLetterSheet');
  if (!el) return;
  const txt = el.innerText || el.textContent || '';
  try {
    navigator.clipboard.writeText(txt).then(() => showToast('📋 Minuta completa da Carta-Proposta copiada para a área de transferência!'));
  } catch (e) {
    showToast('Minuta selecionada.');
  }
}

// 17.8 Live 16:9 Pitch Stage & Editable Anonymized Tombstones
function getAnonymizedTombstones() {
  try {
    const raw = localStorage.getItem(TOMBSTONES_STORAGE_KEY);
    if (!raw) return DEFAULT_ANONYMIZED_TOMBSTONES;
    const arr = JSON.parse(raw);
    return (Array.isArray(arr) && arr.length >= 4) ? arr : DEFAULT_ANONYMIZED_TOMBSTONES;
  } catch (e) {
    return DEFAULT_ANONYMIZED_TOMBSTONES;
  }
}

function promptEditAnonymizedTombstones() {
  const cur = getAnonymizedTombstones();
  const idxStr = typeof window.prompt === 'function' ? window.prompt('Qual credencial anonimizada deseja editar? Digite 1, 2, 3 ou 4:', '1') : '';
  const idx = Number(idxStr) - 1;
  if (isNaN(idx) || idx < 0 || idx > 3) return;
  const setor = window.prompt('Macro-Setor da Credencial (sem expor razão social confidencial):', cur[idx].setor) || cur[idx].setor;
  const porte = window.prompt('Volume / Porte Estruturado:', cur[idx].porte) || cur[idx].porte;
  const estrutura = window.prompt('Descrição da Estrutura / Solução Entregue:', cur[idx].estrutura) || cur[idx].estrutura;
  cur[idx] = { setor: setor.trim(), porte: porte.trim(), estrutura: estrutura.trim() };
  safeSetUserStorage(TOMBSTONES_STORAGE_KEY, cur);
  renderSectionContent();
  showToast(`Credencial anonimizada #${idx + 1} atualizada no Deck!`);
}

function buildLivePitchSlidesSpec(d, m, isClientExternal) {
  const parsed = parseThesisRegex(d.tese || d.descricao_empresa || '');
  const wf = typeof computeWaterfallMetrics === 'function' ? computeWaterfallMetrics(d) : null;
  const tombstones = getAnonymizedTombstones();
  const cm = computeDynamicCalendarMeta(d);
  const headerBar = (title, sub) => `
    <div style="background:#063630; color:#E6E9DC; padding:12px 18px; border-bottom:3px solid #9EA581;">
      <div style="font-family:var(--font-mono); font-size:9px; color:#A5AC82; font-weight:800; letter-spacing:0.14em;">VALKNUT — SPECIAL SITUATIONS</div>
      <div style="font-size:15px; font-weight:800; color:#FFFFFF; margin-top:2px;">${escapeHtml(title)}</div>
      ${sub ? `<div style="font-size:10.5px; color:#C8CEB0; margin-top:1px;">${escapeHtml(sub)}</div>` : ''}
    </div>
  `;
  const footerBar = `<div style="margin-top:auto; background:#E6E9DC; border-top:1px solid #A5AC82; padding:5px 16px; font-size:9.5px; color:#475569; display:flex; justify-content:space-between;"><span>${isClientExternal ? 'ESTRITAMENTE CONFIDENCIAL — SUJEITO A NDA // ASSESSORIA ECONÔMICO-FINANCEIRA' : 'USO INTERNO EXCLUSIVO — IC MEMO MESA VALKNUT'}</span><span>VALKNUT</span></div>`;

  return [
    {
      shortTab: 'Capa',
      title: 'Capa Institucional',
      bodyHtml: `
        <div style="flex:1; background:#063630; color:#E6E9DC; padding:32px 36px; display:flex; flex-direction:column; justify-content:center; border-left:10px solid #9EA581;">
          <div style="font-size:28px; font-weight:800; letter-spacing:0.22em;">VALKNUT</div>
          <div style="font-size:11px; color:#A5AC82; font-weight:700; letter-spacing:0.14em; margin-bottom:18px;">SPECIAL SITUATIONS // FINANCIAL ADVISORY &amp; TURNAROUND</div>
          <div style="font-size:20px; font-weight:800; color:#FFFFFF; line-height:1.3; margin-bottom:14px;">${isClientExternal ? 'PROPOSTA DE ASSESSORIA FINANCEIRA ESTRATÉGICA' : 'DOSSIÊ DE ORIGINAÇÃO (IC MEMO)'}:<br>${escapeHtml(d.empresa)}</div>
          <div style="font-size:12px; color:#C8CEB0; line-height:1.6;">
            Escopo: <strong>${escapeHtml(pitchMandateType)}</strong><br>
            Destinatário: ${escapeHtml(pitchTargetRecipient)} &bull; Passivo: <strong>${escapeHtml(formatPassivoBR(d.passivo_mm))}</strong>${!isClientExternal ? ` &bull; Fit Interno: ${formatFitBR(d.fit_score || 7.8)}/10` : ''}
          </div>
        </div>
      `
    },
    {
      shortTab: 'Sumário',
      title: 'Sumário Executivo & Precedentes',
      bodyHtml: `
        ${headerBar(`1. Sumário Executivo — ${d.empresa}`, `${d.cnpj} | ${d.setor_macro} | ${d.cidade}/${d.uf}`)}
        <div style="padding:14px 18px; display:flex; flex-direction:column; gap:10px; flex:1; overflow:auto;">
          <div style="display:grid; grid-template-columns:repeat(4,1fr); gap:8px;">
            <div style="background:#FFF; padding:8px 10px; border:1px solid #C8CEB0; border-radius:4px;"><div style="font-size:9px; color:#38686A; font-weight:800;">PASSIVO ALVO</div><strong style="font-size:14px; color:#063630;">R$ ${formatNumberBR(m.passivoMM)}M</strong></div>
            <div style="background:#FFF; padding:8px 10px; border:1px solid #C8CEB0; border-radius:4px;"><div style="font-size:9px; color:#38686A; font-weight:800;">ECONOMIA PROJ.</div><strong style="font-size:14px; color:#065F46;">R$ ${m.economiaMM.toFixed(1).replace('.', ',')}M</strong></div>
            <div style="background:#FFF; padding:8px 10px; border:1px solid #C8CEB0; border-radius:4px;"><div style="font-size:9px; color:#38686A; font-weight:800;">DÍVIDA PÓS-PLANO</div><strong style="font-size:14px; color:#063630;">R$ ${m.creditoRecupMM.toFixed(1).replace('.', ',')}M</strong></div>
            <div style="background:#FFF; padding:8px 10px; border:1px solid #C8CEB0; border-radius:4px;"><div style="font-size:9px; color:#38686A; font-weight:800;">ROI CLIENTE</div><strong style="font-size:14px; color:#065F46;">${m.roiClienteEconomia.toFixed(1).replace('.', ',')}x</strong></div>
          </div>
          <div style="background:#FFF; padding:10px 12px; border:1px solid #CBD5E1; border-radius:4px; font-size:11.5px; line-height:1.45;">
            <strong>Enquadramento Operacional:</strong> ${escapeHtml(d.descricao_empresa)}<br>
            <span style="color:#475569;">Foro/Ref.: ${escapeHtml(d.tribunal)} (${escapeHtml(d.processo)}) &bull; Assessoria Jurídica: ${escapeHtml(d.advocacia || 'Constituída')}</span>
          </div>
        </div>
        ${footerBar}
      `
    },
    {
      shortTab: 'Diagnóstico',
      title: 'Diagnóstico em 3 Pilares',
      bodyHtml: `
        ${headerBar('2. Diagnóstico Estruturado & Alavancas de Criação de Valor', 'Origem da pressão financeira, gargalo de curto prazo e plano de ação')}
        <div style="padding:14px 18px; display:grid; grid-template-columns:repeat(3,1fr); gap:10px; flex:1; overflow:auto; font-size:11px;">
          <div style="background:#FFF; border-top:4px solid #063630; padding:10px; border-radius:4px;"><strong>1. ORIGEM DA CRISE</strong><p style="margin-top:6px; line-height:1.42;">${escapeHtml(parsed.causa)}</p></div>
          <div style="background:#FFFBEB; border-top:4px solid #B45309; padding:10px; border-radius:4px;"><strong>2. GARGALO IMEDIATO</strong><p style="margin-top:6px; line-height:1.42;">${escapeHtml(parsed.gargalo)}</p></div>
          <div style="background:#ECEFE4; border-top:4px solid #063630; padding:10px; border-radius:4px;"><strong>3. PLANO DE MANDATO</strong><p style="margin-top:6px; line-height:1.42;">${escapeHtml(parsed.mandato)}</p></div>
        </div>
        ${footerBar}
      `
    },
    {
      shortTab: 'Classes',
      title: 'Estrutura de Capital & Classe Fulcrum',
      bodyHtml: `
        ${headerBar('3. Estrutura do Passivo (6 Faixas LRF) & Classe Fulcrum', `Classe Fulcrum Estimada: ${wf?.fulcrumClass || 'Quirografária'}`)}
        <div style="padding:12px 18px; flex:1; overflow:auto; font-size:11px;">
          <div style="background:#FFF; border:1px solid #CBD5E1; padding:10px 12px; border-radius:4px; margin-bottom:8px;">
            <strong>Principais Credores:</strong> ${escapeHtml(d.credores)}<br>
            <strong>Fiduciários:</strong> ${escapeHtml(d.agentes_fiduciarios || 'N/A')} &bull; <strong>Garantias:</strong> ${escapeHtml(String(d.perfil_passivo || '').slice(0, 140))}
          </div>
          ${buildSixBucketStripHtml(d)}
        </div>
        ${footerBar}
      `
    },
    {
      shortTab: isClientExternal ? 'Credenciais' : '3 Portas',
      title: isClientExternal ? 'Governança & Tombstones Anonimizados' : 'IC Memo: QSA & 3 Portas',
      bodyHtml: isClientExternal ? `
        ${headerBar('4. Governança do Turnaround & Credenciais Setoriais', 'Atuação 100% financeira e complementar à banca jurídica, sob rigoroso sigilo')}
        <div style="padding:12px 18px; display:grid; grid-template-columns:repeat(2,1fr); gap:8px; flex:1; overflow:auto;">
          ${tombstones.slice(0, 4).map(tb => `
            <div style="background:#FFF; border:1px solid #C8CEB0; border-left:4px solid #063630; padding:9px 11px; border-radius:4px;">
              <div style="display:flex; justify-content:space-between; font-family:var(--font-mono); font-size:10px; font-weight:800; color:#38686A;"><span>${escapeHtml(tb.setor)}</span><span>${escapeHtml(tb.porte)}</span></div>
              <div style="font-size:11px; color:#1E293B; margin-top:4px; line-height:1.38;">${escapeHtml(tb.estrutura)}</div>
            </div>
          `).join('')}
        </div>
        ${footerBar}
      ` : `
        ${headerBar('4. [IC MEMO INTERNO] QSA & Estratégia das 3 Portas', `Origination Fit Valknut: ${formatFitBR(d.fit_score || 7.8)}/10`)}
        <div style="padding:14px 18px; font-size:11.5px; line-height:1.5; flex:1; overflow:auto;">
          <div style="background:#FFF; padding:12px; border:1px solid #CBD5E1; border-radius:4px;">
            <strong>1. Porta Credores/AFs:</strong> ${escapeHtml(d.agentes_fiduciarios || d.credores)}<br>
            <strong>2. Porta Banca Jurídica:</strong> Parceria complementar s/ sobreposição c/ ${escapeHtml(d.advocacia || 'banca')}<br>
            <strong>3. Porta QSA / C-Level:</strong> Diagnóstico de 13 semanas, standstill e proteção de caixa.
          </div>
        </div>
        ${footerBar}
      `
    },
    {
      shortTab: 'Debt Bridge',
      title: 'Ponte de Desalavancagem',
      bodyHtml: `
        ${headerBar('5. Ponte de Desalavancagem (Debt Bridge) & Liquidez', 'Gráfico nativo exportado em .PPTX demonstrando a trajetória até a Dívida Sustentável')}
        <div style="padding:16px 18px; display:grid; grid-template-columns:repeat(4,1fr); gap:10px; align-items:end; flex:1;">
          <div style="background:#063630; color:#FFF; padding:14px 10px; border-radius:6px; text-align:center;"><div style="font-size:10px; color:#A5AC82;">PASSIVO ATUAL</div><strong style="font-size:16px;">R$ ${formatNumberBR(m.passivoMM)}M</strong></div>
          <div style="background:#9EA581; color:#042420; padding:12px 10px; border-radius:6px; text-align:center;"><div style="font-size:10px; font-weight:800;">ECONOMIA PLANO</div><strong style="font-size:15px;">&minus;R$ ${m.economiaMM.toFixed(1).replace('.', ',')}M</strong></div>
          <div style="background:#38686A; color:#FFF; padding:12px 10px; border-radius:6px; text-align:center;"><div style="font-size:10px;">LIQUIDEZ DIP / UPI</div><strong style="font-size:15px;">R$ ${formatNumberBR(modelDipTargetMM)}M</strong></div>
          <div style="background:#065F46; color:#FFF; padding:14px 10px; border-radius:6px; text-align:center;"><div style="font-size:10px;">PÓS-PLANO (${m.recupPct}%)</div><strong style="font-size:16px;">R$ ${m.creditoRecupMM.toFixed(1).replace('.', ',')}M</strong></div>
        </div>
        ${footerBar}
      `
    },
    {
      shortTab: 'Roadmap',
      title: 'Plano de Trabalho em 3 Fases',
      bodyHtml: `
        ${headerBar(`6. Cronograma Executivo em 3 Fases (${m.mesesMandato} Meses)`, `Próximo Marco Mapeado: ${cm.data_marco_br || ''} — ${cm.marco_label || ''}`)}
        <div style="padding:14px 18px; display:grid; grid-template-columns:repeat(3,1fr); gap:10px; flex:1; font-size:11px;">
          <div style="background:#FFF; border:1px solid #063630; border-radius:4px; padding:10px;"><strong style="color:#063630;">FASE I (SEM. 1–3)</strong><br>Cash PMO 13 semanas, diagnóstico de travas e Standstill / Art. 20-B.</div>
          <div style="background:#FFF; border:1px solid #38686A; border-radius:4px; padding:10px;"><strong style="color:#38686A;">FASE II (SEM. 4–10)</strong><br>Laudo ICSD, captação competitiva de DIP e Term Sheet c/ bancos e AFs.</div>
          <div style="background:#FFF; border:1px solid #6B7445; border-radius:4px; padding:10px;"><strong style="color:#065F46;">FASE III (ATÉ M${m.mesesMandato})</strong><br>Coleta de quórum PRE/AGC, Transação PGFN e homologação judicial.</div>
        </div>
        ${footerBar}
      `
    },
    {
      shortTab: 'Honorários',
      title: 'Proposta Comercial & ROI',
      bodyHtml: `
        ${headerBar('7. Proposta Comercial & Alinhamento de Incentivos', pitchMandateType)}
        <div style="padding:14px 18px; display:grid; grid-template-columns:2fr 1fr; gap:12px; flex:1; align-items:center;">
          <div style="background:#FFF; border:1px solid #CBD5E1; border-radius:4px; padding:10px 12px; font-size:11.5px; line-height:1.6;">
            &bull; <strong>Retainer Fixo:</strong> R$ ${m.retainerMensalMil}k/mês &times; ${m.mesesMandato}m = <strong>R$ ${m.retainerTotalMM.toFixed(2).replace('.', ',')} MM</strong><br>
            &bull; <strong>Success Bruto:</strong> ${m.successFeePct.toFixed(2).replace('.', ',')}% (${escapeHtml(m.baseShortLabel)}) = <strong>R$ ${m.successBrutoMM.toFixed(2).replace('.', ',')} MM</strong><br>
            &bull; <strong>Offset (${m.offsetPct}%):</strong> &minus;R$ ${m.offsetDeduzidoMM.toFixed(2).replace('.', ',')} MM${m.tranchesExtrasMM > 0 ? ` | <strong>DIP/UPI:</strong> +R$ ${m.tranchesExtrasMM.toFixed(2).replace('.', ',')} MM` : ''}<br>
            &bull; <strong style="color:#065F46;">Total Líquido Estimado: R$ ${m.totalHonorariosMM.toFixed(2).replace('.', ',')} MM (${m.takeRatePassivoPct.toFixed(2).replace('.', ',')}% do Passivo)</strong>
          </div>
          <div style="background:#063630; color:#E6E9DC; border-radius:6px; padding:14px; text-align:center;">
            <div style="font-size:9.5px; color:#A5AC82; font-weight:800;">RETORNO P/ CLIENTE</div>
            <div style="font-size:28px; font-weight:800; color:#FFF;">${m.roiClienteEconomia.toFixed(1).replace('.', ',')}x</div>
            <div style="font-size:10px; color:#C8CEB0;">Economia / Honorários</div>
          </div>
        </div>
        ${footerBar}
      `
    }
  ];
}

function stepPitchSlide(delta) {
  pitchActiveSlideIdx = (Number(pitchActiveSlideIdx || 0) + delta + 8) % 8;
  renderSectionContent();
}

function enterPitchFullscreenStage() {
  const el = document.getElementById('pitchLiveStageCanvas');
  if (el && typeof el.requestFullscreen === 'function') {
    el.requestFullscreen().catch(() => {});
  } else {
    showToast('Use o seletor 1..8 abaixo do palco para apresentar os slides em 16:9.');
  }
}

let mobileBreakpointResizeTimer = null;
if (typeof window !== 'undefined') {
  window.addEventListener('resize', () => {
    clearTimeout(mobileBreakpointResizeTimer);
    mobileBreakpointResizeTimer = setTimeout(() => {
      const nowMobile = isMobileViewport();
      if (nowMobile !== lastRenderedIsMobile) {
        lastRenderedIsMobile = nowMobile;
        if (!nowMobile && typeof closeMobileFiltersSheet === 'function') {
          const sheet = document.getElementById('mobileFilterSheet');
          if (sheet && sheet.classList.contains('open')) closeMobileFiltersSheet();
        }
        if (currentMainSection === 'operacao' && currentSubTab !== 'mandatos_crm') {
          renderSectionContent();
        }
      }
    }, 150);
  });
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootValknutApp);
  } else {
    bootValknutApp();
  }
}

