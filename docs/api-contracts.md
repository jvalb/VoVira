# Contratos de APIs e Esquemas de Dados — VoVira

Este documento define os contratos de integração com APIs governamentais oficiais utilizados no pipeline de dados, na rota serverless de revalidação e nos esquemas do dataset consumido pela interface web do VoVira.

---

## 1. APIs Governamentais Integradas (Pipeline Backend e Revalidação ISR)

O pipeline em `pipeline/` e a rota `web/app/api/propostas/route.ts` executam rotinas periódicas de coleta, consolidação de indicadores socioeconômicos e verificação de veracidade criptográfica (SHA-256) das 28 proposições monitoradas (16 nacionais e 12 estaduais).

Headers padrão enviados em todas as requisições externas:
- `Accept: application/json`
- `User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 (VoVira/2.0; +https://github.com/jvalb/VoVira)`

---

### 1.1 Câmara dos Deputados (API Dados Abertos v2 — Proposições e Votações)

#### 1.1.1 Detalhes e Tramitação da Proposição
- **Finalidade:** Consulta de tramitação, despachos, situação atual e ementas oficiais de Projetos de Lei (PL), PLPs, PECs e MPs.
- **Rota:** `GET https://dadosabertos.camara.leg.br/api/v2/proposicoes/{id}`
- **Método:** `GET`
- **Parâmetros de Rota:**
  - `id` (inteiro): Identificador único da proposição no acervo da Câmara (ex.: `2487436`, `2233802`).
- **Respostas Esperadas:**
  - `200 OK`:
    ```json
    {
      "dados": {
        "id": 2487436,
        "uri": "https://dadosabertos.camara.leg.br/api/v2/proposicoes/2487436",
        "siglaTipo": "PL",
        "numero": 1087,
        "ano": 2025,
        "ementa": "Altera a legislação do imposto sobre a renda...",
        "statusProposicao": {
          "dataHora": "2025-12-01T18:00",
          "descricaoSituacao": "Transformado em Norma Jurídica",
          "descricaoTramitacao": "Autógrafo sancionado",
          "despacho": "Transformado na Lei Ordinária 15.270/2025"
        }
      }
    }
    ```
  - `404 Not Found`: Proposição não localizada no acervo.
  - `429 Too Many Requests`: Limite de taxa excedido (mitigado por intervalo entre chamadas, limite de concorrência e backoff exponencial).
  - `500 / 502 / 503 / 504`: Instabilidade temporária de upstream/gateway da Câmara.

#### 1.1.2 Deliberações e Votações da Proposição
- **Finalidade:** Extração da contagem total de votações registradas (`totalVotacoesCamara`) e síntese da deliberação principal em plenário ou comissão (`ultimaVotacaoCamara`).
- **Rota:** `GET https://dadosabertos.camara.leg.br/api/v2/proposicoes/{id}/votacoes`
- **Método:** `GET`
- **Parâmetros de Rota:**
  - `id` (inteiro): Identificador único da proposição na Câmara.
- **Respostas Esperadas:**
  - `200 OK`:
    ```json
    {
      "dados": [
        {
          "id": "2487436-168",
          "data": "2025-10-01",
          "siglaOrgao": "PLEN",
          "aprovacao": 1,
          "descricao": "Aprovada a Subemenda Substitutiva Global ao Projeto de Lei nº 1.087, de 2025, adotada pelo relator da Comissão Especial. Sim: 493; Total: 493."
        }
      ]
    }
    ```
  - `404 / 429 / 5xx`: Tratados com retries, backoff e preservação de fallback local.

---

### 1.2 Senado Federal & Congresso Nacional (Dados Abertos)

- **Finalidade:** Consulta de processos bicamerais, normas jurídicas sancionadas/promulgadas, emendas constitucionais e tramitação revisora ou originária no Senado.
- **Rota:** `GET https://legis.senado.leg.br/dadosabertos/processo/{id}`
- **Método:** `GET`
- **Parâmetros de Rota:**
  - `id` (inteiro): Identificador numérico do processo legislativo no Senado Federal (ex.: `8926350`, `1396298`).
- **Respostas Esperadas:**
  - `200 OK`:
    ```json
    {
      "id": 8926350,
      "identificacao": "PL 1087/2025",
      "casaIdentificadora": "SF",
      "situacaoAtual": "Transformado em Norma Jurídica",
      "tramitando": "Não",
      "normaGerada": {
        "descricao": "Lei nº 15.270 de 26/11/2025"
      },
      "conteudo": {
        "ementa": "Altera a legislação do imposto sobre a renda..."
      }
    }
    ```
  - `404 Not Found`: Processo legislativo não encontrado.
  - `500 / 502 / 503 / 504`: Instabilidade temporária do serviço tratada com retries.

---

### 1.3 Assembleias Legislativas Estaduais — SAPL / Interlegis e ALMG (9 UFs, 12 Propostas Estaduais)

#### 1.3.1 Rede SAPL / Interlegis (8 UFs: PI, PB, AM, TO, AC, AL, RO, RR)
- **Finalidade:** Consulta de normas jurídicas estaduais sancionadas e promulgadas nas Assembleias Legislativas de Piauí (`sapl.al.pi.leg.br`), Paraíba (`sapl.al.pb.leg.br`), Amazonas (`sapl.al.am.leg.br`), Tocantins (`sapl.al.to.leg.br`), Acre (`sapl.al.ac.leg.br`), Alagoas (`sapl.al.al.leg.br`), Rondônia (`sapl.al.ro.leg.br`) e Roraima (`sapl.al.rr.leg.br`).
- **Rota:** `GET https://sapl.al.{uf}.leg.br/api/norma/normajuridica/{id}/?format=json`
- **Método:** `GET`
- **Parâmetros de Rota:**
  - `uf` (string): Sigla do estado em minúsculas (`pi`, `pb`, `am`, `to`, `ac`, `al`, `ro`, `rr`).
  - `id` (inteiro): Identificador da norma jurídica no SAPL estadual (ex.: `7215`, `4143`, `13400`, `5473`, `5476`).
- **Respostas Esperadas:**
  - `200 OK`:
    ```json
    {
      "id": 4143,
      "__str__": "LEI ORDINARIA nº 10.115, de 17 de novembro de 2026",
      "data": "2026-11-17",
      "ementa": "Dispõe sobre proteção funcional aos empregados públicos da CASAL..."
    }
    ```
  - `404 Not Found`: Norma não localizada no SAPL estadual.
  - `5xx / Timeout`: Servidor estadual indisponível, tratado com retries e fallback local auditado.

#### 1.3.2 Assembleia Legislativa de Minas Gerais (ALMG — UF: MG)
- **Finalidade:** Consulta de projetos de lei estaduais em tramitação na ALMG.
- **Rota:** `GET https://dadosabertos.almg.gov.br/ws/proposicoes/{tipo}/{num}/{ano}?formato=json`
- **Método:** `GET`
- **Respostas Esperadas:**
  - `200 OK`:
    ```json
    {
      "resultado": {
        "listaItem": [
          {
            "id": 1450012,
            "situacao": "Em tramitação nas Comissões",
            "ementa": "Altera a Lei 18.030/2009, que dispõe sobre a distribuição da parcela da receita do produto da arrecadação do ICMS."
          }
        ]
      }
    }
    ```
  - `404 / 5xx`: Tratados com retries e fallback local.

---

### 1.4 Banco Central do Brasil — Multi-Séries SGS

- **Finalidade:** Coleta automatizada de séries macroeconômicas oficiais auditadas pelo Banco Central.
- **Rota:** `GET https://api.bcb.gov.br/dados/serie/bcdata.sgs.{codigo_serie}/dados/ultimos/1?formato=json`
- **Método:** `GET`
- **Séries Monitoradas:**
  - `1619`: Salário Mínimo nacional vigente (`salarioMinimoBCB`)
  - `24369`: Taxa de Desocupação — PNAD Contínua mensalizada no SGS (`desocupacaoBCB`)
  - `13522`: Índice Nacional de Preços ao Consumidor Amplo — IPCA acumulado em 12 meses (`ipca12mBCB`)
  - `29037`: Endividamento das famílias com o Sistema Financeiro Nacional em relação à renda acumulada em 12 meses (`endividamentoFamiliasBCB`)
- **Respostas Esperadas:**
  - `200 OK`:
    ```json
    [
      {
        "data": "01/12/2026",
        "valor": "1621.00"
      }
    ]
    ```
  - `404 / 5xx / Timeout`: Preserva o último indicador oficial válido sem interromper a sincronização.

---

### 1.5 IBGE — API de Agregados v3 (PNAD Contínua)

- **Finalidade:** Consulta de indicadores sociais e de mercado de trabalho nacional diretamente do SIDRA/IBGE.
- **Rotas:**
  1. **Taxa de Desocupação Trimestral (`desocupacaoPNAD`):**
     `GET https://servicodados.ibge.gov.br/api/v3/agregados/6381/periodos/-1/variaveis/4099?localidades=N1[all]`
  2. **Índice de Gini do Rendimento Domiciliar per Capita (`giniPNAD`):**
     `GET https://servicodados.ibge.gov.br/api/v3/agregados/7435/periodos/-1/variaveis/10681?localidades=N1[all]`
- **Método:** `GET`
- **Segurança TLS:** Validada com o certificado intermediário oficial `data/certs/ibge-intermediate.pem` carregado em `pipeline/http_util.py`.
- **Respostas Esperadas:**
  - `200 OK`:
    ```json
    [
      {
        "id": "4099",
        "variavel": "Taxa de desocupação, na semana de referência, das pessoas de 14 anos ou mais de idade",
        "unidade": "%",
        "resultados": [
          {
            "series": [
              {
                "localidade": { "id": "1", "nome": "Brasil" },
                "serie": { "202610": "5.1" }
              }
            ]
          }
        ]
      }
    ]
    ```
  - `4xx / 5xx / Timeout`: Preserva o valor anterior registrado em `propostas.json`.

---

### 1.6 Transferegov — Execução Descentralizada Federal (TED)

- **Finalidade:** Monitoramento de planos de ação ativos de Termos de Execução Descentralizada (TED) do Governo Federal voltados à ciência, tecnologia e educação superior.
- **Rota:** `GET https://api.transferegov.gestao.gov.br/ted/plano_acao?limit=5`
- **Método:** `GET`
- **Respostas Esperadas:**
  - `200 OK`:
    ```json
    [
      {
        "id_plano_acao": 3730,
        "id_programa": 3387,
        "sigla_unidade_descentralizada": "CNPq",
        "unidade_descentralizada": "Conselho Nacional de Desenvolvimento Científico e Tecnológico"
      }
    ]
    ```
  - `4xx / 5xx / Timeout`: Preserva o último indicador válido em `indicadoresOficiais.transferegovTed`.

---

### 1.7 Ministério da Saúde — DataSUS (CNES)

- **Finalidade:** Verificação de disponibilidade operacional e amostragem de estabelecimentos de saúde ativos no Cadastro Nacional de Estabelecimentos de Saúde (CNES).
- **Rota:** `GET https://apidadosabertos.saude.gov.br/cnes/estabelecimentos?limit=1&offset=0`
- **Método:** `GET`
- **Respostas Esperadas:**
  - `200 OK`:
    ```json
    {
      "estabelecimentos": [
        {
          "codigo_cnes": 19,
          "descricao_esfera_administrativa": "MUNICIPAL"
        }
      ]
    }
    ```
  - `4xx / 5xx / Timeout`: Preserva o último estado válido em `indicadoresOficiais.datasusCnes`.

---

## 2. Endpoints Internos da Aplicação (`web/app/api/propostas/route.ts`)

### 2.1 `GET /api/propostas`
- **Finalidade:** Retorna o conjunto consolidado das 28 propostas monitoradas e os indicadores oficiais, revalidando dados ao vivo com controle de concorrência (máximo de 4 requisições simultâneas), timeout individual de 8s, retry com backoff em `429`/`5xx` e recálculo íntegro de `sha256Verificacao` via `node:crypto`. Em caso de falha externa, faz fallback transparente para o snapshot auditado de `web/public/data/propostas.json`.
- **Método:** `GET`
- **Cache / ISR:** `revalidate = 3600` (1 hora).
- **Headers de Entrada:** Nenhum header de autenticação exigido (consulta pública de dados abertos).
- **Payload de Entrada:** Nenhum.
- **Respostas:**
  - `200 OK`: Objeto `PropostasPayload` completo (ver Seção 3.1).
  - `500 Internal Server Error`: Erro inesperado de leitura do snapshot estático local.

### 2.2 `POST /api/propostas`
- **Finalidade:** Atualização administrativa interna de status, progresso ou marco verificável de uma proposta específica, recalculando o `sha256Verificacao`.
- **Método:** `POST`
- **Headers Obrigatórios:**
  - `Content-Type: application/json`
  - `x-vovira-key: <VOVIRA_ADMIN_KEY>` (segredo em variável de ambiente do servidor)
- **Payload de Entrada:**
  ```json
  {
    "id": "escala-6x1",
    "status": "andamento",
    "progresso": 75,
    "metaIndicador": "EC 141/2026 aprovada e regulamentação setorial em andamento.",
    "overrideManual": true
  }
  ```
- **Respostas e Códigos de Erro:**
  - `200 OK`: `{ "ok": true, "proposta": PropostaItem, "atualizadoEm": string }`
  - `400 Bad Request`: `{ "erro": "Campo 'id' da proposta é obrigatório." }`
  - `403 Forbidden`: `{ "erro": "Acesso restrito ao administrador interno (VOVIRA_ADMIN_KEY)." }`
  - `404 Not Found`: `{ "erro": "Proposta '<id>' não encontrada." }`

---

## 3. Contrato do Dataset `web/public/data/propostas.json`

### 3.1 Interface TypeScript Completa (`PropostasPayload`)

```typescript
export interface SerieBCB {
  data: string;                         // Data de referência DD/MM/YYYY (ex.: "01/12/2026")
  valor: string;                        // Valor numérico em string (ex.: "1621.00", "5.1")
}

export interface SeriePNAD {
  periodo: string;                      // Código do período IBGE (ex.: "202610" ou "2025")
  valor: string;                        // Valor numérico em string (ex.: "5.1", "0.511")
}

export interface IndicadoresOficiais {
  salarioMinimoBCB?: SerieBCB;          // BCB SGS 1619 — Salário Mínimo nacional vigente
  desocupacaoBCB?: SerieBCB;            // BCB SGS 24369 — Taxa de desocupação (%)
  ipca12mBCB?: SerieBCB;                // BCB SGS 13522 — IPCA acumulado 12 meses (%)
  endividamentoFamiliasBCB?: SerieBCB;  // BCB SGS 29037 — Endividamento das famílias SFN (%)
  desocupacaoPNAD?: SeriePNAD;          // IBGE Agregado 6381 / Variável 4099 — Desocupação trimestral
  giniPNAD?: SeriePNAD;                 // IBGE Agregado 7435 / Variável 10681 — Índice de Gini
  transferegovTed?: {
    amostraAtiva: number;               // Quantidade de planos de ação retornados na amostra
    orgaoDestaque: string;              // Sigla da unidade descentralizada em destaque (ex.: "CNPq")
  };
  datasusCnes?: {
    ativo: boolean;                     // Disponibilidade confirmada na API CNES/DataSUS
    amostraCodigoCnes: number | string; // Código CNES de estabelecimento validado na amostra
  };
}

export interface ApiAgrupada {
  id:
    | "senado-congresso"
    | "camara-federal"
    | "assembleias-estaduais"
    | "bcb-sgs"
    | "ibge-pnad"
    | "transferegov-ted"
    | "datasus-cnes";
  nome: string;
  esfera: "Nacional" | "Estadual";
  endpointBase: string;
  docsUrl: string;                      // URL oficial HTTPS sob domínio .leg.br ou .gov.br
  descricao: string;
}

export interface PropostasPayload {
  atualizadoEm: string;                 // ISO 8601 UTC (ex.: "2026-12-01T18:00:00Z")
  metodoAtualizacao: string;            // Descrição das fontes oficiais agregadas
  indicadoresOficiais: IndicadoresOficiais;
  apisAgrupadas: ApiAgrupada[];         // 7 redes oficiais integradas
  propostas: PropostaItem[];            // 28 propostas (16 nacionais + 12 estaduais)
}

export interface PropostaItem {
  id: string;                           // Identificador textual canônico (slug)
  num: string;                          // Numeração de exibição ("01".."28")
  esfera: "nacional" | "estadual";      // Abrangência federativa
  uf: string;                           // "BR" ou sigla da UF ("PI","PB","AM","TO","MG","AC","AL","RO","RR")
  casaLegislativa: string;              // Casa do poder legislativo competente
  titulo: string;                       // Título legível da proposta
  eixo:
    | "Economia e Trabalho"
    | "Social e Saúde"
    | "Educação e Ciência"
    | "Clima e Amazônia"
    | "Democracia e Soberania";
  status: "cumprida" | "andamento" | "nao_iniciada";
  progresso: number;                    // Percentual de 0 a 100
  regraAutomatica: "legislativa" | "hibrida" | "estadual_sapl" | "estadual_almg";
  progressoExecucao?: number;           // Percentual operacional (quando regra hibrida)
  overrideManual: boolean;              // Flag indicando trava manual de cálculo
  promessa: string;                     // Texto da promessa/diretriz original
  metaIndicador: string;                // Marco auditável verificável
  fonteAcompanhamento: string;          // Órgãos responsáveis pelo monitoramento
  camaraId?: number;                    // ID na API da Câmara dos Deputados (nacionais)
  senadoId?: number;                    // ID na API do Senado Federal (nacionais)
  apiEstadualUrl?: string;              // URL direta na API da Assembleia Estadual (estaduais)
  proposicaoCodigo?: string;            // Código legislativo oficial (ex.: "PL 1087/2025")
  urlFonte: string;                     // URL pública para consulta cidadã da tramitação
  urlSenado?: string;                   // URL pública do processo no Senado Federal
  situacaoCamara: string;               // Situação oficial extraída da API da Câmara/AL
  situacaoSenado?: string;              // Situação oficial extraída da API do Senado
  normaGerada?: string;                 // Lei, Decreto ou Emenda Constitucional sancionada
  ultimaTramitacao: string;             // Último despacho ou estágio processual
  dataUltimaTramitacao?: string;        // Data no formato YYYY-MM-DD
  ementaOficial?: string;               // Ementa jurídica oficial extraída dos dados abertos
  totalVotacoesCamara?: number;         // Total de deliberações registradas na Câmara
  ultimaVotacaoCamara?: string;         // Resumo truncado (até 150 chars) da deliberação de destaque
  urlVotacoesCamara?: string;           // Endpoint oficial de votações da proposição na Câmara
  sha256Verificacao: string;            // Hash SHA-256 criptográfico para garantia de veracidade
}
```

---

### 3.2 Regra Canônica de Verificação Criptográfica de Integridade (`sha256Verificacao`)

O campo `sha256Verificacao` de cada item em `propostas` é calculado exclusivamente pela concatenação dos **11 campos canônicos** abaixo separados por `|` em codificação UTF-8:

```python
campos = (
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
)
chave = "|".join(str(p.get(k, "")) for k in campos)
hash_sha256 = hashlib.sha256(chave.encode("utf-8")).hexdigest()
```

Qualquer alteração nesses 11 campos exige o recálculo imediato de `sha256Verificacao` tanto no pipeline Python (`pipeline/03_update_propostas.py`) quanto na rota Node.js (`web/app/api/propostas/route.ts`). O auditor `pipeline/04_verify_veracidade.py` e a suíte `web/lib/propostas.test.ts` validam 100% dos hashes contra adulterações.
