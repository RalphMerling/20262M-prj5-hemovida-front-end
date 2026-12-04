"use client";

import {
  useCallback,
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

import {
  Button,
  ButtonLink,
} from "@/components/ui/Button";

// ======================================================
// MS2 - ESTOQUE
// Base compartilhada de bolsas
// ======================================================

import {
  obterDataHoje,
  dataValida,
  tipoSanguineoValido,
  TIPOS_SANGUINEOS,
  VOLUME_PADRAO_BOLSA,
  type Bolsa,
} from "@/data/estoque/bolsas";

// ======================================================
// MS2 - ESTOQUE
// Base compartilhada de transações
// ======================================================

import {
  registrarNovaTransacao,
  obterBolsasParaDescarte,
  bolsaExisteNoHistorico,
  EVENTO_TRANSACOES_ALTERADAS,
  type TipoNovaTransacao,
  type DadosBolsaNovaTransacao,
} from "@/data/estoque/transacoes";

// ======================================================
// TIPOS PERMITIDOS NO FORMULÁRIO
//
// Saídas para hospitais pertencem ao fluxo
// de Solicitações.
// ======================================================

type TipoTransacaoFormulario =
  | ""
  | TipoNovaTransacao;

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
// MONITORAR ALTERAÇÕES NAS TRANSAÇÕES
// ======================================================

function inscreverTransacoes(
  atualizar: () => void
) {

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
// ESTILOS COMPARTILHADOS DA TELA
//
// Mantida a padronização definida pela Bia.
// ======================================================

const classeLabel =
  "mb-3 block text-[20px] font-semibold text-preto";

const classeCampo =
  "h-[35px] w-full rounded-md border border-gray-300 " +
  "bg-card px-3 text-sm text-preto outline-none " +
  "placeholder:text-gray-400 focus:border-azul-2";

const classeBotaoAdicionar =
  "h-[38px] shrink-0 rounded-sm px-3 text-sm";

// ======================================================
// MS2 - ESTOQUE
// Nova transação
//
// Utiliza as bases compartilhadas de bolsas
// e transações.
//
// As movimentações são registradas na sessão
// do navegador, sem acesso ao banco de dados.
// ======================================================

export default function NovaTransacaoPage() {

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

  const usuarioEstoque = {
    nome: sessao?.nome ?? "",

    cargo: sessao
      ? CARGO_POR_PERFIL[sessao.perfil]
      : "",
  };

  // ====================================================
  // DATA DE REFERÊNCIA
  //
  // Obtida diretamente no navegador.
  // ====================================================

  const dataReferencia = useSyncExternalStore(
    inscreverNavegador,
    obterDataHoje,
    obterSnapshotServidor
  );

  // ====================================================
  // CONSULTAR BOLSAS ELEGÍVEIS PARA DESCARTE
  //
  // Exclui:
  // - Bolsas em uso
  // - Bolsas já descartadas
  // - Bolsas vinculadas a transações pendentes
  // ====================================================

  const obterSnapshotBolsas = useCallback(
    () => {

      if (!dataReferencia) {
        return "";
      }

      return JSON.stringify(
        obterBolsasParaDescarte(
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

  const bolsasEstoque = useMemo<Bolsa[]>(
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
  // CAMPOS DO FORMULÁRIO
  // ====================================================

  const [
    tipoTransacao,
    setTipoTransacao,
  ] = useState<TipoTransacaoFormulario>("");

  const [
    dataColeta,
    setDataColeta,
  ] = useState("");

  const [
    doadorId,
    setDoadorId,
  ] = useState("");

  // ====================================================
  // CAMPOS PARA ENTRADA POR DOAÇÃO
  // ====================================================

  const [
    codigoNovaBolsa,
    setCodigoNovaBolsa,
  ] = useState("");

  const [
    tipoSanguineo,
    setTipoSanguineo,
  ] = useState("");

  const [
    volume,
    setVolume,
  ] = useState(
    String(VOLUME_PADRAO_BOLSA)
  );

  // ====================================================
  // CAMPO PARA SAÍDA POR DESCARTE
  // ====================================================

  const [
    bolsaSelecionada,
    setBolsaSelecionada,
  ] = useState("");

  // ====================================================
  // BOLSAS ADICIONADAS À TRANSAÇÃO
  // ====================================================

  const [
    bolsasAdicionadas,
    setBolsasAdicionadas,
  ] = useState<DadosBolsaNovaTransacao[]>([]);

  // ====================================================
  // OBSERVAÇÕES
  // ====================================================

  const [
    observacoes,
    setObservacoes,
  ] = useState("");

  // ====================================================
  // MENSAGENS
  // ====================================================

  const [erro, setErro] =
    useState("");

  const [mensagem, setMensagem] =
    useState("");

  // ====================================================
  // IDENTIFICAR TIPO SELECIONADO
  // ====================================================

  const ehEntrada =
    tipoTransacao === "Entrada por doação";

  const ehDescarte =
    tipoTransacao === "Saída por descarte";

  // ====================================================
  // LIMPAR CAMPOS DE IDENTIFICAÇÃO DA BOLSA
  // ====================================================

  function limparCamposBolsa() {

    setCodigoNovaBolsa("");

    setTipoSanguineo("");

    setVolume(
      String(VOLUME_PADRAO_BOLSA)
    );

    setBolsaSelecionada("");
  }

  // ====================================================
  // LIMPAR FORMULÁRIO
  // ====================================================

  function limparFormulario() {

    setDataColeta("");

    setDoadorId("");

    setBolsasAdicionadas([]);

    setObservacoes("");

    limparCamposBolsa();
  }

  // ====================================================
  // ALTERAR TIPO DE TRANSAÇÃO
  // ====================================================

  function alterarTipo(
    valor: TipoTransacaoFormulario
  ) {

    setTipoTransacao(valor);

    limparFormulario();

    setErro("");

    setMensagem("");
  }

  // ====================================================
  // ADICIONAR BOLSA À TRANSAÇÃO
  // ====================================================

  function adicionarBolsa() {

    setErro("");
    setMensagem("");

    if (!tipoTransacao) {

      setErro(
        "Selecione o tipo de transação."
      );

      return;
    }

    let novaBolsa: DadosBolsaNovaTransacao;

    // ==================================================
    // ENTRADA POR DOAÇÃO
    // ==================================================

    if (ehEntrada) {

      const codigo =
        codigoNovaBolsa
          .trim()
          .toUpperCase();

      // VALIDAR ID DA BOLSA

      if (
        !/^BOL-\d{3,}$/.test(codigo)
      ) {

        setErro(
          "Informe o ID da bolsa no formato BOL-047."
        );

        return;
      }

      // VALIDAR TIPO SANGUÍNEO

      if (
        !tipoSanguineoValido(
          tipoSanguineo
        )
      ) {

        setErro(
          "Selecione um tipo sanguíneo válido."
        );

        return;
      }

      // VALIDAR VOLUME

      const volumeNumerico =
        Number(volume);

      if (
        !Number.isFinite(volumeNumerico) ||
        volumeNumerico <= 0
      ) {

        setErro(
          "Informe um volume válido."
        );

        return;
      }

      // IMPEDIR REUTILIZAÇÃO DE ID
      //
      // A pesquisa considera todas as transações,
      // inclusive as bolsas já descartadas.

      if (
        bolsaExisteNoHistorico(
          codigo,
          obterDataHoje()
        )
      ) {

        setErro(
          `A bolsa ${codigo} já foi cadastrada anteriormente. ` +
          "O ID não pode ser reutilizado."
        );

        return;
      }

      novaBolsa = {
        id: codigo,

        tipoSanguineo,

        volume: volumeNumerico,
      };

    } else {

      // ================================================
      // SAÍDA POR DESCARTE
      //
      // Utiliza exclusivamente bolsas existentes
      // no estoque atualizado e elegíveis.
      // ================================================

      const encontrada =
        obterBolsasParaDescarte(
          obterDataHoje()
        ).find(
          (bolsa) =>
            bolsa.id === bolsaSelecionada
        );

      if (!encontrada) {

        setErro(
          "Selecione uma bolsa disponível para descarte."
        );

        return;
      }

      novaBolsa = {
        id: encontrada.id,

        tipoSanguineo:
          encontrada.tipo,

        volume:
          encontrada.volume,
      };

    }

    // ==================================================
    // IMPEDIR BOLSAS DUPLICADAS NA MESMA TRANSAÇÃO
    // ==================================================

    if (
      bolsasAdicionadas.some(
        (bolsa) =>
          bolsa.id === novaBolsa.id
      )
    ) {

      setErro(
        "Esta bolsa já foi adicionada."
      );

      return;
    }

    // ADICIONAR BOLSA À LISTA

    setBolsasAdicionadas(
      (anteriores) => [
        ...anteriores,
        novaBolsa,
      ]
    );

    // LIMPAR CAMPOS PARA A PRÓXIMA BOLSA

    limparCamposBolsa();
  }

  // ====================================================
  // REMOVER BOLSA DO FORMULÁRIO
  //
  // Não altera o estoque.
  // Remove somente a bolsa da transação
  // que ainda está sendo preparada.
  // ====================================================

  function removerBolsa(
    id: string
  ) {

    setBolsasAdicionadas(
      (anteriores) =>
        anteriores.filter(
          (bolsa) =>
            bolsa.id !== id
        )
    );

    setErro("");

    setMensagem("");
  }

  // ====================================================
  // REGISTRAR NOVA TRANSAÇÃO
  //
  // A base compartilhada realiza uma segunda
  // validação antes de registrar a movimentação.
  // ====================================================

  function registrarTransacao(
    evento: FormEvent<HTMLFormElement>
  ) {

    evento.preventDefault();

    setErro("");
    setMensagem("");

    const hoje =
      obterDataHoje();

    // ==================================================
    // VALIDAR USUÁRIO AUTENTICADO
    // ==================================================

    const sessaoAtual =
      lerSessao();

    if (!sessaoAtual) {

      setErro(
        "Não foi possível identificar o usuário autenticado. " +
        "Realize o login novamente."
      );

      return;
    }

    // ==================================================
    // VALIDAR TIPO DE TRANSAÇÃO
    // ==================================================

    if (!tipoTransacao) {

      setErro(
        "Selecione o tipo de transação."
      );

      return;
    }

    // ==================================================
    // VALIDAR DOADOR
    // ==================================================

    if (
      ehEntrada &&
      !doadorId.trim()
    ) {

      setErro(
        "Informe o ID do doador."
      );

      return;
    }

    if (
      ehEntrada &&
      !/^[A-Z0-9-]+$/.test(
        doadorId.trim().toUpperCase()
      )
    ) {

      setErro(
        "Informe um ID de doador válido."
      );

      return;
    }

    // ==================================================
    // VALIDAR DATA DA COLETA
    // ==================================================

    if (
      ehEntrada &&
      !dataValida(dataColeta)
    ) {

      setErro(
        "Informe uma data de coleta válida."
      );

      return;
    }

    if (
      ehEntrada &&
      dataColeta > hoje
    ) {

      setErro(
        "A data da coleta não pode ser futura."
      );

      return;
    }

    // ==================================================
    // VALIDAR BOLSAS
    // ==================================================

    if (
      bolsasAdicionadas.length === 0
    ) {

      setErro(
        "Adicione pelo menos uma bolsa."
      );

      return;
    }

    // ==================================================
    // VALIDAR MOTIVO DO DESCARTE
    // ==================================================

    if (
      ehDescarte &&
      !observacoes.trim()
    ) {

      setErro(
        "Informe o motivo do descarte nas observações."
      );

      return;
    }

    // ==================================================
    // CONFIRMAR REGISTRO
    // ==================================================

    const quantidade =
      bolsasAdicionadas.length;

    const confirmar = window.confirm(

      ehEntrada

        ? `Confirma a entrada de ${quantidade} bolsa(s) no estoque simulado?`

        : `Confirma o descarte de ${quantidade} bolsa(s) do estoque simulado?`

    );

    if (!confirmar) {
      return;
    }

    // ==================================================
    // REGISTRAR TRANSAÇÃO NA BASE COMPARTILHADA
    //
    // A movimentação será armazenada na sessão.
    // ==================================================

    const resultado =
      registrarNovaTransacao(
        {

          tipo: tipoTransacao,

          dataColeta: ehEntrada
            ? dataColeta
            : undefined,

          doadorId: ehEntrada
            ? doadorId
            : undefined,

          bolsas:
            bolsasAdicionadas,

          observacoes,

          responsavel:
            sessaoAtual.nome,

        },
        hoje
      );

    // ==================================================
    // TRATAR ERRO
    // ==================================================

    if (!resultado.sucesso) {

      setErro(
        resultado.erro
      );

      return;
    }

    // ==================================================
    // REGISTRO REALIZADO COM SUCESSO
    // ==================================================

    const idTransacao =
      resultado.transacao.id;

    limparFormulario();

    setTipoTransacao("");

    setMensagem(

      `Transação ${idTransacao} registrada com sucesso. ` +

      (
        ehEntrada

          ? `${quantidade} bolsa(s) adicionada(s) ao estoque simulado. `

          : `${quantidade} bolsa(s) retirada(s) do estoque simulado. `
      ) +

      "As alterações foram armazenadas na sessão do navegador. " +

      "Nenhuma informação foi gravada no banco de dados."

    );
  }

  // ====================================================
  // INTERFACE DA PÁGINA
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

      {/* ÁREA PRINCIPAL */}

      <main className="flex min-w-0 flex-1 flex-col px-8 py-12">

        {/* CENTRALIZAÇÃO DO CONTEÚDO */}

        <div className="mx-auto flex w-full max-w-[900px] flex-1 flex-col">

          {/* TÍTULO */}

          <h1 className="mb-12 text-2xl font-bold text-azul-1">
            Nova transação
          </h1>

          {/* FORMULÁRIO */}

          <form
            onSubmit={registrarTransacao}
            className="flex flex-1 flex-col px-9"
          >

            <div className="flex-1">

              {/* ==================================
                  PRIMEIRA LINHA
                  Tipo de transação e data da coleta
                  ================================== */}

              <div className="grid grid-cols-2 gap-8">

                {/* TIPO DE TRANSAÇÃO */}

                <div>

                  <label
                    htmlFor="tipoTransacao"
                    className={classeLabel}
                  >
                    Tipo de transação *
                  </label>

                  <select
                    id="tipoTransacao"
                    value={tipoTransacao}
                    onChange={(evento) =>
                      alterarTipo(
                        evento.target.value as TipoTransacaoFormulario
                      )
                    }
                    className={
                      classeCampo +
                      (!tipoTransacao
                        ? " text-gray-400"
                        : "")
                    }
                    required
                  >

                    <option
                      value=""
                      disabled
                    >
                      Informe o tipo de transação
                    </option>

                    <option value="Entrada por doação">
                      Entrada por doação
                    </option>

                    <option value="Saída por descarte">
                      Saída por descarte
                    </option>

                  </select>

                </div>

                {/* DATA DA COLETA */}

                <div>

                  <label
                    htmlFor="dataColeta"
                    className={classeLabel}
                  >
                    Data da coleta
                    {ehEntrada ? " *" : ""}
                  </label>

                  <input
                    id="dataColeta"
                    type="date"
                    value={dataColeta}
                    max={
                      dataReferencia ||
                      undefined
                    }
                    onChange={(evento) =>
                      setDataColeta(
                        evento.target.value
                      )
                    }
                    disabled={!ehEntrada}
                    required={ehEntrada}
                    className={
                      classeCampo +
                      " disabled:cursor-not-allowed " +
                      "disabled:bg-gray-100"
                    }
                  />

                </div>

              </div>

              {/* ==================================
                  MS2 - ESTOQUE
                  Identificação do doador
                  Disponível somente para entrada
                  ================================== */}

              {ehEntrada && (

                <div className="mt-8">

                  <label
                    htmlFor="doadorId"
                    className={classeLabel}
                  >
                    ID do doador *
                  </label>

                  <input
                    id="doadorId"
                    type="text"
                    value={doadorId}
                    onChange={(evento) =>
                      setDoadorId(
                        evento.target.value.toUpperCase()
                      )
                    }
                    placeholder="Informe o ID do doador. Ex.: DOA-047"
                    className={classeCampo}
                    required
                  />

                  <p className="mt-2 text-xs text-gray-600">
                    Identificação simulada do doador.
                  </p>

                </div>

              )}

              {/* ==================================
                  SEGUNDA LINHA
                  Bolsas da transação
                  ================================== */}

              <div className="mt-14">

                <label className={classeLabel}>
                  ID da Bolsa(s) *
                </label>

                {/* SEM TIPO SELECIONADO */}

                {!tipoTransacao && (

                  <div className="flex items-center gap-2">

                    <div
                      className={
                        classeCampo +
                        " flex min-w-0 flex-1 " +
                        "items-center text-gray-400"
                      }
                    >
                      Buscar bolsa por ID ou tipo sanguíneo
                    </div>

                    <Button
                      type="button"
                      variante="secundario"
                      tamanho="sm"
                      disabled
                      className={classeBotaoAdicionar}
                    >
                      + Adicionar bolsa
                    </Button>

                  </div>

                )}

                {/* ==================================
                    ENTRADA POR DOAÇÃO
                    ================================== */}

                {ehEntrada && (

                  <div className="space-y-4">

                    {/* ID DA NOVA BOLSA E BOTÃO */}

                    <div className="flex items-center gap-2">

                      <input
                        type="text"
                        value={codigoNovaBolsa}
                        onChange={(evento) =>
                          setCodigoNovaBolsa(
                            evento.target.value.toUpperCase()
                          )
                        }
                        placeholder="Informe o ID da nova bolsa. Ex.: BOL-047"
                        aria-label="ID da nova bolsa"
                        className={
                          classeCampo +
                          " min-w-0 flex-1"
                        }
                      />

                      <Button
                        type="button"
                        variante="secundario"
                        tamanho="sm"
                        onClick={adicionarBolsa}
                        className={classeBotaoAdicionar}
                      >
                        + Adicionar bolsa
                      </Button>

                    </div>

                    {/* TIPO SANGUÍNEO E VOLUME */}

                    <div className="grid grid-cols-2 gap-4">

                      {/* TIPO SANGUÍNEO */}

                      <div>

                        <label
                          htmlFor="tipoSanguineo"
                          className="mb-2 block text-sm font-semibold text-azul-1"
                        >
                          Tipo sanguíneo
                        </label>

                        <select
                          id="tipoSanguineo"
                          value={tipoSanguineo}
                          onChange={(evento) =>
                            setTipoSanguineo(
                              evento.target.value
                            )
                          }
                          className={classeCampo}
                        >

                          <option value="">
                            Selecione o tipo sanguíneo
                          </option>

                          {TIPOS_SANGUINEOS.map(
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

                      {/* VOLUME */}

                      <div>

                        <label
                          htmlFor="volume"
                          className="mb-2 block text-sm font-semibold text-azul-1"
                        >
                          Volume (mL)
                        </label>

                        <input
                          id="volume"
                          type="number"
                          min="1"
                          step="any"
                          value={volume}
                          onChange={(evento) =>
                            setVolume(
                              evento.target.value
                            )
                          }
                          className={classeCampo}
                        />

                      </div>

                    </div>

                  </div>

                )}

                {/* ==================================
                    SAÍDA POR DESCARTE
                    ================================== */}

                {ehDescarte && (

                  <div>

                    <div className="flex items-center gap-2">

                      {/* BOLSAS ELEGÍVEIS PARA DESCARTE */}

                      <select
                        aria-label="Selecione uma bolsa para descarte"
                        value={bolsaSelecionada}
                        onChange={(evento) =>
                          setBolsaSelecionada(
                            evento.target.value
                          )
                        }
                        className={
                          classeCampo +
                          " min-w-0 flex-1"
                        }
                      >

                        <option value="">
                          Buscar bolsa por ID ou tipo sanguíneo
                        </option>

                        {bolsasEstoque
                          .filter(
                            (bolsa) =>
                              !bolsasAdicionadas.some(
                                (item) =>
                                  item.id === bolsa.id
                              )
                          )
                          .map(
                            (bolsa) => (

                              <option
                                key={bolsa.id}
                                value={bolsa.id}
                              >
                                {bolsa.id} — {bolsa.tipo} — {bolsa.status}
                              </option>

                            )
                          )}

                      </select>

                      <Button
                        type="button"
                        variante="secundario"
                        tamanho="sm"
                        onClick={adicionarBolsa}
                        className={classeBotaoAdicionar}
                      >
                        + Adicionar bolsa
                      </Button>

                    </div>

                    <p className="mt-2 text-xs text-gray-600">
                      Bolsas em uso ou vinculadas a transações
                      pendentes não estão disponíveis para descarte.
                    </p>

                  </div>

                )}

                {/* ==================================
                    BOLSAS ADICIONADAS
                    ================================== */}

                {bolsasAdicionadas.length > 0 && (

                  <div className="mt-5 flex flex-wrap gap-3">

                    {bolsasAdicionadas.map(
                      (bolsa) => (

                        <div
                          key={bolsa.id}
                          className="flex items-center gap-3 rounded-md border border-gray-300 bg-card px-4 py-2"
                        >

                          {/* IDENTIFICAÇÃO */}

                          <span className="text-sm font-semibold text-azul-1">
                            {bolsa.id} — {bolsa.tipoSanguineo}
                          </span>

                          {/* REMOVER BOLSA */}

                          <Button
                            type="button"
                            variante="cancelar"
                            tamanho="sm"
                            onClick={() =>
                              removerBolsa(
                                bolsa.id
                              )
                            }
                            aria-label={`Remover ${bolsa.id}`}
                            className="h-7 min-w-7 px-2 py-0 text-sm"
                          >
                            ×
                          </Button>

                        </div>

                      )
                    )}

                  </div>

                )}

              </div>

              {/* ==================================
                  OBSERVAÇÕES
                  ================================== */}

              <div className="mt-16">

                <label
                  htmlFor="observacoes"
                  className={classeLabel}
                >
                  Observações
                  {ehDescarte ? " *" : ""}
                </label>

                <textarea
                  id="observacoes"
                  rows={8}
                  value={observacoes}
                  onChange={(evento) =>
                    setObservacoes(
                      evento.target.value
                    )
                  }
                  required={ehDescarte}
                  placeholder={
                    ehDescarte

                      ? "Informe o motivo do descarte..."

                      : "Informações adicionais sobre a transação..."
                  }
                  className={
                    "h-[207px] w-full resize-none " +
                    "rounded-md border border-gray-300 " +
                    "bg-card px-3 py-2 text-sm " +
                    "text-preto outline-none " +
                    "placeholder:text-gray-400 " +
                    "focus:border-azul-2"
                  }
                />

              </div>

              {/* MENSAGEM DE ERRO */}

              {erro && (

                <p
                  role="alert"
                  className="mt-6 rounded-md bg-red-100 px-4 py-3 text-sm font-semibold text-red-800"
                >
                  {erro}
                </p>

              )}

              {/* MENSAGEM DE CONFIRMAÇÃO */}

              {mensagem && (

                <p
                  role="status"
                  className="mt-6 rounded-md bg-card px-4 py-3 text-sm font-semibold text-azul-1"
                >
                  {mensagem}
                </p>

              )}

            </div>

            {/* ====================================
                MS2 - ESTOQUE
                Botões padronizados da Bia
                ==================================== */}

            <div className="mt-auto flex justify-end gap-6 pt-12">

              {/* CANCELAR */}

              <ButtonLink
                href="/admin/estoque/transacoes"
                variante="voltar"
                tamanho="sm"
                className="h-11 min-w-[156px] px-6 text-sm"
              >
                Cancelar
              </ButtonLink>

              {/* REGISTRAR TRANSAÇÃO */}

              <Button
                type="submit"
                variante="secundario"
                tamanho="sm"
                className="h-11 min-w-[210px] px-6 text-sm"
                disabled={!dataReferencia}
              >
                Registrar transação
              </Button>

            </div>

          </form>

        </div>

      </main>

    </div>
  );
}

// ======================================================
// FIM - NOVA TRANSAÇÃO DO MS2 ESTOQUE
// ======================================================
