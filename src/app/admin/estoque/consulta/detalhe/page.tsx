"use client";

import Link from "next/link";

import {
  notFound,
  useSearchParams,
} from "next/navigation";

import {
  Suspense,
  useCallback,
  useMemo,
  useSyncExternalStore,
} from "react";

// ======================================================
// MS2 - ESTOQUE
// Componentes compartilhados da Bia
// ======================================================

import { MENU_ESTOQUE } from "@/auth/menus";
import { lerSessao, CARGO_POR_PERFIL } from "@/auth/sessao";
import { Sidebar } from "@/components/layout/Sidebar";
import { ButtonLink } from "@/components/ui/Button";

// ======================================================
// MS2 - ESTOQUE
// Importação da base compartilhada de bolsas
// ======================================================

import {
  obterDataHoje,
  formatarData,
  obterDataColetaBolsa,
  buscarBolsaPorId,
  type Bolsa,
  type StatusBolsa,
} from "@/data/estoque/bolsas";

// ======================================================
// MS2 - ESTOQUE
// Importação da base compartilhada de transações
// ======================================================

import {
  obterEstoqueAtualizado,
  obterTransacoes,
  consultarHistoricoBolsa,
  EVENTO_TRANSACOES_ALTERADAS,
  type Transacao,
} from "@/data/estoque/transacoes";

// ======================================================
// MS2 - ESTOQUE
// Status exclusivos da consulta de detalhes
//
// Descartada e Entregue não fazem parte dos
// indicadores do estoque atual.
// ======================================================

type StatusBolsaDetalhada =
  | StatusBolsa
  | "Descartada"
  | "Entregue";

// ======================================================
// MS2 - ESTOQUE
// Dados apresentados na consulta de detalhes
// ======================================================

type BolsaDetalhada = Omit<
  Bolsa,
  "status" | "coleta"
> & {
  coleta: string;
  status: StatusBolsaDetalhada;
};

// ======================================================
// IDENTIFICAÇÃO DO NAVEGADOR
// ======================================================

function inscreverNavegador() {
  return () => {};
}

function estaNoNavegador() {
  return true;
}

function estaNoServidor() {
  return false;
}

function obterSnapshotServidor() {
  return "";
}

// ======================================================
// MS2 - ESTOQUE
// Monitorar alterações nas transações
//
// Permite atualizar os detalhes e o histórico
// após novas movimentações.
// ======================================================

function inscreverTransacoes(
  atualizar: () => void
) {

  window.addEventListener(
    EVENTO_TRANSACOES_ALTERADAS,
    atualizar
  );

  return () => {

    window.removeEventListener(
      EVENTO_TRANSACOES_ALTERADAS,
      atualizar
    );

  };
}

// ======================================================
// MS2 - ESTOQUE
// Cores dos status
//
// Mantida a padronização da Consulta de estoque.
// Acrescentados os status históricos.
// ======================================================

function corStatus(
  status: StatusBolsaDetalhada
): string {

  switch (status) {

    case "Disponível":
      return "bg-[#D0EEE8]";

    case "A vencer":
      return "bg-[#FFF0D4]";

    case "Em uso":
      return "bg-[#CCDEF4]";

    case "Vencida":
      return "bg-[#F9D4D8]";

    case "Descartada":
      return "bg-gray-200 text-gray-700";

    case "Entregue":
      return "bg-[#CCDEF4]";
  }
}

// ======================================================
// MS2 - ESTOQUE
// Campo de consulta
// ======================================================

function CampoConsulta({
  titulo,
  valor,
}: {
  titulo: string;
  valor: string;
}) {

  return (
    <div>

      <p className="mb-3 block text-xl font-semibold text-preto">
        {titulo}
      </p>

      <div className="min-h-10 rounded-md border border-gray-300 bg-card px-4 py-2 text-base font-medium text-preto">
        {valor}
      </div>

    </div>
  );
}

// ======================================================
// MS2 - ESTOQUE
// Recuperar os dados completos da bolsa
//
// Primeiro consulta o estoque atualizado.
//
// Caso a bolsa não esteja mais no estoque,
// procura uma transação de saída concluída.
//
// Dessa forma, uma bolsa descartada continua
// disponível para consulta histórica.
// ======================================================

function localizarBolsaDetalhada(
  bolsas: readonly Bolsa[],
  transacoes: readonly Transacao[],
  id: string
): BolsaDetalhada | null {

  const idNormalizado = id
    .trim()
    .toUpperCase();

  // ====================================================
  // CONSULTAR O ESTOQUE ATUAL
  // ====================================================

  const bolsaAtual =
    buscarBolsaPorId(
      bolsas,
      idNormalizado
    );

  if (bolsaAtual) {

    return {

      ...bolsaAtual,

      coleta: obterDataColetaBolsa(
        bolsaAtual
      ),

    };

  }

  // ====================================================
  // CONSULTAR SAÍDAS CONCLUÍDAS
  //
  // Transações pendentes ou canceladas não
  // representam saídas efetivadas.
  // ====================================================

  const transacaoSaida = transacoes
    .filter(
      (transacao) =>

        transacao.status === "Entregue" &&

        transacao.movimentacao === "Saída" &&

        transacao.bolsas.some(
          (bolsa) =>
            bolsa.id === idNormalizado
        )

    )
    .sort(
      (a, b) =>

        b.data.localeCompare(a.data) ||

        b.id.localeCompare(
          a.id,
          "pt-BR",
          { numeric: true }
        )

    )[0];

  // NÃO EXISTE SAÍDA CONCLUÍDA

  if (!transacaoSaida) {
    return null;
  }

  // ====================================================
  // RECUPERAR OS DADOS HISTÓRICOS DA BOLSA
  // ====================================================

  const bolsaHistorica =
    transacaoSaida.bolsas.find(
      (bolsa) =>
        bolsa.id === idNormalizado
    );

  if (!bolsaHistorica) {
    return null;
  }

  // ====================================================
  // IDENTIFICAR STATUS HISTÓRICO
  // ====================================================

  const status: StatusBolsaDetalhada =

    transacaoSaida.tipo ===
      "Saída por descarte"

      ? "Descartada"

      : "Entregue";

  return {

    id: bolsaHistorica.id,

    tipo:
      bolsaHistorica.tipoSanguineo,

    volume:
      bolsaHistorica.volume,

    coleta:
      bolsaHistorica.coleta,

    entrada:
      bolsaHistorica.entrada,

    validade:
      bolsaHistorica.validade,

    status,

  };
}

// ======================================================
// MS2 - ESTOQUE
// Detalhes da bolsa
//
// Consulta integrada ao estoque atualizado
// e ao histórico de transações.
//
// Dados simulados para fins acadêmicos.
// ======================================================

function DetalhesBolsa() {

  // ====================================================
  // RECUPERAR USUÁRIO AUTENTICADO
  // ====================================================

  const noNavegador = useSyncExternalStore(
    inscreverNavegador,
    estaNoNavegador,
    estaNoServidor
  );

  const sessao = noNavegador
    ? lerSessao()
    : null;

  const usuarioEstoque = {

    nome: sessao?.nome ?? "",

    cargo: sessao
      ? CARGO_POR_PERFIL[sessao.perfil]
      : "",

  };

  // ====================================================
  // IDENTIFICAR A BOLSA CONSULTADA
  // ====================================================

  const parametros =
    useSearchParams();

  const id =
    parametros.get("id") ?? "";

  // ====================================================
  // DATA DE REFERÊNCIA
  //
  // Obtida diretamente no navegador.
  // Evita utilizar a data do build estático.
  // ====================================================

  const dataReferencia = useSyncExternalStore(
    inscreverNavegador,
    obterDataHoje,
    obterSnapshotServidor
  );

  // ====================================================
  // MS2 - ESTOQUE
  // Obter estoque atualizado
  //
  // Inclui novas entradas e exclui as bolsas
  // retiradas por movimentações concluídas.
  // ====================================================

  const obterSnapshotBolsas = useCallback(
    () => {

      if (!dataReferencia) {
        return "";
      }

      return JSON.stringify(
        obterEstoqueAtualizado(
          dataReferencia
        )
      );

    },
    [dataReferencia]
  );

  // ====================================================
  // MONITORAR ALTERAÇÕES NO ESTOQUE
  // ====================================================

  const snapshotBolsas = useSyncExternalStore(
    inscreverTransacoes,
    obterSnapshotBolsas,
    obterSnapshotServidor
  );

  // ====================================================
  // CONVERTER O SNAPSHOT EM REGISTROS DE BOLSAS
  // ====================================================

  const bolsas = useMemo<Bolsa[]>(
    () => {

      if (!snapshotBolsas) {
        return [];
      }

      return JSON.parse(
        snapshotBolsas
      ) as Bolsa[];

    },
    [snapshotBolsas]
  );

  // ====================================================
  // MS2 - ESTOQUE
  // Obter transações da base compartilhada
  //
  // Inclui as transações originais e todas
  // as movimentações realizadas durante a sessão.
  // ====================================================

  const obterSnapshotTransacoes = useCallback(
    () => {

      if (!dataReferencia) {
        return "";
      }

      return JSON.stringify(
        obterTransacoes(
          dataReferencia
        )
      );

    },
    [dataReferencia]
  );

  // ====================================================
  // MONITORAR ALTERAÇÕES NAS TRANSAÇÕES
  // ====================================================

  const snapshotTransacoes = useSyncExternalStore(
    inscreverTransacoes,
    obterSnapshotTransacoes,
    obterSnapshotServidor
  );

  // ====================================================
  // CONVERTER O SNAPSHOT EM REGISTROS DE TRANSAÇÕES
  // ====================================================

  const transacoes = useMemo<Transacao[]>(
    () => {

      if (!snapshotTransacoes) {
        return [];
      }

      return JSON.parse(
        snapshotTransacoes
      ) as Transacao[];

    },
    [snapshotTransacoes]
  );

  // ====================================================
  // MS2 - ESTOQUE
  // Localizar a bolsa
  //
  // Consulta inicialmente o estoque atualizado.
  // Caso necessário, consulta o histórico.
  // ====================================================

  const bolsa = useMemo(
    () =>
      localizarBolsaDetalhada(
        bolsas,
        transacoes,
        id
      ),
    [
      bolsas,
      transacoes,
      id,
    ]
  );

  // ====================================================
  // MS2 - ESTOQUE
  // Consultar histórico de movimentações
  //
  // Somente transações concluídas representam
  // movimentações efetivamente realizadas.
  //
  // Transações pendentes e canceladas não
  // serão apresentadas neste histórico.
  // ====================================================

  const historico = useMemo(
    () =>
      consultarHistoricoBolsa(
        transacoes,
        id
      ),
    [
      transacoes,
      id,
    ]
  );

  // ====================================================
  // AGUARDAR CARREGAMENTO DAS BASES
  // ====================================================

  if (
    !dataReferencia ||
    !snapshotBolsas ||
    !snapshotTransacoes
  ) {
    return null;
  }

  // ====================================================
  // BOLSA NÃO ENCONTRADA
  // ====================================================

  if (!bolsa) {
    notFound();
  }

  // ====================================================
  // IDENTIFICAR CONSULTA HISTÓRICA
  // ====================================================

  const consultaHistorica =

    bolsa.status === "Descartada" ||

    bolsa.status === "Entregue";

  // ====================================================
  // INTERFACE DA PÁGINA
  // ====================================================

  return (
    <div className="flex min-h-screen bg-cinza-azulado">

      {/* ========================================
          MS2 - ESTOQUE
          Sidebar compartilhada da Bia
          ======================================== */}

      <Sidebar
        itens={MENU_ESTOQUE}
        usuario={usuarioEstoque}
      />

      {/* CONTEÚDO PRINCIPAL */}

      <main className="flex min-w-0 flex-1 flex-col px-12 py-12">

        {/* TÍTULO E SETA VOLTAR */}

        <div className="mb-10 flex items-center gap-5">

          <Link
            href="/admin/estoque/consulta"
            aria-label="Voltar para a lista de estoque"
            className="text-4xl text-preto hover:text-azul-1"
          >
            ←
          </Link>

          <h1 className="text-2xl font-bold text-azul-1">
            Consulta de item de estoque
          </h1>

        </div>

        {/* ========================================
            MS2 - ESTOQUE
            Status da bolsa
            ======================================== */}

        <div className="mb-12 flex justify-end">

          <span
            className={`rounded-full px-7 py-2 text-sm font-semibold ${
              bolsa.status === "Descartada"
                ? "text-gray-700"
                : "text-azul-1"
            } ${corStatus(
              bolsa.status
            )}`}
          >
            {bolsa.status}
          </span>

        </div>

        {/* ========================================
            MS2 - ESTOQUE
            Aviso de consulta histórica
            ======================================== */}

        {consultaHistorica && (

          <div
            role="status"
            className="mb-10 rounded-md border border-gray-300 bg-card px-5 py-3"
          >

            <p className="text-sm font-semibold text-azul-1">
              Consulta histórica
            </p>

            <p className="mt-1 text-sm text-preto">

              {bolsa.status === "Descartada"

                ? "Esta bolsa foi descartada e não faz mais parte do estoque atual."

                : "Esta bolsa foi entregue a um hospital e não faz mais parte do estoque atual."

              }

            </p>

          </div>

        )}

        {/* ========================================
            MS2 - ESTOQUE
            Dados da bolsa
            ======================================== */}

        <section className="grid grid-cols-3 gap-x-16 gap-y-16 px-2">

          {/* ID DA BOLSA */}

          <CampoConsulta
            titulo="ID da bolsa"
            valor={bolsa.id}
          />

          {/* TIPO SANGUÍNEO */}

          <CampoConsulta
            titulo="Tipo sanguíneo"
            valor={bolsa.tipo}
          />

          {/* VOLUME */}

          <CampoConsulta
            titulo="Volume (mL)"
            valor={String(
              bolsa.volume
            )}
          />

          {/* DATA DA COLETA */}

          <CampoConsulta
            titulo="Data da coleta"
            valor={formatarData(
              bolsa.coleta
            )}
          />

          {/* DATA DE VALIDADE */}

          <CampoConsulta
            titulo="Data de validade"
            valor={formatarData(
              bolsa.validade
            )}
          />

          {/* ENTRADA NO ESTOQUE */}

          <CampoConsulta
            titulo="Entrada no estoque"
            valor={formatarData(
              bolsa.entrada
            )}
          />

        </section>

        {/* ========================================
            MS2 - ESTOQUE
            Histórico de movimentações

            Dados obtidos das transações vinculadas
            à bolsa consultada.

            O histórico continua disponível mesmo
            após a retirada da bolsa do estoque.
            ======================================== */}

        <section className="mt-24 px-2">

          <h2 className="mb-8 text-xl font-bold text-preto">
            Histórico de movimentações
          </h2>

          <div className="overflow-x-auto bg-card">

            <table className="w-full border-collapse text-center text-sm">

              {/* CABEÇALHO */}

              <thead className="bg-[#D1E1F1] text-azul-1">

                <tr>

                  <th className="px-4 py-3">
                    Data
                  </th>

                  <th className="px-4 py-3">
                    Movimentação
                  </th>

                  <th className="px-4 py-3">
                    Transação
                  </th>

                  <th className="px-4 py-3">
                    Responsável
                  </th>

                </tr>

              </thead>

              {/* REGISTROS DO HISTÓRICO */}

              <tbody>

                {historico.map(
                  (movimento) => (

                    <tr
                      key={movimento.transacao}
                      className="h-16 border-b border-gray-100 text-preto"
                    >

                      {/* DATA DA MOVIMENTAÇÃO */}

                      <td className="px-4 font-medium">

                        {formatarData(
                          movimento.data
                        )}

                      </td>

                      {/* DESCRIÇÃO */}

                      <td className="px-4 font-medium">

                        {movimento.descricao}

                      </td>

                      {/* ID DA TRANSAÇÃO */}

                      <td className="px-4 font-medium">

                        <Link
                          href={`/admin/estoque/transacoes/detalhe?id=${encodeURIComponent(
                            movimento.transacao
                          )}`}
                          aria-label={`Consultar transação ${movimento.transacao}`}
                          title={`Consultar ${movimento.transacao}`}
                          className="font-semibold text-azul-1 hover:underline"
                        >

                          {movimento.transacao}

                        </Link>

                      </td>

                      {/* RESPONSÁVEL */}

                      <td className="px-4 font-medium">

                        {movimento.responsavel}

                      </td>

                    </tr>

                  )
                )}

                {/* NENHUMA MOVIMENTAÇÃO ENCONTRADA */}

                {historico.length === 0 && (

                  <tr>

                    <td
                      colSpan={4}
                      className="px-4 py-12 text-gray-600"
                    >
                      Nenhuma movimentação concluída
                      encontrada para esta bolsa.
                    </td>

                  </tr>

                )}

              </tbody>

            </table>

          </div>

        </section>

        {/* ========================================
            MS2 - ESTOQUE
            Botão Voltar padronizado da Bia
            Destino: Lista de Consulta do Estoque
            ======================================== */}

        <div className="mt-auto flex justify-end pt-20">

          <ButtonLink
            href="/admin/estoque/consulta"
            variante="voltar"
            tamanho="md"
            className="min-w-32"
          >
            Voltar
          </ButtonLink>

        </div>

      </main>

    </div>
  );
}

// ======================================================
// MS2 - ESTOQUE
// Suspense necessário para a exportação estática
// da página que utiliza useSearchParams.
// ======================================================

export default function DetalhesBolsaPage() {

  return (
    <Suspense fallback={null}>
      <DetalhesBolsa />
    </Suspense>
  );
}

// ======================================================
// FIM - DETALHES DA BOLSA DO MS2 ESTOQUE
// ======================================================
