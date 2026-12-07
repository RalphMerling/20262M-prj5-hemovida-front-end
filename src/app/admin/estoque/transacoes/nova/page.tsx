
"use client";

import { useRouter } from "next/navigation";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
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
// Serviços de estoque
// ======================================================

import {
  consultarEstoqueApi,
  filtrarEstoqueDisponivelApi,
  registrarEntradaEstoqueApi,
  registrarSaidaEstoqueApi,
  type EstoqueApi,
  type TransacaoApi,
} from "@/services/estoqueService";

// ======================================================
// Serviços de transações
// ======================================================

import {
  consultarTransacoesApi,
  criarTransacaoApi,
  STATUS_TRANSACAO,
} from "@/services/transacoesService";

// ======================================================
// Base compartilhada de bolsas simuladas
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
// Base compartilhada de transações simuladas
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
// RECUPERAR USUÁRIO AUTENTICADO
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

    usuarioEstoque: {
      nome: sessao?.nome ?? "",

      cargo: sessao
        ? CARGO_POR_PERFIL[sessao.perfil]
        : "",
    },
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
// NOVA TRANSAÇÃO - MODO MOCK
//
// Utiliza as bases compartilhadas de bolsas
// e transações simuladas.
// ======================================================

function NovaTransacaoMock() {
  const router = useRouter();

  // ====================================================
  // RECUPERAR USUÁRIO AUTENTICADO
  // ====================================================

  const { usuarioEstoque } = useUsuarioEstoque();

  // ====================================================
  // DATA DE REFERÊNCIA
  // ====================================================

  const dataReferencia = useSyncExternalStore(
    inscreverNavegador,
    obterDataHoje,
    obterSnapshotServidor
  );

  // ====================================================
  // CONSULTAR BOLSAS ELEGÍVEIS PARA DESCARTE
  // ====================================================

  const obterSnapshotBolsas = useCallback(() => {
    if (!USAR_MOCK || !dataReferencia) {
      return "";
    }

    return JSON.stringify(
      obterBolsasParaDescarte(dataReferencia)
    );
  }, [dataReferencia]);

  const snapshotBolsas = useSyncExternalStore(
    inscreverTransacoes,
    obterSnapshotBolsas,
    obterSnapshotServidor
  );

  const bolsasEstoque = useMemo<Bolsa[]>(() => {
    if (!snapshotBolsas) {
      return [];
    }

    return JSON.parse(snapshotBolsas) as Bolsa[];
  }, [snapshotBolsas]);

  // ====================================================
  // CAMPOS DO FORMULÁRIO
  // ====================================================

  const [tipoTransacao, setTipoTransacao] =
    useState<TipoTransacaoFormulario>("");

  const [dataColeta, setDataColeta] =
    useState("");

  const [doadorId, setDoadorId] =
    useState("");

  // ====================================================
  // CAMPOS PARA ENTRADA POR DOAÇÃO
  // ====================================================

  const [codigoNovaBolsa, setCodigoNovaBolsa] =
    useState("");

  const [tipoSanguineo, setTipoSanguineo] =
    useState("");

  const [volume, setVolume] =
    useState(String(VOLUME_PADRAO_BOLSA));

  // ====================================================
  // CAMPO PARA SAÍDA POR DESCARTE
  // ====================================================

  const [bolsaSelecionada, setBolsaSelecionada] =
    useState("");

  // ====================================================
  // BOLSAS ADICIONADAS À TRANSAÇÃO
  // ====================================================

  const [bolsasAdicionadas, setBolsasAdicionadas] =
    useState<DadosBolsaNovaTransacao[]>([]);

  // ====================================================
  // OBSERVAÇÕES E MENSAGENS
  // ====================================================

  const [observacoes, setObservacoes] =
    useState("");

  const [erro, setErro] = useState("");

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
  // LIMPAR CAMPOS DA BOLSA
  // ====================================================

  function limparCamposBolsa() {
    setCodigoNovaBolsa("");
    setTipoSanguineo("");
    setVolume(String(VOLUME_PADRAO_BOLSA));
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
    if (!USAR_MOCK) {
      setErro("Operação indisponível.");
      return;
    }

    setErro("");
    setMensagem("");

    if (!tipoTransacao) {
      setErro("Selecione o tipo de transação.");
      return;
    }

    let novaBolsa: DadosBolsaNovaTransacao;

    // ENTRADA POR DOAÇÃO

    if (ehEntrada) {
      const codigo = codigoNovaBolsa
        .trim()
        .toUpperCase();

      if (!/^BOL-\d{3,}$/.test(codigo)) {
        setErro(
          "Informe o ID da bolsa no formato BOL-047."
        );
        return;
      }

      if (!tipoSanguineoValido(tipoSanguineo)) {
        setErro(
          "Selecione um tipo sanguíneo válido."
        );
        return;
      }

      const volumeNumerico = Number(volume);

      if (
        !Number.isFinite(volumeNumerico) ||
        volumeNumerico <= 0
      ) {
        setErro("Informe um volume válido.");
        return;
      }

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

      // SAÍDA POR DESCARTE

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
        tipoSanguineo: encontrada.tipo,
        volume: encontrada.volume,
      };
    }

    // IMPEDIR DUPLICIDADE

    if (
      bolsasAdicionadas.some(
        (bolsa) => bolsa.id === novaBolsa.id
      )
    ) {
      setErro("Esta bolsa já foi adicionada.");
      return;
    }

    setBolsasAdicionadas(
      (anteriores) => [
        ...anteriores,
        novaBolsa,
      ]
    );

    limparCamposBolsa();
  }

  // ====================================================
  // REMOVER BOLSA DO FORMULÁRIO
  //
  // Não altera o estoque.
  // ====================================================

  function removerBolsa(id: string) {
    setBolsasAdicionadas(
      (anteriores) =>
        anteriores.filter(
          (bolsa) => bolsa.id !== id
        )
    );

    setErro("");
    setMensagem("");
  }

  // ====================================================
  // REGISTRAR NOVA TRANSAÇÃO SIMULADA
  // ====================================================

  function registrarTransacao(
    evento: FormEvent<HTMLFormElement>
  ) {
    evento.preventDefault();

    setErro("");
    setMensagem("");

    if (!USAR_MOCK) {
      setErro("Operação indisponível.");
      return;
    }

    const hoje = obterDataHoje();

    const sessaoAtual = lerSessao();

    if (!sessaoAtual?.token) {
      router.replace("/admin/login");
      return;
    }

    if (!tipoTransacao) {
      setErro("Selecione o tipo de transação.");
      return;
    }

    // VALIDAR DOADOR

    if (ehEntrada && !doadorId.trim()) {
      setErro("Informe o ID do doador.");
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

    // VALIDAR DATA DA COLETA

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

    // VALIDAR BOLSAS

    if (bolsasAdicionadas.length === 0) {
      setErro(
        "Adicione pelo menos uma bolsa."
      );
      return;
    }

    // VALIDAR MOTIVO DO DESCARTE

    if (
      ehDescarte &&
      !observacoes.trim()
    ) {
      setErro(
        "Informe o motivo do descarte nas observações."
      );
      return;
    }

    // CONFIRMAR REGISTRO

    const quantidade =
      bolsasAdicionadas.length;

    const confirmar = window.confirm(
      ehEntrada
        ? `Confirma a entrada de ${quantidade} bolsa(s) no estoque?`
        : `Confirma o descarte de ${quantidade} bolsa(s) do estoque?`
    );

    if (!confirmar) {
      return;
    }

    // REGISTRAR TRANSAÇÃO

    const resultado = registrarNovaTransacao(
      {
        tipo: tipoTransacao,

        dataColeta: ehEntrada
          ? dataColeta
          : undefined,

        doadorId: ehEntrada
          ? doadorId
          : undefined,

        bolsas: bolsasAdicionadas,

        observacoes,

        responsavel: sessaoAtual.nome,
      },
      hoje
    );

    if (!resultado.sucesso) {
      setErro(resultado.erro);
      return;
    }

    const idTransacao =
      resultado.transacao.id;

    limparFormulario();

    setTipoTransacao("");

    setMensagem(
      `Transação ${idTransacao} registrada com sucesso. ` +
      (
        ehEntrada
          ? `${quantidade} bolsa(s) adicionada(s) ao estoque.`
          : `${quantidade} bolsa(s) retirada(s) do estoque.`
      )
    );
  }

  // ====================================================
  // INTERFACE DA PÁGINA - MODO MOCK
  // ====================================================

  return (
    <div className="flex min-h-screen bg-cinza-azulado">

      {/* SIDEBAR COMPARTILHADA DA BIA */}

      <Sidebar
        itens={MENU_ESTOQUE}
        usuario={usuarioEstoque}
      />

      <main className="flex min-w-0 flex-1 flex-col px-10 py-12">

        <div className="flex w-full flex-1 flex-col">

          <h1 className="mb-10 text-2xl font-bold text-azul-1">
            Nova transação
          </h1>

          <form
            onSubmit={registrarTransacao}
            className="flex flex-1 flex-col"
          >

            <div className="flex-1">

              {/* TIPO DE TRANSAÇÃO E DATA DA COLETA */}

              <div className="grid grid-cols-2 gap-8">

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

                    <option value="" disabled>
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
                    max={dataReferencia || undefined}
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

              {/* IDENTIFICAÇÃO DO DOADOR */}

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

                </div>

              )}

              {/* BOLSAS DA TRANSAÇÃO */}

              <div className="mt-14">

                <p className={classeLabel}>
                  ID da Bolsa(s) *
                </p>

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

                {/* ENTRADA POR DOAÇÃO */}

                {ehEntrada && (

                  <div className="space-y-4">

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

                {/* SAÍDA POR DESCARTE */}

                {ehDescarte && (

                  <div>

                    <div className="flex items-center gap-2">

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
                          .map((bolsa) => (

                            <option
                              key={bolsa.id}
                              value={bolsa.id}
                            >
                              {bolsa.id} — {bolsa.tipo} — {bolsa.status}
                            </option>

                          ))}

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

                {/* BOLSAS ADICIONADAS */}

                {bolsasAdicionadas.length > 0 && (

                  <div className="mt-5 flex flex-wrap gap-3">

                    {bolsasAdicionadas.map((bolsa) => (

                      <div
                        key={bolsa.id}
                        className="flex items-center gap-3 rounded-md border border-gray-300 bg-card px-4 py-2"
                      >

                        <span className="text-sm font-semibold text-azul-1">
                          {bolsa.id} — {bolsa.tipoSanguineo}
                        </span>

                        <Button
                          type="button"
                          variante="cancelar"
                          tamanho="sm"
                          onClick={() =>
                            removerBolsa(bolsa.id)
                          }
                          aria-label={`Remover ${bolsa.id}`}
                          className="h-7 min-w-7 px-2 py-0 text-sm"
                        >
                          ×
                        </Button>

                      </div>

                    ))}

                  </div>

                )}

              </div>

              {/* OBSERVAÇÕES */}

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

              {/* CONFIRMAÇÃO DE REGISTRO */}

              {mensagem && (

                <p
                  role="status"
                  className="mt-6 rounded-md bg-card px-4 py-3 text-sm font-semibold text-azul-1"
                >
                  {mensagem}
                </p>

              )}

            </div>

            {/* BOTÕES PADRONIZADOS DA BIA */}

            <div className="mt-auto flex justify-end gap-6 pt-12">

              <ButtonLink
                href="/admin/estoque/transacoes"
                variante="voltar"
                tamanho="sm"
                className="h-11 min-w-[156px] px-6 text-sm"
              >
                Cancelar
              </ButtonLink>

              <Button
                type="submit"
                variante="secundario"
                tamanho="sm"
                className="h-11 min-w-[210px] px-6 text-sm"
                disabled={
                  !dataReferencia ||
                  !USAR_MOCK
                }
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
// MS2 - ESTOQUE
// NOVA TRANSAÇÃO - MODO REAL
//
// ENDPOINTS:
//
// GET  /estoque
// GET  /transacoes
// POST /estoque/entrada
// POST /transacoes
// POST /estoque/saida
//
// A comunicação acontece de forma transparente.
//
// Não apresenta informações técnicas ao usuário.
// ======================================================

function NovaTransacaoApi() {
  const router = useRouter();

  // ====================================================
  // RECUPERAR USUÁRIO AUTENTICADO
  // ====================================================

  const {
    noNavegador,
    possuiSessao,
    usuarioEstoque,
  } = useUsuarioEstoque();

  // ====================================================
  // REDIRECIONAMENTO AUTOMÁTICO PARA LOGIN
  //
  // Preserva o basePath /hemovida em produção.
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
  // ESTADOS DO FORMULÁRIO
  // ====================================================

  const [tipo, setTipo] =
    useState<TipoTransacaoFormulario>("");

  const [idBolsa, setIdBolsa] =
    useState("");

  const [idTransacao, setIdTransacao] =
    useState("");

  const [idEstoque, setIdEstoque] =
    useState("");

  const [destino, setDestino] =
    useState("Descarte");

  // ====================================================
  // DADOS DAS CONSULTAS
  // ====================================================

  const [estoque, setEstoque] =
    useState<EstoqueApi[]>([]);

  const [transacoes, setTransacoes] =
    useState<TransacaoApi[]>([]);

  const [estadoConsulta, setEstadoConsulta] =
    useState<
      "carregando" |
      "sucesso" |
      "erro"
    >("carregando");

  const [erroConsulta, setErroConsulta] =
    useState("");

  const [versao, setVersao] =
    useState(0);

  // ====================================================
  // CONTROLE DAS OPERAÇÕES
  // ====================================================

  const [ocupado, setOcupado] =
    useState(false);

  const [erro, setErro] =
    useState("");

  const [mensagem, setMensagem] =
    useState("");

  const [
    revisarAntesDeRepetir,
    setRevisarAntesDeRepetir,
  ] = useState(false);

  // Impede operações duplicadas.

  const trava = useRef(false);

  // ====================================================
  // IDENTIFICAR TIPO DE TRANSAÇÃO
  // ====================================================

  const ehEntrada =
    tipo === "Entrada por doação";

  const ehDescarte =
    tipo === "Saída por descarte";

  // ====================================================
  // BOLSAS ADMINISTRATIVAMENTE DISPONÍVEIS
  //
  // Não comprova elegibilidade clínica para descarte.
  // ====================================================

  const bolsasDisponiveis =
    filtrarEstoqueDisponivelApi(estoque);

  // ====================================================
  // TRANSAÇÕES DE DESCARTE ATIVAS
  // ====================================================

  const transacoesDescarte =
    transacoes.filter(
      (transacao) =>

        transacao.transacao_status ===
          STATUS_TRANSACAO.ATIVA &&

        transacao.transacao_tipo ===
          "Saída por descarte" &&

        transacao.solicitacao_id === null
    );

  // ====================================================
  // CONSULTAR AUTOMATICAMENTE OS DADOS
  //
  // Executado ao abrir a página e após as operações
  // de escrita.
  // ====================================================

  useEffect(() => {
    if (
      USAR_MOCK ||
      !noNavegador ||
      !possuiSessao
    ) {
      return;
    }

    let ativo = true;

    async function carregar() {
      try {
        const [
          registros,
          listaTransacoes,
        ] = await Promise.all([
          consultarEstoqueApi(),
          consultarTransacoesApi(),
        ]);

        if (!ativo) {
          return;
        }

        setEstoque(registros);
        setTransacoes(listaTransacoes);
        setEstadoConsulta("sucesso");
        setErroConsulta("");

      } catch (falha) {
        if (!ativo) {
          return;
        }

        // SESSÃO EXPIRADA OU INVÁLIDA

        if (
          falha instanceof ErroDeApi &&
          falha.status === 401
        ) {
          router.replace("/admin/login");
          return;
        }

        setEstadoConsulta("erro");

        // ACESSO NÃO PERMITIDO

        if (
          falha instanceof ErroDeApi &&
          falha.status === 403
        ) {
          setErroConsulta(
            "Você não possui permissão para realizar esta operação."
          );
          return;
        }

        // FALHA NA CONSULTA

        setErroConsulta(
          "Não foi possível carregar os dados. Atualize a página para tentar novamente."
        );
      }
    }

    void carregar();

    return () => {
      ativo = false;
    };

  }, [
    noNavegador,
    possuiSessao,
    versao,
    router,
  ]);

  // ====================================================
  // ATUALIZAÇÃO AUTOMÁTICA DAS CONSULTAS
  //
  // Não possui botão na interface.
  // ====================================================

  function atualizarConsultas() {
    setEstadoConsulta("carregando");
    setErroConsulta("");

    setVersao(
      (valor) => valor + 1
    );
  }

  // ====================================================
  // VALIDAR IDENTIFICADOR NUMÉRICO
  // ====================================================

  function lerId(valor: string): number {
    const texto = valor.trim();

    const numero = Number(texto);

    return (
      /^\d+$/.test(texto) &&

      Number.isSafeInteger(numero) &&

      numero > 0 &&

      numero <= 2147483647
    )
      ? numero
      : 0;
  }

  // ====================================================
  // INICIAR OPERAÇÃO
  //
  // Valida a sessão e as permissões.
  // Impede operações duplicadas.
  // ====================================================

  function iniciarOperacao(): boolean {
    if (
      USAR_MOCK ||

      trava.current ||

      revisarAntesDeRepetir ||

      estadoConsulta !== "sucesso"
    ) {
      return false;
    }

    const sessaoAtual = lerSessao();

    if (!sessaoAtual?.token) {
      router.replace("/admin/login");
      return false;
    }

    if (
      sessaoAtual.perfil !== "ADMIN" &&
      sessaoAtual.perfil !== "GESTOR_ESTOQUE"
    ) {
      setErro(
        "Você não possui permissão para realizar esta operação."
      );
      return false;
    }

    trava.current = true;

    setOcupado(true);
    setErro("");
    setMensagem("");

    return true;
  }

  // ====================================================
  // FINALIZAR OPERAÇÃO
  //
  // Atualiza automaticamente os registros.
  // ====================================================

  function finalizarOperacao() {
    trava.current = false;

    setOcupado(false);

    atualizarConsultas();
  }

  // ====================================================
  // TRATAR FALHA DE ESCRITA
  //
  // Não repete automaticamente uma gravação.
  // ====================================================

  function tratarFalha(falha: unknown) {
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
      setErro(
        "Você não possui permissão para realizar esta operação."
      );
      return;
    }

    if (
      falha instanceof ErroDeApi &&
      falha.status === 409
    ) {
      setErro(
        "Não foi possível concluir a operação. Confira se o registro já existe ou se sua situação foi alterada."
      );
      return;
    }

    if (
      falha instanceof ErroDeApi &&
      falha.status === 404
    ) {
      setErro(
        "Registro não encontrado. Confira os dados antes de continuar."
      );
      return;
    }

    setErro(
      "Não foi possível confirmar a operação. Confira os registros antes de tentar novamente."
    );
  }

  // ====================================================
  // CRIAR TRANSAÇÃO DE DESCARTE
  //
  // POST /transacoes
  //
  // Não registra a saída da bolsa nesta etapa.
  // ====================================================

  async function criarTransacaoDescarte() {
    if (
      !ehDescarte ||

      ocupado ||

      revisarAntesDeRepetir ||

      estadoConsulta !== "sucesso"
    ) {
      return;
    }

    const id = lerId(idTransacao);

    if (!id) {
      setErro(
        "Informe um ID válido para a nova transação."
      );
      return;
    }

    if (
      transacoes.some(
        (transacao) =>
          transacao.transacao_id === id
      )
    ) {
      setErro(
        "Este ID já existe. Selecione uma transação existente ou informe outro ID autorizado."
      );
      return;
    }

    const confirmar = window.confirm(
      `Confirma a criação da transação de descarte ${id}? ` +
      "Nenhuma bolsa será retirada nesta etapa."
    );

    if (!confirmar) {
      return;
    }

    if (!iniciarOperacao()) {
      return;
    }

    try {
      const criada = await criarTransacaoApi({
        transacao_id: id,

        transacao_tipo: "Saída por descarte",
      });

      setIdTransacao(
        String(criada.transacao_id)
      );

      setMensagem(
        `Transação ${criada.transacao_id} criada com sucesso. ` +
        "Selecione a bolsa para registrar a saída."
      );

    } catch (falha) {

      tratarFalha(falha);

    } finally {

      finalizarOperacao();
    }
  }

  // ====================================================
  // REGISTRAR ENTRADA OU SAÍDA
  //
  // POST /estoque/entrada
  // POST /estoque/saida
  // ====================================================

  async function registrarTransacao(
    evento: FormEvent<HTMLFormElement>
  ) {
    evento.preventDefault();

    if (
      ocupado ||

      estadoConsulta !== "sucesso" ||

      revisarAntesDeRepetir
    ) {
      return;
    }

    setErro("");
    setMensagem("");

    if (!tipo) {
      setErro(
        "Selecione o tipo de transação."
      );
      return;
    }

    const bolsa = lerId(idBolsa);

    const registro = lerId(idEstoque);

    const transacao = lerId(idTransacao);

    // ==================================================
    // VALIDAR ENTRADA
    // ==================================================

    if (ehEntrada) {
      if (!bolsa) {
        setErro(
          "Informe o ID de uma bolsa existente e autorizada para entrada."
        );
        return;
      }

      if (
        estoque.some(
          (item) =>
            item.bolsa_id === bolsa
        )
      ) {
        setErro(
          "Esta bolsa já possui um registro de estoque."
        );
        return;
      }

    } else {

      // ================================================
      // VALIDAR SAÍDA
      // ================================================

      if (
        !transacoesDescarte.some(
          (item) =>
            item.transacao_id === transacao
        )
      ) {
        setErro(
          "Crie ou selecione uma transação de descarte ativa."
        );
        return;
      }

      if (
        !bolsasDisponiveis.some(
          (item) =>
            item.estoque_id === registro
        )
      ) {
        setErro(
          "Selecione uma bolsa disponível no estoque."
        );
        return;
      }

      if (
        !destino.trim() ||

        Array.from(destino.trim()).length > 45
      ) {
        setErro(
          "Informe um destino de até 45 caracteres."
        );
        return;
      }
    }

    // ==================================================
    // CONFIRMAR OPERAÇÃO
    // ==================================================

    const confirmar = window.confirm(
      ehEntrada

        ? `Confirma a entrada da bolsa ${bolsa} no estoque?`

        : `Confirma a saída do registro ${registro}, ` +
          `vinculada à transação ${transacao}, ` +
          `com destino ${destino.trim()}? ` +
          "A bolsa será retirada do estoque."
    );

    if (
      !confirmar ||
      !iniciarOperacao()
    ) {
      return;
    }

    try {

      // ================================================
      // REGISTRAR ENTRADA
      // ================================================

      if (ehEntrada) {
        const criada =
          await registrarEntradaEstoqueApi({
            bolsa_id: bolsa,
          });

        setMensagem(
          `Entrada da bolsa ${criada.bolsa_id} registrada com sucesso.`
        );

        setIdBolsa("");

      } else {

        // ==============================================
        // REGISTRAR SAÍDA
        //
        // A saída cria automaticamente o item
        // correspondente da transação.
        // ==============================================

        const resultado =
          await registrarSaidaEstoqueApi({
            estoque_id: registro,

            transacao_id: transacao,

            destino: destino.trim(),
          });

        setMensagem(
          `Saída da bolsa ${resultado.estoque.bolsa_id} registrada com sucesso.`
        );

        setIdEstoque("");
      }

    } catch (falha) {

      tratarFalha(falha);

    } finally {

      finalizarOperacao();
    }
  }

  // ====================================================
  // BLOQUEAR FORMULÁRIO DURANTE OPERAÇÕES
  // ====================================================

  const bloqueado =
    ocupado ||

    estadoConsulta !== "sucesso" ||

    revisarAntesDeRepetir;

  const campoDesabilitado =
    classeCampo +

    " disabled:cursor-not-allowed disabled:bg-gray-100";

  // ====================================================
  // PROTEGER A INTERFACE DURANTE A VERIFICAÇÃO
  // DA SESSÃO E O REDIRECIONAMENTO.
  //
  // Todos os hooks são executados antes deste retorno.
  // ====================================================

  if (
    !noNavegador ||
    !possuiSessao
  ) {
    return null;
  }

  // ====================================================
  // INTERFACE DA PÁGINA - MODO REAL
  //
  // Sem informações técnicas.
  // Sem botão de atualização manual.
  // Sem mensagens de sucesso das consultas.
  // ====================================================

  return (
    <div className="flex min-h-screen bg-cinza-azulado">

      {/* SIDEBAR COMPARTILHADA DA BIA */}

      <Sidebar
        itens={MENU_ESTOQUE}
        usuario={usuarioEstoque}
      />

      {/* ÁREA PRINCIPAL */}

      <main className="flex min-w-0 flex-1 flex-col px-10 py-12">

        <div className="flex w-full flex-1 flex-col">

          {/* TÍTULO */}

          <h1 className="mb-10 text-2xl font-bold text-azul-1">
            Nova transação
          </h1>

          {/* FORMULÁRIO */}

          <form
            onSubmit={registrarTransacao}
            className="flex flex-1 flex-col"
          >

            <div className="flex-1">

              {/* CARREGAMENTO */}

              {estadoConsulta === "carregando" &&
                !ocupado && (

                <p
                  role="status"
                  className="mb-6 text-sm text-gray-600"
                >
                  Carregando...
                </p>

              )}

              {/* ERRO NA CONSULTA */}

              {erroConsulta && (

                <p
                  role="alert"
                  className="mb-6 rounded-md bg-red-100 px-4 py-3 text-sm text-red-800"
                >
                  {erroConsulta}
                </p>

              )}

              {/* PRIMEIRA LINHA DO FORMULÁRIO */}

              <div className="grid grid-cols-2 gap-8">

                {/* TIPO DE TRANSAÇÃO */}

                <div>

                  <label
                    htmlFor="tipoTransacaoApi"
                    className={classeLabel}
                  >
                    Tipo de transação *
                  </label>

                  <select
                    id="tipoTransacaoApi"
                    className={campoDesabilitado}
                    value={tipo}
                    disabled={bloqueado}
                    required
                    onChange={(evento) => {
                      setTipo(
                        evento.target.value as TipoTransacaoFormulario
                      );

                      setIdBolsa("");
                      setIdTransacao("");
                      setIdEstoque("");
                      setDestino("Descarte");
                      setErro("");
                      setMensagem("");
                    }}
                  >

                    <option value="" disabled>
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
                    htmlFor="dataColetaApi"
                    className={classeLabel}
                  >
                    Data da coleta
                  </label>

                  <input
                    id="dataColetaApi"
                    type="date"
                    value=""
                    disabled
                    className={campoDesabilitado}
                  />

                </div>

              </div>

              {/* ID DO DOADOR */}

              {ehEntrada && (

                <div className="mt-8">

                  <label
                    htmlFor="doadorIdApi"
                    className={classeLabel}
                  >
                    ID do doador
                  </label>

                  <input
                    id="doadorIdApi"
                    value="—"
                    disabled
                    className={campoDesabilitado}
                  />

                </div>

              )}

              {/* ====================================
                  TRANSAÇÃO DE DESCARTE
                  ==================================== */}

              {ehDescarte && (

                <div className="mt-8 space-y-3">

                  <label
                    htmlFor="idTransacaoApi"
                    className={classeLabel}
                  >
                    ID da transação *
                  </label>

                  {/* CRIAR NOVA TRANSAÇÃO */}

                  <div className="flex items-center gap-2">

                    <input
                      id="idTransacaoApi"
                      inputMode="numeric"
                      value={idTransacao}
                      disabled={bloqueado}
                      onChange={(evento) =>
                        setIdTransacao(
                          evento.target.value
                        )
                      }
                      placeholder="Informe o ID da transação"
                      className={
                        campoDesabilitado +
                        " min-w-0 flex-1"
                      }
                    />

                    <Button
                      type="button"
                      variante="secundario"
                      tamanho="sm"
                      className={classeBotaoAdicionar}
                      disabled={
                        bloqueado ||
                        !idTransacao.trim()
                      }
                      onClick={() =>
                        void criarTransacaoDescarte()
                      }
                    >
                      + Criar transação
                    </Button>

                  </div>

                  {/* SELECIONAR TRANSAÇÃO EXISTENTE */}

                  <select
                    aria-label="Selecionar transação de descarte existente"
                    className={campoDesabilitado}
                    disabled={bloqueado}
                    value={
                      transacoesDescarte.some(
                        (transacao) =>
                          String(transacao.transacao_id) ===
                            idTransacao
                      )
                        ? idTransacao
                        : ""
                    }
                    onChange={(evento) =>
                      setIdTransacao(
                        evento.target.value
                      )
                    }
                  >

                    <option value="">
                      Selecionar transação de descarte existente
                    </option>

                    {transacoesDescarte.map(
                      (transacao) => (

                        <option
                          key={transacao.transacao_id}
                          value={transacao.transacao_id}
                        >
                          {transacao.transacao_id} — {transacao.transacao_tipo}
                        </option>

                      )
                    )}

                  </select>

                </div>

              )}

              {/* ====================================
                  IDENTIFICAÇÃO DA BOLSA
                  ==================================== */}

              <div className="mt-14">

                <label
                  htmlFor="bolsaApi"
                  className={classeLabel}
                >
                  ID da Bolsa *
                </label>

                {/* ENTRADA POR DOAÇÃO */}

                {ehEntrada ? (

                  <>

                    <input
                      id="bolsaApi"
                      inputMode="numeric"
                      value={idBolsa}
                      disabled={bloqueado}
                      onChange={(evento) =>
                        setIdBolsa(
                          evento.target.value
                        )
                      }
                      placeholder="Informe o ID da bolsa"
                      className={campoDesabilitado}
                      required
                    />

                    {/* TIPO SANGUÍNEO E VOLUME */}

                    <div className="mt-4 grid grid-cols-2 gap-4">

                      <div>

                        <label
                          htmlFor="tipoSanguineoApi"
                          className="mb-2 block text-sm font-semibold text-azul-1"
                        >
                          Tipo sanguíneo
                        </label>

                        <input
                          id="tipoSanguineoApi"
                          value="—"
                          disabled
                          className={campoDesabilitado}
                        />

                      </div>

                      <div>

                        <label
                          htmlFor="volumeApi"
                          className="mb-2 block text-sm font-semibold text-azul-1"
                        >
                          Volume (mL)
                        </label>

                        <input
                          id="volumeApi"
                          value="—"
                          disabled
                          className={campoDesabilitado}
                        />

                      </div>

                    </div>

                    <p className="mt-2 text-xs text-gray-600">
                      Informe somente o ID de uma bolsa
                      previamente cadastrada e autorizada para entrada.
                    </p>

                  </>

                ) : ehDescarte ? (

                  <>

                    {/* SAÍDA POR DESCARTE */}

                    <select
                      id="bolsaApi"
                      value={idEstoque}
                      disabled={bloqueado}
                      onChange={(evento) =>
                        setIdEstoque(
                          evento.target.value
                        )
                      }
                      className={campoDesabilitado}
                      required
                    >

                      <option value="">
                        {estadoConsulta === "sucesso" &&
                        bolsasDisponiveis.length === 0
                          ? "Nenhuma bolsa disponível"
                          : "Selecione uma bolsa do estoque"}
                      </option>

                      {bolsasDisponiveis.map(
                        (registro) => (

                          <option
                            key={registro.estoque_id}
                            value={registro.estoque_id}
                          >
                            Bolsa {registro.bolsa_id} — Estoque {registro.estoque_id}
                          </option>

                        )
                      )}

                    </select>

                    <p className="mt-2 text-xs text-gray-600">
                      Utilize somente bolsas com descarte previamente autorizado.
                    </p>

                    {/* DESTINO DA BOLSA */}

                    <div className="mt-8">

                      <label
                        htmlFor="destinoApi"
                        className={classeLabel}
                      >
                        Destino *
                      </label>

                      <input
                        id="destinoApi"
                        value={destino}
                        maxLength={45}
                        disabled={bloqueado}
                        onChange={(evento) =>
                          setDestino(
                            evento.target.value
                          )
                        }
                        className={campoDesabilitado}
                        required
                      />

                    </div>

                  </>

                ) : (

                  <input
                    id="bolsaApi"
                    placeholder="Selecione o tipo de transação"
                    disabled
                    className={campoDesabilitado}
                  />

                )}

              </div>

              {/* ====================================
                  OBSERVAÇÕES
                  ==================================== */}

              <div className="mt-16">

                <label
                  htmlFor="observacoesApi"
                  className={classeLabel}
                >
                  Observações
                </label>

                <textarea
                  id="observacoesApi"
                  rows={8}
                  disabled
                  value=""
                  className="h-[207px] w-full resize-none rounded-md border border-gray-300 bg-gray-100 px-3 py-2 text-sm text-gray-600 disabled:cursor-not-allowed"
                />

              </div>

              {/* ====================================
                  MENSAGEM DE ERRO
                  ==================================== */}

              {erro && (

                <p
                  role="alert"
                  className="mt-6 rounded-md bg-red-100 px-4 py-3 text-sm font-semibold text-red-800"
                >
                  {erro}
                </p>

              )}

              {/* ====================================
                  CONFIRMAÇÃO DA OPERAÇÃO
                  ==================================== */}

              {mensagem && (

                <p
                  role="status"
                  className="mt-6 rounded-md bg-[#D0EEE8] px-4 py-3 text-sm font-semibold text-azul-1"
                >
                  {mensagem}
                </p>

              )}

              {/* ====================================
                  REVISÃO APÓS FALHA DE ESCRITA
                  ==================================== */}

              {revisarAntesDeRepetir && (

                <div className="mt-6 rounded-md bg-[#FFF0D4] p-4 text-sm text-azul-1">

                  <p className="mb-3">
                    Confira o resultado da operação
                    antes de tentar novamente.
                  </p>

                  <div className="flex flex-wrap gap-3">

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
                        estadoConsulta !== "sucesso" ||
                        ocupado
                      }
                      onClick={() => {
                        setRevisarAntesDeRepetir(false);
                        setErro("");
                      }}
                    >
                      Conferi os registros
                    </Button>

                  </div>

                </div>

              )}

            </div>

            {/* ======================================
                BOTÕES PADRONIZADOS DA BIA
                ====================================== */}

            <div className="mt-auto flex justify-end gap-6 pt-12">

              {/* CANCELAR */}

              {ocupado ? (

                <Button
                  type="button"
                  variante="voltar"
                  tamanho="sm"
                  disabled
                  className="h-11 min-w-[156px] px-6 text-sm"
                >
                  Cancelar
                </Button>

              ) : (

                <ButtonLink
                  href="/admin/estoque/transacoes"
                  variante="voltar"
                  tamanho="sm"
                  className="h-11 min-w-[156px] px-6 text-sm"
                >
                  Cancelar
                </ButtonLink>

              )}

              {/* REGISTRAR TRANSAÇÃO */}

              <Button
                type="submit"
                variante="secundario"
                tamanho="sm"
                className="h-11 min-w-[210px] px-6 text-sm"
                disabled={
                  bloqueado ||
                  !tipo
                }
              >

                {ocupado

                  ? "Registrando..."

                  : ehEntrada

                    ? "Registrar entrada"

                    : "Registrar transação"}

              </Button>

            </div>

          </form>

        </div>

      </main>

    </div>
  );
}

// ======================================================
// MS2 - ESTOQUE
// SELECIONAR MODO DE FUNCIONAMENTO
//
// Utiliza a configuração existente no Jenkins.
//
// Nenhuma identificação do modo é apresentada
// na interface do usuário.
// ======================================================

export default function NovaTransacaoPage() {
  if (USAR_MOCK) {
    return <NovaTransacaoMock />;
  }

  return <NovaTransacaoApi />;
}

// ======================================================
// FIM - NOVA TRANSAÇÃO DO MS2 ESTOQUE
// ======================================================
