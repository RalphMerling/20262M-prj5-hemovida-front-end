
// ======================================================
// HEMOVIDA - MS2 ESTOQUE
// Base de dados para demonstração acadêmica
//
// Esta base não realiza gravações no banco de dados.
// Não altera o modo mock global do projeto.
// Não substitui as requisições reais da API.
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
  type Transacao,
} from "./transacoes";

// ======================================================
// CONFIGURAÇÃO DA DEMONSTRAÇÃO
// ======================================================

export const USAR_DADOS_DEMONSTRACAO_MS2 = true;

// Mantém as datas das bolsas originais estáveis
// durante a apresentação acadêmica.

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
// TIPOS DA BASE DEMONSTRATIVA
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
// OBTER BASE COMPLETA DE DEMONSTRAÇÃO
//
// Não utiliza o sessionStorage do mock local.
//
// Preserva:
// - 46 bolsas iniciais;
// - Transações originais;
// - Doações complementares;
// - IDs estáveis;
// - Datas de entrada e validade;
// - Recalculo dos status.
//
// Os dados reais da API permanecem separados.
// ======================================================

export function obterBaseDemonstracao(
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

  const transacoes = [
    ...transacoesOriginais,
    ...doacoesComplementares.transacoes,
  ].sort(
    (a, b) =>
      b.data.localeCompare(a.data) ||
      b.id.localeCompare(
        a.id,
        "pt-BR",
        { numeric: true }
      )
  );

  return {
    bolsas,
    transacoes,
  };
}

// ======================================================
// OBTER BOLSAS DEMONSTRATIVAS
// ======================================================

export function obterBolsasDemonstracao(
  dataReferencia: string = obterDataHoje()
): Bolsa[] {

  return obterBaseDemonstracao(
    dataReferencia
  ).bolsas;
}

// ======================================================
// OBTER TRANSAÇÕES DEMONSTRATIVAS
// ======================================================

export function obterTransacoesDemonstracao(
  dataReferencia: string = obterDataHoje()
): Transacao[] {

  return obterBaseDemonstracao(
    dataReferencia
  ).transacoes;
}

// ======================================================
// BUSCAR BOLSA DEMONSTRATIVA
// ======================================================

export function buscarBolsaDemonstracao(
  id: string,
  dataReferencia: string = obterDataHoje()
): Bolsa | null {

  const idNormalizado =
    id.trim().toUpperCase();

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
// BUSCAR TRANSAÇÃO DEMONSTRATIVA
// ======================================================

export function buscarTransacaoDemonstracao(
  id: string,
  dataReferencia: string = obterDataHoje()
): Transacao | null {

  const idNormalizado =
    id.trim().toUpperCase();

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
// CALCULAR INDICADORES DA DEMONSTRAÇÃO
//
// Nenhuma quantidade é fixada no Dashboard.
// Os indicadores são calculados a partir dos registros.
// ======================================================

export function obterResumoDemonstracao(
  dataReferencia: string = obterDataHoje()
) {

  const { bolsas, transacoes } =
    obterBaseDemonstracao(
      dataReferencia
    );

  const resumoEstoque =
    calcularResumoEstoque(bolsas);

  const estoquePorTipo =
    calcularEstoquePorTipo(bolsas);

  return {
    totalBolsas: resumoEstoque.total,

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
// FIM - BASE DE DEMONSTRAÇÃO DO MS2 ESTOQUE
// ======================================================
