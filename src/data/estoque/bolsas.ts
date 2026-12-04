// ======================================================
// HEMOVIDA - MS2 ESTOQUE
// Base compartilhada de bolsas simuladas
//
// Fonte de dados para:
// - Dashboard
// - Consulta de estoque
// - Detalhes da bolsa
// - Relatório de estoque
// - Nova transação
//
// Dados simulados para fins acadêmicos.
// ======================================================

// ======================================================
// TIPOS DE DADOS
// ======================================================

export type TipoSanguineo =
  | "A+"
  | "A-"
  | "B+"
  | "B-"
  | "O+"
  | "O-"
  | "AB+"
  | "AB-";

export type StatusBolsa =
  | "Disponível"
  | "A vencer"
  | "Em uso"
  | "Vencida";

export type StatusEstoque =
  | "Adequado"
  | "Estoque Baixo";

export type Bolsa = {
  id: string;
  tipo: TipoSanguineo;
  entrada: string;
  validade: string;
  status: StatusBolsa;
  volume: number;
  coleta?: string;
};

export type EstoquePorTipo = {
  tipo: TipoSanguineo;
  quantidade: number;
  status: StatusEstoque;
};

export type ResumoEstoque = {
  total: number;
  disponiveis: number;
  aVencer: number;
  emUso: number;
  vencidas: number;
};

// ======================================================
// MS2 - ESTOQUE
// Movimentações do estoque
//
// Somente movimentações concluídas devem ser
// encaminhadas para a atualização do estoque.
// ======================================================

export type MovimentacaoEstoque =
  | {
      tipo: "Entrada";
      bolsas: Bolsa[];
    }
  | {
      tipo: "Saída";
      bolsas: {
        id: string;
      }[];
    };

// ======================================================
// REGRAS DA SIMULAÇÃO
// ======================================================

export const DIAS_VALIDADE_BOLSA = 30;

export const DIAS_ALERTA_VENCIMENTO = 10;

export const VOLUME_PADRAO_BOLSA = 450;

const MILISSEGUNDOS_POR_DIA =
  24 * 60 * 60 * 1000;

// ======================================================
// DISTRIBUIÇÃO INICIAL DOS TIPOS SANGUÍNEOS
//
// Esta configuração determina somente o estoque
// inicial da demonstração.
//
// Os indicadores serão calculados a partir
// das bolsas existentes após as movimentações.
// ======================================================

export const DISTRIBUICAO_ESTOQUE: {
  tipo: TipoSanguineo;
  quantidade: number;
  minimo: number;
}[] = [
  { tipo: "A+", quantidade: 9, minimo: 4 },
  { tipo: "A-", quantidade: 4, minimo: 3 },
  { tipo: "B+", quantidade: 8, minimo: 4 },
  { tipo: "B-", quantidade: 3, minimo: 4 },
  { tipo: "O+", quantidade: 12, minimo: 5 },
  { tipo: "O-", quantidade: 5, minimo: 4 },
  { tipo: "AB+", quantidade: 3, minimo: 2 },
  { tipo: "AB-", quantidade: 2, minimo: 3 },
];

// ======================================================
// TIPOS SANGUÍNEOS DISPONÍVEIS
// ======================================================

export const TIPOS_SANGUINEOS: readonly TipoSanguineo[] =
  DISTRIBUICAO_ESTOQUE.map(
    (item) => item.tipo
  );

// ======================================================
// IDADES DAS BOLSAS SIMULADAS
//
// Representam a quantidade de dias desde a entrada
// de cada bolsa no estoque inicial.
// ======================================================

const idadesBolsas = [
  5,
  22,
  33,
  14,
  28,
  37,
  20,
  10,
  26,
  4,
  31,
  16,
  24,
  36,
  8,
  29,
];

// ======================================================
// FUNÇÕES AUXILIARES DE DATAS
// ======================================================

// Obter a data atual no formato YYYY-MM-DD.

export function obterDataHoje(): string {

  const agora = new Date();

  const ano = agora.getFullYear();

  const mes = String(
    agora.getMonth() + 1
  ).padStart(2, "0");

  const dia = String(
    agora.getDate()
  ).padStart(2, "0");

  return `${ano}-${mes}-${dia}`;
}

// ======================================================
// FORMATAR DATA PARA EXIBIÇÃO NAS PÁGINAS
// ======================================================

export function formatarData(
  data: string
): string {

  const [ano, mes, dia] =
    data.split("-");

  return `${dia}/${mes}/${ano}`;
}

// ======================================================
// CONVERTER UMA DATA PARA UTC
// ======================================================

export function converterDataParaUTC(
  data: string
): number {

  const [ano, mes, dia] = data
    .split("-")
    .map(Number);

  return Date.UTC(
    ano,
    mes - 1,
    dia
  );
}

// ======================================================
// VALIDAR UMA DATA
// ======================================================

export function dataValida(
  data: string
): boolean {

  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) {
    return false;
  }

  const [ano, mes, dia] =
    data.split("-").map(Number);

  const dataUTC = new Date(
    Date.UTC(ano, mes - 1, dia)
  );

  return (
    dataUTC.getUTCFullYear() === ano &&
    dataUTC.getUTCMonth() === mes - 1 &&
    dataUTC.getUTCDate() === dia
  );
}

// ======================================================
// ADICIONAR OU SUBTRAIR DIAS DE UMA DATA
// ======================================================

export function adicionarDias(
  data: string,
  quantidadeDias: number
): string {

  const dataUTC =
    converterDataParaUTC(data);

  return new Date(
    dataUTC +
      quantidadeDias *
        MILISSEGUNDOS_POR_DIA
  )
    .toISOString()
    .slice(0, 10);
}

// ======================================================
// CALCULAR QUANTOS DIAS FALTAM PARA O VENCIMENTO
// ======================================================

export function calcularDiasParaVencer(
  validade: string,
  dataReferencia: string
): number {

  return Math.round(
    (
      converterDataParaUTC(validade) -
      converterDataParaUTC(dataReferencia)
    ) /
      MILISSEGUNDOS_POR_DIA
  );
}

// ======================================================
// VALIDAR TIPO SANGUÍNEO
// ======================================================

export function tipoSanguineoValido(
  tipo: string
): tipo is TipoSanguineo {

  return TIPOS_SANGUINEOS.some(
    (item) => item === tipo
  );
}

// ======================================================
// CALCULAR STATUS DA BOLSA
//
// Ordem de prioridade:
// 1. Vencida
// 2. Em uso
// 3. A vencer
// 4. Disponível
//
// Regras exclusivamente demonstrativas.
// ======================================================

export function calcularStatusBolsa(
  validade: string,
  emUso: boolean,
  dataReferencia: string
): StatusBolsa {

  const diasRestantes =
    calcularDiasParaVencer(
      validade,
      dataReferencia
    );

  if (diasRestantes < 0) {
    return "Vencida";
  }

  if (emUso) {
    return "Em uso";
  }

  if (
    diasRestantes <=
    DIAS_ALERTA_VENCIMENTO
  ) {
    return "A vencer";
  }

  return "Disponível";
}

// ======================================================
// GERAR A BASE INICIAL DE BOLSAS
//
// Esta função gera exclusivamente as bolsas
// originais da demonstração.
//
// Não inclui novas entradas nem descartes.
// ======================================================

export function criarBolsasSimuladas(
  dataReferencia: string
): Bolsa[] {

  const tipos =
    DISTRIBUICAO_ESTOQUE.flatMap(
      (item) =>
        Array.from(
          {
            length: item.quantidade,
          },
          () => item.tipo
        )
    );

  return tipos.map((tipo, indice) => {

    const numero = indice + 1;

    const posicao =
      indice % idadesBolsas.length;

    const diasDesdeEntrada =
      idadesBolsas[posicao];

    const entrada = adicionarDias(
      dataReferencia,
      -diasDesdeEntrada
    );

    const coleta = adicionarDias(
      entrada,
      -1
    );

    const validade = adicionarDias(
      entrada,
      DIAS_VALIDADE_BOLSA
    );

    const emUso =
      posicao === 3 ||
      posicao === 11;

    return {
      id: `BOL-${String(numero).padStart(
        3,
        "0"
      )}`,

      tipo,

      entrada,

      coleta,

      validade,

      status: calcularStatusBolsa(
        validade,
        emUso,
        dataReferencia
      ),

      volume: VOLUME_PADRAO_BOLSA,
    };

  });
}

// ======================================================
// MS2 - ESTOQUE
// Obter a data de coleta de uma bolsa
//
// Para bolsas novas, utiliza a data informada
// no formulário.
//
// Para registros antigos sem data de coleta,
// mantém a regra simulada original.
// ======================================================

export function obterDataColetaBolsa(
  bolsa: Bolsa
): string {

  return (
    bolsa.coleta ??
    adicionarDias(
      bolsa.entrada,
      -1
    )
  );
}

// ======================================================
// MS2 - ESTOQUE
// Dados necessários para cadastrar uma nova bolsa
// ======================================================

export type DadosNovaBolsa = {
  id: string;
  tipo: TipoSanguineo;
  volume: number;
  coleta: string;
};

// ======================================================
// MS2 - ESTOQUE
// Criar uma nova bolsa de sangue
//
// A data de coleta será informada pelo usuário.
// A data de entrada será a data da transação.
//
// A validade utiliza a regra acadêmica de 30 dias
// a partir da entrada no estoque.
//
// Esta função somente cria o registro.
// O armazenamento será feito pela base de transações.
// ======================================================

export function criarNovaBolsa(
  dados: DadosNovaBolsa,
  dataReferencia: string
): Bolsa {

  const id = dados.id
    .trim()
    .toUpperCase();

  // VALIDAR ID

  if (!/^BOL-\d{3,}$/.test(id)) {
    throw new Error(
      "Informe um ID de bolsa válido."
    );
  }

  // VALIDAR TIPO SANGUÍNEO

  if (
    !tipoSanguineoValido(
      dados.tipo
    )
  ) {
    throw new Error(
      "Tipo sanguíneo inválido."
    );
  }

  // VALIDAR VOLUME

  if (
    !Number.isFinite(dados.volume) ||
    dados.volume <= 0
  ) {
    throw new Error(
      "Informe um volume válido."
    );
  }

  // VALIDAR DATAS

  if (
    !dataValida(dados.coleta) ||
    !dataValida(dataReferencia)
  ) {
    throw new Error(
      "Informe uma data válida."
    );
  }

  if (
    dados.coleta > dataReferencia
  ) {
    throw new Error(
      "A data da coleta não pode ser futura."
    );
  }

  // CALCULAR VALIDADE SIMULADA

  const validade = adicionarDias(
    dataReferencia,
    DIAS_VALIDADE_BOLSA
  );

  return {
    id,

    tipo: dados.tipo,

    entrada: dataReferencia,

    coleta: dados.coleta,

    validade,

    status: calcularStatusBolsa(
      validade,
      false,
      dataReferencia
    ),

    volume: dados.volume,
  };
}

// ======================================================
// MS2 - ESTOQUE
// Aplicar movimentações ao estoque
//
// Entrada:
// adiciona as novas bolsas.
//
// Saída:
// retira as bolsas correspondentes.
//
// As movimentações devem ser recebidas na ordem
// em que foram registradas.
//
// A função não altera os arrays originais.
// Também não realiza gravações no sessionStorage.
//
// Isso evita dependência circular com transacoes.ts.
// ======================================================

export function aplicarMovimentacoesEstoque(
  bolsasIniciais: readonly Bolsa[],
  movimentacoes: readonly MovimentacaoEstoque[],
  dataReferencia: string
): Bolsa[] {

  const estoque = new Map<string, Bolsa>();

  // CARREGAR O ESTOQUE INICIAL

  bolsasIniciais.forEach((bolsa) => {

    estoque.set(
      bolsa.id,
      { ...bolsa }
    );

  });

  // APLICAR AS MOVIMENTAÇÕES

  movimentacoes.forEach((movimentacao) => {

    if (movimentacao.tipo === "Entrada") {

      movimentacao.bolsas.forEach((bolsa) => {

        const id = bolsa.id
          .trim()
          .toUpperCase();

        // Evitar sobrescrever uma bolsa existente.

        if (!estoque.has(id)) {

          estoque.set(id, {
            ...bolsa,
            id,
          });

        }

      });

    } else {

      movimentacao.bolsas.forEach((bolsa) => {

        const id = bolsa.id
          .trim()
          .toUpperCase();

        estoque.delete(id);

      });

    }

  });

  // RECALCULAR OS STATUS DAS BOLSAS

  return Array.from(
    estoque.values()
  ).map((bolsa) => ({

    ...bolsa,

    status: calcularStatusBolsa(
      bolsa.validade,
      bolsa.status === "Em uso",
      dataReferencia
    ),

  }));
}

// ======================================================
// BUSCAR UMA BOLSA PELO ID
// ======================================================

export function buscarBolsaPorId(
  bolsas: readonly Bolsa[],
  id: string
): Bolsa | null {

  const idNormalizado = id
    .trim()
    .toUpperCase();

  return (
    bolsas.find(
      (bolsa) =>
        bolsa.id === idNormalizado
    ) ?? null
  );
}

// ======================================================
// VERIFICAR SE UMA BOLSA EXISTE NO ESTOQUE
// ======================================================

export function bolsaExisteNoEstoque(
  bolsas: readonly Bolsa[],
  id: string
): boolean {

  return (
    buscarBolsaPorId(
      bolsas,
      id
    ) !== null
  );
}

// ======================================================
// CONSULTAR BOLSAS POR STATUS
// ======================================================

export function consultarBolsasPorStatus(
  bolsas: readonly Bolsa[],
  status: StatusBolsa
): Bolsa[] {

  return bolsas.filter(
    (bolsa) =>
      bolsa.status === status
  );
}

// ======================================================
// CONSULTAR BOLSAS POR TIPO SANGUÍNEO
//
// Utiliza comparação exata para evitar que uma
// busca por B- retorne também bolsas AB-.
// ======================================================

export function consultarBolsasPorTipo(
  bolsas: readonly Bolsa[],
  tipo: TipoSanguineo
): Bolsa[] {

  return bolsas.filter(
    (bolsa) =>
      bolsa.tipo === tipo
  );
}

// ======================================================
// CONSULTAR BOLSAS A VENCER
// ======================================================

export function consultarBolsasAVencer(
  bolsas: readonly Bolsa[]
): Bolsa[] {

  return consultarBolsasPorStatus(
    bolsas,
    "A vencer"
  );
}

// ======================================================
// CONSULTAR BOLSAS PARA DESCARTE
//
// Na demonstração, não permite o descarte
// de bolsas que estejam com status "Em uso".
//
// Os demais motivos serão informados pelo usuário
// no formulário da transação.
// ======================================================

export function consultarBolsasParaDescarte(
  bolsas: readonly Bolsa[]
): Bolsa[] {

  return bolsas.filter(
    (bolsa) =>
      bolsa.status !== "Em uso"
  );
}

// ======================================================
// CALCULAR OS INDICADORES DO ESTOQUE
//
// Nenhum indicador possui quantidade fixa.
// ======================================================

export function calcularResumoEstoque(
  bolsas: readonly Bolsa[]
): ResumoEstoque {

  return {
    total: bolsas.length,

    disponiveis: consultarBolsasPorStatus(
      bolsas,
      "Disponível"
    ).length,

    aVencer: consultarBolsasAVencer(
      bolsas
    ).length,

    emUso: consultarBolsasPorStatus(
      bolsas,
      "Em uso"
    ).length,

    vencidas: consultarBolsasPorStatus(
      bolsas,
      "Vencida"
    ).length,
  };
}

// ======================================================
// CALCULAR ESTOQUE POR TIPO SANGUÍNEO
//
// Os limites mínimos são demonstrativos.
//
// As quantidades representam todas as bolsas
// presentes no estoque, independentemente do status.
// ======================================================

export function calcularEstoquePorTipo(
  bolsas: readonly Bolsa[]
): EstoquePorTipo[] {

  return DISTRIBUICAO_ESTOQUE.map(
    (item) => {

      const quantidade =
        consultarBolsasPorTipo(
          bolsas,
          item.tipo
        ).length;

      const status: StatusEstoque =
        quantidade < item.minimo
          ? "Estoque Baixo"
          : "Adequado";

      return {
        tipo: item.tipo,
        quantidade,
        status,
      };

    }
  );
}

// ======================================================
// NORMALIZAR TEXTO PARA PESQUISA
//
// Ignora diferenças de maiúsculas,
// minúsculas e acentos.
// ======================================================

export function normalizarTexto(
  texto: string
): string {

  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

// ======================================================
// IDENTIFICAR PESQUISA POR TIPO SANGUÍNEO COMPLETO
// ======================================================

export function pesquisaPorTipoSanguineo(
  termo: string
): boolean {

  return /^(ab|a|b|o)[+-]$/.test(
    normalizarTexto(termo)
  );
}

// ======================================================
// PESQUISAR BOLSAS
//
// Pesquisa exata para tipos sanguíneos completos.
//
// Pesquisa parcial para IDs, datas e status.
// ======================================================

export function pesquisarBolsas(
  bolsas: readonly Bolsa[],
  busca: string
): Bolsa[] {

  const termo =
    normalizarTexto(busca);

  if (!termo) {
    return [...bolsas];
  }

  const tipoSanguineoExato =
    pesquisaPorTipoSanguineo(
      termo
    );

  return bolsas.filter((bolsa) => {

    if (tipoSanguineoExato) {

      return (
        normalizarTexto(
          bolsa.tipo
        ) === termo
      );

    }

    return (
      normalizarTexto(
        bolsa.id
      ).includes(termo) ||

      normalizarTexto(
        bolsa.tipo
      ).includes(termo) ||

      formatarData(
        bolsa.validade
      ).includes(termo) ||

      bolsa.validade.includes(termo) ||

      normalizarTexto(
        bolsa.status
      ).includes(termo)
    );

  });
}

// ======================================================
// FIM - BASE COMPARTILHADA DO MS2 ESTOQUE
// ======================================================
