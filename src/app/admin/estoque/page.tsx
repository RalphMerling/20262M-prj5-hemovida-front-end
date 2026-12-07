
"use client";

import {
  Search,
  UserRound,
  ArrowLeftRight,
  AlertTriangle,
} from "lucide-react";

import { useRouter } from "next/navigation";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";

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
// CONFIGURAÇÃO E SERVICES DA API
// ======================================================

import {
  USAR_MOCK,
  ErroDeApi,
} from "@/services/api";

import {
  consultarEstoqueApi,
  calcularResumoEstoqueApi,
  type EstoqueApi,
  type TransacaoApi,
} from "@/services/estoqueService";

import {
  consultarTransacoesApi,
} from "@/services/transacoesService";

// ======================================================
// BASE COMPARTILHADA DE BOLSAS
// ======================================================

import {
  obterDataHoje,
  calcularResumoEstoque,
  calcularEstoquePorTipo,
  DISTRIBUICAO_ESTOQUE,
  type Bolsa,
} from "@/data/estoque/bolsas";

// ======================================================
// BASE COMPARTILHADA DE TRANSAÇÕES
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
// BASE COMPLEMENTAR DO MS2
// ======================================================

import {
  USAR_DADOS_DEMONSTRACAO_MS2,
  obterBaseDemonstracao,
} from "@/data/estoque/demonstracao";

// ======================================================
// CONFIGURAÇÃO INTERNA DO DASHBOARD
//
// Mantém a configuração global da API.
//
// O ambiente local continua utilizando a base mock.
//
// No ambiente Senac, as consultas da API permanecem
// habilitadas.
//
// A base complementar não realiza gravações no banco.
//
// Nenhuma configuração dos demais microsserviços
// é modificada.
// ======================================================

const USAR_DEMONSTRACAO =
  !USAR_MOCK &&
  USAR_DADOS_DEMONSTRACAO_MS2;

const POSSUI_BASE_COMPLEMENTAR =
  USAR_MOCK ||
  USAR_DEMONSTRACAO;

// ======================================================
// TIPOS UTILIZADOS PELO DASHBOARD
// ======================================================

type IconeIndicador =
  | "gota"
  | "transacoes"
  | "usuario"
  | "alerta";

type IndicadorDashboard = {
  titulo: string;
  valor: number | string;
  icone: IconeIndicador;
  href?: string;
  disponivel: boolean;
};

type DadosDashboardApi = {
  estoque: EstoqueApi[];
  transacoes: TransacaoApi[];
};

type EstadoDashboardApi =
  | {
      status: "carregando";
    }
  | {
      status: "sucesso";
      dados: DadosDashboardApi;
    }
  | {
      status: "erro";
      mensagem: string;
    };

// ======================================================
// IDENTIFICAÇÃO DO NAVEGADOR
//
// Evita acessar o sessionStorage durante a geração
// estática das páginas.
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
// MONITORAR ALTERAÇÕES DO MOCK LOCAL
//
// As alterações realizadas no ambiente local
// são recuperadas automaticamente.
// ======================================================

function inscreverTransacoes(
  atualizar: () => void
) {
  if (!USAR_MOCK) {
    return () => {};
  }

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
// ÍCONE ORIGINAL DE GOTA
//
// Preserva o ícone definido no Figma.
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
// ÍCONES DOS INDICADORES
//
// Mantém os quatro ícones definidos no Figma.
// ======================================================

function IconeDoIndicador({
  icone,
}: {
  icone: IconeIndicador;
}) {
  switch (icone) {
    case "gota":
      return (
        <IconeGota tamanho={30} />
      );

    case "transacoes":
      return (
        <ArrowLeftRight
          size={30}
          strokeWidth={1.8}
          aria-hidden="true"
        />
      );

    case "usuario":
      return (
        <UserRound
          size={30}
          strokeWidth={1.8}
          aria-hidden="true"
        />
      );

    case "alerta":
      return (
        <AlertTriangle
          size={30}
          strokeWidth={1.8}
          aria-hidden="true"
        />
      );
  }
}

// ======================================================
// CARTÃO DE INDICADOR
//
// Preserva:
// - Ícone;
// - Título;
// - Valor;
// - Botão Consultar;
// - Cores;
// - Dimensões;
// - Posicionamento.
// ======================================================

function CartaoIndicador({
  indicador,
  dadosCarregados,
}: {
  indicador: IndicadorDashboard;
  dadosCarregados: boolean;
}) {
  const consultaDisponivel =
    dadosCarregados &&
    indicador.disponivel &&
    Boolean(indicador.href);

  return (
    <div className="flex min-h-44 flex-col bg-card p-5">

      {/* ÍCONE */}

      <div className="mb-3 flex h-9 items-center text-vermelho-1">

        <IconeDoIndicador
          icone={indicador.icone}
        />

      </div>

      {/* TÍTULO */}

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

        {/* CONSULTA DISPONÍVEL */}

        {consultaDisponivel &&
          indicador.href ? (

            <ButtonLink
              href={indicador.href}
              variante="voltar"
              tamanho="sm"
              className="gap-2"
            >

              <Search
                size={15}
                aria-hidden="true"
              />

              Consultar

            </ButtonLink>

          ) : (

            /* CONSULTA INDISPONÍVEL */

            <Button
              type="button"
              variante="voltar"
              tamanho="sm"
              disabled
              className="gap-2"
            >

              <Search
                size={15}
                aria-hidden="true"
              />

              Consultar

            </Button>

          )}

      </div>

    </div>
  );
}

// ======================================================
// DASHBOARD DO MS2 ESTOQUE
// ======================================================

export default function EstoquePage() {

  // ====================================================
  // NAVEGAÇÃO
  // ====================================================

  const router =
    useRouter();

  // ====================================================
  // USUÁRIO AUTENTICADO
  // ====================================================

  const noNavegador =
    useSyncExternalStore(
      inscreverNavegador,
      estaNoNavegador,
      estaNoServidor
    );

  const sessao =
    noNavegador

      ? lerSessao()

      : null;

  const possuiSessao =
    Boolean(
      sessao?.token
    );

  // ====================================================
  // DADOS DA SIDEBAR COMPARTILHADA
  // ====================================================

  const usuarioEstoque = {
    nome:
      sessao?.nome ?? "",

    cargo:
      sessao

        ? CARGO_POR_PERFIL[
            sessao.perfil
          ]

        : "",
  };

  // ====================================================
  // PROTEGER O ACESSO NO AMBIENTE SENAC
  //
  // O Next.js aplica automaticamente o basePath.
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
  // DATA DE REFERÊNCIA
  //
  // Obtida diretamente no navegador.
  //
  // Evita utilizar a data do build estático.
  // ====================================================

  const dataReferencia =
    useSyncExternalStore(
      inscreverNavegador,
      obterDataHoje,
      obterSnapshotServidor
    );

  // ====================================================
  // ESTADO DOS DADOS DA API
  // ====================================================

  const [
    estadoApi,
    setEstadoApi,
  ] = useState<EstadoDashboardApi>({
    status: "carregando",
  });

  // ====================================================
  // CONSULTAR AUTOMATICAMENTE AS APIs
  //
  // GET /estoque
  // GET /transacoes
  //
  // As requisições são executadas em paralelo.
  //
  // Utiliza a autenticação JWT definida no
  // serviço compartilhado api.ts.
  // ====================================================

  useEffect(() => {
    if (
      USAR_MOCK ||
      !noNavegador ||
      !possuiSessao
    ) {
      return;
    }

    let consultaAtiva =
      true;

    async function carregarDadosApi() {
      try {

        // ==============================================
        // EXECUTAR CONSULTAS REAIS
        // ==============================================

        const [
          estoque,
          transacoes,
        ] = await Promise.all([
          consultarEstoqueApi(),

          consultarTransacoesApi(),
        ]);

        if (!consultaAtiva) {
          return;
        }

        // ==============================================
        // ARMAZENAR RESULTADO DAS CONSULTAS
        // ==============================================

        setEstadoApi({
          status: "sucesso",

          dados: {
            estoque,

            transacoes,
          },
        });

      } catch (erro) {

        if (!consultaAtiva) {
          return;
        }

        // ==============================================
        // SESSÃO EXPIRADA OU INVÁLIDA
        // ==============================================

        if (
          erro instanceof ErroDeApi &&
          erro.status === 401
        ) {
          router.replace(
            "/admin/login"
          );

          return;
        }

        // ==============================================
        // ACESSO NÃO PERMITIDO
        // ==============================================

        if (
          erro instanceof ErroDeApi &&
          erro.status === 403
        ) {
          setEstadoApi({
            status: "erro",

            mensagem:
              "Você não possui permissão para consultar o estoque.",
          });

          return;
        }

        // ==============================================
        // FALHA NA CONSULTA
        // ==============================================

        setEstadoApi({
          status: "erro",

          mensagem:
            "Não foi possível carregar os dados do estoque. Atualize a página para tentar novamente.",
        });
      }
    }

    void carregarDadosApi();

    return () => {
      consultaAtiva = false;
    };

  }, [
    noNavegador,
    possuiSessao,
    router,
  ]);

  // ====================================================
  // OBTER BOLSAS DO MOCK LOCAL
  // ====================================================

  const obterSnapshotBolsas =
    useCallback(() => {
      if (
        !USAR_MOCK ||
        !dataReferencia
      ) {
        return "";
      }

      return JSON.stringify(
        obterEstoqueAtualizado(
          dataReferencia
        )
      );

    }, [
      dataReferencia,
    ]);

  // ====================================================
  // MONITORAR ALTERAÇÕES NAS BOLSAS
  // ====================================================

  const snapshotBolsas =
    useSyncExternalStore(
      inscreverTransacoes,
      obterSnapshotBolsas,
      obterSnapshotServidor
    );

  // ====================================================
  // CONVERTER SNAPSHOT DAS BOLSAS
  // ====================================================

  const bolsasMock =
    useMemo<Bolsa[]>(() => {
      if (
        !USAR_MOCK ||
        !snapshotBolsas
      ) {
        return [];
      }

      return JSON.parse(
        snapshotBolsas
      ) as Bolsa[];

    }, [
      snapshotBolsas,
    ]);

  // ====================================================
  // OBTER TRANSAÇÕES DO MOCK LOCAL
  // ====================================================

  const obterSnapshotTransacoes =
    useCallback(() => {
      if (
        !USAR_MOCK ||
        !dataReferencia
      ) {
        return "";
      }

      return JSON.stringify(
        obterTransacoes(
          dataReferencia
        )
      );

    }, [
      dataReferencia,
    ]);

  // ====================================================
  // MONITORAR ALTERAÇÕES NAS TRANSAÇÕES
  // ====================================================

  const snapshotTransacoes =
    useSyncExternalStore(
      inscreverTransacoes,
      obterSnapshotTransacoes,
      obterSnapshotServidor
    );

  // ====================================================
  // CONVERTER SNAPSHOT DAS TRANSAÇÕES
  // ====================================================

  const transacoesMock =
    useMemo<Transacao[]>(() => {
      if (
        !USAR_MOCK ||
        !snapshotTransacoes
      ) {
        return [];
      }

      return JSON.parse(
        snapshotTransacoes
      ) as Transacao[];

    }, [
      snapshotTransacoes,
    ]);

  // ====================================================
  // OBTER BASE COMPLEMENTAR CENTRALIZADA
  //
  // Utiliza a mesma base compartilhada com
  // as demais telas do MS2 Estoque.
  //
  // Não utiliza o sessionStorage do mock local.
  //
  // Não modifica os registros retornados pela API.
  // ====================================================

  const baseDemonstracao =
    useMemo(() => {
      if (
        !USAR_DEMONSTRACAO ||
        !dataReferencia ||
        !possuiSessao
      ) {
        return null;
      }

      return obterBaseDemonstracao(
        dataReferencia
      );

    }, [
      dataReferencia,
      possuiSessao,
    ]);

  // ====================================================
  // SELECIONAR BASE DE BOLSAS
  //
  // Mantém referências estáveis para os hooks.
  // ====================================================

  const bolsas =
    useMemo<Bolsa[]>(
      () =>
        USAR_MOCK

          ? bolsasMock

          : baseDemonstracao?.bolsas ?? [],

      [
        bolsasMock,
        baseDemonstracao,
      ]
    );

  // ====================================================
  // SELECIONAR BASE DE TRANSAÇÕES
  // ====================================================

  const transacoes =
    useMemo<Transacao[]>(
      () =>
        USAR_MOCK

          ? transacoesMock

          : baseDemonstracao?.transacoes ?? [],

      [
        transacoesMock,
        baseDemonstracao,
      ]
    );

  // ====================================================
  // CALCULAR RESUMO DO ESTOQUE
  // ====================================================

  const resumoEstoque =
    useMemo(
      () =>
        calcularResumoEstoque(
          bolsas
        ),

      [
        bolsas,
      ]
    );

  // ====================================================
  // CALCULAR DISTRIBUIÇÃO POR TIPO SANGUÍNEO
  // ====================================================

  const tiposSanguineos =
    useMemo(
      () =>
        calcularEstoquePorTipo(
          bolsas
        ),

      [
        bolsas,
      ]
    );

  // ====================================================
  // CALCULAR TRANSAÇÕES DO DIA
  //
  // Considera os registros que possuem data
  // de movimentação informada.
  // ====================================================

  const transacoesHoje =
    useMemo(() => {
      if (!dataReferencia) {
        return 0;
      }

      return consultarTransacoesHoje(
        transacoes,

        dataReferencia
      ).length;

    }, [
      transacoes,
      dataReferencia,
    ]);

  // ====================================================
  // CALCULAR DOADORES DISTINTOS DO MÊS
  // ====================================================

  const doadoresNoMes =
    useMemo(() => {
      if (!dataReferencia) {
        return 0;
      }

      return calcularDoadoresDoMes(
        transacoes,

        dataReferencia
      );

    }, [
      transacoes,
      dataReferencia,
    ]);

  // ====================================================
  // CALCULAR INDICADORES DA API
  //
  // Considera somente os registros efetivamente
  // retornados pelo servidor.
  // ====================================================

  const resumoEstoqueReal =
    useMemo(() => {
      if (
        estadoApi.status !== "sucesso"
      ) {
        return null;
      }

      return calcularResumoEstoqueApi(
        estadoApi.dados.estoque
      );

    }, [
      estadoApi,
    ]);

  // ====================================================
  // VERIFICAR CARREGAMENTO DO MOCK LOCAL
  // ====================================================

  const dadosMockCarregados =
    Boolean(
      dataReferencia &&

      snapshotBolsas &&

      snapshotTransacoes
    );

  // ====================================================
  // VERIFICAR CARREGAMENTO DA BASE COMPLEMENTAR
  // ====================================================

  const dadosComplementaresCarregados =
    USAR_MOCK

      ? dadosMockCarregados

      : Boolean(
          baseDemonstracao
        );

  // ====================================================
  // VERIFICAR CARREGAMENTO DA API
  // ====================================================

  const dadosApiCarregados =
    possuiSessao &&
    estadoApi.status === "sucesso";

  // ====================================================
  // VERIFICAR CARREGAMENTO GERAL
  //
  // Não apresenta os indicadores como confirmados
  // quando existir falha na consulta da API.
  // ====================================================

  const dadosCarregados =
    USAR_MOCK

      ? dadosMockCarregados

      : dadosApiCarregados &&
        (
          !USAR_DEMONSTRACAO ||

          dadosComplementaresCarregados
        );

  // ====================================================
  // TOTAL DE BOLSAS NO ESTOQUE
  //
  // LOCALHOST:
  // Quantidade calculada da base local.
  //
  // SENAC:
  // Quantidade da base complementar somada aos
  // registros cadastrados que permanecem no estoque.
  //
  // Registros com saída não são contabilizados
  // como estoque atual.
  // ====================================================

  const totalBolsas: number | string =
    USAR_MOCK

      ? resumoEstoque.total

      : resumoEstoqueReal

        ? resumoEstoqueReal.totalEstoqueAtual +
          (
            USAR_DEMONSTRACAO

              ? resumoEstoque.total

              : 0
          )

        : "—";

  // ====================================================
  // INDICADORES DO DASHBOARD
  //
  // Mantém os quatro cartões originais.
  //
  // Os botões Consultar foram habilitados para
  // as telas que já suportam os respectivos filtros.
  // ====================================================

  const indicadores: IndicadorDashboard[] = [

    // ==================================================
    // 1. TOTAL DE BOLSAS NO ESTOQUE
    // ==================================================

    {
      titulo:
        "Total de bolsas no estoque",

      valor:
        totalBolsas,

      icone:
        "gota",

      href:
        "/admin/estoque/consulta",

      disponivel:
        true,
    },

    // ==================================================
    // 2. TRANSAÇÕES HOJE
    // ==================================================

    {
      titulo:
        "Transações hoje",

      valor:
        POSSUI_BASE_COMPLEMENTAR

          ? transacoesHoje

          : "—",

      icone:
        "transacoes",

      href:
        "/admin/estoque/transacoes?data=hoje",

      disponivel:
        POSSUI_BASE_COMPLEMENTAR,
    },

    // ==================================================
    // 3. DOADORES NO MÊS
    // ==================================================

    {
      titulo:
        "Doadores no mês",

      valor:
        POSSUI_BASE_COMPLEMENTAR

          ? doadoresNoMes

          : "—",

      icone:
        "usuario",

      href:
        "/admin/estoque/transacoes?tipo=entrada-doacao&periodo=mes-atual&status=entregue",

      disponivel:
        POSSUI_BASE_COMPLEMENTAR,
    },

    // ==================================================
    // 4. BOLSAS EM ALERTA
    // ==================================================

    {
      titulo:
        "Bolsas em alerta (vencimento)",

      valor:
        POSSUI_BASE_COMPLEMENTAR

          ? resumoEstoque.aVencer

          : "—",

      icone:
        "alerta",

      href:
        "/admin/estoque/consulta?status=a-vencer",

      disponivel:
        POSSUI_BASE_COMPLEMENTAR,
    },

  ];

  // ====================================================
  // PROTEGER A INTERFACE
  //
  // Todos os hooks são executados antes deste
  // retorno condicional.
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
  // INTERFACE DO DASHBOARD
  //
  // Preserva o layout original do Figma.
  //
  // Mantém os quatro cartões principais e
  // os oito cartões de tipos sanguíneos.
  // ====================================================

  return (
    <div className="flex min-h-screen bg-cinza-azulado">

      {/* ==============================================
          SIDEBAR COMPARTILHADA
          ============================================== */}

      <Sidebar
        itens={MENU_ESTOQUE}
        usuario={usuarioEstoque}
      />

      {/* ==============================================
          CONTEÚDO PRINCIPAL
          ============================================== */}

      <main className="min-w-0 flex-1 px-10 py-12">

        {/* ============================================
            TÍTULO ORIGINAL
            ============================================ */}

        <h1 className="mb-10 text-2xl font-bold text-azul-1">

          Aqui você acompanha o estoque e as transações do sistema

        </h1>

        {/* ============================================
            MENSAGENS FUNCIONAIS
            ============================================ */}

        {!USAR_MOCK &&
          estadoApi.status === "erro" && (

            <div
              role="alert"
              className="mb-8 rounded-md bg-[#F9D4D8] px-5 py-4 text-sm text-red-800"
            >

              {estadoApi.mensagem}

            </div>

          )}

        {/* ============================================
            QUATRO INDICADORES PRINCIPAIS
            ============================================ */}

        <section
          className="mb-16 grid grid-cols-4 gap-6"

          aria-busy={
            !dadosCarregados &&
            estadoApi.status !== "erro"
          }
        >

          {indicadores.map(
            (indicador) => (

              <CartaoIndicador
                key={indicador.titulo}

                indicador={indicador}

                dadosCarregados={
                  dadosCarregados
                }
              />

            )
          )}

        </section>

        {/* ============================================
            ESTOQUE POR TIPO SANGUÍNEO
            ============================================ */}

        <section>

          <h2 className="mb-10 text-2xl font-bold text-azul-1">

            Estoque por tipo sanguíneo

          </h2>

          {/* ==========================================
              OITO CARTÕES DE TIPOS SANGUÍNEOS
              ========================================== */}

          <div className="grid grid-cols-4 gap-10">

            {DISTRIBUICAO_ESTOQUE.map(
              ({ tipo }) => {

                // ======================================
                // LOCALIZAR TIPO SANGUÍNEO
                // ======================================

                const item =
                  POSSUI_BASE_COMPLEMENTAR

                    ? tiposSanguineos.find(
                        (registro) =>
                          registro.tipo === tipo
                      )

                    : undefined;

                // ======================================
                // VERIFICAR DISPONIBILIDADE
                // ======================================

                const possuiInformacao =
                  POSSUI_BASE_COMPLEMENTAR &&

                  dadosCarregados &&

                  item !== undefined;

                // ======================================
                // QUANTIDADE DE BOLSAS
                // ======================================

                const quantidade =
                  possuiInformacao &&
                  item

                    ? item.quantidade

                    : "—";

                // ======================================
                // STATUS DO TIPO SANGUÍNEO
                // ======================================

                const status =
                  possuiInformacao &&
                  item

                    ? item.status

                    : "Não disponível";

                // ======================================
                // CORES DOS STATUS
                // ======================================

                const classeStatus =
                  !possuiInformacao

                    ? "bg-gray-100 text-gray-600"

                    : item?.status === "Adequado"

                      ? "bg-[#D0EEE8] text-azul-1"

                      : "bg-[#FFF0D4] text-azul-1";

                // ======================================
                // CARTÃO DO TIPO SANGUÍNEO
                // ======================================

                return (
                  <div
                    key={tipo}
                    className="flex min-h-36 flex-col items-center justify-center bg-card p-4"
                  >

                    {/* ÍCONE E TIPO SANGUÍNEO */}

                    <div className="mb-2 flex w-full items-center justify-start gap-3 pl-5">

                      <IconeGota
                        tamanho={28}
                      />

                      <span className="text-xl font-bold text-preto">

                        {tipo}

                      </span>

                    </div>

                    {/* QUANTIDADE */}

                    <p className="mb-3 text-xl font-semibold text-preto">

                      {quantidade}

                    </p>

                    {/* STATUS */}

                    <span
                      className={`w-full rounded-full px-3 py-1 text-center text-sm font-semibold ${classeStatus}`}
                    >

                      {status}

                    </span>

                  </div>
                );
              }
            )}

          </div>

        </section>

        {/* ============================================
            IDENTIFICAÇÃO GERAL DO AMBIENTE
            ============================================ */}

        {USAR_DEMONSTRACAO && (

          <footer className="mt-10 text-xs text-gray-600">

            Ambiente acadêmico — dados de exemplo e cadastrados.
            O total combina as duas bases; os indicadores de
            transações do dia, doadores, validade e tipos sanguíneos
            utilizam dados de exemplo. Não destinado ao uso clínico.

          </footer>

        )}

      </main>

    </div>
  );
}

// ======================================================
// FIM - DASHBOARD DO MS2 ESTOQUE
// ======================================================
