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
  type ReactNode,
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
// CONFIGURAÇÃO DA API
// ======================================================

import {
  USAR_MOCK,
  ErroDeApi,
} from "@/services/api";

// ======================================================
// SERVIÇOS DE TRANSAÇÕES
// ======================================================

import {
  buscarTransacaoPorIdApi,
  consultarItensTransacaoApi,
  transacaoCanceladaApi,
  adicionarItemTransacaoApi,
  cancelarTransacaoApi,
  removerItemTransacaoApi,
  STATUS_TRANSACAO,
  STATUS_ITEM_TRANSACAO,
} from "@/services/transacoesService";

// ======================================================
// SERVIÇOS DE ESTOQUE
// ======================================================

import {
  consultarEstoqueApi,
  filtrarEstoqueDisponivelApi,
  type EstoqueApi,
  type TransacaoApi,
  type TransacaoItemApi,
} from "@/services/estoqueService";

// ======================================================
// BASE COMPARTILHADA DE BOLSAS
// ======================================================

import {
  obterDataHoje,
  formatarData,
  obterDataColetaBolsa,
  type Bolsa,
} from "@/data/estoque/bolsas";

// ======================================================
// BASE COMPARTILHADA DE TRANSAÇÕES
// ======================================================

import {
  obterTransacoes,
  obterEstoqueAtualizado,
  buscarTransacaoPorId,
  atualizarTransacao,
  cancelarTransacao,
  obterBolsasElegiveisEdicao,
  EVENTO_TRANSACOES_ALTERADAS,
  type Transacao,
  type BolsaTransacao,
  type StatusTransacao,
  type DadosEdicaoTransacao,
} from "@/data/estoque/transacoes";

// ======================================================
// CONTROLE DE RESERVAS
// ======================================================

import {
  EVENTO_SOLICITACOES_ALTERADAS,
} from "@/data/estoque/reservas";

// ======================================================
// BASE COMPLEMENTAR
// ======================================================

import {
  USAR_DADOS_DEMONSTRACAO_MS2,
  obterBaseDemonstracao,
  editarTransacaoDemonstracao,
  realizarCancelamentoDemonstracao,
} from "@/data/estoque/demonstracao";

// ======================================================
// CONFIGURAÇÃO INTERNA
// ======================================================

const USAR_DEMONSTRACAO =
  !USAR_MOCK &&
  USAR_DADOS_DEMONSTRACAO_MS2;

// ======================================================
// TIPOS
// ======================================================

type StatusDetalhes =
  | StatusTransacao
  | "Ativa"
  | "Inativa"
  | "Não informado";

type EstadoDetalhesApi =
  | {
      status: "carregando";
    }
  | {
      status: "sucesso";
      transacao: TransacaoApi;
      itens: TransacaoItemApi[];
    }
  | {
      status: "erro";
      mensagem: string;
    }
  | {
      status: "nao-encontrado";
    };

type EstadoEstoqueApi =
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

type OperacaoTransacao =
  | "adicionar"
  | "cancelar"
  | "remover"
  | null;

type BaseLocal = {
  bolsas: Bolsa[];
  transacoes: Transacao[];
  elegiveis: Bolsa[];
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
// MONITORAR ALTERAÇÕES
// ======================================================

function inscreverTransacoes(
  atualizar: () => void
) {
  window.addEventListener(
    EVENTO_TRANSACOES_ALTERADAS,
    atualizar
  );

  window.addEventListener(
    EVENTO_SOLICITACOES_ALTERADAS,
    atualizar
  );

  return () => {
    window.removeEventListener(
      EVENTO_TRANSACOES_ALTERADAS,
      atualizar
    );

    window.removeEventListener(
      EVENTO_SOLICITACOES_ALTERADAS,
      atualizar
    );
  };
}

// ======================================================
// PERMISSÕES
// ======================================================

function perfilPodeAlterarTransacao(
  perfil: string | undefined
): boolean {
  return (
    perfil === "ADMIN" ||
    perfil === "GESTOR_ESTOQUE"
  );
}

// ======================================================
// USUÁRIO AUTENTICADO
// ======================================================

function useUsuarioEstoque() {
  const noNavegador = useSyncExternalStore(
    inscreverNavegador,
    estaNoNavegador,
    estaNoServidor
  );

  const sessao = noNavegador
    ? lerSessao()
    : null;

  return {
    noNavegador,

    possuiSessao: Boolean(sessao?.token),

    perfil: sessao?.perfil,

    usuarioEstoque: {
      nome: sessao?.nome ?? "",

      cargo: sessao
        ? CARGO_POR_PERFIL[sessao.perfil]
        : "",
    },
  };
}

// ======================================================
// CORES DOS STATUS
// ======================================================

function corStatus(
  status: StatusDetalhes
): string {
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
// STATUS DA TRANSAÇÃO DA API
// ======================================================

function obterStatusTransacaoApi(
  transacao: TransacaoApi
): StatusDetalhes {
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
// STATUS DOS ITENS DA API
// ======================================================

function obterStatusItemApi(
  item: TransacaoItemApi
): string {
  switch (item.transacao_item_status) {
    case STATUS_ITEM_TRANSACAO.ATIVO:
      return "Ativo";

    case STATUS_ITEM_TRANSACAO.REMOVIDO:
      return "Removido";

    default:
      return "—";
  }
}

// ======================================================
// FORMATAR DATA DE SAÍDA
// ======================================================

function formatarDataSaidaApi(
  valor: string
): string {
  const correspondencia =
    /^(\d{4})-(\d{2})-(\d{2})/.exec(valor);

  if (!correspondencia) {
    return "—";
  }

  const [, ano, mes, dia] =
    correspondencia;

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
// CONVERTER BOLSA PARA TRANSAÇÃO
// ======================================================

function converterBolsaTransacao(
  bolsa: Bolsa
): BolsaTransacao {
  return {
    id: bolsa.id,

    tipoSanguineo: bolsa.tipo,

    volume: bolsa.volume,

    coleta: obterDataColetaBolsa(bolsa),

    entrada: bolsa.entrada,

    validade: bolsa.validade,
  };
}

// ======================================================
// CAMPO SOMENTE PARA CONSULTA
// ======================================================

function Campo({
  titulo,
  valor,
}: {
  titulo: string;
  valor: string;
}) {
  return (
    <div className="min-w-0">
      <p className="mb-3 text-xl font-semibold text-preto">
        {titulo}
      </p>

      <div className="flex min-h-9 items-center break-all rounded-md border border-gray-300 bg-card px-4 py-2 text-sm font-semibold text-preto">
        {valor}
      </div>
    </div>
  );
}

// ======================================================
// CAMPO DE STATUS
// ======================================================

function CampoStatus({
  status,
}: {
  status: StatusDetalhes;
}) {
  return (
    <div className="min-w-0">
      <p className="mb-3 text-xl font-semibold text-preto">
        Status
      </p>

      <div className="flex min-h-9 items-center">
        <span
          className={`inline-flex min-w-28 items-center justify-center rounded-full px-4 py-2 text-sm font-semibold text-azul-1 ${corStatus(
            status
          )}`}
        >
          {status}
        </span>
      </div>
    </div>
  );
}

// ======================================================
// ESTILOS COMPARTILHADOS
// ======================================================

const classeInput =
  "h-9 w-full rounded-md border border-azul-2 " +
  "bg-card px-4 text-sm font-semibold text-preto " +
  "outline-none focus:ring-1 focus:ring-azul-2 " +
  "disabled:cursor-not-allowed disabled:bg-gray-100";

const classeLabel =
  "mb-3 block text-xl font-semibold text-preto";

const classeObservacoes =
  "min-h-[120px] w-full resize-y rounded-md " +
  "border border-azul-2 bg-card px-5 py-4 " +
  "text-sm text-preto outline-none " +
  "focus:ring-1 focus:ring-azul-2";

// ======================================================
// ESTRUTURA COMPARTILHADA
// ======================================================

function EstruturaDetalhes({
  children,
  ocupado = false,
}: {
  children: ReactNode;
  ocupado?: boolean;
}) {
  const { usuarioEstoque } =
    useUsuarioEstoque();

  return (
    <div className="flex min-h-screen bg-cinza-azulado">
      <Sidebar
        itens={MENU_ESTOQUE}
        usuario={usuarioEstoque}
      />

      <main className="flex min-w-0 flex-1 flex-col px-12 py-12">

        {/* TÍTULO E SETA DE RETORNO */}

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
              href="/admin/estoque/transacoes"
              aria-label="Voltar para Transações"
              className="text-4xl text-preto hover:text-azul-1"
            >
              ←
            </Link>
          )}

          <h1 className="text-2xl font-bold text-azul-1">
            Detalhes da transação
          </h1>

        </div>

        {children}

        {/* BOTÃO VOLTAR */}

        <div className="mt-auto flex justify-end px-2 pt-24">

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
              href="/admin/estoque/transacoes"
              variante="voltar"
              tamanho="md"
              className="min-w-32"
            >
              Voltar
            </ButtonLink>
          )}

        </div>

      </main>
    </div>
  );
}

// ======================================================
// DETALHES DAS TRANSAÇÕES LOCAIS
// ======================================================

function DetalhesTransacaoLocal({
  id,
  dataReferencia,
  origemDemonstrativa = false,
}: {
  id: string;
  dataReferencia: string;
  origemDemonstrativa?: boolean;
}) {
  const router = useRouter();

  const {
    noNavegador,
    possuiSessao,
    perfil,
  } = useUsuarioEstoque();

  const origem = origemDemonstrativa
    ? "demonstracao"
    : "mock";

  const possuiPermissao =
    USAR_MOCK ||
    (
      possuiSessao &&
      perfilPodeAlterarTransacao(perfil)
    );

  // ====================================================
  // PROTEGER ACESSO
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
  // RECUPERAR BASE ATUALIZADA
  // ====================================================

  const obterSnapshot = useCallback(() => {
    if (!dataReferencia) {
      return "";
    }

    if (
      !USAR_MOCK &&
      (
        !USAR_DEMONSTRACAO ||
        !origemDemonstrativa ||
        !possuiSessao
      )
    ) {
      return "";
    }

    const base = USAR_MOCK
      ? {
          bolsas:
            obterEstoqueAtualizado(
              dataReferencia
            ),

          transacoes:
            obterTransacoes(
              dataReferencia
            ),
        }
      : obterBaseDemonstracao(
          dataReferencia
        );

    const transacaoAtual =
      buscarTransacaoPorId(
        base.transacoes,
        id
      );

    let elegiveis: Bolsa[] = [];

    if (
      transacaoAtual &&
      possuiPermissao
    ) {
      try {
        elegiveis =
          obterBolsasElegiveisEdicao(
            transacaoAtual,
            base.bolsas,
            base.transacoes,
            dataReferencia,
            origem
          );
      } catch {
        elegiveis = [];
      }
    }

    return JSON.stringify({
      ...base,
      elegiveis,
    });

  }, [
    dataReferencia,
    origemDemonstrativa,
    possuiSessao,
    possuiPermissao,
    origem,
    id,
  ]);

  const snapshot =
    useSyncExternalStore(
      inscreverTransacoes,
      obterSnapshot,
      obterSnapshotServidor
    );

  const base = useMemo<BaseLocal>(() => {
    if (!snapshot) {
      return {
        bolsas: [],
        transacoes: [],
        elegiveis: [],
      };
    }

    return JSON.parse(snapshot) as BaseLocal;

  }, [snapshot]);

  const transacao = useMemo(
    () =>
      buscarTransacaoPorId(
        base.transacoes,
        id
      ),
    [base.transacoes, id]
  );

  // ====================================================
  // ESTADOS DA EDIÇÃO
  // ====================================================

  const [editando, setEditando] =
    useState(false);

  const [doadorEditado, setDoadorEditado] =
    useState("");

  const [
    solicitanteEditado,
    setSolicitanteEditado,
  ] = useState("");

  const [hospitalEditado, setHospitalEditado] =
    useState("");

  const [
    observacoesEditadas,
    setObservacoesEditadas,
  ] = useState("");

  const [
    statusEditado,
    setStatusEditado,
  ] = useState<"Pendente" | "Entregue">(
    "Pendente"
  );

  const [
    bolsasEditadas,
    setBolsasEditadas,
  ] = useState<BolsaTransacao[]>([]);

  const [
    bolsaSelecionada,
    setBolsaSelecionada,
  ] = useState("");

  const [mensagem, setMensagem] =
    useState("");

  const [erro, setErro] =
    useState("");

  const [salvando, setSalvando] =
    useState(false);

  const travaOperacao =
    useRef(false);

  // ====================================================
  // BOLSAS DISPONÍVEIS PARA INCLUSÃO
  // ====================================================

  const bolsasDisponiveis =
    useMemo(() => {
      return base.elegiveis.filter(
        (bolsa) =>
          !bolsasEditadas.some(
            (item) =>
              item.id === bolsa.id
          )
      );
    }, [
      base.elegiveis,
      bolsasEditadas,
    ]);

  // ====================================================
  // PROTEGER INTERFACE
  // ====================================================

  if (
    !USAR_MOCK &&
    (!noNavegador || !possuiSessao)
  ) {
    return null;
  }

  // ====================================================
  // CARREGAMENTO
  // ====================================================

  if (!snapshot) {
    return (
      <EstruturaDetalhes>
        <p
          role="status"
          className="rounded-md bg-card px-5 py-4 text-sm text-azul-1"
        >
          Carregando transação...
        </p>
      </EstruturaDetalhes>
    );
  }

  // ====================================================
  // TRANSAÇÃO NÃO ENCONTRADA
  // ====================================================

  if (!transacao) {
    return (
      <EstruturaDetalhes>
        <div
          role="alert"
          className="rounded-md bg-[#FFF0D4] px-5 py-4 text-sm text-azul-1"
        >
          <p className="font-semibold">
            Transação não encontrada.
          </p>

          <p className="mt-2">
            Retorne à consulta de transações.
          </p>
        </div>
      </EstruturaDetalhes>
    );
  }

  // ====================================================
  // DADOS DA TRANSAÇÃO
  // ====================================================

  const idTransacao = transacao.id;

  const status = transacao.status;

  const ehEntrada =
    transacao.tipo === "Entrada por doação";

  const ehSaidaHospital =
    transacao.tipo === "Saída para Hospital";

  const ehDescarte =
    transacao.tipo === "Saída por descarte";

  const pendente =
    status === "Pendente";

  const podeEditar =
    possuiPermissao &&
    pendente;

  const emEdicao =
    editando &&
    podeEditar;

  const podeEditarBolsas =
    emEdicao &&
    !ehEntrada;

  const observacoes =
    transacao.observacoes?.trim() ?? "";

  const bolsasExibidas =
    emEdicao
      ? bolsasEditadas
      : transacao.bolsas;

  // ====================================================
  // VALIDAR PERMISSÃO ATUAL
  // ====================================================

  function validarPermissao(): boolean {
    if (USAR_MOCK) {
      return true;
    }

    const sessao = lerSessao();

    if (!sessao?.token) {
      router.replace("/admin/login");

      return false;
    }

    if (
      !perfilPodeAlterarTransacao(
        sessao.perfil
      )
    ) {
      setErro(
        "Você não possui permissão para realizar esta operação."
      );

      return false;
    }

    return true;
  }

  // ====================================================
  // LIMPAR EDIÇÃO
  // ====================================================

  function limparEdicao() {
    setEditando(false);
    setDoadorEditado("");
    setSolicitanteEditado("");
    setHospitalEditado("");
    setObservacoesEditadas("");
    setStatusEditado("Pendente");
    setBolsasEditadas([]);
    setBolsaSelecionada("");
  }

  // ====================================================
  // INICIAR EDIÇÃO
  // ====================================================

  function iniciarEdicao() {
    if (
      !transacao ||
      !podeEditar ||
      !validarPermissao()
    ) {
      return;
    }

    setDoadorEditado(
      transacao.doadorId ?? ""
    );

    setSolicitanteEditado(
      transacao.solicitante
    );

    setHospitalEditado(
      transacao.hospital
    );

    setObservacoesEditadas(
      transacao.observacoes ?? ""
    );

    setStatusEditado("Pendente");

    setBolsasEditadas(
      transacao.bolsas.map(
        (bolsa) => ({
          ...bolsa,
        })
      )
    );

    setBolsaSelecionada("");
    setEditando(true);
    setErro("");
    setMensagem("");
  }

  // ====================================================
  // ADICIONAR BOLSA À EDIÇÃO
  // ====================================================

  function adicionarBolsa() {
    if (
      !podeEditarBolsas ||
      salvando ||
      !validarPermissao()
    ) {
      return;
    }

    setErro("");
    setMensagem("");

    if (!bolsaSelecionada) {
      setErro(
        "Selecione uma bolsa."
      );

      return;
    }

    const bolsa =
      bolsasDisponiveis.find(
        (item) =>
          item.id === bolsaSelecionada
      );

    if (!bolsa) {
      setErro(
        "A bolsa selecionada não está disponível para esta transação."
      );

      return;
    }

    if (
      bolsasEditadas.some(
        (item) =>
          item.id === bolsa.id
      )
    ) {
      setErro(
        "Esta bolsa já está vinculada à transação."
      );

      return;
    }

    setBolsasEditadas(
      (anteriores) => [
        ...anteriores,
        converterBolsaTransacao(bolsa),
      ]
    );

    setBolsaSelecionada("");
  }

  // ====================================================
  // REMOVER BOLSA DA EDIÇÃO
  // ====================================================

  function removerBolsa(
    idBolsa: string
  ) {
    if (
      !podeEditarBolsas ||
      salvando ||
      !validarPermissao()
    ) {
      return;
    }

    setBolsasEditadas(
      (anteriores) =>
        anteriores.filter(
          (bolsa) =>
            bolsa.id !== idBolsa
        )
    );

    setErro("");
    setMensagem("");
  }

  // ====================================================
  // SALVAR ALTERAÇÕES
  // ====================================================

  function salvarEdicao() {
    if (
      !podeEditar ||
      !editando ||
      travaOperacao.current ||
      !validarPermissao()
    ) {
      return;
    }

    setErro("");
    setMensagem("");

    const dados: DadosEdicaoTransacao = {
      observacoes:
        observacoesEditadas.trim(),
    };

    // ENTRADA POR DOAÇÃO

    if (ehEntrada) {
      const doadorId =
        doadorEditado
          .trim()
          .toUpperCase();

      if (
        !doadorId ||
        !/^[A-Z0-9-]+$/.test(doadorId)
      ) {
        setErro(
          "Informe um ID de doador válido."
        );

        return;
      }

      dados.doadorId = doadorId;
    }

    // SAÍDA PARA HOSPITAL

    if (ehSaidaHospital) {
      const solicitante =
        solicitanteEditado.trim();

      const hospital =
        hospitalEditado.trim();

      if (
        !solicitante ||
        !hospital ||
        solicitante === "—" ||
        hospital === "—"
      ) {
        setErro(
          "Preencha os campos obrigatórios."
        );

        return;
      }

      dados.solicitante = solicitante;
      dados.hospital = hospital;
    }

    // SAÍDA POR DESCARTE

    if (
      ehDescarte &&
      !observacoesEditadas.trim()
    ) {
      setErro(
        "Informe o motivo do descarte."
      );

      return;
    }

    // VALIDAR BOLSAS

    if (!ehEntrada) {
      if (bolsasEditadas.length === 0) {
        setErro(
          "A transação deve possuir pelo menos uma bolsa."
        );

        return;
      }

      const ids =
        bolsasEditadas.map(
          (bolsa) => bolsa.id
        );

      if (
        new Set(ids).size !== ids.length
      ) {
        setErro(
          "Existem bolsas duplicadas na transação."
        );

        return;
      }

      const todasElegiveis =
        ids.every(
          (idBolsa) =>
            base.elegiveis.some(
              (bolsa) =>
                bolsa.id === idBolsa
            )
        );

      if (!todasElegiveis) {
        setErro(
          "Uma ou mais bolsas não estão mais disponíveis. Confira as vinculações e reservas."
        );

        return;
      }

      dados.idsBolsas = ids;

      dados.status = statusEditado;
    }

    // CONFIRMAR CONCLUSÃO

    if (
      !ehEntrada &&
      statusEditado === "Entregue"
    ) {
      const confirmar =
        window.confirm(
          `Confirma a conclusão da transação ${idTransacao}?\n\n` +
          `${bolsasEditadas.length} bolsa(s) serão retiradas do estoque correspondente.\n\n` +
          "Após a conclusão, a transação não poderá ser editada ou cancelada."
        );

      if (!confirmar) {
        return;
      }
    }

    travaOperacao.current = true;
    setSalvando(true);

    try {
      const atualizado =
        USAR_MOCK
          ? atualizarTransacao(
              idTransacao,
              dados,
              dataReferencia
            )
          : editarTransacaoDemonstracao(
              idTransacao,
              dados,
              dataReferencia
            );

      if (!atualizado) {
        setErro(
          "Não foi possível atualizar a transação. Verifique as bolsas, as reservas e os dados informados."
        );

        return;
      }

      limparEdicao();

      setErro("");

      setMensagem(
        dados.status === "Entregue"
          ? "Transação concluída com sucesso. Estoque atualizado."
          : "Transação atualizada com sucesso."
      );

    } catch {
      setErro(
        "Não foi possível salvar as alterações."
      );

    } finally {
      travaOperacao.current = false;
      setSalvando(false);
    }
  }

  // ====================================================
  // DESCARTAR ALTERAÇÕES
  // ====================================================

  function descartarEdicao() {
    if (salvando) {
      return;
    }

    limparEdicao();
    setErro("");
    setMensagem("");
  }

  // ====================================================
  // CANCELAR TRANSAÇÃO
  // ====================================================

  function realizarCancelamento() {
    if (
      !podeEditar ||
      !pendente ||
      editando ||
      travaOperacao.current ||
      !validarPermissao()
    ) {
      return;
    }

    setErro("");
    setMensagem("");

    const confirmar =
      window.confirm(
        `Deseja cancelar a transação ${idTransacao}?\n\n` +
        "As bolsas deixarão de estar vinculadas a uma transação pendente."
      );

    if (!confirmar) {
      return;
    }

    travaOperacao.current = true;
    setSalvando(true);

    try {
      const cancelada =
        USAR_MOCK
          ? cancelarTransacao(
              idTransacao,
              dataReferencia
            )
          : realizarCancelamentoDemonstracao(
              idTransacao,
              dataReferencia
            );

      if (!cancelada) {
        setErro(
          "Não foi possível cancelar a transação."
        );

        return;
      }

      limparEdicao();

      setErro("");

      setMensagem(
        "Transação cancelada com sucesso."
      );

    } catch {
      setErro(
        "Não foi possível cancelar a transação."
      );

    } finally {
      travaOperacao.current = false;
      setSalvando(false);
    }
  }

  // ====================================================
  // LINK PARA DETALHES DA BOLSA
  // ====================================================

  function obterHrefBolsa(
    idBolsa: string
  ): string {
    const codigo =
      encodeURIComponent(idBolsa);

    return origemDemonstrativa &&
      !USAR_MOCK

      ? `/admin/estoque/consulta/detalhe?id=${codigo}&origem=demonstracao`

      : `/admin/estoque/consulta/detalhe?id=${codigo}`;
  }

  // ====================================================
  // INTERFACE
  // ====================================================

  return (
    <EstruturaDetalhes ocupado={salvando}>

      {/* ID, TIPO, DATA E STATUS */}

      <section className="grid grid-cols-[1.4fr_0.85fr_0.85fr_0.65fr] items-end gap-10 px-2">

        <Campo
          titulo="ID da transação"
          valor={transacao.id}
        />

        <Campo
          titulo="Tipo"
          valor={transacao.movimentacao}
        />

        <Campo
          titulo="Data"
          valor={formatarData(
            transacao.data
          )}
        />

        {emEdicao && !ehEntrada ? (

          <div className="min-w-0">

            <label
              htmlFor="statusTransacao"
              className={classeLabel}
            >
              Status
            </label>

            <select
              id="statusTransacao"
              value={statusEditado}
              disabled={salvando}
              onChange={(evento) => {
                const valor =
                  evento.target.value;

                if (
                  valor === "Pendente" ||
                  valor === "Entregue"
                ) {
                  setStatusEditado(valor);
                }

                setErro("");
              }}
              className={`${classeInput} ${
                corStatus(statusEditado)
              }`}
            >
              <option value="Pendente">
                Pendente
              </option>

              <option value="Entregue">
                Entregue
              </option>
            </select>

          </div>

        ) : (

          <CampoStatus status={status} />

        )}

      </section>

      {/* DATA DA CONCLUSÃO */}

      {transacao.dataConclusao && (

        <section className="mt-8 grid grid-cols-4 gap-8 px-2">
          <Campo
            titulo="Data da conclusão"
            valor={formatarData(
              transacao.dataConclusao
            )}
          />
        </section>

      )}

      {/* DADOS ESPECÍFICOS */}

      <section className="mt-20 grid grid-cols-[1fr_1.3fr_auto] items-end gap-8 px-2">

        {/* ENTRADA POR DOAÇÃO */}

        {ehEntrada && (
          <>

            {emEdicao ? (

              <div className="min-w-0">

                <label
                  htmlFor="doadorId"
                  className={classeLabel}
                >
                  ID do doador *
                </label>

                <input
                  id="doadorId"
                  type="text"
                  value={doadorEditado}
                  disabled={salvando}
                  onChange={(evento) => {
                    setDoadorEditado(
                      evento.target.value.toUpperCase()
                    );

                    setErro("");
                  }}
                  className={classeInput}
                />

              </div>

            ) : (

              <Campo
                titulo="ID do doador"
                valor={transacao.doadorId || "—"}
              />

            )}

            <Campo
              titulo="Responsável"
              valor={transacao.responsavel || "—"}
            />

          </>
        )}

        {/* SAÍDA POR DESCARTE */}

        {ehDescarte && (
          <>

            <Campo
              titulo="Tipo de transação"
              valor={transacao.tipo}
            />

            <Campo
              titulo="Responsável"
              valor={transacao.responsavel || "—"}
            />

          </>
        )}

        {/* SAÍDA PARA HOSPITAL */}

        {ehSaidaHospital && (
          <>

            <div className="min-w-0">

              {emEdicao ? (
                <>

                  <label
                    htmlFor="solicitante"
                    className={classeLabel}
                  >
                    Dados do solicitante *
                  </label>

                  <input
                    id="solicitante"
                    type="text"
                    value={solicitanteEditado}
                    disabled={salvando}
                    onChange={(evento) => {
                      setSolicitanteEditado(
                        evento.target.value
                      );

                      setErro("");
                    }}
                    className={classeInput}
                  />

                </>
              ) : (

                <Campo
                  titulo="Dados do solicitante"
                  valor={transacao.solicitante}
                />

              )}

            </div>

            <div className="min-w-0">

              {emEdicao ? (
                <>

                  <label
                    htmlFor="hospital"
                    className={classeLabel}
                  >
                    Hospital / Unidade *
                  </label>

                  <input
                    id="hospital"
                    type="text"
                    value={hospitalEditado}
                    disabled={salvando}
                    onChange={(evento) => {
                      setHospitalEditado(
                        evento.target.value
                      );

                      setErro("");
                    }}
                    className={classeInput}
                  />

                </>
              ) : (

                <Campo
                  titulo="Hospital / Unidade"
                  valor={transacao.hospital}
                />

              )}

            </div>

          </>
        )}

        {/* BOTÕES DE EDIÇÃO E CANCELAMENTO */}

        <div className="flex h-9 items-center gap-3">

          {podeEditar && (
            <>

              {emEdicao ? (
                <>

                  <Button
                    type="button"
                    variante="secundario"
                    tamanho="sm"
                    onClick={salvarEdicao}
                    disabled={salvando}
                    className="h-9 px-4 text-sm"
                  >
                    {salvando
                      ? "Salvando..."
                      : "Salvar"}
                  </Button>

                  <Button
                    type="button"
                    variante="voltar"
                    tamanho="sm"
                    onClick={descartarEdicao}
                    disabled={salvando}
                    className="h-9 px-4 text-sm"
                  >
                    Descartar
                  </Button>

                </>
              ) : (
                <>

                  <Button
                    type="button"
                    variante="secundario"
                    tamanho="sm"
                    onClick={iniciarEdicao}
                    disabled={salvando}
                    className="h-9 px-4 text-sm"
                  >
                    Editar
                  </Button>

                  <Button
                    type="button"
                    variante="cancelar"
                    tamanho="sm"
                    onClick={realizarCancelamento}
                    disabled={salvando}
                    className="h-9 px-4 text-sm"
                  >
                    Cancelar
                  </Button>

                </>
              )}

            </>
          )}

        </div>

      </section>

      {/* DADOS COMPLEMENTARES */}

      {!ehDescarte && (

        <section className="mt-10 grid grid-cols-2 gap-8 px-2">

          <Campo
            titulo="Tipo de transação"
            valor={transacao.tipo}
          />

          {ehSaidaHospital && (
            <Campo
              titulo="Responsável"
              valor={transacao.responsavel || "—"}
            />
          )}

        </section>

      )}

      {/* BOLSAS VINCULADAS */}

      <section className="mt-24 px-2">

        <div className="mb-6 flex items-center justify-between">

          <h2 className="text-xl font-bold text-preto">
            Bolsas Utilizadas
          </h2>

          {emEdicao && (

            <span className="text-sm font-semibold text-azul-1">
              {bolsasExibidas.length} bolsa(s)
            </span>

          )}

        </div>

        {/* FORMULÁRIO DE INCLUSÃO */}

        {podeEditarBolsas && (

          <div className="mb-8 rounded-md border border-gray-300 bg-card p-5">

            <h3 className="mb-5 text-lg font-semibold text-azul-1">
              Adicionar bolsa
            </h3>

            <div className="grid grid-cols-[1fr_auto] items-end gap-5">

              <div className="min-w-0">

                <label
                  htmlFor="bolsaSelecionada"
                  className="mb-3 block text-sm font-semibold text-azul-1"
                >
                  Selecione uma bolsa
                </label>

                <select
                  id="bolsaSelecionada"
                  value={bolsaSelecionada}
                  disabled={
                    salvando ||
                    bolsasDisponiveis.length === 0
                  }
                  onChange={(evento) => {
                    setBolsaSelecionada(
                      evento.target.value
                    );

                    setErro("");
                  }}
                  className={classeInput}
                >

                  <option value="">
                    {bolsasDisponiveis.length === 0
                      ? "Nenhuma bolsa elegível disponível"
                      : "Selecione uma bolsa"}
                  </option>

                  {bolsasDisponiveis.map(
                    (bolsa) => (

                      <option
                        key={bolsa.id}
                        value={bolsa.id}
                      >
                        {bolsa.id}
                        {" | "}
                        {bolsa.tipo}
                        {" | "}
                        {bolsa.volume} mL
                        {" | "}
                        {bolsa.status}
                        {" | Validade: "}
                        {formatarData(
                          bolsa.validade
                        )}
                      </option>

                    )
                  )}

                </select>

              </div>

              <Button
                type="button"
                variante="secundario"
                tamanho="sm"
                disabled={
                  !bolsaSelecionada ||
                  salvando
                }
                onClick={adicionarBolsa}
                className="h-9 px-5 text-sm"
              >
                + Adicionar bolsa
              </Button>

            </div>

            <p className="mt-4 text-sm text-gray-600">
              As alterações serão efetivadas somente após salvar a transação.
            </p>

          </div>

        )}

        {/* TABELA DE BOLSAS */}

        <div className="overflow-x-auto bg-card">

          <table className="w-full border-collapse text-center text-sm">

            <thead className="bg-[#D1E1F1] text-azul-1">

              <tr>

                <th className="px-4 py-3">
                  ID da Bolsa (s)
                </th>

                <th className="px-4 py-3">
                  Tipo Sanguíneo
                </th>

                <th className="px-4 py-3">
                  Volume (mL)
                </th>

                <th className="px-4 py-3">
                  Data da Coleta
                </th>

                <th className="px-4 py-3">
                  Validade
                </th>

                {podeEditarBolsas && (

                  <th className="px-4 py-3">
                    Ações
                  </th>

                )}

              </tr>

            </thead>

            <tbody>

              {bolsasExibidas.map(
                (bolsa) => (

                  <tr
                    key={bolsa.id}
                    className="h-[86px] border-b border-gray-100 text-preto"
                  >

                    <td className="px-4 font-semibold">

                      {emEdicao ? (

                        <span className="text-azul-1">
                          {bolsa.id}
                        </span>

                      ) : (

                        <Link
                          href={obterHrefBolsa(
                            bolsa.id
                          )}
                          aria-label={`Consultar detalhes da bolsa ${bolsa.id}`}
                          title={`Consultar bolsa ${bolsa.id}`}
                          className="font-semibold text-azul-1 hover:underline"
                        >
                          {bolsa.id}
                        </Link>

                      )}

                    </td>

                    <td className="px-4 font-semibold">
                      {bolsa.tipoSanguineo}
                    </td>

                    <td className="px-4 font-semibold">
                      {bolsa.volume}
                    </td>

                    <td className="px-4 font-semibold">
                      {formatarData(
                        bolsa.coleta
                      )}
                    </td>

                    <td className="px-4 font-semibold">
                      {formatarData(
                        bolsa.validade
                      )}
                    </td>

                    {podeEditarBolsas && (

                      <td className="px-4 py-3">

                        <Button
                          type="button"
                          variante="cancelar"
                          tamanho="sm"
                          disabled={salvando}
                          aria-label={`Remover bolsa ${bolsa.id}`}
                          onClick={() =>
                            removerBolsa(bolsa.id)
                          }
                          className="h-9 px-3 text-sm"
                        >
                          Remover
                        </Button>

                      </td>

                    )}

                  </tr>

                )
              )}

              {bolsasExibidas.length === 0 && (

                <tr>

                  <td
                    colSpan={
                      podeEditarBolsas
                        ? 6
                        : 5
                    }
                    className="px-4 py-12 text-gray-600"
                  >
                    Nenhuma bolsa vinculada à transação.
                  </td>

                </tr>

              )}

            </tbody>

          </table>

        </div>

        {!emEdicao &&
          bolsasExibidas.length > 0 && (

            <p className="mt-3 text-sm text-gray-600">
              Clique no ID de uma bolsa para consultar
              seus detalhes e histórico de movimentações.
            </p>

        )}

        {emEdicao &&
          statusEditado === "Entregue" && (

            <p className="mt-4 rounded-md bg-[#FFF0D4] px-4 py-3 text-sm font-medium text-azul-1">
              Ao salvar com status Entregue, as bolsas
              vinculadas serão retiradas do estoque correspondente.
              Esta operação encerra a transação.
            </p>

        )}

      </section>

      {/* OBSERVAÇÕES */}

      <section className="mt-14 px-2">

        <h2 className="mb-4 text-xl font-bold text-preto">

          {ehDescarte
            ? "Motivo do descarte / Observações"
            : "Observações"}

          {emEdicao && ehDescarte
            ? " *"
            : ""}

        </h2>

        {emEdicao ? (

          <textarea
            id="observacoesEditadas"
            aria-label={
              ehDescarte
                ? "Motivo do descarte"
                : "Observações"
            }
            rows={5}
            value={observacoesEditadas}
            disabled={salvando}
            onChange={(evento) => {
              setObservacoesEditadas(
                evento.target.value
              );

              setErro("");
            }}
            placeholder={
              ehDescarte
                ? "Informe o motivo do descarte..."
                : "Informe as observações da transação..."
            }
            className={classeObservacoes}
          />

        ) : (

          <div className="min-h-[120px] whitespace-pre-wrap break-words rounded-md border border-gray-300 bg-card px-5 py-4 text-sm text-preto">

            {observacoes || (

              <span className="text-gray-500">
                Nenhuma observação registrada.
              </span>

            )}

          </div>

        )}

      </section>

      {/* MENSAGENS */}

      {erro && (

        <p
          role="alert"
          className="mx-2 mt-6 rounded-md bg-[#F9D4D8] px-4 py-3 font-medium text-red-800"
        >
          {erro}
        </p>

      )}

      {mensagem && (

        <p
          role="status"
          className="mx-2 mt-6 rounded-md bg-[#D0EEE8] px-4 py-3 font-medium text-azul-1"
        >
          {mensagem}
        </p>

      )}

      {/* IDENTIFICAÇÃO DO AMBIENTE */}

      {origemDemonstrativa && (

        <p className="mt-12 px-2 text-xs text-gray-500">
          Ambiente acadêmico — dados de exemplo.
          Não destinado ao uso clínico.
        </p>

      )}

    </EstruturaDetalhes>
  );
}

// ======================================================
// DETALHES DA TRANSAÇÃO - API
// ======================================================

function DetalhesTransacaoApi({
  id,
}: {
  id: string;
}) {
  const router = useRouter();

  const {
    noNavegador,
    possuiSessao,
    perfil,
  } = useUsuarioEstoque();

  const possuiPermissao =
    perfilPodeAlterarTransacao(
      perfil
    );

  const idTransacao =
    obterIdNumerico(id);

  // ====================================================
  // PROTEGER ACESSO
  // ====================================================

  useEffect(() => {
    if (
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
  // ESTADOS DAS CONSULTAS
  // ====================================================

  const [estadoApi, setEstadoApi] =
    useState<EstadoDetalhesApi>({
      status: "carregando",
    });

  const [estadoEstoque, setEstadoEstoque] =
    useState<EstadoEstoqueApi>({
      status: "carregando",
    });

  const [versaoConsulta, setVersaoConsulta] =
    useState(0);

  // ====================================================
  // FORMULÁRIO DE INCLUSÃO
  // ====================================================

  const [
    estoqueSelecionado,
    setEstoqueSelecionado,
  ] = useState("");

  const [destino, setDestino] =
    useState("Descarte");

  // ====================================================
  // CONTROLE DE OPERAÇÕES
  // ====================================================

  const [operacao, setOperacao] =
    useState<OperacaoTransacao>(null);

  const [itemEmRemocao, setItemEmRemocao] =
    useState<number | null>(null);

  const [erroOperacao, setErroOperacao] =
    useState("");

  const [mensagemOperacao, setMensagemOperacao] =
    useState("");

  const [
    revisarAntesDeRepetir,
    setRevisarAntesDeRepetir,
  ] = useState(false);

  const travaOperacao =
    useRef(false);

  const ocupado =
    operacao !== null;

  // ====================================================
  // CONSULTAR TRANSAÇÃO E ITENS
  // ====================================================

  useEffect(() => {
    if (
      USAR_MOCK ||
      !noNavegador ||
      !possuiSessao ||
      idTransacao === null
    ) {
      return;
    }

    let consultaAtiva = true;

    const idConsulta =
      idTransacao;

    async function carregarTransacaoApi() {
      try {
        const transacao =
          await buscarTransacaoPorIdApi(
            idConsulta
          );

        if (!consultaAtiva) {
          return;
        }

        if (
          transacao.transacao_id !==
          idConsulta
        ) {
          throw new ErroDeApi(
            502,
            "Registro diferente do solicitado."
          );
        }

        const itens =
          await consultarItensTransacaoApi(
            idConsulta
          );

        if (!consultaAtiva) {
          return;
        }

        const itensValidos =
          itens.every(
            (item) =>
              item.transacao_id ===
              idConsulta
          );

        if (!itensValidos) {
          throw new ErroDeApi(
            502,
            "Itens vinculados a outra transação."
          );
        }

        setEstadoApi({
          status: "sucesso",
          transacao,
          itens,
        });

      } catch (erro) {

        if (!consultaAtiva) {
          return;
        }

        if (
          erro instanceof ErroDeApi &&
          erro.status === 401
        ) {
          router.replace("/admin/login");

          return;
        }

        if (
          erro instanceof ErroDeApi &&
          erro.status === 404
        ) {
          setEstadoApi({
            status: "nao-encontrado",
          });

          return;
        }

        if (
          erro instanceof ErroDeApi &&
          erro.status === 403
        ) {
          setEstadoApi({
            status: "erro",
            mensagem:
              "Você não possui permissão para consultar esta transação.",
          });

          return;
        }

        setEstadoApi({
          status: "erro",
          mensagem:
            "Não foi possível carregar a transação. Atualize a página para tentar novamente.",
        });
      }
    }

    void carregarTransacaoApi();

    return () => {
      consultaAtiva = false;
    };

  }, [
    noNavegador,
    possuiSessao,
    idTransacao,
    versaoConsulta,
    router,
  ]);

  // ====================================================
  // CONSULTAR ESTOQUE
  // ====================================================

  useEffect(() => {
    if (
      USAR_MOCK ||
      !noNavegador ||
      !possuiSessao ||
      !possuiPermissao ||
      idTransacao === null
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

        setEstadoEstoque({
          status: "sucesso",
          registros,
        });

      } catch (erro) {

        if (!consultaAtiva) {
          return;
        }

        if (
          erro instanceof ErroDeApi &&
          erro.status === 401
        ) {
          router.replace("/admin/login");

          return;
        }

        setEstadoEstoque({
          status: "erro",

          mensagem:
            erro instanceof ErroDeApi &&
            erro.status === 403

              ? "Você não possui permissão para consultar o estoque."

              : "Não foi possível carregar as bolsas disponíveis. Atualize a página para tentar novamente.",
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
    possuiPermissao,
    idTransacao,
    versaoConsulta,
    router,
  ]);

  // ====================================================
  // ATUALIZAR DADOS
  // ====================================================

  function atualizarDadosApi() {
    if (travaOperacao.current) {
      return;
    }

    setEstadoApi({
      status: "carregando",
    });

    setEstadoEstoque({
      status: "carregando",
    });

    setVersaoConsulta(
      (versao) => versao + 1
    );
  }

  // ====================================================
  // SITUAÇÃO DA CONSULTA
  // ====================================================

  const idInvalido =
    idTransacao === null;

  const carregando =
    possuiSessao &&
    !idInvalido &&
    estadoApi.status === "carregando";

  const dadosCarregados =
    possuiSessao &&
    !idInvalido &&
    estadoApi.status === "sucesso";

  const transacao =
    dadosCarregados &&
    estadoApi.status === "sucesso"

      ? estadoApi.transacao

      : null;

  const itens =
    dadosCarregados &&
    estadoApi.status === "sucesso"

      ? estadoApi.itens

      : [];

  // ====================================================
  // INDICADORES
  // ====================================================

  const itensAtivos =
    itens.filter(
      (item) =>
        item.transacao_item_status ===
        STATUS_ITEM_TRANSACAO.ATIVO
    );

  const itensRemovidos =
    itens.filter(
      (item) =>
        item.transacao_item_status ===
        STATUS_ITEM_TRANSACAO.REMOVIDO
    );

  const itensSemStatus =
    itens.filter(
      (item) =>
        item.transacao_item_status === null
    );

  // ====================================================
  // REGRAS DE NEGÓCIO DA API
  // ====================================================

  const transacaoAtiva =
    transacao !== null &&
    transacao.transacao_status ===
      STATUS_TRANSACAO.ATIVA &&
    transacao.transacao_tipo
      ?.trim()
      .toUpperCase() !== "CANCELADA";

  const transacaoDeDescarte =
    transacao !== null &&
    transacao.transacao_tipo ===
      "Saída por descarte" &&
    transacao.solicitacao_id === null;

  const podeCancelar =
    possuiPermissao &&
    transacaoAtiva &&
    itens.length === 0;

  const podeAdicionar =
    possuiPermissao &&
    transacaoAtiva &&
    transacaoDeDescarte;

  const podeRemover =
    possuiPermissao &&
    transacaoAtiva;

  // ====================================================
  // BOLSAS DISPONÍVEIS
  // ====================================================

  const bolsasDisponiveis =
    possuiSessao &&
    estadoEstoque.status === "sucesso"

      ? filtrarEstoqueDisponivelApi(
          estadoEstoque.registros
        ).filter(
          (registro) =>
            !itens.some(
              (item) =>
                item.estoque_id ===
                registro.estoque_id
            )
        )

      : [];

  // ====================================================
  // BLOQUEAR OPERAÇÕES DUPLICADAS
  // ====================================================

  const operacoesBloqueadas =
    ocupado ||
    revisarAntesDeRepetir ||
    estadoApi.status !== "sucesso";

  // ====================================================
  // INICIAR OPERAÇÃO
  // ====================================================

  function iniciarOperacao(
    tipo: Exclude<
      OperacaoTransacao,
      null
    >
  ): boolean {
    if (
      USAR_MOCK ||
      travaOperacao.current ||
      revisarAntesDeRepetir ||
      estadoApi.status !== "sucesso" ||
      idTransacao === null
    ) {
      return false;
    }

    if (
      tipo === "adicionar" &&
      !podeAdicionar
    ) {
      return false;
    }

    if (
      tipo === "cancelar" &&
      !podeCancelar
    ) {
      return false;
    }

    if (
      tipo === "remover" &&
      !podeRemover
    ) {
      return false;
    }

    const sessaoAtual =
      lerSessao();

    if (!sessaoAtual?.token) {
      router.replace("/admin/login");

      return false;
    }

    if (
      !perfilPodeAlterarTransacao(
        sessaoAtual.perfil
      )
    ) {
      setErroOperacao(
        "Você não possui permissão para realizar esta operação."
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
    setItemEmRemocao(null);

    atualizarDadosApi();
  }

  // ====================================================
  // TRATAR FALHAS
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

    if (
      falha instanceof ErroDeApi &&
      falha.status === 404
    ) {
      setErroOperacao(
        "Registro não encontrado. Confira os dados antes de continuar."
      );

      return;
    }

    if (
      falha instanceof ErroDeApi &&
      falha.status === 409
    ) {
      setErroOperacao(
        "Não foi possível concluir a operação. Confira a situação atual da transação."
      );

      return;
    }

    setErroOperacao(
      "Não foi possível confirmar a operação. Confira os registros antes de tentar novamente."
    );
  }

  // ====================================================
  // ADICIONAR ITEM À TRANSAÇÃO
  // ====================================================

  async function adicionarBolsaReal() {
    if (
      !podeAdicionar ||
      transacao === null ||
      operacoesBloqueadas ||
      estadoEstoque.status !== "sucesso"
    ) {
      return;
    }

    setErroOperacao("");
    setMensagemOperacao("");

    const estoqueId =
      obterIdNumerico(
        estoqueSelecionado
      );

    const registro =
      bolsasDisponiveis.find(
        (bolsa) =>
          bolsa.estoque_id === estoqueId
      );

    if (!registro) {
      setErroOperacao(
        "Selecione uma bolsa disponível no estoque."
      );

      return;
    }

    const destinoNormalizado =
      destino.trim();

    if (
      !destinoNormalizado ||
      Array.from(destinoNormalizado).length > 45
    ) {
      setErroOperacao(
        "Informe um destino de até 45 caracteres."
      );

      return;
    }

    const transacaoId =
      transacao.transacao_id;

    const confirmar =
      window.confirm(
        `Confirma a inclusão da bolsa ${registro.bolsa_id} ` +
        `na transação ${transacaoId}?\n\n` +
        `Destino: ${destinoNormalizado}.\n\n` +
        "Esta operação registra imediatamente a saída da bolsa do estoque. " +
        "Prossiga somente se o descarte estiver autorizado."
      );

    if (
      !confirmar ||
      !iniciarOperacao("adicionar")
    ) {
      return;
    }

    try {
      const resultado =
        await adicionarItemTransacaoApi(
          transacaoId,
          {
            estoque_id:
              registro.estoque_id,

            destino:
              destinoNormalizado,
          }
        );

      setMensagemOperacao(
        `Bolsa ${resultado.estoque.bolsa_id} adicionada com sucesso. ` +
        "A saída do estoque foi registrada."
      );

      setEstoqueSelecionado("");

    } catch (falha) {

      tratarFalhaOperacao(falha);

    } finally {

      finalizarOperacao();

    }
  }

  // ====================================================
  // CANCELAR TRANSAÇÃO DA API
  // ====================================================

  async function cancelarTransacaoReal() {
    if (
      !podeCancelar ||
      transacao === null ||
      operacoesBloqueadas
    ) {
      return;
    }

    const transacaoId =
      transacao.transacao_id;

    const confirmar =
      window.confirm(
        `Confirma o cancelamento da transação ${transacaoId}?`
      );

    if (
      !confirmar ||
      !iniciarOperacao("cancelar")
    ) {
      return;
    }

    try {
      const cancelada =
        await cancelarTransacaoApi(
          transacaoId
        );

      setMensagemOperacao(
        `Transação ${cancelada.transacao_id} cancelada com sucesso.`
      );

      setEstoqueSelecionado("");

    } catch (falha) {

      tratarFalhaOperacao(falha);

    } finally {

      finalizarOperacao();

    }
  }

  // ====================================================
  // REMOVER ITEM DA TRANSAÇÃO
  // ====================================================

  async function removerItemReal(
    item: TransacaoItemApi
  ) {
    if (
      !podeRemover ||
      transacao === null ||
      operacoesBloqueadas ||
      item.transacao_item_status !==
        STATUS_ITEM_TRANSACAO.ATIVO ||
      item.transacao_id !==
        transacao.transacao_id ||
      !itensAtivos.some(
        (registro) =>
          registro.transacao_item_id ===
          item.transacao_item_id
      )
    ) {
      return;
    }

    const transacaoId =
      transacao.transacao_id;

    const itemId =
      item.transacao_item_id;

    const confirmar =
      window.confirm(
        `Confirma a remoção do item ${itemId}, ` +
        `referente à bolsa ${item.bolsa_id}?\n\n` +
        "Esta operação não devolve a bolsa ao estoque.\n\n" +
        "O item permanecerá no histórico da transação."
      );

    if (
      !confirmar ||
      !iniciarOperacao("remover")
    ) {
      return;
    }

    setItemEmRemocao(itemId);

    try {
      const removido =
        await removerItemTransacaoApi(
          transacaoId,
          itemId
        );

      setMensagemOperacao(
        `Item ${removido.transacao_item_id} removido com sucesso. ` +
        "A bolsa permanece com a saída registrada."
      );

    } catch (falha) {

      tratarFalhaOperacao(falha);

    } finally {

      finalizarOperacao();

    }
  }

  // ====================================================
  // PROTEGER INTERFACE
  // ====================================================

  if (
    !noNavegador ||
    !possuiSessao
  ) {
    return null;
  }

  // ====================================================
  // INTERFACE DA API
  // ====================================================

  return (
    <EstruturaDetalhes ocupado={ocupado}>

      {/* IDENTIFICADOR INVÁLIDO */}

      {idInvalido && (

        <div
          role="alert"
          className="mb-8 rounded-md bg-[#FFF0D4] px-5 py-4 text-sm text-azul-1"
        >
          Selecione uma transação na lista de transações.
        </div>

      )}

      {/* CARREGAMENTO */}

      {carregando && (

        <div
          role="status"
          className="mb-8 rounded-md bg-card px-5 py-4 text-sm text-azul-1"
        >
          Carregando...
        </div>

      )}

      {/* TRANSAÇÃO NÃO ENCONTRADA */}

      {!idInvalido &&
        estadoApi.status === "nao-encontrado" && (

          <div
            role="alert"
            className="mb-8 rounded-md bg-[#FFF0D4] px-5 py-4 text-sm text-azul-1"
          >

            <p className="font-semibold">
              Transação não encontrada.
            </p>

            <p className="mt-2">
              Retorne à consulta de transações.
            </p>

          </div>

      )}

      {/* ERRO DE CONSULTA */}

      {!idInvalido &&
        estadoApi.status === "erro" && (

          <div
            role="alert"
            className="mb-8 rounded-md bg-[#F9D4D8] px-5 py-4 text-sm text-red-800"
          >
            {estadoApi.mensagem}
          </div>

      )}

      {/* ERRO DE OPERAÇÃO */}

      {erroOperacao && (

        <div
          role="alert"
          className="mb-8 rounded-md bg-[#F9D4D8] px-5 py-4 text-sm text-red-800"
        >
          {erroOperacao}
        </div>

      )}

      {/* CONFIRMAÇÃO */}

      {mensagemOperacao && (

        <div
          role="status"
          className="mb-8 rounded-md bg-[#D0EEE8] px-5 py-4 text-sm font-semibold text-azul-1"
        >
          {mensagemOperacao}
        </div>

      )}

      {/* CONFERÊNCIA APÓS FALHA */}

      {revisarAntesDeRepetir && (

        <div className="mb-8 rounded-md border border-[#E8D09E] bg-[#FFF0D4] px-5 py-4 text-sm text-azul-1">

          <p className="font-semibold">
            Confira o resultado da operação
            antes de tentar novamente.
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-3">

            <ButtonLink
              href="/admin/estoque/consulta"
              variante="voltar"
              tamanho="sm"
            >
              Consultar estoque
            </ButtonLink>

            <ButtonLink
              href="/admin/estoque/transacoes"
              variante="voltar"
              tamanho="sm"
            >
              Consultar transações
            </ButtonLink>

            <Button
              type="button"
              variante="suave"
              tamanho="sm"
              disabled={
                ocupado ||
                estadoApi.status !== "sucesso"
              }
              onClick={() => {
                setRevisarAntesDeRepetir(false);
                setErroOperacao("");
              }}
            >
              Conferi os registros
            </Button>

          </div>

        </div>

      )}

      {/* DADOS DA TRANSAÇÃO */}

      {transacao && (
        <>

          {/* PRIMEIRA LINHA */}

          <section className="grid grid-cols-[1fr_1.4fr_1fr_0.8fr] items-end gap-10 px-2">

            <Campo
              titulo="ID da transação"
              valor={String(
                transacao.transacao_id
              )}
            />

            <Campo
              titulo="Tipo de transação"
              valor={
                transacao.transacao_tipo?.trim() ||
                "—"
              }
            />

            <Campo
              titulo="Data da transação"
              valor="—"
            />

            <CampoStatus
              status={obterStatusTransacaoApi(
                transacao
              )}
            />

          </section>

          {/* SEGUNDA LINHA */}

          <section className="mt-14 grid grid-cols-3 items-end gap-8 px-2">

            <Campo
              titulo="ID da solicitação"
              valor={
                transacao.solicitacao_id !== null

                  ? String(
                      transacao.solicitacao_id
                    )

                  : "Não vinculada"
              }
            />

            <Campo
              titulo="Responsável"
              valor="—"
            />

            <div className="flex items-center gap-3">

              <Button
                type="button"
                variante="secundario"
                tamanho="sm"
                disabled
                className="h-9 px-4 text-sm"
              >
                Editar
              </Button>

              <Button
                type="button"
                variante="cancelar"
                tamanho="sm"
                disabled={
                  operacoesBloqueadas ||
                  !podeCancelar
                }
                onClick={() =>
                  void cancelarTransacaoReal()
                }
                className="h-9 px-4 text-sm"
              >
                {operacao === "cancelar"
                  ? "Cancelando..."
                  : "Cancelar"}
              </Button>

            </div>

          </section>

          {/* RESUMO DOS ITENS */}

          <section className="mt-12 grid grid-cols-4 gap-5">

            {[
              {
                titulo: "Total de itens",
                valor: itens.length,
              },
              {
                titulo: "Itens ativos",
                valor: itensAtivos.length,
              },
              {
                titulo: "Itens removidos",
                valor: itensRemovidos.length,
              },
              {
                titulo: "Itens sem status",
                valor: itensSemStatus.length,
              },
            ].map((indicador) => (

              <div
                key={indicador.titulo}
                className="flex min-h-[100px] flex-col justify-between rounded-md bg-card p-5"
              >

                <p className="text-sm font-medium text-gray-700">
                  {indicador.titulo}
                </p>

                <p className="text-3xl font-bold text-azul-1">
                  {indicador.valor}
                </p>

              </div>

            ))}

          </section>

          {/* BOLSAS VINCULADAS */}

          <section className="mt-16 px-2">

            <h2 className="mb-6 text-xl font-bold text-preto">
              Bolsas vinculadas à transação
            </h2>

            {/* ADICIONAR BOLSA */}

            {podeAdicionar && (

              <div className="mb-8 rounded-md border border-gray-300 bg-card p-5">

                <h3 className="mb-5 text-lg font-semibold text-azul-1">
                  Adicionar bolsa
                </h3>

                {estadoEstoque.status === "carregando" && (

                  <p
                    role="status"
                    className="mb-4 text-sm text-gray-600"
                  >
                    Carregando bolsas disponíveis...
                  </p>

                )}

                {estadoEstoque.status === "erro" && (

                  <p
                    role="alert"
                    className="mb-4 rounded-md bg-[#F9D4D8] px-4 py-3 text-sm text-red-800"
                  >
                    {estadoEstoque.mensagem}
                  </p>

                )}

                <div className="grid grid-cols-[1.5fr_1fr_auto] items-end gap-5">

                  {/* SELECIONAR BOLSA */}

                  <div className="min-w-0">

                    <label
                      htmlFor="estoqueSelecionado"
                      className="mb-3 block text-sm font-semibold text-azul-1"
                    >
                      Bolsa disponível *
                    </label>

                    <select
                      id="estoqueSelecionado"
                      value={estoqueSelecionado}
                      onChange={(evento) =>
                        setEstoqueSelecionado(
                          evento.target.value
                        )
                      }
                      disabled={
                        operacoesBloqueadas ||
                        estadoEstoque.status !== "sucesso" ||
                        bolsasDisponiveis.length === 0
                      }
                      className={classeInput}
                    >

                      <option value="">

                        {estadoEstoque.status === "sucesso" &&
                        bolsasDisponiveis.length === 0

                          ? "Nenhuma bolsa disponível"

                          : "Selecione uma bolsa"}

                      </option>

                      {bolsasDisponiveis.map(
                        (registro) => (

                          <option
                            key={registro.estoque_id}
                            value={registro.estoque_id}
                          >

                            Bolsa {registro.bolsa_id}
                            {" — "}
                            Estoque {registro.estoque_id}

                          </option>

                        )
                      )}

                    </select>

                  </div>

                  {/* DESTINO */}

                  <div className="min-w-0">

                    <label
                      htmlFor="destinoItem"
                      className="mb-3 block text-sm font-semibold text-azul-1"
                    >
                      Destino *
                    </label>

                    <input
                      id="destinoItem"
                      type="text"
                      value={destino}
                      maxLength={45}
                      disabled={
                        operacoesBloqueadas ||
                        estadoEstoque.status !== "sucesso"
                      }
                      onChange={(evento) =>
                        setDestino(
                          evento.target.value
                        )
                      }
                      placeholder="Informe o destino"
                      className={classeInput}
                    />

                  </div>

                  {/* BOTÃO ADICIONAR */}

                  <Button
                    type="button"
                    variante="secundario"
                    tamanho="sm"
                    className="h-9 px-5 text-sm"
                    disabled={
                      operacoesBloqueadas ||
                      estadoEstoque.status !== "sucesso" ||
                      !bolsasDisponiveis.some(
                        (registro) =>
                          String(
                            registro.estoque_id
                          ) === estoqueSelecionado
                      ) ||
                      !destino.trim()
                    }
                    onClick={() =>
                      void adicionarBolsaReal()
                    }
                  >

                    {operacao === "adicionar"

                      ? "Adicionando..."

                      : "+ Adicionar bolsa"}

                  </Button>

                </div>

                <p className="mt-4 text-sm text-gray-600">
                  A inclusão registra imediatamente a saída
                  da bolsa do estoque. Utilize somente
                  bolsas com descarte previamente autorizado.
                </p>

              </div>

            )}

            {/* TABELA DE ITENS */}

            <div className="overflow-x-auto bg-card">

              <table className="w-full border-collapse text-center text-sm">

                <thead className="bg-[#D1E1F1] text-azul-1">

                  <tr>

                    <th className="px-4 py-3">
                      ID do Item
                    </th>

                    <th className="px-4 py-3">
                      ID da Bolsa
                    </th>

                    <th className="px-4 py-3">
                      ID do Estoque
                    </th>

                    <th className="px-4 py-3">
                      Destino
                    </th>

                    <th className="px-4 py-3">
                      Data da Saída
                    </th>

                    <th className="px-4 py-3">
                      Situação
                    </th>

                    {possuiPermissao && (

                      <th className="px-4 py-3">
                        Ações
                      </th>

                    )}

                  </tr>

                </thead>

                <tbody>

                  {itens.map((item) => (

                    <tr
                      key={item.transacao_item_id}
                      className="h-[86px] border-b border-gray-100 text-preto hover:bg-gray-50"
                    >

                      <td className="px-4 font-medium">
                        {item.transacao_item_id}
                      </td>

                      <td className="px-4 font-semibold">

                        {ocupado ? (

                          <span className="text-azul-1">
                            {item.bolsa_id}
                          </span>

                        ) : (

                          <Link
                            href={`/admin/estoque/consulta/detalhe?id=${encodeURIComponent(
                              String(item.estoque_id)
                            )}`}
                            aria-label={`Consultar detalhes da bolsa ${item.bolsa_id}`}
                            title={`Consultar bolsa ${item.bolsa_id}`}
                            className="font-semibold text-azul-1 hover:underline"
                          >
                            {item.bolsa_id}
                          </Link>

                        )}

                      </td>

                      <td className="px-4 font-medium">
                        {item.estoque_id}
                      </td>

                      <td className="px-4 font-medium">

                        {item.transacao_item_destino.trim() ||
                          "—"}

                      </td>

                      <td className="px-4 font-medium">

                        {formatarDataSaidaApi(
                          item.transacao_item_data_saida
                        )}

                      </td>

                      <td className="px-4">

                        <span
                          className={`inline-block rounded-full px-3 py-2 text-xs font-semibold text-azul-1 ${
                            item.transacao_item_status ===
                            STATUS_ITEM_TRANSACAO.ATIVO

                              ? "bg-[#D0EEE8]"

                              : "bg-gray-200"
                          }`}
                        >

                          {obterStatusItemApi(
                            item
                          )}

                        </span>

                      </td>

                      {/* REMOVER ITEM */}

                      {possuiPermissao && (

                        <td className="px-4 py-3">

                          {item.transacao_item_status ===
                          STATUS_ITEM_TRANSACAO.ATIVO ? (

                            <Button
                              type="button"
                              variante="cancelar"
                              tamanho="sm"
                              className="h-9 px-3 text-sm"
                              disabled={
                                operacoesBloqueadas ||
                                !podeRemover
                              }
                              aria-label={`Remover item ${item.transacao_item_id}`}
                              onClick={() =>
                                void removerItemReal(item)
                              }
                            >

                              {operacao === "remover" &&
                              itemEmRemocao ===
                                item.transacao_item_id

                                ? "Removendo..."

                                : "Remover"}

                            </Button>

                          ) : (

                            <span className="text-sm text-gray-500">

                              {item.transacao_item_status ===
                              STATUS_ITEM_TRANSACAO.REMOVIDO

                                ? "Removido"

                                : "—"}

                            </span>

                          )}

                        </td>

                      )}

                    </tr>

                  ))}

                  {itens.length === 0 && (

                    <tr>

                      <td
                        colSpan={
                          possuiPermissao ? 7 : 6
                        }
                        className="px-4 py-12 text-gray-600"
                      >
                        Nenhuma bolsa vinculada à transação.
                      </td>

                    </tr>

                  )}

                </tbody>

              </table>

            </div>

            {itens.length > 0 && (

              <p className="mt-3 text-sm text-gray-600">
                Clique no ID de uma bolsa para consultar
                seus detalhes e histórico de movimentações.
              </p>

            )}

          </section>

          {/* OBSERVAÇÕES */}

          <section className="mt-14 px-2">

            <h2 className="mb-4 text-xl font-bold text-preto">
              Observações
            </h2>

            <div className="min-h-[120px] whitespace-pre-wrap break-words rounded-md border border-gray-300 bg-card px-5 py-4 text-sm text-gray-500">
              —
            </div>

          </section>

        </>
      )}

    </EstruturaDetalhes>
  );
}

// ======================================================
// PARÂMETROS RECEBIDOS PELA URL
// ======================================================

function DetalhesTransacaoComParametros() {
  const parametros =
    useSearchParams();

  const router =
    useRouter();

  const {
    noNavegador,
    possuiSessao,
  } = useUsuarioEstoque();

  const id =
    parametros.get("id") ?? "";

  const origem =
    parametros.get("origem") ?? "";

  const origemDemonstrativa =
    origem === "demonstracao";

  const dataReferencia =
    useSyncExternalStore(
      inscreverNavegador,
      obterDataHoje,
      obterSnapshotServidor
    );

  // ====================================================
  // PROTEGER CONSULTAS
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

  if (
    !USAR_MOCK &&
    (!noNavegador || !possuiSessao)
  ) {
    return null;
  }

  // ====================================================
  // MODO LOCALHOST
  // ====================================================

  if (USAR_MOCK) {
    if (!dataReferencia) {
      return null;
    }

    return (
      <DetalhesTransacaoLocal
        key={`mock:${dataReferencia}:${id}`}
        id={id}
        dataReferencia={dataReferencia}
      />
    );
  }

  // ====================================================
  // BASE COMPLEMENTAR
  // ====================================================

  if (origemDemonstrativa) {
    if (!USAR_DEMONSTRACAO) {
      return (
        <EstruturaDetalhes>

          <div
            role="alert"
            className="rounded-md bg-[#FFF0D4] px-5 py-4 text-sm text-azul-1"
          >
            Transação não encontrada.
          </div>

        </EstruturaDetalhes>
      );
    }

    if (!dataReferencia) {
      return null;
    }

    return (
      <DetalhesTransacaoLocal
        key={`${origem}:${dataReferencia}:${id}`}
        id={id}
        dataReferencia={dataReferencia}
        origemDemonstrativa
      />
    );
  }

  // ====================================================
  // CONSULTA DA API
  // ====================================================

  return (
    <DetalhesTransacaoApi
      key={`api:${id}`}
      id={id}
    />
  );
}

// ======================================================
// EXPORTAÇÃO ESTÁTICA
// ======================================================

export default function DetalhesTransacaoPage() {
  return (
    <Suspense fallback={null}>
      <DetalhesTransacaoComParametros />
    </Suspense>
  );
}

// ======================================================
// FIM - DETALHES DA TRANSAÇÃO DO MS2 ESTOQUE
// ======================================================