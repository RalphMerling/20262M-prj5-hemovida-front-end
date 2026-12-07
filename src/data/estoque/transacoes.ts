
// ======================================================
// HEMOVIDA - MS2 ESTOQUE
// Base compartilhada de transações simuladas
// ======================================================

import {
  obterDataHoje,
  adicionarDias,
  formatarData,
  normalizarTexto,
  pesquisaPorTipoSanguineo,
  criarBolsasSimuladas,
  criarNovaBolsa,
  obterDataColetaBolsa,
  aplicarMovimentacoesEstoque,
  consultarBolsasParaDescarte,
  buscarBolsaPorId,
  calcularStatusBolsa,
  dataValida,
  DIAS_VALIDADE_BOLSA,
  VOLUME_PADRAO_BOLSA,
  type Bolsa,
  type TipoSanguineo,
  type MovimentacaoEstoque,
} from "./bolsas";

import {
  obterIdsBolsasReservadas,
  bolsaReservadaEmSolicitacao,
} from "./reservas";

// ======================================================
// TIPOS DE DADOS
// ======================================================

export type TipoTransacao =
  | "Entrada por doação"
  | "Saída para Hospital"
  | "Saída por descarte";

export type StatusTransacao =
  | "Entregue"
  | "Pendente"
  | "Cancelada";

export type TipoMovimentacao = "Entrada" | "Saída";

export type FiltroTipo = "Todas" | TipoTransacao;

export type TipoNovaTransacao =
  | "Entrada por doação"
  | "Saída por descarte";

export type BolsaTransacao = {
  id: string;
  tipoSanguineo: TipoSanguineo;
  volume: number;
  coleta: string;
  entrada: string;
  validade: string;
};

export type Transacao = {
  id: string;
  data: string;
  tipo: TipoTransacao;
  movimentacao: TipoMovimentacao;
  status: StatusTransacao;
  bolsa: string;
  tipoSanguineo: TipoSanguineo;
  bolsas: BolsaTransacao[];
  doadorId: string | null;
  solicitante: string;
  hospital: string;
  responsavel: string;
  observacoes: string;
};

export type DadosBolsaNovaTransacao = {
  id: string;
  tipoSanguineo: TipoSanguineo;
  volume: number;
};

export type DadosNovaTransacao = {
  tipo: TipoNovaTransacao;
  dataColeta?: string;
  doadorId?: string;
  bolsas: DadosBolsaNovaTransacao[];
  observacoes: string;
  responsavel: string;
};

export type ResultadoNovaTransacao =
  | {
      sucesso: true;
      transacao: Transacao;
    }
  | {
      sucesso: false;
      erro: string;
    };

export type DadosEdicaoTransacao = {
  doadorId?: string;
  solicitante?: string;
  hospital?: string;
  observacoes?: string;
};

export type ResumoTransacoes = {
  total: number;
  entradas: number;
  saidas: number;
  entregues: number;
  pendentes: number;
  canceladas: number;
};

export type MovimentoBolsa = {
  data: string;
  descricao: string;
  transacao: string;
  responsavel: string;
};

type AlteracaoTransacao = {
  status?: "Cancelada";
  doadorId?: string;
  solicitante?: string;
  hospital?: string;
  observacoes?: string;
};

type AlteracoesTransacoes = Record<
  string,
  AlteracaoTransacao
>;

type EstadoTransacoes = {
  dataBase: string;
  alteracoes: AlteracoesTransacoes;
  novas: Transacao[];
};

// ======================================================
// ARMAZENAMENTO DA SIMULAÇÃO
// ======================================================

const CHAVE_TRANSACOES =
  "hemovida.ms2.transacoes.estado.v2";

const CHAVE_TRANSACOES_ANTIGA =
  "hemovida.ms2.transacoes.alteracoes.v1";

export const EVENTO_TRANSACOES_ALTERADAS =
  "hemovida:ms2:transacoes-alteradas";

// ======================================================
// HOSPITAIS E RESPONSÁVEIS SIMULADOS
// ======================================================

const hospitais = [
  "Hospital Municipal Pedro II",
  "Hospital Municipal Souza Aguiar",
  "Hospital Municipal Miguel Couto",
  "Hospital Municipal Salgado Filho",
  "Hospital Municipal Lourenço Jorge",
];

const responsaveis = [
  "Maria da Silva",
  "Joaquim Ramos",
  "Ana Oliveira",
  "Carlos Santos",
  "Fernanda Costa",
];

// ======================================================
// FUNÇÕES AUXILIARES
// ======================================================

function gerarId(
  prefixo: string,
  numero: number
): string {
  return `${prefixo}-${String(numero).padStart(3, "0")}`;
}

function normalizarId(id: string): string {
  return id.trim().toUpperCase();
}

function converterBolsa(
  bolsa: Bolsa
): BolsaTransacao {
  return {
    id: bolsa.id,
    tipoSanguineo: bolsa.tipo,
    volume: bolsa.volume,
    coleta: obterDataColetaBolsa(bolsa),
    entrada: bolsa.entrada,
    validade: bolsa.validade,
  };
}

function converterParaEstoque(
  bolsa: BolsaTransacao,
  dataReferencia: string
): Bolsa {
  return {
    id: bolsa.id,
    tipo: bolsa.tipoSanguineo,
    volume: bolsa.volume,
    coleta: bolsa.coleta,
    entrada: bolsa.entrada,
    validade: bolsa.validade,

    status: calcularStatusBolsa(
      bolsa.validade,
      false,
      dataReferencia
    ),
  };
}

// ======================================================
// CRIAR TRANSAÇÃO SIMULADA
// ======================================================

function criarTransacao(
  numero: number,
  bolsa: BolsaTransacao,
  data: string,
  tipo: TipoTransacao,
  status: StatusTransacao,
  doadorId: string | null = null
): Transacao {
  const ehEntrada =
    tipo === "Entrada por doação";

  const ehSaidaHospital =
    tipo === "Saída para Hospital";

  return {
    id: gerarId("TR", numero),
    data,
    tipo,

    movimentacao: ehEntrada
      ? "Entrada"
      : "Saída",

    status,
    bolsa: bolsa.id,
    tipoSanguineo: bolsa.tipoSanguineo,
    bolsas: [bolsa],

    doadorId: ehEntrada
      ? doadorId
      : null,

    solicitante: ehSaidaHospital
      ? "João da Silva"
      : "—",

    hospital: ehSaidaHospital
      ? hospitais[(numero - 1) % hospitais.length]
      : "—",

    responsavel:
      responsaveis[(numero - 1) % responsaveis.length],

    observacoes:
      tipo === "Saída por descarte"
        ? "Descarte simulado de bolsa vencida."
        : "",
  };
}

// ======================================================
// ORDENAR TRANSAÇÕES
// ======================================================

function ordenarTransacoes(
  transacoes: readonly Transacao[]
): Transacao[] {
  return [...transacoes].sort(
    (a, b) =>
      b.data.localeCompare(a.data) ||
      b.id.localeCompare(
        a.id,
        "pt-BR",
        { numeric: true }
      )
  );
}

// ======================================================
// GERAR TRANSAÇÕES INICIAIS SIMULADAS
//
// Preserva as 46 bolsas originais e as seis
// bolsas históricas.
// ======================================================

export function criarTransacoesSimuladas(
  dataReferencia: string
): Transacao[] {
  const bolsas =
    criarBolsasSimuladas(dataReferencia);

  const transacoes: Transacao[] = [];

  let contador = 0;

  // ENTRADAS DAS BOLSAS INICIAIS

  bolsas.forEach((bolsa, indice) => {
    contador++;

    transacoes.push(
      criarTransacao(
        contador,
        converterBolsa(bolsa),
        bolsa.entrada,
        "Entrada por doação",
        "Entregue",
        gerarId("DOA", indice + 1)
      )
    );
  });

  // BOLSAS HISTÓRICAS

  const configuracaoHistorica: {
    tipo: TipoSanguineo;
    diasEntrada: number;
  }[] = [
    { tipo: "O+", diasEntrada: 1 },
    { tipo: "A+", diasEntrada: 2 },
    { tipo: "B+", diasEntrada: 7 },
    { tipo: "O-", diasEntrada: 10 },
    { tipo: "AB-", diasEntrada: 35 },
    { tipo: "B-", diasEntrada: 38 },
  ];

  const bolsasHistoricas: BolsaTransacao[] =
    configuracaoHistorica.map((item, indice) => {
      const entrada = adicionarDias(
        dataReferencia,
        -item.diasEntrada
      );

      return {
        id: gerarId(
          "BOL-H",
          indice + 1
        ).replace("BOL-H-", "BOL-H"),

        tipoSanguineo: item.tipo,
        volume: VOLUME_PADRAO_BOLSA,

        coleta: adicionarDias(
          entrada,
          -1
        ),

        entrada,

        validade: adicionarDias(
          entrada,
          DIAS_VALIDADE_BOLSA
        ),
      };
    });

  // ENTRADAS E SAÍDAS HISTÓRICAS

  bolsasHistoricas.forEach((bolsa, indice) => {
    contador++;

    transacoes.push(
      criarTransacao(
        contador,
        bolsa,
        bolsa.entrada,
        "Entrada por doação",
        "Entregue",
        gerarId("DOA-H", indice + 1)
      )
    );

    contador++;

    const descarte = indice >= 4;

    const dataSaida =
      indice < 2
        ? dataReferencia
        : descarte
          ? adicionarDias(bolsa.validade, 1)
          : adicionarDias(bolsa.entrada, 2);

    transacoes.push(
      criarTransacao(
        contador,
        bolsa,
        dataSaida,
        descarte
          ? "Saída por descarte"
          : "Saída para Hospital",
        "Entregue"
      )
    );
  });

  // SAÍDAS PENDENTES PARA HOSPITAIS

  const bolsasParaHospital = bolsas
    .filter(
      (bolsa) =>
        bolsa.status === "Disponível" ||
        bolsa.status === "A vencer"
    )
    .slice(0, 2);

  bolsasParaHospital.forEach((bolsa) => {
    contador++;

    transacoes.push(
      criarTransacao(
        contador,
        converterBolsa(bolsa),
        dataReferencia,
        "Saída para Hospital",
        "Pendente"
      )
    );
  });

  // SAÍDA PENDENTE POR DESCARTE

  const bolsaParaDescarte =
    bolsas.find(
      (bolsa) => bolsa.status === "Vencida"
    );

  if (bolsaParaDescarte) {
    contador++;

    transacoes.push(
      criarTransacao(
        contador,
        converterBolsa(bolsaParaDescarte),
        dataReferencia,
        "Saída por descarte",
        "Pendente"
      )
    );
  }

  // TRANSAÇÕES CANCELADAS

  const bolsasCanceladas = bolsas
    .filter(
      (bolsa) => bolsa.status === "Disponível"
    )
    .slice(0, 2);

  bolsasCanceladas.forEach((bolsa, indice) => {
    contador++;

    const dataCancelada = adicionarDias(
      dataReferencia,
      -(indice + 1)
    );

    transacoes.push(
      criarTransacao(
        contador,
        converterBolsa(bolsa),
        dataCancelada < bolsa.entrada
          ? bolsa.entrada
          : dataCancelada,
        "Saída para Hospital",
        "Cancelada"
      )
    );
  });

  return ordenarTransacoes(transacoes);
}

// ======================================================
// DOAÇÕES COMPLEMENTARES DA DEMONSTRAÇÃO
//
// IDs fixos, independentes da data-base da sessão.
//
// Cada doação representa uma entrada de uma bolsa.
//
// Os registros somente ficam disponíveis quando
// a respectiva data é alcançada.
// ======================================================

const PLANO_DOACOES: {
  data: string;
  quantidade: number;
}[] = [
  { data: "2026-12-01", quantidade: 3 },
  { data: "2026-12-02", quantidade: 5 },
  { data: "2026-12-03", quantidade: 2 },
  { data: "2026-12-04", quantidade: 4 },
  { data: "2026-12-05", quantidade: 3 },
  { data: "2026-12-06", quantidade: 5 },
  { data: "2026-12-07", quantidade: 4 },
  { data: "2026-12-08", quantidade: 6 },
];

const TIPOS_DOACOES: TipoSanguineo[] = [
  "O+",
  "A+",
  "B+",
  "O-",
  "A-",
  "AB+",
  "B-",
  "AB-",
];

// ======================================================
// GERAR DOAÇÕES COMPLEMENTARES
//
// IDs reservados:
//
// Bolsas: BOL-1001 até BOL-1032
// Transações: TR-1001 até TR-1032
// Doadores: DOA-1001 até DOA-1032
//
// Não altera os identificadores anteriores.
// ======================================================

function criarDoacoesComplementares(): Transacao[] {
  let indice = 0;

  return PLANO_DOACOES.flatMap(
    ({ data, quantidade }) =>
      Array.from(
        { length: quantidade },
        () => {
          const numero = 1001 + indice;

          const tipo =
            TIPOS_DOACOES[
              indice % TIPOS_DOACOES.length
            ];

          indice++;

          const bolsa = criarNovaBolsa(
            {
              id: gerarId("BOL", numero),
              tipo,
              volume: VOLUME_PADRAO_BOLSA,
              coleta: data,
            },
            data
          );

          return criarTransacao(
            numero,
            converterBolsa(bolsa),
            data,
            "Entrada por doação",
            "Entregue",
            gerarId("DOA", numero)
          );
        }
      )
  );
}

// ======================================================
// OBTER DOAÇÕES COMPLEMENTARES ATÉ A DATA ATUAL
//
// Não duplica IDs eventualmente utilizados por
// registros manuais anteriores.
//
// Não exclui a entrada de uma bolsa que tenha
// sido posteriormente descartada.
// ======================================================

function obterDoacoesComplementares(
  estado: EstadoTransacoes,
  dataReferencia: string
): Transacao[] {
  const idsTransacoesManuais = new Set(
    estado.novas.map(
      (transacao) =>
        normalizarId(transacao.id)
    )
  );

  const idsBolsasManuais = new Set(
    estado.novas
      .filter(
        (transacao) =>
          transacao.movimentacao === "Entrada"
      )
      .flatMap(
        (transacao) =>
          transacao.bolsas.map(
            (bolsa) =>
              normalizarId(bolsa.id)
          )
      )
  );

  return criarDoacoesComplementares().filter(
    (transacao) =>
      transacao.data <= dataReferencia &&
      !idsTransacoesManuais.has(transacao.id) &&
      !idsBolsasManuais.has(transacao.bolsa)
  );
}

// ======================================================
// CRIAR ESTADO INICIAL
// ======================================================

function criarEstadoInicial(
  dataReferencia: string
): EstadoTransacoes {
  return {
    dataBase: dataReferencia,
    alteracoes: {},
    novas: [],
  };
}

// ======================================================
// LER ESTADO ARMAZENADO NA SESSÃO
// ======================================================

function lerEstadoTransacoes(
  dataReferencia: string
): EstadoTransacoes {
  const estadoInicial =
    criarEstadoInicial(dataReferencia);

  if (typeof window === "undefined") {
    return estadoInicial;
  }

  try {
    const dados =
      window.sessionStorage.getItem(
        CHAVE_TRANSACOES
      );

    if (dados) {
      const estado =
        JSON.parse(dados) as Partial<EstadoTransacoes>;

      if (
        !estado ||
        typeof estado.dataBase !== "string" ||
        !dataValida(estado.dataBase) ||
        !estado.alteracoes ||
        typeof estado.alteracoes !== "object" ||
        Array.isArray(estado.alteracoes) ||
        !Array.isArray(estado.novas)
      ) {
        return estadoInicial;
      }

      return {
        dataBase: estado.dataBase,
        alteracoes: estado.alteracoes,
        novas: estado.novas,
      };
    }

    // Compatibilidade com a versão anterior.

    const dadosAntigos =
      window.sessionStorage.getItem(
        CHAVE_TRANSACOES_ANTIGA
      );

    if (dadosAntigos) {
      const alteracoes: unknown =
        JSON.parse(dadosAntigos);

      if (
        alteracoes &&
        typeof alteracoes === "object" &&
        !Array.isArray(alteracoes)
      ) {
        return {
          ...estadoInicial,
          alteracoes:
            alteracoes as AlteracoesTransacoes,
        };
      }
    }

    return estadoInicial;
  } catch {
    return estadoInicial;
  }
}

// ======================================================
// SALVAR ESTADO DA SIMULAÇÃO
// ======================================================

function salvarEstadoTransacoes(
  estado: EstadoTransacoes
): boolean {
  if (typeof window === "undefined") {
    return false;
  }

  try {
    window.sessionStorage.setItem(
      CHAVE_TRANSACOES,
      JSON.stringify(estado)
    );

    window.dispatchEvent(
      new Event(EVENTO_TRANSACOES_ALTERADAS)
    );

    return true;
  } catch {
    return false;
  }
}

// ======================================================
// APLICAR ALTERAÇÕES EM UMA TRANSAÇÃO
// ======================================================

function aplicarAlteracaoTransacao(
  transacao: Transacao,
  alteracao: AlteracaoTransacao | undefined
): Transacao {
  if (
    !alteracao ||
    transacao.status !== "Pendente"
  ) {
    return transacao;
  }

  const ehEntrada =
    transacao.tipo === "Entrada por doação";

  const ehSaidaHospital =
    transacao.tipo === "Saída para Hospital";

  return {
    ...transacao,

    status:
      alteracao.status === "Cancelada"
        ? "Cancelada"
        : transacao.status,

    doadorId:
      ehEntrada &&
      typeof alteracao.doadorId === "string"
        ? alteracao.doadorId
        : transacao.doadorId,

    solicitante:
      ehSaidaHospital &&
      typeof alteracao.solicitante === "string"
        ? alteracao.solicitante
        : transacao.solicitante,

    hospital:
      ehSaidaHospital &&
      typeof alteracao.hospital === "string"
        ? alteracao.hospital
        : transacao.hospital,

    observacoes:
      typeof alteracao.observacoes === "string"
        ? alteracao.observacoes
        : transacao.observacoes,
  };
}

// ======================================================
// COMBINAR TRANSAÇÕES
//
// Inclui:
// - Transações originais.
// - Doações complementares até a data atual.
// - Transações cadastradas manualmente.
// - Alterações e cancelamentos.
// ======================================================

function montarTransacoes(
  estado: EstadoTransacoes,
  dataReferencia: string
): Transacao[] {
  const transacoesOriginais =
    criarTransacoesSimuladas(
      estado.dataBase
    );

  const todasTransacoes = [
    ...transacoesOriginais,

    ...obterDoacoesComplementares(
      estado,
      dataReferencia
    ),

    ...estado.novas,
  ];

  const transacoesAtualizadas =
    todasTransacoes.map(
      (transacao) =>
        aplicarAlteracaoTransacao(
          transacao,
          estado.alteracoes[transacao.id]
        )
    );

  return ordenarTransacoes(
    transacoesAtualizadas
  );
}

// ======================================================
// OBTER TODAS AS TRANSAÇÕES
// ======================================================

export function obterTransacoes(
  dataReferencia: string = obterDataHoje()
): Transacao[] {
  const estado =
    lerEstadoTransacoes(dataReferencia);

  return montarTransacoes(
    estado,
    dataReferencia
  );
}

// ======================================================
// OBTER MOVIMENTAÇÕES NOVAS DO ESTOQUE
//
// As doações complementares entram antes das
// movimentações cadastradas manualmente.
//
// Isso permite descartar uma bolsa complementar
// sem que ela reapareça no estoque.
// ======================================================

function obterMovimentacoesNovas(
  estado: EstadoTransacoes,
  dataReferencia: string
): MovimentacaoEstoque[] {
  const movimentacoes: MovimentacaoEstoque[] = [];

  const novasMovimentacoes = [
    ...obterDoacoesComplementares(
      estado,
      dataReferencia
    ),

    ...estado.novas,
  ];

  novasMovimentacoes.forEach((transacao) => {
    if (transacao.status !== "Entregue") {
      return;
    }

    if (transacao.movimentacao === "Entrada") {
      movimentacoes.push({
        tipo: "Entrada",

        bolsas: transacao.bolsas.map(
          (bolsa) =>
            converterParaEstoque(
              bolsa,
              dataReferencia
            )
        ),
      });
    } else {
      movimentacoes.push({
        tipo: "Saída",

        bolsas: transacao.bolsas.map(
          (bolsa) => ({
            id: bolsa.id,
          })
        ),
      });
    }
  });

  return movimentacoes;
}

// ======================================================
// CALCULAR ESTOQUE ATUALIZADO
// ======================================================

function montarEstoqueAtualizado(
  estado: EstadoTransacoes,
  dataReferencia: string
): Bolsa[] {
  const bolsasIniciais =
    criarBolsasSimuladas(
      estado.dataBase
    );

  const movimentacoes =
    obterMovimentacoesNovas(
      estado,
      dataReferencia
    );

  return aplicarMovimentacoesEstoque(
    bolsasIniciais,
    movimentacoes,
    dataReferencia
  );
}

export function obterEstoqueAtualizado(
  dataReferencia: string = obterDataHoje()
): Bolsa[] {
  const estado =
    lerEstadoTransacoes(dataReferencia);

  return montarEstoqueAtualizado(
    estado,
    dataReferencia
  );
}

// ======================================================
// BUSCAR TRANSAÇÃO PELO ID
// ======================================================

export function buscarTransacaoPorId(
  transacoes: readonly Transacao[],
  id: string
): Transacao | null {
  const idNormalizado =
    normalizarId(id);

  return (
    transacoes.find(
      (transacao) =>
        transacao.id === idNormalizado
    ) ?? null
  );
}

// ======================================================
// VERIFICAR SE UMA BOLSA EXISTE NO HISTÓRICO
// ======================================================

export function bolsaExisteNoHistorico(
  id: string,
  dataReferencia: string = obterDataHoje()
): boolean {
  const idNormalizado =
    normalizarId(id);

  const transacoes =
    obterTransacoes(dataReferencia);

  return transacoes.some(
    (transacao) =>
      transacao.bolsas.some(
        (bolsa) =>
          bolsa.id === idNormalizado
      )
  );
}

// ======================================================
// VERIFICAR TRANSAÇÃO PENDENTE
// ======================================================

export function bolsaPossuiTransacaoPendente(
  transacoes: readonly Transacao[],
  id: string
): boolean {
  const idNormalizado =
    normalizarId(id);

  return transacoes.some(
    (transacao) =>
      transacao.status === "Pendente" &&
      transacao.bolsas.some(
        (bolsa) =>
          bolsa.id === idNormalizado
      )
  );
}

// ======================================================
// OBTER BOLSAS ELEGÍVEIS PARA DESCARTE
//
// Exclui bolsas em uso, vinculadas a transações
// pendentes e reservadas para solicitações.
// ======================================================

export function obterBolsasParaDescarte(
  dataReferencia: string = obterDataHoje()
): Bolsa[] {
  const estado =
    lerEstadoTransacoes(dataReferencia);

  const estoque =
    montarEstoqueAtualizado(
      estado,
      dataReferencia
    );

  const transacoes =
    montarTransacoes(
      estado,
      dataReferencia
    );

  try {
    const bolsasReservadas = new Set(
      obterIdsBolsasReservadas()
    );

    return consultarBolsasParaDescarte(
      estoque
    ).filter(
      (bolsa) =>
        !bolsaPossuiTransacaoPendente(
          transacoes,
          bolsa.id
        ) &&
        !bolsasReservadas.has(
          normalizarId(bolsa.id)
        )
    );
  } catch {
    return [];
  }
}

// ======================================================
// BUSCAR BOLSA NO HISTÓRICO
// ======================================================

export function buscarBolsaNoHistorico(
  id: string,
  dataReferencia: string = obterDataHoje()
): BolsaTransacao | null {
  const idNormalizado =
    normalizarId(id);

  const transacoes =
    obterTransacoes(dataReferencia);

  for (const transacao of transacoes) {
    const bolsa =
      transacao.bolsas.find(
        (item) =>
          item.id === idNormalizado
      );

    if (bolsa) {
      return { ...bolsa };
    }
  }

  return null;
}

// ======================================================
// GERAR PRÓXIMO ID DE TRANSAÇÃO
//
// Preserva a sequência das transações manuais.
//
// Os IDs das doações complementares não podem
// ser reutilizados, mesmo antes de sua data.
// ======================================================

function gerarProximoIdTransacao(
  transacoes: readonly Transacao[]
): string {
  const idsPlanejados = new Set(
    criarDoacoesComplementares().map(
      (transacao) => transacao.id
    )
  );

  const idsUsados = new Set(
    transacoes.map(
      (transacao) => transacao.id
    )
  );

  const maiorNumero =
    transacoes.reduce(
      (maior, transacao) => {
        if (idsPlanejados.has(transacao.id)) {
          return maior;
        }

        const numero = Number(
          transacao.id.replace("TR-", "")
        );

        return Number.isSafeInteger(numero)
          ? Math.max(maior, numero)
          : maior;
      },
      0
    );

  let proximo = maiorNumero + 1;

  while (
    idsPlanejados.has(
      gerarId("TR", proximo)
    ) ||
    idsUsados.has(
      gerarId("TR", proximo)
    )
  ) {
    proximo++;
  }

  return gerarId("TR", proximo);
}

// ======================================================
// REGISTRAR NOVA TRANSAÇÃO
// ======================================================

export function registrarNovaTransacao(
  dados: DadosNovaTransacao,
  dataReferencia: string = obterDataHoje()
): ResultadoNovaTransacao {
  try {
    // VALIDAR DATA DE REFERÊNCIA

    if (!dataValida(dataReferencia)) {
      return {
        sucesso: false,
        erro: "Data da transação inválida.",
      };
    }

    const ehEntrada =
      dados.tipo === "Entrada por doação";

    const ehDescarte =
      dados.tipo === "Saída por descarte";

    if (!ehEntrada && !ehDescarte) {
      return {
        sucesso: false,
        erro: "Tipo de transação não permitido.",
      };
    }

    // VALIDAR BOLSAS

    if (dados.bolsas.length === 0) {
      return {
        sucesso: false,
        erro: "Adicione pelo menos uma bolsa.",
      };
    }

    const ids = dados.bolsas.map(
      (bolsa) =>
        normalizarId(bolsa.id)
    );

    if (new Set(ids).size !== ids.length) {
      return {
        sucesso: false,
        erro: "Existem bolsas duplicadas na transação.",
      };
    }

    // VALIDAR RESPONSÁVEL

    const responsavel =
      dados.responsavel.trim();

    if (!responsavel) {
      return {
        sucesso: false,
        erro:
          "Não foi possível identificar o usuário responsável.",
      };
    }

    // CARREGAR ESTADO

    const estado =
      lerEstadoTransacoes(dataReferencia);

    if (dataReferencia < estado.dataBase) {
      return {
        sucesso: false,
        erro:
          "A data da transação é anterior ao início da demonstração.",
      };
    }

    const transacoes =
      montarTransacoes(
        estado,
        dataReferencia
      );

    const estoque =
      montarEstoqueAtualizado(
        estado,
        dataReferencia
      );

    const bolsasTransacao: BolsaTransacao[] = [];

    const observacoes =
      dados.observacoes.trim();

    let doadorId: string | null = null;

    // ==================================================
    // ENTRADA POR DOAÇÃO
    // ==================================================

    if (ehEntrada) {
      const dataColeta =
        dados.dataColeta ?? "";

      doadorId =
        normalizarId(
          dados.doadorId ?? ""
        );

      if (!doadorId) {
        return {
          sucesso: false,
          erro: "Informe o ID do doador.",
        };
      }

      if (!/^[A-Z0-9-]+$/.test(doadorId)) {
        return {
          sucesso: false,
          erro: "Informe um ID de doador válido.",
        };
      }

      if (!dataValida(dataColeta)) {
        return {
          sucesso: false,
          erro: "Informe uma data de coleta válida.",
        };
      }

      if (dataColeta > dataReferencia) {
        return {
          sucesso: false,
          erro: "A data da coleta não pode ser futura.",
        };
      }

      for (const item of dados.bolsas) {
        const id =
          normalizarId(item.id);

        const existeNoHistorico =
          transacoes.some(
            (transacao) =>
              transacao.bolsas.some(
                (bolsa) =>
                  bolsa.id === id
              )
          );

        const existeNoEstoque =
          buscarBolsaPorId(
            estoque,
            id
          ) !== null;

        if (
          existeNoHistorico ||
          existeNoEstoque
        ) {
          return {
            sucesso: false,
            erro:
              `A bolsa ${id} já foi cadastrada ` +
              "anteriormente. O ID não pode ser reutilizado.",
          };
        }

        // Impede utilizar IDs de bolsas
        // complementares de datas futuras.

        if (
          criarDoacoesComplementares().some(
            (transacao) =>
              transacao.bolsa === id
          )
        ) {
          return {
            sucesso: false,
            erro:
              `O ID ${id} está reservado para outra bolsa.`,
          };
        }

        const novaBolsa =
          criarNovaBolsa(
            {
              id,
              tipo: item.tipoSanguineo,
              volume: item.volume,
              coleta: dataColeta,
            },
            dataReferencia
          );

        bolsasTransacao.push(
          converterBolsa(novaBolsa)
        );
      }
    }

    // ==================================================
    // SAÍDA POR DESCARTE
    // ==================================================

    if (ehDescarte) {
      if (!observacoes) {
        return {
          sucesso: false,
          erro:
            "Informe o motivo do descarte nas observações.",
        };
      }

      for (const item of dados.bolsas) {
        const id =
          normalizarId(item.id);

        const bolsa =
          buscarBolsaPorId(
            estoque,
            id
          );

        if (!bolsa) {
          return {
            sucesso: false,
            erro:
              `A bolsa ${id} não está mais no estoque.`,
          };
        }

        if (bolsa.status === "Em uso") {
          return {
            sucesso: false,
            erro:
              `A bolsa ${id} está em uso e não pode ser descartada.`,
          };
        }

        if (
          bolsaPossuiTransacaoPendente(
            transacoes,
            id
          )
        ) {
          return {
            sucesso: false,
            erro:
              `A bolsa ${id} está vinculada ` +
              "a uma transação pendente.",
          };
        }

        // VALIDAR RESERVA HOSPITALAR

        try {
          if (
            bolsaReservadaEmSolicitacao(id)
          ) {
            return {
              sucesso: false,
              erro:
                `A bolsa ${id} está reservada para uma ` +
                "solicitação hospitalar e não pode ser descartada.",
            };
          }
        } catch {
          return {
            sucesso: false,
            erro:
              "Não foi possível verificar as reservas das bolsas. " +
              "O descarte não foi registrado.",
          };
        }

        bolsasTransacao.push(
          converterBolsa(bolsa)
        );
      }
    }

    // ==================================================
    // CRIAR NOVA TRANSAÇÃO
    // ==================================================

    const primeiraBolsa =
      bolsasTransacao[0];

    if (!primeiraBolsa) {
      return {
        sucesso: false,
        erro: "Nenhuma bolsa válida foi informada.",
      };
    }

    const novaTransacao: Transacao = {
      id: gerarProximoIdTransacao(
        transacoes
      ),

      data: dataReferencia,
      tipo: dados.tipo,

      movimentacao: ehEntrada
        ? "Entrada"
        : "Saída",

      status: "Entregue",

      bolsa: primeiraBolsa.id,

      tipoSanguineo:
        primeiraBolsa.tipoSanguineo,

      bolsas: bolsasTransacao,

      doadorId,
      solicitante: "—",
      hospital: "—",
      responsavel,
      observacoes,
    };

    const novoEstado: EstadoTransacoes = {
      ...estado,

      novas: [
        ...estado.novas,
        novaTransacao,
      ],
    };

    // VALIDAR CONSISTÊNCIA DO ESTOQUE

    const estoqueAtualizado =
      montarEstoqueAtualizado(
        novoEstado,
        dataReferencia
      );

    const quantidadeEsperada =
      ehEntrada
        ? estoque.length +
          bolsasTransacao.length
        : estoque.length -
          bolsasTransacao.length;

    if (
      estoqueAtualizado.length !==
      quantidadeEsperada
    ) {
      return {
        sucesso: false,
        erro:
          "Não foi possível atualizar o estoque de forma consistente.",
      };
    }

    const salvo =
      salvarEstadoTransacoes(
        novoEstado
      );

    if (!salvo) {
      return {
        sucesso: false,
        erro:
          "Não foi possível salvar a transação na sessão do navegador.",
      };
    }

    return {
      sucesso: true,
      transacao: novaTransacao,
    };
  } catch (erro: unknown) {
    return {
      sucesso: false,

      erro:
        erro instanceof Error
          ? erro.message
          : "Erro ao registrar a transação.",
    };
  }
}

// ======================================================
// CONSULTAR TRANSAÇÕES POR DATA
// ======================================================

export function consultarTransacoesPorData(
  transacoes: readonly Transacao[],
  data: string
): Transacao[] {
  return transacoes.filter(
    (transacao) =>
      transacao.data === data
  );
}

export function consultarTransacoesHoje(
  transacoes: readonly Transacao[],
  dataReferencia: string = obterDataHoje()
): Transacao[] {
  return consultarTransacoesPorData(
    transacoes,
    dataReferencia
  );
}

// ======================================================
// CONSULTAR DOAÇÕES REALIZADAS NO MÊS
// ======================================================

export function consultarDoacoesDoMes(
  transacoes: readonly Transacao[],
  dataReferencia: string = obterDataHoje()
): Transacao[] {
  const mesAtual =
    dataReferencia.slice(0, 7);

  return transacoes.filter(
    (transacao) =>
      transacao.tipo === "Entrada por doação" &&
      transacao.status === "Entregue" &&
      transacao.doadorId !== null &&
      transacao.data.slice(0, 7) === mesAtual &&
      transacao.data <= dataReferencia
  );
}

// ======================================================
// CALCULAR DOADORES DISTINTOS NO MÊS
// ======================================================

export function calcularDoadoresDoMes(
  transacoes: readonly Transacao[],
  dataReferencia: string = obterDataHoje()
): number {
  const doacoes =
    consultarDoacoesDoMes(
      transacoes,
      dataReferencia
    );

  const doadores = new Set(
    doacoes.map(
      (transacao) =>
        normalizarId(
          transacao.doadorId ?? ""
        )
    )
  );

  doadores.delete("");

  return doadores.size;
}

// ======================================================
// CALCULAR RESUMO DAS TRANSAÇÕES
// ======================================================

export function calcularResumoTransacoes(
  transacoes: readonly Transacao[]
): ResumoTransacoes {
  return {
    total: transacoes.length,

    entradas: transacoes.filter(
      (transacao) =>
        transacao.movimentacao === "Entrada"
    ).length,

    saidas: transacoes.filter(
      (transacao) =>
        transacao.movimentacao === "Saída"
    ).length,

    entregues: transacoes.filter(
      (transacao) =>
        transacao.status === "Entregue"
    ).length,

    pendentes: transacoes.filter(
      (transacao) =>
        transacao.status === "Pendente"
    ).length,

    canceladas: transacoes.filter(
      (transacao) =>
        transacao.status === "Cancelada"
    ).length,
  };
}

// ======================================================
// AGRUPAR TRANSAÇÕES POR DATA
// ======================================================

export function agruparTransacoesPorData(
  transacoes: readonly Transacao[]
): {
  data: string;
  quantidade: number;
}[] {
  const agrupamento =
    new Map<string, number>();

  transacoes.forEach((transacao) => {
    const quantidadeAtual =
      agrupamento.get(transacao.data) ?? 0;

    agrupamento.set(
      transacao.data,
      quantidadeAtual + 1
    );
  });

  return Array.from(
    agrupamento.entries()
  )
    .map(
      ([data, quantidade]) => ({
        data,
        quantidade,
      })
    )
    .sort(
      (a, b) =>
        a.data.localeCompare(b.data)
    );
}

// ======================================================
// PESQUISAR TRANSAÇÕES
// ======================================================

export function pesquisarTransacoes(
  transacoes: readonly Transacao[],
  busca: string
): Transacao[] {
  const termo =
    normalizarTexto(busca);

  if (!termo) {
    return [...transacoes];
  }

  const tipoSanguineoExato =
    pesquisaPorTipoSanguineo(termo);

  return transacoes.filter((transacao) => {
    if (tipoSanguineoExato) {
      return transacao.bolsas.some(
        (bolsa) =>
          normalizarTexto(
            bolsa.tipoSanguineo
          ) === termo
      );
    }

    return (
      normalizarTexto(
        transacao.id
      ).includes(termo) ||

      normalizarTexto(
        transacao.tipo
      ).includes(termo) ||

      normalizarTexto(
        transacao.status
      ).includes(termo) ||

      normalizarTexto(
        transacao.solicitante
      ).includes(termo) ||

      normalizarTexto(
        transacao.hospital
      ).includes(termo) ||

      normalizarTexto(
        transacao.responsavel
      ).includes(termo) ||

      normalizarTexto(
        transacao.doadorId ?? ""
      ).includes(termo) ||

      normalizarTexto(
        transacao.observacoes ?? ""
      ).includes(termo) ||

      formatarData(
        transacao.data
      ).includes(termo) ||

      transacao.data.includes(termo) ||

      transacao.bolsas.some(
        (bolsa) =>
          normalizarTexto(
            bolsa.id
          ).includes(termo) ||

          normalizarTexto(
            bolsa.tipoSanguineo
          ).includes(termo)
      )
    );
  });
}

// ======================================================
// CONSULTAR HISTÓRICO DA BOLSA
// ======================================================

export function consultarHistoricoBolsa(
  transacoes: readonly Transacao[],
  idBolsa: string
): MovimentoBolsa[] {
  const idNormalizado =
    normalizarId(idBolsa);

  return transacoes
    .filter(
      (transacao) =>
        transacao.status === "Entregue" &&
        transacao.bolsas.some(
          (bolsa) =>
            bolsa.id === idNormalizado
        )
    )
    .sort(
      (a, b) =>
        a.data.localeCompare(b.data) ||
        a.id.localeCompare(
          b.id,
          "pt-BR",
          { numeric: true }
        )
    )
    .map(
      (transacao) => ({
        data: transacao.data,

        descricao:
          transacao.tipo === "Entrada por doação"
            ? "Entrada no estoque"
            : transacao.tipo,

        transacao: transacao.id,
        responsavel: transacao.responsavel,
      })
    );
}

// ======================================================
// ATUALIZAR TRANSAÇÃO PENDENTE
// ======================================================

export function atualizarTransacao(
  id: string,
  dados: DadosEdicaoTransacao,
  dataReferencia: string = obterDataHoje()
): boolean {
  const estado =
    lerEstadoTransacoes(dataReferencia);

  const transacoes =
    montarTransacoes(
      estado,
      dataReferencia
    );

  const transacao =
    buscarTransacaoPorId(
      transacoes,
      id
    );

  if (
    !transacao ||
    transacao.status !== "Pendente"
  ) {
    return false;
  }

  const ehEntrada =
    transacao.tipo === "Entrada por doação";

  const ehSaidaHospital =
    transacao.tipo === "Saída para Hospital";

  const ehDescarte =
    transacao.tipo === "Saída por descarte";

  if (
    !ehEntrada &&
    !ehSaidaHospital &&
    !ehDescarte
  ) {
    return false;
  }

  if (
    !ehEntrada &&
    dados.doadorId !== undefined
  ) {
    return false;
  }

  if (
    !ehSaidaHospital &&
    (
      dados.solicitante !== undefined ||
      dados.hospital !== undefined
    )
  ) {
    return false;
  }

  const alteracao: AlteracaoTransacao = {};

  // EDITAR ENTRADA POR DOAÇÃO

  if (ehEntrada) {
    const doadorId =
      normalizarId(
        dados.doadorId ??
        transacao.doadorId ??
        ""
      );

    if (
      !doadorId ||
      !/^[A-Z0-9-]+$/.test(doadorId)
    ) {
      return false;
    }

    alteracao.doadorId = doadorId;
  }

  // EDITAR SAÍDA PARA HOSPITAL

  if (ehSaidaHospital) {
    const solicitante = (
      dados.solicitante ??
      transacao.solicitante
    ).trim();

    const hospital = (
      dados.hospital ??
      transacao.hospital
    ).trim();

    if (
      !solicitante ||
      !hospital ||
      solicitante === "—" ||
      hospital === "—"
    ) {
      return false;
    }

    alteracao.solicitante = solicitante;
    alteracao.hospital = hospital;
  }

  // EDITAR OBSERVAÇÕES

  const observacoes = (
    dados.observacoes ??
    transacao.observacoes ??
    ""
  ).trim();

  if (ehDescarte && !observacoes) {
    return false;
  }

  alteracao.observacoes = observacoes;

  // SALVAR ALTERAÇÕES

  const novoEstado: EstadoTransacoes = {
    ...estado,

    alteracoes: {
      ...estado.alteracoes,

      [transacao.id]: {
        ...estado.alteracoes[transacao.id],
        ...alteracao,
      },
    },
  };

  return salvarEstadoTransacoes(
    novoEstado
  );
}

// ======================================================
// CANCELAR TRANSAÇÃO
// ======================================================

export function cancelarTransacao(
  id: string,
  dataReferencia: string = obterDataHoje()
): boolean {
  const estado =
    lerEstadoTransacoes(dataReferencia);

  const transacoes =
    montarTransacoes(
      estado,
      dataReferencia
    );

  const transacao =
    buscarTransacaoPorId(
      transacoes,
      id
    );

  if (
    !transacao ||
    transacao.status !== "Pendente"
  ) {
    return false;
  }

  const novoEstado: EstadoTransacoes = {
    ...estado,

    alteracoes: {
      ...estado.alteracoes,

      [transacao.id]: {
        ...estado.alteracoes[transacao.id],
        status: "Cancelada",
      },
    },
  };

  return salvarEstadoTransacoes(
    novoEstado
  );
}

// ======================================================
// FIM - BASE COMPARTILHADA DO MS2 TRANSAÇÕES
// ======================================================
