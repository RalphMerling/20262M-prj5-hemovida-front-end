
"use client";

import Link from "next/link";

import {
  useRouter,
  useSearchParams,
} from "next/navigation";

import { Search } from "lucide-react";

import {
  Suspense,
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
// Serviços de comunicação com a API real
// ======================================================

import {
  consultarTransacoesApi,
  transacaoCanceladaApi,
  STATUS_TRANSACAO,
} from "@/services/transacoesService";

import type { TransacaoApi } from "@/services/estoqueService";

// ======================================================
// Base compartilhada de bolsas simuladas
// ======================================================

import {
  obterDataHoje,
  formatarData,
  dataValida,
} from "@/data/estoque/bolsas";

// ======================================================
// Base compartilhada de transações simuladas
// ======================================================

import {
  obterTransacoes,
  pesquisarTransacoes,
  EVENTO_TRANSACOES_ALTERADAS,
  type Transacao,
  type StatusTransacao,
} from "@/data/estoque/transacoes";

// ======================================================
// CONFIGURAÇÃO DA PAGINAÇÃO
// ======================================================

const ITENS_POR_PAGINA = 8;

// ======================================================
// TIPOS UTILIZADOS NA CONSULTA
// ======================================================

type StatusConsulta =
  | StatusTransacao
  | "Ativa"
  | "Inativa"
  | "Não informado";

type EstadoConsultaApi =
  | {
      status: "carregando";
    }
  | {
      status: "sucesso";
      registros: TransacaoApi[];
    }
  | {
      status: "erro";
      mensagem: string;
    };

type FiltrosConsulta = {
  data: string;
  tipo: string;
  mes: string;
  status: string;
};

type LinhaTransacao = {
  id: string;
  data: string;
  tipo: string;
  bolsa: string;
  tipoSanguineo: string;
  status: StatusConsulta;
  solicitacao?: string;
  href: string;
};

// ======================================================
// TIPOS E STATUS DAS TRANSAÇÕES
// ======================================================

const TIPOS_TRANSACAO_MOCK = [
  "Entrada por doação",
  "Saída por descarte",
  "Saída para Hospital",
];

const STATUS_MOCK = [
  "Entregue",
  "Pendente",
  "Cancelada",
];

const STATUS_API = [
  "Ativa",
  "Inativa",
  "Cancelada",
];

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
// NORMALIZAÇÃO DE TEXTO
// ======================================================

function normalizarTexto(valor: string): string {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

// ======================================================
// FORMATAÇÃO DO MÊS
// ======================================================

function formatarMes(mes: string): string {
  const [ano, numeroMes] =
    mes.split("-").map(Number);

  const nomesMeses = [
    "janeiro",
    "fevereiro",
    "março",
    "abril",
    "maio",
    "junho",
    "julho",
    "agosto",
    "setembro",
    "outubro",
    "novembro",
    "dezembro",
  ];

  return `${nomesMeses[numeroMes - 1]} de ${ano}`;
}

// ======================================================
// CORES DOS STATUS
// ======================================================

function corStatus(status: StatusConsulta): string {
  switch (status) {
    case "Entregue":
    case "Ativa":
      return "bg-[#D0EEE8]";

    case "Pendente":
      return "bg-[#FFF0D4]";

    case "Cancelada":
      return "bg-[#F9D4D8]";

    case "Inativa":
    case "Não informado":
      return "bg-gray-200";
  }
}

// ======================================================
// IDENTIFICAR STATUS DA TRANSAÇÃO REAL
//
// Uma transação ativa não representa necessariamente
// uma entrega concluída.
// ======================================================

function obterStatusTransacaoApi(
  transacao: TransacaoApi
): StatusConsulta {
  if (transacaoCanceladaApi(transacao)) {
    return "Cancelada";
  }

  if (
    transacao.transacao_status ===
    STATUS_TRANSACAO.ATIVA
  ) {
    return "Ativa";
  }

  if (
    transacao.transacao_status ===
    STATUS_TRANSACAO.INATIVA
  ) {
    return "Inativa";
  }

  return "Não informado";
}

// ======================================================
// OBTER TIPO DA TRANSAÇÃO REAL
// ======================================================

function obterTipoTransacaoApi(
  transacao: TransacaoApi
): string {
  return (
    transacao.transacao_tipo?.trim() ||
    "—"
  );
}

// ======================================================
// CONVERTER TRANSAÇÃO SIMULADA PARA APRESENTAÇÃO
//
// Considera todas as bolsas vinculadas.
// ======================================================

function converterTransacaoMock(
  transacao: Transacao
): LinhaTransacao {
  const idsBolsas = Array.from(
    new Set(
      transacao.bolsas.map(
        (bolsa) => bolsa.id
      )
    )
  );

  const tiposSanguineos = Array.from(
    new Set(
      transacao.bolsas.map(
        (bolsa) => bolsa.tipoSanguineo
      )
    )
  );

  return {
    id: transacao.id,

    data: formatarData(transacao.data),

    tipo: transacao.tipo,

    bolsa:
      idsBolsas.length > 0
        ? idsBolsas.join(", ")
        : transacao.bolsa,

    tipoSanguineo:
      tiposSanguineos.length > 0
        ? tiposSanguineos.join(", ")
        : transacao.tipoSanguineo,

    status: transacao.status,

    href: `/admin/estoque/transacoes/detalhe?id=${encodeURIComponent(
      transacao.id
    )}`,
  };
}

// ======================================================
// CONVERTER TRANSAÇÃO REAL PARA APRESENTAÇÃO
//
// Informações indisponíveis são representadas por "—".
//
// Os itens vinculados são consultados na página
// de detalhes da transação.
//
// Não utiliza informações fictícias.
// ======================================================

function converterTransacaoApi(
  transacao: TransacaoApi
): LinhaTransacao {
  return {
    id: String(transacao.transacao_id),

    data: "—",

    tipo: obterTipoTransacaoApi(transacao),

    bolsa: "Consultar itens",

    tipoSanguineo: "—",

    status: obterStatusTransacaoApi(transacao),

    solicitacao:
      transacao.solicitacao_id !== null
        ? String(transacao.solicitacao_id)
        : "—",

    href: `/admin/estoque/transacoes/detalhe?id=${encodeURIComponent(
      String(transacao.transacao_id)
    )}`,
  };
}

// ======================================================
// PESQUISAR TRANSAÇÕES REAIS
//
// Pesquisa por:
// - ID da transação.
// - ID da solicitação.
// - Tipo da transação.
// - Status.
//
// IDs e status conhecidos utilizam comparação exata.
// ======================================================

function pesquisarTransacoesApi(
  registros: readonly TransacaoApi[],
  busca: string
): TransacaoApi[] {
  const termo = normalizarTexto(busca);

  if (!termo) {
    return [...registros];
  }

  const pesquisaNumerica = /^\d+$/.test(termo);

  return registros.filter((transacao) => {
    if (pesquisaNumerica) {
      return (
        String(transacao.transacao_id) === termo ||
        (
          transacao.solicitacao_id !== null &&
          String(transacao.solicitacao_id) === termo
        )
      );
    }

    const tipo = normalizarTexto(
      obterTipoTransacaoApi(transacao)
    );

    const status = normalizarTexto(
      obterStatusTransacaoApi(transacao)
    );

    const statusConhecidos =
      STATUS_API.map(normalizarTexto);

    if (statusConhecidos.includes(termo)) {
      return status === termo;
    }

    return (
      tipo.includes(termo) ||
      status.includes(termo)
    );
  });
}

// ======================================================
// INTERPRETAR FILTROS ENVIADOS PELO DASHBOARD
// ======================================================

function obterTipoInicial(
  tipo: string | null
): string {
  switch (tipo) {
    case "entrada-doacao":
      return "Entrada por doação";

    case "saida-descarte":
      return "Saída por descarte";

    case "saida-hospital":
      return "Saída para Hospital";

    default:
      return "Todas";
  }
}

function obterStatusInicial(
  status: string | null
): string {
  switch (normalizarTexto(status ?? "")) {
    case "entregue":
      return "Entregue";

    case "pendente":
      return "Pendente";

    case "cancelada":
      return "Cancelada";

    case "ativa":
      return "Ativa";

    case "inativa":
      return "Inativa";

    default:
      return "Todos";
  }
}

// ======================================================
// MS2 - ESTOQUE
// CONSULTA DE TRANSAÇÕES
//
// MODO MOCK:
// Utiliza a base compartilhada de transações.
//
// MODO REAL:
// Consulta automaticamente GET /transacoes.
//
// A integração acontece de forma transparente.
//
// A interface não apresenta:
// - Informações técnicas sobre API.
// - Identificação da origem dos dados.
// - Botão Atualizar dados.
// - Mensagens de sucesso das consultas.
// - Informações técnicas sobre autenticação.
// ======================================================

function ConsultaTransacoes({
  filtrosIniciais,
  dataReferencia,
}: {
  filtrosIniciais: FiltrosConsulta;
  dataReferencia: string;
}) {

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

  const usuarioEstoque = {
    nome: sessao?.nome ?? "",

    cargo: sessao
      ? CARGO_POR_PERFIL[sessao.perfil]
      : "",
  };

  // ====================================================
  // REDIRECIONAMENTO AUTOMÁTICO PARA LOGIN
  //
  // Preserva o basePath /hemovida em produção.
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
  // ESTADOS DA CONSULTA
  // ====================================================

  const [busca, setBusca] =
    useState("");

  const [paginaAtual, setPaginaAtual] =
    useState(1);

  const [dataSelecionada, setDataSelecionada] =
    useState(filtrosIniciais.data);

  const [tipoSelecionado, setTipoSelecionado] =
    useState(filtrosIniciais.tipo);

  const [mesSelecionado, setMesSelecionado] =
    useState(filtrosIniciais.mes);

  const [statusSelecionado, setStatusSelecionado] =
    useState(filtrosIniciais.status);

  // ====================================================
  // ESTADO DA CONSULTA REAL
  // ====================================================

  const [estadoApi, setEstadoApi] =
    useState<EstadoConsultaApi>({
      status: "carregando",
    });

  // ====================================================
  // CONSULTAR AUTOMATICAMENTE AS TRANSAÇÕES
  //
  // GET /transacoes
  //
  // O token JWT é incluído automaticamente pelo
  // serviço compartilhado api.ts.
  //
  // Não depende de botão de atualização manual.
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

    async function carregarTransacoesApi() {
      try {
        const registros =
          await consultarTransacoesApi();

        if (!consultaAtiva) {
          return;
        }

        setEstadoApi({
          status: "sucesso",
          registros,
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
              "Você não possui permissão para consultar as transações.",
          });

          return;
        }

        // FALHA NA CONSULTA

        setEstadoApi({
          status: "erro",
          mensagem:
            "Não foi possível carregar as transações. Atualize a página para tentar novamente.",
        });
      }
    }

    void carregarTransacoesApi();

    return () => {
      consultaAtiva = false;
    };

  }, [
    noNavegador,
    possuiSessao,
    router,
  ]);

  // ====================================================
  // OBTER TRANSAÇÕES SIMULADAS
  //
  // Não acessa a base simulada no modo real.
  // ====================================================

  const obterSnapshotTransacoes = useCallback(() => {
    if (!USAR_MOCK || !dataReferencia) {
      return "";
    }

    return JSON.stringify(
      obterTransacoes(dataReferencia)
    );

  }, [dataReferencia]);

  // ====================================================
  // MONITORAR ALTERAÇÕES NAS TRANSAÇÕES SIMULADAS
  // ====================================================

  const snapshotTransacoes = useSyncExternalStore(
    inscreverTransacoes,
    obterSnapshotTransacoes,
    obterSnapshotServidor
  );

  // ====================================================
  // CONVERTER SNAPSHOT EM TRANSAÇÕES
  // ====================================================

  const transacoesMock = useMemo<Transacao[]>(() => {
    if (!snapshotTransacoes) {
      return [];
    }

    return JSON.parse(
      snapshotTransacoes
    ) as Transacao[];

  }, [snapshotTransacoes]);

  // ====================================================
  // VERIFICAR CARREGAMENTO DOS DADOS
  // ====================================================

  const dadosCarregados = USAR_MOCK
    ? Boolean(
        dataReferencia &&
        snapshotTransacoes
      )
    : possuiSessao &&
      estadoApi.status === "sucesso";

  const erroApi =
    !USAR_MOCK &&
    estadoApi.status === "erro"
      ? estadoApi.mensagem
      : null;

  // ====================================================
  // VERIFICAR FILTROS INDISPONÍVEIS
  //
  // Não aplica filtros baseados em informações
  // que não estão disponíveis.
  // ====================================================

  const filtroDataIndisponivel =
    !USAR_MOCK &&
    Boolean(
      dataSelecionada ||
      mesSelecionado
    );

  const filtroStatusIndisponivel =
    !USAR_MOCK &&
    (
      statusSelecionado === "Entregue" ||
      statusSelecionado === "Pendente"
    );

  const filtroIndisponivel =
    filtroDataIndisponivel ||
    filtroStatusIndisponivel;

  // ====================================================
  // FILTRAR TRANSAÇÕES SIMULADAS
  // ====================================================

  const transacoesMockFiltradas = useMemo(() => {
    if (!USAR_MOCK) {
      return [];
    }

    const registros = pesquisarTransacoes(
      transacoesMock,
      busca
    );

    return registros.filter((transacao) => {
      const atendeTipo =
        tipoSelecionado === "Todas" ||
        transacao.tipo === tipoSelecionado;

      const atendeData =
        !dataSelecionada ||
        transacao.data === dataSelecionada;

      const atendeMes =
        !mesSelecionado ||
        transacao.data.slice(0, 7) === mesSelecionado;

      const atendeStatus =
        statusSelecionado === "Todos" ||
        transacao.status === statusSelecionado;

      return (
        atendeTipo &&
        atendeData &&
        atendeMes &&
        atendeStatus
      );
    });

  }, [
    transacoesMock,
    busca,
    tipoSelecionado,
    dataSelecionada,
    mesSelecionado,
    statusSelecionado,
  ]);

  // ====================================================
  // OBTER REGISTROS REAIS
  // ====================================================

  const transacoesReais = useMemo(() => {
    if (
      USAR_MOCK ||
      estadoApi.status !== "sucesso"
    ) {
      return [];
    }

    return estadoApi.registros;

  }, [estadoApi]);

  // ====================================================
  // TIPOS DE TRANSAÇÕES DISPONÍVEIS
  // ====================================================

  const tiposDisponiveis = useMemo(() => {
    const tipos = USAR_MOCK
      ? [...TIPOS_TRANSACAO_MOCK]
      : transacoesReais.map(
          obterTipoTransacaoApi
        );

    if (
      tipoSelecionado !== "Todas" &&
      !tipos.includes(tipoSelecionado)
    ) {
      tipos.push(tipoSelecionado);
    }

    return Array.from(new Set(tipos))
      .filter((tipo) => tipo !== "Todas")
      .sort((a, b) =>
        a.localeCompare(b, "pt-BR")
      );

  }, [
    transacoesReais,
    tipoSelecionado,
  ]);

  // ====================================================
  // STATUS DISPONÍVEIS
  // ====================================================

  const statusDisponiveis = useMemo(() => {
    const status = USAR_MOCK
      ? [...STATUS_MOCK]
      : [...STATUS_API];

    if (
      statusSelecionado !== "Todos" &&
      !status.includes(statusSelecionado)
    ) {
      status.push(statusSelecionado);
    }

    return status;

  }, [statusSelecionado]);

  // ====================================================
  // FILTRAR TRANSAÇÕES REAIS
  //
  // Pesquisa + tipo + status.
  // ====================================================

  const transacoesReaisFiltradas = useMemo(() => {
    if (
      USAR_MOCK ||
      filtroIndisponivel
    ) {
      return [];
    }

    const registros = pesquisarTransacoesApi(
      transacoesReais,
      busca
    );

    return registros.filter((transacao) => {
      const atendeTipo =
        tipoSelecionado === "Todas" ||
        normalizarTexto(
          obterTipoTransacaoApi(transacao)
        ) === normalizarTexto(tipoSelecionado);

      const atendeStatus =
        statusSelecionado === "Todos" ||
        obterStatusTransacaoApi(transacao) ===
          statusSelecionado;

      return (
        atendeTipo &&
        atendeStatus
      );
    });

  }, [
    transacoesReais,
    busca,
    tipoSelecionado,
    statusSelecionado,
    filtroIndisponivel,
  ]);

  // ====================================================
  // CONVERTER REGISTROS PARA APRESENTAÇÃO
  // ====================================================

  const linhas = useMemo<LinhaTransacao[]>(() => {
    if (!dadosCarregados) {
      return [];
    }

    if (USAR_MOCK) {
      return transacoesMockFiltradas.map(
        converterTransacaoMock
      );
    }

    return transacoesReaisFiltradas.map(
      converterTransacaoApi
    );

  }, [
    dadosCarregados,
    transacoesMockFiltradas,
    transacoesReaisFiltradas,
  ]);

  // ====================================================
  // PAGINAÇÃO
  // ====================================================

  const totalPaginas = Math.max(
    1,
    Math.ceil(
      linhas.length / ITENS_POR_PAGINA
    )
  );

  const paginaExibida = Math.min(
    paginaAtual,
    totalPaginas
  );

  const inicio =
    (paginaExibida - 1) *
    ITENS_POR_PAGINA;

  const linhasPagina = linhas.slice(
    inicio,
    inicio + ITENS_POR_PAGINA
  );

  // ====================================================
  // ATUALIZAR FILTROS
  // ====================================================

  function atualizarBusca(valor: string) {
    setBusca(valor);
    setPaginaAtual(1);
  }

  function atualizarTipo(valor: string) {
    setTipoSelecionado(valor);
    setPaginaAtual(1);
  }

  function atualizarData(valor: string) {
    setDataSelecionada(valor);

    if (valor) {
      setMesSelecionado("");
    }

    setPaginaAtual(1);
  }

  function atualizarStatus(valor: string) {
    setStatusSelecionado(valor);
    setPaginaAtual(1);
  }

  // ====================================================
  // LIMPAR TODOS OS FILTROS
  //
  // Remove os parâmetros enviados pelo Dashboard.
  //
  // Preserva o prefixo /hemovida em produção.
  // ====================================================

  function limparFiltros() {
    setBusca("");
    setDataSelecionada("");
    setTipoSelecionado("Todas");
    setMesSelecionado("");
    setStatusSelecionado("Todos");
    setPaginaAtual(1);

    const url = new URL(
      window.location.href
    );

    url.searchParams.delete("data");
    url.searchParams.delete("tipo");
    url.searchParams.delete("periodo");
    url.searchParams.delete("status");

    window.history.replaceState(
      null,
      "",
      url.pathname +
        url.search +
        url.hash
    );
  }

  // ====================================================
  // IDENTIFICAR FILTROS APLICADOS
  // ====================================================

  const existemFiltros =
    Boolean(busca.trim()) ||
    Boolean(dataSelecionada) ||
    Boolean(mesSelecionado) ||
    tipoSelecionado !== "Todas" ||
    statusSelecionado !== "Todos";

  const quantidadeColunas =
    USAR_MOCK ? 7 : 8;

  // ====================================================
  // PROTEGER A INTERFACE DURANTE O REDIRECIONAMENTO
  //
  // Todos os hooks são executados antes deste retorno.
  // ====================================================

  if (
    !USAR_MOCK &&
    (!noNavegador || !possuiSessao)
  ) {
    return null;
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

        {/* ========================================
            BARRA DE PESQUISA
            ======================================== */}

        <form
          role="search"
          onSubmit={(evento) =>
            evento.preventDefault()
          }
          className="mb-10 flex overflow-hidden rounded-md border border-gray-300 bg-card"
        >

          <input
            type="search"
            placeholder={
              USAR_MOCK
                ? "Buscar transação"
                : "Buscar por ID da transação, solicitação, tipo ou status"
            }
            aria-label="Buscar transação"
            value={busca}
            onChange={(evento) =>
              atualizarBusca(evento.target.value)
            }
            className="w-full px-4 py-3 text-preto outline-none placeholder:text-preto/50"
          />

          <Button
            type="submit"
            variante="suave"
            tamanho="sm"
            aria-label="Pesquisar transações"
            className="rounded-none border-l border-gray-300 px-5"
          >
            <Search
              size={22}
              aria-hidden="true"
            />
          </Button>

        </form>

        {/* ========================================
            TÍTULO E BOTÕES

            Não apresenta botão de atualização manual.
            ======================================== */}

        <div className="mb-8 flex items-center justify-between gap-5">

          <h1 className="text-2xl font-bold text-azul-1">
            Transações
          </h1>

          <div className="flex items-center gap-4">

            {/* BOTÃO NOVA TRANSAÇÃO */}

            <ButtonLink
              href="/admin/estoque/transacoes/nova"
              variante="secundario"
              tamanho="sm"
              className="h-11 px-5 text-sm"
            >
              + Nova transação
            </ButtonLink>

            {/* BOTÃO SOLICITAÇÕES */}

            {USAR_MOCK ? (

              <ButtonLink
                href="/admin/estoque/solicitacoes"
                variante="suave"
                tamanho="sm"
                className="h-11 px-6 text-sm"
              >
                Solicitações
              </ButtonLink>

            ) : (

              <Button
                type="button"
                variante="suave"
                tamanho="sm"
                disabled
                className="h-11 px-6 text-sm"
              >
                Solicitações
              </Button>

            )}

          </div>

        </div>

        {/* ========================================
            FILTROS DA CONSULTA
            ======================================== */}

        <div className="mb-8 flex flex-wrap items-end gap-4">

          {/* TIPO DE TRANSAÇÃO */}

          <div className="flex flex-col gap-2">

            <label
              htmlFor="filtro-tipo-transacao"
              className="text-sm font-semibold text-azul-1"
            >
              Tipo de transação
            </label>

            <select
              id="filtro-tipo-transacao"
              value={tipoSelecionado}
              onChange={(evento) =>
                atualizarTipo(evento.target.value)
              }
              className="h-11 min-w-52 rounded-md border border-gray-300 bg-card px-3 text-sm text-preto"
            >

              <option value="Todas">
                Todas
              </option>

              {tiposDisponiveis.map((tipo) => (

                <option
                  key={tipo}
                  value={tipo}
                >
                  {tipo === "—"
                    ? "Não informado"
                    : tipo}
                </option>

              ))}

            </select>

          </div>

          {/* DATA DA TRANSAÇÃO */}

          <div className="flex flex-col gap-2">

            <label
              htmlFor="filtro-data-transacoes"
              className="text-sm font-semibold text-azul-1"
            >
              Data da transação
            </label>

            <input
              id="filtro-data-transacoes"
              type="date"
              value={dataSelecionada}
              disabled={!USAR_MOCK}
              title={
                USAR_MOCK
                  ? "Filtrar por data"
                  : "Filtro temporariamente indisponível"
              }
              onChange={(evento) =>
                atualizarData(evento.target.value)
              }
              className="h-11 rounded-md border border-gray-300 bg-card px-4 text-sm text-preto disabled:cursor-not-allowed disabled:opacity-50"
            />

          </div>

          {/* STATUS DA TRANSAÇÃO */}

          <div className="flex flex-col gap-2">

            <label
              htmlFor="filtro-status-transacao"
              className="text-sm font-semibold text-azul-1"
            >
              Status
            </label>

            <select
              id="filtro-status-transacao"
              value={statusSelecionado}
              onChange={(evento) =>
                atualizarStatus(evento.target.value)
              }
              className="h-11 min-w-36 rounded-md border border-gray-300 bg-card px-3 text-sm text-preto"
            >

              <option value="Todos">
                Todos
              </option>

              {statusDisponiveis.map((status) => (

                <option
                  key={status}
                  value={status}
                  disabled={
                    !USAR_MOCK &&
                    !STATUS_API.includes(status)
                  }
                >
                  {status}
                </option>

              ))}

            </select>

          </div>

          {/* MÊS SELECIONADO */}

          {mesSelecionado && (

            <div className="flex flex-col gap-2">

              <span className="text-sm font-semibold text-azul-1">
                Período selecionado
              </span>

              <div className="flex h-11 items-center rounded-md border border-[#E8D09E] bg-[#FFF0D4] px-4 text-sm font-medium text-azul-1">
                {formatarMes(mesSelecionado)}
              </div>

            </div>

          )}

          {/* LIMPAR FILTROS */}

          {existemFiltros && (

            <Button
              type="button"
              variante="voltar"
              tamanho="sm"
              className="h-11 px-5 text-sm"
              onClick={limparFiltros}
            >
              Limpar filtros
            </Button>

          )}

        </div>

        {/* ========================================
            RESUMO DOS RESULTADOS
            ======================================== */}

        {existemFiltros &&
          dadosCarregados &&
          !filtroIndisponivel && (

          <p
            className="mb-6 text-sm font-medium text-azul-1"
            role="status"
          >

            {linhas.length}

            {" transação(ões) encontrada(s)"}

            {tipoSelecionado !== "Todas"
              ? ` — ${tipoSelecionado}`
              : ""}

            {statusSelecionado !== "Todos"
              ? ` — ${statusSelecionado}`
              : ""}

            {mesSelecionado
              ? ` — ${formatarMes(mesSelecionado)}`
              : ""}

            {dataSelecionada
              ? ` — ${formatarData(dataSelecionada)}`
              : ""}

          </p>

        )}

        {/* ========================================
            TABELA DE TRANSAÇÕES
            ======================================== */}

        <div className="overflow-x-auto bg-card">

          <table className="w-full border-collapse text-center text-sm">

            {/* CABEÇALHO */}

            <thead className="bg-[#D1E1F1] text-azul-1">

              <tr>

                <th className="px-3 py-3">
                  ID da Transação
                </th>

                <th className="px-3 py-3">
                  Data
                </th>

                <th className="px-3 py-3">
                  Tipo de Transação
                </th>

                <th className="px-3 py-3">
                  ID da Bolsa
                </th>

                <th className="px-3 py-3">
                  Tipo Sanguíneo
                </th>

                {!USAR_MOCK && (

                  <th className="px-3 py-3">
                    ID da Solicitação
                  </th>

                )}

                <th className="px-3 py-3">
                  Status
                </th>

                <th className="px-3 py-3">
                  Detalhes
                </th>

              </tr>

            </thead>

            {/* REGISTROS */}

            <tbody>

              {linhasPagina.map((transacao) => (

                <tr
                  key={transacao.id}
                  className="h-[66px] border-b border-gray-100 text-preto hover:bg-gray-50"
                >

                  {/* ID DA TRANSAÇÃO */}

                  <td className="px-3 font-semibold">
                    {transacao.id}
                  </td>

                  {/* DATA */}

                  <td className="px-3">
                    {transacao.data}
                  </td>

                  {/* TIPO DE TRANSAÇÃO */}

                  <td className="px-3 font-medium">
                    {transacao.tipo}
                  </td>

                  {/* ID DAS BOLSAS */}

                  <td className="px-3 py-3 font-medium">
                    {transacao.bolsa}
                  </td>

                  {/* TIPO SANGUÍNEO */}

                  <td className="px-3 font-semibold">
                    {transacao.tipoSanguineo}
                  </td>

                  {/* ID DA SOLICITAÇÃO */}

                  {!USAR_MOCK && (

                    <td className="px-3 font-medium">
                      {transacao.solicitacao ?? "—"}
                    </td>

                  )}

                  {/* STATUS */}

                  <td className="px-3">

                    <span
                      className={`inline-block min-w-28 rounded-full px-3 py-2 font-medium text-azul-1 ${corStatus(
                        transacao.status
                      )}`}
                    >
                      {transacao.status}
                    </span>

                  </td>

                  {/* ACESSO AOS DETALHES */}

                  <td className="px-3">

                    <Link
                      href={transacao.href}
                      aria-label={`Detalhes da transação ${transacao.id}`}
                      title={`Consultar transação ${transacao.id}`}
                      className="inline-flex rounded p-2 text-azul-1 hover:bg-azul-3/30"
                    >

                      <Search
                        size={23}
                        aria-hidden="true"
                      />

                    </Link>

                  </td>

                </tr>

              ))}

              {/* ==================================
                  ERRO NA CONSULTA

                  Apresenta somente uma mensagem
                  funcional dentro da tabela.
                  ================================== */}

              {erroApi && (

                <tr>

                  <td
                    colSpan={quantidadeColunas}
                    className="px-4 py-12 text-gray-600"
                    role="alert"
                  >
                    {erroApi}
                  </td>

                </tr>

              )}

              {/* ==================================
                  CARREGAMENTO
                  ================================== */}

              {!dadosCarregados &&
                !erroApi && (

                <tr>

                  <td
                    colSpan={quantidadeColunas}
                    className="px-4 py-12 text-gray-600"
                    role="status"
                  >
                    Carregando transações...
                  </td>

                </tr>

              )}

              {/* ==================================
                  FILTROS INDISPONÍVEIS
                  ================================== */}

              {dadosCarregados &&
                filtroIndisponivel && (

                <tr>

                  <td
                    colSpan={quantidadeColunas}
                    className="px-4 py-12 text-gray-600"
                    role="status"
                  >
                    Alguns filtros estão indisponíveis.
                    Utilize Limpar filtros para continuar.
                  </td>

                </tr>

              )}

              {/* ==================================
                  NENHUMA TRANSAÇÃO ENCONTRADA
                  ================================== */}

              {dadosCarregados &&
                !filtroIndisponivel &&
                linhasPagina.length === 0 && (

                <tr>

                  <td
                    colSpan={quantidadeColunas}
                    className="px-4 py-12 text-gray-600"
                  >

                    {!USAR_MOCK &&
                      transacoesReais.length === 0

                        ? "Nenhuma transação registrada."

                        : "Nenhuma transação encontrada para os filtros selecionados."}

                  </td>

                </tr>

              )}

            </tbody>

          </table>

        </div>

        {/* ========================================
            PAGINAÇÃO
            ======================================== */}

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
                  !dadosCarregados ||
                  linhas.length === 0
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

              filtroIndisponivel ? (

                "Filtros indisponíveis"

              ) : (

                <>

                  {linhas.length === 0
                    ? 0
                    : inicio + 1}

                  {" - "}

                  {Math.min(
                    inicio + ITENS_POR_PAGINA,
                    linhas.length
                  )}

                  {" de "}

                  {linhas.length}

                  {" transações"}

                </>

              )

            ) : erroApi ? (

              "Consulta indisponível"

            ) : (

              "Carregando..."

            )}

          </p>

        </div>

        {/* ========================================
            BOTÃO VOLTAR
            ======================================== */}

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
// RECUPERAR PARÂMETROS ENVIADOS PELO DASHBOARD
//
// A propriedade key reinicia os filtros quando os
// parâmetros são alterados.
//
// Evita setState diretamente dentro de useEffect.
// ======================================================

function TransacoesComParametros() {
  const parametros = useSearchParams();

  const dataReferencia = useSyncExternalStore(
    inscreverNavegador,
    obterDataHoje,
    obterSnapshotServidor
  );

  const dataURL =
    parametros.get("data");

  const tipoURL =
    parametros.get("tipo");

  const periodoURL =
    parametros.get("periodo");

  const statusURL =
    parametros.get("status");

  const dataInicial =
    dataURL === "hoje"
      ? dataReferencia
      : dataURL && dataValida(dataURL)
        ? dataURL
        : "";

  const mesInicial =
    periodoURL === "mes-atual"
      ? dataReferencia.slice(0, 7)
      : "";

  const filtrosIniciais: FiltrosConsulta = {
    data: dataInicial,
    tipo: obterTipoInicial(tipoURL),
    mes: mesInicial,
    status: obterStatusInicial(statusURL),
  };

  return (
    <ConsultaTransacoes
      key={`${dataReferencia}-${parametros.toString()}`}
      filtrosIniciais={filtrosIniciais}
      dataReferencia={dataReferencia}
    />
  );
}

// ======================================================
// Suspense necessário para exportação estática
// da página que utiliza useSearchParams.
// ======================================================

export default function TransacoesPage() {
  return (
    <Suspense fallback={null}>
      <TransacoesComParametros />
    </Suspense>
  );
}

// ======================================================
// FIM - CONSULTA DE TRANSAÇÕES DO MS2 ESTOQUE
// ======================================================
