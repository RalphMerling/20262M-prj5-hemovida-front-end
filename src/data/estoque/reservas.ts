
// ======================================================
// HEMOVIDA - MS2 ESTOQUE
// Controle compartilhado de reservas de bolsas
//
// Permite consultar as reservas sem criar dependência
// circular entre solicitacoes.ts e transacoes.ts.
//
// Utilizado exclusivamente no modo mock.
// ======================================================

import { USAR_MOCK } from "@/services/api";

// ======================================================
// ARMAZENAMENTO DAS SOLICITAÇÕES
// ======================================================

export const CHAVE_SOLICITACOES =
  "hemovida.ms2.solicitacoes.estado.v1";

export const EVENTO_SOLICITACOES_ALTERADAS =
  "hemovida:ms2:solicitacoes-alteradas";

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
// LER RESERVAS ARMAZENADAS
//
// Não altera os dados da sessão.
// ======================================================

function lerRegistrosReservas():
  RegistrosReservas {

  if (
    !USAR_MOCK ||
    typeof window === "undefined"
  ) {
    return {};
  }

  const dados =
    window.sessionStorage.getItem(
      CHAVE_SOLICITACOES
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
// ======================================================

export function obterIdsBolsasReservadas(
  ignorarSolicitacaoId?: string
): string[] {

  const registros =
    lerRegistrosReservas();

  const solicitacaoIgnorada =
    ignorarSolicitacaoId
      ? normalizarId(ignorarSolicitacaoId)
      : null;

  const ids = new Set<string>();

  for (
    const [id, registro] of
    Object.entries(registros)
  ) {

    if (
      normalizarId(id) ===
      solicitacaoIgnorada
    ) {
      continue;
    }

    if (
      !registro ||
      typeof registro !== "object"
    ) {
      throw new Error(
        "Não foi possível verificar as reservas de bolsas."
      );
    }

    const status =
      registro.status ?? "Pendente";

    if (
      status !== "Pendente" &&
      status !== "Aprovada"
    ) {
      continue;
    }

    if (
      typeof registro.bolsa === "string" &&
      registro.bolsa.trim()
    ) {
      ids.add(
        normalizarId(registro.bolsa)
      );
    }
  }

  return [...ids];
}

// ======================================================
// VERIFICAR SE UMA BOLSA ESTÁ RESERVADA
// ======================================================

export function bolsaReservadaEmSolicitacao(
  idBolsa: string,
  ignorarSolicitacaoId?: string
): boolean {

  const idNormalizado =
    normalizarId(idBolsa);

  return obterIdsBolsasReservadas(
    ignorarSolicitacaoId
  ).includes(
    idNormalizado
  );
}

// ======================================================
// FIM - CONTROLE COMPARTILHADO DE RESERVAS
// ======================================================
