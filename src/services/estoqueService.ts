// ======================================================
// HEMOVIDA - MS2 ESTOQUE
// Serviço de comunicação com a API de estoque
//
// Utiliza o serviço compartilhado api.ts.
//
// Comunicação:
// Front-end -> API Gateway -> MS2 Estoque -> Banco
//
// Operações implementadas:
//
// GET    - Consultar estoque
// GET    - Consultar registro por ID
// GET    - Consultar histórico
// POST   - Registrar entrada
// POST   - Registrar saída
// PUT    - Atualizar status
// DELETE - Excluir registro
// ======================================================

import {
  requisicao,
  ErroDeApi,
  USAR_MOCK,
} from "@/services/api";

// ======================================================
// MS2 - ESTOQUE
// CONTRATO DA API
// ======================================================

export interface EstoqueApi {
  estoque_id: number;
  estoque_data_entrada: string;
  estoque_data_saida: string | null;
  estoque_status: number;
  bolsa_id: number;
}

// ======================================================
// DADOS DA TRANSAÇÃO
// ======================================================

export interface TransacaoApi {
  transacao_id: number;
  transacao_tipo: string | null;
  solicitacao_id: number | null;
  transacao_status: number;
}

// ======================================================
// ITEM DA TRANSAÇÃO
// ======================================================

export interface TransacaoItemApi {
  transacao_item_id: number;
  transacao_item_destino: string;
  transacao_item_data_saida: string;
  transacao_item_status: number | null;
  transacao_id: number;
  bolsa_id: number;
  estoque_id: number;
}

// ======================================================
// MOVIMENTAÇÃO DO HISTÓRICO
// ======================================================

export interface MovimentacaoEstoqueApi
  extends TransacaoItemApi {
  transacao: TransacaoApi;
}

// ======================================================
// RESPOSTA DO HISTÓRICO
// ======================================================

export interface HistoricoEstoqueApi {
  estoque: EstoqueApi;
  movimentacoes: MovimentacaoEstoqueApi[];
}

// ======================================================
// STATUS DEFINIDOS PELO BACK-END
// ======================================================

export const STATUS_ESTOQUE = {
  INDISPONIVEL: 0,
  DISPONIVEL: 1,
} as const;

export type StatusEstoqueApi =
  (typeof STATUS_ESTOQUE)[keyof typeof STATUS_ESTOQUE];

// ======================================================
// MS2 - ESTOQUE
// DTO DE ENTRADA
//
// POST /estoque/entrada
// ======================================================

export interface DadosEntradaEstoqueApi {
  bolsa_id: number;
}

// ======================================================
// MS2 - ESTOQUE
// DTO DE SAÍDA
//
// POST /estoque/saida
// ======================================================

export interface DadosSaidaEstoqueApi {
  estoque_id: number;
  transacao_id: number;
  destino: string;
}

// ======================================================
// MS2 - ESTOQUE
// DTO DE ATUALIZAÇÃO DE STATUS
//
// PUT /estoque/:id/status
// ======================================================

export interface DadosAtualizacaoStatusEstoqueApi {
  estoque_status: StatusEstoqueApi;
}

// ======================================================
// MS2 - ESTOQUE
// RESPOSTA DO REGISTRO DE SAÍDA
// ======================================================

export interface RespostaSaidaEstoqueApi {
  mensagem: string;
  estoque: EstoqueApi;
  transacao_item: TransacaoItemApi;
}

// ======================================================
// MS2 - ESTOQUE
// RESPOSTA DA EXCLUSÃO
// ======================================================

export interface RespostaExclusaoEstoqueApi {
  mensagem: string;
  estoque: EstoqueApi;
}

// ======================================================
// PROTEÇÃO DAS OPERAÇÕES DE ESCRITA
//
// Impede que operações reais sejam executadas
// acidentalmente no modo demonstração.
//
// As operações simuladas continuam sendo tratadas
// pelos arquivos compartilhados de dados mock.
// ======================================================

function validarModoReal(): void {
  if (USAR_MOCK) {
    throw new ErroDeApi(
      400,
      "Operação indisponível no modo demonstração."
    );
  }
}

// ======================================================
// VALIDAR IDENTIFICADORES NUMÉRICOS
// ======================================================

function validarId(
  id: number,
  campo: string
): void {
  if (!Number.isSafeInteger(id) || id < 1) {
    throw new ErroDeApi(
      400,
      `O ID ${campo} deve ser um número inteiro positivo.`
    );
  }
}

function validarIdEstoque(id: number): void {
  validarId(id, "do estoque");
}

function validarIdBolsa(id: number): void {
  validarId(id, "da bolsa");
}

function validarIdTransacao(id: number): void {
  validarId(id, "da transação");
}

// ======================================================
// VALIDAR STATUS DO ESTOQUE
//
// 0 - Indisponível
// 1 - Disponível
// ======================================================

function validarStatusEstoque(
  status: number
): void {
  if (
    status !== STATUS_ESTOQUE.DISPONIVEL &&
    status !== STATUS_ESTOQUE.INDISPONIVEL
  ) {
    throw new ErroDeApi(
      400,
      "O status do estoque deve ser 0 ou 1."
    );
  }
}

// ======================================================
// VALIDAR DESTINO
//
// O back-end aceita até 45 caracteres.
// ======================================================

function validarDestino(destino: string): string {
  if (typeof destino !== "string") {
    throw new ErroDeApi(
      400,
      "Informe um destino válido."
    );
  }

  const destinoNormalizado = destino.trim();

  if (!destinoNormalizado) {
    throw new ErroDeApi(
      400,
      "O destino da bolsa é obrigatório."
    );
  }

  if (Array.from(destinoNormalizado).length > 45) {
    throw new ErroDeApi(
      400,
      "O destino deve possuir no máximo 45 caracteres."
    );
  }

  return destinoNormalizado;
}

// ======================================================
// VALIDAR REGISTRO RETORNADO PELA API
// ======================================================

function registroEstoqueValido(
  valor: unknown
): valor is EstoqueApi {
  if (
    typeof valor !== "object" ||
    valor === null
  ) {
    return false;
  }

  const registro =
    valor as Record<string, unknown>;

  return (
    typeof registro.estoque_id === "number" &&

    Number.isSafeInteger(
      registro.estoque_id
    ) &&

    registro.estoque_id > 0 &&

    typeof registro.bolsa_id === "number" &&

    Number.isSafeInteger(
      registro.bolsa_id
    ) &&

    registro.bolsa_id > 0 &&

    typeof registro.estoque_data_entrada === "string" &&

    Number.isFinite(
      Date.parse(registro.estoque_data_entrada)
    ) &&

    (
      registro.estoque_data_saida === null ||

      (
        typeof registro.estoque_data_saida === "string" &&

        Number.isFinite(
          Date.parse(registro.estoque_data_saida)
        )
      )
    ) &&

    (
      registro.estoque_status ===
        STATUS_ESTOQUE.DISPONIVEL ||

      registro.estoque_status ===
        STATUS_ESTOQUE.INDISPONIVEL
    )
  );
}

// ======================================================
// VALIDAR ITEM DE TRANSAÇÃO RETORNADO PELA API
// ======================================================

function itemTransacaoValido(
  valor: unknown
): valor is TransacaoItemApi {
  if (
    typeof valor !== "object" ||
    valor === null
  ) {
    return false;
  }

  const item =
    valor as Record<string, unknown>;

  return (
    typeof item.transacao_item_id === "number" &&

    Number.isSafeInteger(
      item.transacao_item_id
    ) &&

    item.transacao_item_id > 0 &&

    typeof item.transacao_item_destino === "string" &&

    typeof item.transacao_item_data_saida === "string" &&

    Number.isFinite(
      Date.parse(item.transacao_item_data_saida)
    ) &&

    (
      item.transacao_item_status === null ||

      item.transacao_item_status === 0 ||

      item.transacao_item_status === 1
    ) &&

    typeof item.transacao_id === "number" &&

    Number.isSafeInteger(item.transacao_id) &&

    item.transacao_id > 0 &&

    typeof item.bolsa_id === "number" &&

    Number.isSafeInteger(item.bolsa_id) &&

    item.bolsa_id > 0 &&

    typeof item.estoque_id === "number" &&

    Number.isSafeInteger(item.estoque_id) &&

    item.estoque_id > 0
  );
}

// ======================================================
// VALIDAR RESPOSTA DO REGISTRO DE SAÍDA
// ======================================================

function respostaSaidaValida(
  valor: unknown
): valor is RespostaSaidaEstoqueApi {
  if (
    typeof valor !== "object" ||
    valor === null
  ) {
    return false;
  }

  const resposta =
    valor as Record<string, unknown>;

  return (
    typeof resposta.mensagem === "string" &&

    registroEstoqueValido(
      resposta.estoque
    ) &&

    itemTransacaoValido(
      resposta.transacao_item
    )
  );
}

// ======================================================
// VALIDAR RESPOSTA DA EXCLUSÃO
// ======================================================

function respostaExclusaoValida(
  valor: unknown
): valor is RespostaExclusaoEstoqueApi {
  if (
    typeof valor !== "object" ||
    valor === null
  ) {
    return false;
  }

  const resposta =
    valor as Record<string, unknown>;

  return (
    typeof resposta.mensagem === "string" &&

    registroEstoqueValido(
      resposta.estoque
    )
  );
}

// ======================================================
// TRATAMENTO DE RESPOSTA INCONSISTENTE APÓS ESCRITA
//
// A operação pode ter sido persistida no banco,
// mesmo quando a resposta apresenta inconsistências.
//
// Não repetir automaticamente a operação.
// Consultar o estoque antes de tentar novamente.
// ======================================================

function erroRespostaEscrita(
  operacao: string
): ErroDeApi {
  return new ErroDeApi(
    502,
    `A API retornou uma resposta inconsistente após ${operacao}. Consulte o estoque antes de repetir a operação.`
  );
}

// ======================================================
// MS2 - ESTOQUE
// 1. CONSULTAR TODOS OS REGISTROS
//
// Método: GET
// Endpoint: /estoque
//
// Uma lista vazia é uma resposta válida.
// ======================================================

export async function consultarEstoqueApi():
  Promise<EstoqueApi[]> {

  const resposta = await requisicao<unknown>(
    "/estoque"
  );

  if (
    !Array.isArray(resposta) ||

    !resposta.every(
      registroEstoqueValido
    )
  ) {
    throw new ErroDeApi(
      502,
      "A API retornou dados de estoque em formato inválido."
    );
  }

  return resposta;
}

// ======================================================
// MS2 - ESTOQUE
// 2. CONSULTAR REGISTRO PELO ID
//
// Método: GET
// Endpoint: /estoque/:id
//
// Utiliza estoque_id, e não bolsa_id.
// ======================================================

export async function buscarEstoquePorIdApi(
  id: number
): Promise<EstoqueApi> {
  validarIdEstoque(id);

  const resposta = await requisicao<unknown>(
    `/estoque/${id}`
  );

  if (
    !registroEstoqueValido(resposta) ||

    resposta.estoque_id !== id
  ) {
    throw new ErroDeApi(
      502,
      "A API retornou um registro de estoque inválido."
    );
  }

  return resposta;
}

// ======================================================
// MS2 - ESTOQUE
// 3. CONSULTAR HISTÓRICO
//
// Método: GET
// Endpoint: /estoque/:id/historico
// ======================================================

export async function consultarHistoricoEstoqueApi(
  id: number
): Promise<HistoricoEstoqueApi> {
  validarIdEstoque(id);

  return requisicao<HistoricoEstoqueApi>(
    `/estoque/${id}/historico`
  );
}

// ======================================================
// MS2 - ESTOQUE
// 4. REGISTRAR ENTRADA NO ESTOQUE
//
// Método: POST
// Endpoint: /estoque/entrada
//
// Corpo da requisição:
//
// {
//   "bolsa_id": 120
// }
//
// O back-end é responsável por:
//
// - Gerar o estoque_id;
// - Registrar a data de entrada;
// - Definir o status inicial;
// - Verificar duplicidade da bolsa;
// - Persistir o registro no banco.
// ======================================================

export async function registrarEntradaEstoqueApi(
  dados: DadosEntradaEstoqueApi
): Promise<EstoqueApi> {
  validarModoReal();

  validarIdBolsa(
    dados.bolsa_id
  );

  const resposta = await requisicao<unknown>(
    "/estoque/entrada",
    {
      metodo: "POST",

      corpo: {
        bolsa_id: dados.bolsa_id,
      },
    }
  );

  if (
    !registroEstoqueValido(resposta) ||

    resposta.bolsa_id !== dados.bolsa_id
  ) {
    throw erroRespostaEscrita(
      "o registro de entrada"
    );
  }

  return resposta;
}

// ======================================================
// MS2 - ESTOQUE
// 5. REGISTRAR SAÍDA DO ESTOQUE
//
// Método: POST
// Endpoint: /estoque/saida
//
// Corpo da requisição:
//
// {
//   "estoque_id": 15,
//   "transacao_id": 25,
//   "destino": "Descarte"
// }
//
// O back-end é responsável por:
//
// - Verificar a existência da transação;
// - Verificar a disponibilidade da bolsa;
// - Registrar a data de saída;
// - Atualizar o status do estoque;
// - Criar o item da transação.
//
// Não representa uma simples exclusão do estoque.
// ======================================================

export async function registrarSaidaEstoqueApi(
  dados: DadosSaidaEstoqueApi
): Promise<RespostaSaidaEstoqueApi> {
  validarModoReal();

  validarIdEstoque(
    dados.estoque_id
  );

  validarIdTransacao(
    dados.transacao_id
  );

  const destino = validarDestino(
    dados.destino
  );

  const resposta = await requisicao<unknown>(
    "/estoque/saida",
    {
      metodo: "POST",

      corpo: {
        estoque_id: dados.estoque_id,

        transacao_id: dados.transacao_id,

        destino,
      },
    }
  );

  if (
    !respostaSaidaValida(resposta) ||

    resposta.estoque.estoque_id !==
      dados.estoque_id ||

    resposta.transacao_item.estoque_id !==
      dados.estoque_id ||

    resposta.transacao_item.transacao_id !==
      dados.transacao_id ||

    resposta.transacao_item.bolsa_id !==
      resposta.estoque.bolsa_id ||

    resposta.estoque.estoque_data_saida === null ||

    resposta.estoque.estoque_status !==
      STATUS_ESTOQUE.INDISPONIVEL
  ) {
    throw erroRespostaEscrita(
      "o registro de saída"
    );
  }

  return resposta;
}

// ======================================================
// MS2 - ESTOQUE
// 6. ATUALIZAR STATUS DO ESTOQUE
//
// Método: PUT
// Endpoint: /estoque/:id/status
//
// Corpo da requisição:
//
// {
//   "estoque_status": 0
// }
//
// Status:
//
// 0 - Indisponível
// 1 - Disponível
//
// O back-end impede a reativação de registros
// que já possuem data de saída.
// ======================================================

export async function atualizarStatusEstoqueApi(
  id: number,
  dados: DadosAtualizacaoStatusEstoqueApi
): Promise<EstoqueApi> {
  validarModoReal();

  validarIdEstoque(id);

  validarStatusEstoque(
    dados.estoque_status
  );

  const resposta = await requisicao<unknown>(
    `/estoque/${id}/status`,
    {
      metodo: "PUT",

      corpo: {
        estoque_status:
          dados.estoque_status,
      },
    }
  );

  if (
    !registroEstoqueValido(resposta) ||

    resposta.estoque_id !== id ||

    resposta.estoque_status !==
      dados.estoque_status
  ) {
    throw erroRespostaEscrita(
      "a atualização do status"
    );
  }

  return resposta;
}

// ======================================================
// MS2 - ESTOQUE
// 7. EXCLUIR REGISTRO DO ESTOQUE
//
// Método: DELETE
// Endpoint: /estoque/:id
//
// Regras do back-end:
//
// - Exige perfil administrador;
// - Não permite excluir registro com histórico;
// - Exige um estoque_id válido.
//
// A tela deverá solicitar confirmação antes
// de executar esta função.
//
// O back-end permanece responsável por
// validar todas as permissões.
// ======================================================

export async function excluirEstoqueApi(
  id: number
): Promise<RespostaExclusaoEstoqueApi> {
  validarModoReal();

  validarIdEstoque(id);

  const resposta = await requisicao<unknown>(
    `/estoque/${id}`,
    {
      metodo: "DELETE",
    }
  );

  if (
    !respostaExclusaoValida(resposta) ||

    resposta.estoque.estoque_id !== id
  ) {
    throw erroRespostaEscrita(
      "a exclusão do registro"
    );
  }

  return resposta;
}

// ======================================================
// IDENTIFICAR REGISTROS PRESENTES NO ESTOQUE
//
// Exclui registros que já tiveram saída registrada.
// ======================================================

export function filtrarEstoqueAtualApi(
  registros: readonly EstoqueApi[]
): EstoqueApi[] {
  return registros.filter(
    (registro) =>
      registro.estoque_data_saida === null
  );
}

// ======================================================
// IDENTIFICAR REGISTROS DISPONÍVEIS
//
// Considera somente registros presentes no estoque
// e com status igual a 1.
//
// Não representa uma validação clínica da bolsa.
// ======================================================

export function filtrarEstoqueDisponivelApi(
  registros: readonly EstoqueApi[]
): EstoqueApi[] {
  return registros.filter(
    (registro) =>

      registro.estoque_data_saida === null &&

      registro.estoque_status ===
        STATUS_ESTOQUE.DISPONIVEL
  );
}

// ======================================================
// CALCULAR RESUMO DO ESTOQUE REAL
//
// Utiliza exclusivamente os dados retornados pela API.
// ======================================================

export interface ResumoEstoqueApi {
  totalRegistros: number;

  totalEstoqueAtual: number;

  disponiveis: number;

  indisponiveis: number;

  saidasRegistradas: number;
}

export function calcularResumoEstoqueApi(
  registros: readonly EstoqueApi[]
): ResumoEstoqueApi {

  const estoqueAtual =
    filtrarEstoqueAtualApi(registros);

  const disponiveis =
    filtrarEstoqueDisponivelApi(registros);

  const indisponiveis =
    estoqueAtual.filter(
      (registro) =>
        registro.estoque_status ===
          STATUS_ESTOQUE.INDISPONIVEL
    );

  const saidasRegistradas =
    registros.filter(
      (registro) =>
        registro.estoque_data_saida !== null
    );

  return {
    totalRegistros:
      registros.length,

    totalEstoqueAtual:
      estoqueAtual.length,

    disponiveis:
      disponiveis.length,

    indisponiveis:
      indisponiveis.length,

    saidasRegistradas:
      saidasRegistradas.length,
  };
}

// ======================================================
// FIM - SERVIÇO DE API DO MS2 ESTOQUE
// ======================================================
