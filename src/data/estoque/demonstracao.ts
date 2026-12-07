// ======================================================
// HEMOVIDA - MS2 ESTOQUE
// Base complementar de estoque e transações
// ======================================================

import {
  obterDataHoje,
  criarBolsasSimuladas,
  criarNovaBolsa,
  calcularStatusBolsa,
  calcularResumoEstoque,
  calcularEstoquePorTipo,
  VOLUME_PADRAO_BOLSA,
  type Bolsa,
  type TipoSanguineo,
} from "./bolsas";

import {
  criarTransacoesSimuladas,
  consultarTransacoesHoje,
  calcularDoadoresDoMes,
  aplicarEdicoesDemonstracao,
  atualizarTransacaoDemonstracao,
  cancelarTransacaoDemonstracao,
  obterBolsasElegiveisEdicao,
  type Transacao,
  type DadosEdicaoTransacao,
} from "./transacoes";

// ======================================================
// CONFIGURAÇÃO
// ======================================================

export const USAR_DADOS_DEMONSTRACAO_MS2 = true;

const DATA_BASE_DEMONSTRACAO = "2026-12-07";

// ======================================================
// DISTRIBUIÇÃO DAS DOAÇÕES COMPLEMENTARES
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
// TIPOS DE DADOS
// ======================================================

export type RegistroDemonstracao<T> = {
  origem: "demonstracao";
  dados: T;
};

export type BaseDemonstracao = {
  bolsas: Bolsa[];
  transacoes: Transacao[];
};

// ======================================================
// NORMALIZAR IDENTIFICADORES
// ======================================================

function normalizarId(id: string): string {
  return id.trim().toUpperCase();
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
// GERAR BOLSAS E DOAÇÕES COMPLEMENTARES
// ======================================================

function criarDoacoesDemonstracao(
  dataReferencia: string
): BaseDemonstracao {
  const bolsas: Bolsa[] = [];

  const transacoes: Transacao[] = [];

  let indice = 0;

  for (const plano of PLANO_DOACOES) {
    for (let i = 0; i < plano.quantidade; i++) {
      const numero = 1001 + indice;

      const tipo =
        TIPOS_DOACOES[
          indice % TIPOS_DOACOES.length
        ];

      indice++;

      // Não apresenta doações futuras.

      if (plano.data > dataReferencia) {
        continue;
      }

      const bolsa = criarNovaBolsa(
        {
          id: `BOL-${numero}`,
          tipo,
          volume: VOLUME_PADRAO_BOLSA,
          coleta: plano.data,
        },
        plano.data
      );

      const bolsaAtualizada: Bolsa = {
        ...bolsa,

        status: calcularStatusBolsa(
          bolsa.validade,
          false,
          dataReferencia
        ),
      };

      bolsas.push(bolsaAtualizada);

      const transacao: Transacao = {
        id: `TR-${numero}`,

        data: plano.data,

        tipo: "Entrada por doação",

        movimentacao: "Entrada",

        status: "Entregue",

        bolsa: bolsa.id,

        tipoSanguineo: bolsa.tipo,

        bolsas: [
          {
            id: bolsa.id,

            tipoSanguineo: bolsa.tipo,

            volume: bolsa.volume,

            coleta: plano.data,

            entrada: bolsa.entrada,

            validade: bolsa.validade,
          },
        ],

        doadorId: `DOA-${numero}`,

        solicitante: "—",

        hospital: "—",

        responsavel: "Equipe HemoVida",

        observacoes: "",
      };

      transacoes.push(transacao);
    }
  }

  return {
    bolsas,
    transacoes,
  };
}

// ======================================================
// OBTER BASE ORIGINAL
//
// Mantém os registros iniciais independentes
// das alterações realizadas durante a sessão.
//
// As alterações são aplicadas posteriormente.
// ======================================================

export function obterBaseOriginalDemonstracao(
  dataReferencia: string = obterDataHoje()
): BaseDemonstracao {
  const bolsasOriginais =
    criarBolsasSimuladas(
      DATA_BASE_DEMONSTRACAO
    )
      .filter(
        (bolsa) =>
          bolsa.entrada <= dataReferencia
      )
      .map((bolsa): Bolsa => ({
        ...bolsa,

        status: calcularStatusBolsa(
          bolsa.validade,
          bolsa.status === "Em uso",
          dataReferencia
        ),
      }));

  const transacoesOriginais =
    criarTransacoesSimuladas(
      DATA_BASE_DEMONSTRACAO
    ).filter(
      (transacao) =>
        transacao.data <= dataReferencia
    );

  const doacoesComplementares =
    criarDoacoesDemonstracao(
      dataReferencia
    );

  const bolsas = [
    ...bolsasOriginais,

    ...doacoesComplementares.bolsas,
  ];

  const transacoes = ordenarTransacoes([
    ...transacoesOriginais,

    ...doacoesComplementares.transacoes,
  ]);

  return {
    bolsas,
    transacoes,
  };
}

// ======================================================
// OBTER BASE COMPLETA ATUALIZADA
//
// Aplica as alterações realizadas nas transações.
//
// Transações pendentes:
// - Preservam as bolsas no estoque;
// - Mantêm as vinculações.
//
// Transações canceladas:
// - Não registram movimentação de saída.
//
// Transações concluídas:
// - Atualizam o estoque;
// - Preservam o histórico.
// ======================================================

export function obterBaseDemonstracao(
  dataReferencia: string = obterDataHoje()
): BaseDemonstracao {
  const baseOriginal =
    obterBaseOriginalDemonstracao(
      dataReferencia
    );

  return aplicarEdicoesDemonstracao(
    baseOriginal,
    dataReferencia
  );
}

// ======================================================
// OBTER BOLSAS
// ======================================================

export function obterBolsasDemonstracao(
  dataReferencia: string = obterDataHoje()
): Bolsa[] {
  return obterBaseDemonstracao(
    dataReferencia
  ).bolsas;
}

// ======================================================
// OBTER TRANSAÇÕES
// ======================================================

export function obterTransacoesDemonstracao(
  dataReferencia: string = obterDataHoje()
): Transacao[] {
  return obterBaseDemonstracao(
    dataReferencia
  ).transacoes;
}

// ======================================================
// BUSCAR BOLSA
// ======================================================

export function buscarBolsaDemonstracao(
  id: string,
  dataReferencia: string = obterDataHoje()
): Bolsa | null {
  const idNormalizado =
    normalizarId(id);

  return (
    obterBolsasDemonstracao(
      dataReferencia
    ).find(
      (bolsa) =>
        bolsa.id === idNormalizado
    ) ?? null
  );
}

// ======================================================
// BUSCAR TRANSAÇÃO
// ======================================================

export function buscarTransacaoDemonstracao(
  id: string,
  dataReferencia: string = obterDataHoje()
): Transacao | null {
  const idNormalizado =
    normalizarId(id);

  return (
    obterTransacoesDemonstracao(
      dataReferencia
    ).find(
      (transacao) =>
        transacao.id === idNormalizado
    ) ?? null
  );
}

// ======================================================
// OBTER BOLSAS ELEGÍVEIS PARA EDIÇÃO
//
// Considera:
// - Situação atual da bolsa;
// - Tipo da transação;
// - Tipo sanguíneo;
// - Validade;
// - Outras transações pendentes;
// - Reservas de solicitações hospitalares.
// ======================================================

export function obterBolsasParaEdicaoDemonstracao(
  idTransacao: string,
  dataReferencia: string = obterDataHoje()
): Bolsa[] {
  try {
    if (!USAR_DADOS_DEMONSTRACAO_MS2) {
      return [];
    }

    const base =
      obterBaseDemonstracao(
        dataReferencia
      );

    const idNormalizado =
      normalizarId(idTransacao);

    const transacao =
      base.transacoes.find(
        (item) =>
          item.id === idNormalizado
      );

    if (!transacao) {
      return [];
    }

    if (
      transacao.status !== "Pendente"
    ) {
      return [];
    }

    return obterBolsasElegiveisEdicao(
      transacao,

      base.bolsas,

      base.transacoes,

      dataReferencia,

      "demonstracao"
    );
  } catch {
    return [];
  }
}

// ======================================================
// SALVAR ALTERAÇÕES DE UMA TRANSAÇÃO
//
// Utiliza a base original para impedir
// que uma movimentação seja aplicada duas vezes.
// ======================================================

export function editarTransacaoDemonstracao(
  id: string,
  dados: DadosEdicaoTransacao,
  dataReferencia: string = obterDataHoje()
): boolean {
  try {
    if (!USAR_DADOS_DEMONSTRACAO_MS2) {
      return false;
    }

    const idNormalizado =
      normalizarId(id);

    if (
      !/^TR-\d{3,}$/.test(idNormalizado)
    ) {
      return false;
    }

    const baseOriginal =
      obterBaseOriginalDemonstracao(
        dataReferencia
      );

    return atualizarTransacaoDemonstracao(
      baseOriginal,

      idNormalizado,

      dados,

      dataReferencia
    );
  } catch {
    return false;
  }
}

// ======================================================
// CANCELAR TRANSAÇÃO PENDENTE
// ======================================================

export function realizarCancelamentoDemonstracao(
  id: string,
  dataReferencia: string = obterDataHoje()
): boolean {
  try {
    if (!USAR_DADOS_DEMONSTRACAO_MS2) {
      return false;
    }

    const idNormalizado =
      normalizarId(id);

    if (
      !/^TR-\d{3,}$/.test(idNormalizado)
    ) {
      return false;
    }

    const baseOriginal =
      obterBaseOriginalDemonstracao(
        dataReferencia
      );

    return cancelarTransacaoDemonstracao(
      baseOriginal,

      idNormalizado,

      dataReferencia
    );
  } catch {
    return false;
  }
}

// ======================================================
// CALCULAR INDICADORES
//
// Utiliza os dados atualizados do estoque.
//
// Nenhuma quantidade é fixada no Dashboard.
// ======================================================

export function obterResumoDemonstracao(
  dataReferencia: string = obterDataHoje()
) {
  const {
    bolsas,
    transacoes,
  } = obterBaseDemonstracao(
    dataReferencia
  );

  const resumoEstoque =
    calcularResumoEstoque(bolsas);

  const estoquePorTipo =
    calcularEstoquePorTipo(bolsas);

  return {
    totalBolsas:
      resumoEstoque.total,

    bolsasDisponiveis:
      resumoEstoque.disponiveis,

    bolsasEmAlerta:
      resumoEstoque.aVencer,

    bolsasEmUso:
      resumoEstoque.emUso,

    bolsasVencidas:
      resumoEstoque.vencidas,

    transacoesHoje:
      consultarTransacoesHoje(
        transacoes,
        dataReferencia
      ).length,

    doadoresNoMes:
      calcularDoadoresDoMes(
        transacoes,
        dataReferencia
      ),

    estoquePorTipo,
  };
}

// ======================================================
// FIM - MS2 ESTOQUE
// ======================================================