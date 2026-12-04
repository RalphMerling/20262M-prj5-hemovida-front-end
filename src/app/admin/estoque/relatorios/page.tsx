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
import { Button, ButtonLink } from "@/components/ui/Button";

// ======================================================
// MS2 - ESTOQUE
// Importação da base compartilhada de bolsas
// ======================================================

import {
  obterDataHoje,
  converterDataParaUTC,
  calcularResumoEstoque,
  calcularEstoquePorTipo,
  DISTRIBUICAO_ESTOQUE,
  type Bolsa,
  type ResumoEstoque,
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
// Tipos de dados
// ======================================================

type Filtros = {
  periodo: string;
  tipo: string;
  status: string;
};

// ======================================================
// MS2 - ESTOQUE
// Configuração dos filtros iniciais
//
// O relatório inicia apresentando todas as bolsas
// existentes no estoque atualizado.
// ======================================================

const FILTROS_INICIAIS: Filtros = {
  periodo: "Todos",
  tipo: "Todos",
  status: "Todos",
};

const MILISSEGUNDOS_POR_DIA =
  24 * 60 * 60 * 1000;

// ======================================================
// MS2 - ESTOQUE
// Cores dos status no gráfico
//
// Mantida a padronização original do relatório.
// ======================================================

const coresStatus = [

  {
    nome: "Disponíveis",
    cor: "#870D16",
  },

  {
    nome: "A vencer",
    cor: "#EFC46F",
  },

  {
    nome: "Em uso",
    cor: "#E52A37",
  },

  {
    nome: "Vencidas",
    cor: "#FFC7CC",
  },

];

// ======================================================
// MS2 - ESTOQUE
// Gráfico de rosca
//
// Os valores são recebidos do resumo calculado
// a partir do estoque atualizado.
//
// O gráfico considera os filtros aplicados.
// ======================================================

function GraficoRosca({
  resumo,
}: {
  resumo: ResumoEstoque;
}) {

  const valores = [

    resumo.disponiveis,

    resumo.aVencer,

    resumo.emUso,

    resumo.vencidas,

  ];

  const total = valores.reduce(
    (soma, valor) =>
      soma + valor,
    0
  );

  const raio = 78;

  const circunferencia =
    2 * Math.PI * raio;

  let acumulado = 0;

  const segmentos = valores.map(
    (valor, index) => {

      const comprimento =
        total > 0

          ? (valor / total) *
            circunferencia

          : 0;

      const segmento = {

        cor:
          coresStatus[index].cor,

        comprimento,

        deslocamento:
          -acumulado,

      };

      acumulado += comprimento;

      return segmento;

    }
  );

  return (
    <div className="flex flex-col items-center">

      <svg
        viewBox="0 0 220 220"
        className="h-[230px] w-[230px]"
        role="img"
        aria-label={`Distribuição das bolsas por status: ${resumo.disponiveis} disponíveis, ${resumo.aVencer} a vencer, ${resumo.emUso} em uso e ${resumo.vencidas} vencidas.`}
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

        {/* SEGMENTOS */}

        {segmentos.map(
          (segmento, index) => (

            segmento.comprimento > 0 && (

              <circle
                key={coresStatus[index].nome}
                cx="110"
                cy="110"
                r={raio}
                fill="none"
                stroke={segmento.cor}
                strokeWidth="38"
                strokeDasharray={
                  `${segmento.comprimento} ` +
                  `${circunferencia - segmento.comprimento}`
                }
                strokeDashoffset={
                  segmento.deslocamento
                }
                transform="rotate(-90 110 110)"
              />

            )

          )
        )}

        {/* GOTA CENTRAL */}

        <path
          d="M110 91 C104 102 97 109 97 117
             A13 13 0 0 0 123 117
             C123 109 116 102 110 91Z"
          fill="none"
          stroke="#870D16"
          strokeWidth="2"
        />

      </svg>

      {/* LEGENDA */}

      <div className="mt-2 w-full max-w-[240px] space-y-3">

        {valores.map(
          (valor, index) => (

            <div
              key={coresStatus[index].nome}
              className="flex items-center gap-3 text-sm text-preto"
            >

              <span
                className="h-4 w-4 rounded-full"
                style={{
                  backgroundColor:
                    coresStatus[index].cor,
                }}
              />

              <span className="flex-1">
                {coresStatus[index].nome}
              </span>

              <span
                className="font-medium"
                title={`${valor} bolsa(s)`}
              >

                {total > 0

                  ? Math.round(
                      (valor / total) * 100
                    )

                  : 0}

                %

              </span>

            </div>

          )
        )}

      </div>

    </div>
  );
}

// ======================================================
// MS2 - ESTOQUE
// Gráfico de barras
//
// A escala vertical é calculada automaticamente
// conforme a maior quantidade de bolsas.
//
// A escala acompanha novas entradas e descartes.
// ======================================================

function GraficoBarras({
  dados,
}: {
  dados: {
    tipo: string;
    quantidade: number;
  }[];
}) {

  const alturaMaxima = 240;

  const maiorQuantidade = Math.max(

    0,

    ...dados.map(
      (item) =>
        item.quantidade
    )

  );

  // ====================================================
  // CALCULAR A ESCALA DO GRÁFICO
  //
  // Dividir o eixo vertical em quatro intervalos.
  // ====================================================

  const intervalo = Math.max(

    1,

    Math.ceil(
      maiorQuantidade / 4
    )

  );

  const valorMaximo =
    intervalo * 4;

  const escalaVertical = [

    valorMaximo,

    intervalo * 3,

    intervalo * 2,

    intervalo,

    0,

  ];

  return (
    <div className="w-full">

      <div className="flex gap-3">

        {/* EIXO VERTICAL */}

        <div
          className="flex w-7 flex-col justify-between text-right text-sm text-gray-700"
          style={{
            height:
              alturaMaxima,
          }}
        >

          {escalaVertical.map(
            (valor) => (

              <span key={valor}>
                {valor}
              </span>

            )
          )}

        </div>

        {/* ÁREA DO GRÁFICO */}

        <div
          className="relative min-w-0 flex-1 border-b border-l border-gray-300"
          style={{
            height:
              alturaMaxima,
          }}
        >

          {/* LINHAS HORIZONTAIS */}

          {[0, 25, 50, 75, 100].map(
            (posicao) => (

              <div
                key={posicao}
                className="absolute left-0 right-0 border-t border-gray-300"
                style={{
                  top:
                    `${posicao}%`,
                }}
              />

            )
          )}

          {/* BARRAS */}

          <div className="absolute inset-0 flex items-end justify-around gap-3 px-3">

            {dados.map((item) => {

              const altura =
                (
                  item.quantidade /
                  valorMaximo
                ) * 100;

              return (

                <div
                  key={item.tipo}
                  className="flex h-full min-w-0 flex-1 items-end justify-center"
                >

                  <div
                    title={`${item.tipo}: ${item.quantidade} bolsas`}
                    className="w-full max-w-[46px] bg-[#B32630]"
                    style={{
                      height:
                        `${altura}%`,
                    }}
                  />

                </div>

              );

            })}

          </div>

        </div>

      </div>

      {/* RÓTULOS DOS TIPOS SANGUÍNEOS */}

      <div className="ml-10 mt-3 flex justify-around gap-3 px-3">

        {dados.map(
          (item) => (

            <div
              key={item.tipo}
              className="min-w-0 flex-1 text-center text-xs font-medium text-preto"
            >
              {item.tipo}
            </div>

          )
        )}

      </div>

    </div>
  );
}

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
// Permite atualizar o relatório após novas entradas
// e saídas de bolsas do estoque simulado.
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
// Relatório de estoque
//
// Utiliza a mesma base compartilhada do Dashboard,
// da Consulta e dos Detalhes da bolsa.
//
// Considera:
// - Estoque inicial da demonstração
// - Novas entradas por doação
// - Saídas por descarte concluídas
//
// Dados simulados para fins acadêmicos.
// ======================================================

export default function RelatoriosEstoquePage() {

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
  // Data de referência da simulação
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
  // Utiliza a mesma função empregada no Dashboard
  // e na Consulta de estoque.
  //
  // As bolsas descartadas não fazem mais parte
  // dos registros apresentados neste relatório.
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
  // VERIFICAR CARREGAMENTO DO ESTOQUE
  // ====================================================

  const dadosCarregados = Boolean(

    dataReferencia &&

    snapshotBolsas

  );

  // ====================================================
  // MS2 - ESTOQUE
  // Estados e filtros do relatório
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
  // Filtrar as bolsas do estoque atualizado
  //
  // Período:
  // data de entrada no estoque.
  //
  // Tipo sanguíneo:
  // comparação exata.
  //
  // Status:
  // comparação exata.
  //
  // Os filtros permanecem ativos mesmo após
  // novas movimentações.
  // ====================================================

  const bolsasFiltradas = useMemo(
    () => {

      if (!dataReferencia) {
        return [];
      }

      const referencia =
        converterDataParaUTC(
          dataReferencia
        );

      return bolsas.filter(
        (bolsa) => {

          const entrada =
            converterDataParaUTC(
              bolsa.entrada
            );

          const diferencaDias =
            Math.floor(

              (
                referencia -
                entrada
              ) /

              MILISSEGUNDOS_POR_DIA

            );

          // FILTRO POR PERÍODO

          const atendePeriodo =

            filtros.periodo === "Todos" ||

            (
              diferencaDias >= 0 &&

              diferencaDias <
                Number(
                  filtros.periodo
                )
            );

          // FILTRO POR TIPO SANGUÍNEO

          const atendeTipo =

            filtros.tipo === "Todos" ||

            bolsa.tipo ===
              filtros.tipo;

          // FILTRO POR STATUS

          const atendeStatus =

            filtros.status === "Todos" ||

            bolsa.status ===
              filtros.status;

          return (

            atendePeriodo &&

            atendeTipo &&

            atendeStatus

          );

        }
      );

    },
    [
      bolsas,
      filtros,
      dataReferencia,
    ]
  );

  // ====================================================
  // MS2 - ESTOQUE
  // Calcular os indicadores do relatório
  //
  // Todos os indicadores utilizam os registros
  // resultantes dos filtros aplicados.
  // ====================================================

  const resumoEstoque = useMemo(
    () =>
      calcularResumoEstoque(
        bolsasFiltradas
      ),
    [bolsasFiltradas]
  );

  // ====================================================
  // MS2 - ESTOQUE
  // Calcular o gráfico por tipo sanguíneo
  //
  // As quantidades são recalculadas após
  // novas entradas e descartes.
  // ====================================================

  const dadosGrafico = useMemo(
    () =>
      calcularEstoquePorTipo(
        bolsasFiltradas
      ),
    [bolsasFiltradas]
  );

  // ====================================================
  // MS2 - ESTOQUE
  // Indicadores do relatório
  // ====================================================

  const indicadores = [

    {
      titulo: "Total de bolsas no estoque",

      valor:
        resumoEstoque.total,
    },

    {
      titulo: "Disponíveis",

      valor:
        resumoEstoque.disponiveis,
    },

    {
      titulo: "A vencer",

      valor:
        resumoEstoque.aVencer,
    },

    {
      titulo: "Em uso",

      valor:
        resumoEstoque.emUso,
    },

    {
      titulo: "Vencidas",

      valor:
        resumoEstoque.vencidas,
    },

  ];

  // ====================================================
  // MS2 - ESTOQUE
  // Gerar relatório
  //
  // Aplica os filtros selecionados pelo usuário.
  // ====================================================

  function gerarRelatorio(
    event: FormEvent<HTMLFormElement>
  ) {

    event.preventDefault();

    setFiltros({

      periodo,

      tipo,

      status,

    });
  }

  // ====================================================
  // INTERFACE DA PÁGINA
  // ====================================================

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

          {/* ABA ESTOQUE ATIVA */}

          <span className="border-b-[3px] border-azul-1 pb-2 text-lg font-bold text-azul-1">
            Estoque
          </span>

          {/* ABA TRANSAÇÕES */}

          <Link
            href="/admin/estoque/relatorios/transacoes"
            className="pb-2 text-lg font-semibold text-[#71819B] hover:text-azul-1"
          >
            Transações
          </Link>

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
              onChange={(e) =>
                setPeriodo(
                  e.target.value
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
              onChange={(e) =>
                setTipo(
                  e.target.value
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
              onChange={(e) =>
                setStatus(
                  e.target.value
                )
              }
              className="w-full rounded-md border border-gray-300 bg-card px-3 py-3 text-sm text-preto"
            >

              <option value="Todos">
                Todos
              </option>

              <option value="Disponível">
                Disponível
              </option>

              <option value="A vencer">
                A vencer
              </option>

              <option value="Em uso">
                Em uso
              </option>

              <option value="Vencida">
                Vencida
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
            disabled={!dadosCarregados}
          >
            Gerar relatório
          </Button>

        </form>

        {/* ==========================================
            MS2 - ESTOQUE
            Indicadores calculados automaticamente
            ========================================== */}

        <section className="mb-10 grid grid-cols-5 gap-3">

          {indicadores.map(
            (indicador) => (

              <div
                key={indicador.titulo}
                className="flex min-h-[100px] flex-col justify-between bg-card p-5"
              >

                <h2 className="text-sm font-medium text-gray-800">
                  {indicador.titulo}
                </h2>

                <p className="text-4xl font-bold text-vermelho-1">

                  {dadosCarregados

                    ? indicador.valor

                    : "—"}

                </p>

              </div>

            )
          )}

        </section>

        {/* ==========================================
            MS2 - ESTOQUE
            Informação sobre o relatório
            ========================================== */}

        <p className="mb-6 text-sm text-gray-600">

          O relatório considera as bolsas presentes
          no estoque atual, de acordo com os filtros
          aplicados.

        </p>

        {/* ==========================================
            MS2 - ESTOQUE
            Mensagem de carregamento
            ========================================== */}

        {!dadosCarregados && (

          <div
            role="status"
            className="mb-6 rounded-md bg-card px-5 py-4 text-sm text-gray-600"
          >
            Carregando dados do estoque...
          </div>

        )}

        {/* ==========================================
            MS2 - ESTOQUE
            Mensagem de ausência de registros
            ========================================== */}

        {dadosCarregados &&
          bolsasFiltradas.length === 0 && (

          <div
            role="status"
            className="mb-6 rounded-md bg-card px-5 py-4 text-sm text-gray-600"
          >
            Nenhuma bolsa encontrada para os
            filtros selecionados.
          </div>

        )}

        {/* ==========================================
            MS2 - ESTOQUE
            Gráficos do relatório
            ========================================== */}

        <section className="grid grid-cols-[1fr_2fr] gap-4">

          {/* GRÁFICO DE ROSCA */}

          <div className="rounded-lg bg-card px-5 py-7 shadow-sm">

            <h2 className="mb-6 text-center text-sm font-semibold text-preto">
              Status das bolsas
            </h2>

            <GraficoRosca
              resumo={
                resumoEstoque
              }
            />

          </div>

          {/* GRÁFICO DE BARRAS */}

          <div className="bg-card px-7 py-7">

            <h2 className="mb-6 text-sm font-semibold text-preto">
              Estoque por tipo sanguíneo
            </h2>

            <div className="mt-10">

              <GraficoBarras
                dados={
                  dadosGrafico
                }
              />

            </div>

          </div>

        </section>

        {/* ==========================================
            MS2 - ESTOQUE
            Botão Voltar padronizado da Bia
            Destino original preservado
            ========================================== */}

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
// FIM - RELATÓRIO DE ESTOQUE DO MS2
// ======================================================
