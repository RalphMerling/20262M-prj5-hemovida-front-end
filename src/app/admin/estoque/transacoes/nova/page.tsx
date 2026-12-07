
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
// COMPONENTES COMPARTILHADOS
// ======================================================

import { MENU_ESTOQUE } from "@/auth/menus";
import { lerSessao, CARGO_POR_PERFIL } from "@/auth/sessao";
import { Sidebar } from "@/components/layout/Sidebar";
import { Button, ButtonLink } from "@/components/ui/Button";

// ======================================================
// CONFIGURAÇÃO COMPARTILHADA DA API
// ======================================================

import {
  USAR_MOCK,
  ErroDeApi,
} from "@/services/api";

// ======================================================
// SERVIÇOS DE ESTOQUE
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
// SERVIÇOS DE TRANSAÇÕES
// ======================================================

import {
  consultarTransacoesApi,
  criarTransacaoApi,
  STATUS_TRANSACAO,
} from "@/services/transacoesService";

// ======================================================
// BASE COMPARTILHADA DE BOLSAS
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
// BASE COMPARTILHADA DE TRANSAÇÕES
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
// TIPOS UTILIZADOS NO FORMULÁRIO
// ======================================================

type TipoTransacaoFormulario =
  | ""
  | TipoNovaTransacao;

type EstadoConsulta =
  | "carregando"
  | "sucesso"
  | "erro";

type BolsaFormulario = {
  id: string;
  tipoSanguineo: string;
  volume: number | null;
  origem: "mock" | "api";
  bolsaId?: number;
  estoqueId?: number;
  dadosMock?: DadosBolsaNovaTransacao;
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
// VALIDAR IDENTIFICADORES NUMÉRICOS DA API
// ======================================================

function lerIdNumerico(
  valor: string
): number {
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

// ======================================================
// ESTILOS COMPARTILHADOS
//
// Mesmo Design System nos dois ambientes.
// ======================================================

const classeLabel =
  "mb-3 block text-[20px] font-semibold text-preto";

const classeCampo =
  "h-[35px] w-full rounded-md border border-gray-300 " +
  "bg-card px-3 text-sm text-preto outline-none " +
  "placeholder:text-gray-400 focus:border-azul-2 " +
  "disabled:cursor-not-allowed disabled:bg-gray-100";

const classeLabelSecundario =
  "mb-2 block text-sm font-semibold text-azul-1";

const classeBotaoAdicionar =
  "h-[38px] shrink-0 rounded-sm px-3 text-sm";

const classeObservacoes =
  "h-[207px] w-full resize-none rounded-md " +
  "border border-gray-300 bg-card px-3 py-2 " +
  "text-sm text-preto outline-none " +
  "placeholder:text-gray-400 focus:border-azul-2 " +
  "disabled:cursor-not-allowed disabled:bg-gray-100";

// ======================================================
// MS2 - ESTOQUE
// NOVA TRANSAÇÃO
//
// Formulário compartilhado entre localhost e Senac.
//
// USAR_MOCK = true:
// Utiliza as bases simuladas.
//
// USAR_MOCK = false:
// Utiliza os serviços da API real.
//
// Nenhum ID acadêmico é enviado à API.
// ======================================================

export default function NovaTransacaoPage() {
  const router = useRouter();

  // ====================================================
  // IDENTIFICAR AMBIENTE E USUÁRIO AUTENTICADO
  // ====================================================

  const noNavegador = useSyncExternalStore(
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

  const usuarioEstoque = {
    nome: sessao?.nome ?? "",

    cargo: sessao
      ? CARGO_POR_PERFIL[sessao.perfil]
      : "",
  };

  const podeOperarApi =
    sessao?.perfil === "ADMIN" ||
    sessao?.perfil === "GESTOR_ESTOQUE";

  // ====================================================
  // REDIRECIONAR USUÁRIO NÃO AUTENTICADO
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
  // ====================================================

  const dataReferencia = useSyncExternalStore(
    inscreverNavegador,
    obterDataHoje,
    obterSnapshotServidor
  );

  // ====================================================
  // ESTADOS DO FORMULÁRIO
  // ====================================================

  const [tipoTransacao, setTipoTransacao] =
    useState<TipoTransacaoFormulario>("");

  const [dataColeta, setDataColeta] =
    useState("");

  const [doadorId, setDoadorId] =
    useState("");

  const [codigoNovaBolsa, setCodigoNovaBolsa] =
    useState("");

  const [tipoSanguineo, setTipoSanguineo] =
    useState("");

  const [volume, setVolume] =
    useState(String(VOLUME_PADRAO_BOLSA));

  const [bolsaSelecionada, setBolsaSelecionada] =
    useState("");

  const [observacoes, setObservacoes] =
    useState("");

  // ====================================================
  // BOLSAS ADICIONADAS AO FORMULÁRIO
  // ====================================================

  const [bolsasAdicionadas, setBolsasAdicionadas] =
    useState<BolsaFormulario[]>([]);

  // ====================================================
  // CAMPOS NECESSÁRIOS À API
  // ====================================================

  const [idTransacao, setIdTransacao] =
    useState("");

  const [destino, setDestino] =
    useState("Descarte");

  // ====================================================
  // DADOS RETORNADOS PELA API
  // ====================================================

  const [estoqueApi, setEstoqueApi] =
    useState<EstoqueApi[]>([]);

  const [transacoesApi, setTransacoesApi] =
    useState<TransacaoApi[]>([]);

  const [estadoConsulta, setEstadoConsulta] =
    useState<EstadoConsulta>(
      USAR_MOCK ? "sucesso" : "carregando"
    );

  const [erroConsulta, setErroConsulta] =
    useState("");

  const [versaoConsulta, setVersaoConsulta] =
    useState(0);

  // ====================================================
  // MENSAGENS E CONTROLE DE OPERAÇÕES
  // ====================================================

  const [erro, setErro] =
    useState("");

  const [mensagem, setMensagem] =
    useState("");

  const [ocupado, setOcupado] =
    useState(false);

  const [
    revisarAntesDeRepetir,
    setRevisarAntesDeRepetir,
  ] = useState(false);

  const trava = useRef(false);

  // ====================================================
  // IDENTIFICAR TIPO DE TRANSAÇÃO
  // ====================================================

  const ehEntrada =
    tipoTransacao === "Entrada por doação";

  const ehDescarte =
    tipoTransacao === "Saída por descarte";

  // ====================================================
  // CONSULTAR BOLSAS DO MOCK LOCAL
  // ====================================================

  const obterSnapshotBolsas = useCallback(() => {
    if (
      !USAR_MOCK ||
      !dataReferencia
    ) {
      return "";
    }

    return JSON.stringify(
      obterBolsasParaDescarte(
        dataReferencia
      )
    );
  }, [dataReferencia]);

  const snapshotBolsas = useSyncExternalStore(
    inscreverTransacoes,
    obterSnapshotBolsas,
    obterSnapshotServidor
  );

  const bolsasMock = useMemo<Bolsa[]>(() => {
    if (!snapshotBolsas) {
      return [];
    }

    return JSON.parse(
      snapshotBolsas
    ) as Bolsa[];
  }, [snapshotBolsas]);

  // ====================================================
  // CONSULTAR ESTOQUE E TRANSAÇÕES DA API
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

    async function carregarDados() {
      try {
        const [
          estoque,
          transacoes,
        ] = await Promise.all([
          consultarEstoqueApi(),
          consultarTransacoesApi(),
        ]);

        if (!consultaAtiva) {
          return;
        }

        setEstoqueApi(estoque);
        setTransacoesApi(transacoes);
        setEstadoConsulta("sucesso");
        setErroConsulta("");

      } catch (falha) {
        if (!consultaAtiva) {
          return;
        }

        if (
          falha instanceof ErroDeApi &&
          falha.status === 401
        ) {
          router.replace("/admin/login");
          return;
        }

        setEstadoConsulta("erro");

        if (
          falha instanceof ErroDeApi &&
          falha.status === 403
        ) {
          setErroConsulta(
            "Você não possui permissão para realizar esta operação."
          );

          return;
        }

        setErroConsulta(
          "Não foi possível carregar os dados. " +
          "Atualize a página para tentar novamente."
        );
      }
    }

    void carregarDados();

    return () => {
      consultaAtiva = false;
    };

  }, [
    noNavegador,
    possuiSessao,
    versaoConsulta,
    router,
  ]);

  // ====================================================
  // ATUALIZAR CONSULTAS APÓS GRAVAÇÕES
  // ====================================================

  function atualizarConsultas() {
    if (USAR_MOCK) {
      return;
    }

    setEstadoConsulta("carregando");
    setErroConsulta("");

    setVersaoConsulta(
      (anterior) => anterior + 1
    );
  }

  // ====================================================
  // BOLSAS DISPONÍVEIS NA API
  //
  // Disponibilidade administrativa não comprova
  // elegibilidade clínica para descarte.
  // ====================================================

  const bolsasDisponiveisApi =
    filtrarEstoqueDisponivelApi(
      estoqueApi
    );

  // ====================================================
  // TRANSAÇÕES DE DESCARTE ATIVAS
  // ====================================================

  const transacoesDescarte =
    transacoesApi.filter(
      (transacao) =>
        transacao.transacao_status ===
          STATUS_TRANSACAO.ATIVA &&

        transacao.transacao_tipo ===
          "Saída por descarte" &&

        transacao.solicitacao_id === null
    );

  // ====================================================
  // CONTROLE DE BLOQUEIO
  // ====================================================

  const bloqueado =
    ocupado ||

    revisarAntesDeRepetir ||

    (
      !USAR_MOCK &&
      (
        estadoConsulta !== "sucesso" ||
        !podeOperarApi
      )
    );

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
    setIdTransacao("");
    setDestino("Descarte");

    limparCamposBolsa();
  }

  // ====================================================
  // ALTERAR TIPO DE TRANSAÇÃO
  // ====================================================

  function alterarTipo(
    valor: TipoTransacaoFormulario
  ) {
    if (
      ocupado ||
      revisarAntesDeRepetir
    ) {
      return;
    }

    if (
      bolsasAdicionadas.length > 0 &&
      !window.confirm(
        "Alterar o tipo de transação removerá as bolsas adicionadas. Continuar?"
      )
    ) {
      return;
    }

    limparFormulario();

    setTipoTransacao(valor);
    setErro("");
    setMensagem("");
  }

  // ====================================================
  // VALIDAR SESSÃO ANTES DE UMA OPERAÇÃO
  // ====================================================

  function validarSessao() {
    const sessaoAtual = lerSessao();

    if (!sessaoAtual?.token) {
      router.replace("/admin/login");
      return null;
    }

    if (
      !USAR_MOCK &&
      sessaoAtual.perfil !== "ADMIN" &&
      sessaoAtual.perfil !== "GESTOR_ESTOQUE"
    ) {
      setErro(
        "Você não possui permissão para realizar esta operação."
      );

      return null;
    }

    return sessaoAtual;
  }

  // ====================================================
  // ADICIONAR BOLSA À TRANSAÇÃO
  //
  // A adição ocorre apenas no formulário.
  //
  // Nenhuma gravação é realizada nesta etapa.
  // ====================================================

  function adicionarBolsa() {
    if (bloqueado) {
      return;
    }

    setErro("");
    setMensagem("");

    if (!tipoTransacao) {
      setErro(
        "Selecione o tipo de transação."
      );

      return;
    }

    if (!validarSessao()) {
      return;
    }

    let novaBolsa: BolsaFormulario;

    // ==================================================
    // ENTRADA POR DOAÇÃO
    // ==================================================

    if (ehEntrada) {

      // MODO MOCK

      if (USAR_MOCK) {
        const codigo =
          codigoNovaBolsa
            .trim()
            .toUpperCase();

        if (!/^BOL-\d{3,}$/.test(codigo)) {
          setErro(
            "Informe o ID da bolsa no formato BOL-047."
          );

          return;
        }

        if (
          !tipoSanguineoValido(tipoSanguineo)
        ) {
          setErro(
            "Selecione um tipo sanguíneo válido."
          );

          return;
        }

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

        const dadosMock: DadosBolsaNovaTransacao = {
          id: codigo,
          tipoSanguineo,
          volume: volumeNumerico,
        };

        novaBolsa = {
          id: codigo,
          tipoSanguineo,
          volume: volumeNumerico,
          origem: "mock",
          dadosMock,
        };

      } else {

        // MODO API

        const bolsaId =
          lerIdNumerico(
            codigoNovaBolsa
          );

        if (!bolsaId) {
          setErro(
            "Informe o ID numérico de uma bolsa existente e autorizada para entrada."
          );

          return;
        }

        if (
          estoqueApi.some(
            (registro) =>
              registro.bolsa_id === bolsaId
          )
        ) {
          setErro(
            "Esta bolsa já possui um registro de estoque."
          );

          return;
        }

        novaBolsa = {
          id: String(bolsaId),
          tipoSanguineo: "Não informado",
          volume: null,
          origem: "api",
          bolsaId,
        };
      }

    // ==================================================
    // SAÍDA POR DESCARTE
    // ==================================================

    } else if (ehDescarte) {

      // MODO MOCK

      if (USAR_MOCK) {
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

        const dadosMock: DadosBolsaNovaTransacao = {
          id: encontrada.id,
          tipoSanguineo: encontrada.tipo,
          volume: encontrada.volume,
        };

        novaBolsa = {
          id: encontrada.id,
          tipoSanguineo: encontrada.tipo,
          volume: encontrada.volume,
          origem: "mock",
          dadosMock,
        };

      } else {

        // MODO API

        const estoqueId =
          lerIdNumerico(
            bolsaSelecionada
          );

        const encontrada =
          bolsasDisponiveisApi.find(
            (registro) =>
              registro.estoque_id === estoqueId
          );

        if (!encontrada) {
          setErro(
            "Selecione uma bolsa disponível no estoque."
          );

          return;
        }

        novaBolsa = {
          id: String(encontrada.bolsa_id),
          tipoSanguineo: "Não informado",
          volume: null,
          origem: "api",
          bolsaId: encontrada.bolsa_id,
          estoqueId: encontrada.estoque_id,
        };
      }

    } else {
      setErro(
        "Tipo de transação não suportado."
      );

      return;
    }

    // ==================================================
    // IMPEDIR DUPLICIDADE NO FORMULÁRIO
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
  // Não altera o estoque ou o banco de dados.
  // ====================================================

  function removerBolsa(
    id: string
  ) {
    if (
      ocupado ||
      revisarAntesDeRepetir
    ) {
      return;
    }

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
  // INICIAR OPERAÇÃO REAL
  // ====================================================

  function iniciarOperacao(): boolean {
    if (
      USAR_MOCK ||
      trava.current ||
      bloqueado
    ) {
      return false;
    }

    if (!validarSessao()) {
      return false;
    }

    trava.current = true;

    setOcupado(true);
    setErro("");
    setMensagem("");

    return true;
  }

  // ====================================================
  // FINALIZAR OPERAÇÃO REAL
  // ====================================================

  function finalizarOperacao() {
    trava.current = false;

    setOcupado(false);

    atualizarConsultas();
  }

  // ====================================================
  // TRATAR FALHAS NAS GRAVAÇÕES
  //
  // Não realiza novas tentativas automaticamente.
  // ====================================================

  function tratarFalha(
    falha: unknown
  ) {
    setRevisarAntesDeRepetir(true);

    if (falha instanceof ErroDeApi) {

      if (falha.status === 401) {
        router.replace("/admin/login");
        return;
      }

      if (falha.status === 403) {
        setErro(
          "Você não possui permissão para realizar esta operação."
        );

        return;
      }

      if (falha.status === 404) {
        setErro(
          "Registro não encontrado. Confira os dados antes de continuar."
        );

        return;
      }

      if (falha.status === 409) {
        setErro(
          "Não foi possível concluir a operação. " +
          "Confira se o registro já existe ou se sua situação foi alterada."
        );

        return;
      }

      if (falha.status === 400) {
        setErro(
          "Os dados informados não foram aceitos. Confira os registros."
        );

        return;
      }
    }

    setErro(
      "Não foi possível confirmar a operação. " +
      "Confira os registros antes de tentar novamente."
    );
  }

  // ====================================================
  // CRIAR TRANSAÇÃO REAL DE DESCARTE
  //
  // POST /transacoes
  //
  // A criação da transação não retira bolsas
  // do estoque.
  // ====================================================

  async function criarTransacaoDescarte() {
    if (
      USAR_MOCK ||
      !ehDescarte ||
      bloqueado
    ) {
      return;
    }

    setErro("");
    setMensagem("");

    const id =
      lerIdNumerico(
        idTransacao
      );

    if (!id) {
      setErro(
        "Informe um ID numérico válido para a nova transação."
      );

      return;
    }

    if (
      transacoesApi.some(
        (transacao) =>
          transacao.transacao_id === id
      )
    ) {
      setErro(
        "Este ID já existe. Selecione uma transação existente ou informe outro ID autorizado."
      );

      return;
    }

    const confirmar =
      window.confirm(
        `Confirma a criação da transação de descarte ${id}? ` +
        "Nenhuma bolsa será retirada nesta etapa."
      );

    if (
      !confirmar ||
      !iniciarOperacao()
    ) {
      return;
    }

    try {
      const criada =
        await criarTransacaoApi({
          transacao_id: id,
          transacao_tipo: "Saída por descarte",
        });

      setIdTransacao(
        String(criada.transacao_id)
      );

      setMensagem(
        `Transação ${criada.transacao_id} criada com sucesso. ` +
        "Adicione as bolsas e confirme o registro."
      );

    } catch (falha) {
      tratarFalha(falha);

    } finally {
      finalizarOperacao();
    }
  }

  // ====================================================
  // REGISTRAR TRANSAÇÃO NO MOCK
  // ====================================================

  function registrarTransacaoMock() {
    if (
      !USAR_MOCK ||
      !tipoTransacao ||
      trava.current
    ) {
      return;
    }

    const sessaoAtual =
      validarSessao();

    if (!sessaoAtual) {
      return;
    }

    const hoje =
      obterDataHoje();

    // VALIDAR DOADOR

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

    // PRESERVAR A SEPARAÇÃO DAS BASES

    const bolsas =
      bolsasAdicionadas.flatMap(
        (bolsa) =>
          bolsa.origem === "mock" &&
          bolsa.dadosMock
            ? [bolsa.dadosMock]
            : []
      );

    if (
      bolsas.length === 0 ||
      bolsas.length !== bolsasAdicionadas.length
    ) {
      setErro(
        "Existem bolsas inválidas no formulário."
      );

      return;
    }

    const quantidade =
      bolsas.length;

    const confirmar =
      window.confirm(
        ehEntrada
          ? `Confirma a entrada de ${quantidade} bolsa(s) no estoque?`
          : `Confirma o descarte de ${quantidade} bolsa(s) do estoque?`
      );

    if (!confirmar) {
      return;
    }

    trava.current = true;

    try {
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

            bolsas,

            observacoes,

            responsavel: sessaoAtual.nome,
          },
          hoje
        );

      if (!resultado.sucesso) {
        setErro(resultado.erro);
        return;
      }

      const id =
        resultado.transacao.id;

      limparFormulario();

      setTipoTransacao("");

      setMensagem(
        `Transação ${id} registrada com sucesso. ` +
        (
          ehEntrada
            ? `${quantidade} bolsa(s) adicionada(s) ao estoque.`
            : `${quantidade} bolsa(s) retirada(s) do estoque.`
        )
      );

    } catch {
      setErro(
        "Não foi possível registrar a transação. Confira os dados."
      );

    } finally {
      trava.current = false;
    }
  }

  // ====================================================
  // REGISTRAR TRANSAÇÃO NA API
  //
  // POST /estoque/entrada
  // POST /estoque/saida
  //
  // As bolsas são processadas individualmente.
  //
  // Em caso de falha, interrompe o processamento.
  // Não repete automaticamente operações.
  // ====================================================

  async function registrarTransacaoApi() {
    if (
      USAR_MOCK ||
      bloqueado ||
      !tipoTransacao
    ) {
      return;
    }

    if (
      !ehEntrada &&
      !ehDescarte
    ) {
      setErro(
        "Tipo de transação não suportado."
      );

      return;
    }

    if (
      bolsasAdicionadas.length === 0
    ) {
      setErro(
        "Adicione pelo menos uma bolsa."
      );

      return;
    }

    const bolsas =
      [...bolsasAdicionadas];

    // ==================================================
    // IMPEDIR ENVIO DE DADOS MOCK À API
    // ==================================================

    if (
      bolsas.some(
        (bolsa) =>
          bolsa.origem !== "api" ||
          !bolsa.bolsaId
      )
    ) {
      setErro(
        "Existem bolsas inválidas para esta operação."
      );

      return;
    }

    const transacaoId =
      lerIdNumerico(
        idTransacao
      );

    // ==================================================
    // VALIDAR DADOS ATUALIZADOS DO SERVIDOR
    // ==================================================

    if (ehEntrada) {
      const duplicada =
        bolsas.find(
          (bolsa) =>
            estoqueApi.some(
              (registro) =>
                registro.bolsa_id === bolsa.bolsaId
            )
        );

      if (duplicada) {
        setErro(
          `A bolsa ${duplicada.id} já possui um registro de estoque.`
        );

        return;
      }

    } else {

      if (
        !transacoesDescarte.some(
          (transacao) =>
            transacao.transacao_id === transacaoId
        )
      ) {
        setErro(
          "Crie ou selecione uma transação de descarte ativa."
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

      const indisponivel =
        bolsas.find(
          (bolsa) =>
            !bolsasDisponiveisApi.some(
              (registro) =>
                registro.estoque_id === bolsa.estoqueId &&
                registro.bolsa_id === bolsa.bolsaId
            )
        );

      if (indisponivel) {
        setErro(
          `A bolsa ${indisponivel.id} não está mais disponível no estoque.`
        );

        return;
      }
    }

    // ==================================================
    // CONFIRMAR OPERAÇÃO
    // ==================================================

    const quantidade =
      bolsas.length;

    const confirmar =
      window.confirm(
        ehEntrada
          ? `Confirma a entrada de ${quantidade} bolsa(s) no estoque?`
          : `Confirma a saída de ${quantidade} bolsa(s), ` +
            `vinculadas à transação ${transacaoId}, ` +
            `com destino ${destino.trim()}? ` +
            "Confirme que todas as bolsas possuem autorização para descarte."
      );

    if (
      !confirmar ||
      !iniciarOperacao()
    ) {
      return;
    }

    let quantidadeConfirmada = 0;

    try {

      for (const bolsa of bolsas) {

        // VALIDAR SESSÃO ENTRE AS OPERAÇÕES

        if (!validarSessao()) {
          setRevisarAntesDeRepetir(true);

          setErro(
            "A operação foi interrompida. Confira os registros."
          );

          break;
        }

        // ==============================================
        // ENTRADA POR DOAÇÃO
        // ==============================================

        if (ehEntrada) {
          if (!bolsa.bolsaId) {
            throw new Error(
              "ID da bolsa inválido."
            );
          }

          await registrarEntradaEstoqueApi({
            bolsa_id: bolsa.bolsaId,
          });

        // ==============================================
        // SAÍDA POR DESCARTE
        // ==============================================

        } else {

          if (!bolsa.estoqueId) {
            throw new Error(
              "ID do estoque inválido."
            );
          }

          await registrarSaidaEstoqueApi({
            estoque_id: bolsa.estoqueId,
            transacao_id: transacaoId,
            destino: destino.trim(),
          });
        }

        quantidadeConfirmada += 1;

        // Remove somente as bolsas cujo registro
        // foi confirmado pela API.

        setBolsasAdicionadas(
          (anteriores) =>
            anteriores.filter(
              (item) =>
                item.id !== bolsa.id
            )
        );
      }

      // ================================================
      // CONFIRMAÇÃO DE TODAS AS OPERAÇÕES
      // ================================================

      if (
        quantidadeConfirmada === quantidade
      ) {
        limparFormulario();

        setTipoTransacao("");

        setMensagem(
          ehEntrada
            ? `Entrada de ${quantidade} bolsa(s) registrada com sucesso no estoque.`
            : `Saída de ${quantidade} bolsa(s) registrada com sucesso. ` +
              `Transação ${transacaoId}.`
        );

      } else if (
        quantidadeConfirmada > 0
      ) {
        setMensagem(
          `${quantidadeConfirmada} de ${quantidade} bolsa(s) tiveram o registro confirmado.`
        );
      }

    } catch (falha) {

      tratarFalha(falha);

      if (
        quantidadeConfirmada > 0
      ) {
        setMensagem(
          `${quantidadeConfirmada} de ${quantidade} bolsa(s) tiveram o registro confirmado. ` +
          "As operações restantes foram interrompidas."
        );
      }

    } finally {
      finalizarOperacao();
    }
  }

  // ====================================================
  // REGISTRAR TRANSAÇÃO
  //
  // Mesmo formulário para os dois ambientes.
  // Seleciona somente a regra de processamento.
  // ====================================================

  function registrarTransacao(
    evento: FormEvent<HTMLFormElement>
  ) {
    evento.preventDefault();

    if (
      bloqueado ||
      trava.current
    ) {
      return;
    }

    setErro("");
    setMensagem("");

    if (!tipoTransacao) {
      setErro(
        "Selecione o tipo de transação."
      );

      return;
    }

    if (
      bolsasAdicionadas.length === 0
    ) {
      setErro(
        "Adicione pelo menos uma bolsa."
      );

      return;
    }

    if (USAR_MOCK) {
      registrarTransacaoMock();

    } else {
      void registrarTransacaoApi();
    }
  }

  // ====================================================
  // RECONCILIAR FORMULÁRIO APÓS FALHA
  //
  // Utiliza os dados atualizados da API para retirar
  // da seleção registros que já não estão elegíveis.
  // ====================================================

  function confirmarRevisao() {
    if (
      ocupado ||
      estadoConsulta !== "sucesso"
    ) {
      return;
    }

    setBolsasAdicionadas(
      (anteriores) =>
        anteriores.filter(
          (bolsa) => {
            if (bolsa.origem !== "api") {
              return false;
            }

            if (ehEntrada) {
              return !estoqueApi.some(
                (registro) =>
                  registro.bolsa_id === bolsa.bolsaId
              );
            }

            return bolsasDisponiveisApi.some(
              (registro) =>
                registro.estoque_id === bolsa.estoqueId &&
                registro.bolsa_id === bolsa.bolsaId
            );
          }
        )
    );

    setRevisarAntesDeRepetir(false);
    setErro("");

    setMensagem(
      "Registros conferidos. Revise as bolsas restantes antes de continuar."
    );
  }

  // ====================================================
  // PROTEGER INTERFACE DURANTE AUTENTICAÇÃO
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
  // INTERFACE COMPARTILHADA
  //
  // Mesma estrutura visual no localhost e no Senac.
  // ====================================================

  return (
    <div className="flex min-h-screen bg-cinza-azulado">

      {/* SIDEBAR COMPARTILHADA */}

      <Sidebar
        itens={MENU_ESTOQUE}
        usuario={usuarioEstoque}
      />

      {/* CONTEÚDO PRINCIPAL */}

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

              {/* CARREGAMENTO DA API */}

              {!USAR_MOCK &&
                estadoConsulta === "carregando" &&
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

              {/* PERMISSÕES */}

              {!USAR_MOCK &&
                !podeOperarApi && (

                  <p
                    role="alert"
                    className="mb-6 rounded-md bg-red-100 px-4 py-3 text-sm text-red-800"
                  >
                    Você não possui permissão para registrar transações.
                  </p>

                )}

              {/* ======================================
                  TIPO DE TRANSAÇÃO E DATA DA COLETA
                  ====================================== */}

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
                    disabled={
                      ocupado ||
                      revisarAntesDeRepetir
                    }
                    required
                    onChange={(evento) =>
                      alterarTipo(
                        evento.target.value as TipoTransacaoFormulario
                      )
                    }
                    className={
                      classeCampo +
                      (
                        !tipoTransacao
                          ? " text-gray-400"
                          : ""
                      )
                    }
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

                    {ehEntrada && USAR_MOCK
                      ? " *"
                      : ""}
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
                    disabled={
                      !ehEntrada ||
                      !USAR_MOCK ||
                      bloqueado
                    }
                    required={
                      ehEntrada &&
                      USAR_MOCK
                    }
                    className={classeCampo}
                  />

                </div>

              </div>

              {/* ======================================
                  IDENTIFICAÇÃO DO DOADOR
                  ====================================== */}

              {ehEntrada && (

                <div className="mt-8">

                  <label
                    htmlFor="doadorId"
                    className={classeLabel}
                  >
                    ID do doador

                    {USAR_MOCK ? " *" : ""}
                  </label>

                  <input
                    id="doadorId"
                    type="text"
                    value={doadorId}
                    disabled={
                      !USAR_MOCK ||
                      bloqueado
                    }
                    required={USAR_MOCK}
                    onChange={(evento) =>
                      setDoadorId(
                        evento.target.value.toUpperCase()
                      )
                    }
                    placeholder="Informe o ID do doador. Ex.: DOA-047"
                    className={classeCampo}
                  />

                </div>

              )}

              {/* ======================================
                  IDENTIFICAÇÃO DA TRANSAÇÃO REAL
                  
                  Necessária somente para o descarte
                  registrado pela API.
                  ====================================== */}

              {!USAR_MOCK &&
                ehDescarte && (

                  <div className="mt-8 space-y-3">

                    <label
                      htmlFor="idTransacao"
                      className={classeLabel}
                    >
                      ID da transação *
                    </label>

                    <div className="flex items-center gap-2">

                      <input
                        id="idTransacao"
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
                          classeCampo +
                          " min-w-0 flex-1"
                        }
                      />

                      <Button
                        type="button"
                        variante="secundario"
                        tamanho="sm"
                        disabled={
                          bloqueado ||
                          !idTransacao.trim() ||
                          transacoesApi.some(
                            (transacao) =>
                              transacao.transacao_id ===
                              lerIdNumerico(idTransacao)
                          )
                        }
                        onClick={() =>
                          void criarTransacaoDescarte()
                        }
                        className={classeBotaoAdicionar}
                      >
                        + Criar transação
                      </Button>

                    </div>

                    <select
                      aria-label="Selecionar transação de descarte existente"
                      value={
                        transacoesDescarte.some(
                          (transacao) =>
                            String(transacao.transacao_id) ===
                            idTransacao
                        )
                          ? idTransacao
                          : ""
                      }
                      disabled={bloqueado}
                      onChange={(evento) =>
                        setIdTransacao(
                          evento.target.value
                        )
                      }
                      className={classeCampo}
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
                            {transacao.transacao_id}
                            {" — "}
                            {transacao.transacao_tipo}
                          </option>

                        )
                      )}

                    </select>

                  </div>

                )}

              {/* ======================================
                  BOLSAS DA TRANSAÇÃO
                  ====================================== */}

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

                {/* ====================================
                    ENTRADA POR DOAÇÃO
                    ==================================== */}

                {ehEntrada && (

                  <div className="space-y-4">

                    <div className="flex items-center gap-2">

                      <input
                        type="text"
                        inputMode={
                          USAR_MOCK
                            ? "text"
                            : "numeric"
                        }
                        value={codigoNovaBolsa}
                        disabled={bloqueado}
                        onChange={(evento) =>
                          setCodigoNovaBolsa(
                            USAR_MOCK
                              ? evento.target.value.toUpperCase()
                              : evento.target.value
                          )
                        }
                        placeholder={
                          USAR_MOCK
                            ? "Informe o ID da nova bolsa. Ex.: BOL-047"
                            : "Informe o ID numérico da bolsa"
                        }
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
                        disabled={bloqueado}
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
                          className={classeLabelSecundario}
                        >
                          Tipo sanguíneo
                        </label>

                        <select
                          id="tipoSanguineo"
                          value={tipoSanguineo}
                          disabled={
                            !USAR_MOCK ||
                            bloqueado
                          }
                          onChange={(evento) =>
                            setTipoSanguineo(
                              evento.target.value
                            )
                          }
                          className={classeCampo}
                        >

                          <option value="">
                            {USAR_MOCK
                              ? "Selecione o tipo sanguíneo"
                              : "Não informado"}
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
                          className={classeLabelSecundario}
                        >
                          Volume (mL)
                        </label>

                        <input
                          id="volume"
                          type="number"
                          min="1"
                          step="any"
                          value={
                            USAR_MOCK
                              ? volume
                              : ""
                          }
                          disabled={
                            !USAR_MOCK ||
                            bloqueado
                          }
                          onChange={(evento) =>
                            setVolume(
                              evento.target.value
                            )
                          }
                          placeholder={
                            !USAR_MOCK
                              ? "Não informado"
                              : undefined
                          }
                          className={classeCampo}
                        />

                      </div>

                    </div>

                    {!USAR_MOCK && (

                      <p className="text-xs text-gray-600">

                        Informe somente IDs de bolsas previamente
                        cadastradas e autorizadas para entrada.
                        Os demais dados da coleta não são
                        registrados por esta operação.

                      </p>

                    )}

                  </div>

                )}

                {/* ====================================
                    SAÍDA POR DESCARTE
                    ==================================== */}

                {ehDescarte && (

                  <div>

                    <div className="flex items-center gap-2">

                      <select
                        aria-label="Selecione uma bolsa para descarte"
                        value={bolsaSelecionada}
                        disabled={bloqueado}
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

                          {!USAR_MOCK &&
                            estadoConsulta === "sucesso" &&
                            bolsasDisponiveisApi.length === 0

                            ? "Nenhuma bolsa disponível"

                            : "Buscar bolsa por ID ou tipo sanguíneo"}

                        </option>

                        {/* BOLSAS DO MOCK */}

                        {USAR_MOCK &&

                          bolsasMock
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
                                  {bolsa.id}
                                  {" — "}
                                  {bolsa.tipo}
                                  {" — "}
                                  {bolsa.status}
                                </option>

                              )
                            )}

                        {/* BOLSAS DA API */}

                        {!USAR_MOCK &&

                          bolsasDisponiveisApi
                            .filter(
                              (registro) =>
                                !bolsasAdicionadas.some(
                                  (item) =>
                                    item.bolsaId === registro.bolsa_id
                                )
                            )
                            .map(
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

                      <Button
                        type="button"
                        variante="secundario"
                        tamanho="sm"
                        disabled={bloqueado}
                        onClick={adicionarBolsa}
                        className={classeBotaoAdicionar}
                      >
                        + Adicionar bolsa
                      </Button>

                    </div>

                    <p className="mt-2 text-xs text-gray-600">

                      {USAR_MOCK

                        ? "Bolsas em uso ou vinculadas a transações pendentes não estão disponíveis para descarte."

                        : "Utilize somente bolsas com descarte previamente autorizado."}

                    </p>

                  </div>

                )}

                {/* ====================================
                    BOLSAS ADICIONADAS AO FORMULÁRIO
                    ==================================== */}

                {bolsasAdicionadas.length > 0 && (

                  <div className="mt-5">

                    <p className="mb-3 text-sm font-semibold text-azul-1">

                      {bolsasAdicionadas.length}
                      {" bolsa(s) adicionada(s)"}

                    </p>

                    <div className="flex flex-wrap gap-3">

                      {bolsasAdicionadas.map(
                        (bolsa) => (

                          <div
                            key={`${bolsa.origem}:${bolsa.id}`}
                            className="flex items-center gap-3 rounded-md border border-gray-300 bg-card px-4 py-2"
                          >

                            <span className="text-sm font-semibold text-azul-1">

                              {bolsa.id}

                              {bolsa.tipoSanguineo !== "Não informado"
                                ? ` — ${bolsa.tipoSanguineo}`
                                : ""}

                            </span>

                            <Button
                              type="button"
                              variante="cancelar"
                              tamanho="sm"
                              disabled={
                                ocupado ||
                                revisarAntesDeRepetir
                              }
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

                  </div>

                )}

              </div>

              {/* ======================================
                  DESTINO DAS BOLSAS
                  ====================================== */}

              {!USAR_MOCK &&
                ehDescarte && (

                  <div className="mt-8">

                    <label
                      htmlFor="destino"
                      className={classeLabel}
                    >
                      Destino *
                    </label>

                    <input
                      id="destino"
                      value={destino}
                      maxLength={45}
                      disabled={bloqueado}
                      required
                      onChange={(evento) =>
                        setDestino(
                          evento.target.value
                        )
                      }
                      className={classeCampo}
                    />

                  </div>

                )}

              {/* ======================================
                  OBSERVAÇÕES
                  ====================================== */}

              <div className="mt-16">

                <label
                  htmlFor="observacoes"
                  className={classeLabel}
                >

                  Observações

                  {ehDescarte && USAR_MOCK
                    ? " *"
                    : ""}

                </label>

                <textarea
                  id="observacoes"
                  rows={8}
                  value={observacoes}
                  disabled={
                    bloqueado ||
                    !USAR_MOCK
                  }
                  required={
                    ehDescarte &&
                    USAR_MOCK
                  }
                  onChange={(evento) =>
                    setObservacoes(
                      evento.target.value
                    )
                  }
                  placeholder={
                    ehDescarte

                      ? "Informe o motivo do descarte..."

                      : "Informações adicionais sobre a transação..."
                  }
                  className={classeObservacoes}
                />

              </div>

              {/* ======================================
                  MENSAGEM DE ERRO
                  ====================================== */}

              {erro && (

                <p
                  role="alert"
                  className="mt-6 rounded-md bg-red-100 px-4 py-3 text-sm font-semibold text-red-800"
                >
                  {erro}
                </p>

              )}

              {/* ======================================
                  CONFIRMAÇÃO DA OPERAÇÃO
                  ====================================== */}

              {mensagem && (

                <p
                  role="status"
                  className="mt-6 rounded-md bg-[#D0EEE8] px-4 py-3 text-sm font-semibold text-azul-1"
                >
                  {mensagem}
                </p>

              )}

              {/* ======================================
                  REVISÃO APÓS FALHA DE GRAVAÇÃO
                  ====================================== */}

              {!USAR_MOCK &&
                revisarAntesDeRepetir && (

                  <div className="mt-6 rounded-md bg-[#FFF0D4] p-4 text-sm text-azul-1">

                    <p className="mb-3">

                      Confira o resultado da operação antes
                      de tentar novamente. Registros já
                      confirmados não serão repetidos.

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
                        onClick={confirmarRevisao}
                      >
                        Conferi os registros
                      </Button>

                    </div>

                  </div>

                )}

            </div>

            {/* ========================================
                BOTÕES PADRONIZADOS
                ======================================== */}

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
                disabled={
                  !dataReferencia ||
                  bloqueado
                }
                className="h-11 min-w-[210px] px-6 text-sm"
              >

                {ocupado
                  ? "Registrando..."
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
// FIM - NOVA TRANSAÇÃO DO MS2 ESTOQUE
// ======================================================
