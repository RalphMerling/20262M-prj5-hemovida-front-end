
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
// Componentes compartilhados da Bia
// ======================================================

import { MENU_ESTOQUE } from "@/auth/menus";
import { lerSessao, CARGO_POR_PERFIL } from "@/auth/sessao";
import { Sidebar } from "@/components/layout/Sidebar";
import { Button, ButtonLink } from "@/components/ui/Button";

// ======================================================
// Configuração compartilhada da API
// ======================================================

import {
  USAR_MOCK,
  ErroDeApi,
} from "@/services/api";

// ======================================================
// Serviços de estoque
// ======================================================

import {
  consultarEstoqueApi,
  calcularResumoEstoqueApi,
  type EstoqueApi,
  type TransacaoApi,
} from "@/services/estoqueService";

// ======================================================
// Serviços de transações
// ======================================================

import {
  consultarTransacoesApi,
} from "@/services/transacoesService";

// ======================================================
// Base compartilhada de bolsas simuladas
// ======================================================

import {
  obterDataHoje,
  calcularResumoEstoque,
  calcularEstoquePorTipo,
  DISTRIBUICAO_ESTOQUE,
  type Bolsa,
} from "@/data/estoque/bolsas";

// ======================================================
// Base compartilhada de transações simuladas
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
// MONITORAR ALTERAÇÕES NAS TRANSAÇÕES SIMULADAS
//
// Utilizado exclusivamente no modo mock.
// ======================================================

function inscreverTransacoes(atualizar: () => void) {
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
// ÍCONE DE GOTA
//
// Preserva o ícone utilizado no Dashboard original.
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
      return <IconeGota tamanho={30} />;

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
// CARTÃO DE INDICADOR DO DASHBOARD
//
// Utilizado nos dois modos de funcionamento.
//
// Mantém:
// - Ícone;
// - Título;
// - Valor;
// - Botão Consultar;
// - Cores;
// - Dimensões;
// - Posicionamento.
//
// Quando a consulta não estiver disponível,
// o botão permanece visível e desabilitado.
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

        {consultaDisponivel && indicador.href ? (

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
// MS2 - ESTOQUE
// DASHBOARD
//
// MODO MOCK:
// Utiliza a base compartilhada simulada.
//
// MODO REAL:
// Consulta automaticamente estoque e transações.
//
// O layout permanece igual nos dois modos.
//
// Informações indisponíveis são representadas
// pelo símbolo "—".
//
// Nenhum dado fictício é utilizado como alternativa
// a informações indisponíveis no servidor.
//
// Toda a comunicação acontece de forma transparente
// para o usuário.
// ======================================================

export default function EstoquePage() {

  // ====================================================
  // NAVEGAÇÃO
  // ====================================================

  const router = useRouter();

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

  const possuiSessao =
    Boolean(sessao?.token);

  // ====================================================
  // DADOS DA SIDEBAR COMPARTILHADA
  // ====================================================

  const usuarioEstoque = {
    nome: sessao?.nome ?? "",

    cargo: sessao
      ? CARGO_POR_PERFIL[sessao.perfil]
      : "",
  };

  // ====================================================
  // REDIRECIONAMENTO AUTOMÁTICO PARA LOGIN
  //
  // Ambiente local:
  // /admin/login
  //
  // Ambiente Senac:
  // /hemovida/admin/login
  //
  // O Next.js aplica automaticamente o basePath.
  // ====================================================

  useEffect(() => {
    if (
      !USAR_MOCK &&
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
  // DATA DE REFERÊNCIA DA SIMULAÇÃO
  // ====================================================

  const dataReferencia = useSyncExternalStore(
    inscreverNavegador,
    obterDataHoje,
    obterSnapshotServidor
  );

  // ====================================================
  // ESTADO DA CONSULTA REAL
  // ====================================================

  const [estadoApi, setEstadoApi] =
    useState<EstadoDashboardApi>({
      status: "carregando",
    });

  // ====================================================
  // CONSULTAR AUTOMATICAMENTE AS APIS REAIS
  //
  // GET /estoque
  // GET /transacoes
  //
  // O serviço compartilhado api.ts adiciona
  // automaticamente o token JWT da sessão.
  //
  // Nenhum botão de atualização manual é necessário.
  // ====================================================

  useEffect(() => {
    if (
      USAR_MOCK ||
      !noNavegador ||
      !possuiSessao
    ) {
      return;
    }

    let consultaAtiva = true;

    async function carregarDadosApi() {
      try {
        const [estoque, transacoes] =
          await Promise.all([
            consultarEstoqueApi(),
            consultarTransacoesApi(),
          ]);

        if (!consultaAtiva) {
          return;
        }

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

        // SESSÃO EXPIRADA OU INVÁLIDA

        if (
          erro instanceof ErroDeApi &&
          erro.status === 401
        ) {
          router.replace("/admin/login");

          return;
        }

        // ACESSO NÃO PERMITIDO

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

        // FALHA NA CONSULTA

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
  // OBTER ESTOQUE SIMULADO
  //
  // Não consulta a base simulada no modo real.
  // ====================================================

  const obterSnapshotBolsas = useCallback(() => {
    if (!USAR_MOCK || !dataReferencia) {
      return "";
    }

    return JSON.stringify(
      obterEstoqueAtualizado(dataReferencia)
    );

  }, [dataReferencia]);

  const snapshotBolsas = useSyncExternalStore(
    inscreverTransacoes,
    obterSnapshotBolsas,
    obterSnapshotServidor
  );

  // ====================================================
  // CONVERTER SNAPSHOT DAS BOLSAS SIMULADAS
  // ====================================================

  const bolsas = useMemo<Bolsa[]>(() => {
    if (!USAR_MOCK || !snapshotBolsas) {
      return [];
    }

    return JSON.parse(
      snapshotBolsas
    ) as Bolsa[];

  }, [snapshotBolsas]);

  // ====================================================
  // CALCULAR RESUMO DO ESTOQUE SIMULADO
  // ====================================================

  const resumoEstoque = useMemo(
    () => calcularResumoEstoque(bolsas),

    [bolsas]
  );

  // ====================================================
  // CALCULAR DISTRIBUIÇÃO POR TIPO SANGUÍNEO
  // ====================================================

  const tiposSanguineos = useMemo(
    () => calcularEstoquePorTipo(bolsas),

    [bolsas]
  );

  // ====================================================
  // OBTER TRANSAÇÕES SIMULADAS
  // ====================================================

  const obterSnapshotTransacoes = useCallback(() => {
    if (!USAR_MOCK || !dataReferencia) {
      return "";
    }

    return JSON.stringify(
      obterTransacoes(dataReferencia)
    );

  }, [dataReferencia]);

  const snapshotTransacoes = useSyncExternalStore(
    inscreverTransacoes,
    obterSnapshotTransacoes,
    obterSnapshotServidor
  );

  // ====================================================
  // CONVERTER SNAPSHOT DAS TRANSAÇÕES SIMULADAS
  // ====================================================

  const transacoes = useMemo<Transacao[]>(() => {
    if (!USAR_MOCK || !snapshotTransacoes) {
      return [];
    }

    return JSON.parse(
      snapshotTransacoes
    ) as Transacao[];

  }, [snapshotTransacoes]);

  // ====================================================
  // CALCULAR TRANSAÇÕES DO DIA - MODO MOCK
  // ====================================================

  const transacoesHoje = useMemo(() => {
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
  // CALCULAR DOADORES DO MÊS - MODO MOCK
  // ====================================================

  const doadoresNoMes = useMemo(() => {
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
  // VERIFICAR CARREGAMENTO DOS DADOS SIMULADOS
  // ====================================================

  const dadosMockCarregados = Boolean(
    dataReferencia &&
    snapshotBolsas &&
    snapshotTransacoes
  );

  // ====================================================
  // CALCULAR RESUMO DO ESTOQUE REAL
  // ====================================================

  const resumoEstoqueReal = useMemo(() => {
    if (estadoApi.status !== "sucesso") {
      return null;
    }

    return calcularResumoEstoqueApi(
      estadoApi.dados.estoque
    );

  }, [estadoApi]);

  // ====================================================
  // VERIFICAR CARREGAMENTO DOS DADOS
  //
  // Evita apresentar zero durante carregamento
  // ou quando ocorrer falha na consulta.
  // ====================================================

  const dadosCarregados = USAR_MOCK
    ? dadosMockCarregados
    : possuiSessao &&
      estadoApi.status === "sucesso";

  // ====================================================
  // INDICADORES DO DASHBOARD
  //
  // Os quatro indicadores originais são mantidos
  // tanto no modo mock quanto no modo real.
  //
  // 1. Total de bolsas no estoque
  // 2. Transações hoje
  // 3. Doadores no mês
  // 4. Bolsas em alerta (vencimento)
  // ====================================================

  const indicadores: IndicadorDashboard[] = [

    // ==================================================
    // 1. TOTAL DE BOLSAS NO ESTOQUE
    // ==================================================

    {
      titulo: "Total de bolsas no estoque",

      valor: USAR_MOCK

        ? resumoEstoque.total

        : resumoEstoqueReal?.totalEstoqueAtual ?? "—",

      icone: "gota",

      href: "/admin/estoque/consulta",

      disponivel: true,
    },

    // ==================================================
    // 2. TRANSAÇÕES HOJE
    //
    // O contrato atual não fornece a data da transação.
    //
    // Não utiliza a quantidade total de transações
    // como substituição do indicador diário.
    // ==================================================

    {
      titulo: "Transações hoje",

      valor: USAR_MOCK
        ? transacoesHoje
        : "—",

      icone: "transacoes",

      href: "/admin/estoque/transacoes?data=hoje",

      disponivel: USAR_MOCK,
    },

    // ==================================================
    // 3. DOADORES NO MÊS
    //
    // Depende das informações de doação e doadores.
    //
    // Não substitui a quantidade de doadores
    // pela quantidade de bolsas ou transações.
    // ==================================================

    {
      titulo: "Doadores no mês",

      valor: USAR_MOCK
        ? doadoresNoMes
        : "—",

      icone: "usuario",

      href: "/admin/estoque/transacoes?tipo=entrada-doacao&periodo=mes-atual&status=entregue",

      disponivel: USAR_MOCK,
    },

    // ==================================================
    // 4. BOLSAS EM ALERTA (VENCIMENTO)
    //
    // Depende da data de validade de cada bolsa.
    //
    // Não apresenta informações fictícias no
    // ambiente real.
    // ==================================================

    {
      titulo: "Bolsas em alerta (vencimento)",

      valor: USAR_MOCK
        ? resumoEstoque.aVencer
        : "—",

      icone: "alerta",

      href: "/admin/estoque/consulta?status=a-vencer",

      disponivel: USAR_MOCK,
    },

  ];

  // ====================================================
  // PROTEGER A INTERFACE DURANTE A VERIFICAÇÃO
  // DA SESSÃO E O REDIRECIONAMENTO.
  //
  // Todos os hooks são executados antes
  // deste retorno condicional.
  // ====================================================

  if (
    !USAR_MOCK &&
    (!noNavegador || !possuiSessao)
  ) {
    return null;
  }

  // ====================================================
  // INTERFACE DO DASHBOARD
  //
  // Mantém o layout original do Figma.
  // ====================================================

  return (
    <div className="flex min-h-screen bg-cinza-azulado">

      {/* ========================================
          SIDEBAR COMPARTILHADA DA BIA
          ======================================== */}

      <Sidebar
        itens={MENU_ESTOQUE}
        usuario={usuarioEstoque}
      />

      {/* ========================================
          CONTEÚDO PRINCIPAL
          ======================================== */}

      <main className="min-w-0 flex-1 px-10 py-12">

        {/* ======================================
            TÍTULO ORIGINAL
            ====================================== */}

        <h1 className="mb-10 text-2xl font-bold text-azul-1">
          Aqui você acompanha o estoque e as transações do sistema
        </h1>

        {/* ======================================
            TRATAMENTO DE ERROS

            Apresenta somente mensagens funcionais.

            Nenhuma informação técnica sobre
            autenticação, API ou banco de dados.
            ====================================== */}

        {!USAR_MOCK &&
          estadoApi.status === "erro" && (

          <div
            role="alert"
            className="mb-8 rounded-md bg-[#F9D4D8] px-5 py-4 text-sm text-red-800"
          >
            {estadoApi.mensagem}
          </div>

        )}

        {/* ======================================
            QUATRO INDICADORES ORIGINAIS

            Mesma estrutura visual nos dois modos.

            Durante o carregamento, apresenta "—"
            e mantém os botões desabilitados.
            ====================================== */}

        <section
          className="mb-16 grid grid-cols-4 gap-6"
          aria-busy={!dadosCarregados &&
            estadoApi.status !== "erro"}
        >

          {indicadores.map((indicador) => (

            <CartaoIndicador
              key={indicador.titulo}
              indicador={indicador}
              dadosCarregados={dadosCarregados}
            />

          ))}

        </section>

        {/* ======================================
            ESTOQUE POR TIPO SANGUÍNEO
            ====================================== */}

        <section>

          <h2 className="mb-10 text-2xl font-bold text-azul-1">
            Estoque por tipo sanguíneo
          </h2>

          {/* ====================================
              OITO CARTÕES DE TIPOS SANGUÍNEOS

              MODO MOCK:
              Apresenta os dados simulados.

              MODO REAL:
              Mantém os oito cartões originais.
              Apresenta "—" quando não existem
              informações suficientes.

              Mesmas cores, dimensões,
              posicionamentos e espaçamentos.
              ==================================== */}

          <div className="grid grid-cols-4 gap-10">

            {DISTRIBUICAO_ESTOQUE.map(({ tipo }) => {

              const item = USAR_MOCK

                ? tiposSanguineos.find(
                    (registro) =>
                      registro.tipo === tipo
                  )

                : undefined;

              const possuiInformacao =
                USAR_MOCK &&
                dadosMockCarregados &&
                item !== undefined;

              const quantidade =
                possuiInformacao && item

                  ? item.quantidade

                  : "—";

              const status =
                possuiInformacao && item

                  ? item.status

                  : "Não disponível";

              const classeStatus =
                !possuiInformacao

                  ? "bg-gray-100 text-gray-600"

                  : item?.status === "Adequado"

                    ? "bg-[#D0EEE8] text-azul-1"

                    : "bg-[#FFF0D4] text-azul-1";

              return (
                <div
                  key={tipo}
                  className="flex min-h-36 flex-col items-center justify-center bg-card p-4"
                >

                  {/* ÍCONE E TIPO SANGUÍNEO */}

                  <div className="mb-2 flex w-full items-center justify-start gap-3 pl-5">

                    <IconeGota tamanho={28} />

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
            })}

          </div>

        </section>

      </main>

    </div>
  );
}

// ======================================================
// FIM - DASHBOARD DO MS2 ESTOQUE
// ======================================================
