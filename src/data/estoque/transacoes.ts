// ======================================================
// HEMOVIDA - MS2 ESTOQUE
// Base compartilhada de transações simuladas
//
// Utilizada por:
// - Dashboard
// - Consulta de estoque
// - Lista de transações
// - Nova transação
// - Detalhes da transação
// - Relatórios
// - Histórico das bolsas
//
// Dados simulados para fins acadêmicos.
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

export type TipoMovimentacao =
  | "Entrada"
  | "Saída";

export type FiltroTipo =
  | "Todas"
  | TipoTransacao;

export type TipoNovaTransacao =
  | "Entrada por doação"
  | "Saída por descarte";

// ======================================================
// DADOS DA BOLSA ASSOCIADA À TRANSAÇÃO
// ======================================================

export type BolsaTransacao = {
  id: string;
  tipoSanguineo: TipoSanguineo;
  volume: number;
  coleta: string;
  entrada: string;
  validade: string;
};

// ======================================================
// DADOS DA TRANSAÇÃO
// ======================================================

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

// ======================================================
// DADOS PARA CADASTRO DE NOVAS TRANSAÇÕES
// ======================================================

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

// ======================================================
// RESUMO DAS TRANSAÇÕES
// ======================================================

export type ResumoTransacoes = {
  total: number;
  entradas: number;
  saidas: number;
  entregues: number;
  pendentes: number;
  canceladas: number;
};

// ======================================================
// HISTÓRICO DE MOVIMENTAÇÕES
// ======================================================

export type MovimentoBolsa = {
  data: string;
  descricao: string;
  transacao: string;
  responsavel: string;
};

// ======================================================
// ALTERAÇÕES SIMULADAS
// ======================================================

type AlteracaoTransacao = {
  status?: "Cancelada";
  solicitante?: string;
  hospital?: string;
};

type AlteracoesTransacoes = Record<
  string,
  AlteracaoTransacao
>;

// ======================================================
// ARMAZENAMENTO DA SIMULAÇÃO
//
// Uma única estrutura armazena:
// - Data inicial da demonstração
// - Alterações nas transações originais
// - Novas transações registradas
// ======================================================

type EstadoTransacoes = {
  dataBase: string;
  alteracoes: AlteracoesTransacoes;
  novas: Transacao[];
};

const CHAVE_TRANSACOES =
  "hemovida.ms2.transacoes.estado.v2";

const CHAVE_TRANSACOES_ANTIGA =
  "hemovida.ms2.transacoes.alteracoes.v1";

export const EVENTO_TRANSACOES_ALTERADAS =
  "hemovida:ms2:transacoes-alteradas";

// ======================================================
// HOSPITAIS SIMULADOS
// ======================================================

const hospitais = [
  "Hospital Municipal Pedro II",
  "Hospital Municipal Souza Aguiar",
  "Hospital Municipal Miguel Couto",
  "Hospital Municipal Salgado Filho",
  "Hospital Municipal Lourenço Jorge",
];

// ======================================================
// RESPONSÁVEIS SIMULADOS
// ======================================================

const responsaveis = [
  "Maria da Silva",
  "Joaquim Ramos",
  "Ana Oliveira",
  "Carlos Santos",
  "Fernanda Costa",
];

// ======================================================
// GERAR IDENTIFICADOR
// ======================================================

function gerarId(
  prefixo: string,
  numero: number
): string {

  return `${prefixo}-${String(numero).padStart(
    3,
    "0"
  )}`;
}

// ======================================================
// NORMALIZAR IDENTIFICADOR
// ======================================================

function normalizarId(
  id: string
): string {

  return id.trim().toUpperCase();
}

// ======================================================
// CONVERTER BOLSA DO ESTOQUE EM BOLSA DA TRANSAÇÃO
// ======================================================

function converterBolsa(
  bolsa: Bolsa
): BolsaTransacao {

  return {
    id: bolsa.id,

    tipoSanguineo: bolsa.tipo,

    volume: bolsa.volume,

    coleta: obterDataColetaBolsa(
      bolsa
    ),

    entrada: bolsa.entrada,

    validade: bolsa.validade,
  };
}

// ======================================================
// CONVERTER BOLSA DA TRANSAÇÃO EM BOLSA DO ESTOQUE
// ======================================================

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
// CRIAR UMA TRANSAÇÃO INICIAL SIMULADA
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

    tipoSanguineo:
      bolsa.tipoSanguineo,

    bolsas: [bolsa],

    doadorId: ehEntrada
      ? doadorId
      : null,

    solicitante: ehSaidaHospital
      ? "João da Silva"
      : "—",

    hospital: ehSaidaHospital
      ? hospitais[
          (numero - 1) %
            hospitais.length
        ]
      : "—",

    responsavel:
      responsaveis[
        (numero - 1) %
          responsaveis.length
      ],

    observacoes:
      tipo === "Saída por descarte"
        ? "Descarte simulado de bolsa vencida."
        : "",
  };
}

// ======================================================
// ORDENAR TRANSAÇÕES
//
// Da mais recente para a mais antiga.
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
// Mantém as 46 bolsas iniciais e as seis bolsas
// históricas utilizadas anteriormente.
// ======================================================

export function criarTransacoesSimuladas(
  dataReferencia: string
): Transacao[] {

  const bolsas =
    criarBolsasSimuladas(
      dataReferencia
    );

  const transacoes: Transacao[] = [];

  let contador = 0;

  // ====================================================
  // ENTRADAS DAS BOLSAS DO ESTOQUE INICIAL
  // ====================================================

  bolsas.forEach(
    (bolsa, indice) => {

      contador++;

      transacoes.push(
        criarTransacao(
          contador,
          converterBolsa(bolsa),
          bolsa.entrada,
          "Entrada por doação",
          "Entregue",
          gerarId(
            "DOA",
            indice + 1
          )
        )
      );

    }
  );

  // ====================================================
  // BOLSAS HISTÓRICAS
  //
  // Estas bolsas já saíram do estoque.
  // Não fazem parte das 46 bolsas iniciais.
  // ====================================================

  const configuracaoHistorica: {
    tipo: TipoSanguineo;
    diasEntrada: number;
  }[] = [
    {
      tipo: "O+",
      diasEntrada: 1,
    },
    {
      tipo: "A+",
      diasEntrada: 2,
    },
    {
      tipo: "B+",
      diasEntrada: 7,
    },
    {
      tipo: "O-",
      diasEntrada: 10,
    },
    {
      tipo: "AB-",
      diasEntrada: 35,
    },
    {
      tipo: "B-",
      diasEntrada: 38,
    },
  ];

  const bolsasHistoricas: BolsaTransacao[] =
    configuracaoHistorica.map(
      (item, indice) => {

        const entrada = adicionarDias(
          dataReferencia,
          -item.diasEntrada
        );

        return {
          id: gerarId(
            "BOL-H",
            indice + 1
          ).replace(
            "BOL-H-",
            "BOL-H"
          ),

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

      }
    );

  // ====================================================
  // ENTRADAS E SAÍDAS DAS BOLSAS HISTÓRICAS
  // ====================================================

  bolsasHistoricas.forEach(
    (bolsa, indice) => {

      contador++;

      // ENTRADA HISTÓRICA

      transacoes.push(
        criarTransacao(
          contador,
          bolsa,
          bolsa.entrada,
          "Entrada por doação",
          "Entregue",
          gerarId(
            "DOA-H",
            indice + 1
          )
        )
      );

      contador++;

      // SAÍDA HISTÓRICA

      const descarte =
        indice >= 4;

      const dataSaida =
        indice < 2
          ? dataReferencia
          : descarte
            ? adicionarDias(
                bolsa.validade,
                1
              )
            : adicionarDias(
                bolsa.entrada,
                2
              );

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

    }
  );

  // ====================================================
  // SAÍDAS PENDENTES PARA HOSPITAIS
  // ====================================================

  const bolsasParaHospital = bolsas
    .filter(
      (bolsa) =>
        bolsa.status === "Disponível" ||
        bolsa.status === "A vencer"
    )
    .slice(0, 2);

  bolsasParaHospital.forEach(
    (bolsa) => {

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

    }
  );

  // ====================================================
  // SAÍDA PENDENTE POR DESCARTE
  // ====================================================

  const bolsaParaDescarte =
    bolsas.find(
      (bolsa) =>
        bolsa.status === "Vencida"
    );

  if (bolsaParaDescarte) {

    contador++;

    transacoes.push(
      criarTransacao(
        contador,
        converterBolsa(
          bolsaParaDescarte
        ),
        dataReferencia,
        "Saída por descarte",
        "Pendente"
      )
    );

  }

  // ====================================================
  // TRANSAÇÕES CANCELADAS
  // ====================================================

  const bolsasCanceladas = bolsas
    .filter(
      (bolsa) =>
        bolsa.status === "Disponível"
    )
    .slice(0, 2);

  bolsasCanceladas.forEach(
    (bolsa, indice) => {

      contador++;

      const dataCancelada =
        adicionarDias(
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

    }
  );

  return ordenarTransacoes(
    transacoes
  );
}

// ======================================================
// CRIAR ESTADO INICIAL DA SIMULAÇÃO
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
//
// Não realiza gravações durante a leitura.
// Isso permite utilizar a função em snapshots
// do useSyncExternalStore.
// ======================================================

function lerEstadoTransacoes(
  dataReferencia: string
): EstadoTransacoes {

  const estadoInicial =
    criarEstadoInicial(
      dataReferencia
    );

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
        JSON.parse(dados) as Partial<
          EstadoTransacoes
        >;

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

    // ==================================================
    // COMPATIBILIDADE COM A VERSÃO ANTERIOR
    //
    // Preserva as edições e cancelamentos que
    // já tenham sido realizados na demonstração.
    // ==================================================

    const dadosAntigos =
      window.sessionStorage.getItem(
        CHAVE_TRANSACOES_ANTIGA
      );

    if (dadosAntigos) {

      const alteracoes: unknown =
        JSON.parse(
          dadosAntigos
        );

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
//
// Todas as novas movimentações são gravadas
// em uma única estrutura.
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
      new Event(
        EVENTO_TRANSACOES_ALTERADAS
      )
    );

    return true;

  } catch {
    return false;
  }
}

// ======================================================
// COMBINAR TRANSAÇÕES ORIGINAIS E ALTERAÇÕES
// ======================================================

function montarTransacoes(
  estado: EstadoTransacoes
): Transacao[] {

  const transacoesOriginais =
    criarTransacoesSimuladas(
      estado.dataBase
    );

  const transacoesAtualizadas =
    transacoesOriginais.map(
      (transacao) => {

        const alteracao =
          estado.alteracoes[
            transacao.id
          ];

        if (
          !alteracao ||
          transacao.status !== "Pendente"
        ) {
          return transacao;
        }

        const atualizada: Transacao = {

          ...transacao,

          status:
            alteracao.status === "Cancelada"
              ? "Cancelada"
              : transacao.status,

          solicitante:
            typeof alteracao.solicitante === "string"
              ? alteracao.solicitante
              : transacao.solicitante,

          hospital:
            typeof alteracao.hospital === "string"
              ? alteracao.hospital
              : transacao.hospital,

        };

        return atualizada;

      }
    );

  return ordenarTransacoes([
    ...transacoesAtualizadas,
    ...estado.novas,
  ]);
}

// ======================================================
// OBTER TODAS AS TRANSAÇÕES
//
// Preserva a assinatura utilizada pelas páginas
// já integradas.
// ======================================================

export function obterTransacoes(
  dataReferencia: string = obterDataHoje()
): Transacao[] {

  const estado =
    lerEstadoTransacoes(
      dataReferencia
    );

  return montarTransacoes(
    estado
  );
}

// ======================================================
// OBTER MOVIMENTAÇÕES NOVAS DO ESTOQUE
//
// As transações originais não são reaplicadas,
// porque já fazem parte do estoque inicial.
// ======================================================

function obterMovimentacoesNovas(
  estado: EstadoTransacoes,
  dataReferencia: string
): MovimentacaoEstoque[] {

  const movimentacoes: MovimentacaoEstoque[] =
    [];

  estado.novas.forEach(
    (transacao) => {

      if (
        transacao.status !== "Entregue"
      ) {
        return;
      }

      if (
        transacao.movimentacao === "Entrada"
      ) {

        movimentacoes.push({

          tipo: "Entrada",

          bolsas:
            transacao.bolsas.map(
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

          bolsas:
            transacao.bolsas.map(
              (bolsa) => ({
                id: bolsa.id,
              })
            ),

        });

      }

    }
  );

  return movimentacoes;
}

// ======================================================
// CALCULAR ESTOQUE ATUALIZADO
//
// Estoque inicial
// + novas entradas concluídas
// - novas saídas concluídas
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

// ======================================================
// OBTER ESTOQUE ATUALIZADO
//
// Esta função será utilizada pelas telas
// de consulta e indicadores de estoque.
// ======================================================

export function obterEstoqueAtualizado(
  dataReferencia: string = obterDataHoje()
): Bolsa[] {

  const estado =
    lerEstadoTransacoes(
      dataReferencia
    );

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
//
// Impede a reutilização de IDs de bolsas que
// já tenham sido cadastradas ou descartadas.
// ======================================================

export function bolsaExisteNoHistorico(
  id: string,
  dataReferencia: string = obterDataHoje()
): boolean {

  const idNormalizado =
    normalizarId(id);

  const transacoes =
    obterTransacoes(
      dataReferencia
    );

  return transacoes.some(
    (transacao) =>
      transacao.bolsas.some(
        (bolsa) =>
          bolsa.id === idNormalizado
      )
  );
}

// ======================================================
// VERIFICAR SE UMA BOLSA POSSUI TRANSAÇÃO PENDENTE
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
// Exclui:
// - Bolsas em uso
// - Bolsas já retiradas do estoque
// - Bolsas vinculadas a transações pendentes
// ======================================================

export function obterBolsasParaDescarte(
  dataReferencia: string = obterDataHoje()
): Bolsa[] {

  const estado =
    lerEstadoTransacoes(
      dataReferencia
    );

  const estoque =
    montarEstoqueAtualizado(
      estado,
      dataReferencia
    );

  const transacoes =
    montarTransacoes(
      estado
    );

  return consultarBolsasParaDescarte(
    estoque
  ).filter(
    (bolsa) =>
      !bolsaPossuiTransacaoPendente(
        transacoes,
        bolsa.id
      )
  );
}

// ======================================================
// OBTER TODOS OS DADOS HISTÓRICOS DE UMA BOLSA
//
// Permite consultar uma bolsa mesmo depois que
// ela tenha sido retirada do estoque.
//
// As páginas ainda precisarão ser integradas
// para disponibilizar essa consulta.
// ======================================================

export function buscarBolsaNoHistorico(
  id: string,
  dataReferencia: string = obterDataHoje()
): BolsaTransacao | null {

  const idNormalizado =
    normalizarId(id);

  const transacoes =
    obterTransacoes(
      dataReferencia
    );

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
// ======================================================

function gerarProximoIdTransacao(
  transacoes: readonly Transacao[]
): string {

  const maiorNumero =
    transacoes.reduce(
      (maior, transacao) => {

        const numero = Number(
          transacao.id.replace(
            "TR-",
            ""
          )
        );

        return Number.isSafeInteger(
          numero
        )
          ? Math.max(maior, numero)
          : maior;

      },
      0
    );

  return gerarId(
    "TR",
    maiorNumero + 1
  );
}

// ======================================================
// REGISTRAR NOVA TRANSAÇÃO
//
// Tipos permitidos:
// - Entrada por doação
// - Saída por descarte
//
// A transação é registrada como Entregue,
// representando uma movimentação concluída
// dentro da demonstração.
//
// Nenhuma informação é enviada ao banco de dados.
// ======================================================

export function registrarNovaTransacao(
  dados: DadosNovaTransacao,
  dataReferencia: string = obterDataHoje()
): ResultadoNovaTransacao {

  try {

    // ==================================================
    // VALIDAR DATA DE REFERÊNCIA
    // ==================================================

    if (!dataValida(dataReferencia)) {

      return {
        sucesso: false,
        erro: "Data da transação inválida.",
      };

    }

    // ==================================================
    // VALIDAR TIPO DE TRANSAÇÃO
    // ==================================================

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

    // ==================================================
    // VALIDAR BOLSAS
    // ==================================================

    if (dados.bolsas.length === 0) {

      return {
        sucesso: false,
        erro: "Adicione pelo menos uma bolsa.",
      };

    }

    const ids = dados.bolsas.map(
      (bolsa) =>
        normalizarId(
          bolsa.id
        )
    );

    if (
      new Set(ids).size !== ids.length
    ) {

      return {
        sucesso: false,
        erro: "Existem bolsas duplicadas na transação.",
      };

    }

    // ==================================================
    // VALIDAR RESPONSÁVEL
    // ==================================================

    const responsavel =
      dados.responsavel.trim();

    if (!responsavel) {

      return {
        sucesso: false,
        erro: "Não foi possível identificar o usuário responsável.",
      };

    }

    // ==================================================
    // CARREGAR ESTADO ATUAL
    // ==================================================

    const estado =
      lerEstadoTransacoes(
        dataReferencia
      );

    if (
      dataReferencia <
      estado.dataBase
    ) {

      return {
        sucesso: false,
        erro: "A data da transação é anterior ao início da demonstração.",
      };

    }

    const transacoes =
      montarTransacoes(
        estado
      );

    const estoque =
      montarEstoqueAtualizado(
        estado,
        dataReferencia
      );

    const bolsasTransacao: BolsaTransacao[] =
      [];

    const observacoes =
      dados.observacoes.trim();

    let doadorId: string | null =
      null;

    // ==================================================
    // ENTRADA POR DOAÇÃO
    // ==================================================

    if (ehEntrada) {

      const dataColeta =
        dados.dataColeta ?? "";

      doadorId = normalizarId(
        dados.doadorId ?? ""
      );

      // VALIDAR DOADOR

      if (!doadorId) {

        return {
          sucesso: false,
          erro: "Informe o ID do doador.",
        };

      }

      if (
        !/^[A-Z0-9-]+$/.test(
          doadorId
        )
      ) {

        return {
          sucesso: false,
          erro: "Informe um ID de doador válido.",
        };

      }

      // VALIDAR DATA DA COLETA

      if (!dataValida(dataColeta)) {

        return {
          sucesso: false,
          erro: "Informe uma data de coleta válida.",
        };

      }

      if (
        dataColeta > dataReferencia
      ) {

        return {
          sucesso: false,
          erro: "A data da coleta não pode ser futura.",
        };

      }

      // VALIDAR E CRIAR AS NOVAS BOLSAS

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
          converterBolsa(
            novaBolsa
          )
        );

      }

    }

    // ==================================================
    // SAÍDA POR DESCARTE
    // ==================================================

    if (ehDescarte) {

      // VALIDAR MOTIVO DO DESCARTE

      if (!observacoes) {

        return {
          sucesso: false,

          erro:
            "Informe o motivo do descarte nas observações.",
        };

      }

      // VALIDAR TODAS AS BOLSAS DO DESCARTE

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

        if (
          bolsa.status === "Em uso"
        ) {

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

        // Os dados são recuperados do estoque,
        // não dos campos enviados pelo formulário.

        bolsasTransacao.push(
          converterBolsa(
            bolsa
          )
        );

      }

    }

    // ==================================================
    // CRIAR REGISTRO DA NOVA TRANSAÇÃO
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

    // ==================================================
    // ATUALIZIZAR ESTADO DA SIMULAÇÃO
    //
    // A transação será armazenada uma única vez.
    // O estoque será recalculado a partir dela.
    // ==================================================

    const novoEstado: EstadoTransacoes = {

      ...estado,

      novas: [
        ...estado.novas,
        novaTransacao,
      ],

    };

    // ==================================================
    // VALIDAR CONSISTÊNCIA ANTES DE GRAVAR
    // ==================================================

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

    // ==================================================
    // SALVAR A TRANSAÇÃO
    // ==================================================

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
// CONSULTAR TRANSAÇÕES DE UMA DATA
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

// ======================================================
// CONSULTAR TRANSAÇÕES DE HOJE
//
// Inclui todos os status.
// ======================================================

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
//
// Somente entradas concluídas.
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

  transacoes.forEach(
    (transacao) => {

      const quantidadeAtual =
        agrupamento.get(
          transacao.data
        ) ?? 0;

      agrupamento.set(
        transacao.data,
        quantidadeAtual + 1
      );

    }
  );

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
        a.data.localeCompare(
          b.data
        )
    );
}

// ======================================================
// PESQUISAR TRANSAÇÕES
//
// Tipos sanguíneos completos:
// comparação exata.
//
// Demais campos:
// pesquisa parcial sem diferenciar acentos.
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
    pesquisaPorTipoSanguineo(
      termo
    );

  return transacoes.filter(
    (transacao) => {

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

        transacao.data.includes(
          termo
        ) ||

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

    }
  );
}

// ======================================================
// CONSULTAR HISTÓRICO DE UMA BOLSA
//
// Somente movimentações concluídas.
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
        a.data.localeCompare(
          b.data
        ) ||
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

        transacao:
          transacao.id,

        responsavel:
          transacao.responsavel,

      })
    );
}

// ======================================================
// ATUALIZAR TRANSAÇÃO PENDENTE
//
// Somente saídas pendentes para hospitais
// possuem os campos editáveis atuais.
// ======================================================

export function atualizarTransacao(
  id: string,
  dados: {
    solicitante: string;
    hospital: string;
  },
  dataReferencia: string = obterDataHoje()
): boolean {

  const estado =
    lerEstadoTransacoes(
      dataReferencia
    );

  const transacoes =
    montarTransacoes(
      estado
    );

  const transacao =
    buscarTransacaoPorId(
      transacoes,
      id
    );

  if (
    !transacao ||
    transacao.status !== "Pendente" ||
    transacao.tipo !== "Saída para Hospital"
  ) {
    return false;
  }

  const solicitante =
    dados.solicitante.trim();

  const hospital =
    dados.hospital.trim();

  if (!solicitante || !hospital) {
    return false;
  }

  const novoEstado: EstadoTransacoes = {

    ...estado,

    alteracoes: {

      ...estado.alteracoes,

      [transacao.id]: {

        ...estado.alteracoes[
          transacao.id
        ],

        solicitante,

        hospital,

      },

    },

  };

  return salvarEstadoTransacoes(
    novoEstado
  );
}

// ======================================================
// CANCELAR TRANSAÇÃO
//
// Somente transações pendentes podem ser canceladas.
//
// O cancelamento libera a bolsa de seu vínculo
// com a transação pendente.
// ======================================================

export function cancelarTransacao(
  id: string,
  dataReferencia: string = obterDataHoje()
): boolean {

  const estado =
    lerEstadoTransacoes(
      dataReferencia
    );

  const transacoes =
    montarTransacoes(
      estado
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

        ...estado.alteracoes[
          transacao.id
        ],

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
