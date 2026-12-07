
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
// Serviços de comunicação com a API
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
// Base compartilhada de bolsas simuladas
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
// Base compartilhada de transações simuladas
// ======================================================

import {
  obterEstoqueAtualizado,
  obterTransacoes,
  consultarHistoricoBolsa,
  EVENTO_TRANSACOES_ALTERADAS,
  type Transacao,
} from "@/data/estoque/transacoes";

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
// DADOS DA BOLSA SIMULADA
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
// MONITORAR ALTERAÇÕES NA BASE SIMULADA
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
// FORMATAR DATA E HORA RECEBIDAS DA API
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
// FORMATAR CAMPO DATE
//
// Preserva o dia original da movimentação.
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
// RECUPERAR DADOS COMPLETOS DA BOLSA SIMULADA
//
// Primeiro consulta o estoque atualizado.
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

  const bolsaAtual = buscarBolsaPorId(
    bolsas,
    idNormalizado
  );

  if (bolsaAtual) {
    return {
      ...bolsaAtual,
      coleta: obterDataColetaBolsa(bolsaAtual),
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
    tipo: bolsaHistorica.tipoSanguineo,
    volume: bolsaHistorica.volume,
    coleta: bolsaHistorica.coleta,
    entrada: bolsaHistorica.entrada,
    validade: bolsaHistorica.validade,
    status,
  };
}

// ======================================================
// CONVERTER BOLSA SIMULADA PARA APRESENTAÇÃO
// ======================================================

function converterBolsaMock(
  bolsa: BolsaDetalhada
): DadosBolsaDetalhada {
  return {
    idBolsa: bolsa.id,
    tipo: bolsa.tipo,
    volume: String(bolsa.volume),
    coleta: formatarData(bolsa.coleta),
    entrada: formatarData(bolsa.entrada),
    validade: formatarData(bolsa.validade),
    status: bolsa.status,

    consultaHistorica:
      bolsa.status === "Descartada" ||
      bolsa.status === "Entregue",
  };
}

// ======================================================
// CONVERTER REGISTRO REAL PARA APRESENTAÇÃO
//
// Informações indisponíveis são representadas
// pelo símbolo "—".
//
// Não utiliza dados fictícios.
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
    idEstoque: String(estoque.estoque_id),
    idBolsa: String(estoque.bolsa_id),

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
    consultaHistorica: possuiSaida,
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
    !Array.isArray(historico.movimentacoes)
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

        Boolean(movimento.transacao) &&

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
// CONVERTER HISTÓRICO REAL PARA APRESENTAÇÃO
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

    descricao: "Entrada no estoque",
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
          id: `movimento-${movimento.transacao_item_id}`,

          data: formatarDataMovimentacaoApi(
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
// MODO MOCK:
// Consulta o estoque simulado e suas transações.
//
// MODO REAL:
// GET    /estoque/:id
// GET    /estoque/:id/historico
// PUT    /estoque/:id/status
// DELETE /estoque/:id
//
// A comunicação acontece de forma transparente.
//
// Nenhuma mensagem técnica é apresentada ao usuário.
// ======================================================

function DetalhesBolsa({
  id,
}: {
  id: string;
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

  const administrador =
    perfilAdministrador(sessao?.perfil);

  const podeAlterarEstoque =
    perfilPodeAlterarEstoque(sessao?.perfil);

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
  // IDENTIFICADOR DO REGISTRO
  // ====================================================

  const idEstoqueApi = USAR_MOCK
    ? null
    : obterIdNumerico(id);

  // ====================================================
  // ESTADOS DA CONSULTA REAL
  // ====================================================

  const [estadoApi, setEstadoApi] =
    useState<EstadoDetalhesApi>({
      status: "carregando",
    });

  const [versaoConsulta, setVersaoConsulta] =
    useState(0);

  // ====================================================
  // ESTADOS DAS OPERAÇÕES DE ESCRITA
  // ====================================================

  const [operacao, setOperacao] =
    useState<OperacaoEstoque>(null);

  const [erroOperacao, setErroOperacao] =
    useState("");

  const [mensagemOperacao, setMensagemOperacao] =
    useState("");

  const [
    revisarAntesDeRepetir,
    setRevisarAntesDeRepetir,
  ] = useState(false);

  // Impede operações duplicadas.

  const travaOperacao = useRef(false);

  const ocupado =
    operacao !== null;

  // ====================================================
  // CONSULTAR AUTOMATICAMENTE OS DADOS
  //
  // GET /estoque/:id
  // GET /estoque/:id/historico
  // ====================================================

  useEffect(() => {
    if (
      USAR_MOCK ||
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
        const estoque =
          await buscarEstoquePorIdApi(
            idConsulta
          );

        if (!consultaAtiva) {
          return;
        }

        if (
          estoque.estoque_id !== idConsulta
        ) {
          throw new ErroDeApi(
            502,
            "A API retornou um registro diferente do solicitado."
          );
        }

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
          router.replace("/admin/login");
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
    noNavegador,
    possuiSessao,
    idEstoqueApi,
    versaoConsulta,
    router,
  ]);

  // ====================================================
  // ATUALIZAÇÃO INTERNA DOS DADOS
  //
  // Utilizada automaticamente após operações.
  //
  // Não existe botão de atualização na interface.
  // ====================================================

  function atualizarDadosApi() {
    if (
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
  // REGISTRO DISPONÍVEL PARA OPERAÇÕES
  // ====================================================

  const registroReal =
    !USAR_MOCK &&
    possuiSessao &&
    estadoApi.status === "sucesso"
      ? estadoApi.estoque
      : null;

  const possuiMovimentacoes =
    estadoApi.status === "sucesso" &&
    estadoApi.historico.movimentacoes.length > 0;

  const possuiSaidaRegistrada =
    registroReal !== null &&
    registroReal.estoque_data_saida !== null;

  // ====================================================
  // REGRAS PARA ALTERAÇÃO DE STATUS
  // ====================================================

  const podeAlterarStatus =
    registroReal !== null &&
    podeAlterarEstoque &&
    !possuiSaidaRegistrada;

  // ====================================================
  // REGRAS PARA EXCLUSÃO
  //
  // Somente ADMIN.
  //
  // Bloqueia exclusão de registros com movimentações
  // associadas ou saída registrada.
  // ====================================================

  const podeExcluirRegistro =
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
  // ====================================================

  function iniciarOperacao(
    tipo: Exclude<OperacaoEstoque, null>
  ): boolean {
    if (
      USAR_MOCK ||
      travaOperacao.current ||
      revisarAntesDeRepetir ||
      estadoApi.status !== "sucesso" ||
      idEstoqueApi === null
    ) {
      return false;
    }

    const sessaoAtual = lerSessao();

    if (!sessaoAtual?.token) {
      router.replace("/admin/login");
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
  // TRATAR FALHA DE ESCRITA
  //
  // Não repete automaticamente uma operação.
  //
  // Exige conferência do resultado antes de permitir
  // uma nova tentativa.
  // ====================================================

  function tratarFalhaOperacao(
    falha: unknown
  ) {
    setRevisarAntesDeRepetir(true);

    if (
      falha instanceof ErroDeApi &&
      falha.status === 401
    ) {
      router.replace("/admin/login");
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
  // ALTERAR STATUS
  //
  // PUT /estoque/:id/status
  //
  // 0 - Indisponível
  // 1 - Disponível
  // ====================================================

  async function alterarStatusEstoque() {
    if (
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
      await atualizarStatusEstoqueApi(
        registroId,
        {
          estoque_status: novoStatus,
        }
      );

      setMensagemOperacao(
        "Status atualizado com sucesso."
      );

    } catch (falha) {

      tratarFalhaOperacao(falha);

    } finally {

      finalizarOperacao();

      // Atualiza automaticamente os dados após o PUT.

      atualizarDadosApi();
    }
  }

  // ====================================================
  // EXCLUIR REGISTRO
  //
  // DELETE /estoque/:id
  //
  // Somente administrador.
  //
  // Não representa descarte ou entrega da bolsa.
  // ====================================================

  async function excluirRegistroEstoque() {
    if (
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
        router.replace("/admin/login");
        return;
      }

      if (exclusaoAceita) {
        setErroOperacao(
          "Não foi possível confirmar a exclusão. Consulte o estoque antes de tentar novamente."
        );

        setRevisarAntesDeRepetir(true);

      } else {

        tratarFalhaOperacao(falha);
      }

      finalizarOperacao();

      // Atualização automática após falha.

      atualizarDadosApi();

    } finally {

      finalizarOperacao();
    }
  }

  // ====================================================
  // DATA DE REFERÊNCIA DA SIMULAÇÃO
  // ====================================================

  const dataReferencia = useSyncExternalStore(
    inscreverNavegador,
    obterDataHoje,
    obterSnapshotServidor
  );

  // ====================================================
  // OBTER ESTOQUE SIMULADO
  // ====================================================

  const obterSnapshotBolsas = useCallback(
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

  const snapshotBolsas = useSyncExternalStore(
    inscreverTransacoes,
    obterSnapshotBolsas,
    obterSnapshotServidor
  );

  // ====================================================
  // CONVERTER SNAPSHOT DAS BOLSAS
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
  // OBTER TRANSAÇÕES SIMULADAS
  // ====================================================

  const obterSnapshotTransacoes = useCallback(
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

  const snapshotTransacoes = useSyncExternalStore(
    inscreverTransacoes,
    obterSnapshotTransacoes,
    obterSnapshotServidor
  );

  // ====================================================
  // CONVERTER SNAPSHOT DAS TRANSAÇÕES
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
  // LOCALIZAR A BOLSA SIMULADA
  // ====================================================

  const bolsaMock = useMemo(
    () => {
      if (!USAR_MOCK) {
        return null;
      }

      return localizarBolsaDetalhada(
        bolsas,
        transacoes,
        id
      );
    },
    [
      bolsas,
      transacoes,
      id,
    ]
  );

  // ====================================================
  // HISTÓRICO SIMULADO
  // ====================================================

  const historicoMock = useMemo<MovimentoDetalhado[]>(
    () => {
      if (!USAR_MOCK) {
        return [];
      }

      return consultarHistoricoBolsa(
        transacoes,
        id.trim().toUpperCase()
      ).map(
        (movimento, indice) => ({
          id: `${movimento.transacao}-${indice}`,

          data: formatarData(
            movimento.data
          ),

          descricao: movimento.descricao,
          transacao: movimento.transacao,
          responsavel: movimento.responsavel,
        })
      );
    },
    [
      transacoes,
      id,
    ]
  );

  // ====================================================
  // SELECIONAR OS DADOS DA BOLSA
  // ====================================================

  const bolsa = useMemo<DadosBolsaDetalhada | null>(
    () => {
      if (USAR_MOCK) {
        return bolsaMock
          ? converterBolsaMock(bolsaMock)
          : null;
      }

      if (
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
      bolsaMock,
      estadoApi,
      possuiSessao,
    ]
  );

  // ====================================================
  // SELECIONAR HISTÓRICO
  // ====================================================

  const historico = useMemo<MovimentoDetalhado[]>(
    () => {
      if (USAR_MOCK) {
        return historicoMock;
      }

      if (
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
      historicoMock,
      estadoApi,
      possuiSessao,
    ]
  );

  // ====================================================
  // IDENTIFICAR SITUAÇÃO DA CONSULTA
  // ====================================================

  const dadosMockCarregados = Boolean(
    dataReferencia &&
    snapshotBolsas &&
    snapshotTransacoes
  );

  const idInvalido =
    !USAR_MOCK &&
    idEstoqueApi === null;

  const naoEncontrado = USAR_MOCK
    ? dadosMockCarregados &&
      !bolsaMock
    : possuiSessao &&
      estadoApi.status === "nao-encontrado";

  const erroApi =
    !USAR_MOCK &&
    possuiSessao &&
    estadoApi.status === "erro"
      ? estadoApi.mensagem
      : null;

  const carregando = USAR_MOCK
    ? !dadosMockCarregados
    : possuiSessao &&
      !idInvalido &&
      estadoApi.status === "carregando";

  const registroExcluido =
    !USAR_MOCK &&
    estadoApi.status === "excluido";

  // ====================================================
  // BLOQUEAR OPERAÇÕES DE ESCRITA
  // ====================================================

  const operacoesBloqueadas =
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

      <main className="flex min-w-0 flex-1 flex-col px-12 py-12">

        {/* ========================================
            TÍTULO E SETA VOLTAR

            Sem botão de atualização manual.
            ======================================== */}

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

        {/* ========================================
            IDENTIFICADOR INVÁLIDO
            ======================================== */}

        {idInvalido && (

          <div
            role="alert"
            className="mb-8 rounded-md bg-[#FFF0D4] px-5 py-4 text-sm text-azul-1"
          >

            Selecione uma bolsa na consulta de estoque.

          </div>

        )}

        {/* ========================================
            CARREGAMENTO
            ======================================== */}

        {carregando && (

          <div
            role="status"
            className="mb-8 rounded-md bg-card px-5 py-4 text-sm text-azul-1"
          >
            Carregando...
          </div>

        )}

        {/* ========================================
            REGISTRO NÃO ENCONTRADO
            ======================================== */}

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

        {/* ========================================
            ERRO NA CONSULTA
            ======================================== */}

        {erroApi && (

          <div
            role="alert"
            className="mb-8 rounded-md bg-[#F9D4D8] px-5 py-4 text-sm text-red-800"
          >

            {erroApi}

          </div>

        )}

        {/* ========================================
            MENSAGEM DE ERRO DA OPERAÇÃO
            ======================================== */}

        {erroOperacao && (

          <div
            role="alert"
            className="mb-8 rounded-md bg-[#F9D4D8] px-5 py-4 text-sm text-red-800"
          >

            {erroOperacao}

          </div>

        )}

        {/* ========================================
            CONFIRMAÇÃO DE ALTERAÇÃO
            ======================================== */}

        {mensagemOperacao && !registroExcluido && (

          <div
            role="status"
            className="mb-8 rounded-md bg-[#D0EEE8] px-5 py-4 text-sm font-semibold text-azul-1"
          >

            {mensagemOperacao}

          </div>

        )}

        {/* ========================================
            CONFIRMAÇÃO DE EXCLUSÃO
            ======================================== */}

        {estadoApi.status === "excluido" && (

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

        {/* ========================================
            CONFERÊNCIA APÓS FALHA DE OPERAÇÃO

            Proteção contra operações duplicadas.

            Não apresenta informações técnicas.
            ======================================== */}

        {!USAR_MOCK &&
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

        {/* ========================================
            DADOS DA BOLSA
            ======================================== */}

        {bolsa && (

          <>

            {/* STATUS DA BOLSA */}

            <div className="mb-12 flex justify-end">

              <span
                title={
                  !USAR_MOCK &&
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

            {/* ====================================
                CONSULTA HISTÓRICA

                Informação funcional sobre a bolsa.
                ==================================== */}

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

            {/* ====================================
                CAMPOS DA BOLSA
                ==================================== */}

            <section className="grid grid-cols-3 gap-x-16 gap-y-16 px-2">

              {/* ID DO ESTOQUE */}

              {!USAR_MOCK &&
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

              {!USAR_MOCK && (

                <CampoConsulta
                  titulo="Saída do estoque"
                  valor={bolsa.saida ?? "—"}
                />

              )}

            </section>

            {/* ====================================
                HISTÓRICO DE MOVIMENTAÇÕES
                ==================================== */}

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

                      {!USAR_MOCK && (

                        <th className="px-4 py-3">
                          Destino
                        </th>

                      )}

                      <th className="px-4 py-3">
                        Responsável
                      </th>

                      {!USAR_MOCK && (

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

                          {!USAR_MOCK && (

                            <td className="px-4 font-medium">

                              {movimento.destino ?? "—"}

                            </td>

                          )}

                          {/* RESPONSÁVEL */}

                          <td className="px-4 font-medium">
                            {movimento.responsavel}
                          </td>

                          {/* SITUAÇÃO */}

                          {!USAR_MOCK && (

                            <td className="px-4 font-medium">

                              <span
                                className={`inline-block rounded-full px-3 py-2 text-xs font-semibold text-azul-1 ${
                                  movimento.situacao === "Removido"

                                    ? "bg-gray-200"

                                    : movimento.situacao === "—"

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
                            USAR_MOCK ? 4 : 6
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

        {/* ========================================
            BOTÕES DE OPERAÇÃO

            Exibe somente as operações permitidas.

            Não apresenta explicações técnicas sobre
            permissões, serviços ou banco de dados.
            ======================================== */}

        <div className="mt-auto flex flex-wrap items-center justify-end gap-5 pt-20">

          {/* ALTERAR STATUS */}

          {!USAR_MOCK &&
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

          {/* EXCLUIR REGISTRO */}

          {!USAR_MOCK &&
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

          {/* BOTÃO VOLTAR */}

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
// IDENTIFICAR PARÂMETRO RECEBIDO PELA URL
//
// A propriedade key reinicia a consulta quando
// o identificador é alterado.
// ======================================================

function DetalhesBolsaComParametros() {
  const parametros =
    useSearchParams();

  const id =
    parametros.get("id") ?? "";

  return (
    <DetalhesBolsa
      key={id}
      id={id}
    />
  );
}

// ======================================================
// Suspense necessário para exportação estática
// da página que utiliza useSearchParams.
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
