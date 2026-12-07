
// ======================================================
// HEMOVIDA - MS2 ESTOQUE
// Controle compartilhado de reservas de bolsas
//
// Permite consultar as reservas sem criar dependência
// circular entre solicitacoes.ts e transacoes.ts.
//
// Suporta:
// - Mock local;
// - Base acadêmica do servidor Senac.
//
// Não realiza operações na API ou no banco de dados.
// ======================================================

import { USAR_MOCK } from "@/services/api";

// ======================================================
// ARMAZENAMENTO DAS SOLICITAÇÕES
//
// Mantém a chave original do localhost.
//
// A base acadêmica do Senac utiliza uma chave
// independente para evitar mistura entre ambientes.
// ======================================================

export const CHAVE_SOLICITACOES =
  "hemovida.ms2.solicitacoes.estado.v1";

export const CHAVE_SOLICITACOES_DEMONSTRACAO =
  "hemovida.ms2.solicitacoes.demonstracao.estado.v1";

export const EVENTO_SOLICITACOES_ALTERADAS =
  "hemovida:ms2:solicitacoes-alteradas";

// ======================================================
// ORIGEM DAS RESERVAS
// ======================================================

export type OrigemReserva =
  | "mock"
  | "demonstracao";

// ======================================================
// DADOS NECESSÁRIOS PARA CONSULTAR RESERVAS
// ======================================================

type RegistroReserva = {
  status?: string;
  bolsa?: string | null;
};

type RegistrosReservas = Record<
  string,
  RegistroReserva
>;

// ======================================================
// NORMALIZAR IDENTIFICADORES
// ======================================================

function normalizarId(id: string): string {
  return id.trim().toUpperCase();
}

// ======================================================
// IDENTIFICAR ORIGEM PADRÃO
//
// Preserva o funcionamento das chamadas existentes.
//
// As operações acadêmicas devem informar
// explicitamente a origem "demonstracao".
// ======================================================

function obterOrigemPadrao(): OrigemReserva {
  return USAR_MOCK
    ? "mock"
    : "demonstracao";
}

// ======================================================
// OBTER CHAVE DE ARMAZENAMENTO
// ======================================================

export function obterChaveSolicitacoes(
  origem: OrigemReserva = obterOrigemPadrao()
): string {
  return origem === "mock"

    ? CHAVE_SOLICITACOES

    : CHAVE_SOLICITACOES_DEMONSTRACAO;
}

// ======================================================
// LER RESERVAS ARMAZENADAS
//
// Não altera os dados da sessão.
//
// Consulta somente o armazenamento correspondente
// à origem informada.
//
// Não realiza requisições à API.
// ======================================================

function lerRegistrosReservas(
  origem: OrigemReserva
): RegistrosReservas {

  if (
    typeof window === "undefined"
  ) {
    return {};
  }

  // Impede o acesso à base mock no ambiente Senac.

  if (
    origem === "mock" &&
    !USAR_MOCK
  ) {
    return {};
  }

  // Impede o acesso à base acadêmica do Senac
  // durante a execução do mock local.

  if (
    origem === "demonstracao" &&
    USAR_MOCK
  ) {
    return {};
  }

  const chave =
    obterChaveSolicitacoes(origem);

  const dados =
    window.sessionStorage.getItem(
      chave
    );

  if (!dados) {
    return {};
  }

  const registros: unknown =
    JSON.parse(dados);

  if (
    !registros ||
    typeof registros !== "object" ||
    Array.isArray(registros)
  ) {
    throw new Error(
      "Não foi possível verificar as reservas de bolsas."
    );
  }

  return registros as RegistrosReservas;
}

// ======================================================
// OBTER IDS DAS BOLSAS RESERVADAS
//
// Solicitações pendentes e aprovadas mantêm
// a reserva de suas bolsas vinculadas.
//
// Uma alteração sem status explícito corresponde
// a uma solicitação originalmente pendente.
//
// Solicitações canceladas não mantêm reservas.
//
// As reservas acadêmicas são independentes dos
// registros reais da API.
// ======================================================

export function obterIdsBolsasReservadas(
  ignorarSolicitacaoId?: string,
  origem: OrigemReserva = obterOrigemPadrao()
): string[] {

  const registros =
    lerRegistrosReservas(
      origem
    );

  const solicitacaoIgnorada =
    ignorarSolicitacaoId
      ? normalizarId(ignorarSolicitacaoId)
      : null;

  const ids = new Set<string>();

  for (
    const [id, registro] of
    Object.entries(registros)
  ) {

    // Ignorar a reserva da própria solicitação.

    if (
      normalizarId(id) ===
      solicitacaoIgnorada
    ) {
      continue;
    }

    // Validar os dados armazenados.

    if (
      !registro ||
      typeof registro !== "object" ||
      Array.isArray(registro)
    ) {
      throw new Error(
        "Não foi possível verificar as reservas de bolsas."
      );
    }

    // Solicitações originalmente pendentes
    // podem não possuir alteração de status.

    const status =
      registro.status ?? "Pendente";

    // Somente solicitações pendentes e aprovadas
    // mantêm reservas.

    if (
      status !== "Pendente" &&
      status !== "Aprovada"
    ) {
      continue;
    }

    // Adicionar o identificador da bolsa reservada.

    if (
      typeof registro.bolsa === "string" &&
      registro.bolsa.trim()
    ) {
      const idBolsa =
        normalizarId(
          registro.bolsa
        );

      // A base acadêmica do Senac utiliza
      // exclusivamente identificadores BOL.
      //
      // Identificadores numéricos da API não
      // podem ser tratados como reservas acadêmicas.

      if (
        origem === "demonstracao" &&
        !/^BOL-\d{3,}$/.test(idBolsa)
      ) {
        throw new Error(
          "Identificador de bolsa acadêmica inválido."
        );
      }

      ids.add(idBolsa);
    }
  }

  return [...ids];
}

// ======================================================
// VERIFICAR SE UMA BOLSA ESTÁ RESERVADA
//
// Permite ignorar a reserva da própria solicitação.
//
// Mantém compatibilidade com as chamadas existentes
// em solicitacoes.ts e transacoes.ts.
// ======================================================

export function bolsaReservadaEmSolicitacao(
  idBolsa: string,
  ignorarSolicitacaoId?: string,
  origem: OrigemReserva = obterOrigemPadrao()
): boolean {

  const idNormalizado =
    normalizarId(idBolsa);

  // Nunca considera um identificador numérico
  // da API como uma reserva acadêmica.

  if (
    origem === "demonstracao" &&
    !/^BOL-\d{3,}$/.test(idNormalizado)
  ) {
    return false;
  }

  return obterIdsBolsasReservadas(
    ignorarSolicitacaoId,
    origem
  ).includes(
    idNormalizado
  );
}

// ======================================================
// FIM - CONTROLE COMPARTILHADO DE RESERVAS
// ======================================================
