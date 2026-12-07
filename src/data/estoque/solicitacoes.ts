
// ======================================================
// HEMOVIDA - MS2 ESTOQUE
// Base compartilhada de solicitações hospitalares
//
// Suporta:
// - Mock local;
// - Base acadêmica do servidor Senac.
//
// As operações acadêmicas são armazenadas na sessão
// do navegador, sem modificar o banco de dados real.
// ======================================================

import { USAR_MOCK } from "@/services/api";
import { lerSessao } from "@/auth/sessao";

// ======================================================
// BASE COMPARTILHADA DE BOLSAS
// ======================================================

import {
  obterDataHoje,
  normalizarTexto,
  formatarData,
  type Bolsa,
  type TipoSanguineo,
} from "./bolsas";

// ======================================================
// BASE COMPARTILHADA DE TRANSAÇÕES
// ======================================================

import {
  obterEstoqueAtualizado,
  obterTransacoes,
  bolsaPossuiTransacaoPendente,
  EVENTO_TRANSACOES_ALTERADAS,
} from "./transacoes";

// ======================================================
// BASE ACADÊMICA DO SENAC
// ======================================================

import {
  USAR_DADOS_DEMONSTRACAO_MS2,
  obterBolsasDemonstracao,
  obterTransacoesDemonstracao,
} from "./demonstracao";

// ======================================================
// CONTROLE COMPARTILHADO DE RESERVAS
// ======================================================

import {
  obterChaveSolicitacoes,
  EVENTO_SOLICITACOES_ALTERADAS,
  bolsaReservadaEmSolicitacao,
  type OrigemReserva,
} from "./reservas";

// ======================================================
// REEXPORTAR FUNÇÕES COMPARTILHADAS
//
// Preserva a compatibilidade com os demais arquivos.
// ======================================================

export {
  EVENTO_SOLICITACOES_ALTERADAS,
  bolsaReservadaEmSolicitacao,
  obterIdsBolsasReservadas,
} from "./reservas";

// ======================================================
// CONFIGURAÇÃO INTERNA DO MS2
//
// Não modifica a configuração global USAR_MOCK.
// ======================================================

const USAR_DEMONSTRACAO =
  !USAR_MOCK &&
  USAR_DADOS_DEMONSTRACAO_MS2;

export const USAR_SOLICITACOES_ACADEMICAS =
  USAR_MOCK ||
  USAR_DEMONSTRACAO;

const ORIGEM_SOLICITACOES: OrigemReserva =
  USAR_MOCK
    ? "mock"
    : "demonstracao";

// ======================================================
// TIPOS DE DADOS
// ======================================================

export type StatusSolicitacao =
  | "Entregue"
  | "Pendente"
  | "Aprovada"
  | "Cancelada";

export type Solicitacao = {
  id: string;
  data: string;
  hospital: string;
  profissional: string;
  tipoSanguineo: TipoSanguineo;
  status: StatusSolicitacao;
  bolsa: string | null;
  entradaEstoque: string | null;
};

export type DadosEdicaoSolicitacao = {
  hospital: string;
  profissional: string;
  tipoSanguineo: TipoSanguineo;
};

export type ResultadoOperacaoSolicitacao =
  | {
      sucesso: true;
      solicitacao: Solicitacao;
    }
  | {
      sucesso: false;
      erro: string;
    };

type AlteracaoSolicitacao = {
  hospital?: string;
  profissional?: string;
  tipoSanguineo?: TipoSanguineo;
  status?: "Pendente" | "Aprovada" | "Cancelada";
  bolsa?: string | null;
  entradaEstoque?: string | null;
};

type AlteracoesSolicitacoes = Record<
  string,
  AlteracaoSolicitacao
>;

// ======================================================
// HOSPITAIS SIMULADOS
// ======================================================

export const HOSPITAIS_SOLICITACOES = [
  "Hosp Munic Souza Aguiar",
  "Hosp Munic Miguel Couto",
  "Hosp Munic Salgado Filho",
  "Hosp Munic Pedro II",
  "Hosp Munic Lourenço Jorge",
  "Hosp Munic Rocha Faria",
  "Hosp Est Getúlio Vargas",
];

// ======================================================
// TIPOS SANGUÍNEOS
//
// Preserva a ordem dos registros originais.
// ======================================================

export const TIPOS_SANGUINEOS_SOLICITACOES:
  TipoSanguineo[] = [
    "O+",
    "A+",
    "B+",
    "O-",
    "AB+",
    "A-",
    "B-",
    "AB-",
  ];

export const STATUS_SOLICITACOES:
  StatusSolicitacao[] = [
    "Entregue",
    "Pendente",
    "Aprovada",
    "Cancelada",
  ];

// ======================================================
// PRIMEIROS REGISTROS DO WIREFRAME
// ======================================================

const registrosIniciais: {
  hospital: string;
  tipo: TipoSanguineo;
  status: StatusSolicitacao;
}[] = [
  {
    hospital: HOSPITAIS_SOLICITACOES[0],
    tipo: "O+",
    status: "Entregue",
  },
  {
    hospital: HOSPITAIS_SOLICITACOES[1],
    tipo: "A-",
    status: "Entregue",
  },
  {
    hospital: HOSPITAIS_SOLICITACOES[2],
    tipo: "O+",
    status: "Entregue",
  },
  {
    hospital: HOSPITAIS_SOLICITACOES[3],
    tipo: "B+",
    status: "Pendente",
  },
  {
    hospital: HOSPITAIS_SOLICITACOES[4],
    tipo: "AB+",
    status: "Entregue",
  },
  {
    hospital: HOSPITAIS_SOLICITACOES[5],
    tipo: "A+",
    status: "Pendente",
  },
  {
    hospital: HOSPITAIS_SOLICITACOES[6],
    tipo: "O-",
    status: "Entregue",
  },
  {
    hospital: HOSPITAIS_SOLICITACOES[0],
    tipo: "B-",
    status: "Cancelada",
  },
];

// ======================================================
// NORMALIZAR IDENTIFICADOR
// ======================================================

function normalizarId(id: string): string {
  return id.trim().toUpperCase();
}

// ======================================================
// VERIFICAR DISPONIBILIDADE DA BASE ACADÊMICA
// ======================================================

function podeConsultarSolicitacoes(): boolean {
  if (!USAR_SOLICITACOES_ACADEMICAS) {
    return false;
  }

  if (USAR_MOCK) {
    return true;
  }

  if (typeof window === "undefined") {
    return false;
  }

  try {
    const sessao = lerSessao();

    return Boolean(sessao?.token);

  } catch {
    return false;
  }
}

// ======================================================
// VERIFICAR PERMISSÃO PARA OPERAÇÕES ACADÊMICAS
//
// Preserva o comportamento do mock local.
//
// No Senac, exige uma sessão autenticada e um
// perfil autorizado para gerenciamento do estoque.
//
// Não concede permissões na API real.
// ======================================================

export function podeOperarSolicitacoesAcademicas(): boolean {
  if (
    !USAR_SOLICITACOES_ACADEMICAS ||
    typeof window === "undefined"
  ) {
    return false;
  }

  if (USAR_MOCK) {
    return true;
  }

  try {
    const sessao = lerSessao();

    if (!sessao?.token) {
      return false;
    }

    return (
      sessao.perfil === "ADMIN" ||
      sessao.perfil === "GESTOR_ESTOQUE"
    );

  } catch {
    return false;
  }
}

// ======================================================
// GERAR AS 42 SOLICITAÇÕES ORIGINAIS
//
// IDs: TR-009 até TR-050.
//
// Preserva os registros históricos simulados.
//
// Não gera novas movimentações no estoque.
// ======================================================

export function criarSolicitacoesSimuladas():
  Solicitacao[] {

  return Array.from(
    { length: 42 },

    (_, indice) => {
      const numero = indice + 9;

      const id =
        `TR-${String(numero).padStart(3, "0")}`;

      const data = new Date(
        Date.UTC(2026, 9, numero)
      ).toISOString().slice(0, 10);

      let hospital: string;
      let tipoSanguineo: TipoSanguineo;
      let status: StatusSolicitacao;

      if (indice < registrosIniciais.length) {
        const registro =
          registrosIniciais[indice];

        hospital = registro.hospital;
        tipoSanguineo = registro.tipo;
        status = registro.status;

      } else {

        const indiceAdicional =
          numero - 17;

        hospital =
          HOSPITAIS_SOLICITACOES[
            indiceAdicional %
            HOSPITAIS_SOLICITACOES.length
          ];

        tipoSanguineo =
          TIPOS_SANGUINEOS_SOLICITACOES[
            indiceAdicional %
            TIPOS_SANGUINEOS_SOLICITACOES.length
          ];

        status =
          numero % 9 === 0
            ? "Cancelada"
            : numero % 4 === 0
              ? "Pendente"
              : "Entregue";
      }

      return {
        id,
        data,
        hospital,
        profissional: "João da Silva",
        tipoSanguineo,
        status,

        bolsa:
          status === "Entregue"
            ? `BOL-${String(numero).padStart(3, "0")}`
            : null,

        entradaEstoque: null,
      };
    }
  );
}

// ======================================================
// LER ALTERAÇÕES DA SESSÃO
//
// Cada ambiente utiliza sua própria chave.
//
// Não substitui silenciosamente dados inválidos,
// evitando perder reservas existentes.
// ======================================================

function lerAlteracoesSolicitacoes():
  AlteracoesSolicitacoes {

  if (
    !podeConsultarSolicitacoes() ||
    typeof window === "undefined"
  ) {
    return {};
  }

  const chave =
    obterChaveSolicitacoes(
      ORIGEM_SOLICITACOES
    );

  const dados =
    window.sessionStorage.getItem(
      chave
    );

  if (!dados) {
    return {};
  }

  const alteracoes: unknown =
    JSON.parse(dados);

  if (
    !alteracoes ||
    typeof alteracoes !== "object" ||
    Array.isArray(alteracoes)
  ) {
    throw new Error(
      "Não foi possível recuperar as solicitações armazenadas."
    );
  }

  for (
    const registro of
    Object.values(alteracoes)
  ) {
    if (
      !registro ||
      typeof registro !== "object" ||
      Array.isArray(registro)
    ) {
      throw new Error(
        "Dados de solicitações inválidos."
      );
    }
  }

  return alteracoes as AlteracoesSolicitacoes;
}

// ======================================================
// SALVAR ALTERAÇÕES
//
// Não realiza chamadas HTTP.
//
// Utiliza somente o sessionStorage correspondente
// à base acadêmica em execução.
// ======================================================

function salvarAlteracoesSolicitacoes(
  alteracoes: AlteracoesSolicitacoes
): boolean {

  if (
    !podeOperarSolicitacoesAcademicas()
  ) {
    return false;
  }

  try {
    const chave =
      obterChaveSolicitacoes(
        ORIGEM_SOLICITACOES
      );

    window.sessionStorage.setItem(
      chave,
      JSON.stringify(alteracoes)
    );

    window.dispatchEvent(
      new Event(
        EVENTO_SOLICITACOES_ALTERADAS
      )
    );

    return true;

  } catch {
    return false;
  }
}

// ======================================================
// MONITORAR ALTERAÇÕES NAS SOLICITAÇÕES
// E NAS MOVIMENTAÇÕES DO ESTOQUE
// ======================================================

export function inscreverSolicitacoes(
  atualizar: () => void
): () => void {

  if (
    !USAR_SOLICITACOES_ACADEMICAS ||
    typeof window === "undefined"
  ) {
    return () => {};
  }

  window.addEventListener(
    EVENTO_SOLICITACOES_ALTERADAS,
    atualizar
  );

  window.addEventListener(
    EVENTO_TRANSACOES_ALTERADAS,
    atualizar
  );

  return () => {

    window.removeEventListener(
      EVENTO_SOLICITACOES_ALTERADAS,
      atualizar
    );

    window.removeEventListener(
      EVENTO_TRANSACOES_ALTERADAS,
      atualizar
    );
  };
}

// ======================================================
// COMBINAR SOLICITAÇÕES ORIGINAIS E ALTERAÇÕES
//
// Preserva registros históricos.
//
// Somente registros originalmente pendentes
// podem receber alterações acadêmicas.
// ======================================================

function montarSolicitacoes(
  alteracoes: AlteracoesSolicitacoes
): Solicitacao[] {

  return criarSolicitacoesSimuladas().map(
    (solicitacao) => {

      const alteracao =
        alteracoes[solicitacao.id];

      if (
        !alteracao ||
        solicitacao.status !== "Pendente"
      ) {
        return solicitacao;
      }

      return {
        ...solicitacao,

        hospital:
          alteracao.hospital ??
          solicitacao.hospital,

        profissional:
          alteracao.profissional ??
          solicitacao.profissional,

        tipoSanguineo:
          alteracao.tipoSanguineo ??
          solicitacao.tipoSanguineo,

        status:
          alteracao.status ??
          solicitacao.status,

        bolsa:
          alteracao.bolsa !== undefined
            ? alteracao.bolsa
            : solicitacao.bolsa,

        entradaEstoque:
          alteracao.entradaEstoque !== undefined
            ? alteracao.entradaEstoque
            : solicitacao.entradaEstoque,
      };
    }
  );
}

// ======================================================
// OBTER TODAS AS SOLICITAÇÕES
//
// LOCALHOST:
// Base mock original + alterações locais.
//
// SENAC:
// Base acadêmica original + alterações da sessão.
// ======================================================

export function obterSolicitacoes():
  Solicitacao[] {

  if (!podeConsultarSolicitacoes()) {
    return [];
  }

  try {
    return montarSolicitacoes(
      lerAlteracoesSolicitacoes()
    );

  } catch {
    return [];
  }
}

// ======================================================
// SNAPSHOTS PARA USESYNCEXTERNALSTORE
// ======================================================

export function obterSnapshotSolicitacoes():
  string {

  return JSON.stringify(
    obterSolicitacoes()
  );
}

export function obterSnapshotSolicitacoesServidor():
  string {

  return "[]";
}

// ======================================================
// BUSCAR SOLICITAÇÃO PELO ID
// ======================================================

export function buscarSolicitacao(
  id: string
): Solicitacao | null {

  const idNormalizado =
    normalizarId(id);

  return (
    obterSolicitacoes().find(
      (solicitacao) =>
        solicitacao.id === idNormalizado
    ) ?? null
  );
}

// ======================================================
// PESQUISAR SOLICITAÇÕES
//
// Preserva todos os critérios de pesquisa.
//
// Inclui o status Aprovada.
// ======================================================

export function pesquisarSolicitacoes(
  solicitacoes: readonly Solicitacao[],
  busca: string
): Solicitacao[] {

  const termo =
    normalizarTexto(busca);

  if (!termo) {
    return [...solicitacoes];
  }

  const pesquisaTipoSanguineo =
    TIPOS_SANGUINEOS_SOLICITACOES.some(
      (tipo) =>
        normalizarTexto(tipo) === termo
    );

  const pesquisaStatus =
    STATUS_SOLICITACOES.some(
      (status) =>
        normalizarTexto(status) === termo
    );

  return solicitacoes.filter(
    (solicitacao) => {

      if (pesquisaTipoSanguineo) {
        return (
          normalizarTexto(
            solicitacao.tipoSanguineo
          ) === termo
        );
      }

      if (pesquisaStatus) {
        return (
          normalizarTexto(
            solicitacao.status
          ) === termo
        );
      }

      return (
        normalizarTexto(
          solicitacao.id
        ).includes(termo) ||

        normalizarTexto(
          solicitacao.hospital
        ).includes(termo) ||

        normalizarTexto(
          solicitacao.profissional
        ).includes(termo) ||

        normalizarTexto(
          solicitacao.tipoSanguineo
        ).includes(termo) ||

        normalizarTexto(
          solicitacao.status
        ).includes(termo) ||

        normalizarTexto(
          solicitacao.bolsa ?? ""
        ).includes(termo) ||

        formatarData(
          solicitacao.data
        ).includes(termo) ||

        solicitacao.data.includes(termo)
      );
    }
  );
}

// ======================================================
// OBTER ESTOQUE CORRESPONDENTE AO AMBIENTE
//
// Nunca utiliza registros numéricos da API para
// atender solicitações acadêmicas.
// ======================================================

function obterEstoqueSolicitacoes(
  dataReferencia: string
): Bolsa[] {

  if (!podeConsultarSolicitacoes()) {
    return [];
  }

  if (USAR_MOCK) {
    return obterEstoqueAtualizado(
      dataReferencia
    );
  }

  if (USAR_DEMONSTRACAO) {
    return obterBolsasDemonstracao(
      dataReferencia
    ).filter(
      (bolsa) =>
        /^BOL-\d{3,}$/.test(
          normalizarId(bolsa.id)
        )
    );
  }

  return [];
}

// ======================================================
// OBTER TRANSAÇÕES CORRESPONDENTES AO AMBIENTE
//
// Utilizado para verificar se uma bolsa possui
// movimentações pendentes.
//
// Não consulta transações reais para realizar
// reservas acadêmicas.
// ======================================================

function obterTransacoesSolicitacoes(
  dataReferencia: string
) {

  if (!podeConsultarSolicitacoes()) {
    return [];
  }

  if (USAR_MOCK) {
    return obterTransacoes(
      dataReferencia
    );
  }

  if (USAR_DEMONSTRACAO) {
    return obterTransacoesDemonstracao(
      dataReferencia
    );
  }

  return [];
}

// ======================================================
// VERIFICAR ELEGIBILIDADE DE UMA BOLSA
//
// Critérios simplificados da demonstração:
//
// - Mesmo tipo sanguíneo;
// - Disponível ou A vencer;
// - Dentro da validade;
// - Sem transação pendente;
// - Sem reserva em outra solicitação.
//
// Não representa liberação transfusional clínica.
// ======================================================

function bolsaElegivelParaSolicitacao(
  bolsa: Bolsa,
  solicitacao: Solicitacao,
  dataReferencia: string,
  transacoes = obterTransacoesSolicitacoes(
    dataReferencia
  )
): boolean {

  // IMPEDIR VÍNCULO DE REGISTROS REAIS

  if (
    USAR_DEMONSTRACAO &&
    !/^BOL-\d{3,}$/.test(
      normalizarId(bolsa.id)
    )
  ) {
    return false;
  }

  // VERIFICAR TIPO SANGUÍNEO

  if (
    bolsa.tipo !==
    solicitacao.tipoSanguineo
  ) {
    return false;
  }

  // VERIFICAR STATUS

  if (
    bolsa.status !== "Disponível" &&
    bolsa.status !== "A vencer"
  ) {
    return false;
  }

  // VERIFICAR VALIDADE E ENTRADA

  if (
    bolsa.validade < dataReferencia ||
    bolsa.entrada > dataReferencia
  ) {
    return false;
  }

  // VERIFICAR TRANSAÇÕES PENDENTES

  if (
    bolsaPossuiTransacaoPendente(
      transacoes,
      bolsa.id
    )
  ) {
    return false;
  }

  // VERIFICAR RESERVAS EXISTENTES
  //
  // Ignora a reserva da própria solicitação.

  if (
    bolsaReservadaEmSolicitacao(
      bolsa.id,
      solicitacao.id,
      ORIGEM_SOLICITACOES
    )
  ) {
    return false;
  }

  return true;
}

// ======================================================
// OBTER BOLSAS DISPONÍVEIS PARA UMA SOLICITAÇÃO
//
// FEFO: First Expired, First Out.
//
// Ordenação pela validade mais próxima.
//
// Utiliza exclusivamente a base acadêmica
// correspondente ao ambiente.
// ======================================================

export function obterBolsasParaSolicitacao(
  idSolicitacao: string,
  dataReferencia: string = obterDataHoje()
): Bolsa[] {

  if (
    !podeConsultarSolicitacoes()
  ) {
    return [];
  }

  const solicitacao =
    buscarSolicitacao(
      idSolicitacao
    );

  if (
    !solicitacao ||
    solicitacao.status !== "Pendente" ||
    solicitacao.bolsa !== null
  ) {
    return [];
  }

  try {

    const estoque =
      obterEstoqueSolicitacoes(
        dataReferencia
      );

    const transacoes =
      obterTransacoesSolicitacoes(
        dataReferencia
      );

    return estoque
      .filter(
        (bolsa) =>
          bolsaElegivelParaSolicitacao(
            bolsa,
            solicitacao,
            dataReferencia,
            transacoes
          )
      )
      .sort(
        (a, b) =>

          a.validade.localeCompare(
            b.validade
          ) ||

          a.id.localeCompare(
            b.id,
            "pt-BR",
            { numeric: true }
          )
      );

  } catch {

    // Se não for possível verificar as reservas,
    // nenhuma bolsa será liberada para vinculação.

    return [];
  }
}

// ======================================================
// RECUPERAR A BOLSA VINCULADA NO ESTOQUE
// ======================================================

export function obterBolsaVinculadaSolicitacao(
  idSolicitacao: string,
  dataReferencia: string = obterDataHoje()
): Bolsa | null {

  const solicitacao =
    buscarSolicitacao(
      idSolicitacao
    );

  if (
    !solicitacao ||
    !solicitacao.bolsa ||

    (
      solicitacao.status !== "Pendente" &&
      solicitacao.status !== "Aprovada"
    )
  ) {
    return null;
  }

  try {

    return (
      obterEstoqueSolicitacoes(
        dataReferencia
      ).find(
        (bolsa) =>
          normalizarId(bolsa.id) ===

          normalizarId(
            solicitacao.bolsa ?? ""
          )
      ) ?? null
    );

  } catch {
    return null;
  }
}

// ======================================================
// GERAR RESULTADO DE OPERAÇÃO NÃO AUTORIZADA
// ======================================================

function operacaoNaoAutorizada():
  ResultadoOperacaoSolicitacao {

  return {
    sucesso: false,

    erro:
      "Você não possui permissão para realizar esta operação.",
  };
}

// ======================================================
// GRAVAR UMA ALTERAÇÃO
//
// Preserva as alterações anteriores.
//
// Utiliza somente o armazenamento acadêmico.
// ======================================================

function gravarAlteracaoSolicitacao(
  solicitacao: Solicitacao,
  alteracao: AlteracaoSolicitacao
): ResultadoOperacaoSolicitacao {

  if (
    !podeOperarSolicitacoesAcademicas()
  ) {
    return operacaoNaoAutorizada();
  }

  try {

    const alteracoes =
      lerAlteracoesSolicitacoes();

    const novasAlteracoes:
      AlteracoesSolicitacoes = {
        ...alteracoes,

        [solicitacao.id]: {
          ...alteracoes[solicitacao.id],
          ...alteracao,
        },
      };

    const salvo =
      salvarAlteracoesSolicitacoes(
        novasAlteracoes
      );

    if (!salvo) {
      return {
        sucesso: false,

        erro:
          "Não foi possível salvar a solicitação.",
      };
    }

    const atualizada =
      buscarSolicitacao(
        solicitacao.id
      );

    if (!atualizada) {
      return {
        sucesso: false,

        erro:
          "Não foi possível recuperar a solicitação atualizada.",
      };
    }

    return {
      sucesso: true,
      solicitacao: atualizada,
    };

  } catch {

    return {
      sucesso: false,

      erro:
        "Não foi possível verificar ou salvar os dados da solicitação.",
    };
  }
}

// ======================================================
// ATUALIZAR SOLICITAÇÃO
//
// Somente solicitações pendentes podem ser editadas.
//
// O tipo sanguíneo não pode ser alterado enquanto
// existir uma bolsa vinculada.
// ======================================================

export function atualizarSolicitacao(
  id: string,
  dados: DadosEdicaoSolicitacao
): ResultadoOperacaoSolicitacao {

  if (
    !podeOperarSolicitacoesAcademicas()
  ) {
    return operacaoNaoAutorizada();
  }

  const solicitacao =
    buscarSolicitacao(id);

  if (
    !solicitacao ||
    solicitacao.status !== "Pendente"
  ) {
    return {
      sucesso: false,

      erro:
        "Somente solicitações pendentes podem ser editadas.",
    };
  }

  const hospital =
    dados.hospital.trim();

  const profissional =
    dados.profissional.trim();

  if (
    !hospital ||
    !profissional ||
    !dados.tipoSanguineo
  ) {
    return {
      sucesso: false,

      erro:
        "Preencha todos os campos obrigatórios.",
    };
  }

  if (
    !HOSPITAIS_SOLICITACOES.includes(
      hospital
    )
  ) {
    return {
      sucesso: false,

      erro:
        "Selecione um hospital válido.",
    };
  }

  if (
    !TIPOS_SANGUINEOS_SOLICITACOES.includes(
      dados.tipoSanguineo
    )
  ) {
    return {
      sucesso: false,

      erro:
        "Selecione um tipo sanguíneo válido.",
    };
  }

  if (
    solicitacao.bolsa &&

    dados.tipoSanguineo !==
      solicitacao.tipoSanguineo
  ) {
    return {
      sucesso: false,

      erro:
        "Remova a bolsa vinculada antes de alterar o tipo sanguíneo.",
    };
  }

  return gravarAlteracaoSolicitacao(
    solicitacao,
    {
      hospital,
      profissional,

      tipoSanguineo:
        dados.tipoSanguineo,
    }
  );
}

// ======================================================
// VINCULAR BOLSA À SOLICITAÇÃO
//
// A vinculação cria uma reserva acadêmica.
//
// Não registra saída física do estoque.
//
// Não envia dados à API real.
// ======================================================

export function vincularBolsaSolicitacao(
  idSolicitacao: string,
  idBolsa: string,
  dataReferencia: string = obterDataHoje()
): ResultadoOperacaoSolicitacao {

  if (
    !podeOperarSolicitacoesAcademicas()
  ) {
    return operacaoNaoAutorizada();
  }

  const solicitacao =
    buscarSolicitacao(
      idSolicitacao
    );

  if (
    !solicitacao ||
    solicitacao.status !== "Pendente"
  ) {
    return {
      sucesso: false,

      erro:
        "Somente solicitações pendentes podem receber bolsas.",
    };
  }

  if (solicitacao.bolsa) {
    return {
      sucesso: false,

      erro:
        "Esta solicitação já possui uma bolsa vinculada.",
    };
  }

  const idNormalizado =
    normalizarId(idBolsa);

  // IMPEDIR VÍNCULO DE IDENTIFICADORES REAIS

  if (
    USAR_DEMONSTRACAO &&
    !/^BOL-\d{3,}$/.test(idNormalizado)
  ) {
    return {
      sucesso: false,

      erro:
        "A bolsa selecionada não pertence à base acadêmica.",
    };
  }

  // CONSULTAR NOVAMENTE O ESTOQUE E AS RESERVAS

  const bolsasDisponiveis =
    obterBolsasParaSolicitacao(
      idSolicitacao,
      dataReferencia
    );

  const bolsa =
    bolsasDisponiveis.find(
      (item) =>
        normalizarId(item.id) ===
        idNormalizado
    );

  if (!bolsa) {
    return {
      sucesso: false,

      erro:
        "A bolsa selecionada não está disponível para esta solicitação.",
    };
  }

  return gravarAlteracaoSolicitacao(
    solicitacao,
    {
      bolsa: bolsa.id,

      entradaEstoque:
        bolsa.entrada,
    }
  );
}

// ======================================================
// REMOVER BOLSA VINCULADA
//
// Somente solicitações pendentes.
//
// A bolsa deixa de estar reservada.
// ======================================================

export function removerBolsaSolicitacao(
  idSolicitacao: string
): ResultadoOperacaoSolicitacao {

  if (
    !podeOperarSolicitacoesAcademicas()
  ) {
    return operacaoNaoAutorizada();
  }

  const solicitacao =
    buscarSolicitacao(
      idSolicitacao
    );

  if (
    !solicitacao ||
    solicitacao.status !== "Pendente"
  ) {
    return {
      sucesso: false,

      erro:
        "Não é possível remover a bolsa desta solicitação.",
    };
  }

  if (!solicitacao.bolsa) {
    return {
      sucesso: false,

      erro:
        "Nenhuma bolsa está vinculada à solicitação.",
    };
  }

  return gravarAlteracaoSolicitacao(
    solicitacao,
    {
      bolsa: null,
      entradaEstoque: null,
    }
  );
}

// ======================================================
// APROVAR SOLICITAÇÃO
//
// Exige uma bolsa vinculada e ainda elegível.
//
// A aprovação mantém a reserva.
//
// Não registra saída automática do estoque.
// ======================================================

export function aprovarSolicitacao(
  idSolicitacao: string,
  dataReferencia: string = obterDataHoje()
): ResultadoOperacaoSolicitacao {

  if (
    !podeOperarSolicitacoesAcademicas()
  ) {
    return operacaoNaoAutorizada();
  }

  const solicitacao =
    buscarSolicitacao(
      idSolicitacao
    );

  if (
    !solicitacao ||
    solicitacao.status !== "Pendente"
  ) {
    return {
      sucesso: false,

      erro:
        "Somente solicitações pendentes podem ser aprovadas.",
    };
  }

  if (!solicitacao.bolsa) {
    return {
      sucesso: false,

      erro:
        "Vincule uma bolsa antes de aprovar a solicitação.",
    };
  }

  const bolsa =
    obterBolsaVinculadaSolicitacao(
      idSolicitacao,
      dataReferencia
    );

  try {

    if (
      !bolsa ||

      !bolsaElegivelParaSolicitacao(
        bolsa,
        solicitacao,
        dataReferencia
      )
    ) {
      return {
        sucesso: false,

        erro:
          "A bolsa vinculada não está mais disponível para atendimento.",
      };
    }

  } catch {

    return {
      sucesso: false,

      erro:
        "Não foi possível verificar a disponibilidade da bolsa vinculada.",
    };
  }

  return gravarAlteracaoSolicitacao(
    solicitacao,
    {
      status: "Aprovada",
    }
  );
}

// ======================================================
// CANCELAR SOLICITAÇÃO
//
// Somente solicitações pendentes.
//
// Libera a reserva sem excluir a solicitação.
//
// Não altera registros reais do estoque.
// ======================================================

export function cancelarSolicitacao(
  idSolicitacao: string
): ResultadoOperacaoSolicitacao {

  if (
    !podeOperarSolicitacoesAcademicas()
  ) {
    return operacaoNaoAutorizada();
  }

  const solicitacao =
    buscarSolicitacao(
      idSolicitacao
    );

  if (
    !solicitacao ||
    solicitacao.status !== "Pendente"
  ) {
    return {
      sucesso: false,

      erro:
        "Somente solicitações pendentes podem ser canceladas.",
    };
  }

  return gravarAlteracaoSolicitacao(
    solicitacao,
    {
      status: "Cancelada",
      bolsa: null,
      entradaEstoque: null,
    }
  );
}

// ======================================================
// FIM - BASE COMPARTILHADA DE SOLICITAÇÕES
// ======================================================
