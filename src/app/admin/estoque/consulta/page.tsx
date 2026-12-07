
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
  consultarEstoqueApi,
  filtrarEstoqueAtualApi,
  STATUS_ESTOQUE,
  type EstoqueApi,
} from "@/services/estoqueService";

// ======================================================
// Base compartilhada de bolsas simuladas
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
// Base compartilhada de transações simuladas
// ======================================================

import {
  obterEstoqueAtualizado,
  EVENTO_TRANSACOES_ALTERADAS,
} from "@/data/estoque/transacoes";

// ======================================================
// CONFIGURAÇÃO DA PAGINAÇÃO
// ======================================================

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

// ======================================================
// FORMATO UTILIZADO NA TABELA
//
// Não substitui o contrato original da API.
// ======================================================

type LinhaEstoque = {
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
// ÍCONE DE PESQUISA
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
// CORES DOS STATUS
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
// Converte a data retornada pelo servidor
// para o horário do Rio de Janeiro.
// ======================================================

function formatarDataApi(valor: string): string {
  const data = new Date(valor);

  if (!Number.isFinite(data.getTime())) {
    return "Não informado";
  }

  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "America/Sao_Paulo",
  }).format(data);
}

// ======================================================
// NORMALIZAR TEXTO PARA PESQUISA
// ======================================================

function normalizarPesquisa(valor: string): string {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

// ======================================================
// CONVERTER BOLSA SIMULADA EM LINHA DA TABELA
//
// No modo mock, utiliza o código simulado da bolsa
// para acessar a página de detalhes.
// ======================================================

function converterBolsaMock(
  bolsa: Bolsa
): LinhaEstoque {
  return {
    idRegistro: bolsa.id,

    idBolsa: bolsa.id,

    tipoSanguineo: bolsa.tipo,

    entrada: formatarData(bolsa.entrada),

    validade: formatarData(bolsa.validade),

    status: bolsa.status,

    volume: String(bolsa.volume),

    cor: corStatus(bolsa.status),

    href: `/admin/estoque/consulta/detalhe?id=${encodeURIComponent(
      bolsa.id
    )}`,
  };
}

// ======================================================
// CONVERTER REGISTRO REAL EM LINHA DA TABELA
//
// estoque_id:
// Identificador do registro do estoque.
//
// bolsa_id:
// Identificador da bolsa.
//
// O link de detalhes utiliza estoque_id.
//
// Informações que ainda não estão disponíveis
// são apresentadas como Não informado.
//
// Nenhuma informação simulada substitui os dados
// retornados pelo servidor.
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
    idRegistro: String(registro.estoque_id),

    idBolsa: String(registro.bolsa_id),

    tipoSanguineo: "Não informado",

    entrada: formatarDataApi(
      registro.estoque_data_entrada
    ),

    validade: "Não informada",

    status,

    volume: "Não informado",

    cor: corStatus(status),

    href: `/admin/estoque/consulta/detalhe?id=${encodeURIComponent(
      String(registro.estoque_id)
    )}`,
  };
}

// ======================================================
// PESQUISAR REGISTROS REAIS
//
// Pesquisa por:
// - ID da bolsa.
// - ID do estoque.
// - Data de entrada.
// - Status.
//
// IDs e status utilizam comparação exata.
//
// Evita confundir Disponível com Indisponível.
// ======================================================

function pesquisarEstoqueApi(
  registros: readonly EstoqueApi[],
  busca: string
): EstoqueApi[] {
  const termo = normalizarPesquisa(busca);

  if (!termo) {
    return [...registros];
  }

  const pesquisaNumerica =
    /^\d+$/.test(termo);

  return registros.filter((registro) => {
    const status =
      registro.estoque_status ===
      STATUS_ESTOQUE.DISPONIVEL
        ? "disponivel"
        : "indisponivel";

    // PESQUISA POR IDENTIFICADOR

    if (pesquisaNumerica) {
      return (
        String(registro.bolsa_id) === termo ||
        String(registro.estoque_id) === termo
      );
    }

    // PESQUISA EXATA POR STATUS

    if (
      termo === "disponivel" ||
      termo === "indisponivel"
    ) {
      return status === termo;
    }

    // PESQUISA POR DATA OU STATUS

    return (
      normalizarPesquisa(
        formatarDataApi(
          registro.estoque_data_entrada
        )
      ).includes(termo) ||

      normalizarPesquisa(
        registro.estoque_data_entrada
      ).includes(termo) ||

      status.includes(termo)
    );
  });
}

// ======================================================
// MS2 - ESTOQUE
// CONSULTA DE ESTOQUE
//
// MODO MOCK:
// Utiliza as bolsas simuladas e as movimentações
// realizadas durante a sessão do navegador.
//
// MODO REAL:
// Consulta automaticamente GET /estoque.
//
// A comunicação acontece de forma transparente.
//
// Não apresenta:
//
// - Faixa de identificação do modo.
// - Faixa de consulta bem-sucedida.
// - Informações técnicas sobre a API.
// - Botão Atualizar dados.
// - Faixa de autenticação.
//
// Quando não existir sessão válida no modo real,
// redireciona automaticamente para o login.
// ======================================================

function ConsultaEstoque() {

  // ====================================================
  // NAVEGAÇÃO
  // ====================================================

  const router = useRouter();

  const parametros = useSearchParams();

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
  // ESTADOS DA PÁGINA
  // ====================================================

  const [busca, setBusca] =
    useState("");

  const [paginaAtual, setPaginaAtual] =
    useState(1);

  const [estadoApi, setEstadoApi] =
    useState<EstadoConsultaApi>({
      status: "carregando",
    });

  // ====================================================
  // REDIRECIONAR AUTOMATICAMENTE PARA O LOGIN
  //
  // Utiliza o roteamento do Next.js, respeitando
  // o basePath configurado para produção.
  //
  // Local:
  // /admin/login
  //
  // Senac:
  // /hemovida/admin/login
  //
  // O modo mock permanece disponível para os
  // testes locais de desenvolvimento.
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
  // FILTRO DE VENCIMENTO RECEBIDO PELO DASHBOARD
  // ====================================================

  const filtroVencimentoSolicitado =
    parametros.get("status") === "a-vencer";

  const somenteAVencer =
    USAR_MOCK &&
    filtroVencimentoSolicitado;

  const filtroIndisponivel =
    !USAR_MOCK &&
    filtroVencimentoSolicitado;

  // ====================================================
  // MS2 - ESTOQUE
  // CONSULTAR AUTOMATICAMENTE O ESTOQUE REAL
  //
  // GET /estoque
  //
  // Utiliza a configuração existente no api.ts.
  //
  // O token JWT é incluído automaticamente
  // pelo serviço compartilhado.
  //
  // Não depende de botão de atualização.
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

    async function carregarEstoqueApi() {
      try {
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

        // SESSÃO EXPIRADA OU NÃO AUTORIZADA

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

        // ERRO DE CONSULTA
        //
        // Apresenta uma mensagem simples,
        // sem expor detalhes técnicos da API.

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
  // OBTER ESTOQUE ATUALIZADO SIMULADO
  //
  // Não acessa a base simulada no modo real.
  // ====================================================

  const obterSnapshotBolsas = useCallback(() => {
    if (!USAR_MOCK || !dataReferencia) {
      return "";
    }

    return JSON.stringify(
      obterEstoqueAtualizado(dataReferencia)
    );

  }, [dataReferencia]);

  // ====================================================
  // MONITORAR ALTERAÇÕES NO ESTOQUE SIMULADO
  // ====================================================

  const snapshotBolsas = useSyncExternalStore(
    inscreverTransacoes,
    obterSnapshotBolsas,
    obterSnapshotServidor
  );

  // ====================================================
  // CONVERTER SNAPSHOT EM REGISTROS DE BOLSAS
  // ====================================================

  const bolsas = useMemo<Bolsa[]>(() => {
    if (!snapshotBolsas) {
      return [];
    }

    return JSON.parse(
      snapshotBolsas
    ) as Bolsa[];

  }, [snapshotBolsas]);

  // ====================================================
  // VERIFICAR CARREGAMENTO DOS DADOS
  // ====================================================

  const dadosMockCarregados = Boolean(
    dataReferencia &&
    snapshotBolsas
  );

  const dadosCarregados = USAR_MOCK
    ? dadosMockCarregados
    : possuiSessao &&
      estadoApi.status === "sucesso";

  const erroApi =
    !USAR_MOCK &&
    estadoApi.status === "erro"
      ? estadoApi.mensagem
      : null;

  // ====================================================
  // FILTRAR BOLSAS SIMULADAS
  //
  // Preserva a pesquisa exata por tipo sanguíneo
  // e o filtro de vencimento.
  // ====================================================

  const bolsasFiltradas = useMemo(() => {
    if (!USAR_MOCK) {
      return [];
    }

    const bolsasParaConsulta =
      somenteAVencer
        ? consultarBolsasAVencer(bolsas)
        : bolsas;

    return pesquisarBolsas(
      bolsasParaConsulta,
      busca
    );

  }, [
    bolsas,
    busca,
    somenteAVencer,
  ]);

  // ====================================================
  // OBTER REGISTROS REAIS PRESENTES NO ESTOQUE
  //
  // Exclui os registros que possuem data de saída.
  //
  // Utiliza o mesmo critério do Dashboard.
  // ====================================================

  const estoqueReal = useMemo(() => {
    if (
      USAR_MOCK ||
      estadoApi.status !== "sucesso"
    ) {
      return [];
    }

    return filtrarEstoqueAtualApi(
      estadoApi.registros
    );

  }, [estadoApi]);

  // ====================================================
  // PESQUISAR REGISTROS REAIS
  // ====================================================

  const estoqueRealFiltrado = useMemo(() => {
    if (
      USAR_MOCK ||
      filtroIndisponivel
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
    filtroIndisponivel,
  ]);

  // ====================================================
  // CONVERTER REGISTROS PARA APRESENTAÇÃO
  //
  // A tabela utiliza exclusivamente os registros
  // correspondentes ao modo selecionado.
  // ====================================================

  const linhas = useMemo<LinhaEstoque[]>(() => {
    if (!dadosCarregados) {
      return [];
    }

    if (USAR_MOCK) {
      return bolsasFiltradas.map(
        converterBolsaMock
      );
    }

    return estoqueRealFiltrado.map(
      converterEstoqueApi
    );

  }, [
    dadosCarregados,
    bolsasFiltradas,
    estoqueRealFiltrado,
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
  // ATUALIZAR PESQUISA
  // ====================================================

  function atualizarBusca(valor: string) {
    setBusca(valor);
    setPaginaAtual(1);
  }

  // ====================================================
  // LIMPAR FILTRO DE VENCIMENTO
  //
  // Preserva o prefixo /hemovida quando publicado
  // no ambiente do Senac.
  // ====================================================

  function limparFiltroVencimento() {
    setPaginaAtual(1);

    const url = new URL(
      window.location.href
    );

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
  // PROTEGER A INTERFACE DURANTE A VERIFICAÇÃO
  // DA SESSÃO E O REDIRECIONAMENTO
  //
  // Não apresenta informações de autenticação
  // dentro da página de estoque.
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
  // INTERFACE DA CONSULTA
  // ====================================================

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
                ? "Buscar por tipo sanguíneo, código da bolsa, validade ou status"
                : "Buscar por ID da bolsa, ID do estoque, data de entrada ou status"
            }
            aria-label={
              USAR_MOCK
                ? "Buscar bolsas por tipo, código, validade ou status"
                : "Buscar registros por ID, data de entrada ou status"
            }
            value={busca}
            onChange={(evento) =>
              atualizarBusca(evento.target.value)
            }
            className="w-full px-4 py-3 text-preto outline-none placeholder:text-preto/50"
          />

          {/* BOTÃO DE PESQUISA */}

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

        {/* ========================================
            TÍTULO DA PÁGINA

            Sem botão de atualização.
            Sem faixas técnicas.
            ======================================== */}

        <h1 className="mb-8 text-2xl font-bold text-azul-1">
          Estoque de bolsas de Sangue
        </h1>

        {/* ========================================
            FILTRO DE VENCIMENTO - MODO MOCK
            ======================================== */}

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
                    Exibindo {linhas.length} bolsa(s)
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

        {/* ========================================
            FILTRO DE VENCIMENTO INDISPONÍVEL

            Mensagem funcional, sem informações
            técnicas sobre a comunicação.
            ======================================== */}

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
              onClick={limparFiltroVencimento}
            >
              Limpar filtro
            </Button>

          </div>

        )}

        {/* ========================================
            TABELA DE ESTOQUE
            ======================================== */}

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

            {/* ======================================
                REGISTROS DO ESTOQUE
                ====================================== */}

            <tbody>

              {linhasPagina.map((linha) => (

                <tr
                  key={linha.idRegistro}
                  className="h-[66px] border-b border-gray-100 text-preto hover:bg-gray-50"
                >

                  {/* ID DA BOLSA */}

                  <td className="px-3 font-semibold">
                    {linha.idBolsa}
                  </td>

                  {/* TIPO SANGUÍNEO */}

                  <td className="px-3 font-semibold">
                    {linha.tipoSanguineo}
                  </td>

                  {/* DATA DE ENTRADA */}

                  <td className="px-3">
                    {linha.entrada}
                  </td>

                  {/* DATA DE VALIDADE */}

                  <td className="px-3">
                    {linha.validade}
                  </td>

                  {/* STATUS */}

                  <td className="px-3">

                    <span
                      className={`inline-block min-w-28 rounded-full px-3 py-2 font-medium text-azul-1 ${linha.cor}`}
                    >
                      {linha.status}
                    </span>

                  </td>

                  {/* VOLUME */}

                  <td className="px-3">
                    {linha.volume}
                  </td>

                  {/* ==================================
                      ACESSO AOS DETALHES DA BOLSA

                      MODO MOCK:
                      Utiliza o código simulado.

                      MODO REAL:
                      Utiliza o estoque_id.
                      ================================== */}

                  <td className="px-3">

                    <Link
                      href={linha.href}
                      aria-label={
                        USAR_MOCK
                          ? `Detalhes da bolsa ${linha.idBolsa}`
                          : `Detalhes da bolsa ${linha.idBolsa}, registro de estoque ${linha.idRegistro}`
                      }
                      title={`Consultar bolsa ${linha.idBolsa}`}
                      className="inline-flex rounded p-2 text-azul-1 hover:bg-azul-3/30"
                    >
                      <Lupa tamanho={23} />
                    </Link>

                  </td>

                </tr>

              ))}

              {/* ==================================
                  ERRO NA CONSULTA

                  Mensagem apresentada somente
                  dentro da tabela.
                  ================================== */}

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

              {/* ==================================
                  CARREGAMENTO DO ESTOQUE
                  ================================== */}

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

              {/* ==================================
                  FILTRO INDISPONÍVEL
                  ================================== */}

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

              {/* ==================================
                  NENHUM REGISTRO ENCONTRADO

                  Não apresenta mensagens sobre
                  a comunicação com a API.
                  ================================== */}

              {dadosCarregados &&
                !filtroIndisponivel &&
                linhasPagina.length === 0 && (

                <tr>

                  <td
                    colSpan={7}
                    className="px-4 py-12 text-gray-600"
                  >

                    {!USAR_MOCK &&
                      estoqueReal.length === 0

                        ? "Nenhuma bolsa encontrada no estoque."

                        : "Nenhuma bolsa encontrada para os filtros selecionados."}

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
              {
                length: totalPaginas,
              },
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

          {/* ======================================
              CONTADOR DE REGISTROS
              ====================================== */}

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
                    inicio + ITENS_POR_PAGINA,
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

        {/* ========================================
            BOTÃO VOLTAR AO DASHBOARD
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
