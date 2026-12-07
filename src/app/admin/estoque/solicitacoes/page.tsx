
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

import {
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";

import { Search } from "lucide-react";

// ======================================================
// MS2 - ESTOQUE
// COMPONENTES COMPARTILHADOS
// ======================================================

import { MENU_ESTOQUE } from "@/auth/menus";

import {
  lerSessao,
  CARGO_POR_PERFIL,
} from "@/auth/sessao";

import { Sidebar } from "@/components/layout/Sidebar";

import {
  Button,
  ButtonLink,
} from "@/components/ui/Button";

// ======================================================
// CONFIGURAÇÃO DA API
// ======================================================

import { USAR_MOCK } from "@/services/api";

// ======================================================
// BASE COMPARTILHADA DE SOLICITAÇÕES
// ======================================================

import {
  USAR_SOLICITACOES_ACADEMICAS,
  inscreverSolicitacoes,
  obterSnapshotSolicitacoes,
  obterSnapshotSolicitacoesServidor,
  pesquisarSolicitacoes,
  type Solicitacao,
  type StatusSolicitacao,
} from "@/data/estoque/solicitacoes";

// ======================================================
// CONFIGURAÇÃO INTERNA
// ======================================================

const CONSULTA_DISPONIVEL =
  USAR_SOLICITACOES_ACADEMICAS;

const ITENS_POR_PAGINA = 8;

const QUANTIDADE_COLUNAS = 6;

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

// ======================================================
// RECUPERAR USUÁRIO AUTENTICADO
// ======================================================

function useUsuarioEstoque() {
  const noNavegador = useSyncExternalStore(
    inscreverNavegador,
    estaNoNavegador,
    estaNoServidor
  );

  const sessao =
    noNavegador
      ? lerSessao()
      : null;

  return {
    noNavegador,

    possuiSessao:
      Boolean(sessao?.token),

    usuarioEstoque: {
      nome: sessao?.nome ?? "",

      cargo: sessao
        ? CARGO_POR_PERFIL[sessao.perfil]
        : "",
    },
  };
}

// ======================================================
// FORMATAR DATA
// ======================================================

function formatarData(
  data: string
): string {

  const correspondencia =
    /^(\d{4})-(\d{2})-(\d{2})$/.exec(
      data
    );

  if (!correspondencia) {
    return "—";
  }

  const [, ano, mes, dia] =
    correspondencia;

  return `${dia}/${mes}/${ano}`;
}

// ======================================================
// CORES DOS STATUS
// ======================================================

function corStatus(
  status: StatusSolicitacao
): string {

  switch (status) {

    case "Entregue":
      return "bg-[#D0EEE8]";

    case "Pendente":
      return "bg-[#FFF0D4]";

    case "Aprovada":
      return "bg-[#CDE9D5]";

    case "Cancelada":
      return "bg-[#F9D4D8]";
  }
}

// ======================================================
// CABEÇALHO DA TABELA
// ======================================================

function CabecalhoTabela() {
  return (
    <thead className="bg-[#D1E1F1] text-azul-1">

      <tr>

        <th className="px-4 py-3">
          ID da Solicitação
        </th>

        <th className="px-4 py-3">
          Data
        </th>

        <th className="px-4 py-3">
          Hospital Solicitante
        </th>

        <th className="px-4 py-3">
          Tipo Sanguíneo
        </th>

        <th className="px-4 py-3">
          Status
        </th>

        <th className="px-4 py-3">
          Detalhes
        </th>

      </tr>

    </thead>
  );
}

// ======================================================
// GERAR LINK PARA DETALHES
// ======================================================

function obterHrefSolicitacao(
  id: string
): string {

  const codigo =
    encodeURIComponent(id);

  const href =
    `/admin/estoque/solicitacoes/detalhe?id=${codigo}`;

  if (
    !USAR_MOCK &&
    CONSULTA_DISPONIVEL
  ) {
    return `${href}&origem=demonstracao`;
  }

  return href;
}

// ======================================================
// MS2 - ESTOQUE
// CONSULTA DE SOLICITAÇÕES
// ======================================================

export default function SolicitacoesPage() {

  // ====================================================
  // NAVEGAÇÃO
  // ====================================================

  const router = useRouter();

  // ====================================================
  // USUÁRIO AUTENTICADO
  // ====================================================

  const {
    noNavegador,
    possuiSessao,
    usuarioEstoque,
  } = useUsuarioEstoque();

  // ====================================================
  // PROTEGER ACESSO
  // ====================================================

  useEffect(() => {

    if (
      !USAR_MOCK &&
      noNavegador &&
      !possuiSessao
    ) {
      router.replace(
        "/admin/login"
      );
    }

  }, [
    noNavegador,
    possuiSessao,
    router,
  ]);

  // ====================================================
  // MONITORAR SOLICITAÇÕES
  //
  // Atualiza a listagem quando uma solicitação
  // é modificada.
  // ====================================================

  const snapshot = useSyncExternalStore(
    inscreverSolicitacoes,
    obterSnapshotSolicitacoes,
    obterSnapshotSolicitacoesServidor
  );

  // ====================================================
  // VERIFICAR DISPONIBILIDADE DOS DADOS
  // ====================================================

  const dadosCarregados =
    CONSULTA_DISPONIVEL &&
    noNavegador &&
    (
      USAR_MOCK ||
      possuiSessao
    );

  // ====================================================
  // RECUPERAR SOLICITAÇÕES
  // ====================================================

  const solicitacoes =
    useMemo<Solicitacao[]>(() => {

      if (
        !dadosCarregados ||
        !snapshot
      ) {
        return [];
      }

      try {

        const registros: unknown =
          JSON.parse(snapshot);

        if (
          !Array.isArray(registros)
        ) {
          return [];
        }

        return registros as Solicitacao[];

      } catch {
        return [];
      }

    }, [
      snapshot,
      dadosCarregados,
    ]);

  // ====================================================
  // ESTADOS DA CONSULTA
  // ====================================================

  const [busca, setBusca] =
    useState("");

  const [paginaAtual, setPaginaAtual] =
    useState(1);

  // ====================================================
  // FILTRAR SOLICITAÇÕES
  //
  // Pesquisa por:
  //
  // - ID da solicitação;
  // - Hospital;
  // - Profissional;
  // - Tipo sanguíneo;
  // - Status;
  // - ID da bolsa;
  // - Data.
  // ====================================================

  const solicitacoesFiltradas =
    useMemo(() => {

      if (
        !CONSULTA_DISPONIVEL ||
        !dadosCarregados
      ) {
        return [];
      }

      return pesquisarSolicitacoes(
        solicitacoes,
        busca
      );

    }, [
      solicitacoes,
      busca,
      dadosCarregados,
    ]);

  // ====================================================
  // CALCULAR PAGINAÇÃO
  // ====================================================

  const totalPaginas =
    Math.max(
      1,

      Math.ceil(
        solicitacoesFiltradas.length /
        ITENS_POR_PAGINA
      )
    );

  const paginaExibida =
    Math.min(
      paginaAtual,
      totalPaginas
    );

  const inicio =
    (paginaExibida - 1) *
    ITENS_POR_PAGINA;

  const solicitacoesPagina =
    solicitacoesFiltradas.slice(
      inicio,
      inicio + ITENS_POR_PAGINA
    );

  // ====================================================
  // ATUALIZAR PESQUISA
  // ====================================================

  function atualizarBusca(
    valor: string
  ) {
    setBusca(valor);
    setPaginaAtual(1);
  }

  // ====================================================
  // LIMPAR PESQUISA
  // ====================================================

  function limparPesquisa() {
    setBusca("");
    setPaginaAtual(1);
  }

  // ====================================================
  // PROTEGER INTERFACE DURANTE AUTENTICAÇÃO
  // ====================================================

  if (
    !USAR_MOCK &&
    (
      !noNavegador ||
      !possuiSessao
    )
  ) {
    return null;
  }

  // ====================================================
  // INTERFACE DA PÁGINA
  // ====================================================

  return (
    <div className="flex min-h-screen bg-cinza-azulado">

      {/* SIDEBAR COMPARTILHADA */}

      <Sidebar
        itens={MENU_ESTOQUE}
        usuario={usuarioEstoque}
      />

      {/* CONTEÚDO PRINCIPAL */}

      <main className="min-w-0 flex-1 px-10 py-12">

        {/* ============================================
            BARRA DE PESQUISA
            ============================================ */}

        <form
          role="search"
          onSubmit={(evento) =>
            evento.preventDefault()
          }
          className="mb-10 flex overflow-hidden rounded-md border border-gray-300 bg-card"
        >

          <input
            type="search"
            placeholder="Buscar solicitação"
            aria-label="Buscar solicitação"
            value={busca}
            disabled={
              !CONSULTA_DISPONIVEL ||
              !dadosCarregados
            }
            onChange={(evento) =>
              atualizarBusca(
                evento.target.value
              )
            }
            className="w-full px-4 py-3 text-preto outline-none placeholder:text-preto/50 disabled:cursor-not-allowed disabled:bg-gray-100"
          />

          <Button
            type="submit"
            variante="suave"
            tamanho="sm"
            aria-label="Pesquisar solicitações"
            disabled={
              !CONSULTA_DISPONIVEL ||
              !dadosCarregados
            }
            className="rounded-none border-l border-gray-300 px-5"
          >

            <Search
              size={22}
              aria-hidden="true"
            />

          </Button>

        </form>

        {/* ============================================
            TÍTULO DA PÁGINA
            ============================================ */}

        <h1 className="mb-8 text-2xl font-bold text-azul-1">

          Solicitações dos Hospitais

        </h1>

        {/* ============================================
            RESUMO DOS RESULTADOS
            ============================================ */}

        {busca.trim() &&
          dadosCarregados &&
          CONSULTA_DISPONIVEL && (

            <div className="mb-6 flex items-center justify-between">

              <p
                role="status"
                className="text-sm font-medium text-azul-1"
              >

                {solicitacoesFiltradas.length}

                {" solicitação(ões) encontrada(s)."}

              </p>

              <Button
                type="button"
                variante="voltar"
                tamanho="sm"
                onClick={limparPesquisa}
              >

                Limpar pesquisa

              </Button>

            </div>

          )}

        {/* ============================================
            TABELA DE SOLICITAÇÕES
            ============================================ */}

        <div className="overflow-x-auto bg-card">

          <table className="w-full border-collapse text-center text-sm">

            <CabecalhoTabela />

            <tbody>

              {/* REGISTROS DA TABELA */}

              {solicitacoesPagina.map(
                (solicitacao) => (

                  <tr
                    key={solicitacao.id}
                    className="h-[66px] border-b border-gray-100 text-preto hover:bg-gray-50"
                  >

                    {/* ID DA SOLICITAÇÃO */}

                    <td className="px-4 font-semibold">

                      {solicitacao.id}

                    </td>

                    {/* DATA */}

                    <td className="px-4">

                      {formatarData(
                        solicitacao.data
                      )}

                    </td>

                    {/* HOSPITAL SOLICITANTE */}

                    <td className="px-4 font-medium">

                      {solicitacao.hospital}

                    </td>

                    {/* TIPO SANGUÍNEO */}

                    <td className="px-4 font-semibold">

                      {solicitacao.tipoSanguineo}

                    </td>

                    {/* STATUS */}

                    <td className="px-4">

                      <span
                        className={`inline-block min-w-28 rounded-full px-3 py-2 font-medium text-azul-1 ${corStatus(
                          solicitacao.status
                        )}`}
                      >

                        {solicitacao.status}

                      </span>

                    </td>

                    {/* CONSULTAR DETALHES */}

                    <td className="px-4">

                      <Link
                        href={obterHrefSolicitacao(
                          solicitacao.id
                        )}
                        aria-label={`Detalhes da solicitação ${solicitacao.id}`}
                        title={`Consultar ${solicitacao.id}`}
                        className="inline-flex rounded p-2 text-azul-1 hover:bg-azul-3/30"
                      >

                        <Search
                          size={23}
                          aria-hidden="true"
                        />

                      </Link>

                    </td>

                  </tr>

                )
              )}

              {/* ======================================
                  CONSULTA INDISPONÍVEL
                  ====================================== */}

              {!CONSULTA_DISPONIVEL && (

                <tr>

                  <td
                    colSpan={QUANTIDADE_COLUNAS}
                    className="px-4 py-12 text-gray-600"
                    role="status"
                  >

                    Consulta temporariamente indisponível.

                  </td>

                </tr>

              )}

              {/* ======================================
                  CARREGAMENTO
                  ====================================== */}

              {CONSULTA_DISPONIVEL &&
                !dadosCarregados && (

                  <tr>

                    <td
                      colSpan={QUANTIDADE_COLUNAS}
                      className="px-4 py-12 text-gray-600"
                      role="status"
                    >

                      Carregando solicitações...

                    </td>

                  </tr>

                )}

              {/* ======================================
                  NENHUMA SOLICITAÇÃO ENCONTRADA
                  ====================================== */}

              {CONSULTA_DISPONIVEL &&
                dadosCarregados &&
                solicitacoesPagina.length === 0 && (

                  <tr>

                    <td
                      colSpan={QUANTIDADE_COLUNAS}
                      className="px-4 py-12 text-gray-600"
                    >

                      {busca.trim()

                        ? "Nenhuma solicitação encontrada para a pesquisa."

                        : "Nenhuma solicitação encontrada."}

                    </td>

                  </tr>

                )}

            </tbody>

          </table>

        </div>

        {/* ============================================
            PAGINAÇÃO
            ============================================ */}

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
                !CONSULTA_DISPONIVEL ||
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

            ).map(
              (pagina) => (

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
                  disabled={
                    !CONSULTA_DISPONIVEL ||
                    !dadosCarregados ||
                    solicitacoesFiltradas.length === 0
                  }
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

              )
            )}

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
                !CONSULTA_DISPONIVEL ||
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

            {!CONSULTA_DISPONIVEL ? (

              "— solicitações"

            ) : !dadosCarregados ? (

              "Carregando..."

            ) : (

              <>

                {solicitacoesFiltradas.length === 0
                  ? 0
                  : inicio + 1}

                {" - "}

                {Math.min(
                  inicio + ITENS_POR_PAGINA,
                  solicitacoesFiltradas.length
                )}

                {" de "}

                {solicitacoesFiltradas.length}

                {" solicitações"}

              </>

            )}

          </p>

        </div>

        {/* ============================================
            BOTÃO VOLTAR PARA TRANSAÇÕES
            ============================================ */}

        <div className="mt-14 flex justify-end">

          <ButtonLink
            href="/admin/estoque/transacoes"
            variante="voltar"
            tamanho="md"
            className="min-w-32"
          >

            Voltar

          </ButtonLink>

        </div>

        {/* INFORMAÇÃO GERAL DO AMBIENTE */}

        {!USAR_MOCK &&
          CONSULTA_DISPONIVEL && (

            <footer className="mt-10 text-xs text-gray-600">

              Ambiente acadêmico — dados de exemplo.
              Não destinado ao uso clínico.

            </footer>

          )}

      </main>

    </div>
  );
}

// ======================================================
// FIM - CONSULTA DE SOLICITAÇÕES DO MS2 ESTOQUE
// ======================================================
