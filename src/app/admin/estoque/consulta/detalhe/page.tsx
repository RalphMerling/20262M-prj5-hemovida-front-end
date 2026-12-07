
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
  useRef,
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
// CONFIGURAÇÃO COMPARTILHADA DA API
// ======================================================

import {
  USAR_MOCK,
  ErroDeApi,
} from "@/services/api";

// ======================================================
// SERVIÇOS DE COMUNICAÇÃO COM A API
//
// GET    /estoque/:id
// GET    /estoque/:id/historico
// PUT    /estoque/:id/status
// DELETE /estoque/:id
// ======================================================

import {
  buscarEstoquePorIdApi,
  consultarHistoricoEstoqueApi,
  atualizarStatusEstoqueApi,
  excluirEstoqueApi,
  STATUS_ESTOQUE,
  type EstoqueApi,
  type HistoricoEstoqueApi,
  type StatusEstoqueApi,
} from "@/services/estoqueService";

// ======================================================
// BASE COMPARTILHADA DE BOLSAS
// ======================================================

import {
  obterDataHoje,
  formatarData,
  obterDataColetaBolsa,
  buscarBolsaPorId,
  type Bolsa,
  type StatusBolsa,
} from "@/data/estoque/bolsas";

// ======================================================
// BASE COMPARTILHADA DE TRANSAÇÕES
// ======================================================

import {
  obterEstoqueAtualizado,
  obterTransacoes,
  consultarHistoricoBolsa,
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
// CONFIGURAÇÃO INTERNA
//
// Preserva o consumo real da API.
//
// Os identificadores das diferentes origens
// são tratados separadamente.
//
// Somente registros reais podem ser enviados
// para operações de escrita no back-end.
// ======================================================

const USAR_DEMONSTRACAO =
  !USAR_MOCK &&
  USAR_DADOS_DEMONSTRACAO_MS2;

// ======================================================
// STATUS EXCLUSIVOS DA CONSULTA DE DETALHES
// ======================================================

type StatusBolsaDetalhada =
  | StatusBolsa
  | "Descartada"
  | "Entregue"
  | "Indisponível"
  | "Saída registrada";

// ======================================================
// DADOS COMPLETOS DA BOLSA
// ======================================================

type BolsaDetalhada = Omit<
  Bolsa,
  "status" | "coleta"
> & {
  coleta: string;
  status: StatusBolsaDetalhada;
};

// ======================================================
// DADOS APRESENTADOS NA INTERFACE
// ======================================================

type DadosBolsaDetalhada = {
  idEstoque?: string;
  idBolsa: string;
  tipo: string;
  volume: string;
  coleta: string;
  entrada: string;
  validade: string;
  saida?: string;
  status: StatusBolsaDetalhada;
  consultaHistorica: boolean;
};

// ======================================================
// DADOS APRESENTADOS NO HISTÓRICO
// ======================================================

type MovimentoDetalhado = {
  id: string;
  data: string;
  descricao: string;
  transacao: string;
  responsavel: string;
  destino?: string;
  situacao?: string;
};

// ======================================================
// ESTADOS DA CONSULTA REAL
// ======================================================

type EstadoDetalhesApi =
  | {
      status: "carregando";
    }
  | {
      status: "sucesso";
      estoque: EstoqueApi;
      historico: HistoricoEstoqueApi;
    }
  | {
      status: "erro";
      mensagem: string;
    }
  | {
      status: "nao-encontrado";
    }
  | {
      status: "excluido";
      idEstoque: number;
      idBolsa: number;
    };

// ======================================================
// CONTROLE DAS OPERAÇÕES DE ESCRITA
// ======================================================

type OperacaoEstoque =
  | "status"
  | "exclusao"
  | null;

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
// MONITORAR ALTERAÇÕES NA BASE LOCAL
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
// PERMISSÕES DO USUÁRIO
//
// A autorização definitiva permanece no back-end.
// ======================================================

function perfilAdministrador(
  perfil: string | undefined
): boolean {
  return perfil === "ADMIN";
}

function perfilPodeAlterarEstoque(
  perfil: string | undefined
): boolean {
  return (
    perfilAdministrador(perfil) ||
    perfil === "GESTOR_ESTOQUE"
  );
}

// ======================================================
// CORES DOS STATUS
// ======================================================

function corStatus(
  status: StatusBolsaDetalhada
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

    case "Descartada":
      return "bg-gray-200 text-gray-700";

    case "Entregue":
      return "bg-[#CCDEF4]";

    case "Indisponível":
      return "bg-gray-200";

    case "Saída registrada":
      return "bg-[#CCDEF4]";
  }
}

// ======================================================
// CAMPO DE CONSULTA
// ======================================================

function CampoConsulta({
  titulo,
  valor,
}: {
  titulo: string;
  valor: string;
}) {
  return (
    <div>

      <p className="mb-3 block text-xl font-semibold text-preto">
        {titulo}
      </p>

      <div className="min-h-10 rounded-md border border-gray-300 bg-card px-4 py-2 text-base font-medium text-preto">
        {valor}
      </div>

    </div>
  );
}

// ======================================================
// FORMATAR DATA RECEBIDA DA API
//
// Utiliza o horário do Rio de Janeiro.
// ======================================================

function formatarDataApi(
  valor: string
): string {
  const data = new Date(valor);

  if (!Number.isFinite(data.getTime())) {
    return "—";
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
// FORMATAR DATA DE MOVIMENTAÇÃO
//
// Preserva o dia original recebido da API.
// ======================================================

function formatarDataMovimentacaoApi(
  valor: string
): string {
  const correspondencia =
    /^(\d{4})-(\d{2})-(\d{2})/.exec(valor);

  if (!correspondencia) {
    return "—";
  }

  const [
    ,
    ano,
    mes,
    dia,
  ] = correspondencia;

  return `${dia}/${mes}/${ano}`;
}

// ======================================================
// VALIDAR IDENTIFICADOR NUMÉRICO
//
// Os IDs reais precisam ser inteiros positivos.
// ======================================================

function obterIdNumerico(
  id: string
): number | null {
  const valor = id.trim();

  if (!/^\d+$/.test(valor)) {
    return null;
  }

  const numero = Number(valor);

  if (
    !Number.isSafeInteger(numero) ||
    numero < 1 ||
    numero > 2147483647
  ) {
    return null;
  }

  return numero;
}

// ======================================================
// RECUPERAR DADOS COMPLETOS DA BOLSA
//
// Primeiro consulta o estoque.
//
// Caso a bolsa não esteja mais no estoque,
// procura uma transação de saída concluída.
// ======================================================

function localizarBolsaDetalhada(
  bolsas: readonly Bolsa[],
  transacoes: readonly Transacao[],
  id: string
): BolsaDetalhada | null {
  const idNormalizado = id
    .trim()
    .toUpperCase();

  const bolsaAtual =
    buscarBolsaPorId(
      bolsas,
      idNormalizado
    );

  if (bolsaAtual) {
    return {
      ...bolsaAtual,

      coleta:
        obterDataColetaBolsa(
          bolsaAtual
        ),
    };
  }

  const transacaoSaida = transacoes
    .filter(
      (transacao) =>
        transacao.status === "Entregue" &&

        transacao.movimentacao === "Saída" &&

        transacao.bolsas.some(
          (bolsa) =>
            bolsa.id === idNormalizado
        )
    )
    .sort(
      (a, b) =>
        b.data.localeCompare(a.data) ||

        b.id.localeCompare(
          a.id,
          "pt-BR",
          { numeric: true }
        )
    )[0];

  if (!transacaoSaida) {
    return null;
  }

  const bolsaHistorica =
    transacaoSaida.bolsas.find(
      (bolsa) =>
        bolsa.id === idNormalizado
    );

  if (!bolsaHistorica) {
    return null;
  }

  const status: StatusBolsaDetalhada =
    transacaoSaida.tipo === "Saída por descarte"
      ? "Descartada"
      : "Entregue";

  return {
    id: bolsaHistorica.id,

    tipo:
      bolsaHistorica.tipoSanguineo,

    volume:
      bolsaHistorica.volume,

    coleta:
      bolsaHistorica.coleta,

    entrada:
      bolsaHistorica.entrada,

    validade:
      bolsaHistorica.validade,

    status,
  };
}

// ======================================================
// CONVERTER BOLSA LOCAL PARA APRESENTAÇÃO
// ======================================================

function converterBolsaMock(
  bolsa: BolsaDetalhada
): DadosBolsaDetalhada {
  return {
    idBolsa: bolsa.id,

    tipo: bolsa.tipo,

    volume: String(
      bolsa.volume
    ),

    coleta: formatarData(
      bolsa.coleta
    ),

    entrada: formatarData(
      bolsa.entrada
    ),

    validade: formatarData(
      bolsa.validade
    ),

    status: bolsa.status,

    consultaHistorica:
      bolsa.status === "Descartada" ||
      bolsa.status === "Entregue",
  };
}

// ======================================================
// CONVERTER REGISTRO DA API PARA APRESENTAÇÃO
//
// Informações indisponíveis são representadas
// pelo símbolo "—".
// ======================================================

function converterBolsaApi(
  estoque: EstoqueApi
): DadosBolsaDetalhada {
  const possuiSaida =
    estoque.estoque_data_saida !== null;

  const status: StatusBolsaDetalhada =
    possuiSaida

      ? "Saída registrada"

      : estoque.estoque_status ===
          STATUS_ESTOQUE.DISPONIVEL

        ? "Disponível"

        : "Indisponível";

  return {
    idEstoque: String(
      estoque.estoque_id
    ),

    idBolsa: String(
      estoque.bolsa_id
    ),

    tipo: "—",

    volume: "—",

    coleta: "—",

    entrada: formatarDataApi(
      estoque.estoque_data_entrada
    ),

    validade: "—",

    saida:
      estoque.estoque_data_saida !== null

        ? formatarDataApi(
            estoque.estoque_data_saida
          )

        : "—",

    status,

    consultaHistorica:
      possuiSaida,
  };
}

// ======================================================
// VALIDAR FORMATO DO HISTÓRICO RECEBIDO
//
// O histórico precisa corresponder ao registro
// de estoque solicitado.
// ======================================================

function validarHistoricoApi(
  historico: HistoricoEstoqueApi,
  estoque: EstoqueApi
): void {
  if (
    !historico ||

    typeof historico !== "object" ||

    !historico.estoque ||

    historico.estoque.estoque_id !==
      estoque.estoque_id ||

    historico.estoque.bolsa_id !==
      estoque.bolsa_id ||

    !Array.isArray(
      historico.movimentacoes
    )
  ) {
    throw new ErroDeApi(
      502,

      "A API retornou um histórico de estoque inválido."
    );
  }

  const movimentacoesValidas =
    historico.movimentacoes.every(
      (movimento) =>
        movimento !== null &&

        typeof movimento === "object" &&

        Number.isSafeInteger(
          movimento.transacao_item_id
        ) &&

        Number.isSafeInteger(
          movimento.transacao_id
        ) &&

        movimento.estoque_id ===
          estoque.estoque_id &&

        movimento.bolsa_id ===
          estoque.bolsa_id &&

        typeof movimento.transacao_item_destino ===
          "string" &&

        typeof movimento.transacao_item_data_saida ===
          "string" &&

        Number.isFinite(
          Date.parse(
            movimento.transacao_item_data_saida
          )
        ) &&

        (
          movimento.transacao_item_status === 0 ||

          movimento.transacao_item_status === 1 ||

          movimento.transacao_item_status === null
        ) &&

        Boolean(
          movimento.transacao
        ) &&

        movimento.transacao.transacao_id ===
          movimento.transacao_id &&

        (
          movimento.transacao.transacao_tipo === null ||

          typeof movimento.transacao.transacao_tipo ===
            "string"
        )
    );

  if (!movimentacoesValidas) {
    throw new ErroDeApi(
      502,

      "A API retornou movimentações em formato inválido."
    );
  }
}

// ======================================================
// CONVERTER HISTÓRICO DA API PARA APRESENTAÇÃO
//
// Itens removidos permanecem no histórico.
//
// A remoção de um item não significa que a bolsa
// tenha sido devolvida ao estoque.
// ======================================================

function converterHistoricoApi(
  estoque: EstoqueApi,
  historico: HistoricoEstoqueApi
): MovimentoDetalhado[] {
  const entrada: MovimentoDetalhado = {
    id: `entrada-${estoque.estoque_id}`,

    data: formatarDataApi(
      estoque.estoque_data_entrada
    ),

    descricao:
      "Entrada no estoque",

    transacao: "—",

    responsavel: "—",

    destino: "Estoque",

    situacao: "Registrada",
  };

  const movimentacoes =
    historico.movimentacoes.map(
      (movimento): MovimentoDetalhado => {
        const situacao =
          movimento.transacao_item_status === 0

            ? "Removido"

            : movimento.transacao_item_status === 1

              ? "Ativo"

              : "—";

        const tipo =
          movimento.transacao.transacao_tipo?.trim();

        return {
          id:
            `movimento-${movimento.transacao_item_id}`,

          data:
            formatarDataMovimentacaoApi(
              movimento.transacao_item_data_saida
            ),

          descricao:
            tipo || "Saída do estoque",

          transacao: String(
            movimento.transacao_id
          ),

          responsavel: "—",

          destino:
            movimento.transacao_item_destino.trim() ||
            "—",

          situacao,
        };
      }
    );

  return [
    entrada,
    ...movimentacoes,
  ];
}

// ======================================================
// MS2 - ESTOQUE
// DETALHES DA BOLSA
//
// A interface mantém o layout original.
//
// A seleção da fonte dos dados acontece
// internamente.
//
// As operações PUT e DELETE são realizadas
// exclusivamente sobre registros reais.
// ======================================================

function DetalhesBolsa({
  id,
  origem,
}: {
  id: string;
  origem: string;
}) {

  // ====================================================
  // NAVEGAÇÃO
  // ====================================================

  const router = useRouter();

  // ====================================================
  // IDENTIFICAR ORIGEM DO REGISTRO
  // ====================================================

  const origemDemonstrativa =
    origem === "demonstracao";

  const registroDemonstrativo =
    USAR_DEMONSTRACAO &&
    origemDemonstrativa;

  const consultaAcademica =
    USAR_MOCK ||
    registroDemonstrativo;

  const consultaApi =
    !USAR_MOCK &&
    !origemDemonstrativa;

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
    Boolean(sessao?.token);

  const administrador =
    perfilAdministrador(
      sessao?.perfil
    );

  const podeAlterarEstoque =
    perfilPodeAlterarEstoque(
      sessao?.perfil
    );

  const usuarioEstoque = {
    nome: sessao?.nome ?? "",

    cargo: sessao

      ? CARGO_POR_PERFIL[sessao.perfil]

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
  // IDENTIFICADOR DO REGISTRO REAL
  // ====================================================

  const idEstoqueApi =
    consultaApi

      ? obterIdNumerico(id)

      : null;

  // ====================================================
  // ESTADOS DA CONSULTA REAL
  // ====================================================

  const [estadoApi, setEstadoApi] =
    useState<EstadoDetalhesApi>({
      status: "carregando",
    });

  const [
    versaoConsulta,
    setVersaoConsulta,
  ] = useState(0);

  // ====================================================
  // ESTADOS DAS OPERAÇÕES DE ESCRITA
  // ====================================================

  const [
    operacao,
    setOperacao,
  ] = useState<OperacaoEstoque>(null);

  const [
    erroOperacao,
    setErroOperacao,
  ] = useState("");

  const [
    mensagemOperacao,
    setMensagemOperacao,
  ] = useState("");

  const [
    revisarAntesDeRepetir,
    setRevisarAntesDeRepetir,
  ] = useState(false);

  // ====================================================
  // IMPEDIR OPERAÇÕES DUPLICADAS
  // ====================================================

  const travaOperacao =
    useRef(false);

  const ocupado =
    operacao !== null;

  // ====================================================
  // CONSULTAR AUTOMATICAMENTE OS REGISTROS REAIS
  //
  // GET /estoque/:id
  // GET /estoque/:id/historico
  // ====================================================

  useEffect(() => {
    if (
      !consultaApi ||

      !noNavegador ||

      !possuiSessao ||

      idEstoqueApi === null
    ) {
      return;
    }

    const idConsulta =
      idEstoqueApi;

    let consultaAtiva = true;

    async function carregarDetalhesApi() {
      try {

        // ==============================================
        // GET - DETALHES DO ESTOQUE
        // ==============================================

        const estoque =
          await buscarEstoquePorIdApi(
            idConsulta
          );

        if (!consultaAtiva) {
          return;
        }

        if (
          estoque.estoque_id !==
          idConsulta
        ) {
          throw new ErroDeApi(
            502,

            "A API retornou um registro diferente do solicitado."
          );
        }

        // ==============================================
        // GET - HISTÓRICO DO ESTOQUE
        // ==============================================

        const historico =
          await consultarHistoricoEstoqueApi(
            idConsulta
          );

        if (!consultaAtiva) {
          return;
        }

        validarHistoricoApi(
          historico,
          estoque
        );

        setEstadoApi({
          status: "sucesso",

          estoque,

          historico,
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

        // REGISTRO NÃO ENCONTRADO

        if (
          erro instanceof ErroDeApi &&
          erro.status === 404
        ) {
          setEstadoApi({
            status: "nao-encontrado",
          });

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
              "Você não possui permissão para consultar este registro.",
          });

          return;
        }

        // FALHA NA CONSULTA

        setEstadoApi({
          status: "erro",

          mensagem:
            "Não foi possível carregar os detalhes da bolsa. Atualize a página para tentar novamente.",
        });
      }
    }

    void carregarDetalhesApi();

    return () => {
      consultaAtiva = false;
    };

  }, [
    consultaApi,
    noNavegador,
    possuiSessao,
    idEstoqueApi,
    versaoConsulta,
    router,
  ]);

  // ====================================================
  // ATUALIZAÇÃO INTERNA DOS DADOS
  //
  // Utilizada automaticamente após operações
  // reais de alteração de status.
  // ====================================================

  function atualizarDadosApi() {
    if (
      !consultaApi ||

      travaOperacao.current ||

      estadoApi.status === "excluido"
    ) {
      return;
    }

    setEstadoApi({
      status: "carregando",
    });

    setVersaoConsulta(
      (versao) => versao + 1
    );
  }

  // ====================================================
  // REGISTRO DISPONÍVEL PARA OPERAÇÕES REAIS
  // ====================================================

  const registroReal =
    consultaApi &&

    possuiSessao &&

    estadoApi.status === "sucesso" &&

    estadoApi.estoque.estoque_id ===
      idEstoqueApi

      ? estadoApi.estoque

      : null;

  const possuiMovimentacoes =
    consultaApi &&

    estadoApi.status === "sucesso" &&

    estadoApi.historico.movimentacoes.length > 0;

  const possuiSaidaRegistrada =
    registroReal !== null &&

    registroReal.estoque_data_saida !== null;

  // ====================================================
  // REGRAS PARA ALTERAÇÃO DE STATUS
  //
  // ADMIN e GESTOR_ESTOQUE.
  //
  // Não permite alteração de bolsas com
  // saída registrada.
  // ====================================================

  const podeAlterarStatus =
    consultaApi &&

    registroReal !== null &&

    podeAlterarEstoque &&

    !possuiSaidaRegistrada;

  // ====================================================
  // REGRAS PARA EXCLUSÃO
  //
  // Somente ADMIN.
  //
  // Bloqueia registros com movimentações
  // associadas ou saída registrada.
  // ====================================================

  const podeExcluirRegistro =
    consultaApi &&

    registroReal !== null &&

    administrador &&

    !possuiMovimentacoes &&

    !possuiSaidaRegistrada;

  // ====================================================
  // IDENTIFICAR PRÓXIMO STATUS
  // ====================================================

  const proximoStatus: StatusEstoqueApi =
    registroReal?.estoque_status ===
      STATUS_ESTOQUE.DISPONIVEL

      ? STATUS_ESTOQUE.INDISPONIVEL

      : STATUS_ESTOQUE.DISPONIVEL;

  const descricaoProximoStatus =
    proximoStatus ===
      STATUS_ESTOQUE.DISPONIVEL

      ? "Disponível"

      : "Indisponível";

  // ====================================================
  // INICIAR OPERAÇÃO DE ESCRITA
  //
  // Revalida a sessão e as permissões.
  // ====================================================

  function iniciarOperacao(
    tipo: Exclude<
      OperacaoEstoque,
      null
    >
  ): boolean {

    if (
      !consultaApi ||

      travaOperacao.current ||

      revisarAntesDeRepetir ||

      estadoApi.status !== "sucesso" ||

      idEstoqueApi === null ||

      registroReal === null
    ) {
      return false;
    }

    if (
      tipo === "status" &&
      !podeAlterarStatus
    ) {
      return false;
    }

    if (
      tipo === "exclusao" &&
      !podeExcluirRegistro
    ) {
      return false;
    }

    const sessaoAtual =
      lerSessao();

    if (!sessaoAtual?.token) {
      router.replace(
        "/admin/login"
      );

      return false;
    }

    if (
      tipo === "status" &&

      !perfilPodeAlterarEstoque(
        sessaoAtual.perfil
      )
    ) {
      setErroOperacao(
        "Você não possui permissão para alterar este registro."
      );

      return false;
    }

    if (
      tipo === "exclusao" &&

      !perfilAdministrador(
        sessaoAtual.perfil
      )
    ) {
      setErroOperacao(
        "Você não possui permissão para excluir este registro."
      );

      return false;
    }

    travaOperacao.current = true;

    setOperacao(tipo);

    setErroOperacao("");

    setMensagemOperacao("");

    return true;
  }

  // ====================================================
  // FINALIZAR OPERAÇÃO
  // ====================================================

  function finalizarOperacao() {
    travaOperacao.current = false;

    setOperacao(null);
  }

  // ====================================================
  // TRATAR FALHAS DE ESCRITA
  //
  // Não repete automaticamente uma operação.
  //
  // Exige conferência antes de uma nova tentativa.
  // ====================================================

  function tratarFalhaOperacao(
    falha: unknown
  ) {
    setRevisarAntesDeRepetir(true);

    if (
      falha instanceof ErroDeApi &&

      falha.status === 401
    ) {
      router.replace(
        "/admin/login"
      );

      return;
    }

    if (
      falha instanceof ErroDeApi &&

      falha.status === 403
    ) {
      setErroOperacao(
        "Você não possui permissão para realizar esta operação."
      );

      return;
    }

    setErroOperacao(
      "Não foi possível confirmar a operação. Confira o registro antes de tentar novamente."
    );
  }

  // ====================================================
  // ALTERAR STATUS DO ESTOQUE
  //
  // PUT /estoque/:id/status
  //
  // 0 - Indisponível
  // 1 - Disponível
  // ====================================================

  async function alterarStatusEstoque() {
    if (
      !consultaApi ||

      !podeAlterarStatus ||

      registroReal === null ||

      ocupado ||

      revisarAntesDeRepetir
    ) {
      return;
    }

    const registroId =
      registroReal.estoque_id;

    const bolsaId =
      registroReal.bolsa_id;

    const novoStatus =
      proximoStatus;

    const descricao =
      descricaoProximoStatus;

    const confirmar = window.confirm(
      `Confirma a alteração do status da bolsa ${bolsaId} para ${descricao}?` +

      "\n\nA alteração modifica a disponibilidade no estoque, mas não confirma a aptidão clínica da bolsa."
    );

    if (
      !confirmar ||

      !iniciarOperacao("status")
    ) {
      return;
    }

    try {

      // ================================================
      // EXECUTAR PUT REAL
      // ================================================

      await atualizarStatusEstoqueApi(
        registroId,
        {
          estoque_status:
            novoStatus,
        }
      );

      setMensagemOperacao(
        "Status atualizado com sucesso."
      );

    } catch (falha) {

      tratarFalhaOperacao(
        falha
      );

    } finally {

      finalizarOperacao();

      // Atualiza os dados após a operação.

      atualizarDadosApi();
    }
  }

  // ====================================================
  // EXCLUIR REGISTRO DO ESTOQUE
  //
  // DELETE /estoque/:id
  //
  // Somente ADMIN.
  //
  // Não representa descarte ou entrega da bolsa.
  //
  // Depois do DELETE, realiza GET para confirmar
  // que o registro foi efetivamente excluído.
  // ====================================================

  async function excluirRegistroEstoque() {
    if (
      !consultaApi ||

      !podeExcluirRegistro ||

      registroReal === null ||

      ocupado ||

      revisarAntesDeRepetir
    ) {
      return;
    }

    const registroId =
      registroReal.estoque_id;

    const bolsaId =
      registroReal.bolsa_id;

    const confirmar = window.confirm(
      `Confirma a exclusão definitiva do registro ${registroId}, referente à bolsa ${bolsaId}?` +

      "\n\nEsta operação não poderá ser desfeita." +

      "\n\nNão utilize esta opção para registrar descarte ou entrega de bolsas."
    );

    if (
      !confirmar ||

      !iniciarOperacao("exclusao")
    ) {
      return;
    }

    let exclusaoAceita = false;

    try {

      // ================================================
      // EXECUTAR DELETE REAL
      // ================================================

      await excluirEstoqueApi(
        registroId
      );

      exclusaoAceita = true;

      // ================================================
      // CONFIRMAR EXCLUSÃO COM UMA NOVA CONSULTA
      // ================================================

      try {

        await buscarEstoquePorIdApi(
          registroId
        );

        throw new ErroDeApi(
          502,

          "O registro ainda foi encontrado após a exclusão."
        );

      } catch (falhaVerificacao) {

        if (
          falhaVerificacao instanceof ErroDeApi &&

          falhaVerificacao.status === 404
        ) {

          setEstadoApi({
            status: "excluido",

            idEstoque: registroId,

            idBolsa: bolsaId,
          });

          setMensagemOperacao(
            "Registro excluído com sucesso."
          );

          return;
        }

        throw falhaVerificacao;
      }

    } catch (falha) {

      if (
        falha instanceof ErroDeApi &&

        falha.status === 401
      ) {

        setRevisarAntesDeRepetir(true);

        router.replace(
          "/admin/login"
        );

        return;
      }

      if (exclusaoAceita) {

        setErroOperacao(
          "Não foi possível confirmar a exclusão. Consulte o estoque antes de tentar novamente."
        );

        setRevisarAntesDeRepetir(true);

      } else {

        tratarFalhaOperacao(
          falha
        );
      }

      finalizarOperacao();

      // Atualiza os dados após uma falha.

      atualizarDadosApi();

    } finally {

      finalizarOperacao();
    }
  }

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
  // OBTER ESTOQUE MOCK LOCAL
  // ====================================================

  const obterSnapshotBolsas =
    useCallback(
      () => {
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
      },

      [dataReferencia]
    );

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
    useMemo<Bolsa[]>(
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
  // OBTER TRANSAÇÕES MOCK LOCAIS
  // ====================================================

  const obterSnapshotTransacoes =
    useCallback(
      () => {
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
      },

      [dataReferencia]
    );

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
    useMemo<Transacao[]>(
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
  // OBTER BASE COMPLEMENTAR CENTRALIZADA
  // ====================================================

  const baseDemonstracao =
    useMemo(() => {
      if (
        !registroDemonstrativo ||

        !dataReferencia ||

        !possuiSessao
      ) {
        return null;
      }

      return obterBaseDemonstracao(
        dataReferencia
      );

    }, [
      registroDemonstrativo,
      dataReferencia,
      possuiSessao,
    ]);

  // ====================================================
  // SELECIONAR BASE DE BOLSAS
  //
  // Mantém estáveis as dependências dos hooks.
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
  // LOCALIZAR BOLSA
  // ====================================================

  const bolsaAcademica =
    useMemo(
      () => {
        if (!consultaAcademica) {
          return null;
        }

        return localizarBolsaDetalhada(
          bolsas,

          transacoes,

          id
        );
      },

      [
        consultaAcademica,
        bolsas,
        transacoes,
        id,
      ]
    );

  // ====================================================
  // OBTER HISTÓRICO DA BOLSA
  // ====================================================

  const historicoAcademico =
    useMemo<MovimentoDetalhado[]>(
      () => {
        if (!consultaAcademica) {
          return [];
        }

        return consultarHistoricoBolsa(
          transacoes,

          id.trim().toUpperCase()

        ).map(
          (movimento, indice) => ({
            id:
              `${movimento.transacao}-${indice}`,

            data: formatarData(
              movimento.data
            ),

            descricao:
              movimento.descricao,

            transacao:
              movimento.transacao,

            responsavel:
              movimento.responsavel,
          })
        );
      },

      [
        consultaAcademica,
        transacoes,
        id,
      ]
    );

  // ====================================================
  // SELECIONAR DADOS DA BOLSA
  //
  // Não utiliza dados locais como alternativa
  // a erros de comunicação com a API.
  // ====================================================

  const bolsa =
    useMemo<DadosBolsaDetalhada | null>(
      () => {
        if (consultaAcademica) {

          return bolsaAcademica

            ? converterBolsaMock(
                bolsaAcademica
              )

            : null;
        }

        if (
          !consultaApi ||

          !possuiSessao ||

          estadoApi.status !== "sucesso"
        ) {
          return null;
        }

        return converterBolsaApi(
          estadoApi.estoque
        );
      },

      [
        consultaAcademica,
        consultaApi,
        bolsaAcademica,
        estadoApi,
        possuiSessao,
      ]
    );

  // ====================================================
  // SELECIONAR HISTÓRICO
  // ====================================================

  const historico =
    useMemo<MovimentoDetalhado[]>(
      () => {
        if (consultaAcademica) {

          return historicoAcademico;
        }

        if (
          !consultaApi ||

          !possuiSessao ||

          estadoApi.status !== "sucesso"
        ) {
          return [];
        }

        return converterHistoricoApi(
          estadoApi.estoque,

          estadoApi.historico
        );
      },

      [
        consultaAcademica,
        consultaApi,
        historicoAcademico,
        estadoApi,
        possuiSessao,
      ]
    );

  // ====================================================
  // VERIFICAR CARREGAMENTO DA BASE MOCK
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

  const dadosDemonstracaoCarregados =
    Boolean(
      dataReferencia &&

      baseDemonstracao
    );

  // ====================================================
  // VERIFICAR CARREGAMENTO DOS DADOS
  // ====================================================

  const dadosAcademicosCarregados =
    USAR_MOCK

      ? dadosMockCarregados

      : dadosDemonstracaoCarregados;

  // ====================================================
  // IDENTIFICAR SITUAÇÃO DA CONSULTA
  // ====================================================

  const idInvalido =
    !id.trim() ||

    (
      consultaApi &&

      idEstoqueApi === null
    ) ||

    (
      !USAR_MOCK &&

      origemDemonstrativa &&

      !USAR_DEMONSTRACAO
    );

  const naoEncontrado =
    !idInvalido &&

    (
      consultaAcademica

        ? dadosAcademicosCarregados &&
          !bolsaAcademica

        : consultaApi &&
          possuiSessao &&
          estadoApi.status === "nao-encontrado"
    );

  const erroApi =
    consultaApi &&

    possuiSessao &&

    estadoApi.status === "erro"

      ? estadoApi.mensagem

      : null;

  const carregando =
    !idInvalido &&

    (
      consultaAcademica

        ? !dadosAcademicosCarregados

        : consultaApi &&
          possuiSessao &&
          estadoApi.status === "carregando"
    );

  const registroExcluido =
    consultaApi &&

    estadoApi.status === "excluido";

  // ====================================================
  // BLOQUEAR OPERAÇÕES DE ESCRITA
  // ====================================================

  const operacoesBloqueadas =
    !consultaApi ||

    ocupado ||

    revisarAntesDeRepetir ||

    estadoApi.status !== "sucesso";

  // ====================================================
  // PROTEGER INTERFACE DURANTE VERIFICAÇÃO DA SESSÃO
  //
  // Todos os hooks são executados antes deste retorno.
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
  //
  // Preserva o layout original do Figma.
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

      <main className="flex min-w-0 flex-1 flex-col px-12 py-12">

        {/* ============================================
            TÍTULO E SETA VOLTAR
            ============================================ */}

        <div className="mb-10 flex items-center gap-5">

          {ocupado ? (

            <span
              aria-hidden="true"
              className="cursor-not-allowed text-4xl text-gray-400"
            >
              ←
            </span>

          ) : (

            <Link
              href="/admin/estoque/consulta"

              aria-label="Voltar para a lista de estoque"

              className="text-4xl text-preto hover:text-azul-1"
            >
              ←
            </Link>

          )}

          <h1 className="text-2xl font-bold text-azul-1">

            Consulta de item de estoque

          </h1>

        </div>

        {/* ============================================
            IDENTIFICADOR INVÁLIDO
            ============================================ */}

        {idInvalido && (

          <div
            role="alert"

            className="mb-8 rounded-md bg-[#FFF0D4] px-5 py-4 text-sm text-azul-1"
          >

            Selecione uma bolsa na consulta de estoque.

          </div>

        )}

        {/* ============================================
            CARREGAMENTO
            ============================================ */}

        {carregando && (

          <div
            role="status"

            className="mb-8 rounded-md bg-card px-5 py-4 text-sm text-azul-1"
          >

            Carregando...

          </div>

        )}

        {/* ============================================
            REGISTRO NÃO ENCONTRADO
            ============================================ */}

        {naoEncontrado && (

          <div
            role="alert"

            className="mb-8 rounded-md bg-[#FFF0D4] px-5 py-4 text-sm text-azul-1"
          >

            <p className="font-semibold">

              Bolsa não encontrada.

            </p>

            <p className="mt-2">

              Retorne à consulta de estoque.

            </p>

          </div>

        )}

        {/* ============================================
            ERRO NA CONSULTA
            ============================================ */}

        {erroApi && (

          <div
            role="alert"

            className="mb-8 rounded-md bg-[#F9D4D8] px-5 py-4 text-sm text-red-800"
          >

            {erroApi}

          </div>

        )}

        {/* ============================================
            ERRO DA OPERAÇÃO
            ============================================ */}

        {consultaApi &&
          erroOperacao && (

            <div
              role="alert"

              className="mb-8 rounded-md bg-[#F9D4D8] px-5 py-4 text-sm text-red-800"
            >

              {erroOperacao}

            </div>

          )}

        {/* ============================================
            CONFIRMAÇÃO DE ALTERAÇÃO
            ============================================ */}

        {consultaApi &&
          mensagemOperacao &&
          !registroExcluido && (

            <div
              role="status"

              className="mb-8 rounded-md bg-[#D0EEE8] px-5 py-4 text-sm font-semibold text-azul-1"
            >

              {mensagemOperacao}

            </div>

          )}

        {/* ============================================
            CONFIRMAÇÃO DE EXCLUSÃO
            ============================================ */}

        {consultaApi &&
          estadoApi.status === "excluido" && (

            <section
              role="status"

              className="mb-10 rounded-md border border-gray-300 bg-card p-8"
            >

              <h2 className="mb-5 text-xl font-bold text-azul-1">

                Registro excluído com sucesso.

              </h2>

              <div className="grid grid-cols-2 gap-6">

                <CampoConsulta
                  titulo="ID do estoque"

                  valor={String(
                    estadoApi.idEstoque
                  )}
                />

                <CampoConsulta
                  titulo="ID da bolsa"

                  valor={String(
                    estadoApi.idBolsa
                  )}
                />

              </div>

            </section>

          )}

        {/* ============================================
            CONFERÊNCIA APÓS FALHA DE OPERAÇÃO
            ============================================ */}

        {consultaApi &&
          possuiSessao &&
          revisarAntesDeRepetir &&
          !registroExcluido && (

            <div className="mb-8 rounded-md border border-[#E8D09E] bg-[#FFF0D4] px-5 py-4 text-sm text-azul-1">

              <p className="font-semibold">

                Confira o resultado da operação antes de tentar novamente.

              </p>

              <div className="mt-4 flex items-center gap-3">

                <ButtonLink
                  href="/admin/estoque/consulta"

                  variante="voltar"

                  tamanho="sm"
                >

                  Consultar estoque

                </ButtonLink>

                {estadoApi.status === "sucesso" && (

                  <Button
                    type="button"

                    variante="suave"

                    tamanho="sm"

                    disabled={ocupado}

                    onClick={() => {
                      setRevisarAntesDeRepetir(false);

                      setErroOperacao("");
                    }}
                  >

                    Conferi o registro

                  </Button>

                )}

              </div>

            </div>

          )}

        {/* ============================================
            DADOS DA BOLSA
            ============================================ */}

        {bolsa &&
          !idInvalido && (

            <>

              {/* ======================================
                  STATUS DA BOLSA
                  ====================================== */}

              <div className="mb-12 flex justify-end">

                <span
                  title={
                    consultaApi &&

                    bolsa.status === "Disponível"

                      ? "Disponibilidade no estoque. Não confirma aptidão clínica."

                      : undefined
                  }

                  className={`rounded-full px-7 py-2 text-sm font-semibold ${
                    bolsa.status === "Descartada"

                      ? "text-gray-700"

                      : "text-azul-1"

                  } ${corStatus(bolsa.status)}`}
                >

                  {bolsa.status}

                </span>

              </div>

              {/* ======================================
                  CONSULTA HISTÓRICA
                  ====================================== */}

              {bolsa.consultaHistorica && (

                <div
                  role="status"

                  className="mb-10 rounded-md border border-gray-300 bg-card px-5 py-3"
                >

                  <p className="text-sm font-semibold text-azul-1">

                    Consulta histórica

                  </p>

                  <p className="mt-1 text-sm text-preto">

                    {bolsa.status === "Descartada"

                      ? "Esta bolsa foi descartada e não faz mais parte do estoque atual."

                      : bolsa.status === "Entregue"

                        ? "Esta bolsa foi entregue a um hospital e não faz mais parte do estoque atual."

                        : "Esta bolsa possui uma saída registrada e não faz mais parte do estoque atual."}

                  </p>

                </div>

              )}

              {/* ======================================
                  CAMPOS DA BOLSA
                  ====================================== */}

              <section className="grid grid-cols-3 gap-x-16 gap-y-16 px-2">

                {/* ID DO ESTOQUE */}

                {consultaApi &&
                  bolsa.idEstoque && (

                    <CampoConsulta
                      titulo="ID do estoque"

                      valor={bolsa.idEstoque}
                    />

                  )}

                {/* ID DA BOLSA */}

                <CampoConsulta
                  titulo="ID da bolsa"

                  valor={bolsa.idBolsa}
                />

                {/* TIPO SANGUÍNEO */}

                <CampoConsulta
                  titulo="Tipo sanguíneo"

                  valor={bolsa.tipo}
                />

                {/* VOLUME */}

                <CampoConsulta
                  titulo="Volume (mL)"

                  valor={bolsa.volume}
                />

                {/* DATA DA COLETA */}

                <CampoConsulta
                  titulo="Data da coleta"

                  valor={bolsa.coleta}
                />

                {/* DATA DE VALIDADE */}

                <CampoConsulta
                  titulo="Data de validade"

                  valor={bolsa.validade}
                />

                {/* ENTRADA NO ESTOQUE */}

                <CampoConsulta
                  titulo="Entrada no estoque"

                  valor={bolsa.entrada}
                />

                {/* SAÍDA DO ESTOQUE */}

                {consultaApi && (

                  <CampoConsulta
                    titulo="Saída do estoque"

                    valor={bolsa.saida ?? "—"}
                  />

                )}

              </section>

              {/* ======================================
                  HISTÓRICO DE MOVIMENTAÇÕES
                  ====================================== */}

              <section className="mt-24 px-2">

                <h2 className="mb-8 text-xl font-bold text-preto">

                  Histórico de movimentações

                </h2>

                <div className="overflow-x-auto bg-card">

                  <table className="w-full border-collapse text-center text-sm">

                    {/* CABEÇALHO */}

                    <thead className="bg-[#D1E1F1] text-azul-1">

                      <tr>

                        <th className="px-4 py-3">

                          Data

                        </th>

                        <th className="px-4 py-3">

                          Movimentação

                        </th>

                        <th className="px-4 py-3">

                          Transação

                        </th>

                        {consultaApi && (

                          <th className="px-4 py-3">

                            Destino

                          </th>

                        )}

                        <th className="px-4 py-3">

                          Responsável

                        </th>

                        {consultaApi && (

                          <th className="px-4 py-3">

                            Situação

                          </th>

                        )}

                      </tr>

                    </thead>

                    {/* REGISTROS DO HISTÓRICO */}

                    <tbody>

                      {historico.map(
                        (movimento) => (

                          <tr
                            key={movimento.id}

                            className="h-16 border-b border-gray-100 text-preto"
                          >

                            {/* DATA */}

                            <td className="px-4 font-medium">

                              {movimento.data}

                            </td>

                            {/* MOVIMENTAÇÃO */}

                            <td className="px-4 font-medium">

                              {movimento.descricao}

                            </td>

                            {/* TRANSAÇÃO */}

                            <td className="px-4 font-medium">

                              {USAR_MOCK ? (

                                <Link
                                  href={`/admin/estoque/transacoes/detalhe?id=${encodeURIComponent(
                                    movimento.transacao
                                  )}`}

                                  aria-label={`Consultar transação ${movimento.transacao}`}

                                  title={`Consultar ${movimento.transacao}`}

                                  className="font-semibold text-azul-1 hover:underline"
                                >

                                  {movimento.transacao}

                                </Link>

                              ) : (

                                <span className="font-semibold">

                                  {movimento.transacao}

                                </span>

                              )}

                            </td>

                            {/* DESTINO */}

                            {consultaApi && (

                              <td className="px-4 font-medium">

                                {movimento.destino ?? "—"}

                              </td>

                            )}

                            {/* RESPONSÁVEL */}

                            <td className="px-4 font-medium">

                              {movimento.responsavel}

                            </td>

                            {/* SITUAÇÃO */}

                            {consultaApi && (

                              <td className="px-4 font-medium">

                                <span
                                  className={`inline-block rounded-full px-3 py-2 text-xs font-semibold text-azul-1 ${
                                    movimento.situacao === "Removido"

                                      ? "bg-gray-200"

                                      : !movimento.situacao ||
                                        movimento.situacao === "—"

                                        ? "bg-gray-100"

                                        : "bg-[#D0EEE8]"
                                  }`}
                                >

                                  {movimento.situacao ?? "—"}

                                </span>

                              </td>

                            )}

                          </tr>

                        )
                      )}

                      {/* NENHUMA MOVIMENTAÇÃO */}

                      {historico.length === 0 && (

                        <tr>

                          <td
                            colSpan={
                              consultaApi ? 6 : 4
                            }

                            className="px-4 py-12 text-gray-600"
                          >

                            Nenhuma movimentação encontrada.

                          </td>

                        </tr>

                      )}

                    </tbody>

                  </table>

                </div>

              </section>

            </>

          )}

        {/* ============================================
            BOTÕES DE OPERAÇÃO
            ============================================ */}

        <div className="mt-auto flex flex-wrap items-center justify-end gap-5 pt-20">

          {/* ==========================================
              ALTERAR STATUS
              ========================================== */}

          {consultaApi &&
            podeAlterarStatus && (

              <Button
                type="button"

                variante="secundario"

                tamanho="md"

                className="min-w-40"

                disabled={operacoesBloqueadas}

                onClick={() =>
                  void alterarStatusEstoque()
                }
              >

                {operacao === "status"

                  ? "Atualizando..."

                  : proximoStatus ===
                      STATUS_ESTOQUE.DISPONIVEL

                    ? "Tornar disponível"

                    : "Tornar indisponível"}

              </Button>

            )}

          {/* ==========================================
              EXCLUIR REGISTRO
              ========================================== */}

          {consultaApi &&
            podeExcluirRegistro && (

              <Button
                type="button"

                variante="cancelar"

                tamanho="md"

                className="min-w-40"

                disabled={operacoesBloqueadas}

                onClick={() =>
                  void excluirRegistroEstoque()
                }
              >

                {operacao === "exclusao"

                  ? "Excluindo..."

                  : "Excluir registro"}

              </Button>

            )}

          {/* ==========================================
              BOTÃO VOLTAR
              ========================================== */}

          {ocupado ? (

            <Button
              type="button"

              variante="voltar"

              tamanho="md"

              className="min-w-32"

              disabled
            >

              Voltar

            </Button>

          ) : (

            <ButtonLink
              href="/admin/estoque/consulta"

              variante="voltar"

              tamanho="md"

              className="min-w-32"
            >

              {registroExcluido

                ? "Voltar ao estoque"

                : "Voltar"}

            </ButtonLink>

          )}

        </div>

      </main>

    </div>
  );
}

// ======================================================
// IDENTIFICAR PARÂMETROS RECEBIDOS PELA URL
//
// A propriedade key reinicia os estados da página
// quando o identificador ou a origem são alterados.
// ======================================================

function DetalhesBolsaComParametros() {
  const parametros =
    useSearchParams();

  const id =
    parametros.get("id") ?? "";

  const origem =
    parametros.get("origem") ?? "";

  return (
    <DetalhesBolsa
      key={`${origem}:${id}`}

      id={id}

      origem={origem}
    />
  );
}

// ======================================================
// SUSPENSE NECESSÁRIO PARA EXPORTAÇÃO ESTÁTICA
// ======================================================

export default function DetalhesBolsaPage() {
  return (
    <Suspense fallback={null}>

      <DetalhesBolsaComParametros />

    </Suspense>
  );
}

// ======================================================
// FIM - DETALHES DA BOLSA DO MS2 ESTOQUE
// ======================================================
