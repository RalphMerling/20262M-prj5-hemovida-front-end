
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type FormEvent,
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
// CONFIGURAÇÃO COMPARTILHADA DA API
// ======================================================

import {
  USAR_MOCK,
  ErroDeApi,
} from "@/services/api";

// ======================================================
// SERVIÇOS DE COMUNICAÇÃO COM A API
// ======================================================

import {
  consultarEstoqueApi,
  calcularResumoEstoqueApi,
  filtrarEstoqueAtualApi,
  STATUS_ESTOQUE,
  type EstoqueApi,
} from "@/services/estoqueService";

// ======================================================
// BASE COMPARTILHADA DE BOLSAS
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
// ======================================================

const USAR_DEMONSTRACAO =
  !USAR_MOCK &&
  USAR_DADOS_DEMONSTRACAO_MS2;

const POSSUI_BASE_COMPLEMENTAR =
  USAR_MOCK ||
  USAR_DEMONSTRACAO;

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

type FonteRelatorio =
  | "complementar"
  | "api";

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
// MONITORAR ALTERAÇÕES NAS TRANSAÇÕES LOCAIS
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
// CONVERTER DATA DE ENTRADA
//
// Utiliza o fuso horário de São Paulo.
// ======================================================

function obterDataEntradaApi(
  valor: string
): string {
  const data = new Date(valor);

  if (
    !Number.isFinite(
      data.getTime()
    )
  ) {
    return "";
  }

  const partes =
    new Intl.DateTimeFormat(
      "pt-BR",
      {
        timeZone: "America/Sao_Paulo",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }
    ).formatToParts(data);

  const ano =
    partes.find(
      (parte) =>
        parte.type === "year"
    )?.value;

  const mes =
    partes.find(
      (parte) =>
        parte.type === "month"
    )?.value;

  const dia =
    partes.find(
      (parte) =>
        parte.type === "day"
    )?.value;

  if (
    !ano ||
    !mes ||
    !dia
  ) {
    return "";
  }

  return `${ano}-${mes}-${dia}`;
}

// ======================================================
// FORMATAR DATA PARA APRESENTAÇÃO
// ======================================================

function formatarData(
  valor: string
): string {
  if (!valor) {
    return "Não informada";
  }

  const [ano, mes, dia] =
    valor.split("-");

  return `${dia}/${mes}/${ano}`;
}

// ======================================================
// VERIFICAR PERÍODO SELECIONADO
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

  if (
    !dataEntrada ||
    !dataReferencia
  ) {
    return false;
  }

  const referencia =
    converterDataParaUTC(
      dataReferencia
    );

  const entrada =
    converterDataParaUTC(
      dataEntrada
    );

  const diferencaDias =
    Math.floor(
      (referencia - entrada) /
      MILISSEGUNDOS_POR_DIA
    );

  return (
    diferencaDias >= 0 &&
    diferencaDias < Number(periodo)
  );
}

// ======================================================
// AGRUPAR REGISTROS POR DATA DE ENTRADA
// ======================================================

function agruparEntradasPorData(
  registros: readonly EstoqueApi[]
): DadosGraficoBarras[] {
  const agrupamento =
    new Map<string, number>();

  registros.forEach(
    (registro) => {
      const data =
        obterDataEntradaApi(
          registro.estoque_data_entrada
        );

      if (!data) {
        return;
      }

      agrupamento.set(
        data,

        (agrupamento.get(data) ?? 0) + 1
      );
    }
  );

  return Array.from(
    agrupamento.entries()
  )
    .sort(
      ([dataA], [dataB]) =>
        dataA.localeCompare(dataB)
    )
    .map(
      ([data, quantidade]) => ({
        tipo: formatarData(data),

        quantidade,
      })
    );
}

// ======================================================
// GRÁFICO DE ROSCA
// ======================================================

function GraficoRosca({
  segmentos,
}: {
  segmentos: SegmentoGrafico[];
}) {
  const total =
    segmentos.reduce(
      (soma, segmento) =>
        soma + segmento.quantidade,

      0
    );

  const raio = 78;

  const circunferencia =
    2 * Math.PI * raio;

  const partes =
    segmentos.map(
      (segmento, index) => {
        const comprimento =
          total > 0
            ? (
                segmento.quantidade /
                total
              ) * circunferencia
            : 0;

        const quantidadeAnterior =
          segmentos
            .slice(0, index)
            .reduce(
              (soma, anterior) =>
                soma + anterior.quantidade,

              0
            );

        const deslocamento =
          total > 0
            ? -(
                quantidadeAnterior /
                total
              ) * circunferencia
            : 0;

        return {
          ...segmento,

          comprimento,

          deslocamento,
        };
      }
    );

  const descricao =
    segmentos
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

        {segmentos.map(
          (segmento) => (

            <div
              key={segmento.nome}
              className="flex items-center gap-3 text-sm text-preto"
            >

              <span
                className="h-4 w-4 shrink-0 rounded-full"
                style={{
                  backgroundColor:
                    segmento.cor,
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
                      (
                        segmento.quantidade /
                        total
                      ) * 100
                    )}%`
                  : "—"}

              </span>

            </div>

          )
        )}

      </div>

    </div>
  );
}

// ======================================================
// GRÁFICO DE BARRAS
// ======================================================

function GraficoBarras({
  dados,
}: {
  dados: DadosGraficoBarras[];
}) {
  const alturaMaxima = 240;

  const maiorQuantidade =
    dados.reduce(
      (maior, item) =>
        Math.max(
          maior,
          item.quantidade
        ),

      0
    );

  const intervalo =
    Math.max(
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

  const larguraMinima =
    Math.max(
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
    <div className="w-full overflow-x-auto pt-6">

      <div
        style={{
          minWidth:
            larguraMinima,
        }}
      >

        <div className="flex gap-3">

          {/* EIXO VERTICAL */}

          <div
            className="flex w-8 shrink-0 flex-col justify-between text-right text-sm text-gray-700"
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
                    top: `${posicao}%`,
                  }}
                />

              )
            )}

            {/* BARRAS */}

            <div className="absolute inset-0 flex items-end justify-around gap-3 px-3">

              {dados.map(
                (item) => {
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
                        aria-label={`${item.tipo}: ${item.quantidade} bolsas`}
                        className="relative w-full max-w-[46px] bg-[#B32630]"
                        style={{
                          height:
                            `${altura}%`,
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
                }
              )}

            </div>

          </div>

        </div>

        {/* RÓTULOS */}

        <div className="ml-11 mt-3 flex justify-around gap-3 px-3">

          {dados.map(
            (item) => (

              <div
                key={item.tipo}
                className="min-w-0 flex-1 whitespace-nowrap text-center text-xs font-medium text-preto"
              >

                {item.tipo}

              </div>

            )
          )}

        </div>

      </div>

    </div>
  );
}

// ======================================================
// CARD DE INDICADOR
// ======================================================

function CardIndicador({
  titulo,
  valor,
  carregado,
  cor = "text-vermelho-1",
}: {
  titulo: string;
  valor: number | string;
  carregado: boolean;
  cor?: string;
}) {
  return (
    <div className="flex min-h-[100px] flex-col justify-between bg-card p-5">

      <h2 className="text-sm font-medium text-gray-800">
        {titulo}
      </h2>

      <p className={`text-4xl font-bold ${cor}`}>

        {carregado
          ? valor
          : "—"}

      </p>

    </div>
  );
}

// ======================================================
// MS2 - ESTOQUE
// RELATÓRIO DE ESTOQUE
//
// Preserva:
// - Autenticação;
// - Consulta automática da API;
// - Filtros por período;
// - Filtros por tipo sanguíneo;
// - Filtros por status;
// - Indicadores;
// - Gráfico de rosca;
// - Gráfico de barras;
// - Navegação entre relatórios.
//
// Os conjuntos de dados permanecem separados.
//
// Nenhum campo clínico ausente na API é preenchido
// com informações fictícias.
// ======================================================

export default function RelatoriosEstoquePage() {

  // ====================================================
  // NAVEGAÇÃO
  // ====================================================

  const router =
    useRouter();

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
  // REDIRECIONAR AUTOMATICAMENTE PARA LOGIN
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
  // ====================================================

  const dataReferencia =
    useSyncExternalStore(
      inscreverNavegador,
      obterDataHoje,
      obterSnapshotServidor
    );

  // ====================================================
  // ESTADO DA CONSULTA REAL
  // ====================================================

  const [
    estadoApi,
    setEstadoApi,
  ] = useState<EstadoRelatorioApi>({
    status: "carregando",
  });

  // ====================================================
  // CONSULTAR AUTOMATICAMENTE O ESTOQUE
  //
  // GET /estoque
  //
  // O JWT é incluído pelo serviço api.ts.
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

        // SESSÃO EXPIRADA

        if (
          erro instanceof ErroDeApi &&
          erro.status === 401
        ) {
          router.replace(
            "/admin/login"
          );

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
  // OBTER ESTOQUE MOCK LOCAL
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
  // MONITORAR ALTERAÇÕES NO ESTOQUE LOCAL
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
    useMemo<Bolsa[]>(
      () => {
        if (
          !USAR_MOCK ||
          !snapshotBolsas
        ) {
          return [];
        }

        return JSON.parse(
          snapshotBolsas
        ) as Bolsa[];
      },

      [
        snapshotBolsas,
      ]
    );

  // ====================================================
  // OBTER BASE COMPLEMENTAR CENTRALIZADA
  // ====================================================

  const bolsasDemonstracao =
    useMemo<Bolsa[]>(
      () => {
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
      },

      [
        dataReferencia,
        possuiSessao,
      ]
    );

  // ====================================================
  // SELECIONAR BASE LOCAL
  // ====================================================

  const bolsasLocais =
    USAR_MOCK
      ? bolsasMock
      : bolsasDemonstracao;

  // ====================================================
  // IDENTIFICAR SITUAÇÃO DA CONSULTA
  // ====================================================

  const erroApi =
    !USAR_MOCK &&
    estadoApi.status === "erro"
      ? estadoApi.mensagem
      : null;

  const dadosApiCarregados =
    !USAR_MOCK &&
    Boolean(
      dataReferencia &&
      possuiSessao &&
      estadoApi.status === "sucesso"
    );

  const dadosLocaisCarregados =
    USAR_MOCK
      ? Boolean(
          dataReferencia &&
          snapshotBolsas
        )
      : Boolean(
          USAR_DEMONSTRACAO &&
          dataReferencia &&
          possuiSessao
        );

  // ====================================================
  // SELECIONAR FONTE DO RELATÓRIO
  // ====================================================

  const [
    fonteRelatorio,
    setFonteRelatorio,
  ] = useState<FonteRelatorio>(
    POSSUI_BASE_COMPLEMENTAR
      ? "complementar"
      : "api"
  );

  const consultarBaseLocal =
    fonteRelatorio === "complementar" &&
    POSSUI_BASE_COMPLEMENTAR;

  const dadosCarregados =
    consultarBaseLocal
      ? dadosLocaisCarregados
      : dadosApiCarregados;

  // ====================================================
  // FILTROS DO RELATÓRIO
  // ====================================================

  const [
    periodo,
    setPeriodo,
  ] = useState(
    FILTROS_INICIAIS.periodo
  );

  const [
    tipo,
    setTipo,
  ] = useState(
    FILTROS_INICIAIS.tipo
  );

  const [
    status,
    setStatus,
  ] = useState(
    FILTROS_INICIAIS.status
  );

  // ====================================================
  // FILTROS EFETIVAMENTE APLICADOS
  // ====================================================

  const [
    filtros,
    setFiltros,
  ] = useState<Filtros>(
    FILTROS_INICIAIS
  );

  // ====================================================
  // FILTRAR BOLSAS DA BASE LOCAL
  // ====================================================

  const bolsasLocaisFiltradas =
    useMemo(() => {
      if (
        !POSSUI_BASE_COMPLEMENTAR ||
        !dataReferencia
      ) {
        return [];
      }

      return bolsasLocais.filter(
        (bolsa) => {
          const periodoValido =
            atendePeriodo(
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
        }
      );

    }, [
      bolsasLocais,
      filtros,
      dataReferencia,
    ]);

  // ====================================================
  // OBTER TODOS OS REGISTROS DA API
  //
  // Inclui registros atuais e registros com saída.
  // ====================================================

  const registrosApi =
    useMemo<EstoqueApi[]>(
      () => {
        if (
          USAR_MOCK ||
          !possuiSessao ||
          estadoApi.status !== "sucesso"
        ) {
          return [];
        }

        return estadoApi.registros;
      },

      [
        estadoApi,
        possuiSessao,
      ]
    );

  // ====================================================
  // FILTRAR REGISTROS POR PERÍODO DE ENTRADA
  // ====================================================

  const registrosApiPorPeriodo =
    useMemo(() => {
      if (
        USAR_MOCK ||
        !dataReferencia
      ) {
        return [];
      }

      return registrosApi.filter(
        (registro) =>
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
  // FILTRAR ESTOQUE ATUAL DA API
  //
  // Exclui registros com data de saída.
  // ====================================================

  const estoqueAtualApi =
    useMemo(
      () =>
        filtrarEstoqueAtualApi(
          registrosApiPorPeriodo
        ),

      [
        registrosApiPorPeriodo,
      ]
    );

  // ====================================================
  // FILTRAR ESTOQUE PELO STATUS
  //
  // 1 = Disponível.
  // 0 = Indisponível.
  // ====================================================

  const estoqueApiFiltrado =
    useMemo(() => {
      if (
        filtros.tipo !== "Todos"
      ) {
        return [];
      }

      return estoqueAtualApi.filter(
        (registro) => {
          if (
            filtros.status === "Todos"
          ) {
            return true;
          }

          if (
            filtros.status === "Disponível"
          ) {
            return (
              registro.estoque_status ===
              STATUS_ESTOQUE.DISPONIVEL
            );
          }

          if (
            filtros.status === "Indisponível"
          ) {
            return (
              registro.estoque_status ===
              STATUS_ESTOQUE.INDISPONIVEL
            );
          }

          return false;
        }
      );

    }, [
      estoqueAtualApi,
      filtros.status,
      filtros.tipo,
    ]);

  // ====================================================
  // CALCULAR INDICADORES DA BASE LOCAL
  // ====================================================

  const resumoLocal =
    useMemo(
      () =>
        calcularResumoEstoque(
          bolsasLocaisFiltradas
        ),

      [
        bolsasLocaisFiltradas,
      ]
    );

  // ====================================================
  // CALCULAR INDICADORES DA API
  // ====================================================

  const resumoApi =
    useMemo(
      () =>
        calcularResumoEstoqueApi(
          estoqueApiFiltrado
        ),

      [
        estoqueApiFiltrado,
      ]
    );

  // ====================================================
  // CALCULAR REGISTROS POR PERÍODO DE ENTRADA
  // ====================================================

  const resumoApiPorPeriodo =
    useMemo(
      () =>
        calcularResumoEstoqueApi(
          registrosApiPorPeriodo
        ),

      [
        registrosApiPorPeriodo,
      ]
    );

  // ====================================================
  // GRÁFICO POR TIPO SANGUÍNEO
  // ====================================================

  const dadosGraficoLocal =
    useMemo(
      () =>
        calcularEstoquePorTipo(
          bolsasLocaisFiltradas
        ),

      [
        bolsasLocaisFiltradas,
      ]
    );

  // ====================================================
  // GRÁFICO POR DATA DE ENTRADA
  // ====================================================

  const dadosGraficoApi =
    useMemo(
      () =>
        agruparEntradasPorData(
          estoqueApiFiltrado
        ),

      [
        estoqueApiFiltrado,
      ]
    );

  // ====================================================
  // SEGMENTOS DO GRÁFICO DE ROSCA
  // ====================================================

  const segmentosGrafico: SegmentoGrafico[] =
    consultarBaseLocal

      ? [
          {
            nome: "Disponíveis",

            cor: "#870D16",

            quantidade:
              resumoLocal.disponiveis,
          },

          {
            nome: "A vencer",

            cor: "#EFC46F",

            quantidade:
              resumoLocal.aVencer,
          },

          {
            nome: "Em uso",

            cor: "#E52A37",

            quantidade:
              resumoLocal.emUso,
          },

          {
            nome: "Vencidas",

            cor: "#FFC7CC",

            quantidade:
              resumoLocal.vencidas,
          },
        ]

      : [
          {
            nome: "Disponíveis",

            cor: "#870D16",

            quantidade:
              resumoApi.disponiveis,
          },

          {
            nome: "Indisponíveis",

            cor: "#EFC46F",

            quantidade:
              resumoApi.indisponiveis,
          },
        ];

  // ====================================================
  // INDICADORES PRINCIPAIS DO RELATÓRIO
  // ====================================================

  const indicadores: Indicador[] =
    consultarBaseLocal

      ? [
          {
            titulo:
              "Total de bolsas no estoque",

            valor:
              resumoLocal.total,
          },

          {
            titulo:
              "Disponíveis",

            valor:
              resumoLocal.disponiveis,
          },

          {
            titulo:
              "A vencer",

            valor:
              resumoLocal.aVencer,
          },

          {
            titulo:
              "Em uso",

            valor:
              resumoLocal.emUso,
          },

          {
            titulo:
              "Vencidas",

            valor:
              resumoLocal.vencidas,
          },
        ]

      : [
          {
            titulo:
              "Total de bolsas no estoque",

            valor:
              resumoApi.totalEstoqueAtual,
          },

          {
            titulo:
              "Disponíveis",

            valor:
              resumoApi.disponiveis,
          },

          {
            titulo:
              "Indisponíveis",

            valor:
              resumoApi.indisponiveis,
          },
        ];

  // ====================================================
  // INFORMAÇÕES CLÍNICAS INDISPONÍVEIS NA API
  // ====================================================

  const indicadoresIndisponiveis = [
    "Bolsas a vencer",
    "Bolsas em uso",
    "Bolsas vencidas",
  ];

  // ====================================================
  // INDICADORES POR PERÍODO DE ENTRADA
  // ====================================================

  const indicadoresPorPeriodo: Indicador[] = [
    {
      titulo:
        "Total de registros",

      valor:
        resumoApiPorPeriodo.totalRegistros,
    },

    {
      titulo:
        "Permanecem no estoque",

      valor:
        resumoApiPorPeriodo.totalEstoqueAtual,
    },

    {
      titulo:
        "Com saída registrada",

      valor:
        resumoApiPorPeriodo.saidasRegistradas,
    },
  ];

  // ====================================================
  // GERAR RELATÓRIO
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

      tipo:
        consultarBaseLocal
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

  // ====================================================
  // ALTERAR FONTE DO RELATÓRIO
  // ====================================================

  function alterarFonteRelatorio(
    fonte: FonteRelatorio
  ) {
    setFonteRelatorio(
      fonte
    );

    limparFiltros();
  }

  // ====================================================
  // IDENTIFICAR FILTROS SELECIONADOS OU APLICADOS
  // ====================================================

  const existemFiltros =
    periodo !== "Todos" ||

    tipo !== "Todos" ||

    status !== "Todos" ||

    filtros.periodo !== "Todos" ||

    filtros.tipo !== "Todos" ||

    filtros.status !== "Todos";

  // ====================================================
  // QUANTIDADE DE REGISTROS DO RELATÓRIO
  // ====================================================

  const quantidadeRegistros =
    consultarBaseLocal
      ? bolsasLocaisFiltradas.length
      : estoqueApiFiltrado.length;

  // ====================================================
  // SELECIONAR DADOS DO GRÁFICO
  // ====================================================

  const dadosGrafico =
    consultarBaseLocal
      ? dadosGraficoLocal
      : dadosGraficoApi;

  // ====================================================
  // PROTEGER INTERFACE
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
            TÍTULO
            ============================================ */}

        <h1 className="mb-7 text-2xl font-bold text-azul-1">

          Relatórios

        </h1>

        {/* ============================================
            ABAS DE NAVEGAÇÃO
            ============================================ */}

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

        {/* ============================================
            SELEÇÃO DO CONJUNTO DE DADOS
            ============================================ */}

        {USAR_DEMONSTRACAO && (

          <div className="mb-8 flex items-center gap-4">

            <label
              htmlFor="fonteRelatorio"
              className="text-sm font-semibold text-azul-1"
            >

              Base do relatório

            </label>

            <select
              id="fonteRelatorio"
              value={fonteRelatorio}
              onChange={(evento) =>
                alterarFonteRelatorio(
                  evento.target.value as FonteRelatorio
                )
              }
              className="rounded-md border border-gray-300 bg-card px-4 py-3 text-sm text-preto"
            >

              <option value="complementar">

                Dados de exemplo

              </option>

              <option value="api">

                Estoque cadastrado

              </option>

            </select>

          </div>

        )}

        {/* ============================================
            FILTROS DO RELATÓRIO
            ============================================ */}

        <form
          onSubmit={gerarRelatorio}
          className="mb-10 grid grid-cols-[1fr_1fr_1fr_auto] items-end gap-6"
        >

          {/* ==========================================
              PERÍODO
              ========================================== */}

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

          {/* ==========================================
              TIPO SANGUÍNEO
              ========================================== */}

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
              disabled={
                !consultarBaseLocal
              }
              onChange={(evento) =>
                setTipo(
                  evento.target.value
                )
              }
              className="w-full rounded-md border border-gray-300 bg-card px-3 py-3 text-sm text-preto disabled:cursor-not-allowed disabled:opacity-50"
            >

              <option value="Todos">

                Todos

              </option>

              {consultarBaseLocal &&

                DISTRIBUICAO_ESTOQUE.map(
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

          {/* ==========================================
              STATUS
              ========================================== */}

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

              <option value="Disponível">

                Disponível

              </option>

              {consultarBaseLocal ? (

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

          {/* ==========================================
              BOTÕES DO RELATÓRIO
              ========================================== */}

          <div className="flex items-center gap-3">

            {/* GERAR RELATÓRIO */}

            <Button
              type="submit"
              variante="secundario"
              tamanho="sm"
              className="h-[46px] px-5 text-sm"
              disabled={
                !dadosCarregados
              }
            >

              Gerar relatório

            </Button>

            {/* LIMPAR FILTROS */}

            {existemFiltros && (

              <Button
                type="button"
                variante="voltar"
                tamanho="sm"
                className="h-[46px] px-5 text-sm"
                onClick={limparFiltros}
              >

                Limpar filtros

              </Button>

            )}

          </div>

        </form>

        {/* ============================================
            ERRO NA CONSULTA
            ============================================ */}

        {erroApi && (

          <p
            role="alert"
            className="mb-8 text-sm text-red-800"
          >

            {erroApi}

          </p>

        )}

        {/* ============================================
            INDICADORES DO ESTOQUE ATUAL
            ============================================ */}

        <section
          className={`mb-10 grid gap-3 ${
            consultarBaseLocal
              ? "grid-cols-5"
              : "grid-cols-3"
          }`}
        >

          {indicadores.map(
            (indicador) => (

              <CardIndicador
                key={indicador.titulo}
                titulo={indicador.titulo}
                valor={indicador.valor}
                carregado={dadosCarregados}
              />

            )
          )}

        </section>

        {/* ============================================
            INDICADORES COMPLEMENTARES INDISPONÍVEIS
            ============================================ */}

        {!consultarBaseLocal && (

          <section className="mb-10 grid grid-cols-3 gap-3">

            {indicadoresIndisponiveis.map(
              (titulo) => (

                <CardIndicador
                  key={titulo}
                  titulo={titulo}
                  valor="—"
                  carregado={true}
                  cor="text-gray-400"
                />

              )
            )}

          </section>

        )}

        {/* ============================================
            REGISTROS POR PERÍODO DE ENTRADA
            ============================================ */}

        {!USAR_MOCK &&
          !consultarBaseLocal && (

            <section className="mb-10">

              <h2 className="mb-4 text-lg font-semibold text-azul-1">

                Registros por período de entrada

              </h2>

              <div className="grid grid-cols-3 gap-3">

                {indicadoresPorPeriodo.map(
                  (indicador) => (

                    <div
                      key={indicador.titulo}
                      className="flex min-h-[100px] flex-col justify-between bg-card p-5"
                    >

                      <h3 className="text-sm font-medium text-gray-800">

                        {indicador.titulo}

                      </h3>

                      <p className="text-3xl font-bold text-azul-1">

                        {dadosApiCarregados
                          ? indicador.valor
                          : "—"}

                      </p>

                    </div>

                  )
                )}

              </div>

              <p className="mt-3 text-xs text-gray-600">

                Considera o período de entrada das bolsas,
                independentemente do status selecionado.

              </p>

            </section>

          )}

        {/* ============================================
            GRÁFICOS DO RELATÓRIO
            ============================================ */}

        <section className="grid grid-cols-[1fr_2fr] gap-4">

          {/* ==========================================
              GRÁFICO DE ROSCA
              ========================================== */}

          <div className="rounded-lg bg-card px-5 py-7 shadow-sm">

            <h2 className="mb-6 text-center text-sm font-semibold text-preto">

              {consultarBaseLocal
                ? "Status das bolsas"
                : "Disponibilidade das bolsas"}

            </h2>

            {dadosCarregados ? (

              <>

                <GraficoRosca
                  segmentos={
                    segmentosGrafico
                  }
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

          {/* ==========================================
              GRÁFICO DE BARRAS
              ========================================== */}

          <div className="min-w-0 bg-card px-7 py-7">

            <h2 className="mb-6 text-sm font-semibold text-preto">

              {consultarBaseLocal
                ? "Estoque por tipo sanguíneo"
                : "Estoque atual por data de entrada"}

            </h2>

            <div className="mt-4">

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

        {/* ============================================
            ORIENTAÇÃO SOBRE DISPONIBILIDADE
            ============================================ */}

        {!USAR_MOCK &&
          !consultarBaseLocal && (

            <p className="mt-4 text-xs text-gray-600">

              A disponibilidade no estoque não substitui
              a avaliação clínica das bolsas.

            </p>

          )}

        {/* ============================================
            BOTÃO VOLTAR
            ============================================ */}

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
