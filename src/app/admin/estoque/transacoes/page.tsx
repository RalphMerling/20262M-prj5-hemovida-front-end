"use client";

import Link from "next/link";

import {
  useCallback,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";

import type { FormEvent } from "react";

// ======================================================
// MS2 - ESTOQUE
// Componentes compartilhados da Bia
// ======================================================

import { MENU_ESTOQUE } from "@/auth/menus";
import { lerSessao, CARGO_POR_PERFIL } from "@/auth/sessao";
import { Sidebar } from "@/components/layout/Sidebar";

import {
  Button,
  ButtonLink,
} from "@/components/ui/Button";

// ======================================================
// MS2 - ESTOQUE
// Importação da base compartilhada de bolsas
// ======================================================

import {
  obterDataHoje,
  converterDataParaUTC,
  DISTRIBUICAO_ESTOQUE,
} from "@/data/estoque/bolsas";

// ======================================================
// MS2 - ESTOQUE
// Importação da base compartilhada de transações
// ======================================================

import {
  obterTransacoes,
  calcularResumoTransacoes,
  agruparTransacoesPorData,
  EVENTO_TRANSACOES_ALTERADAS,
  type Transacao,
} from "@/data/estoque/transacoes";

// ======================================================
// TIPOS DE DADOS
// ======================================================

type Filtros = {
  periodo: string;
  tipo: string;
  status: string;
};

type DadosGrafico = {
  data: string;
  quantidade: number;
};

// ======================================================
// CONFIGURAÇÃO INICIAL DO RELATÓRIO
//
// Apresenta todos os registros da base compartilhada.
// ======================================================

const FILTROS_INICIAIS: Filtros = {
  periodo: "Todos",
  tipo: "Todos",
  status: "Todos",
};

const MILISSEGUNDOS_POR_DIA =
  24 * 60 * 60 * 1000;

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
// MONITORAR ALTERAÇÕES NAS TRANSAÇÕES
//
// Atualiza os indicadores e gráficos quando houver
// alterações simuladas na sessão do navegador.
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
// FORMATAR DATA PARA O GRÁFICO
// ======================================================

function formatarData(data: string): string {

  const [, mes, dia] = data.split("-");

  return `${dia}/${mes}`;
}

// ======================================================
// MS2 - ESTOQUE
// Gráfico de rosca
//
// Apresenta a distribuição das transações
// entre entradas e saídas.
//
// Os valores são calculados a partir dos registros
// resultantes dos filtros aplicados.
// ======================================================

function GraficoRosca({
  entradas,
  saidas,
}: {
  entradas: number;
  saidas: number;
}) {

  const total = entradas + saidas;

  const raio = 75;

  const circunferencia =
    2 * Math.PI * raio;

  const percentualEntradas =
    total > 0
      ? entradas / total
      : 0;

  const percentualSaidas =
    total > 0
      ? saidas / total
      : 0;

  const comprimentoEntradas =
    percentualEntradas *
    circunferencia;

  const comprimentoSaidas =
    percentualSaidas *
    circunferencia;

  const legenda = [
    {
      nome: "Saídas",
      valor: saidas,
      cor: "#14528F",
    },
    {
      nome: "Entradas",
      valor: entradas,
      cor: "#98D8E2",
    },
  ];

  return (
    <div className="flex flex-col items-center">

      <svg
        viewBox="0 0 220 220"
        className="h-[230px] w-[230px]"
        role="img"
        aria-label={`Entradas: ${entradas}; Saídas: ${saidas}`}
      >

        {/* CÍRCULO DE FUNDO */}

        <circle
          cx="110"
          cy="110"
          r={raio}
          fill="none"
          stroke="#E5E7EB"
          strokeWidth="38"
        />

        {/* ENTRADAS */}

        {entradas > 0 && (

          <circle
            cx="110"
            cy="110"
            r={raio}
            fill="none"
            stroke="#98D8E2"
            strokeWidth="38"
            strokeDasharray={`${comprimentoEntradas} ${
              circunferencia -
              comprimentoEntradas
            }`}
            transform="rotate(-90 110 110)"
          />

        )}

        {/* SAÍDAS */}

        {saidas > 0 && (

          <circle
            cx="110"
            cy="110"
            r={raio}
            fill="none"
            stroke="#14528F"
            strokeWidth="38"
            strokeDasharray={`${comprimentoSaidas} ${
              circunferencia -
              comprimentoSaidas
            }`}
            strokeDashoffset={
              -comprimentoEntradas
            }
            transform="rotate(-90 110 110)"
          />

        )}

        {/* SETAS CENTRAIS */}

        <g
          fill="none"
          stroke="#14528F"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >

          <path d="M97 105 H122 L116 99" />
          <path d="M122 105 L116 111" />

          <path d="M123 118 H98 L104 112" />
          <path d="M98 118 L104 124" />

        </g>

      </svg>

      {/* LEGENDA */}

      <div className="mt-3 w-full max-w-[240px] space-y-3">

        {legenda.map((item) => (

          <div
            key={item.nome}
            className="flex items-center gap-3 text-sm text-preto"
          >

            <span
              className="h-4 w-4 rounded-full"
              style={{
                backgroundColor: item.cor,
              }}
            />

            <span className="flex-1">
              {item.nome}
            </span>

            <span className="font-medium">
              {total > 0
                ? Math.round(
                    (item.valor / total) * 100
                  )
                : 0}
              %
            </span>

          </div>

        ))}

      </div>

    </div>
  );
}

// ======================================================
// MS2 - ESTOQUE
// Gráfico de barras
//
// Agrupa as transações por data.
//
// A escala vertical é calculada automaticamente.
// O gráfico permite rolagem horizontal quando
// existirem muitas datas para exibição.
// ======================================================

function GraficoBarras({
  dados,
}: {
  dados: DadosGrafico[];
}) {

  const alturaMaxima = 240;

  const maiorQuantidade = Math.max(
    0,
    ...dados.map(
      (item) => item.quantidade
    )
  );

  // CALCULAR A ESCALA VERTICAL

  const intervalo = Math.max(
    1,
    Math.ceil(
      maiorQuantidade / 4
    )
  );

  const limiteEixo =
    intervalo * 4;

  // DEFINIR LARGURA MÍNIMA
  // Evita sobreposição das datas.

  const larguraMinima =
    Math.max(
      320,
      dados.length * 52 + 44
    );

  // NENHUM REGISTRO

  if (dados.length === 0) {
    return (
      <div className="flex h-[270px] items-center justify-center">

        <p className="text-sm text-gray-600">
          Nenhuma transação encontrada para
          os filtros selecionados.
        </p>

      </div>
    );
  }

  return (

    <div className="w-full overflow-x-auto">

      <div
        style={{
          minWidth: larguraMinima,
        }}
      >

        <div className="flex gap-3">

          {/* EIXO VERTICAL */}

          <div
            className="flex w-8 flex-col justify-between text-right text-sm text-gray-700"
            style={{
              height: alturaMaxima,
            }}
          >

            {[4, 3, 2, 1, 0].map(
              (indice) => (

                <span key={indice}>
                  {intervalo * indice}
                </span>

              )
            )}

          </div>

          {/* ÁREA DO GRÁFICO */}

          <div
            className="relative min-w-0 flex-1 border-b border-l border-gray-300"
            style={{
              height: alturaMaxima,
            }}
          >

            {/* LINHAS HORIZONTAIS */}

            {[0, 25, 50, 75, 100].map(
              (posicao) => (

                <div
                  key={posicao}
                  className="absolute left-0 right-0 border-t border-gray-300"
                  style={{
                    top: `${posicao}%`,
                  }}
                />

              )
            )}

            {/* BARRAS */}

            <div className="absolute inset-0 flex items-end justify-around gap-3 px-3">

              {dados.map((item) => {

                const altura =
                  (item.quantidade /
                    limiteEixo) * 100;

                return (

                  <div
                    key={item.data}
                    className="flex h-full min-w-0 flex-1 items-end justify-center"
                  >

                    <div
                      title={`${formatarData(
                        item.data
                      )}: ${item.quantidade} transações`}
                      className="w-full max-w-[46px] bg-[#14528F]"
                      style={{
                        height: `${altura}%`,
                      }}
                    />

                  </div>

                );
              })}

            </div>

          </div>

        </div>

        {/* DATAS */}

        <div className="ml-11 mt-3 flex justify-around gap-3 px-3">

          {dados.map((item) => (

            <div
              key={item.data}
              className="min-w-0 flex-1 whitespace-nowrap text-center text-xs font-medium text-preto"
            >
              {formatarData(
                item.data
              )}
            </div>

          ))}

        </div>

      </div>

    </div>

  );
}

// ======================================================
// MS2 - ESTOQUE
// Relatório de transações
//
// Utiliza a mesma base compartilhada do Dashboard,
// da Lista e dos Detalhes das transações.
//
// Preservados:
// - Filtros de período, tipo sanguíneo e status
// - Indicadores de total, entradas e saídas
// - Gráfico de rosca
// - Gráfico de barras
// - Navegação entre abas
// - Botão Voltar
// ======================================================

export default function RelatorioTransacoesPage() {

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
  // DATA DE REFERÊNCIA
  //
  // Obtida no navegador.
  // Evita utilizar a data do build estático.
  // ====================================================

  const dataReferencia = useSyncExternalStore(
    inscreverNavegador,
    obterDataHoje,
    obterSnapshotServidor
  );

  // ====================================================
  // OBTER TRANSAÇÕES DA BASE COMPARTILHADA
  //
  // Inclui as alterações simuladas armazenadas
  // no sessionStorage.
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

  const snapshotTransacoes = useSyncExternalStore(
    inscreverTransacoes,
    obterSnapshotTransacoes,
    obterSnapshotServidor
  );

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
  // CAMPOS DOS FILTROS
  // ====================================================

  const [periodo, setPeriodo] = useState(
    FILTROS_INICIAIS.periodo
  );

  const [tipo, setTipo] = useState(
    FILTROS_INICIAIS.tipo
  );

  const [status, setStatus] = useState(
    FILTROS_INICIAIS.status
  );

  // FILTROS APLICADOS

  const [filtros, setFiltros] =
    useState<Filtros>(
      FILTROS_INICIAIS
    );

  // ====================================================
  // MS2 - ESTOQUE
  // Filtrar as transações
  //
  // Período: data da transação.
  // Tipo sanguíneo: bolsas vinculadas à transação.
  // Status: comparação exata.
  // ====================================================

  const transacoesFiltradas = useMemo(() => {

    if (!dataReferencia) {
      return [];
    }

    const referencia =
      converterDataParaUTC(
        dataReferencia
      );

    return transacoes.filter(
      (transacao) => {

        const dataTransacao =
          converterDataParaUTC(
            transacao.data
          );

        const diferencaDias = Math.floor(
          (referencia -
            dataTransacao) /
            MILISSEGUNDOS_POR_DIA
        );

        // FILTRO POR PERÍODO

        const atendePeriodo =
          filtros.periodo === "Todos" ||
          (
            diferencaDias >= 0 &&
            diferencaDias <
              Number(filtros.periodo)
          );

        // FILTRO POR TIPO SANGUÍNEO
        //
        // Verifica todas as bolsas associadas
        // à transação.

        const atendeTipo =
          filtros.tipo === "Todos" ||
          transacao.bolsas.some(
            (bolsa) =>
              bolsa.tipoSanguineo ===
              filtros.tipo
          );

        // FILTRO POR STATUS

        const atendeStatus =
          filtros.status === "Todos" ||
          transacao.status ===
            filtros.status;

        return (
          atendePeriodo &&
          atendeTipo &&
          atendeStatus
        );

      }
    );

  }, [
    transacoes,
    filtros,
    dataReferencia,
  ]);

  // ====================================================
  // CALCULAR RESUMO DAS TRANSAÇÕES
  //
  // Todos os indicadores são calculados a partir
  // das transações resultantes dos filtros.
  // ====================================================

  const resumoTransacoes = useMemo(
    () =>
      calcularResumoTransacoes(
        transacoesFiltradas
      ),
    [transacoesFiltradas]
  );

  // ====================================================
  // AGRUPAR TRANSAÇÕES POR DATA
  //
  // Utiliza os registros da base compartilhada.
  // Não existem mais datas ou quantidades fixas.
  // ====================================================

  const dadosGrafico = useMemo(
    () =>
      agruparTransacoesPorData(
        transacoesFiltradas
      ),
    [transacoesFiltradas]
  );

  // ====================================================
  // INDICADORES DO RELATÓRIO
  // ====================================================

  const indicadores = [
    {
      titulo: "Total de transações",
      valor: resumoTransacoes.total,
    },
    {
      titulo: "Entradas",
      valor: resumoTransacoes.entradas,
    },
    {
      titulo: "Saídas",
      valor: resumoTransacoes.saidas,
    },
  ];

  // ====================================================
  // GERAR RELATÓRIO
  // ====================================================

  function gerarRelatorio(
    evento: FormEvent<HTMLFormElement>
  ) {

    evento.preventDefault();

    setFiltros({
      periodo,
      tipo,
      status,
    });
  }

  return (
    <div className="flex min-h-screen bg-cinza-azulado">

      {/* ========================================
          MS2 - ESTOQUE
          Sidebar compartilhada criada pela Bia
          ======================================== */}

      <Sidebar
        itens={MENU_ESTOQUE}
        usuario={usuarioEstoque}
      />

      {/* CONTEÚDO PRINCIPAL */}

      <main className="min-w-0 flex-1 px-10 py-12">

        {/* TÍTULO */}

        <h1 className="mb-7 text-2xl font-bold text-azul-1">
          Relatórios
        </h1>

        {/* ==========================================
            ABAS DE NAVEGAÇÃO
            ========================================== */}

        <div className="mb-12 flex gap-6">

          {/* ABA ESTOQUE */}

          <Link
            href="/admin/estoque/relatorios"
            className="pb-2 text-lg font-semibold text-[#71819B] hover:text-azul-1"
          >
            Estoque
          </Link>

          {/* ABA TRANSAÇÕES ATIVA */}

          <span className="border-b-[3px] border-azul-1 pb-2 text-lg font-bold text-azul-1">
            Transações
          </span>

        </div>

        {/* ==========================================
            MS2 - ESTOQUE
            Filtros do relatório
            ========================================== */}

        <form
          onSubmit={gerarRelatorio}
          className="mb-16 grid grid-cols-[1fr_1fr_1fr_auto] items-end gap-6"
        >

          {/* PERÍODO */}

          <div>

            <label
              htmlFor="periodo"
              className="mb-3 block text-lg font-semibold text-azul-1"
            >
              Período
            </label>

            <select
              id="periodo"
              value={periodo}
              onChange={(evento) =>
                setPeriodo(
                  evento.target.value
                )
              }
              className="w-full rounded-md border border-gray-300 bg-card px-3 py-3 text-sm text-preto"
            >

              <option value="7">
                Últimos 7 dias
              </option>

              <option value="30">
                Últimos 30 dias
              </option>

              <option value="90">
                Últimos 90 dias
              </option>

              <option value="Todos">
                Todo o período
              </option>

            </select>

          </div>

          {/* TIPO SANGUÍNEO */}

          <div>

            <label
              htmlFor="tipoSanguineo"
              className="mb-3 block text-lg font-semibold text-azul-1"
            >
              Tipo sanguíneo
            </label>

            <select
              id="tipoSanguineo"
              value={tipo}
              onChange={(evento) =>
                setTipo(
                  evento.target.value
                )
              }
              className="w-full rounded-md border border-gray-300 bg-card px-3 py-3 text-sm text-preto"
            >

              <option value="Todos">
                Todos
              </option>

              {DISTRIBUICAO_ESTOQUE.map(
                (item) => (

                  <option
                    key={item.tipo}
                    value={item.tipo}
                  >
                    {item.tipo}
                  </option>

                )
              )}

            </select>

          </div>

          {/* STATUS */}

          <div>

            <label
              htmlFor="status"
              className="mb-3 block text-lg font-semibold text-azul-1"
            >
              Status
            </label>

            <select
              id="status"
              value={status}
              onChange={(evento) =>
                setStatus(
                  evento.target.value
                )
              }
              className="w-full rounded-md border border-gray-300 bg-card px-3 py-3 text-sm text-preto"
            >

              <option value="Todos">
                Todos
              </option>

              <option value="Entregue">
                Entregue
              </option>

              <option value="Pendente">
                Pendente
              </option>

              <option value="Cancelada">
                Cancelada
              </option>

            </select>

          </div>

          {/* ========================================
              MS2 - ESTOQUE
              Botão compartilhado da Bia
              ======================================== */}

          <Button
            type="submit"
            variante="secundario"
            tamanho="sm"
            className="h-[46px] px-5 text-sm"
          >
            Gerar relatório
          </Button>

        </form>

        {/* ==========================================
            MS2 - ESTOQUE
            Indicadores calculados automaticamente
            ========================================== */}

        <section className="mb-10 grid grid-cols-3 gap-5">

          {indicadores.map((indicador) => (

            <div
              key={indicador.titulo}
              className="flex min-h-[100px] flex-col justify-between bg-card p-5"
            >

              <h2 className="text-sm font-medium text-gray-800">
                {indicador.titulo}
              </h2>

              <p className="text-4xl font-bold text-azul-2">
                {snapshotTransacoes
                  ? indicador.valor
                  : "—"}
              </p>

            </div>

          ))}

        </section>

        {/* ==========================================
            MS2 - ESTOQUE
            Informação sobre os indicadores
            ========================================== */}

        <p className="mb-6 text-sm text-gray-600">

          {filtros.status === "Todos"
            ? "Os indicadores consideram todas as transações, incluindo entregues, pendentes e canceladas."
            : `Os indicadores consideram somente transações com status ${filtros.status}.`}

        </p>

        {/* ==========================================
            MS2 - ESTOQUE
            Gráficos do relatório
            ========================================== */}

        <section className="grid grid-cols-[1fr_2fr] gap-4">

          {/* GRÁFICO DE ROSCA */}

          <div className="rounded-lg bg-card px-5 py-7 shadow-sm">

            <h2 className="mb-6 text-center text-sm font-semibold text-preto">
              Tipos de transação
            </h2>

            <GraficoRosca
              entradas={
                resumoTransacoes.entradas
              }
              saidas={
                resumoTransacoes.saidas
              }
            />

          </div>

          {/* GRÁFICO DE BARRAS */}

          <div className="min-w-0 bg-card px-7 py-7">

            <h2 className="mb-6 text-sm font-semibold text-preto">
              Transações por período
            </h2>

            <div className="mt-10">

              <GraficoBarras
                dados={dadosGrafico}
              />

            </div>

          </div>

        </section>

        {/* ========================================
            MS2 - ESTOQUE
            Botão Voltar padronizado da Bia
            Destino: Lista de Transações
            ======================================== */}

        <div className="mt-10 flex justify-end">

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
// FIM - RELATÓRIO DE TRANSAÇÕES DO MS2
// ======================================================
