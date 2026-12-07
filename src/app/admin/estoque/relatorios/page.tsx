
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

import {
  useCallback,
  useEffect,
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
  calcularResumoEstoqueApi,
  filtrarEstoqueAtualApi,
  STATUS_ESTOQUE,
  type EstoqueApi,
} from "@/services/estoqueService";

// ======================================================
// Base compartilhada de bolsas simuladas
// ======================================================

import {
  obterDataHoje,
  converterDataParaUTC,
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
  EVENTO_TRANSACOES_ALTERADAS,
} from "@/data/estoque/transacoes";

// ======================================================
// TIPOS DE DADOS
// ======================================================

type Filtros = {
  periodo: string;
  tipo: string;
  status: string;
};

type EstadoRelatorioApi =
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

type SegmentoGrafico = {
  nome: string;
  cor: string;
  quantidade: number;
};

type DadosGraficoBarras = {
  tipo: string;
  quantidade: number;
};

type Indicador = {
  titulo: string;
  valor: number | string;
};

// ======================================================
// CONFIGURAÇÃO DOS FILTROS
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
// MONITORAR ALTERAÇÕES NAS TRANSAÇÕES SIMULADAS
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
// CONVERTER DATA DE ENTRADA
//
// Utiliza o fuso horário de São Paulo.
// ======================================================

function obterDataEntradaApi(valor: string): string {
  const data = new Date(valor);

  if (!Number.isFinite(data.getTime())) {
    return "";
  }

  const partes = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(data);

  const ano = partes.find(
    (parte) => parte.type === "year"
  )?.value;

  const mes = partes.find(
    (parte) => parte.type === "month"
  )?.value;

  const dia = partes.find(
    (parte) => parte.type === "day"
  )?.value;

  if (!ano || !mes || !dia) {
    return "";
  }

  return `${ano}-${mes}-${dia}`;
}

// ======================================================
// FORMATAR DATA PARA APRESENTAÇÃO
// ======================================================

function formatarData(valor: string): string {
  if (!valor) {
    return "Não informada";
  }

  const [ano, mes, dia] = valor.split("-");

  return `${dia}/${mes}/${ano}`;
}

// ======================================================
// VERIFICAR SE UMA DATA PERTENCE AO PERÍODO SELECIONADO
//
// Últimos 7, 30 ou 90 dias, incluindo o dia atual.
// ======================================================

function atendePeriodo(
  dataEntrada: string,
  dataReferencia: string,
  periodo: string
): boolean {
  if (periodo === "Todos") {
    return true;
  }

  if (!dataEntrada || !dataReferencia) {
    return false;
  }

  const referencia =
    converterDataParaUTC(dataReferencia);

  const entrada =
    converterDataParaUTC(dataEntrada);

  const diferencaDias = Math.floor(
    (referencia - entrada) /
      MILISSEGUNDOS_POR_DIA
  );

  return (
    diferencaDias >= 0 &&
    diferencaDias < Number(periodo)
  );
}

// ======================================================
// AGRUPAR BOLSAS POR DATA DE ENTRADA
//
// Considera os registros após a aplicação dos filtros.
// ======================================================

function agruparEntradasPorData(
  registros: readonly EstoqueApi[]
): DadosGraficoBarras[] {
  const agrupamento = new Map<string, number>();

  registros.forEach((registro) => {
    const data = obterDataEntradaApi(
      registro.estoque_data_entrada
    );

    if (!data) {
      return;
    }

    agrupamento.set(
      data,
      (agrupamento.get(data) ?? 0) + 1
    );
  });

  return Array.from(agrupamento.entries())
    .sort(([dataA], [dataB]) =>
      dataA.localeCompare(dataB)
    )
    .map(([data, quantidade]) => ({
      tipo: formatarData(data),
      quantidade,
    }));
}

// ======================================================
// GRÁFICO DE ROSCA
//
// Componente reutilizado nos modos mock e real.
//
// Os deslocamentos são calculados sem modificar
// variáveis externas ao map.
// ======================================================

function GraficoRosca({
  segmentos,
}: {
  segmentos: SegmentoGrafico[];
}) {
  const total = segmentos.reduce(
    (soma, segmento) => soma + segmento.quantidade,
    0
  );

  const raio = 78;
  const circunferencia = 2 * Math.PI * raio;

  const partes = segmentos.map((segmento, index) => {
    const comprimento =
      total > 0
        ? (segmento.quantidade / total) *
          circunferencia
        : 0;

    const quantidadeAnterior = segmentos
      .slice(0, index)
      .reduce(
        (soma, anterior) =>
          soma + anterior.quantidade,
        0
      );

    const deslocamento =
      total > 0
        ? -(quantidadeAnterior / total) *
          circunferencia
        : 0;

    return {
      ...segmento,
      comprimento,
      deslocamento,
    };
  });

  const descricao = segmentos
    .map(
      (segmento) =>
        `${segmento.nome}: ${segmento.quantidade}`
    )
    .join(", ");

  return (
    <div className="flex flex-col items-center">

      <svg
        viewBox="0 0 220 220"
        className="h-[230px] w-[230px]"
        role="img"
        aria-label={`Distribuição das bolsas por status. ${descricao}.`}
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

        {/* SEGMENTOS DO GRÁFICO */}

        {partes.map(
          (parte) =>
            parte.comprimento > 0 && (
              <circle
                key={parte.nome}
                cx="110"
                cy="110"
                r={raio}
                fill="none"
                stroke={parte.cor}
                strokeWidth="38"
                strokeDasharray={
                  `${parte.comprimento} ` +
                  `${circunferencia - parte.comprimento}`
                }
                strokeDashoffset={
                  parte.deslocamento
                }
                transform="rotate(-90 110 110)"
              />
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

      <div className="mt-2 w-full max-w-[260px] space-y-3">

        {segmentos.map((segmento) => (
          <div
            key={segmento.nome}
            className="flex items-center gap-3 text-sm text-preto"
          >

            <span
              className="h-4 w-4 shrink-0 rounded-full"
              style={{
                backgroundColor: segmento.cor,
              }}
            />

            <span className="flex-1">
              {segmento.nome}
            </span>

            <span
              className="font-medium"
              title={`${segmento.quantidade} bolsa(s)`}
            >
              {segmento.quantidade}

              {" — "}

              {total > 0
                ? `${Math.round(
                    (segmento.quantidade / total) *
                      100
                  )}%`
                : "—"}

            </span>

          </div>
        ))}

      </div>

    </div>
  );
}

// ======================================================
// GRÁFICO DE BARRAS
//
// MODO MOCK:
// Quantidade de bolsas por tipo sanguíneo.
//
// MODO REAL:
// Quantidade de bolsas do estoque atual agrupadas
// pela data de entrada.
// ======================================================

function GraficoBarras({
  dados,
}: {
  dados: DadosGraficoBarras[];
}) {
  const alturaMaxima = 240;

  const maiorQuantidade = dados.reduce(
    (maior, item) =>
      Math.max(maior, item.quantidade),
    0
  );

  const intervalo = Math.max(
    1,
    Math.ceil(maiorQuantidade / 4)
  );

  const valorMaximo = intervalo * 4;

  const escalaVertical = [
    valorMaximo,
    intervalo * 3,
    intervalo * 2,
    intervalo,
    0,
  ];

  const larguraMinima = Math.max(
    0,
    dados.length * 76
  );

  if (dados.length === 0) {
    return (
      <div className="flex h-[280px] items-center justify-center text-sm text-gray-600">
        Nenhum registro disponível para o gráfico.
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
            className="flex w-8 shrink-0 flex-col justify-between text-right text-sm text-gray-700"
            style={{
              height: alturaMaxima,
            }}
          >

            {escalaVertical.map((valor) => (
              <span key={valor}>
                {valor}
              </span>
            ))}

          </div>

          {/* ÁREA DO GRÁFICO */}

          <div
            className="relative min-w-0 flex-1 border-b border-l border-gray-300"
            style={{
              height: alturaMaxima,
            }}
          >

            {/* LINHAS HORIZONTAIS */}

            {[0, 25, 50, 75, 100].map((posicao) => (
              <div
                key={posicao}
                className="absolute left-0 right-0 border-t border-gray-300"
                style={{
                  top: `${posicao}%`,
                }}
              />
            ))}

            {/* BARRAS */}

            <div className="absolute inset-0 flex items-end justify-around gap-3 px-3">

              {dados.map((item) => {
                const altura =
                  (item.quantidade / valorMaximo) *
                  100;

                return (
                  <div
                    key={item.tipo}
                    className="flex h-full min-w-0 flex-1 items-end justify-center"
                  >

                    <div
                      title={`${item.tipo}: ${item.quantidade} bolsas`}
                      aria-label={`${item.tipo}: ${item.quantidade} bolsas`}
                      className="relative w-full max-w-[46px] bg-[#B32630]"
                      style={{
                        height: `${altura}%`,
                      }}
                    >

                      {item.quantidade > 0 && (
                        <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-xs font-semibold text-preto">
                          {item.quantidade}
                        </span>
                      )}

                    </div>

                  </div>
                );
              })}

            </div>

          </div>

        </div>

        {/* RÓTULOS */}

        <div className="ml-11 mt-3 flex justify-around gap-3 px-3">

          {dados.map((item) => (
            <div
              key={item.tipo}
              className="min-w-0 flex-1 whitespace-nowrap text-center text-xs font-medium text-preto"
            >
              {item.tipo}
            </div>
          ))}

        </div>

      </div>

    </div>
  );
}

// ======================================================
// MS2 - ESTOQUE
// RELATÓRIO DE ESTOQUE
//
// MODO MOCK:
// Utiliza a base compartilhada de bolsas simuladas.
//
// MODO REAL:
// Consulta automaticamente GET /estoque.
//
// Nenhum dado simulado é utilizado como alternativa
// para respostas vazias ou erros da API real.
//
// A integração é transparente para o usuário.
// ======================================================

export default function RelatoriosEstoquePage() {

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

  const possuiSessao = Boolean(sessao?.token);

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
  // DATA DE REFERÊNCIA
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
  // ESTADO DA CONSULTA REAL
  // ====================================================

  const [estadoApi, setEstadoApi] =
    useState<EstadoRelatorioApi>({
      status: "carregando",
    });

  // ====================================================
  // CONSULTAR AUTOMATICAMENTE O ESTOQUE
  //
  // GET /estoque
  //
  // Utiliza a autenticação JWT configurada
  // no serviço compartilhado api.ts.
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
              "Você não possui permissão para consultar este relatório.",
          });

          return;
        }

        // FALHA NA CONSULTA

        setEstadoApi({
          status: "erro",
          mensagem:
            "Não foi possível carregar o relatório. Atualize a página para tentar novamente.",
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
  // OBTER ESTOQUE SIMULADO
  //
  // A base compartilhada somente será consultada
  // quando USAR_MOCK estiver habilitado.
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

  const bolsasMock = useMemo<Bolsa[]>(() => {
    if (!USAR_MOCK || !snapshotBolsas) {
      return [];
    }

    return JSON.parse(
      snapshotBolsas
    ) as Bolsa[];

  }, [snapshotBolsas]);

  // ====================================================
  // IDENTIFICAR SITUAÇÃO DA CONSULTA
  // ====================================================

  const erroApi =
    !USAR_MOCK &&
    estadoApi.status === "erro"
      ? estadoApi.mensagem
      : null;

  const dadosCarregados = USAR_MOCK
    ? Boolean(
        dataReferencia &&
        snapshotBolsas
      )
    : Boolean(
        dataReferencia &&
        possuiSessao &&
        estadoApi.status === "sucesso"
      );

  // ====================================================
  // FILTROS DO RELATÓRIO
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

  // FILTROS EFETIVAMENTE APLICADOS

  const [filtros, setFiltros] =
    useState<Filtros>(
      FILTROS_INICIAIS
    );

  // ====================================================
  // FILTRAR BOLSAS SIMULADAS
  //
  // Período: data de entrada.
  // Tipo sanguíneo: comparação exata.
  // Status: comparação exata.
  // ====================================================

  const bolsasMockFiltradas = useMemo(() => {
    if (!USAR_MOCK || !dataReferencia) {
      return [];
    }

    return bolsasMock.filter((bolsa) => {
      const periodoValido = atendePeriodo(
        bolsa.entrada,
        dataReferencia,
        filtros.periodo
      );

      const tipoValido =
        filtros.tipo === "Todos" ||
        bolsa.tipo === filtros.tipo;

      const statusValido =
        filtros.status === "Todos" ||
        bolsa.status === filtros.status;

      return (
        periodoValido &&
        tipoValido &&
        statusValido
      );
    });

  }, [
    bolsasMock,
    filtros,
    dataReferencia,
  ]);

  // ====================================================
  // OBTER TODOS OS REGISTROS REAIS
  //
  // Inclui registros atuais e aqueles que possuem
  // data de saída registrada.
  // ====================================================

  const registrosApi = useMemo(() => {
    if (
      USAR_MOCK ||
      !possuiSessao ||
      estadoApi.status !== "sucesso"
    ) {
      return [];
    }

    return estadoApi.registros;

  }, [
    estadoApi,
    possuiSessao,
  ]);

  // ====================================================
  // FILTRAR REGISTROS REAIS PELO PERÍODO DE ENTRADA
  //
  // Inclui registros com saída.
  //
  // O indicador de saídas considera a data de entrada
  // dos registros selecionados, e não a data da saída.
  // ====================================================

  const registrosApiPorPeriodo = useMemo(() => {
    if (USAR_MOCK || !dataReferencia) {
      return [];
    }

    return registrosApi.filter((registro) =>
      atendePeriodo(
        obterDataEntradaApi(
          registro.estoque_data_entrada
        ),
        dataReferencia,
        filtros.periodo
      )
    );

  }, [
    registrosApi,
    dataReferencia,
    filtros.periodo,
  ]);

  // ====================================================
  // FILTRAR ESTOQUE ATUAL REAL
  //
  // Exclui registros que possuem data de saída.
  // ====================================================

  const estoqueAtualApi = useMemo(
    () =>
      filtrarEstoqueAtualApi(
        registrosApiPorPeriodo
      ),

    [registrosApiPorPeriodo]
  );

  // ====================================================
  // FILTRAR ESTOQUE PELO STATUS ADMINISTRATIVO
  //
  // 1 = Disponível.
  // 0 = Indisponível.
  //
  // Indisponível não significa necessariamente
  // em uso, vencida ou descartada.
  // ====================================================

  const estoqueApiFiltrado = useMemo(() => {
    return estoqueAtualApi.filter((registro) => {
      if (filtros.status === "Todos") {
        return true;
      }

      if (filtros.status === "Disponível") {
        return (
          registro.estoque_status ===
          STATUS_ESTOQUE.DISPONIVEL
        );
      }

      if (filtros.status === "Indisponível") {
        return (
          registro.estoque_status ===
          STATUS_ESTOQUE.INDISPONIVEL
        );
      }

      return false;
    });

  }, [
    estoqueAtualApi,
    filtros.status,
  ]);

  // ====================================================
  // CALCULAR INDICADORES DO MODO MOCK
  // ====================================================

  const resumoMock = useMemo(
    () =>
      calcularResumoEstoque(
        bolsasMockFiltradas
      ),

    [bolsasMockFiltradas]
  );

  // ====================================================
  // CALCULAR INDICADORES DO ESTOQUE ATUAL REAL
  // ====================================================

  const resumoApi = useMemo(
    () =>
      calcularResumoEstoqueApi(
        estoqueApiFiltrado
      ),

    [estoqueApiFiltrado]
  );

  // ====================================================
  // CALCULAR REGISTROS COM SAÍDA
  //
  // Considera todos os registros com data de entrada
  // no período selecionado.
  // ====================================================

  const resumoApiPorPeriodo = useMemo(
    () =>
      calcularResumoEstoqueApi(
        registrosApiPorPeriodo
      ),

    [registrosApiPorPeriodo]
  );

  // ====================================================
  // GRÁFICO POR TIPO SANGUÍNEO - MODO MOCK
  // ====================================================

  const dadosGraficoMock = useMemo(
    () =>
      calcularEstoquePorTipo(
        bolsasMockFiltradas
      ),

    [bolsasMockFiltradas]
  );

  // ====================================================
  // GRÁFICO POR DATA DE ENTRADA - MODO REAL
  // ====================================================

  const dadosGraficoApi = useMemo(
    () =>
      agruparEntradasPorData(
        estoqueApiFiltrado
      ),

    [estoqueApiFiltrado]
  );

  // ====================================================
  // SEGMENTOS DO GRÁFICO DE ROSCA
  // ====================================================

  const segmentosGrafico: SegmentoGrafico[] =
    USAR_MOCK
      ? [
          {
            nome: "Disponíveis",
            cor: "#870D16",
            quantidade: resumoMock.disponiveis,
          },
          {
            nome: "A vencer",
            cor: "#EFC46F",
            quantidade: resumoMock.aVencer,
          },
          {
            nome: "Em uso",
            cor: "#E52A37",
            quantidade: resumoMock.emUso,
          },
          {
            nome: "Vencidas",
            cor: "#FFC7CC",
            quantidade: resumoMock.vencidas,
          },
        ]
      : [
          {
            nome: "Disponíveis",
            cor: "#870D16",
            quantidade: resumoApi.disponiveis,
          },
          {
            nome: "Indisponíveis",
            cor: "#EFC46F",
            quantidade: resumoApi.indisponiveis,
          },
        ];

  // ====================================================
  // INDICADORES PRINCIPAIS DO RELATÓRIO
  // ====================================================

  const indicadores: Indicador[] =
    USAR_MOCK
      ? [
          {
            titulo: "Total de bolsas no estoque",
            valor: resumoMock.total,
          },
          {
            titulo: "Disponíveis",
            valor: resumoMock.disponiveis,
          },
          {
            titulo: "A vencer",
            valor: resumoMock.aVencer,
          },
          {
            titulo: "Em uso",
            valor: resumoMock.emUso,
          },
          {
            titulo: "Vencidas",
            valor: resumoMock.vencidas,
          },
        ]
      : [
          {
            titulo: "Total de bolsas no estoque",
            valor: resumoApi.totalEstoqueAtual,
          },
          {
            titulo: "Disponíveis",
            valor: resumoApi.disponiveis,
          },
          {
            titulo: "Indisponíveis",
            valor: resumoApi.indisponiveis,
          },
        ];

  // ====================================================
  // INFORMAÇÕES CLÍNICAS INDISPONÍVEIS
  //
  // Não apresenta zero quando não existe informação.
  // ====================================================

  const indicadoresIndisponiveis = [
    "Bolsas a vencer",
    "Bolsas em uso",
    "Bolsas vencidas",
  ];

  // ====================================================
  // GERAR RELATÓRIO
  //
  // Aplica os filtros selecionados pelo usuário.
  // ====================================================

  function gerarRelatorio(
    evento: FormEvent<HTMLFormElement>
  ) {
    evento.preventDefault();

    if (!dadosCarregados) {
      return;
    }

    setFiltros({
      periodo,

      tipo: USAR_MOCK
        ? tipo
        : "Todos",

      status,
    });
  }

  // ====================================================
  // LIMPAR FILTROS
  // ====================================================

  function limparFiltros() {
    setPeriodo(
      FILTROS_INICIAIS.periodo
    );

    setTipo(
      FILTROS_INICIAIS.tipo
    );

    setStatus(
      FILTROS_INICIAIS.status
    );

    setFiltros(
      FILTROS_INICIAIS
    );
  }

  const existemFiltros =
    periodo !== "Todos" ||
    tipo !== "Todos" ||
    status !== "Todos" ||
    filtros.periodo !== "Todos" ||
    filtros.tipo !== "Todos" ||
    filtros.status !== "Todos";

  const quantidadeRegistros =
    USAR_MOCK
      ? bolsasMockFiltradas.length
      : estoqueApiFiltrado.length;

  const dadosGrafico =
    USAR_MOCK
      ? dadosGraficoMock
      : dadosGraficoApi;

  const tituloPeriodoAplicado =
    filtros.periodo === "Todos"
      ? "Todo o período"
      : `Últimos ${filtros.periodo} dias`;

  // ====================================================
  // PROTEGER A INTERFACE DURANTE A VERIFICAÇÃO
  // DA SESSÃO E O REDIRECIONAMENTO.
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
  //
  // Sem identificação da origem dos dados.
  // Sem botão de atualização manual.
  // Sem mensagens técnicas sobre integração.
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
            TÍTULO
            ======================================== */}

        <h1 className="mb-7 text-2xl font-bold text-azul-1">
          Relatórios
        </h1>

        {/* ========================================
            ABAS DE NAVEGAÇÃO
            ======================================== */}

        <div className="mb-8 flex gap-6">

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

        {/* ========================================
            FILTROS DO RELATÓRIO
            ======================================== */}

        <form
          onSubmit={gerarRelatorio}
          className="mb-8 grid grid-cols-[1fr_1fr_1fr_auto] items-end gap-6"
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
                setPeriodo(evento.target.value)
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
              disabled={!USAR_MOCK}
              onChange={(evento) =>
                setTipo(evento.target.value)
              }
              className="w-full rounded-md border border-gray-300 bg-card px-3 py-3 text-sm text-preto disabled:cursor-not-allowed disabled:opacity-50"
            >

              <option value="Todos">
                Todos
              </option>

              {USAR_MOCK &&
                DISTRIBUICAO_ESTOQUE.map((item) => (
                  <option
                    key={item.tipo}
                    value={item.tipo}
                  >
                    {item.tipo}
                  </option>
                ))}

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
                setStatus(evento.target.value)
              }
              className="w-full rounded-md border border-gray-300 bg-card px-3 py-3 text-sm text-preto"
            >

              <option value="Todos">
                Todos
              </option>

              <option value="Disponível">
                Disponível
              </option>

              {USAR_MOCK ? (

                <>

                  <option value="A vencer">
                    A vencer
                  </option>

                  <option value="Em uso">
                    Em uso
                  </option>

                  <option value="Vencida">
                    Vencida
                  </option>

                </>

              ) : (

                <option value="Indisponível">
                  Indisponível
                </option>

              )}

            </select>

          </div>

          {/* BOTÃO COMPARTILHADO DA BIA */}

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

        {/* ========================================
            RESUMO DOS FILTROS APLICADOS
            ======================================== */}

        <div className="mb-10 flex items-center justify-between gap-5">

          <div className="text-sm text-gray-600">

            <p>

              Período aplicado:{" "}

              <span className="font-semibold text-azul-1">
                {tituloPeriodoAplicado}
              </span>

            </p>

            <p className="mt-1">

              Status aplicado:{" "}

              <span className="font-semibold text-azul-1">
                {filtros.status}
              </span>

              {" | Tipo sanguíneo: "}

              <span className="font-semibold text-azul-1">
                {USAR_MOCK
                  ? filtros.tipo
                  : "—"}
              </span>

            </p>

          </div>

          {existemFiltros && (

            <Button
              type="button"
              variante="voltar"
              tamanho="sm"
              onClick={limparFiltros}
            >
              Limpar filtros
            </Button>

          )}

        </div>

        {/* ========================================
            ERRO NA CONSULTA
            ======================================== */}

        {erroApi && (

          <p
            role="alert"
            className="mb-8 text-sm text-red-800"
          >
            {erroApi}
          </p>

        )}

        {/* ========================================
            INDICADORES DO ESTOQUE ATUAL
            ======================================== */}

        <section
          className={`mb-10 grid gap-3 ${
            USAR_MOCK
              ? "grid-cols-5"
              : "grid-cols-3"
          }`}
        >

          {indicadores.map((indicador) => (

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

          ))}

        </section>

        {/* ========================================
            INDICADORES COMPLEMENTARES
            ======================================== */}

        {!USAR_MOCK && (

          <section className="mb-10 grid grid-cols-3 gap-3">

            {indicadoresIndisponiveis.map((titulo) => (

              <div
                key={titulo}
                className="flex min-h-[100px] flex-col justify-between bg-card p-5"
              >

                <h2 className="text-sm font-medium text-gray-800">
                  {titulo}
                </h2>

                <p className="text-4xl font-bold text-gray-400">
                  —
                </p>

              </div>

            ))}

          </section>

        )}

        {/* ========================================
            REGISTROS POR PERÍODO DE ENTRADA

            Inclui registros atuais e aqueles com saída.

            Não aplica o filtro de disponibilidade
            atual aos registros históricos.
            ======================================== */}

        {!USAR_MOCK && (

          <section className="mb-10">

            <h2 className="mb-4 text-lg font-semibold text-azul-1">
              Registros por período de entrada
            </h2>

            <div className="grid grid-cols-3 gap-3">

              {[
                {
                  titulo: "Total de registros",
                  valor: resumoApiPorPeriodo.totalRegistros,
                },
                {
                  titulo: "Permanecem no estoque",
                  valor: resumoApiPorPeriodo.totalEstoqueAtual,
                },
                {
                  titulo: "Com saída registrada",
                  valor: resumoApiPorPeriodo.saidasRegistradas,
                },
              ].map((indicador) => (

                <div
                  key={indicador.titulo}
                  className="flex min-h-[100px] flex-col justify-between bg-card p-5"
                >

                  <h3 className="text-sm font-medium text-gray-800">
                    {indicador.titulo}
                  </h3>

                  <p className="text-3xl font-bold text-azul-1">

                    {dadosCarregados
                      ? indicador.valor
                      : "—"}

                  </p>

                </div>

              ))}

            </div>

            <p className="mt-3 text-xs text-gray-600">
              Considera o período de entrada das bolsas,
              independentemente do status selecionado.
            </p>

          </section>

        )}

        {/* ========================================
            GRÁFICOS DO RELATÓRIO
            ======================================== */}

        <section className="grid grid-cols-[1fr_2fr] gap-4">

          {/* GRÁFICO DE ROSCA */}

          <div className="rounded-lg bg-card px-5 py-7 shadow-sm">

            <h2 className="mb-6 text-center text-sm font-semibold text-preto">

              {USAR_MOCK
                ? "Status das bolsas"
                : "Disponibilidade das bolsas"}

            </h2>

            {dadosCarregados ? (

              <>

                <GraficoRosca
                  segmentos={segmentosGrafico}
                />

                {quantidadeRegistros === 0 && (

                  <p className="mt-5 text-center text-xs text-gray-500">
                    Nenhuma bolsa encontrada.
                  </p>

                )}

              </>

            ) : (

              <div
                role="status"
                className="flex h-[300px] items-center justify-center text-center text-sm text-gray-500"
              >

                {erroApi
                  ? "Dados indisponíveis."
                  : "Carregando..."}

              </div>

            )}

          </div>

          {/* GRÁFICO DE BARRAS */}

          <div className="min-w-0 bg-card px-7 py-7">

            <h2 className="mb-6 text-sm font-semibold text-preto">

              {USAR_MOCK
                ? "Estoque por tipo sanguíneo"
                : "Estoque atual por data de entrada"}

            </h2>

            <div className="mt-10">

              {dadosCarregados ? (

                <GraficoBarras
                  dados={dadosGrafico}
                />

              ) : (

                <div
                  role="status"
                  className="flex h-[280px] items-center justify-center text-center text-sm text-gray-500"
                >

                  {erroApi
                    ? "Dados indisponíveis."
                    : "Carregando..."}

                </div>

              )}

            </div>

          </div>

        </section>

        {/* ========================================
            ORIENTAÇÃO SOBRE DISPONIBILIDADE

            Mantém somente uma informação funcional,
            necessária à interpretação do relatório.
            ======================================== */}

        {!USAR_MOCK && (

          <p className="mt-4 text-xs text-gray-600">
            A disponibilidade no estoque não substitui
            a avaliação clínica das bolsas.
          </p>

        )}

        {/* ========================================
            BOTÃO VOLTAR PADRONIZADO DA BIA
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
// FIM - RELATÓRIO DE ESTOQUE DO MS2
// ======================================================
