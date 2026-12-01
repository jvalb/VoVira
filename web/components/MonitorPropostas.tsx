"use client";

import { useEffect, useState } from "react";
import propostasData from "@/public/data/propostas.json";
import { cssVar } from "@/lib/useScrollReveal";

export type EixoProposta =
  | "Economia e Trabalho"
  | "Social e Saúde"
  | "Educação e Ciência"
  | "Clima e Amazônia"
  | "Democracia e Soberania";

export type StatusProposta = "cumprida" | "andamento" | "nao_iniciada";
export type EsferaProposta = "nacional" | "estadual";

export interface ApiAgrupada {
  id: string;
  nome: string;
  esfera: string;
  endpointBase: string;
  docsUrl: string;
  descricao: string;
}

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

export interface Proposta {
  id: string;
  num: string;
  esfera?: EsferaProposta;
  uf?: string;
  casaLegislativa?: string;
  titulo: string;
  eixo: EixoProposta;
  status: StatusProposta;
  progresso: number;
  regraAutomatica?: string;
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

const EIXOS: Array<"Todos" | EixoProposta> = [
  "Todos",
  "Economia e Trabalho",
  "Social e Saúde",
  "Educação e Ciência",
  "Clima e Amazônia",
  "Democracia e Soberania",
];

const STATUS_LABEL: Record<StatusProposta, string> = {
  cumprida: "Cumprida / Consolidada",
  andamento: "Em andamento",
  nao_iniciada: "Em articulação",
};

export const PROPOSTAS: Proposta[] = propostasData.propostas as Proposta[];
export const APIS_AGRUPADAS: ApiAgrupada[] = (propostasData.apisAgrupadas ?? []) as ApiAgrupada[];
const INDICADORES_INICIAIS: IndicadoresOficiais = (propostasData.indicadoresOficiais ?? {}) as IndicadoresOficiais;

function formatarDataCurta(iso?: string): string {
  if (!iso) return "";
  const d = iso.slice(0, 10).split("-");
  if (d.length !== 3) return iso;
  return `${d[2]}/${d[1]}/${d[0]}`;
}

function formatarNumeroBr(val?: string, casas = 2): string {
  if (!val) return "—";
  const num = Number(val);
  if (!Number.isFinite(num)) return val;
  return num.toLocaleString("pt-BR", {
    minimumFractionDigits: casas,
    maximumFractionDigits: casas,
  });
}

function formatarPeriodoPnad(periodo?: string): string {
  if (!periodo) return "";
  if (periodo.length === 6) return `${periodo.slice(4, 6)}/${periodo.slice(0, 4)}`;
  return periodo;
}

export default function MonitorPropostas() {
  const [propostas, setPropostas] = useState<Proposta[]>(PROPOSTAS);
  const [indicadores, setIndicadores] = useState<IndicadoresOficiais>(INDICADORES_INICIAIS);
  const [atualizadoEm, setAtualizadoEm] = useState<string>(propostasData.atualizadoEm);
  const [esferaAtiva, setEsferaAtiva] = useState<"Todas" | EsferaProposta>("Todas");
  const [eixoAtivo, setEixoAtivo] = useState<"Todos" | EixoProposta>("Todos");
  const [statusFiltro, setStatusFiltro] = useState<"Todos" | StatusProposta>("Todos");
  const [mostrarApis, setMostrarApis] = useState<boolean>(false);

  useEffect(() => {
    let ativo = true;
    fetch("/api/propostas")
      .then((r) => (r.ok ? r.json() : null))
      .then((payload) => {
        if (!ativo || !payload || !Array.isArray(payload.propostas)) return;
        setPropostas(payload.propostas as Proposta[]);
        if (payload.indicadoresOficiais) {
          setIndicadores(payload.indicadoresOficiais as IndicadoresOficiais);
        }
        if (payload.atualizadoEm) setAtualizadoEm(payload.atualizadoEm);
      })
      .catch(() => {
        // Mantém fallback estático auditado de public/data/propostas.json
      });
    return () => {
      ativo = false;
    };
  }, []);

  const baseEsfera = propostas.filter((p) => {
    if (esferaAtiva === "Todas") return true;
    return (p.esfera ?? "nacional") === esferaAtiva;
  });

  const totalNacionais = propostas.filter((p) => (p.esfera ?? "nacional") === "nacional").length;
  const totalEstaduais = propostas.filter((p) => p.esfera === "estadual").length;

  const totalCumpridas = baseEsfera.filter((p) => p.status === "cumprida").length;
  const totalAndamento = baseEsfera.filter((p) => p.status === "andamento").length;
  const totalArticulacao = baseEsfera.filter((p) => p.status === "nao_iniciada").length;
  const mediaProgresso = Math.round(
    baseEsfera.reduce((acc, p) => acc + p.progresso, 0) / (baseEsfera.length || 1)
  );

  const visiveis = baseEsfera.filter((p) => {
    if (eixoAtivo !== "Todos" && p.eixo !== eixoAtivo) return false;
    if (statusFiltro !== "Todos" && p.status !== statusFiltro) return false;
    return true;
  });

  return (
    <section className="secao-editorial secao-clara" id="propostas" aria-labelledby="propostas-titulo">
      <div className="secao-cab">
        <div data-reveal="">
          <p className="eyebrow eyebrow-esc">02 · Monitor Popular · Escala Nacional & Estadual</p>
          <h2 id="propostas-titulo">Monitoramento de propostas e legislação</h2>
          <p className="secao-sub">
            Acompanhamento unificado em escala <strong>Nacional</strong> (Senado Federal, Congresso Nacional e Câmara dos Deputados) e <strong>Estadual</strong> (Assembleias Legislativas em 9 UFs via SAPL/Interlegis e ALMG), cruzado com indicadores do BCB, IBGE PNAD, Transferegov e DataSUS, com verificação automatizada de veracidade e hash SHA-256 por proposição.
          </p>
          <div className="propostas-sync-linha">
            <p className="propostas-sync-info">
              <span className="sync-ponto" aria-hidden="true" />
              Veracidade auditada em {APIS_AGRUPADAS.length} redes oficiais · Última checagem:{" "}
              <strong>{formatarDataCurta(atualizadoEm)}</strong>
            </p>
            <button
              type="button"
              className="btn-apis-toggle"
              aria-expanded={mostrarApis}
              onClick={() => setMostrarApis((v) => !v)}
            >
              <span>{mostrarApis ? "Ocultar APIs agrupadas" : `Ver ${APIS_AGRUPADAS.length} APIs oficiais conectadas`}</span>
              <span className="toggle-chevron" aria-hidden="true">▼</span>
            </button>
          </div>
        </div>

        <dl className="placar-propostas" data-reveal="" style={cssVar({ "--reveal-delay": "90ms" })} aria-label="Resumo do cumprimento das propostas">
          <div className="pp-cumprida">
            <dt>Consolidadas</dt>
            <dd>{totalCumpridas}</dd>
          </div>
          <div className="pp-andamento">
            <dt>Em andamento</dt>
            <dd>{totalAndamento}</dd>
          </div>
          <div className="pp-articulacao">
            <dt>Em articulação</dt>
            <dd>{totalArticulacao}</dd>
          </div>
          <div className="pp-indice">
            <dt>Índice geral</dt>
            <dd>{mediaProgresso}%</dd>
          </div>
        </dl>
      </div>

      <div
        className="painel-expansivel"
        data-aberto={mostrarApis ? "true" : "false"}
        aria-hidden={!mostrarApis}
      >
        <div className="painel-expansivel-inner">
          <div className="apis-painel" role="region" aria-label="APIs oficiais agrupadas">
            <div className="apis-painel-cab">
              <strong>Central de Dados Abertos Legislativos e Executivos (Nacional & Estadual)</strong>
              <span>Todas as proposições e indicadores abaixo são validados por testes automatizados de veracidade contra estas fontes primárias:</span>
            </div>
            <ul className="apis-grade">
              {APIS_AGRUPADAS.map((api) => (
                <li key={api.id} className="api-card">
                  <div className="api-card-topo">
                    <span className={`api-esfera api-esfera-${api.esfera.toLowerCase()}`}>{api.esfera}</span>
                    <strong>{api.nome}</strong>
                  </div>
                  <p>{api.descricao}</p>
                  <div className="api-card-rodape">
                    <code>{api.endpointBase}</code>
                    <a href={api.docsUrl} target="_blank" rel="noopener noreferrer" tabIndex={mostrarApis ? undefined : -1}>
                      Documentação / Swagger ↗
                    </a>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <div className="indicadores-oficiais-faixa" role="region" aria-label="Indicadores oficiais em tempo real">
        <div className="ind-card" data-reveal="" style={cssVar({ "--reveal-delay": "0ms" })}>
          <span className="ind-rotulo">Salário Mínimo (BCB 1619)</span>
          <strong className="ind-valor">R$ {formatarNumeroBr(indicadores.salarioMinimoBCB?.valor, 2)}</strong>
          <small className="ind-ref">Ref. {indicadores.salarioMinimoBCB?.data || "—"}</small>
        </div>
        <div className="ind-card" data-reveal="" style={cssVar({ "--reveal-delay": "50ms" })}>
          <span className="ind-rotulo">Desocupação (PNAD / BCB)</span>
          <strong className="ind-valor">{formatarNumeroBr(indicadores.desocupacaoPNAD?.valor || indicadores.desocupacaoBCB?.valor, 1)}%</strong>
          <small className="ind-ref">
            Ref. {formatarPeriodoPnad(indicadores.desocupacaoPNAD?.periodo) || indicadores.desocupacaoBCB?.data || "—"}
          </small>
        </div>
        <div className="ind-card" data-reveal="" style={cssVar({ "--reveal-delay": "100ms" })}>
          <span className="ind-rotulo">IPCA 12 meses (BCB 13522)</span>
          <strong className="ind-valor">{formatarNumeroBr(indicadores.ipca12mBCB?.valor, 2)}%</strong>
          <small className="ind-ref">Ref. {indicadores.ipca12mBCB?.data || "—"}</small>
        </div>
        <div className="ind-card" data-reveal="" style={cssVar({ "--reveal-delay": "150ms" })}>
          <span className="ind-rotulo">Endividamento Famílias (BCB)</span>
          <strong className="ind-valor">{formatarNumeroBr(indicadores.endividamentoFamiliasBCB?.valor, 2)}%</strong>
          <small className="ind-ref">Ref. {indicadores.endividamentoFamiliasBCB?.data || "—"}</small>
        </div>
        <div className="ind-card" data-reveal="" style={cssVar({ "--reveal-delay": "200ms" })}>
          <span className="ind-rotulo">Índice de Gini (IBGE PNAD)</span>
          <strong className="ind-valor">{formatarNumeroBr(indicadores.giniPNAD?.valor, 3)}</strong>
          <small className="ind-ref">Ano {indicadores.giniPNAD?.periodo || "—"}</small>
        </div>
        <div className="ind-card" data-reveal="" style={cssVar({ "--reveal-delay": "250ms" })}>
          <span className="ind-rotulo">Execução & Saúde (TED / CNES)</span>
          <strong className="ind-valor">
            {indicadores.datasusCnes?.ativo ? "CNES Ativo" : "CNES —"}
          </strong>
          <small className="ind-ref">
            TED {indicadores.transferegovTed?.orgaoDestaque || "Federal"} ({indicadores.transferegovTed?.amostraAtiva ?? 0} planos)
          </small>
        </div>
      </div>

      <div className="filtros-barra" data-reveal="" role="region" aria-label="Filtros de propostas">
        <div className="filtro-grupo">
          <span className="filtro-rotulo">Escala federativa (Casa Legislativa)</span>
          <div className="seletor">
            <button
              type="button"
              aria-pressed={esferaAtiva === "Todas"}
              onClick={() => setEsferaAtiva("Todas")}
            >
              Todas as Esferas ({propostas.length})
            </button>
            <button
              type="button"
              aria-pressed={esferaAtiva === "nacional"}
              onClick={() => setEsferaAtiva("nacional")}
            >
              Nacional · Congresso, Câmara e Senado ({totalNacionais})
            </button>
            <button
              type="button"
              aria-pressed={esferaAtiva === "estadual"}
              onClick={() => setEsferaAtiva("estadual")}
            >
              Estadual · Assembleias Legislativas ({totalEstaduais})
            </button>
          </div>
        </div>

        <div className="filtro-grupo">
          <span className="filtro-rotulo">Eixo temático</span>
          <div className="seletor">
            {EIXOS.map((eixo) => (
              <button
                key={eixo}
                type="button"
                aria-pressed={eixoAtivo === eixo}
                onClick={() => setEixoAtivo(eixo)}
              >
                {eixo}
              </button>
            ))}
          </div>
        </div>

        <div className="filtro-grupo">
          <span className="filtro-rotulo">Estágio de execução</span>
          <div className="seletor">
            <button type="button" aria-pressed={statusFiltro === "Todos"} onClick={() => setStatusFiltro("Todos")}>
              Todas ({baseEsfera.length})
            </button>
            <button type="button" aria-pressed={statusFiltro === "cumprida"} onClick={() => setStatusFiltro("cumprida")}>
              Consolidadas ({totalCumpridas})
            </button>
            <button type="button" aria-pressed={statusFiltro === "andamento"} onClick={() => setStatusFiltro("andamento")}>
              Em andamento ({totalAndamento})
            </button>
            <button type="button" aria-pressed={statusFiltro === "nao_iniciada"} onClick={() => setStatusFiltro("nao_iniciada")}>
              Em articulação ({totalArticulacao})
            </button>
          </div>
        </div>
      </div>

      <ul className="propostas-grade" key={`${esferaAtiva}-${eixoAtivo}-${statusFiltro}`}>
        {visiveis.map((p, idx) => {
          const isEstadual = p.esfera === "estadual";
          return (
            <li
              key={p.id}
              className={`proposta-card status-${p.status} anim-lista-item`}
              style={cssVar({ "--idx": idx })}
            >
              <div className="proposta-topo">
                <span className="proposta-num">{p.num}</span>
                <span className={`proposta-esfera ${isEstadual ? "esfera-est" : "esfera-nac"}`}>
                  {isEstadual ? `Estadual · ${p.uf}` : "Nacional · BR"}
                </span>
                <span className="proposta-eixo">{p.eixo}</span>
                <span className={`proposta-status badge-${p.status}`}>
                  {STATUS_LABEL[p.status]}
                </span>
              </div>

              <h3>{p.titulo}</h3>
              <p className="proposta-promessa">{p.promessa}</p>

              <div className="proposta-progresso">
                <div className="proposta-progresso-cab">
                  <span>Execução aferida da meta</span>
                  <strong>{p.progresso}%</strong>
                </div>
                <div className="b-trilho" aria-hidden="true">
                  <span className={`b-preench preench-${p.status}`} style={{ width: `${p.progresso}%` }} />
                </div>
              </div>

              <div className="proposta-meta">
                <strong>Marco verificável:</strong> {p.metaIndicador}
              </div>

              {p.proposicaoCodigo && (
                <div className="proposta-tramitacao">
                  <div className="pt-cab">
                    <span className="pt-cod">{p.proposicaoCodigo}</span>
                    {p.normaGerada ? (
                      <span className="pt-norma">{p.normaGerada}</span>
                    ) : (
                      p.situacaoCamara && <span className="pt-sit">{p.situacaoCamara}</span>
                    )}
                  </div>

                  {p.casaLegislativa && (
                    <div className="pt-casa">
                      <strong>Casa Legislativa:</strong> {p.casaLegislativa}
                    </div>
                  )}

                  {p.ementaOficial && (
                    <p className="pt-ementa" title={p.ementaOficial}>
                      “{p.ementaOficial.length > 145 ? `${p.ementaOficial.slice(0, 142)}...` : p.ementaOficial}”
                    </p>
                  )}

                  {!isEstadual && p.ultimaVotacaoCamara && (
                    <div className="pt-votacao">
                      <strong>Votação na Câmara ({p.totalVotacoesCamara ?? 0} registros):</strong>{" "}
                      <span>{p.ultimaVotacaoCamara}</span>
                    </div>
                  )}

                  <div className="pt-links">
                    {p.urlFonte && (
                      <a
                        href={p.urlFonte}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="pt-link"
                      >
                        {isEstadual ? `Ficha na Assembleia (${p.uf})` : "Ficha na Câmara"} ↗
                      </a>
                    )}
                    {p.urlSenado && (
                      <a
                        href={p.urlSenado}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="pt-link"
                      >
                        Processo no Senado (JSON) ↗
                      </a>
                    )}
                    {!isEstadual && p.urlVotacoesCamara && (
                      <a
                        href={p.urlVotacoesCamara}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="pt-link"
                      >
                        Votações na Câmara (JSON) ↗
                      </a>
                    )}
                    {isEstadual && p.apiEstadualUrl && (
                      <a
                        href={p.apiEstadualUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="pt-link"
                      >
                        API Estadual ({p.uf}) ↗
                      </a>
                    )}
                  </div>
                </div>
              )}

              <div className="proposta-rodape-veracidade">
                <small className="proposta-fonte">Fonte: {p.fonteAcompanhamento}</small>
                {p.sha256Verificacao && (
                  <code className="proposta-hash" title={`SHA-256 de verificação: ${p.sha256Verificacao}`}>
                    SHA-256: {p.sha256Verificacao.slice(0, 10)}
                  </code>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
