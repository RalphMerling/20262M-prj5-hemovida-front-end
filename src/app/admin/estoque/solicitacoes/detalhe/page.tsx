
"use client";

import Link from "next/link";

import {
  useRouter,
  useSearchParams,
} from "next/navigation";

import {
  Suspense,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";

import { Plus, Trash2 } from "lucide-react";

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

import { USAR_MOCK } from "@/services/api";

// ======================================================
// BASE COMPARTILHADA DE ESTOQUE
// ======================================================

import {
  obterDataHoje,
  type TipoSanguineo,
} from "@/data/estoque/bolsas";

// ======================================================
// BASE COMPARTILHADA DE SOLICITAÇÕES
// ======================================================

import {
  USAR_SOLICITACOES_ACADEMICAS,
  podeOperarSolicitacoesAcademicas,
  HOSPITAIS_SOLICITACOES,
  TIPOS_SANGUINEOS_SOLICITACOES,
  inscreverSolicitacoes,
  obterSnapshotSolicitacoes,
  obterSnapshotSolicitacoesServidor,
  obterBolsasParaSolicitacao,
  obterBolsaVinculadaSolicitacao,
  atualizarSolicitacao,
  vincularBolsaSolicitacao,
  removerBolsaSolicitacao,
  aprovarSolicitacao,
  cancelarSolicitacao,
  type Solicitacao,
  type StatusSolicitacao,
  type DadosEdicaoSolicitacao,
  type ResultadoOperacaoSolicitacao,
} from "@/data/estoque/solicitacoes";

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

function obterSnapshotDataServidor() {
  return "";
}

// ======================================================
// RECUPERAR USUÁRIO AUTENTICADO
// ======================================================

function useUsuarioEstoque() {
  const noNavegador = useSyncExternalStore(
    inscreverNavegador,
    estaNoNavegador,
    estaNoServidor
  );

  const sessao =
    noNavegador
      ? lerSessao()
      : null;

  return {
    noNavegador,

    possuiSessao:
      Boolean(sessao?.token),

    usuarioEstoque: {
      nome: sessao?.nome ?? "",

      cargo: sessao
        ? CARGO_POR_PERFIL[sessao.perfil]
        : "",
    },
  };
}

// ======================================================
// FORMATAÇÃO DE DATA
// ======================================================

function formatarData(
  data: string | null | undefined
): string {
  if (!data) {
    return "—";
  }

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
// CORES DOS STATUS
// ======================================================

function corStatus(
  status: StatusSolicitacao
): string {
  switch (status) {
    case "Entregue":
      return "bg-[#D0EEE8]";

    case "Aprovada":
      return "bg-[#CDE9D5]";

    case "Pendente":
      return "bg-[#FFF0D4]";

    case "Cancelada":
      return "bg-[#F9D4D8]";
  }
}

// ======================================================
// ESTILOS COMPARTILHADOS
// ======================================================

const classeLabel =
  "mb-3 block text-xl font-semibold text-preto";

const classeCampoEdicao =
  "min-h-10 w-full rounded-md border border-azul-2 " +
  "bg-card px-4 py-2 text-sm text-preto outline-none " +
  "focus:ring-1 focus:ring-azul-2";

const classeBotaoAcao =
  "h-11 shrink-0 px-5 text-sm";

const classeBotaoVoltar =
  "h-11 min-w-[160px] shrink-0 px-5 text-sm";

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

      <p className={classeLabel}>
        {titulo}
      </p>

      <div className="min-h-10 break-words rounded-md border border-gray-300 bg-card px-4 py-2 text-sm font-semibold text-preto">
        {valor}
      </div>

    </div>
  );
}

// ======================================================
// TÍTULO E SETA DE RETORNO
// ======================================================

function TituloPagina() {
  return (
    <div className="flex items-center gap-5">

      <Link
        href="/admin/estoque/solicitacoes"
        aria-label="Voltar para Solicitações"
        className="text-4xl text-preto hover:text-azul-1"
      >
        ←
      </Link>

      <h1 className="text-2xl font-bold text-azul-1">
        Detalhes da solicitação
      </h1>

    </div>
  );
}

// ======================================================
// BOTÃO VOLTAR
// ======================================================

function BotaoVoltar() {
  return (
    <ButtonLink
      href="/admin/estoque/solicitacoes"
      variante="voltar"
      tamanho="sm"
      className={classeBotaoVoltar}
    >
      Voltar
    </ButtonLink>
  );
}

// ======================================================
// CABEÇALHO DA TABELA DE BOLSAS
// ======================================================

function CabecalhoBolsas() {
  return (
    <thead className="bg-[#D1E1F1] text-azul-1">

      <tr>

        <th className="px-4 py-3">
          ID da bolsa
        </th>

        <th className="px-4 py-3">
          Tipo sanguíneo
        </th>

        <th className="px-4 py-3">
          Volume
        </th>

        <th className="px-4 py-3">
          Validade
        </th>

        <th className="px-4 py-3">
          Situação
        </th>

        <th className="px-4 py-3">
          Ação
        </th>

      </tr>

    </thead>
  );
}

// ======================================================
// CABEÇALHO DO HISTÓRICO DE ATENDIMENTO
// ======================================================

function CabecalhoHistorico() {
  return (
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

        <th className="px-4 py-3">
          Responsável
        </th>

      </tr>

    </thead>
  );
}

// ======================================================
// DETALHES DA SOLICITAÇÃO
// ======================================================

function DetalhesSolicitacaoLocal({
  id,
}: {
  id: string;
}) {

  // ====================================================
  // NAVEGAÇÃO
  // ====================================================

  const router = useRouter();

  // ====================================================
  // USUÁRIO AUTENTICADO
  // ====================================================

  const {
    noNavegador,
    possuiSessao,
    usuarioEstoque,
  } = useUsuarioEstoque();

  // ====================================================
  // PROTEGER ACESSO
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

  const dataReferencia = useSyncExternalStore(
    inscreverNavegador,
    obterDataHoje,
    obterSnapshotDataServidor
  );

  // ====================================================
  // MONITORAR SOLICITAÇÕES
  // ====================================================

  const snapshot = useSyncExternalStore(
    inscreverSolicitacoes,
    obterSnapshotSolicitacoes,
    obterSnapshotSolicitacoesServidor
  );

  // ====================================================
  // RECUPERAR SOLICITAÇÕES
  // ====================================================

  const solicitacoes =
    useMemo<Solicitacao[]>(() => {
      if (!snapshot) {
        return [];
      }

      try {
        const registros: unknown =
          JSON.parse(snapshot);

        if (
          !Array.isArray(registros)
        ) {
          return [];
        }

        return registros as Solicitacao[];

      } catch {
        return [];
      }
    }, [snapshot]);

  // ====================================================
  // LOCALIZAR SOLICITAÇÃO
  // ====================================================

  const solicitacao =
    useMemo(() => {

      return (
        solicitacoes.find(
          (item) =>
            item.id ===
            id.trim().toUpperCase()
        ) ?? null
      );

    }, [
      solicitacoes,
      id,
    ]);

  // ====================================================
  // ESTADOS DA INTERFACE
  // ====================================================

  const [
    dadosEdicao,
    setDadosEdicao,
  ] = useState<DadosEdicaoSolicitacao | null>(
    null
  );

  const [
    selecionandoBolsa,
    setSelecionandoBolsa,
  ] = useState(false);

  const [
    bolsaSelecionada,
    setBolsaSelecionada,
  ] = useState("");

  const [
    mensagem,
    setMensagem,
  ] = useState("");

  const [
    erro,
    setErro,
  ] = useState("");

  // ====================================================
  // AGUARDAR CARREGAMENTO
  // ====================================================

  if (
    !noNavegador ||
    !dataReferencia
  ) {
    return null;
  }

  // ====================================================
  // PROTEGER INTERFACE
  // ====================================================

  if (
    !USAR_MOCK &&
    !possuiSessao
  ) {
    return null;
  }

  // ====================================================
  // SOLICITAÇÃO NÃO ENCONTRADA
  // ====================================================

  if (!solicitacao) {
    return (
      <div className="flex min-h-screen bg-cinza-azulado">

        <Sidebar
          itens={MENU_ESTOQUE}
          usuario={usuarioEstoque}
        />

        <main className="flex min-w-0 flex-1 flex-col px-12 py-12">

          <div className="mb-10">

            <TituloPagina />

          </div>

          <div
            role="alert"
            className="rounded-md bg-[#FFF0D4] px-5 py-4 text-sm text-azul-1"
          >

            <p className="font-semibold">
              Solicitação não encontrada.
            </p>

            <p className="mt-2">
              Retorne à consulta de solicitações.
            </p>

          </div>

          <div className="mt-auto flex justify-end pt-24">

            <BotaoVoltar />

          </div>

        </main>

      </div>
    );
  }

  // ====================================================
  // DADOS ATUAIS DA SOLICITAÇÃO
  // ====================================================

  const idSolicitacao =
    solicitacao.id;

  const status =
    solicitacao.status;

  const pendente =
    status === "Pendente";

  const somenteConsulta =
    !podeOperarSolicitacoesAcademicas();

  const podeEditar =
    !somenteConsulta &&
    pendente;

  const editando =
    podeEditar &&
    dadosEdicao !== null;

  const hospital =
    dadosEdicao?.hospital ??
    solicitacao.hospital;

  const profissional =
    dadosEdicao?.profissional ??
    solicitacao.profissional;

  const tipoSanguineo =
    dadosEdicao?.tipoSanguineo ??
    solicitacao.tipoSanguineo;

  // ====================================================
  // BOLSA VINCULADA
  // ====================================================

  const possuiVinculo =
    solicitacao.bolsa !== null;

  const bolsaVinculada =
    possuiVinculo

      ? obterBolsaVinculadaSolicitacao(
          idSolicitacao,
          dataReferencia
        )

      : null;

  // ====================================================
  // PERMISSÕES DAS OPERAÇÕES
  // ====================================================

  const podeVincular =
    !somenteConsulta &&
    pendente &&
    !editando &&
    !possuiVinculo;

  const podeRemover =
    !somenteConsulta &&
    pendente &&
    !editando &&
    possuiVinculo &&
    !selecionandoBolsa;

  const podeAprovar =
    !somenteConsulta &&
    pendente &&
    !editando &&
    possuiVinculo &&
    bolsaVinculada !== null &&
    !selecionandoBolsa;

  const podeCancelar =
    !somenteConsulta &&
    pendente &&
    !editando &&
    !selecionandoBolsa;

  // ====================================================
  // BOLSAS ELEGÍVEIS PARA VINCULAÇÃO
  // ====================================================

  const bolsasDisponiveis =
    selecionandoBolsa &&
    podeVincular

      ? obterBolsasParaSolicitacao(
          idSolicitacao,
          dataReferencia
        )

      : [];

  // ====================================================
  // LIMPAR MENSAGENS
  // ====================================================

  function limparMensagens() {
    setErro("");
    setMensagem("");
  }

  // ====================================================
  // VALIDAR PERMISSÃO ANTES DAS OPERAÇÕES
  // ====================================================

  function validarPermissao(): boolean {

    if (!USAR_MOCK) {
      const sessaoAtual =
        lerSessao();

      if (!sessaoAtual?.token) {
        router.replace(
          "/admin/login"
        );

        return false;
      }
    }

    if (
      !podeOperarSolicitacoesAcademicas()
    ) {
      setErro(
        "Você não possui permissão para realizar esta operação."
      );

      return false;
    }

    return true;
  }

  // ====================================================
  // TRATAR RESULTADO DAS OPERAÇÕES
  // ====================================================

  function tratarResultado(
    resultado: ResultadoOperacaoSolicitacao,
    textoSucesso: string
  ): boolean {

    limparMensagens();

    if (!resultado.sucesso) {
      setErro(
        resultado.erro
      );

      return false;
    }

    setMensagem(
      textoSucesso
    );

    return true;
  }

  // ====================================================
  // INICIAR EDIÇÃO
  // ====================================================

  function iniciarEdicao() {

    if (
      !podeEditar ||
      !solicitacao ||
      selecionandoBolsa
    ) {
      return;
    }

    if (!validarPermissao()) {
      return;
    }

    limparMensagens();

    setDadosEdicao({
      hospital:
        solicitacao.hospital,

      profissional:
        solicitacao.profissional,

      tipoSanguineo:
        solicitacao.tipoSanguineo,
    });
  }

  // ====================================================
  // SALVAR EDIÇÃO
  // ====================================================

  function salvarEdicao() {

    if (
      !podeEditar ||
      !dadosEdicao
    ) {
      return;
    }

    if (!validarPermissao()) {
      return;
    }

    const resultado =
      atualizarSolicitacao(
        idSolicitacao,
        dadosEdicao
      );

    if (
      tratarResultado(
        resultado,
        "Solicitação atualizada com sucesso."
      )
    ) {
      setDadosEdicao(null);
    }
  }

  // ====================================================
  // DESCARTAR EDIÇÃO
  // ====================================================

  function descartarEdicao() {

    setDadosEdicao(null);

    limparMensagens();
  }

  // ====================================================
  // ABRIR SELEÇÃO DE BOLSAS
  // ====================================================

  function abrirSelecaoBolsa() {

    if (!podeVincular) {
      return;
    }

    if (!validarPermissao()) {
      return;
    }

    limparMensagens();

    setBolsaSelecionada("");

    setSelecionandoBolsa(true);
  }

  // ====================================================
  // FECHAR SELEÇÃO DE BOLSAS
  // ====================================================

  function fecharSelecaoBolsa() {

    setSelecionandoBolsa(false);

    setBolsaSelecionada("");

    limparMensagens();
  }

  // ====================================================
  // CONFIRMAR VÍNCULO
  // ====================================================

  function confirmarVinculo() {

    if (
      !podeVincular ||
      !selecionandoBolsa
    ) {
      return;
    }

    if (!validarPermissao()) {
      return;
    }

    if (!bolsaSelecionada) {
      setErro(
        "Selecione uma bolsa para continuar."
      );

      return;
    }

    const resultado =
      vincularBolsaSolicitacao(
        idSolicitacao,
        bolsaSelecionada,
        obterDataHoje()
      );

    if (
      tratarResultado(
        resultado,
        "Bolsa vinculada com sucesso."
      )
    ) {

      setSelecionandoBolsa(false);

      setBolsaSelecionada("");
    }
  }

  // ====================================================
  // REMOVER VÍNCULO
  // ====================================================

  function removerVinculo() {

    if (!podeRemover) {
      return;
    }

    if (!validarPermissao()) {
      return;
    }

    const confirmar =
      window.confirm(
        `Deseja remover o vínculo da bolsa ${
          solicitacao?.bolsa ?? ""
        }?`
      );

    if (!confirmar) {
      return;
    }

    const resultado =
      removerBolsaSolicitacao(
        idSolicitacao
      );

    tratarResultado(
      resultado,
      "Vínculo removido com sucesso."
    );
  }

  // ====================================================
  // APROVAR SOLICITAÇÃO
  // ====================================================

  function confirmarAprovacao() {

    if (!podeAprovar) {
      return;
    }

    if (!validarPermissao()) {
      return;
    }

    const confirmar =
      window.confirm(
        `Deseja aprovar a solicitação ${idSolicitacao}?`
      );

    if (!confirmar) {
      return;
    }

    const resultado =
      aprovarSolicitacao(
        idSolicitacao,
        obterDataHoje()
      );

    if (
      tratarResultado(
        resultado,
        "Solicitação aprovada com sucesso."
      )
    ) {

      setDadosEdicao(null);

      setSelecionandoBolsa(false);

      setBolsaSelecionada("");
    }
  }

  // ====================================================
  // CANCELAR SOLICITAÇÃO
  // ====================================================

  function confirmarCancelamento() {

    if (!podeCancelar) {
      return;
    }

    if (!validarPermissao()) {
      return;
    }

    const confirmar =
      window.confirm(
        `Deseja cancelar a solicitação ${idSolicitacao}?`
      );

    if (!confirmar) {
      return;
    }

    const resultado =
      cancelarSolicitacao(
        idSolicitacao
      );

    if (
      tratarResultado(
        resultado,
        "Solicitação cancelada com sucesso."
      )
    ) {

      setDadosEdicao(null);

      setSelecionandoBolsa(false);

      setBolsaSelecionada("");
    }
  }

  // ====================================================
  // INTERFACE DA PÁGINA
  // ====================================================

  return (
    <div className="flex min-h-screen bg-cinza-azulado">

      {/* SIDEBAR COMPARTILHADA */}

      <Sidebar
        itens={MENU_ESTOQUE}
        usuario={usuarioEstoque}
      />

      <main className="flex min-w-0 flex-1 flex-col px-12 py-12">

        {/* ============================================
            TÍTULO E STATUS
            ============================================ */}

        <div className="mb-10 flex items-center justify-between gap-4">

          <TituloPagina />

          <span
            className={`shrink-0 rounded-full px-7 py-2 text-sm font-semibold text-azul-1 ${corStatus(
              status
            )}`}
          >
            {status}
          </span>

        </div>

        {/* ============================================
            IDENTIFICAÇÃO DA SOLICITAÇÃO
            ============================================ */}

        <section className="mb-12 grid grid-cols-3 gap-x-16 px-2">

          <Campo
            titulo="ID da solicitação"
            valor={idSolicitacao}
          />

        </section>

        {/* ============================================
            DADOS DA SOLICITAÇÃO
            ============================================ */}

        <section className="grid grid-cols-3 gap-x-16 gap-y-12 px-2">

          {/* ID DA BOLSA */}

          <Campo
            titulo="ID da bolsa"
            valor={
              solicitacao.bolsa ??
              "Não vinculada"
            }
          />

          {/* DATA DA SOLICITAÇÃO */}

          <Campo
            titulo="Data da solicitação"
            valor={formatarData(
              solicitacao.data
            )}
          />

          {/* HOSPITAL SOLICITANTE */}

          <div className="min-w-0">

            {editando ? (
              <>

                <label
                  htmlFor="hospital"
                  className={classeLabel}
                >
                  Hospital Solicitante
                </label>

                <select
                  id="hospital"
                  value={hospital}
                  onChange={(evento) =>
                    setDadosEdicao(
                      (dados) =>
                        dados
                          ? {
                              ...dados,

                              hospital:
                                evento.target.value,
                            }
                          : dados
                    )
                  }
                  className={classeCampoEdicao}
                >

                  {HOSPITAIS_SOLICITACOES.map(
                    (item) => (

                      <option
                        key={item}
                        value={item}
                      >
                        {item}
                      </option>

                    )
                  )}

                </select>

              </>
            ) : (

              <Campo
                titulo="Hospital Solicitante"
                valor={hospital}
              />

            )}

          </div>

          {/* PROFISSIONAL SOLICITANTE */}

          <div className="min-w-0">

            {editando ? (
              <>

                <label
                  htmlFor="profissional"
                  className={classeLabel}
                >
                  Profissional Solicitante
                </label>

                <input
                  id="profissional"
                  type="text"
                  value={profissional}
                  onChange={(evento) =>
                    setDadosEdicao(
                      (dados) =>
                        dados
                          ? {
                              ...dados,

                              profissional:
                                evento.target.value,
                            }
                          : dados
                    )
                  }
                  className={classeCampoEdicao}
                />

              </>
            ) : (

              <Campo
                titulo="Profissional Solicitante"
                valor={profissional}
              />

            )}

          </div>

          {/* TIPO SANGUÍNEO */}

          <div className="min-w-0">

            {editando ? (
              <>

                <label
                  htmlFor="tipoSanguineo"
                  className={classeLabel}
                >
                  Tipo sanguíneo
                </label>

                <select
                  id="tipoSanguineo"
                  value={tipoSanguineo}
                  disabled={possuiVinculo}
                  onChange={(evento) =>
                    setDadosEdicao(
                      (dados) =>
                        dados
                          ? {
                              ...dados,

                              tipoSanguineo:
                                evento.target
                                  .value as TipoSanguineo,
                            }
                          : dados
                    )
                  }
                  className={`${classeCampoEdicao} disabled:cursor-not-allowed disabled:bg-gray-100`}
                >

                  {TIPOS_SANGUINEOS_SOLICITACOES.map(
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

                {possuiVinculo && (

                  <p className="mt-2 text-xs text-gray-600">
                    Remova o vínculo antes de alterar
                    o tipo sanguíneo.
                  </p>

                )}

              </>
            ) : (

              <Campo
                titulo="Tipo sanguíneo"
                valor={tipoSanguineo}
              />

            )}

          </div>

          {/* ENTRADA NO ESTOQUE */}

          <Campo
            titulo="Entrada no estoque"
            valor={formatarData(
              solicitacao.entradaEstoque
            )}
          />

        </section>

        {/* ============================================
            BOLSAS VINCULADAS
            ============================================ */}

        <section className="mt-16 px-2">

          <div className="mb-5 flex items-center justify-between">

            <h2 className="text-xl font-bold text-preto">
              Bolsas vinculadas
            </h2>

            {/* BOTÃO VINCULAR BOLSA */}

            {pendente && (

              <Button
                type="button"
                variante="secundario"
                tamanho="sm"
                disabled={
                  !podeVincular ||
                  selecionandoBolsa
                }
                onClick={abrirSelecaoBolsa}
                className={`${classeBotaoAcao} flex items-center gap-2`}
              >

                <Plus
                  size={18}
                  aria-hidden="true"
                />

                Vincular bolsa

              </Button>

            )}

          </div>

          {/* ORIENTAÇÕES SOBRE O VÍNCULO */}

          <p className="mb-5 text-sm font-medium text-gray-600">

            {status === "Cancelada"

              ? "Solicitação cancelada."

              : status === "Entregue"

                ? "Bolsa vinculada ao atendimento da solicitação."

                : possuiVinculo

                  ? "Bolsa vinculada à solicitação."

                  : somenteConsulta

                    ? "Nenhuma bolsa vinculada à solicitação."

                    : "Vincule uma bolsa para aprovar a solicitação."}

          </p>

          {/* ==========================================
              PAINEL DE SELEÇÃO DE BOLSAS
              ========================================== */}

          {selecionandoBolsa &&
            podeVincular && (

              <div className="mb-8 rounded-md border border-gray-300 bg-card p-6">

                <h3 className="mb-2 text-lg font-bold text-azul-1">
                  Selecionar bolsa do estoque
                </h3>

                <p className="mb-5 text-sm text-gray-600">

                  Bolsas disponíveis do tipo sanguíneo{" "}

                  <strong>
                    {solicitacao.tipoSanguineo}
                  </strong>

                </p>

                <div className="overflow-x-auto">

                  <table className="w-full border-collapse text-center text-sm">

                    <thead className="bg-[#D1E1F1] text-azul-1">

                      <tr>

                        <th className="px-3 py-3">
                          Selecionar
                        </th>

                        <th className="px-3 py-3">
                          ID da bolsa
                        </th>

                        <th className="px-3 py-3">
                          Tipo sanguíneo
                        </th>

                        <th className="px-3 py-3">
                          Volume
                        </th>

                        <th className="px-3 py-3">
                          Validade
                        </th>

                        <th className="px-3 py-3">
                          Status
                        </th>

                      </tr>

                    </thead>

                    <tbody>

                      {bolsasDisponiveis.map(
                        (bolsa) => (

                          <tr
                            key={bolsa.id}
                            className={`h-16 border-b border-gray-200 text-preto ${
                              bolsaSelecionada === bolsa.id

                                ? "bg-[#E8F0F8]"

                                : "hover:bg-gray-50"
                            }`}
                          >

                            {/* SELECIONAR BOLSA */}

                            <td className="px-3">

                              <input
                                type="radio"
                                name="bolsaSelecionada"
                                value={bolsa.id}
                                checked={
                                  bolsaSelecionada ===
                                  bolsa.id
                                }
                                onChange={() =>
                                  setBolsaSelecionada(
                                    bolsa.id
                                  )
                                }
                                aria-label={`Selecionar bolsa ${bolsa.id}`}
                                className="h-4 w-4 cursor-pointer accent-[#1B3557]"
                              />

                            </td>

                            {/* ID DA BOLSA */}

                            <td className="px-3 font-semibold text-azul-1">
                              {bolsa.id}
                            </td>

                            {/* TIPO SANGUÍNEO */}

                            <td className="px-3 font-semibold">
                              {bolsa.tipo}
                            </td>

                            {/* VOLUME */}

                            <td className="px-3">
                              {bolsa.volume} mL
                            </td>

                            {/* VALIDADE */}

                            <td className="px-3">
                              {formatarData(
                                bolsa.validade
                              )}
                            </td>

                            {/* STATUS */}

                            <td className="px-3">

                              <span
                                className={`inline-block rounded-full px-3 py-2 text-xs font-semibold ${
                                  bolsa.status === "A vencer"

                                    ? "bg-[#FFF0D4] text-azul-1"

                                    : "bg-[#D0EEE8] text-azul-1"
                                }`}
                              >
                                {bolsa.status}
                              </span>

                            </td>

                          </tr>

                        )
                      )}

                      {/* NENHUMA BOLSA DISPONÍVEL */}

                      {bolsasDisponiveis.length === 0 && (

                        <tr>

                          <td
                            colSpan={6}
                            className="px-4 py-12 text-gray-600"
                          >
                            Nenhuma bolsa elegível para
                            esta solicitação.
                          </td>

                        </tr>

                      )}

                    </tbody>

                  </table>

                </div>

                {/* BOTÕES DA SELEÇÃO */}

                <div className="mt-6 flex items-center justify-between">

                  <p className="text-sm font-medium text-gray-600">

                    {bolsasDisponiveis.length}

                    {" bolsa(s) encontrada(s)."}

                  </p>

                  <div className="flex gap-3">

                    <Button
                      type="button"
                      variante="voltar"
                      tamanho="sm"
                      onClick={fecharSelecaoBolsa}
                      className={classeBotaoAcao}
                    >
                      Cancelar
                    </Button>

                    <Button
                      type="button"
                      variante="secundario"
                      tamanho="sm"
                      disabled={
                        !bolsasDisponiveis.some(
                          (bolsa) =>
                            bolsa.id ===
                            bolsaSelecionada
                        )
                      }
                      onClick={confirmarVinculo}
                      className={classeBotaoAcao}
                    >
                      Confirmar vínculo
                    </Button>

                  </div>

                </div>

              </div>

            )}

          {/* ==========================================
              REGISTROS ENTREGUES
              ========================================== */}

          {status === "Entregue" ? (

            <div className="overflow-x-auto bg-card">

              <table className="w-full border-collapse text-center text-sm">

                <CabecalhoHistorico />

                <tbody>

                  {solicitacao.bolsa ? (

                    <tr className="h-20 text-preto">

                      <td className="px-4 font-medium">

                        {formatarData(
                          solicitacao.data
                        )}

                      </td>

                      <td className="px-4 font-medium">
                        Saída para Hospital
                      </td>

                      <td className="px-4 font-medium">
                        {idSolicitacao}
                      </td>

                      <td className="px-4 font-medium">
                        Equipe HemoVida
                      </td>

                    </tr>

                  ) : (

                    <tr>

                      <td
                        colSpan={4}
                        className="h-28 px-4 text-gray-500"
                      >
                        Nenhuma bolsa vinculada
                      </td>

                    </tr>

                  )}

                </tbody>

              </table>

            </div>

          ) : (

            /* ========================================
               BOLSAS VINCULADAS
               ======================================== */

            <div className="overflow-x-auto bg-card">

              <table className="w-full border-collapse text-center text-sm">

                <CabecalhoBolsas />

                <tbody>

                  {possuiVinculo ? (

                    <tr className="h-20 border-b border-gray-100 text-preto">

                      {/* ID DA BOLSA */}

                      <td className="px-4 font-semibold text-azul-1">

                        {solicitacao.bolsa}

                      </td>

                      {/* TIPO SANGUÍNEO */}

                      <td className="px-4 font-semibold">

                        {bolsaVinculada?.tipo ?? "—"}

                      </td>

                      {/* VOLUME */}

                      <td className="px-4">

                        {bolsaVinculada

                          ? `${bolsaVinculada.volume} mL`

                          : "—"}

                      </td>

                      {/* VALIDADE */}

                      <td className="px-4">

                        {formatarData(
                          bolsaVinculada?.validade
                        )}

                      </td>

                      {/* SITUAÇÃO DA BOLSA */}

                      <td className="px-4">

                        {bolsaVinculada ? (

                          <span className="inline-block rounded-full bg-[#D1E1F1] px-4 py-2 text-xs font-semibold text-azul-1">

                            Reservada

                          </span>

                        ) : (

                          <span className="text-sm font-medium text-red-700">

                            Indisponível

                          </span>

                        )}

                      </td>

                      {/* REMOVER VÍNCULO */}

                      <td className="px-4">

                        {podeRemover ? (

                          <button
                            type="button"
                            onClick={removerVinculo}
                            aria-label={`Remover vínculo da bolsa ${solicitacao.bolsa}`}
                            title="Remover vínculo"
                            className="inline-flex rounded-md p-2 text-red-700 hover:bg-red-100"
                          >

                            <Trash2
                              size={21}
                              aria-hidden="true"
                            />

                          </button>

                        ) : (

                          <span className="text-gray-400">

                            —

                          </span>

                        )}

                      </td>

                    </tr>

                  ) : (

                    <tr>

                      <td
                        colSpan={6}
                        className="h-28 px-4 text-center text-lg font-semibold text-gray-400"
                      >

                        Nenhuma bolsa vinculada

                      </td>

                    </tr>

                  )}

                </tbody>

              </table>

            </div>

          )}

          {/* ==========================================
              CONTADOR DE BOLSAS VINCULADAS
              ========================================== */}

          {status !== "Entregue" &&
            status !== "Cancelada" && (

              <p className="mt-4 text-sm font-medium text-azul-1">

                Bolsas vinculadas:{" "}

                {possuiVinculo ? 1 : 0}

                {" de 1"}

              </p>

            )}

        </section>

        {/* ============================================
            MENSAGEM DE ERRO
            ============================================ */}

        {erro && (

          <p
            role="alert"
            className="mx-2 mt-6 rounded-md bg-red-100 px-4 py-3 font-medium text-red-800"
          >

            {erro}

          </p>

        )}

        {/* ============================================
            MENSAGEM DE CONFIRMAÇÃO
            ============================================ */}

        {mensagem && (

          <p
            role="status"
            className="mx-2 mt-6 rounded-md bg-[#D0EEE8] px-4 py-3 font-medium text-azul-1"
          >

            {mensagem}

          </p>

        )}

        {/* ============================================
            BOTÕES PADRONIZADOS
            ============================================ */}

        <div className="mt-auto flex items-center justify-between gap-4 px-2 pt-16">

          <div className="flex items-center gap-4">

            {pendente && (
              <>

                {/* CANCELAR SOLICITAÇÃO */}

                {!editando && (

                  <Button
                    type="button"
                    variante="cancelar"
                    tamanho="sm"
                    disabled={!podeCancelar}
                    onClick={confirmarCancelamento}
                    className={classeBotaoAcao}
                  >

                    Cancelar Solicitação

                  </Button>

                )}

                {/* EDITAR OU SALVAR */}

                <Button
                  type="button"
                  variante="secundario"
                  tamanho="sm"
                  disabled={
                    !podeEditar ||
                    selecionandoBolsa
                  }
                  onClick={
                    editando

                      ? salvarEdicao

                      : iniciarEdicao
                  }
                  className={classeBotaoAcao}
                >

                  {editando

                    ? "Salvar alterações"

                    : "Editar Solicitação"}

                </Button>

                {/* DESCARTAR OU APROVAR */}

                {editando ? (

                  <Button
                    type="button"
                    variante="voltar"
                    tamanho="sm"
                    onClick={descartarEdicao}
                    className={classeBotaoAcao}
                  >

                    Descartar alterações

                  </Button>

                ) : (

                  <Button
                    type="button"
                    variante="secundario"
                    tamanho="sm"
                    disabled={!podeAprovar}
                    onClick={confirmarAprovacao}
                    className={classeBotaoAcao}
                  >

                    Aprovar Solicitação

                  </Button>

                )}

              </>
            )}

          </div>

          {/* VOLTAR SEMPRE À DIREITA */}

          <BotaoVoltar />

        </div>

        {/* INFORMAÇÃO GERAL DO AMBIENTE */}

        {!USAR_MOCK && (

          <footer className="mt-10 px-2 text-xs text-gray-600">

            Ambiente acadêmico — dados de exemplo.
            Não destinado ao uso clínico.

          </footer>

        )}

      </main>

    </div>
  );
}

// ======================================================
// CONSULTA INDISPONÍVEL
// ======================================================

function DetalhesSolicitacaoApi() {

  const router = useRouter();

  const {
    noNavegador,
    possuiSessao,
    usuarioEstoque,
  } = useUsuarioEstoque();

  // ====================================================
  // REDIRECIONAR PARA LOGIN
  // ====================================================

  useEffect(() => {

    if (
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
  // PROTEGER INTERFACE
  // ====================================================

  if (
    !noNavegador ||
    !possuiSessao
  ) {
    return null;
  }

  // ====================================================
  // INTERFACE DA PÁGINA
  // ====================================================

  return (
    <div className="flex min-h-screen bg-cinza-azulado">

      <Sidebar
        itens={MENU_ESTOQUE}
        usuario={usuarioEstoque}
      />

      <main className="flex min-w-0 flex-1 flex-col px-12 py-12">

        {/* TÍTULO E STATUS */}

        <div className="mb-10 flex items-center justify-between gap-4">

          <TituloPagina />

          <span
            aria-label="Status indisponível"
            className="min-w-28 shrink-0 rounded-full bg-gray-200 px-7 py-2 text-center text-sm font-semibold text-gray-600"
          >

            —

          </span>

        </div>

        {/* IDENTIFICAÇÃO DA SOLICITAÇÃO */}

        <section className="mb-12 grid grid-cols-3 gap-x-16 px-2">

          <Campo
            titulo="ID da solicitação"
            valor="—"
          />

        </section>

        {/* DADOS DA SOLICITAÇÃO */}

        <section className="grid grid-cols-3 gap-x-16 gap-y-12 px-2">

          <Campo
            titulo="ID da bolsa"
            valor="—"
          />

          <Campo
            titulo="Data da solicitação"
            valor="—"
          />

          <Campo
            titulo="Hospital Solicitante"
            valor="—"
          />

          <Campo
            titulo="Profissional Solicitante"
            valor="—"
          />

          <Campo
            titulo="Tipo sanguíneo"
            valor="—"
          />

          <Campo
            titulo="Entrada no estoque"
            valor="—"
          />

        </section>

        {/* BOLSAS VINCULADAS */}

        <section className="mt-16 px-2">

          <div className="mb-5 flex items-center justify-between">

            <h2 className="text-xl font-bold text-preto">

              Bolsas vinculadas

            </h2>

            <Button
              type="button"
              variante="secundario"
              tamanho="sm"
              disabled
              className={`${classeBotaoAcao} flex items-center gap-2`}
            >

              <Plus
                size={18}
                aria-hidden="true"
              />

              Vincular bolsa

            </Button>

          </div>

          <div className="overflow-x-auto bg-card">

            <table className="w-full border-collapse text-center text-sm">

              <CabecalhoBolsas />

              <tbody>

                <tr>

                  <td
                    colSpan={6}
                    role="status"
                    className="h-28 px-4 text-center text-sm text-gray-600"
                  >

                    Consulta temporariamente indisponível.

                  </td>

                </tr>

              </tbody>

            </table>

          </div>

        </section>

        {/* BOTÕES PADRONIZADOS */}

        <div className="mt-auto flex items-center justify-between gap-4 px-2 pt-16">

          <div className="flex items-center gap-4">

            <Button
              type="button"
              variante="cancelar"
              tamanho="sm"
              disabled
              className={classeBotaoAcao}
            >

              Cancelar Solicitação

            </Button>

            <Button
              type="button"
              variante="secundario"
              tamanho="sm"
              disabled
              className={classeBotaoAcao}
            >

              Editar Solicitação

            </Button>

            <Button
              type="button"
              variante="secundario"
              tamanho="sm"
              disabled
              className={classeBotaoAcao}
            >

              Aprovar Solicitação

            </Button>

          </div>

          <BotaoVoltar />

        </div>

      </main>

    </div>
  );
}

// ======================================================
// RECUPERAR PARÂMETROS DA URL
// ======================================================

function DetalhesSolicitacaoComParametros() {

  const parametros =
    useSearchParams();

  const id =
    parametros.get("id") ?? "";

  const origem =
    parametros.get("origem") ?? "";

  // ====================================================
  // CONSULTA LOCAL
  // ====================================================

  if (USAR_MOCK) {
    return (
      <DetalhesSolicitacaoLocal
        key={`mock:${id}`}
        id={id}
      />
    );
  }

  // ====================================================
  // CONSULTA COMPLEMENTAR
  // ====================================================

  if (
    USAR_SOLICITACOES_ACADEMICAS &&
    origem === "demonstracao"
  ) {
    return (
      <DetalhesSolicitacaoLocal
        key={`${origem}:${id}`}
        id={id}
      />
    );
  }

  // ====================================================
  // CONSULTA INDISPONÍVEL
  // ====================================================

  return (
    <DetalhesSolicitacaoApi
      key={`api:${id}`}
    />
  );
}

// ======================================================
// EXPORTAÇÃO DA PÁGINA
// ======================================================

export default function DetalhesSolicitacaoPage() {
  return (
    <Suspense fallback={null}>

      <DetalhesSolicitacaoComParametros />

    </Suspense>
  );
}

// ======================================================
// FIM - DETALHES DA SOLICITAÇÃO DO MS2 ESTOQUE
// ======================================================
