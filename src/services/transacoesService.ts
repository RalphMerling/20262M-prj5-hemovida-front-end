// ======================================================
// HEMOVIDA - MS2 ESTOQUE
// Serviço de comunicação com a API de transações
//
// Utiliza o serviço compartilhado api.ts.
//
// Comunicação:
// Front-end -> API Gateway -> MS2 Estoque -> Banco
//
// Operações implementadas:
//
// GET    - Consultar transações
// GET    - Consultar transação pelo ID
// GET    - Consultar itens da transação
// POST   - Criar transação
// PUT    - Cancelar transação
// POST   - Adicionar item à transação
// DELETE - Remover item da transação
// ======================================================

import {
  requisicao,
  ErroDeApi,
  USAR_MOCK,
} from "@/services/api";

// ======================================================
// MS2 - ESTOQUE
// Reutilização dos contratos da API
// ======================================================

import {
  STATUS_ESTOQUE,
  type TransacaoApi,
  type TransacaoItemApi,
  type RespostaSaidaEstoqueApi,
} from "@/services/estoqueService";

// ======================================================
// STATUS DEFINIDOS PELO BACK-END
//
// 1 = Transação ativa
// 0 = Transação inativa
//
// Uma transação cancelada possui:
// transacao_tipo = "CANCELADA"
// transacao_status = 0
//
// Uma transação ativa não representa,
// necessariamente, uma entrega concluída.
// ======================================================

export const STATUS_TRANSACAO = {
  INATIVA: 0,
  ATIVA: 1,
} as const;

// ======================================================
// STATUS DOS ITENS DA TRANSAÇÃO
// ======================================================

export const STATUS_ITEM_TRANSACAO = {
  REMOVIDO: 0,
  ATIVO: 1,
} as const;

// ======================================================
// MS2 - ESTOQUE
// DTO PARA CRIAÇÃO DE TRANSAÇÃO
//
// POST /transacoes
//
// O identificador da transação é obrigatório.
//
// Os campos tipo e solicitação são opcionais,
// conforme o contrato do back-end.
// ======================================================

export interface DadosCriacaoTransacaoApi {
  transacao_id: number;
  transacao_tipo?: string;
  solicitacao_id?: number;
}

// ======================================================
// MS2 - ESTOQUE
// DTO PARA ADICIONAR ITEM À TRANSAÇÃO
//
// POST /transacoes/:id/itens
// ======================================================

export interface DadosItemTransacaoApi {
  estoque_id: number;
  destino: string;
}

// ======================================================
// PROTEÇÃO DAS OPERAÇÕES DE ESCRITA
//
// Impede alterações reais quando o sistema
// estiver configurado no modo demonstração.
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
// VALIDAR IDENTIFICADORES
//
// O back-end utiliza identificadores numéricos.
//
// Não utilizar identificadores simulados,
// como TR-064 ou BOL-001.
// ======================================================

function idValido(valor: unknown): valor is number {
  return (
    typeof valor === "number" &&
    Number.isSafeInteger(valor) &&
    valor > 0
  );
}

function validarId(
  id: number,
  campo: string
): void {
  if (!idValido(id)) {
    throw new ErroDeApi(
      400,
      `O ID ${campo} deve ser um número inteiro positivo.`
    );
  }
}

function validarIdTransacao(id: number): void {
  validarId(id, "da transação");
}

function validarIdEstoque(id: number): void {
  validarId(id, "do estoque");
}

function validarIdSolicitacao(id: number): void {
  validarId(id, "da solicitação");
}

function validarIdItem(id: number): void {
  validarId(id, "do item da transação");
}

// ======================================================
// VALIDAR TIPO DA TRANSAÇÃO
//
// O back-end aceita até 45 caracteres.
//
// CANCELADA é um tipo reservado para a
// operação de cancelamento.
// ======================================================

function validarTipoTransacao(
  tipo: string
): string {
  if (typeof tipo !== "string") {
    throw new ErroDeApi(
      400,
      "Informe um tipo de transação válido."
    );
  }

  const tipoNormalizado = tipo.trim();

  if (!tipoNormalizado) {
    throw new ErroDeApi(
      400,
      "O tipo da transação não pode estar vazio."
    );
  }

  if (Array.from(tipoNormalizado).length > 45) {
    throw new ErroDeApi(
      400,
      "O tipo da transação deve possuir no máximo 45 caracteres."
    );
  }

  if (tipoNormalizado.toUpperCase() === "CANCELADA") {
    throw new ErroDeApi(
      400,
      "Não é permitido criar uma transação com o tipo CANCELADA."
    );
  }

  return tipoNormalizado;
}

// ======================================================
// VALIDAR DESTINO DO ITEM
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
// VALIDAR REGISTRO DE TRANSAÇÃO
//
// Estrutura baseada no schema.prisma e no
// transacoes.service.ts do back-end.
// ======================================================

function registroTransacaoValido(
  valor: unknown
): valor is TransacaoApi {
  if (
    typeof valor !== "object" ||
    valor === null
  ) {
    return false;
  }

  const registro =
    valor as Record<string, unknown>;

  return (
    idValido(registro.transacao_id) &&

    (
      registro.transacao_tipo === null ||
      typeof registro.transacao_tipo === "string"
    ) &&

    (
      registro.solicitacao_id === null ||
      idValido(registro.solicitacao_id)
    ) &&

    (
      registro.transacao_status ===
        STATUS_TRANSACAO.ATIVA ||

      registro.transacao_status ===
        STATUS_TRANSACAO.INATIVA
    )
  );
}

// ======================================================
// VALIDAR ITEM DA TRANSAÇÃO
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

  const registro =
    valor as Record<string, unknown>;

  return (
    idValido(registro.transacao_item_id) &&

    idValido(registro.transacao_id) &&

    idValido(registro.bolsa_id) &&

    idValido(registro.estoque_id) &&

    typeof registro.transacao_item_destino === "string" &&

    typeof registro.transacao_item_data_saida === "string" &&

    Number.isFinite(
      Date.parse(
        registro.transacao_item_data_saida
      )
    ) &&

    (
      registro.transacao_item_status === null ||

      registro.transacao_item_status ===
        STATUS_ITEM_TRANSACAO.REMOVIDO ||

      registro.transacao_item_status ===
        STATUS_ITEM_TRANSACAO.ATIVO
    )
  );
}

// ======================================================
// VALIDAR RESPOSTA DA INCLUSÃO DE ITEM
//
// Adicionar um item à transação também registra
// a saída da bolsa do estoque.
//
// A resposta contém:
// - mensagem
// - estoque
// - transacao_item
// ======================================================

function respostaInclusaoItemValida(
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

  if (
    typeof resposta.mensagem !== "string" ||

    !itemTransacaoValido(
      resposta.transacao_item
    ) ||

    typeof resposta.estoque !== "object" ||

    resposta.estoque === null
  ) {
    return false;
  }

  const estoque =
    resposta.estoque as Record<string, unknown>;

  return (
    idValido(estoque.estoque_id) &&

    idValido(estoque.bolsa_id) &&

    typeof estoque.estoque_data_entrada === "string" &&

    Number.isFinite(
      Date.parse(estoque.estoque_data_entrada)
    ) &&

    typeof estoque.estoque_data_saida === "string" &&

    Number.isFinite(
      Date.parse(estoque.estoque_data_saida)
    ) &&

    estoque.estoque_status ===
      STATUS_ESTOQUE.INDISPONIVEL &&

    resposta.transacao_item.transacao_item_status ===
      STATUS_ITEM_TRANSACAO.ATIVO &&

    resposta.transacao_item.estoque_id ===
      estoque.estoque_id &&

    resposta.transacao_item.bolsa_id ===
      estoque.bolsa_id
  );
}

// ======================================================
// RESPOSTA INCONSISTENTE APÓS OPERAÇÃO DE ESCRITA
//
// Uma operação pode ter sido persistida no banco
// mesmo quando a resposta apresenta inconsistências.
//
// Não repetir automaticamente a operação.
// Consultar os registros antes de tentar novamente.
// ======================================================

function erroRespostaEscrita(
  operacao: string
): ErroDeApi {
  return new ErroDeApi(
    502,
    `A API retornou uma resposta inconsistente após ${operacao}. Consulte a transação e o estoque antes de repetir a operação.`
  );
}

// ======================================================
// MS2 - ESTOQUE
// 1. CONSULTAR TODAS AS TRANSAÇÕES
//
// Método: GET
// Endpoint: /transacoes
//
// Uma lista vazia é uma resposta válida.
//
// Não utiliza dados simulados como substituição
// de respostas vazias ou erros da API.
// ======================================================

export async function consultarTransacoesApi():
  Promise<TransacaoApi[]> {

  const resposta = await requisicao<unknown>(
    "/transacoes"
  );

  if (
    !Array.isArray(resposta) ||

    !resposta.every(
      registroTransacaoValido
    )
  ) {
    throw new ErroDeApi(
      502,
      "A API retornou dados de transações em formato inválido."
    );
  }

  return resposta;
}

// ======================================================
// MS2 - ESTOQUE
// 2. CONSULTAR TRANSAÇÃO PELO ID
//
// Método: GET
// Endpoint: /transacoes/:id
// ======================================================

export async function buscarTransacaoPorIdApi(
  id: number
): Promise<TransacaoApi> {
  validarIdTransacao(id);

  const resposta = await requisicao<unknown>(
    `/transacoes/${id}`
  );

  if (
    !registroTransacaoValido(resposta) ||

    resposta.transacao_id !== id
  ) {
    throw new ErroDeApi(
      502,
      "A API retornou uma transação em formato inválido."
    );
  }

  return resposta;
}

// ======================================================
// MS2 - ESTOQUE
// 3. CONSULTAR OS ITENS DA TRANSAÇÃO
//
// Método: GET
// Endpoint: /transacoes/:id/itens
//
// Retorna todos os itens associados, inclusive
// aqueles removidos logicamente.
// ======================================================

export async function consultarItensTransacaoApi(
  id: number
): Promise<TransacaoItemApi[]> {
  validarIdTransacao(id);

  const resposta = await requisicao<unknown>(
    `/transacoes/${id}/itens`
  );

  if (
    !Array.isArray(resposta) ||

    !resposta.every(
      (item) =>
        itemTransacaoValido(item) &&
        item.transacao_id === id
    )
  ) {
    throw new ErroDeApi(
      502,
      "A API retornou itens da transação em formato inválido."
    );
  }

  return resposta as TransacaoItemApi[];
}

// ======================================================
// MS2 - ESTOQUE
// 4. CRIAR TRANSAÇÃO
//
// Método: POST
// Endpoint: /transacoes
//
// Corpo da requisição:
//
// {
//   "transacao_id": 25,
//   "transacao_tipo": "Saída por descarte"
// }
//
// O campo solicitacao_id é opcional.
//
// A criação da transação não registra
// automaticamente a saída de uma bolsa.
//
// O ID deve ser informado explicitamente.
// Não utilizamos max + 1 para gerar IDs,
// evitando problemas de concorrência.
// ======================================================

export async function criarTransacaoApi(
  dados: DadosCriacaoTransacaoApi
): Promise<TransacaoApi> {
  validarModoReal();

  validarIdTransacao(
    dados.transacao_id
  );

  const corpo: DadosCriacaoTransacaoApi = {
    transacao_id: dados.transacao_id,
  };

  if (dados.transacao_tipo !== undefined) {
    corpo.transacao_tipo =
      validarTipoTransacao(
        dados.transacao_tipo
      );
  }

  if (dados.solicitacao_id !== undefined) {
    validarIdSolicitacao(
      dados.solicitacao_id
    );

    corpo.solicitacao_id =
      dados.solicitacao_id;
  }

  const resposta = await requisicao<unknown>(
    "/transacoes",
    {
      metodo: "POST",
      corpo,
    }
  );

  if (
    !registroTransacaoValido(resposta) ||

    resposta.transacao_id !==
      dados.transacao_id ||

    resposta.transacao_status !==
      STATUS_TRANSACAO.ATIVA ||

    resposta.transacao_tipo !==
      (corpo.transacao_tipo ?? null) ||

    resposta.solicitacao_id !==
      (corpo.solicitacao_id ?? null)
  ) {
    throw erroRespostaEscrita(
      "a criação da transação"
    );
  }

  return resposta;
}

// ======================================================
// MS2 - ESTOQUE
// 5. CANCELAR TRANSAÇÃO
//
// Método: PUT
// Endpoint: /transacoes/:id/cancelar
//
// Não necessita de corpo na requisição.
//
// O back-end altera:
// - transacao_tipo para CANCELADA
// - transacao_status para 0
//
// Não permite cancelar transações que
// possuem itens associados.
//
// A validação definitiva é realizada
// pelo back-end.
// ======================================================

export async function cancelarTransacaoApi(
  id: number
): Promise<TransacaoApi> {
  validarModoReal();

  validarIdTransacao(id);

  const resposta = await requisicao<unknown>(
    `/transacoes/${id}/cancelar`,
    {
      metodo: "PUT",
    }
  );

  if (
    !registroTransacaoValido(resposta) ||

    resposta.transacao_id !== id ||

    resposta.transacao_tipo !== "CANCELADA" ||

    resposta.transacao_status !==
      STATUS_TRANSACAO.INATIVA
  ) {
    throw erroRespostaEscrita(
      "o cancelamento da transação"
    );
  }

  return resposta;
}

// ======================================================
// MS2 - ESTOQUE
// 6. ADICIONAR ITEM À TRANSAÇÃO
//
// Método: POST
// Endpoint: /transacoes/:id/itens
//
// Corpo da requisição:
//
// {
//   "estoque_id": 15,
//   "destino": "Descarte"
// }
//
// ATENÇÃO:
//
// Esta operação não representa apenas a inclusão
// temporária de um item.
//
// Ela registra efetivamente a saída da bolsa,
// altera seu status e cria a movimentação.
//
// Não chamar registrarSaidaEstoqueApi() novamente
// para o mesmo item.
// ======================================================

export async function adicionarItemTransacaoApi(
  id: number,
  dados: DadosItemTransacaoApi
): Promise<RespostaSaidaEstoqueApi> {
  validarModoReal();

  validarIdTransacao(id);

  validarIdEstoque(
    dados.estoque_id
  );

  const destino = validarDestino(
    dados.destino
  );

  const resposta = await requisicao<unknown>(
    `/transacoes/${id}/itens`,
    {
      metodo: "POST",

      corpo: {
        estoque_id: dados.estoque_id,
        destino,
      },
    }
  );

  if (
    !respostaInclusaoItemValida(resposta) ||

    resposta.estoque.estoque_id !==
      dados.estoque_id ||

    resposta.transacao_item.transacao_id !== id ||

    resposta.transacao_item.estoque_id !==
      dados.estoque_id ||

    resposta.transacao_item.transacao_item_destino !==
      destino
  ) {
    throw erroRespostaEscrita(
      "a inclusão do item na transação"
    );
  }

  return resposta;
}

// ======================================================
// MS2 - ESTOQUE
// 7. REMOVER ITEM DA TRANSAÇÃO
//
// Método: DELETE
// Endpoint: /transacoes/:id/itens/:itemId
//
// O identificador itemId corresponde ao
// transacao_item_id, e não ao bolsa_id.
//
// ATENÇÃO:
//
// A remoção é lógica.
// O back-end altera o status do item para 0.
//
// Esta operação NÃO devolve automaticamente
// a bolsa ao estoque.
//
// Após o DELETE, consulta novamente os itens
// para confirmar a alteração persistida.
// ======================================================

export async function removerItemTransacaoApi(
  id: number,
  itemId: number
): Promise<TransacaoItemApi> {
  validarModoReal();

  validarIdTransacao(id);

  validarIdItem(itemId);

  await requisicao<unknown>(
    `/transacoes/${id}/itens/${itemId}`,
    {
      metodo: "DELETE",
    }
  );

  let itens: TransacaoItemApi[];

  try {
    itens = await consultarItensTransacaoApi(id);
  } catch {
    throw new ErroDeApi(
      502,
      "A solicitação de remoção foi aceita pela API, mas não foi possível confirmar o estado do item. Atualize a consulta antes de repetir a operação."
    );
  }

  const itemRemovido = itens.find(
    (item) =>
      item.transacao_item_id === itemId
  );

  if (
    !itemRemovido ||

    itemRemovido.transacao_item_status !==
      STATUS_ITEM_TRANSACAO.REMOVIDO
  ) {
    throw erroRespostaEscrita(
      "a remoção do item"
    );
  }

  return itemRemovido;
}

// ======================================================
// IDENTIFICAR TRANSAÇÃO CANCELADA
// ======================================================

export function transacaoCanceladaApi(
  transacao: TransacaoApi
): boolean {
  return (
    transacao.transacao_tipo === "CANCELADA" &&

    transacao.transacao_status ===
      STATUS_TRANSACAO.INATIVA
  );
}

// ======================================================
// IDENTIFICAR TRANSAÇÕES ATIVAS
//
// Uma transação ativa não representa,
// necessariamente, uma transação entregue.
// ======================================================

export function filtrarTransacoesAtivasApi(
  transacoes: readonly TransacaoApi[]
): TransacaoApi[] {
  return transacoes.filter(
    (transacao) =>
      transacao.transacao_status ===
        STATUS_TRANSACAO.ATIVA &&

      transacao.transacao_tipo !== "CANCELADA"
  );
}

// ======================================================
// IDENTIFICAR TRANSAÇÕES CANCELADAS
// ======================================================

export function filtrarTransacoesCanceladasApi(
  transacoes: readonly TransacaoApi[]
): TransacaoApi[] {
  return transacoes.filter(
    transacaoCanceladaApi
  );
}

// ======================================================
// IDENTIFICAR ITENS ATIVOS
//
// Itens com status nulo não são considerados
// ativos até que sua situação seja esclarecida.
// ======================================================

export function filtrarItensAtivosApi(
  itens: readonly TransacaoItemApi[]
): TransacaoItemApi[] {
  return itens.filter(
    (item) =>
      item.transacao_item_status ===
        STATUS_ITEM_TRANSACAO.ATIVO
  );
}

// ======================================================
// IDENTIFICAR ITENS REMOVIDOS LOGICAMENTE
// ======================================================

export function filtrarItensRemovidosApi(
  itens: readonly TransacaoItemApi[]
): TransacaoItemApi[] {
  return itens.filter(
    (item) =>
      item.transacao_item_status ===
        STATUS_ITEM_TRANSACAO.REMOVIDO
  );
}

// ======================================================
// RESUMO DAS TRANSAÇÕES REAIS
//
// Utiliza somente os campos disponíveis na API.
//
// O modelo Transacao não possui:
// - Data de criação
// - Identificação do doador
// - Responsável
// - Observações
// ======================================================

export interface ResumoTransacoesApi {
  total: number;
  ativas: number;
  canceladas: number;
  outras: number;
}

// ======================================================
// CALCULAR RESUMO DAS TRANSAÇÕES
// ======================================================

export function calcularResumoTransacoesApi(
  transacoes: readonly TransacaoApi[]
): ResumoTransacoesApi {

  const ativas =
    filtrarTransacoesAtivasApi(
      transacoes
    );

  const canceladas =
    filtrarTransacoesCanceladasApi(
      transacoes
    );

  return {
    total:
      transacoes.length,

    ativas:
      ativas.length,

    canceladas:
      canceladas.length,

    outras:
      transacoes.length -
      ativas.length -
      canceladas.length,
  };
}

// ======================================================
// AGRUPAR TRANSAÇÕES POR TIPO
//
// Preserva os tipos registrados no back-end.
//
// Não presume uma lista de tipos que ainda não
// foi formalmente definida no contrato da API.
// ======================================================

export interface TransacoesPorTipoApi {
  tipo: string;
  quantidade: number;
}

export function agruparTransacoesPorTipoApi(
  transacoes: readonly TransacaoApi[]
): TransacoesPorTipoApi[] {

  const grupos =
    new Map<string, number>();

  for (const transacao of transacoes) {
    const tipo =
      transacao.transacao_tipo?.trim() ||
      "Não informado";

    grupos.set(
      tipo,
      (grupos.get(tipo) ?? 0) + 1
    );
  }

  return Array.from(
    grupos.entries()
  ).map(
    ([tipo, quantidade]) => ({
      tipo,
      quantidade,
    })
  );
}

// ======================================================
// FIM - SERVIÇO DE API DE TRANSAÇÕES DO MS2
// ======================================================
