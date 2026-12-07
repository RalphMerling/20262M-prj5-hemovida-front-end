
"use client";

import Link from "next/link";

import {
  useRouter,
  useSearchParams,
} from "next/navigation";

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
  filtrarEstoqueAtualApi,
  STATUS_ESTOQUE,
  type EstoqueApi,
} from "@/services/estoqueService";

// ======================================================
// BASE COMPARTILHADA DE BOLSAS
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
// BASE COMPARTILHADA DE TRANSAÇÕES
// ======================================================

import {
  obterEstoqueAtualizado,
  EVENTO_TRANSACOES_ALTERADAS,
} from "@/data/estoque/transacoes";

// ======================================================
// BASE COMPLEMENTAR DO MS2
// ======================================================

import {
  USAR_DADOS_DEMONSTRACAO_MS2,
  obterBolsasDemonstracao,
} from "@/data/estoque/demonstracao";

// ======================================================
// CONFIGURAÇÃO INTERNA
//
// Mantém a configuração global da API.
//
// Os identificadores de cada conjunto de dados
// permanecem separados.
//
// Nenhum registro complementar é enviado à API.
//
// O funcionamento dos demais microsserviços
// permanece inalterado.
// ======================================================

const USAR_DEMONSTRACAO =
  !USAR_MOCK &&
  USAR_DADOS_DEMONSTRACAO_MS2;

const POSSUI_BASE_COMPLEMENTAR =
  USAR_MOCK ||
  USAR_DEMONSTRACAO;

const ITENS_POR_PAGINA = 8;

// ======================================================
// TIPOS UTILIZADOS NA CONSULTA
// ======================================================

type EstadoConsultaApi =
  | {
      status: "carregando";
    }
  | {
      status: "sucesso";
      registros: EstoqueApi[];
    }
  | {
      status: "erro";
      mensagem: string;
    };

type OrigemRegistro =
  | "mock"
  | "demonstracao"
  | "api";

type LinhaEstoque = {
  origem: OrigemRegistro;
  idRegistro: string;
  idBolsa: string;
  tipoSanguineo: string;
  entrada: string;
  validade: string;
  status: string;
  volume: string;
  cor: string;
  href: string;
};

// ======================================================
// IDENTIFICAÇÃO DO NAVEGADOR
//
// Evita acessar o sessionStorage durante a
// exportação estática das páginas do Next.js.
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
// ÍCONE DE PESQUISA
//
// Preserva o ícone original da interface.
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

      <circle
        cx="11"
        cy="11"
        r="7"
      />

      <path d="m16 16 5 5" />

    </svg>
  );
}

// ======================================================
// CORES DOS STATUS
//
// Preserva o Design System do projeto.
// ======================================================

function corStatus(
  status: StatusBolsa | "Indisponível"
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

    case "Indisponível":
      return "bg-gray-200";
  }
}

// ======================================================
// FORMATAR DATA RECEBIDA DA API
//
// Utiliza o fuso horário de São Paulo.
// ======================================================

function formatarDataApi(
  valor: string
): string {
  const data =
    new Date(valor);

  if (
    !Number.isFinite(
      data.getTime()
    )
  ) {
    return "Não informado";
  }

  return new Intl.DateTimeFormat(
    "pt-BR",
    {
      day: "2-digit",

      month: "2-digit",

      year: "numeric",

      timeZone: "America/Sao_Paulo",
    }
  ).format(data);
}

// ======================================================
// NORMALIZAR TEXTO PARA PESQUISA
//
// Permite pesquisa independentemente de
// letras maiúsculas e acentuação.
// ======================================================

function normalizarPesquisa(
  valor: string
): string {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

// ======================================================
// CONVERTER BOLSA LOCAL EM LINHA DA TABELA
//
// Preserva os dados da base compartilhada.
//
// O parâmetro interno da URL permite que a página
// de detalhes utilize a fonte correta.
//
// Nenhuma operação real é autorizada por esse
// parâmetro.
// ======================================================

function converterBolsaLocal(
  bolsa: Bolsa,
  origem: "mock" | "demonstracao"
): LinhaEstoque {
  const idCodificado =
    encodeURIComponent(
      bolsa.id
    );

  const href =
    origem === "demonstracao"

      ? `/admin/estoque/consulta/detalhe?id=${idCodificado}&origem=demonstracao`

      : `/admin/estoque/consulta/detalhe?id=${idCodificado}`;

  return {
    origem,

    idRegistro:
      bolsa.id,

    idBolsa:
      bolsa.id,

    tipoSanguineo:
      bolsa.tipo,

    entrada:
      formatarData(
        bolsa.entrada
      ),

    validade:
      formatarData(
        bolsa.validade
      ),

    status:
      bolsa.status,

    volume:
      String(
        bolsa.volume
      ),

    cor:
      corStatus(
        bolsa.status
      ),

    href,
  };
}

// ======================================================
// CONVERTER REGISTRO DA API
//
// estoque_id:
// Identificador utilizado nas operações do MS2.
//
// bolsa_id:
// Identificador da bolsa.
//
// Informações clínicas não fornecidas pela API
// permanecem sem preenchimento.
//
// Não são atribuídos dados fictícios aos registros
// efetivamente cadastrados no banco.
// ======================================================

function converterEstoqueApi(
  registro: EstoqueApi
): LinhaEstoque {
  const status =
    registro.estoque_status ===
    STATUS_ESTOQUE.DISPONIVEL

      ? "Disponível"

      : "Indisponível";

  return {
    origem:
      "api",

    idRegistro:
      String(
        registro.estoque_id
      ),

    idBolsa:
      String(
        registro.bolsa_id
      ),

    tipoSanguineo:
      "Não informado",

    entrada:
      formatarDataApi(
        registro.estoque_data_entrada
      ),

    validade:
      "Não informada",

    status,

    volume:
      "Não informado",

    cor:
      corStatus(
        status
      ),

    href:
      `/admin/estoque/consulta/detalhe?id=${encodeURIComponent(
        String(
          registro.estoque_id
        )
      )}`,
  };
}

// ======================================================
// PESQUISAR BOLSAS LOCAIS
//
// Permite pesquisar por:
//
// - ID da bolsa;
// - Tipo sanguíneo;
// - Data de entrada;
// - Data de validade;
// - Status.
//
// Mantém a pesquisa exata para tipos sanguíneos
// e status conhecidos.
// ======================================================

function pesquisarBolsasLocais(
  bolsas: readonly Bolsa[],
  busca: string
): Bolsa[] {
  const termo =
    normalizarPesquisa(
      busca
    );

  if (!termo) {
    return [...bolsas];
  }

  // ====================================================
  // PESQUISA EXATA POR TIPO SANGUÍNEO
  // ====================================================

  if (
    /^(ab|a|b|o)[+-]$/.test(
      termo
    )
  ) {
    return bolsas.filter(
      (bolsa) =>
        normalizarPesquisa(
          bolsa.tipo
        ) === termo
    );
  }

  // ====================================================
  // PESQUISA EXATA POR STATUS
  // ====================================================

  const statusConhecidos = [
    "disponivel",
    "a vencer",
    "em uso",
    "vencida",
    "indisponivel",
  ];

  if (
    statusConhecidos.includes(
      termo
    )
  ) {
    return bolsas.filter(
      (bolsa) =>
        normalizarPesquisa(
          bolsa.status
        ) === termo
    );
  }

  // ====================================================
  // PESQUISA ORIGINAL DA BASE COMPARTILHADA
  // ====================================================

  const encontrados =
    new Set(
      pesquisarBolsas(
        bolsas,

        busca
      ).map(
        (bolsa) =>
          bolsa.id
      )
    );

  // ====================================================
  // PESQUISA COMPLEMENTAR PELA DATA DE ENTRADA
  // ====================================================

  return bolsas.filter(
    (bolsa) =>
      encontrados.has(
        bolsa.id
      ) ||

      bolsa.entrada.includes(
        termo
      ) ||

      formatarData(
        bolsa.entrada
      ).includes(
        termo
      )
  );
}

// ======================================================
// PESQUISAR REGISTROS DA API
//
// Permite pesquisar por:
//
// - ID da bolsa;
// - ID do estoque;
// - Data de entrada;
// - Status.
//
// Evita confundir Disponível com Indisponível.
// ======================================================

function pesquisarEstoqueApi(
  registros: readonly EstoqueApi[],
  busca: string
): EstoqueApi[] {
  const termo =
    normalizarPesquisa(
      busca
    );

  if (!termo) {
    return [...registros];
  }

  const pesquisaNumerica =
    /^\d+$/.test(
      termo
    );

  return registros.filter(
    (registro) => {
      const status =
        registro.estoque_status ===
        STATUS_ESTOQUE.DISPONIVEL

          ? "disponivel"

          : "indisponivel";

      // ================================================
      // IDENTIFICADORES
      // ================================================

      if (pesquisaNumerica) {
        return (
          String(
            registro.bolsa_id
          ) === termo ||

          String(
            registro.estoque_id
          ) === termo
        );
      }

      // ================================================
      // STATUS EXATO
      // ================================================

      if (
        termo === "disponivel" ||

        termo === "indisponivel"
      ) {
        return status === termo;
      }

      // ================================================
      // DATA DE ENTRADA E STATUS
      // ================================================

      return (
        normalizarPesquisa(
          formatarDataApi(
            registro.estoque_data_entrada
          )
        ).includes(
          termo
        ) ||

        normalizarPesquisa(
          registro.estoque_data_entrada
        ).includes(
          termo
        ) ||

        status.includes(
          termo
        )
      );
    }
  );
}

// ======================================================
// CABEÇALHO DA TABELA DE ESTOQUE
//
// Preserva as sete colunas do layout original.
// ======================================================

function CabecalhoTabela() {
  return (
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
  );
}

// ======================================================
// MS2 - CONSULTA DE ESTOQUE
//
// Preserva:
// - Sidebar compartilhada;
// - Autenticação JWT;
// - Consulta automática da API;
// - Pesquisa;
// - Filtro de vencimento;
// - Paginação;
// - Consulta dos detalhes das bolsas;
// - Botão Voltar.
//
// As fontes de dados são controladas internamente.
// ======================================================

function ConsultaEstoque() {

  // ====================================================
  // NAVEGAÇÃO
  // ====================================================

  const router =
    useRouter();

  const parametros =
    useSearchParams();

  // ====================================================
  // RECUPERAR USUÁRIO AUTENTICADO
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
  // DADOS DA SIDEBAR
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
  // ESTADOS DA PÁGINA
  // ====================================================

  const [
    busca,
    setBusca,
  ] = useState("");

  const [
    paginaAtual,
    setPaginaAtual,
  ] = useState(1);

  const [
    estadoApi,
    setEstadoApi,
  ] = useState<EstadoConsultaApi>({
    status: "carregando",
  });

  // ====================================================
  // PROTEGER ACESSO NO AMBIENTE SENAC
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
  // Não utiliza a data em que o build foi executado.
  // ====================================================

  const dataReferencia =
    useSyncExternalStore(
      inscreverNavegador,

      obterDataHoje,

      obterSnapshotServidor
    );

  // ====================================================
  // FILTRO RECEBIDO PELO DASHBOARD
  //
  // URL:
  // /admin/estoque/consulta?status=a-vencer
  // ====================================================

  const filtroVencimentoSolicitado =
    parametros.get("status") ===
    "a-vencer";

  const somenteAVencer =
    POSSUI_BASE_COMPLEMENTAR &&

    filtroVencimentoSolicitado;

  const filtroIndisponivel =
    !POSSUI_BASE_COMPLEMENTAR &&

    filtroVencimentoSolicitado;

  // ====================================================
  // CONSULTAR ESTOQUE PELA API
  //
  // GET /estoque
  //
  // A comunicação permanece ativa no Senac.
  //
  // Utiliza a autenticação JWT configurada no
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

    async function carregarEstoqueApi() {
      try {

        // ==============================================
        // EXECUTAR CONSULTA REAL
        // ==============================================

        const registros =
          await consultarEstoqueApi();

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
            "Não foi possível carregar os registros do estoque. Atualize a página para tentar novamente.",
        });
      }
    }

    void carregarEstoqueApi();

    return () => {
      consultaAtiva = false;
    };

  }, [
    noNavegador,
    possuiSessao,
    router,
  ]);

  // ====================================================
  // OBTER ESTOQUE MOCK LOCAL
  //
  // Preserva o comportamento original no localhost.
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
  // MONITORAR ALTERAÇÕES DO ESTOQUE LOCAL
  // ====================================================

  const snapshotBolsas =
    useSyncExternalStore(
      inscreverTransacoes,

      obterSnapshotBolsas,

      obterSnapshotServidor
    );

  // ====================================================
  // CONVERTER SNAPSHOT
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
  // OBTER BASE COMPLEMENTAR CENTRALIZADA
  //
  // Utiliza a mesma base compartilhada com
  // o Dashboard e os relatórios.
  //
  // As quantidades são calculadas pela camada
  // de dados e não fixadas nesta página.
  // ====================================================

  const bolsasDemonstracao =
    useMemo<Bolsa[]>(() => {
      if (
        !USAR_DEMONSTRACAO ||

        !dataReferencia ||

        !possuiSessao
      ) {
        return [];
      }

      return obterBolsasDemonstracao(
        dataReferencia
      );

    }, [
      dataReferencia,
      possuiSessao,
    ]);

  // ====================================================
  // SELECIONAR BASE LOCAL
  //
  // Mantém referências estáveis para os hooks.
  // ====================================================

  const bolsas =
    useMemo<Bolsa[]>(
      () =>
        USAR_MOCK

          ? bolsasMock

          : bolsasDemonstracao,

      [
        bolsasMock,
        bolsasDemonstracao,
      ]
    );

  // ====================================================
  // VERIFICAR CARREGAMENTO DO MOCK LOCAL
  // ====================================================

  const dadosMockCarregados =
    Boolean(
      dataReferencia &&

      snapshotBolsas
    );

  // ====================================================
  // VERIFICAR CARREGAMENTO GERAL
  //
  // Não utiliza dados complementares como
  // alternativa para falhas da API.
  // ====================================================

  const dadosCarregados =
    USAR_MOCK

      ? dadosMockCarregados

      : possuiSessao &&

        estadoApi.status === "sucesso" &&

        (
          !USAR_DEMONSTRACAO ||

          Boolean(
            dataReferencia
          )
        );

  // ====================================================
  // IDENTIFICAR ERRO NA API
  // ====================================================

  const erroApi =
    !USAR_MOCK &&

    estadoApi.status === "erro"

      ? estadoApi.mensagem

      : null;

  // ====================================================
  // FILTRAR BOLSAS DA BASE LOCAL
  //
  // Aplica o filtro de vencimento recebido
  // pelo Dashboard e a pesquisa do usuário.
  // ====================================================

  const bolsasFiltradas =
    useMemo(() => {
      if (
        !POSSUI_BASE_COMPLEMENTAR
      ) {
        return [];
      }

      const bolsasParaConsulta =
        somenteAVencer

          ? consultarBolsasAVencer(
              bolsas
            )

          : bolsas;

      return pesquisarBolsasLocais(
        bolsasParaConsulta,

        busca
      );

    }, [
      bolsas,
      busca,
      somenteAVencer,
    ]);

  // ====================================================
  // OBTER REGISTROS ATUAIS DO ESTOQUE
  //
  // Utiliza o mesmo critério do Dashboard.
  //
  // Registros com data de saída não são incluídos
  // na consulta do estoque atual.
  // ====================================================

  const estoqueReal =
    useMemo<EstoqueApi[]>(() => {
      if (
        USAR_MOCK ||

        !possuiSessao ||

        estadoApi.status !== "sucesso"
      ) {
        return [];
      }

      return filtrarEstoqueAtualApi(
        estadoApi.registros
      );

    }, [
      estadoApi,
      possuiSessao,
    ]);

  // ====================================================
  // FILTRAR REGISTROS DA API
  //
  // O contrato atual não disponibiliza informações
  // sobre a validade das bolsas.
  //
  // Por isso, esses registros não são incluídos
  // no filtro de vencimento.
  // ====================================================

  const estoqueRealFiltrado =
    useMemo(() => {
      if (
        USAR_MOCK ||

        filtroVencimentoSolicitado
      ) {
        return [];
      }

      return pesquisarEstoqueApi(
        estoqueReal,

        busca
      );

    }, [
      estoqueReal,
      busca,
      filtroVencimentoSolicitado,
    ]);

  // ====================================================
  // COMBINAR LINHAS PARA APRESENTAÇÃO
  //
  // LOCALHOST:
  // Utiliza exclusivamente a base mock local.
  //
  // SENAC:
  // Apresenta primeiro os registros cadastrados
  // pela API e depois a base complementar.
  //
  // Os identificadores e links permanecem
  // separados internamente.
  // ====================================================

  const linhas =
    useMemo<LinhaEstoque[]>(() => {
      if (
        !dadosCarregados
      ) {
        return [];
      }

      // ================================================
      // LOCALHOST
      // ================================================

      if (USAR_MOCK) {
        return bolsasFiltradas.map(
          (bolsa) =>
            converterBolsaLocal(
              bolsa,

              "mock"
            )
        );
      }

      // ================================================
      // REGISTROS CADASTRADOS
      // ================================================

      const linhasReais =
        estoqueRealFiltrado.map(
          converterEstoqueApi
        );

      // ================================================
      // BASE COMPLEMENTAR
      // ================================================

      const linhasComplementares =
        USAR_DEMONSTRACAO

          ? bolsasFiltradas.map(
              (bolsa) =>
                converterBolsaLocal(
                  bolsa,

                  "demonstracao"
                )
            )

          : [];

      // ================================================
      // RESULTADO DA CONSULTA
      // ================================================

      return [
        ...linhasReais,

        ...linhasComplementares,
      ];

    }, [
      dadosCarregados,
      bolsasFiltradas,
      estoqueRealFiltrado,
    ]);

  // ====================================================
  // CALCULAR PAGINAÇÃO
  //
  // Mantém oito registros por página.
  // ====================================================

  const totalPaginas =
    Math.max(
      1,

      Math.ceil(
        linhas.length /
        ITENS_POR_PAGINA
      )
    );

  const paginaExibida =
    Math.min(
      paginaAtual,

      totalPaginas
    );

  const inicio =
    (
      paginaExibida - 1
    ) * ITENS_POR_PAGINA;

  const linhasPagina =
    linhas.slice(
      inicio,

      inicio +
      ITENS_POR_PAGINA
    );

  // ====================================================
  // ATUALIZAR PESQUISA
  //
  // Retorna automaticamente à primeira página.
  // ====================================================

  function atualizarBusca(
    valor: string
  ) {
    setBusca(
      valor
    );

    setPaginaAtual(1);
  }

  // ====================================================
  // LIMPAR FILTRO DE VENCIMENTO
  //
  // Preserva o basePath do ambiente Senac.
  //
  // Mantém os demais parâmetros da URL.
  // ====================================================

  function limparFiltroVencimento() {
    setPaginaAtual(1);

    const url =
      new URL(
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

  // ====================================================
  // PROTEGER INTERFACE DURANTE A VERIFICAÇÃO
  // DA SESSÃO E O REDIRECIONAMENTO
  //
  // Todos os hooks são executados antes
  // deste retorno condicional.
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

            placeholder={
              POSSUI_BASE_COMPLEMENTAR

                ? "Buscar por tipo sanguíneo, código da bolsa, entrada, validade ou status"

                : "Buscar por ID da bolsa, ID do estoque, data de entrada ou status"
            }

            aria-label={
              POSSUI_BASE_COMPLEMENTAR

                ? "Buscar bolsas por tipo, código, entrada, validade ou status"

                : "Buscar registros por ID, data de entrada ou status"
            }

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

        {/* ============================================
            TÍTULO ORIGINAL DA PÁGINA
            ============================================ */}

        <h1 className="mb-8 text-2xl font-bold text-azul-1">

          Estoque de bolsas de Sangue

        </h1>

        {/* ============================================
            FILTRO DE VENCIMENTO
            ============================================ */}

        {somenteAVencer && (

          <div className="mb-6 flex items-center justify-between gap-4 rounded-md border border-[#E8D09E] bg-[#FFF0D4] px-5 py-3">

            <div className="flex items-center gap-3">

              <span className="rounded-full bg-[#F4D18B] px-3 py-1 text-sm font-semibold text-azul-1">

                A vencer

              </span>

              <div>

                <p
                  className="text-sm font-medium text-azul-1"

                  role="status"
                >

                  {dadosCarregados ? (

                    <>

                      Exibindo {linhas.length} bolsa(s)
                      com vencimento em até{" "}

                      {DIAS_ALERTA_VENCIMENTO}

                      {" dias."}

                    </>

                  ) : erroApi ? (

                    "Não foi possível carregar as bolsas."

                  ) : (

                    "Carregando bolsas em alerta de vencimento..."

                  )}

                </p>

                {!USAR_MOCK && (

                  <p className="mt-1 text-xs text-gray-600">

                    Registros sem data de validade informada
                    não são incluídos neste filtro.

                  </p>

                )}

              </div>

            </div>

            <Button
              type="button"

              variante="voltar"

              tamanho="sm"

              onClick={
                limparFiltroVencimento
              }
            >

              Limpar filtro

            </Button>

          </div>

        )}

        {/* ============================================
            FILTRO INDISPONÍVEL
            ============================================ */}

        {filtroIndisponivel && (

          <div className="mb-6 flex items-center justify-between gap-4 rounded-md border border-[#E8D09E] bg-[#FFF0D4] px-5 py-3">

            <p className="text-sm font-medium text-azul-1">

              O filtro de vencimento está
              temporariamente indisponível.

            </p>

            <Button
              type="button"

              variante="voltar"

              tamanho="sm"

              onClick={
                limparFiltroVencimento
              }
            >

              Limpar filtro

            </Button>

          </div>

        )}

        {/* ============================================
            TABELA DE ESTOQUE
            ============================================ */}

        <div className="overflow-x-auto bg-card">

          <table className="w-full border-collapse text-center text-sm">

            {/* ========================================
                CABEÇALHO
                ======================================== */}

            <CabecalhoTabela />

            {/* ========================================
                REGISTROS
                ======================================== */}

            <tbody>

              {linhasPagina.map(
                (linha) => (

                  <tr
                    key={
                      `${linha.origem}:${linha.idRegistro}`
                    }

                    className="h-[66px] border-b border-gray-100 text-preto hover:bg-gray-50"
                  >

                    {/* ==================================
                        ID DA BOLSA
                        ================================== */}

                    <td className="px-3 font-semibold">

                      {linha.idBolsa}

                    </td>

                    {/* ==================================
                        TIPO SANGUÍNEO
                        ================================== */}

                    <td className="px-3 font-semibold">

                      {linha.tipoSanguineo}

                    </td>

                    {/* ==================================
                        DATA DE ENTRADA
                        ================================== */}

                    <td className="px-3">

                      {linha.entrada}

                    </td>

                    {/* ==================================
                        DATA DE VALIDADE
                        ================================== */}

                    <td className="px-3">

                      {linha.validade}

                    </td>

                    {/* ==================================
                        STATUS
                        ================================== */}

                    <td className="px-3">

                      <span
                        className={`inline-block min-w-28 rounded-full px-3 py-2 font-medium text-azul-1 ${linha.cor}`}
                      >

                        {linha.status}

                      </span>

                    </td>

                    {/* ==================================
                        VOLUME
                        ================================== */}

                    <td className="px-3">

                      {linha.volume}

                    </td>

                    {/* ==================================
                        DETALHES DO ITEM
                        ================================== */}

                    <td className="px-3">

                      <Link
                        href={linha.href}

                        aria-label={
                          `Detalhes da bolsa ${linha.idBolsa}`
                        }

                        title={
                          `Consultar bolsa ${linha.idBolsa}`
                        }

                        className="inline-flex rounded p-2 text-azul-1 hover:bg-azul-3/30"
                      >

                        <Lupa
                          tamanho={23}
                        />

                      </Link>

                    </td>

                  </tr>

                )
              )}

              {/* ======================================
                  ERRO NA CONSULTA
                  ====================================== */}

              {erroApi && (

                <tr>

                  <td
                    colSpan={7}

                    className="px-4 py-12 text-gray-600"

                    role="alert"
                  >

                    {erroApi}

                  </td>

                </tr>

              )}

              {/* ======================================
                  CARREGAMENTO
                  ====================================== */}

              {!dadosCarregados &&

                !erroApi && (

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

              {/* ======================================
                  FILTRO INDISPONÍVEL
                  ====================================== */}

              {dadosCarregados &&

                filtroIndisponivel && (

                  <tr>

                    <td
                      colSpan={7}

                      className="px-4 py-12 text-gray-600"
                    >

                      Limpe o filtro de vencimento
                      para consultar o estoque.

                    </td>

                  </tr>

                )}

              {/* ======================================
                  NENHUM REGISTRO ENCONTRADO
                  ====================================== */}

              {dadosCarregados &&

                !filtroIndisponivel &&

                linhasPagina.length === 0 && (

                  <tr>

                    <td
                      colSpan={7}

                      className="px-4 py-12 text-gray-600"
                    >

                      {!busca &&

                        !somenteAVencer

                          ? "Nenhuma bolsa encontrada no estoque."

                          : "Nenhuma bolsa encontrada para os filtros selecionados."}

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

            {/* ========================================
                PÁGINA ANTERIOR
                ======================================== */}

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

            {/* ========================================
                NÚMEROS DAS PÁGINAS
                ======================================== */}

            {Array.from(
              {
                length:
                  totalPaginas,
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
                    !dadosCarregados ||

                    linhas.length === 0
                  }

                  aria-label={
                    `Página ${pagina}`
                  }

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

            {/* ========================================
                PRÓXIMA PÁGINA
                ======================================== */}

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

                paginaExibida ===
                  totalPaginas
              }

              aria-label="Próxima página"

              className="min-w-8 !px-2 !py-1 text-base"
            >

              ›

            </Button>

          </div>

          {/* ==========================================
              CONTADOR TOTAL DE REGISTROS
              ========================================== */}

          <p
            className="text-sm font-semibold text-preto"

            aria-live="polite"
          >

            {dadosCarregados ? (

              filtroIndisponivel ? (

                "Filtro indisponível"

              ) : (

                <>

                  {linhas.length === 0

                    ? 0

                    : inicio + 1}

                  {" - "}

                  {Math.min(
                    inicio +
                    ITENS_POR_PAGINA,

                    linhas.length
                  )}

                  {" de "}

                  {linhas.length}

                  {" itens"}

                </>

              )

            ) : erroApi ? (

              "Consulta indisponível"

            ) : (

              "Carregando..."

            )}

          </p>

        </div>

        {/* ============================================
            BOTÃO VOLTAR AO DASHBOARD
            ============================================ */}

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

        {/* ============================================
            IDENTIFICAÇÃO GERAL DO AMBIENTE
            ============================================ */}

        {USAR_DEMONSTRACAO && (

          <footer className="mt-10 text-xs text-gray-600">

            Ambiente acadêmico — listagem com dados de exemplo
            e cadastrados. Não destinado ao uso clínico.

          </footer>

        )}

      </main>

    </div>
  );
}

// ======================================================
// SUSPENSE NECESSÁRIO PARA EXPORTAÇÃO ESTÁTICA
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
