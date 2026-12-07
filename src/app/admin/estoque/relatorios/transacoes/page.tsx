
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
  consultarTransacoesApi,
  calcularResumoTransacoesApi,
  agruparTransacoesPorTipoApi,
  transacaoCanceladaApi,
  STATUS_TRANSACAO,
} from "@/services/transacoesService";

import type {
  TransacaoApi,
} from "@/services/estoqueService";

// ======================================================
// BASE COMPARTILHADA DE BOLSAS
// ======================================================

import {
  obterDataHoje,
  converterDataParaUTC,
  TIPOS_SANGUINEOS,
} from "@/data/estoque/bolsas";

// ======================================================
// BASE COMPARTILHADA DE TRANSAÇÕES
// ======================================================

import {
  obterTransacoes,
  calcularResumoTransacoes,
  agruparTransacoesPorData,
  EVENTO_TRANSACOES_ALTERADAS,
  type Transacao,
} from "@/data/estoque/transacoes";

// ======================================================
// BASE COMPLEMENTAR DO MS2
// ======================================================

import {
  USAR_DADOS_DEMONSTRACAO_MS2,
  obterTransacoesDemonstracao,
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
  tipoSanguineo: string;
  tipoTransacao: string;
  status: string;
};

type EstadoRelatorioApi =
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

type SegmentoGrafico = {
  nome: string;
  cor: string;
  quantidade: number;
};

type DadosGraficoBarras = {
  rotulo: string;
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
  tipoSanguineo: "Todos",
  tipoTransacao: "Todos",
  status: "Todos",
};

const MILISSEGUNDOS_POR_DIA =
  24 * 60 * 60 * 1000;

const TIPOS_TRANSACAO_MOCK = [
  "Entrada por doação",
  "Saída para Hospital",
  "Saída por descarte",
];

// ======================================================
// IDENTIFICAÇÃO DO NAVEGADOR
//
// Evita acessar o sessionStorage durante
// a geração estática das páginas.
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
// FORMATAR DATA PARA APRESENTAÇÃO
// ======================================================

function formatarData(
  data: string
): string {
  const correspondencia =
    /^(\d{4})-(\d{2})-(\d{2})$/.exec(
      data
    );

  if (!correspondencia) {
    return "—";
  }

  const [, ano, mes, dia] =
    correspondencia;

  return `${dia}/${mes}/${ano}`;
}

// ======================================================
// NORMALIZAR TEXTO
// ======================================================

function normalizarTexto(
  valor: string
): string {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

// ======================================================
// VERIFICAR PERÍODO DAS TRANSAÇÕES
//
// Últimos 7, 30 ou 90 dias.
//
// Considera a data da transação e inclui
// o dia atual.
// ======================================================

function atendePeriodo(
  dataTransacao: string,
  dataReferencia: string,
  periodo: string
): boolean {
  if (periodo === "Todos") {
    return true;
  }

  if (
    !dataReferencia ||
    !dataTransacao
  ) {
    return false;
  }

  const referencia =
    converterDataParaUTC(
      dataReferencia
    );

  const data =
    converterDataParaUTC(
      dataTransacao
    );

  const diferencaDias =
    Math.floor(
      (referencia - data) /
      MILISSEGUNDOS_POR_DIA
    );

  return (
    diferencaDias >= 0 &&
    diferencaDias < Number(periodo)
  );
}

// ======================================================
// IDENTIFICAR TIPO DE TRANSAÇÃO RECEBIDO DA API
// ======================================================

function obterTipoTransacaoApi(
  transacao: TransacaoApi
): string {
  return (
    transacao.transacao_tipo?.trim() ||
    "Não informado"
  );
}

// ======================================================
// IDENTIFICAR STATUS DA TRANSAÇÃO
//
// Ativa não significa necessariamente uma
// transação concluída ou entregue.
// ======================================================

function obterStatusTransacaoApi(
  transacao: TransacaoApi
): string {
  if (
    transacaoCanceladaApi(
      transacao
    )
  ) {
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
// MS2 - ESTOQUE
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

  const raio = 75;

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
        aria-label={`Distribuição das transações. ${descricao}.`}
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

      <div className="mt-3 w-full max-w-[260px] space-y-3">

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
                title={`${segmento.quantidade} transação(ões)`}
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
// MS2 - ESTOQUE
// GRÁFICO DE BARRAS
//
// Preserva o layout e as cores originais.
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

  const limiteEixo =
    intervalo * 4;

  const escalaVertical = [
    limiteEixo,
    intervalo * 3,
    intervalo * 2,
    intervalo,
    0,
  ];

  const larguraMinima =
    dados.reduce(
      (largura, item) =>
        largura +
        Math.max(
          90,

          item.rotulo.length * 7
        ),

      0
    );

  if (dados.length === 0) {
    return (
      <div className="flex h-[280px] items-center justify-center text-center text-sm text-gray-600">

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
                      limiteEixo
                    ) * 100;

                  return (
                    <div
                      key={item.rotulo}
                      className="flex h-full min-w-0 flex-1 items-end justify-center"
                    >

                      <div
                        title={`${item.rotulo}: ${item.quantidade} transações`}
                        aria-label={`${item.rotulo}: ${item.quantidade} transações`}
                        className="relative w-full max-w-[46px] bg-[#14528F]"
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
                key={item.rotulo}
                title={item.rotulo}
                className="min-w-0 flex-1 break-words text-center text-xs font-medium text-preto"
              >

                {item.rotulo}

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
  complementar = false,
  indisponivel = false,
}: {
  titulo: string;
  valor: number | string;
  carregado: boolean;
  complementar?: boolean;
  indisponivel?: boolean;
}) {
  const classeValor =
    indisponivel

      ? "text-3xl font-bold text-gray-400"

      : complementar

        ? "text-3xl font-bold text-azul-1"

        : "text-4xl font-bold text-azul-2";

  return (
    <div className="flex min-h-[100px] flex-col justify-between bg-card p-5">

      <h2 className="text-sm font-medium text-gray-800">

        {titulo}

      </h2>

      <p className={classeValor}>

        {carregado
          ? valor
          : "—"}

      </p>

    </div>
  );
}

// ======================================================
// MS2 - ESTOQUE
// RELATÓRIO DE TRANSAÇÕES
//
// Preserva:
// - Autenticação JWT;
// - Consulta automática da API;
// - Filtros por período;
// - Filtros por tipo sanguíneo;
// - Filtros por tipo de transação;
// - Filtros por status;
// - Indicadores;
// - Gráfico de rosca;
// - Gráfico de barras;
// - Distribuição por tipo;
// - Navegação entre relatórios.
//
// Os conjuntos de dados permanecem separados.
// ======================================================

export default function RelatorioTransacoesPage() {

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
  //
  // Obtida diretamente no navegador.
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
  // CONSULTAR AUTOMATICAMENTE AS TRANSAÇÕES
  //
  // GET /transacoes
  //
  // Utiliza a autenticação JWT configurada
  // no serviço compartilhado api.ts.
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

        // EXECUTAR GET REAL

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
  // CONVERTER SNAPSHOT
  // ====================================================

  const transacoesMock =
    useMemo<Transacao[]>(
      () => {
        if (
          !USAR_MOCK ||
          !snapshotTransacoes
        ) {
          return [];
        }

        return JSON.parse(
          snapshotTransacoes
        ) as Transacao[];
      },

      [
        snapshotTransacoes,
      ]
    );

  // ====================================================
  // OBTER BASE COMPLEMENTAR CENTRALIZADA
  // ====================================================

  const transacoesDemonstracao =
    useMemo<Transacao[]>(
      () => {
        if (
          !USAR_DEMONSTRACAO ||
          !dataReferencia ||
          !possuiSessao
        ) {
          return [];
        }

        return obterTransacoesDemonstracao(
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

  const transacoesLocais =
    USAR_MOCK
      ? transacoesMock
      : transacoesDemonstracao;

  // ====================================================
  // OBTER REGISTROS RETORNADOS PELA API
  // ====================================================

  const transacoesApi =
    useMemo<TransacaoApi[]>(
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
  // IDENTIFICAR SITUAÇÃO DAS CONSULTAS
  // ====================================================

  const erroApi =
    !USAR_MOCK &&
    estadoApi.status === "erro"
      ? estadoApi.mensagem
      : null;

  const dadosApiCarregados =
    !USAR_MOCK &&
    possuiSessao &&
    estadoApi.status === "sucesso";

  const dadosLocaisCarregados =
    USAR_MOCK
      ? Boolean(
          dataReferencia &&
          snapshotTransacoes
        )
      : Boolean(
          USAR_DEMONSTRACAO &&
          dataReferencia &&
          possuiSessao
        );

  // ====================================================
  // SELECIONAR A BASE DO RELATÓRIO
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
  // ESTADOS DOS FILTROS
  // ====================================================

  const [
    periodo,
    setPeriodo,
  ] = useState(
    FILTROS_INICIAIS.periodo
  );

  const [
    tipoSanguineo,
    setTipoSanguineo,
  ] = useState(
    FILTROS_INICIAIS.tipoSanguineo
  );

  const [
    tipoTransacao,
    setTipoTransacao,
  ] = useState(
    FILTROS_INICIAIS.tipoTransacao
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
  // FILTRAR TRANSAÇÕES DA BASE LOCAL
  // ====================================================

  const transacoesLocaisFiltradas =
    useMemo(() => {
      if (
        !POSSUI_BASE_COMPLEMENTAR ||
        !dataReferencia
      ) {
        return [];
      }

      return transacoesLocais.filter(
        (transacao) => {
          const periodoValido =
            atendePeriodo(
              transacao.data,
              dataReferencia,
              filtros.periodo
            );

          const tipoSanguineoValido =
            filtros.tipoSanguineo === "Todos" ||

            transacao.bolsas.some(
              (bolsa) =>
                bolsa.tipoSanguineo ===
                filtros.tipoSanguineo
            ) ||

            (
              transacao.bolsas.length === 0 &&

              transacao.tipoSanguineo ===
                filtros.tipoSanguineo
            );

          const tipoTransacaoValido =
            filtros.tipoTransacao === "Todos" ||

            normalizarTexto(
              transacao.tipo
            ) ===

            normalizarTexto(
              filtros.tipoTransacao
            );

          const statusValido =
            filtros.status === "Todos" ||

            transacao.status ===
              filtros.status;

          return (
            periodoValido &&
            tipoSanguineoValido &&
            tipoTransacaoValido &&
            statusValido
          );
        }
      );

    }, [
      transacoesLocais,
      filtros,
      dataReferencia,
    ]);

  // ====================================================
  // IDENTIFICAR OS TIPOS DE TRANSAÇÃO DISPONÍVEIS
  // ====================================================

  const tiposTransacaoApi =
    useMemo(() => {
      const tipos =
        transacoesApi.map(
          obterTipoTransacaoApi
        );

      return Array.from(
        new Set(tipos)
      ).sort(
        (tipoA, tipoB) =>
          tipoA.localeCompare(
            tipoB,
            "pt-BR"
          )
      );

    }, [
      transacoesApi,
    ]);

  // ====================================================
  // SELECIONAR TIPOS DISPONÍVEIS
  // ====================================================

  const tiposDisponiveis =
    consultarBaseLocal
      ? TIPOS_TRANSACAO_MOCK
      : tiposTransacaoApi;

  // ====================================================
  // FILTRAR TRANSAÇÕES RETORNADAS PELA API
  //
  // Filtros suportados:
  // - Tipo de transação;
  // - Status.
  //
  // O contrato atual não fornece datas nem
  // tipos sanguíneos das transações.
  // ====================================================

  const transacoesApiFiltradas =
    useMemo(() => {
      if (
        USAR_MOCK ||

        filtros.periodo !== "Todos" ||

        filtros.tipoSanguineo !== "Todos"
      ) {
        return [];
      }

      return transacoesApi.filter(
        (transacao) => {
          const tipoValido =
            filtros.tipoTransacao === "Todos" ||

            normalizarTexto(
              obterTipoTransacaoApi(
                transacao
              )
            ) ===

            normalizarTexto(
              filtros.tipoTransacao
            );

          const statusValido =
            filtros.status === "Todos" ||

            obterStatusTransacaoApi(
              transacao
            ) === filtros.status;

          return (
            tipoValido &&
            statusValido
          );
        }
      );

    }, [
      transacoesApi,
      filtros.periodo,
      filtros.tipoSanguineo,
      filtros.tipoTransacao,
      filtros.status,
    ]);

  // ====================================================
  // CALCULAR INDICADORES DA BASE LOCAL
  // ====================================================

  const resumoLocal =
    useMemo(
      () =>
        calcularResumoTransacoes(
          transacoesLocaisFiltradas
        ),

      [
        transacoesLocaisFiltradas,
      ]
    );

  // ====================================================
  // CALCULAR INDICADORES DA API
  // ====================================================

  const resumoApi =
    useMemo(
      () =>
        calcularResumoTransacoesApi(
          transacoesApiFiltradas
        ),

      [
        transacoesApiFiltradas,
      ]
    );

  // ====================================================
  // GRÁFICO POR DATA
  // ====================================================

  const dadosGraficoLocal =
    useMemo<DadosGraficoBarras[]>(
      () =>
        agruparTransacoesPorData(
          transacoesLocaisFiltradas
        ).map(
          (item) => ({
            rotulo:
              formatarData(
                item.data
              ),

            quantidade:
              item.quantidade,
          })
        ),

      [
        transacoesLocaisFiltradas,
      ]
    );

  // ====================================================
  // GRÁFICO POR TIPO DE TRANSAÇÃO
  // ====================================================

  const dadosGraficoApi =
    useMemo<DadosGraficoBarras[]>(
      () =>
        agruparTransacoesPorTipoApi(
          transacoesApiFiltradas
        ).map(
          (item) => ({
            rotulo:
              item.tipo,

            quantidade:
              item.quantidade,
          })
        ),

      [
        transacoesApiFiltradas,
      ]
    );

  // ====================================================
  // INDICADORES PRINCIPAIS
  // ====================================================

  const indicadores: Indicador[] =
    consultarBaseLocal

      ? [
          {
            titulo:
              "Total de transações",

            valor:
              resumoLocal.total,
          },

          {
            titulo:
              "Entradas",

            valor:
              resumoLocal.entradas,
          },

          {
            titulo:
              "Saídas",

            valor:
              resumoLocal.saidas,
          },
        ]

      : [
          {
            titulo:
              "Total de transações",

            valor:
              resumoApi.total,
          },

          {
            titulo:
              "Transações ativas",

            valor:
              resumoApi.ativas,
          },

          {
            titulo:
              "Transações canceladas",

            valor:
              resumoApi.canceladas,
          },

          {
            titulo:
              "Outras transações",

            valor:
              resumoApi.outras,
          },
        ];

  // ====================================================
  // INDICADORES COMPLEMENTARES
  // ====================================================

  const indicadoresLocaisComplementares: Indicador[] = [
    {
      titulo:
        "Entregues",

      valor:
        resumoLocal.entregues,
    },

    {
      titulo:
        "Pendentes",

      valor:
        resumoLocal.pendentes,
    },

    {
      titulo:
        "Canceladas",

      valor:
        resumoLocal.canceladas,
    },
  ];

  // ====================================================
  // INDICADORES INDISPONÍVEIS NA API
  // ====================================================

  const indicadoresIndisponiveis = [
    "Total de transações de entrada",
    "Total de transações de saída",
  ];

  // ====================================================
  // SEGMENTOS DO GRÁFICO DE ROSCA
  // ====================================================

  const segmentosGrafico: SegmentoGrafico[] =
    consultarBaseLocal

      ? [
          {
            nome:
              "Entradas",

            cor:
              "#98D8E2",

            quantidade:
              resumoLocal.entradas,
          },

          {
            nome:
              "Saídas",

            cor:
              "#14528F",

            quantidade:
              resumoLocal.saidas,
          },
        ]

      : [
          {
            nome:
              "Ativas",

            cor:
              "#14528F",

            quantidade:
              resumoApi.ativas,
          },

          {
            nome:
              "Canceladas",

            cor:
              "#E52A37",

            quantidade:
              resumoApi.canceladas,
          },

          {
            nome:
              "Outras",

            cor:
              "#98D8E2",

            quantidade:
              resumoApi.outras,
          },
        ];

  // ====================================================
  // SELECIONAR DADOS DO GRÁFICO DE BARRAS
  // ====================================================

  const dadosGrafico =
    consultarBaseLocal
      ? dadosGraficoLocal
      : dadosGraficoApi;

  // ====================================================
  // QUANTIDADE DE REGISTROS APÓS OS FILTROS
  //
  // Utilizada somente para identificar resultados vazios.
  // ====================================================

  const quantidadeRegistros =
    consultarBaseLocal
      ? transacoesLocaisFiltradas.length
      : transacoesApiFiltradas.length;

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
      periodo:
        consultarBaseLocal
          ? periodo
          : "Todos",

      tipoSanguineo:
        consultarBaseLocal
          ? tipoSanguineo
          : "Todos",

      tipoTransacao,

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

    setTipoSanguineo(
      FILTROS_INICIAIS.tipoSanguineo
    );

    setTipoTransacao(
      FILTROS_INICIAIS.tipoTransacao
    );

    setStatus(
      FILTROS_INICIAIS.status
    );

    setFiltros(
      FILTROS_INICIAIS
    );
  }

  // ====================================================
  // ALTERAR BASE DO RELATÓRIO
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

    tipoSanguineo !== "Todos" ||

    tipoTransacao !== "Todos" ||

    status !== "Todos" ||

    filtros.periodo !== "Todos" ||

    filtros.tipoSanguineo !== "Todos" ||

    filtros.tipoTransacao !== "Todos" ||

    filtros.status !== "Todos";

  // ====================================================
  // ESTILOS DOS FILTROS
  // ====================================================

  const classeLabel =
    "mb-3 block text-lg font-semibold text-azul-1";

  const classeSelect =
    "w-full rounded-md border border-gray-300 " +
    "bg-card px-3 py-3 text-sm text-preto " +
    "disabled:cursor-not-allowed disabled:opacity-50";

  // ====================================================
  // PROTEGER A INTERFACE DURANTE A VERIFICAÇÃO
  // DA SESSÃO E O REDIRECIONAMENTO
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

        {/* ============================================
            SELEÇÃO DA BASE DO RELATÓRIO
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

                Transações cadastradas

              </option>

            </select>

          </div>

        )}

        {/* ============================================
            FILTROS DO RELATÓRIO

            Os quatro campos de seleção e os botões
            são apresentados na mesma linha.

            Mantém o padrão visual do Relatório de Estoque.
            ============================================ */}

        <form
          onSubmit={gerarRelatorio}
          className="mb-10 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-6"
        >

          {/* ==========================================
              PERÍODO
              ========================================== */}

          <div className="min-w-0">

            <label
              htmlFor="periodo"
              className={classeLabel}
            >

              Período

            </label>

            <select
              id="periodo"
              value={periodo}
              disabled={
                !consultarBaseLocal
              }
              onChange={(evento) =>
                setPeriodo(
                  evento.target.value
                )
              }
              className={classeSelect}
            >

              <option value="Todos">

                Todo o período

              </option>

              {consultarBaseLocal && (

                <>

                  <option value="7">

                    Últimos 7 dias

                  </option>

                  <option value="30">

                    Últimos 30 dias

                  </option>

                  <option value="90">

                    Últimos 90 dias

                  </option>

                </>

              )}

            </select>

          </div>

          {/* ==========================================
              TIPO SANGUÍNEO
              ========================================== */}

          <div className="min-w-0">

            <label
              htmlFor="tipoSanguineo"
              className={classeLabel}
            >

              Tipo sanguíneo

            </label>

            <select
              id="tipoSanguineo"
              value={tipoSanguineo}
              disabled={
                !consultarBaseLocal
              }
              onChange={(evento) =>
                setTipoSanguineo(
                  evento.target.value
                )
              }
              className={classeSelect}
            >

              <option value="Todos">

                Todos

              </option>

              {consultarBaseLocal &&

                TIPOS_SANGUINEOS.map(
                  (tipo) => (

                    <option
                      key={tipo}
                      value={tipo}
                    >

                      {tipo}

                    </option>

                  )
                )}

            </select>

          </div>

          {/* ==========================================
              TIPO DE TRANSAÇÃO
              ========================================== */}

          <div className="min-w-0">

            <label
              htmlFor="tipoTransacao"
              className={classeLabel}
            >

              Tipo de transação

            </label>

            <select
              id="tipoTransacao"
              value={tipoTransacao}
              disabled={
                !dadosCarregados
              }
              onChange={(evento) =>
                setTipoTransacao(
                  evento.target.value
                )
              }
              className={classeSelect}
            >

              <option value="Todos">

                Todos

              </option>

              {tipoTransacao !== "Todos" &&

                !tiposDisponiveis.includes(
                  tipoTransacao
                ) && (

                  <option value={tipoTransacao}>

                    {tipoTransacao}

                  </option>

                )}

              {tiposDisponiveis.map(
                (tipo) => (

                  <option
                    key={tipo}
                    value={tipo}
                  >

                    {tipo}

                  </option>

                )
              )}

            </select>

          </div>

          {/* ==========================================
              STATUS
              ========================================== */}

          <div className="min-w-0">

            <label
              htmlFor="status"
              className={classeLabel}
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
              className={classeSelect}
            >

              <option value="Todos">

                Todos

              </option>

              {consultarBaseLocal ? (

                <>

                  <option value="Entregue">

                    Entregue

                  </option>

                  <option value="Pendente">

                    Pendente

                  </option>

                </>

              ) : (

                <>

                  <option value="Ativa">

                    Ativa

                  </option>

                  <option value="Inativa">

                    Inativa

                  </option>

                  <option value="Não informado">

                    Não informado

                  </option>

                </>

              )}

              <option value="Cancelada">

                Cancelada

              </option>

            </select>

          </div>

          {/* ==========================================
              BOTÕES DO RELATÓRIO

              Alinhados horizontalmente aos filtros.
              ========================================== */}

          <div className="flex items-center gap-3">

            {/* GERAR RELATÓRIO */}

            <Button
              type="submit"
              variante="secundario"
              tamanho="sm"
              className="h-[46px] shrink-0 whitespace-nowrap px-5 text-sm"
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
                onClick={limparFiltros}
                className="h-[46px] shrink-0 whitespace-nowrap px-5 text-sm"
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
            INDICADORES PRINCIPAIS
            ============================================ */}

        <section
          className={`mb-10 grid gap-5 ${
            consultarBaseLocal
              ? "grid-cols-3"
              : "grid-cols-4"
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
            INDICADORES COMPLEMENTARES
            ============================================ */}

        {consultarBaseLocal && (

          <section className="mb-10 grid grid-cols-3 gap-5">

            {indicadoresLocaisComplementares.map(
              (indicador) => (

                <CardIndicador
                  key={indicador.titulo}
                  titulo={indicador.titulo}
                  valor={indicador.valor}
                  carregado={dadosCarregados}
                  complementar
                />

              )
            )}

          </section>

        )}

        {/* ============================================
            INDICADORES COMPLEMENTARES INDISPONÍVEIS
            ============================================ */}

        {!consultarBaseLocal && (

          <section className="mb-10 grid grid-cols-2 gap-5">

            {indicadoresIndisponiveis.map(
              (titulo) => (

                <CardIndicador
                  key={titulo}
                  titulo={titulo}
                  valor="—"
                  carregado={true}
                  complementar
                  indisponivel
                />

              )
            )}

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
                ? "Tipos de movimentação"
                : "Status das transações"}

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

                    Nenhuma transação encontrada.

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
                ? "Transações por período"
                : "Transações por tipo"}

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
            DISTRIBUIÇÃO DAS TRANSAÇÕES POR TIPO
            ============================================ */}

        {!consultarBaseLocal &&
          dadosApiCarregados && (

            <section className="mt-10">

              <h2 className="mb-5 text-lg font-semibold text-azul-1">

                Distribuição das transações por tipo

              </h2>

              <div className="overflow-x-auto bg-card">

                <table className="w-full border-collapse text-center text-sm">

                  {/* CABEÇALHO DA TABELA */}

                  <thead className="bg-[#D1E1F1] text-azul-1">

                    <tr>

                      <th className="px-4 py-3 text-left">

                        Tipo de transação

                      </th>

                      <th className="px-4 py-3">

                        Quantidade

                      </th>

                      <th className="px-4 py-3">

                        Participação

                      </th>

                    </tr>

                  </thead>

                  {/* REGISTROS */}

                  <tbody>

                    {dadosGraficoApi.map(
                      (item) => (

                        <tr
                          key={item.rotulo}
                          className="h-[60px] border-b border-gray-100 text-preto hover:bg-gray-50"
                        >

                          {/* TIPO */}

                          <td className="px-4 text-left font-medium">

                            {item.rotulo}

                          </td>

                          {/* QUANTIDADE */}

                          <td className="px-4 font-semibold">

                            {item.quantidade}

                          </td>

                          {/* PARTICIPAÇÃO */}

                          <td className="px-4 font-medium">

                            {resumoApi.total > 0
                              ? `${(
                                  (
                                    item.quantidade /
                                    resumoApi.total
                                  ) * 100
                                ).toFixed(1)}%`
                              : "—"}

                          </td>

                        </tr>

                      )
                    )}

                    {/* NENHUMA TRANSAÇÃO ENCONTRADA */}

                    {dadosGraficoApi.length === 0 && (

                      <tr>

                        <td
                          colSpan={3}
                          className="px-4 py-10 text-gray-600"
                        >

                          Nenhuma transação encontrada.

                        </td>

                      </tr>

                    )}

                  </tbody>

                </table>

              </div>

            </section>

          )}

        {/* ============================================
            ORIENTAÇÕES FUNCIONAIS
            ============================================ */}

        <div className="mt-4 space-y-1 text-xs text-gray-600">

          <p>

            Os indicadores representam quantidades de
            transações, não quantidades de bolsas
            movimentadas.

          </p>

          {!consultarBaseLocal && (

            <p>

              Uma transação ativa não representa,
              necessariamente, uma entrega hospitalar
              concluída.

            </p>

          )}

        </div>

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
// FIM - RELATÓRIO DE TRANSAÇÕES DO MS2 ESTOQUE
// ======================================================
