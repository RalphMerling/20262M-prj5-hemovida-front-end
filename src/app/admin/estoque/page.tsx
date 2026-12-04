"use client";

import { Search, UserRound } from "lucide-react";

import {
  useCallback,
  useMemo,
  useSyncExternalStore,
} from "react";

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
  calcularResumoEstoque,
  calcularEstoquePorTipo,
  type Bolsa,
} from "@/data/estoque/bolsas";

// ======================================================
// MS2 - ESTOQUE
// Importação da base compartilhada de transações
// ======================================================

import {
  obterEstoqueAtualizado,
  obterTransacoes,
  consultarTransacoesHoje,
  calcularDoadoresDoMes,
  EVENTO_TRANSACOES_ALTERADAS,
  type Transacao,
} from "@/data/estoque/transacoes";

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
// Permite atualizar os indicadores do estoque
// e das transações quando ocorrerem:
//
// - Novas entradas por doação
// - Novas saídas por descarte
// - Edições de transações
// - Cancelamentos de transações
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
// Ícone de gota
// ======================================================

function IconeGota({
  tamanho = 30,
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
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="text-vermelho-1"
      aria-hidden="true"
    >

      <path d="M12 2C9 6.5 5 10.5 5 15a7 7 0 0 0 14 0c0-4.5-4-8.5-7-13Z" />

      <path d="M9 18c.8 1 1.8 1.5 3 1.5" />

    </svg>
  );
}

// ======================================================
// MS2 - ESTOQUE
// Dashboard
//
// Todos os indicadores são calculados a partir
// das bases compartilhadas.
//
// O estoque considera:
// - As 46 bolsas iniciais
// - Novas entradas concluídas
// - Novas saídas concluídas
//
// Dados simulados para fins acadêmicos.
// ======================================================

export default function EstoquePage() {

  // ====================================================
  // MS2 - ESTOQUE
  // Identificação do ambiente de execução
  //
  // Evita acessar o sessionStorage durante o build
  // estático e a renderização inicial.
  // ====================================================

  const noNavegador = useSyncExternalStore(
    inscreverNavegador,
    estaNoNavegador,
    estaNoServidor
  );

  // RECUPERAR A SESSÃO DO USUÁRIO AUTENTICADO

  const sessao = noNavegador
    ? lerSessao()
    : null;

  // DADOS ENCAMINHADOS PARA A SIDEBAR COMPARTILHADA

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
  // Obtida no navegador para evitar utilizar a data
  // em que o build estático foi gerado.
  // ====================================================

  const dataReferencia = useSyncExternalStore(
    inscreverNavegador,
    obterDataHoje,
    obterSnapshotServidor
  );

  // ====================================================
  // MS2 - ESTOQUE
  // Obter o estoque atualizado
  //
  // Diferentemente da função criarBolsasSimuladas(),
  // esta função considera todas as movimentações
  // registradas durante a sessão.
  //
  // O snapshot utiliza uma string para manter uma
  // referência estável enquanto os dados não mudarem.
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
  // Calcular os indicadores do estoque atualizado
  // ====================================================

  const resumoEstoque = useMemo(
    () =>
      calcularResumoEstoque(
        bolsas
      ),
    [bolsas]
  );

  // ====================================================
  // MS2 - ESTOQUE
  // Calcular a distribuição por tipo sanguíneo
  //
  // As quantidades são recalculadas após novas
  // entradas e descartes de bolsas.
  // ====================================================

  const tiposSanguineos = useMemo(
    () =>
      calcularEstoquePorTipo(
        bolsas
      ),
    [bolsas]
  );

  // ====================================================
  // MS2 - ESTOQUE
  // Obter as transações da base compartilhada
  //
  // Inclui os registros iniciais, novas transações
  // e alterações realizadas na sessão.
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
  // Calcular as transações registradas hoje
  //
  // Considera todos os status:
  // - Entregue
  // - Pendente
  // - Cancelada
  // ====================================================

  const transacoesHoje = useMemo(
    () =>
      consultarTransacoesHoje(
        transacoes,
        dataReferencia
      ).length,
    [
      transacoes,
      dataReferencia,
    ]
  );

  // ====================================================
  // MS2 - ESTOQUE
  // Calcular os doadores distintos do mês atual
  //
  // Considera somente entradas por doação
  // concluídas no mês de referência.
  //
  // Doações pendentes e canceladas são excluídas.
  //
  // Um mesmo doador é contabilizado apenas uma vez.
  // ====================================================

  const doadoresNoMes = useMemo(
    () =>
      calcularDoadoresDoMes(
        transacoes,
        dataReferencia
      ),
    [
      transacoes,
      dataReferencia,
    ]
  );

  // ====================================================
  // MS2 - ESTOQUE
  // Verificar se as bases foram carregadas
  //
  // Evita apresentar valores incorretos durante
  // a renderização inicial.
  // ====================================================

  const dadosCarregados = Boolean(
    dataReferencia &&
    snapshotBolsas &&
    snapshotTransacoes
  );

  // ====================================================
  // MS2 - ESTOQUE
  // Indicadores do Dashboard
  //
  // Todos os valores são calculados automaticamente.
  // Não existem indicadores numéricos fixos.
  // ====================================================

  const indicadores = [

    {
      titulo: "Total de bolsas no estoque",
      valor: resumoEstoque.total,
      icone: "gota",
    },

    {
      titulo: "Transações hoje",
      valor: transacoesHoje,
      icone: "⇄",
    },

    {
      titulo: "Doadores no mês",
      valor: doadoresNoMes,
      icone: "usuario",
    },

    {
      titulo: "Bolsas em alerta (vencimento)",
      valor: resumoEstoque.aVencer,
      icone: "◀",
    },

  ];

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

        <h1 className="mb-12 text-2xl font-bold text-azul-1">
          Aqui você acompanha o estoque e as transações do sistema
        </h1>

        {/* ========================================
            MS2 - ESTOQUE
            Indicadores do Dashboard
            ======================================== */}

        <section className="mb-16 grid grid-cols-4 gap-6">

          {indicadores.map((indicador) => (

            <div
              key={indicador.titulo}
              className="flex min-h-44 flex-col bg-card p-5"
            >

              {/* ÍCONE */}

              <div className="mb-3 flex h-9 items-center text-vermelho-1">

                {indicador.icone === "gota" ? (

                  <IconeGota tamanho={30} />

                ) : indicador.icone === "usuario" ? (

                  <UserRound
                    size={30}
                    strokeWidth={1.8}
                    aria-hidden="true"
                  />

                ) : (

                  <span
                    className="text-3xl"
                    aria-hidden="true"
                  >
                    {indicador.icone}
                  </span>

                )}

              </div>

              {/* TÍTULO DO INDICADOR */}

              <h2 className="min-h-12 text-sm font-semibold text-preto">
                {indicador.titulo}
              </h2>

              {/* VALOR E BOTÃO CONSULTAR */}

              <div className="mt-auto flex items-end justify-between gap-2">

                <p className="text-4xl font-bold text-vermelho-1">

                  {dadosCarregados
                    ? indicador.valor
                    : "—"}

                </p>

                {/* ==================================
                    MS2 - ESTOQUE
                    Consultar todas as bolsas
                    ================================== */}

                {indicador.icone === "gota" && (

                  <ButtonLink
                    href="/admin/estoque/consulta"
                    variante="voltar"
                    tamanho="sm"
                    className="gap-2"
                  >

                    <Search size={15} />

                    Consultar

                  </ButtonLink>

                )}

                {/* ==================================
                    MS2 - ESTOQUE
                    Consultar transações de hoje
                    ================================== */}

                {indicador.titulo ===
                  "Transações hoje" && (

                  <ButtonLink
                    href="/admin/estoque/transacoes?data=hoje"
                    variante="voltar"
                    tamanho="sm"
                    className="gap-2"
                  >

                    <Search size={15} />

                    Consultar

                  </ButtonLink>

                )}

                {/* ==================================
                    MS2 - ESTOQUE
                    Consultar doações concluídas
                    no mês atual
                    ================================== */}

                {indicador.titulo ===
                  "Doadores no mês" && (

                  <ButtonLink
                    href="/admin/estoque/transacoes?tipo=entrada-doacao&periodo=mes-atual&status=entregue"
                    variante="voltar"
                    tamanho="sm"
                    className="gap-2"
                  >

                    <Search size={15} />

                    Consultar

                  </ButtonLink>

                )}

                {/* ==================================
                    MS2 - ESTOQUE
                    Consultar bolsas a vencer
                    ================================== */}

                {indicador.titulo ===
                  "Bolsas em alerta (vencimento)" && (

                  <ButtonLink
                    href="/admin/estoque/consulta?status=a-vencer"
                    variante="voltar"
                    tamanho="sm"
                    className="gap-2"
                  >

                    <Search size={15} />

                    Consultar

                  </ButtonLink>

                )}

              </div>

            </div>

          ))}

        </section>

        {/* ========================================
            MS2 - ESTOQUE
            Estoque por tipo sanguíneo
            ======================================== */}

        <section>

          <h2 className="mb-10 text-2xl font-bold text-azul-1">
            Estoque por tipo sanguíneo
          </h2>

          <div className="grid grid-cols-4 gap-10">

            {tiposSanguineos.map((item) => (

              <div
                key={item.tipo}
                className="flex min-h-36 flex-col items-center justify-center bg-card p-4"
              >

                {/* ÍCONE E TIPO SANGUÍNEO */}

                <div className="mb-2 flex w-full items-center justify-start gap-3 pl-5">

                  <IconeGota tamanho={28} />

                  <span className="text-xl font-bold text-preto">
                    {item.tipo}
                  </span>

                </div>

                {/* QUANTIDADE ATUALIZADA DE BOLSAS */}

                <p className="mb-3 text-xl font-semibold text-preto">

                  {dadosCarregados
                    ? item.quantidade
                    : "—"}

                </p>

                {/* STATUS DO ESTOQUE */}

                <span
                  className={`w-full rounded-full px-3 py-1 text-center text-sm font-semibold text-azul-1 ${
                    !dadosCarregados
                      ? "bg-gray-100"
                      : item.status === "Adequado"
                        ? "bg-[#D0EEE8]"
                        : "bg-[#FFF0D4]"
                  }`}
                >

                  {dadosCarregados
                    ? item.status
                    : "—"}

                </span>

              </div>

            ))}

          </div>

        </section>

      </main>

    </div>
  );
}

// ======================================================
// FIM - DASHBOARD DO MS2 ESTOQUE
// ======================================================
