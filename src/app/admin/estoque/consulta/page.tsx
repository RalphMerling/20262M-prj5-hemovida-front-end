"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";

import {
  Suspense,
  useCallback,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";

import { MENU_ESTOQUE } from "@/auth/menus";
import { lerSessao, CARGO_POR_PERFIL } from "@/auth/sessao";
import { Sidebar } from "@/components/layout/Sidebar";
import { Button, ButtonLink } from "@/components/ui/Button";

// ======================================================
// MS2 - ESTOQUE
// Importação da base compartilhada de bolsas
// ======================================================

import {
  obterDataHoje,
  formatarData,
  consultarBolsasAVencer,
  pesquisarBolsas,
  DIAS_ALERTA_VENCIMENTO,
  type Bolsa,
  type StatusBolsa,
} from "@/data/estoque/bolsas";

// ======================================================
// MS2 - ESTOQUE
// Importação da base compartilhada de transações
// ======================================================

import {
  obterEstoqueAtualizado,
  EVENTO_TRANSACOES_ALTERADAS,
} from "@/data/estoque/transacoes";

// ======================================================
// MS2 - ESTOQUE
// Configuração da paginação
// ======================================================

const ITENS_POR_PAGINA = 8;

// ======================================================
// MS2 - ESTOQUE
// Identificação do usuário autenticado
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
// Permite atualizar a consulta após novas entradas
// ou saídas de bolsas do estoque simulado.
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
// Ícone de pesquisa
// ======================================================

function Lupa({
  tamanho = 21,
}: {
  tamanho?: number;
}) {

  return (
    <svg
      width={tamanho}
      height={tamanho}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >

      <circle cx="11" cy="11" r="7" />

      <path d="m16 16 5 5" />

    </svg>
  );
}

// ======================================================
// MS2 - ESTOQUE
// Cores dos status
// ======================================================

function corStatus(
  status: StatusBolsa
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
  }
}

// ======================================================
// MS2 - ESTOQUE
// Tela Consulta de Estoque
//
// Utiliza o estoque atualizado:
//
// - Bolsas iniciais da demonstração
// - Novas entradas por doação
// - Retirada de bolsas descartadas
//
// Os dados são compartilhados com o Dashboard
// e armazenados durante a sessão do navegador.
// ======================================================

function ConsultaEstoque() {

  // ====================================================
  // MS2 - ESTOQUE
  // Recuperação do usuário autenticado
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
  // MS2 - ESTOQUE
  // Estados da página
  // ====================================================

  const [busca, setBusca] =
    useState("");

  const [paginaAtual, setPaginaAtual] =
    useState(1);

  // ====================================================
  // MS2 - ESTOQUE
  // Data de referência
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
  // Filtro de alerta recebido pelo Dashboard
  //
  // O filtro é obtido diretamente dos parâmetros da URL,
  // eliminando a necessidade de useEffect e setState.
  // ====================================================

  const parametros = useSearchParams();

  const somenteAVencer =
    parametros.get("status") === "a-vencer";

  // ====================================================
  // MS2 - ESTOQUE
  // Obter o estoque atualizado
  //
  // Utiliza a mesma função empregada no Dashboard.
  //
  // O snapshot permite acompanhar alterações
  // na base compartilhada de transações.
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
  // CONVERTER O SNAPSHOT EM REGISTROS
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
  // VERIFICAR CARREGAMENTO DO ESTOQUE
  // ====================================================

  const dadosCarregados = Boolean(
    dataReferencia &&
    snapshotBolsas
  );

  // ====================================================
  // MS2 - ESTOQUE
  // Pesquisa combinada com o filtro de vencimento
  //
  // O filtro de vencimento utiliza a mesma função
  // empregada no cálculo do indicador do Dashboard.
  //
  // A pesquisa por tipo sanguíneo completo utiliza
  // comparação exata, conforme a base compartilhada.
  // ====================================================

  const bolsasFiltradas = useMemo(
    () => {

      const bolsasParaConsulta =
        somenteAVencer

          ? consultarBolsasAVencer(
              bolsas
            )

          : bolsas;

      return pesquisarBolsas(
        bolsasParaConsulta,
        busca
      );

    },
    [
      bolsas,
      busca,
      somenteAVencer,
    ]
  );

  // ====================================================
  // MS2 - ESTOQUE
  // Paginação
  //
  // A quantidade de páginas é calculada de acordo
  // com o estoque atualizado e os filtros aplicados.
  // ====================================================

  const totalPaginas = Math.max(
    1,
    Math.ceil(
      bolsasFiltradas.length /
      ITENS_POR_PAGINA
    )
  );

  // Evita exibir uma página que deixou de existir
  // após a retirada de bolsas do estoque.

  const paginaExibida = Math.min(
    paginaAtual,
    totalPaginas
  );

  const inicio =
    (paginaExibida - 1) *
    ITENS_POR_PAGINA;

  const bolsasPagina =
    bolsasFiltradas.slice(
      inicio,
      inicio + ITENS_POR_PAGINA
    );

  // ====================================================
  // MS2 - ESTOQUE
  // Atualizar pesquisa e retornar à primeira página
  // ====================================================

  function atualizarBusca(
    valor: string
  ) {

    setBusca(valor);

    setPaginaAtual(1);
  }

  // ====================================================
  // MS2 - ESTOQUE
  // Limpar filtro de bolsas A vencer
  //
  // A alteração da URL atualiza automaticamente
  // o valor retornado por useSearchParams.
  // ====================================================

  function limparFiltroVencimento() {

    setPaginaAtual(1);

    const url = new URL(
      window.location.href
    );

    url.searchParams.delete(
      "status"
    );

    window.history.replaceState(
      null,
      "",
      url.pathname +
        url.search +
        url.hash
    );
  }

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

      <main className="min-w-0 flex-1 px-10 py-12">

        {/* BARRA DE PESQUISA */}

        <form
          role="search"
          onSubmit={(evento) =>
            evento.preventDefault()
          }
          className="mb-10 flex overflow-hidden rounded-md border border-gray-300 bg-card"
        >

          <input
            type="search"
            placeholder="Buscar por tipo sanguíneo, código da bolsa, validade ou status"
            aria-label="Buscar bolsas por tipo, código, validade ou status"
            value={busca}
            onChange={(evento) =>
              atualizarBusca(
                evento.target.value
              )
            }
            className="w-full px-4 py-3 text-preto outline-none placeholder:text-preto/50"
          />

          <Button
            type="submit"
            variante="suave"
            tamanho="sm"
            aria-label="Pesquisar bolsas"
            className="rounded-none border-l border-gray-300 px-5"
          >

            <Lupa />

          </Button>

        </form>

        {/* TÍTULO */}

        <h1 className="mb-10 text-2xl font-bold text-azul-1">
          Estoque de bolsas de Sangue
        </h1>

        {/* ==========================================
            MS2 - ESTOQUE
            Indicador do filtro ativo
            ========================================== */}

        {somenteAVencer && (

          <div className="mb-6 flex items-center justify-between gap-4 rounded-md border border-[#E8D09E] bg-[#FFF0D4] px-5 py-3">

            <div className="flex items-center gap-3">

              <span className="rounded-full bg-[#F4D18B] px-3 py-1 text-sm font-semibold text-azul-1">
                A vencer
              </span>

              <p
                className="text-sm font-medium text-azul-1"
                role="status"
              >

                {dadosCarregados ? (

                  <>
                    Exibindo {bolsasFiltradas.length} bolsa(s)
                    com vencimento em até{" "}
                    {DIAS_ALERTA_VENCIMENTO} dias.
                  </>

                ) : (

                  "Carregando bolsas em alerta de vencimento..."

                )}

              </p>

            </div>

            <Button
              type="button"
              variante="voltar"
              tamanho="sm"
              onClick={limparFiltroVencimento}
            >
              Limpar filtro
            </Button>

          </div>

        )}

        {/* ==========================================
            MS2 - ESTOQUE
            Tabela de estoque atualizado
            ========================================== */}

        <div className="overflow-x-auto bg-card">

          <table className="w-full border-collapse text-center text-sm">

            {/* CABEÇALHO */}

            <thead className="bg-[#D1E1F1] text-azul-1">

              <tr>

                <th className="px-3 py-3">
                  ID da Bolsa
                </th>

                <th className="px-3 py-3">
                  Tipo Sanguíneo
                </th>

                <th className="px-3 py-3">
                  Data da Entrada
                </th>

                <th className="px-3 py-3">
                  Data de Validade
                </th>

                <th className="px-3 py-3">
                  Status
                </th>

                <th className="px-3 py-3">
                  Volume (mL)
                </th>

                <th className="px-3 py-3">
                  Detalhes do item
                </th>

              </tr>

            </thead>

            {/* REGISTROS */}

            <tbody>

              {bolsasPagina.map((bolsa) => (

                <tr
                  key={bolsa.id}
                  className="h-[66px] border-b border-gray-100 text-preto hover:bg-gray-50"
                >

                  {/* ID DA BOLSA */}

                  <td className="px-3 font-semibold">
                    {bolsa.id}
                  </td>

                  {/* TIPO SANGUÍNEO */}

                  <td className="px-3 font-semibold">
                    {bolsa.tipo}
                  </td>

                  {/* DATA DE ENTRADA */}

                  <td className="px-3">
                    {formatarData(
                      bolsa.entrada
                    )}
                  </td>

                  {/* DATA DE VALIDADE */}

                  <td className="px-3">
                    {formatarData(
                      bolsa.validade
                    )}
                  </td>

                  {/* STATUS */}

                  <td className="px-3">

                    <span
                      className={`inline-block min-w-28 rounded-full px-3 py-2 font-medium text-azul-1 ${corStatus(
                        bolsa.status
                      )}`}
                    >
                      {bolsa.status}
                    </span>

                  </td>

                  {/* VOLUME */}

                  <td className="px-3">
                    {bolsa.volume}
                  </td>

                  {/* DETALHES */}

                  <td className="px-3">

                    <Link
                      href={`/admin/estoque/consulta/detalhe?id=${bolsa.id}`}
                      aria-label={`Detalhes da bolsa ${bolsa.id}`}
                      title={`Consultar ${bolsa.id}`}
                      className="inline-flex rounded p-2 text-azul-1 hover:bg-azul-3/30"
                    >

                      <Lupa tamanho={23} />

                    </Link>

                  </td>

                </tr>

              ))}

              {/* CARREGAMENTO DO ESTOQUE */}

              {!dadosCarregados && (

                <tr>

                  <td
                    colSpan={7}
                    className="px-4 py-12 text-gray-600"
                    role="status"
                  >
                    Carregando estoque...
                  </td>

                </tr>

              )}

              {/* NENHUM RESULTADO */}

              {dadosCarregados &&
                bolsasPagina.length === 0 && (

                <tr>

                  <td
                    colSpan={7}
                    className="px-4 py-12 text-gray-600"
                  >
                    Nenhuma bolsa encontrada para os
                    filtros selecionados.
                  </td>

                </tr>

              )}

            </tbody>

          </table>

        </div>

        {/* ==========================================
            MS2 - ESTOQUE
            Paginação
            ========================================== */}

        <div className="mt-12 flex items-center justify-between">

          <div className="flex items-center gap-3">

            {/* PÁGINA ANTERIOR */}

            <Button
              type="button"
              variante="suave"
              tamanho="sm"
              onClick={() =>
                setPaginaAtual(
                  Math.max(
                    1,
                    paginaExibida - 1
                  )
                )
              }
              disabled={
                !dadosCarregados ||
                paginaExibida === 1
              }
              aria-label="Página anterior"
              className="min-w-8 !px-2 !py-1 text-base"
            >
              ‹
            </Button>

            {/* NÚMEROS DAS PÁGINAS */}

            {Array.from(
              {
                length: totalPaginas,
              },
              (_, indice) =>
                indice + 1
            ).map((pagina) => (

              <Button
                key={pagina}
                type="button"
                variante={
                  paginaExibida === pagina
                    ? "secundario"
                    : "suave"
                }
                tamanho="sm"
                onClick={() =>
                  setPaginaAtual(
                    pagina
                  )
                }
                disabled={!dadosCarregados}
                aria-label={`Página ${pagina}`}
                aria-current={
                  paginaExibida === pagina
                    ? "page"
                    : undefined
                }
                className="min-w-8 !px-2 !py-1"
              >
                {pagina}
              </Button>

            ))}

            {/* PRÓXIMA PÁGINA */}

            <Button
              type="button"
              variante="suave"
              tamanho="sm"
              onClick={() =>
                setPaginaAtual(
                  Math.min(
                    totalPaginas,
                    paginaExibida + 1
                  )
                )
              }
              disabled={
                !dadosCarregados ||
                paginaExibida === totalPaginas
              }
              aria-label="Próxima página"
              className="min-w-8 !px-2 !py-1 text-base"
            >
              ›
            </Button>

          </div>

          {/* CONTADOR DE REGISTROS */}

          <p
            className="text-sm font-semibold text-preto"
            aria-live="polite"
          >

            {dadosCarregados ? (

              <>

                {bolsasFiltradas.length === 0
                  ? 0
                  : inicio + 1}

                {" - "}

                {Math.min(
                  inicio + ITENS_POR_PAGINA,
                  bolsasFiltradas.length
                )}

                {" de "}

                {bolsasFiltradas.length} itens

              </>

            ) : (

              "Carregando..."

            )}

          </p>

        </div>

        {/* ==========================================
            MS2 - ESTOQUE
            Botão Voltar ao Dashboard
            ========================================== */}

        <div className="mt-14 flex justify-end">

          <ButtonLink
            href="/admin/estoque"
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

export default function ConsultaEstoquePage() {

  return (
    <Suspense fallback={null}>
      <ConsultaEstoque />
    </Suspense>
  );
}

// ======================================================
// FIM - CONSULTA DE ESTOQUE DO MS2
// ======================================================
