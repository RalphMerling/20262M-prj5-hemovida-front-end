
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
// Componentes compartilhados da Bia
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
// CONFIGURAÇÃO COMPARTILHADA DA API
// ======================================================

import { USAR_MOCK } from "@/services/api";

// ======================================================
// BASE COMPARTILHADA DE SOLICITAÇÕES
// ======================================================

import {
  inscreverSolicitacoes,
  obterSnapshotSolicitacoes,
  obterSnapshotSolicitacoesServidor,
  pesquisarSolicitacoes,
  type Solicitacao,
  type StatusSolicitacao,
} from "@/data/estoque/solicitacoes";

// ======================================================
// CONFIGURAÇÃO DA PAGINAÇÃO
// ======================================================

const ITENS_POR_PAGINA = 8;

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

  const sessao = noNavegador
    ? lerSessao()
    : null;

  return {
    noNavegador,

    possuiSessao: Boolean(sessao?.token),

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

function formatarData(data: string): string {
  const [ano, mes, dia] =
    data.split("-");

  return `${dia}/${mes}/${ano}`;
}

// ======================================================
// CORES DOS STATUS
//
// Inclui o status Aprovada, utilizando a mesma
// cor da página de detalhes da solicitação.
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
// CABEÇALHO COMPARTILHADO DA TABELA
//
// Preserva as seis colunas do layout original.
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
// MS2 - ESTOQUE
// LISTA DE SOLICITAÇÕES - MODO MOCK
//
// Utiliza a base compartilhada de solicitações.
//
// As alterações realizadas na página de detalhes
// são recuperadas automaticamente.
//
// Preserva:
// - Identificação do usuário.
// - Pesquisa.
// - Tabela.
// - Paginação.
// - Consulta de detalhes.
// - Navegação para Transações.
// ======================================================

function SolicitacoesMock() {
  // ====================================================
  // RECUPERAR USUÁRIO AUTENTICADO
  // ====================================================

  const { usuarioEstoque } =
    useUsuarioEstoque();

  // ====================================================
  // MONITORAR A BASE COMPARTILHADA
  //
  // O snapshot é uma string estável.
  // Evita renderizações infinitas.
  //
  // Atualizações são recuperadas pelo evento
  // compartilhado de solicitações.
  // ====================================================

  const snapshot = useSyncExternalStore(
    inscreverSolicitacoes,
    obterSnapshotSolicitacoes,
    obterSnapshotSolicitacoesServidor
  );

  // ====================================================
  // RECUPERAR SOLICITAÇÕES ATUALIZADAS
  // ====================================================

  const solicitacoes = useMemo(
    () => JSON.parse(snapshot) as Solicitacao[],
    [snapshot]
  );

  // ====================================================
  // PESQUISA E PAGINAÇÃO
  // ====================================================

  const [busca, setBusca] =
    useState("");

  const [paginaAtual, setPaginaAtual] =
    useState(1);

  // ====================================================
  // FILTRAR SOLICITAÇÕES
  //
  // Utiliza a função de pesquisa compartilhada.
  //
  // Permite pesquisar por:
  // - ID da solicitação.
  // - Hospital solicitante.
  // - Profissional solicitante.
  // - Tipo sanguíneo.
  // - Status.
  // - ID da bolsa vinculada.
  // - Data.
  //
  // Pesquisa exata por tipo sanguíneo e status.
  // ====================================================

  const solicitacoesFiltradas = useMemo(
    () =>
      pesquisarSolicitacoes(
        solicitacoes,
        busca
      ),
    [solicitacoes, busca]
  );

  // ====================================================
  // PAGINAÇÃO
  // ====================================================

  const totalPaginas = Math.max(
    1,

    Math.ceil(
      solicitacoesFiltradas.length /
        ITENS_POR_PAGINA
    )
  );

  const paginaExibida = Math.min(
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

  function atualizarBusca(valor: string) {
    setBusca(valor);
    setPaginaAtual(1);
  }

  // ====================================================
  // INTERFACE DA PÁGINA
  // ====================================================

  return (
    <div className="flex min-h-screen bg-cinza-azulado">

      {/* SIDEBAR COMPARTILHADA DA BIA */}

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
            placeholder="Buscar solicitação"
            aria-label="Buscar solicitação"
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
            aria-label="Pesquisar solicitações"
            className="rounded-none border-l border-gray-300 px-5"
          >
            <Search
              size={22}
              aria-hidden="true"
            />
          </Button>
        </form>

        {/* TÍTULO */}

        <h1 className="mb-8 text-2xl font-bold text-azul-1">
          Solicitações dos Hospitais
        </h1>

        {/* RESUMO DOS RESULTADOS DA PESQUISA */}

        {busca.trim() && (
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
              onClick={() =>
                atualizarBusca("")
              }
            >
              Limpar pesquisa
            </Button>

          </div>
        )}

        {/* TABELA DE SOLICITAÇÕES */}

        <div className="overflow-x-auto bg-card">

          <table className="w-full border-collapse text-center text-sm">

            <CabecalhoTabela />

            <tbody>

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

                    {/* DETALHES */}

                    <td className="px-4">

                      <Link
                        href={`/admin/estoque/solicitacoes/detalhe?id=${encodeURIComponent(
                          solicitacao.id
                        )}`}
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

              {/* NENHUMA SOLICITAÇÃO ENCONTRADA */}

              {solicitacoesPagina.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-12 text-gray-600"
                  >
                    Nenhuma solicitação encontrada.
                  </td>
                </tr>
              )}

            </tbody>

          </table>

        </div>

        {/* PAGINAÇÃO */}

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
              disabled={paginaExibida === 1}
              aria-label="Página anterior"
              className="min-w-8 !px-2 !py-1 text-base"
            >
              ‹
            </Button>

            {/* NÚMEROS DAS PÁGINAS */}

            {Array.from(
              { length: totalPaginas },
              (_, indice) => indice + 1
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
                  setPaginaAtual(pagina)
                }
                disabled={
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
          </p>

        </div>

        {/* BOTÃO VOLTAR PADRONIZADO DA BIA */}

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

      </main>

    </div>
  );
}

// ======================================================
// MS2 - ESTOQUE
// LISTA DE SOLICITAÇÕES - MODO REAL
//
// Enquanto a integração das solicitações hospitalares
// não estiver concluída:
//
// - Preserva o layout original.
// - Mantém a pesquisa desabilitada.
// - Mantém a paginação desabilitada.
// - Não apresenta registros fictícios.
// - Não apresenta informações técnicas ao usuário.
//
// A ausência de sessão válida redireciona
// automaticamente para o login.
// ======================================================

function SolicitacoesApi() {
  // ====================================================
  // NAVEGAÇÃO
  // ====================================================

  const router = useRouter();

  // ====================================================
  // RECUPERAR USUÁRIO AUTENTICADO
  // ====================================================

  const {
    noNavegador,
    possuiSessao,
    usuarioEstoque,
  } = useUsuarioEstoque();

  // ====================================================
  // REDIRECIONAMENTO AUTOMÁTICO PARA LOGIN
  // ====================================================

  useEffect(() => {
    if (
      noNavegador &&
      !possuiSessao
    ) {
      router.replace("/admin/login");
    }
  }, [
    noNavegador,
    possuiSessao,
    router,
  ]);

  // ====================================================
  // PROTEGER A INTERFACE DURANTE A VERIFICAÇÃO
  // DA SESSÃO E O REDIRECIONAMENTO
  // ====================================================

  if (
    !noNavegador ||
    !possuiSessao
  ) {
    return null;
  }

  // ====================================================
  // INTERFACE DA PÁGINA - MODO REAL
  // ====================================================

  return (
    <div className="flex min-h-screen bg-cinza-azulado">

      {/* SIDEBAR COMPARTILHADA DA BIA */}

      <Sidebar
        itens={MENU_ESTOQUE}
        usuario={usuarioEstoque}
      />

      {/* CONTEÚDO PRINCIPAL */}

      <main className="min-w-0 flex-1 px-10 py-12">

        {/* BARRA DE PESQUISA */}

        <div className="mb-10 flex overflow-hidden rounded-md border border-gray-300 bg-card">

          <input
            type="search"
            placeholder="Buscar solicitação"
            aria-label="Buscar solicitação"
            disabled
            className="w-full cursor-not-allowed bg-gray-100 px-4 py-3 text-preto outline-none placeholder:text-preto/50"
          />

          <Button
            type="button"
            variante="suave"
            tamanho="sm"
            aria-label="Pesquisar solicitações"
            disabled
            className="rounded-none border-l border-gray-300 px-5"
          >
            <Search
              size={22}
              aria-hidden="true"
            />
          </Button>

        </div>

        {/* TÍTULO */}

        <h1 className="mb-8 text-2xl font-bold text-azul-1">
          Solicitações dos Hospitais
        </h1>

        {/* TABELA DE SOLICITAÇÕES */}

        <div className="overflow-x-auto bg-card">

          <table className="w-full border-collapse text-center text-sm">

            <CabecalhoTabela />

            <tbody>

              <tr>
                <td
                  colSpan={6}
                  className="px-4 py-12 text-gray-600"
                  role="status"
                >
                  Consulta temporariamente indisponível.
                </td>
              </tr>

            </tbody>

          </table>

        </div>

        {/* PAGINAÇÃO */}

        <div className="mt-12 flex items-center justify-between">

          <div className="flex items-center gap-3">

            {/* PÁGINA ANTERIOR */}

            <Button
              type="button"
              variante="suave"
              tamanho="sm"
              disabled
              aria-label="Página anterior"
              className="min-w-8 !px-2 !py-1 text-base"
            >
              ‹
            </Button>

            {/* PÁGINA ATUAL */}

            <Button
              type="button"
              variante="secundario"
              tamanho="sm"
              disabled
              aria-label="Página 1"
              className="min-w-8 !px-2 !py-1"
            >
              1
            </Button>

            {/* PRÓXIMA PÁGINA */}

            <Button
              type="button"
              variante="suave"
              tamanho="sm"
              disabled
              aria-label="Próxima página"
              className="min-w-8 !px-2 !py-1 text-base"
            >
              ›
            </Button>

          </div>

          {/* TOTAL DE REGISTROS INDISPONÍVEL */}

          <p
            className="text-sm font-semibold text-preto"
            aria-label="Total de solicitações indisponível"
          >
            — solicitações
          </p>

        </div>

        {/* BOTÃO VOLTAR PADRONIZADO DA BIA */}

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

      </main>

    </div>
  );
}

// ======================================================
// SELECIONAR MODO DE FUNCIONAMENTO
//
// Utiliza a configuração compartilhada existente,
// sem alterações no Jenkinsfile ou nas variáveis
// de ambiente.
// ======================================================

export default function SolicitacoesPage() {
  if (USAR_MOCK) {
    return <SolicitacoesMock />;
  }

  return <SolicitacoesApi />;
}

// ======================================================
// FIM - CONSULTA DE SOLICITAÇÕES DO MS2 ESTOQUE
// ======================================================
