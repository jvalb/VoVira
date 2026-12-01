import { NextRequest, NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const revalidate = 3600; // Revalidacao ISR a cada 1 hora na Vercel

export type EixoProposta =
  | "Economia e Trabalho"
  | "Social e Saúde"
  | "Educação e Ciência"
  | "Clima e Amazônia"
  | "Democracia e Soberania";

export type StatusProposta = "cumprida" | "andamento" | "nao_iniciada";
export type EsferaProposta = "nacional" | "estadual";

export interface SerieBCB {
  data: string;
  valor: string;
}

export interface SeriePNAD {
  periodo: string;
  valor: string;
}

export interface IndicadoresOficiais {
  salarioMinimoBCB?: SerieBCB;
  desocupacaoBCB?: SerieBCB;
  ipca12mBCB?: SerieBCB;
  endividamentoFamiliasBCB?: SerieBCB;
  desocupacaoPNAD?: SeriePNAD;
  giniPNAD?: SeriePNAD;
  transferegovTed?: {
    amostraAtiva: number;
    orgaoDestaque: string;
  };
  datasusCnes?: {
    ativo: boolean;
    amostraCodigoCnes: number | string;
  };
}

export interface ApiAgrupada {
  id: string;
  nome: string;
  esfera: string;
  endpointBase: string;
  docsUrl: string;
  descricao: string;
}

export interface PropostaItem {
  id: string;
  num: string;
  esfera?: EsferaProposta;
  uf?: string;
  casaLegislativa?: string;
  titulo: string;
  eixo: EixoProposta;
  status: StatusProposta;
  progresso: number;
  regraAutomatica?: "legislativa" | "hibrida" | "estadual_sapl" | "estadual_almg";
  progressoExecucao?: number;
  overrideManual?: boolean;
  promessa: string;
  metaIndicador: string;
  fonteAcompanhamento: string;
  camaraId?: number;
  senadoId?: number;
  proposicaoCodigo?: string;
  apiEstadualUrl?: string;
  urlFonte?: string;
  urlSenado?: string;
  situacaoCamara?: string;
  situacaoSenado?: string;
  normaGerada?: string;
  ultimaTramitacao?: string;
  dataUltimaTramitacao?: string;
  ementaOficial?: string;
  totalVotacoesCamara?: number;
  ultimaVotacaoCamara?: string;
  urlVotacoesCamara?: string;
  sha256Verificacao?: string;
}

export interface PropostasPayload {
  atualizadoEm: string;
  metodoAtualizacao: string;
  apisAgrupadas?: ApiAgrupada[];
  indicadoresOficiais?: IndicadoresOficiais;
  propostas: PropostaItem[];
}

const DEFAULT_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 (VoVira/2.0; +https://github.com/jvalb/VoVira)";

const BCB_SERIES_MAP: Record<
  "salarioMinimoBCB" | "desocupacaoBCB" | "ipca12mBCB" | "endividamentoFamiliasBCB",
  number
> = {
  salarioMinimoBCB: 1619,
  desocupacaoBCB: 24369,
  ipca12mBCB: 13522,
  endividamentoFamiliasBCB: 29037,
};

function getPropostasPath(): string {
  return path.join(process.cwd(), "public", "data", "propostas.json");
}

function readLocalPropostas(): PropostasPayload {
  const filePath = getPropostasPath();
  const raw = fs.readFileSync(filePath, "utf-8");
  return JSON.parse(raw) as PropostasPayload;
}

export function calcularHashVerificacao(item: PropostaItem): string {
  const campos: Array<keyof PropostaItem> = [
    "id",
    "esfera",
    "uf",
    "proposicaoCodigo",
    "camaraId",
    "senadoId",
    "apiEstadualUrl",
    "situacaoCamara",
    "situacaoSenado",
    "normaGerada",
    "ementaOficial",
  ];
  const chave = campos.map((k) => String(item[k] ?? "")).join("|");
  return createHash("sha256").update(chave, "utf-8").digest("hex");
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchJsonComRetry<T = unknown>(
  url: string,
  timeoutMs = 8000,
  retries = 2
): Promise<T | null> {
  const tentativas = Math.max(1, retries + 1);
  for (let i = 0; i < tentativas; i++) {
    try {
      const res = await fetch(url, {
        headers: {
          Accept: "application/json",
          "User-Agent": DEFAULT_UA,
        },
        signal: AbortSignal.timeout(timeoutMs),
        next: { revalidate: 3600 },
      });

      if (res.ok) {
        return (await res.json()) as T;
      }

      const transitorio = res.status === 429 || res.status >= 500;
      if (!transitorio || i === tentativas - 1) {
        return null;
      }
    } catch {
      if (i === tentativas - 1) {
        return null;
      }
    }

    const backoffMs = 350 * Math.pow(2, i);
    await sleep(backoffMs);
  }
  return null;
}

async function mapComLimite<T, R>(
  itens: T[],
  limite: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  if (itens.length === 0) return [];
  const resultados = new Array<R>(itens.length);
  let cursor = 0;
  const nWorkers = Math.max(1, Math.min(limite, itens.length));

  async function executarFila(): Promise<void> {
    while (true) {
      const idx = cursor++;
      if (idx >= itens.length) break;
      resultados[idx] = await worker(itens[idx], idx);
    }
  }

  await Promise.all(Array.from({ length: nWorkers }, () => executarFila()));
  return resultados;
}

function inferirStatus(
  situacao: string,
  regra: PropostaItem["regraAutomatica"] = "hibrida",
  progressoExecucao?: number,
  normaGerada = ""
): { status: StatusProposta; progresso: number } {
  const sit = `${situacao || ""} ${normaGerada || ""}`.toLowerCase();
  const normaJuridica =
    sit.includes("norma jurídica") ||
    sit.includes("lei nº") ||
    sit.includes("lei ordinária") ||
    sit.includes("lei complementar") ||
    sit.includes("emenda constitucional") ||
    sit.includes("promulgad") ||
    sit.includes("sancionad");

  if (regra === "legislativa" || regra === "estadual_sapl") {
    if (normaJuridica) return { status: "cumprida", progresso: 100 };
    if (
      sit.includes("pronta para pauta") ||
      sit.includes("plenário") ||
      sit.includes("senado") ||
      sit.includes("comissão")
    ) {
      return { status: "andamento", progresso: 55 };
    }
    if (sit.includes("aguardando parecer") || sit.includes("tramitando") || sit.includes("apensação")) {
      return { status: "nao_iniciada", progresso: 35 };
    }
    return { status: "nao_iniciada", progresso: 25 };
  }

  if (regra === "estadual_almg") {
    if (normaJuridica) return { status: "cumprida", progresso: 100 };
    return { status: "andamento", progresso: progressoExecucao ?? 55 };
  }

  const prog = typeof progressoExecucao === "number" ? progressoExecucao : normaJuridica ? 90 : 50;
  if (prog >= 90 && normaJuridica) return { status: "cumprida", progresso: prog };
  if (prog >= 40 || normaJuridica) return { status: "andamento", progresso: prog };
  return { status: "nao_iniciada", progresso: prog };
}

async function consultarCamaraAoVivo(camaraId: number): Promise<{
  situacaoCamara: string;
  ultimaTramitacao: string;
  dataUltimaTramitacao: string;
  ementaOficial?: string;
} | null> {
  const json = await fetchJsonComRetry<{
    dados?: {
      ementa?: string;
      statusProposicao?: {
        descricaoSituacao?: string;
        descricaoTramitacao?: string;
        despacho?: string;
        dataHora?: string;
      };
    };
  }>(`https://dadosabertos.camara.leg.br/api/v2/proposicoes/${camaraId}`);

  const st = json?.dados?.statusProposicao;
  if (!st) return null;
  const situacao = st.descricaoSituacao || st.descricaoTramitacao || "Em tramitação";
  let despacho = String(st.despacho || st.descricaoTramitacao || situacao).trim();
  if (despacho.length > 160) {
    despacho = `${despacho.slice(0, 157).trimEnd()}...`;
  }
  const dataHora = String(st.dataHora || "").slice(0, 10);
  const ementa = String(json?.dados?.ementa || "").trim();
  return {
    situacaoCamara: situacao,
    ultimaTramitacao: despacho,
    dataUltimaTramitacao: dataHora,
    ementaOficial: ementa || undefined,
  };
}

async function consultarSenadoAoVivo(senadoId: number): Promise<{
  situacaoSenado: string;
  normaGerada: string;
  ementaSenado?: string;
} | null> {
  const d = await fetchJsonComRetry<{
    normaGerada?: { descricao?: string } | string;
    casaIdentificadora?: string;
    situacaoAtual?: string;
    conteudo?: { ementa?: string };
    ementa?: string;
  }>(`https://legis.senado.leg.br/dadosabertos/processo/${senadoId}`);

  if (!d) return null;
  const normaRaw = d.normaGerada;
  const norma =
    typeof normaRaw === "object" && normaRaw !== null
      ? String(normaRaw.descricao || "").trim()
      : String(normaRaw || "").trim();
  const casa = String(d.casaIdentificadora || "SF").trim();
  const sitAtual = String(d.situacaoAtual || "").trim();
  const situacaoSenado = norma
    ? `Sancionada / Promulgada: ${norma}`
    : sitAtual
    ? `${sitAtual} (${casa})`
    : `Processo no ${casa}`;
  const ementaSenado = String(d.conteudo?.ementa || d.ementa || "").trim();
  return {
    situacaoSenado,
    normaGerada: norma,
    ementaSenado: ementaSenado || undefined,
  };
}

async function consultarEstadualAoVivo(
  url: string,
  regra: PropostaItem["regraAutomatica"]
): Promise<{
  situacaoCamara: string;
  ultimaTramitacao: string;
  dataUltimaTramitacao?: string;
  normaGerada?: string;
  ementaOficial?: string;
} | null> {
  const d = await fetchJsonComRetry<{
    resultado?: { listaItem?: Array<{ ementa?: string; situacao?: string }> };
    __str__?: string;
    ementa?: string;
    data?: string;
  }>(url);

  if (!d) return null;
  if (regra === "estadual_almg" || d.resultado) {
    const item = d.resultado?.listaItem?.[0];
    if (!item) return null;
    const ementa = String(item.ementa || "").replace(/\s+/g, " ").trim();
    const sit = String(item.situacao || "Em tramitação na ALMG").trim();
    return {
      situacaoCamara: `${sit} (ALMG)`,
      ultimaTramitacao: ementa.slice(0, 160),
      ementaOficial: ementa || undefined,
    };
  }
  const normaStr = String(d.__str__ || "").trim();
  const ementa = String(d.ementa || "").replace(/\s+/g, " ").trim();
  const dataPub = String(d.data || "").slice(0, 10);
  return {
    situacaoCamara: "Norma Jurídica Estadual Vigente",
    ultimaTramitacao: ementa ? ementa.slice(0, 160) : normaStr,
    dataUltimaTramitacao: dataPub || undefined,
    normaGerada: normaStr || undefined,
    ementaOficial: ementa || undefined,
  };
}

async function consultarSerieBCBAoVivo(codigoSerie: number): Promise<SerieBCB | null> {
  const arr = await fetchJsonComRetry<Array<{ data?: string; valor?: string }>>(
    `https://api.bcb.gov.br/dados/serie/bcdata.sgs.${codigoSerie}/dados/ultimos/1?formato=json`
  );
  if (!Array.isArray(arr) || arr.length === 0) return null;
  const ultimo = arr[arr.length - 1];
  const data = String(ultimo?.data || "").trim();
  const valor = String(ultimo?.valor || "").trim();
  if (!data || !valor) return null;
  return { data, valor };
}

async function atualizarIndicadoresBCB(
  atuais: IndicadoresOficiais | undefined
): Promise<IndicadoresOficiais> {
  const base: IndicadoresOficiais = { ...(atuais ?? {}) };
  const entradas = Object.entries(BCB_SERIES_MAP) as Array<
    [keyof typeof BCB_SERIES_MAP, number]
  >;

  await mapComLimite(entradas, 4, async ([chave, codigo]) => {
    const serie = await consultarSerieBCBAoVivo(codigo);
    if (serie) {
      base[chave] = serie;
    }
  });

  return base;
}

function compararChaveSegura(esperada: string, recebida: string): boolean {
  const bufEsperada = Buffer.from(esperada, "utf-8");
  const bufRecebida = Buffer.from(recebida, "utf-8");
  if (bufEsperada.length !== bufRecebida.length) return false;
  return timingSafeEqual(bufEsperada, bufRecebida);
}

export async function GET() {
  const payload = readLocalPropostas();

  const [indicadoresAtualizados, propostasAtualizadas] = await Promise.all([
    atualizarIndicadoresBCB(payload.indicadoresOficiais),
    mapComLimite(payload.propostas, 4, async (p) => {
      const item: PropostaItem = { ...p };

      if (item.esfera === "estadual" && item.apiEstadualUrl) {
        const est = await consultarEstadualAoVivo(item.apiEstadualUrl, item.regraAutomatica);
        if (est) {
          item.situacaoCamara = est.situacaoCamara;
          item.ultimaTramitacao = est.ultimaTramitacao;
          if (est.dataUltimaTramitacao) item.dataUltimaTramitacao = est.dataUltimaTramitacao;
          if (est.normaGerada) item.normaGerada = est.normaGerada;
          if (est.ementaOficial) item.ementaOficial = est.ementaOficial;
        }
      } else {
        const [camara, senado] = await Promise.all([
          item.camaraId ? consultarCamaraAoVivo(item.camaraId) : Promise.resolve(null),
          item.senadoId ? consultarSenadoAoVivo(item.senadoId) : Promise.resolve(null),
        ]);
        if (camara) {
          item.situacaoCamara = camara.situacaoCamara;
          item.ultimaTramitacao = camara.ultimaTramitacao;
          if (camara.dataUltimaTramitacao) item.dataUltimaTramitacao = camara.dataUltimaTramitacao;
          if (camara.ementaOficial) item.ementaOficial = camara.ementaOficial;
        }
        if (senado) {
          item.situacaoSenado = senado.situacaoSenado;
          if (senado.normaGerada) item.normaGerada = senado.normaGerada;
          if (!item.ementaOficial && senado.ementaSenado) {
            item.ementaOficial = senado.ementaSenado;
          }
        }
      }

      if (!item.overrideManual) {
        const calc = inferirStatus(
          item.situacaoCamara || "",
          item.regraAutomatica ?? "hibrida",
          item.progressoExecucao,
          item.normaGerada || ""
        );
        item.status = calc.status;
        item.progresso = calc.progresso;
      }

      item.sha256Verificacao = calcularHashVerificacao(item);
      return item;
    }),
  ]);

  return NextResponse.json({
    ...payload,
    indicadoresOficiais: indicadoresAtualizados,
    propostas: propostasAtualizadas,
  });
}

export async function POST(req: NextRequest) {
  const adminKey = process.env.VOVIRA_ADMIN_KEY;
  const headerKey = req.headers.get("x-vovira-key");

  if (!adminKey || !headerKey || !compararChaveSegura(adminKey, headerKey)) {
    return NextResponse.json(
      { erro: "Acesso restrito ao administrador interno (VOVIRA_ADMIN_KEY)." },
      { status: 403 }
    );
  }

  let body: {
    id?: string;
    status?: StatusProposta;
    progresso?: number;
    metaIndicador?: string;
    overrideManual?: boolean;
  };

  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ erro: "Payload JSON invalido." }, { status: 400 });
  }

  if (!body || typeof body.id !== "string" || !body.id.trim()) {
    return NextResponse.json({ erro: "Campo 'id' da proposta é obrigatório." }, { status: 400 });
  }

  const idBusca = body.id.trim();
  const payload = readLocalPropostas();
  const idx = payload.propostas.findIndex((p) => p.id === idBusca || p.num === idBusca);
  if (idx === -1) {
    return NextResponse.json({ erro: "Proposta informada não encontrada." }, { status: 404 });
  }

  const alvo = payload.propostas[idx];
  if (body.status && ["cumprida", "andamento", "nao_iniciada"].includes(body.status)) {
    alvo.status = body.status;
  }
  if (typeof body.progresso === "number" && Number.isFinite(body.progresso) && body.progresso >= 0 && body.progresso <= 100) {
    alvo.progresso = Math.round(body.progresso);
    if (alvo.regraAutomatica === "hibrida") {
      alvo.progressoExecucao = alvo.progresso;
    }
  }
  if (typeof body.metaIndicador === "string" && body.metaIndicador.trim()) {
    alvo.metaIndicador = body.metaIndicador.trim();
  }
  alvo.overrideManual = body.overrideManual ?? true;
  alvo.sha256Verificacao = calcularHashVerificacao(alvo);
  payload.atualizadoEm = new Date().toISOString();

  try {
    fs.writeFileSync(getPropostasPath(), `${JSON.stringify(payload, null, 2)}\n`, "utf-8");
  } catch {
    // Em ambiente serverless read-only, preserva retorno validado com hash atualizado.
  }

  return NextResponse.json({ ok: true, proposta: alvo, atualizadoEm: payload.atualizadoEm });
}
