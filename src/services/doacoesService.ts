import {
  coletasConcluidasMock,
  doacoesPorTipoMock,
  doadoresMock,
  filaTriagemMock,
  historicoDoadorMock,
  perguntasTriagemMock,
} from "@/data/mock";
import type { ColetaConcluida, ItemHistorico, PacienteNaFila } from "@/data/mock";
import { diaEmBrasilia, formatarCpf } from "@/lib/formatadores";
import { avaliarTriagem, lerNumero } from "@/lib/triagem";
import type { ColetaRegistrada, ResultadoRegistroTriagem, ResumoDoPainel, StatusDoacao, TipoDeDoacao } from "@/models/doacao";
import type { FatorRh, Genero, TipoSanguineo } from "@/models/doador";
import type { DoacaoDoHistorico, ResultadoExame } from "@/models/portal";
import type { PerguntaTriagem, Respostas, SinaisVitais } from "@/models/triagem";
import { USAR_MOCK, esperar, requisicao } from "@/services/api";

// =====================================================================
// O que o back devolve (snake_case). Só este arquivo conhece esse formato:
// o resto do front usa os tipos de src/data/mock.ts (camelCase).
// =====================================================================

interface DoadorApi {
  doador_id: number;
  doador_nome: string;
  doador_cpf: string;
  doador_data_nascimento: string; // AAAA-MM-DD
  doador_genero: Genero;
  doador_tipo_sanguineo: TipoSanguineo | null;
  // As rotas de doação devolvem o nome do enum do banco ("POSITIVO"/"NEGATIVO"). Aceitamos "+"/"-" também, por segurança.
  doador_fator_rh: "POSITIVO" | "NEGATIVO" | "+" | "-" | null;
}

interface DoacaoApi {
  doacao_id: number;
  doacao_codigo_bolsa: string;
  doacao_tipo: TipoDeDoacao;
  doacao_data_hora: string;
  doacao_status: StatusDoacao;
  doador: DoadorApi;
  coleta: { volume_ml: number; data_hora: string } | null;
}

interface ItemHistoricoApi {
  doacao_id: number;
  doacao_codigo_bolsa: string;
  doacao_tipo: TipoDeDoacao;
  doacao_data_hora: string;
  doacao_resultado_exame?: ResultadoExame;
  doacao_status_devolutiva?: number;
  volume_ml: number | null;
}

interface ResumoApi {
  doacoes_abertas_hoje: number;
  aguardando_triagem: number;
  aguardando_coleta: number;
  coletas_concluidas_hoje: number;
  doacoes_da_semana: {
    total: number;
    por_tipo: { tipo: TipoDeDoacao; quantidade: number }[];
  };
}

interface ListaApi<T> {
  data: T[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

// O back limita a 100 itens por página (e o padrão é 10, por isso sempre pedimos 100).
const LIMITE = 100;

// =====================================================================
// Tradução: formato do back -> formato do front
// =====================================================================

// Tipo sanguíneo é opcional no cadastro. Vazio = "não informado" (as telas já tratam isso).
function sangue(doador: DoadorApi): string {
  const fator: FatorRh | null =
    doador.doador_fator_rh === "POSITIVO" || doador.doador_fator_rh === "+"
      ? "+"
      : doador.doador_fator_rh === "NEGATIVO" || doador.doador_fator_rh === "-"
        ? "-"
        : null;
  return doador.doador_tipo_sanguineo && fator ? `${doador.doador_tipo_sanguineo}${fator}` : "";
}

// "2026-09-02T13:08:00.000Z" vira "02/09/2026 10:08" (hora de Brasília).
function dataHoraBR(iso: string): string {
  const data = new Date(iso);
  const dia = data.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const hora = data.toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
  return `${dia} ${hora}`;
}

// Quem está na fila, mais o código da bolsa (que o back já gera quando a doação é aberta).
// O código só aparece na tela de coleta; no modo mock ele não existe e a tela inventa um.
export type PacienteParaColeta = PacienteNaFila & { codigoBolsa?: string };

// ATENÇÃO: aqui o "id" do paciente é o ID DA DOAÇÃO (não o do doador), porque é a doação que muda de estado.
function paraPaciente(doacao: DoacaoApi): PacienteParaColeta {
  return {
    codigoBolsa: doacao.doacao_codigo_bolsa,
    id: doacao.doacao_id,
    nome: doacao.doador.doador_nome,
    cpf: formatarCpf(doacao.doador.doador_cpf),
    tipoDoacao: doacao.doacao_tipo,
    tipoSanguineo: sangue(doacao.doador),
    dataNascimento: doacao.doador.doador_data_nascimento,
    genero: doacao.doador.doador_genero,
  };
}

function paraColeta(doacao: DoacaoApi): ColetaConcluida {
  return {
    id: doacao.doacao_id,
    nome: doacao.doador.doador_nome,
    cpf: formatarCpf(doacao.doador.doador_cpf),
    volumeMl: doacao.coleta?.volume_ml ?? null,
    tipoSanguineo: sangue(doacao.doador),
    tipoDoacao: doacao.doacao_tipo,
    dataHora: dataHoraBR(doacao.coleta?.data_hora ?? doacao.doacao_data_hora),
    codigoBolsa: doacao.doacao_codigo_bolsa,
    status: doacao.doacao_status === "CONCLUIDA" ? "Concluído" : "Cancelado",
  };
}

async function buscarPorStatus(status: StatusDoacao): Promise<DoacaoApi[]> {
  const resposta = await requisicao<ListaApi<DoacaoApi>>(`/doacoes?status=${status}&limit=${LIMITE}`);
  return resposta.data;
}

// =====================================================================
// Dados de mentira (só no modo mock)
// Os 9 primeiros da lista de mentira aguardam triagem e os 3 últimos aguardam coleta.
// =====================================================================

const FILA_MOCK = filaTriagemMock.slice(0, 9);
const AGUARDANDO_COLETA_MOCK = filaTriagemMock.slice(9);

// Quem foi cancelado no X durante o teste. Some da lista até a página ser recarregada.
const canceladosNoMock = new Set<number>();

// =====================================================================
// Fila e painel inicial
// =====================================================================

// Aba "Aguardando triagem".
export async function listarFila(): Promise<PacienteNaFila[]> {
  if (USAR_MOCK) {
    await esperar(300);
    return FILA_MOCK.filter((p) => !canceladosNoMock.has(p.id));
  }
  return (await buscarPorStatus("AGUARDANDO_TRIAGEM")).map(paraPaciente);
}

// Aba "Aguardando coleta": quem já passou na triagem e espera a coleta.
export async function listarAguardandoColeta(): Promise<PacienteNaFila[]> {
  if (USAR_MOCK) {
    await esperar(300);
    return AGUARDANDO_COLETA_MOCK.filter((p) => !canceladosNoMock.has(p.id));
  }
  return (await buscarPorStatus("AGUARDANDO_COLETA")).map(paraPaciente);
}

// Aba "Coletas concluídas": concluídas e canceladas juntas, da mais nova para a mais antiga.
// Mostra até 100 de cada tipo.
export async function listarConcluidas(): Promise<ColetaConcluida[]> {
  if (USAR_MOCK) {
    await esperar(300);
    return coletasConcluidasMock;
  }

  const [concluidas, canceladas] = await Promise.all([buscarPorStatus("CONCLUIDA"), buscarPorStatus("CANCELADA")]);
  const momento = (d: DoacaoApi) => Date.parse(d.coleta?.data_hora ?? d.doacao_data_hora);
  return [...concluidas, ...canceladas].sort((a, b) => momento(b) - momento(a)).map(paraColeta);
}

// Os números do início do painel: atendimentos de hoje, coletas concluídas hoje e doações da semana por tipo.
export async function buscarResumoDoPainel(): Promise<ResumoDoPainel> {
  if (USAR_MOCK) {
    await esperar(300);
    return {
      atendimentosHoje: 64,
      coletasConcluidasHoje: 35,
      doacoesDaSemana: {
        total: doacoesPorTipoMock.reduce((soma, tipo) => soma + tipo.valor, 0),
        porTipo: doacoesPorTipoMock,
      },
    };
  }

  const resumo = await requisicao<ResumoApi>("/doacoes/resumo");
  return {
    atendimentosHoje: resumo.doacoes_abertas_hoje,
    coletasConcluidasHoje: resumo.coletas_concluidas_hoje,
    doacoesDaSemana: {
      total: resumo.doacoes_da_semana.total,
      porTipo: resumo.doacoes_da_semana.por_tipo.map((item) => ({ nome: item.tipo, valor: item.quantidade })),
    },
  };
}

// Telas de triagem e coleta: acha a pessoa pelo ID DA DOAÇÃO (que vem na URL). Devolve null se não achar.
export async function buscarParaTriagem(doacaoId: number): Promise<PacienteNaFila | null> {
  if (USAR_MOCK) {
    await esperar(200);
    return filaTriagemMock.find((p) => p.id === doacaoId) ?? null;
  }
  return (await listarFila()).find((p) => p.id === doacaoId) ?? null;
}

export async function buscarParaColeta(doacaoId: number): Promise<PacienteParaColeta | null> {
  if (USAR_MOCK) {
    await esperar(200);
    return filaTriagemMock.find((p) => p.id === doacaoId) ?? null;
  }
  return (await listarAguardandoColeta()).find((p) => p.id === doacaoId) ?? null;
}

// =====================================================================
// Ações
// =====================================================================

// "Abrir nova doação" da Recepção. O back responde 409 se o doador já tem doação em andamento
// ou se o intervalo mínimo entre doações não foi cumprido (a mensagem já vem pronta).
export async function abrirDoacao(doadorId: number, tipo: TipoDeDoacao): Promise<PacienteNaFila> {
  if (USAR_MOCK) {
    await esperar(400);
    const doador = doadoresMock.find((item) => item.doador.doador_id === doadorId)?.doador;
    return {
      id: Date.now(),
      nome: doador?.doador_nome ?? "Doador",
      cpf: formatarCpf(doador?.doador_cpf ?? ""),
      tipoDoacao: tipo,
      tipoSanguineo: doador?.doador_tipo_sanguineo && doador.doador_fator_rh ? `${doador.doador_tipo_sanguineo}${doador.doador_fator_rh}` : "",
      dataNascimento: doador?.doador_data_nascimento ?? "",
      genero: doador?.doador_genero ?? "Outros",
    };
  }

  const doacao = await requisicao<DoacaoApi>("/doacoes", {
    metodo: "POST",
    corpo: { doador_id: doadorId, doacao_tipo: tipo },
  });
  return paraPaciente(doacao);
}

// O botão X: tira da fila (só vale antes da coleta).
export async function cancelarDoacao(doacaoId: number): Promise<void> {
  if (USAR_MOCK) {
    await esperar(300);
    canceladosNoMock.add(doacaoId);
    return;
  }
  await requisicao<DoacaoApi>(`/doacoes/${doacaoId}/cancelar`, { metodo: "PATCH" });
}

// Perguntas do questionário. No modo real vêm do back, assim os ids nunca ficam fora de sincronia.
export async function buscarPerguntasTriagem(): Promise<PerguntaTriagem[]> {
  if (USAR_MOCK) {
    await esperar(200);
    return perguntasTriagemMock;
  }
  return requisicao<PerguntaTriagem[]>("/triagem/perguntas");
}

interface DadosDaTriagem {
  doacaoId: number;
  sinais: SinaisVitais;
  respostas: Respostas;
  // Os dois abaixo só o modo mock usa (para simular o veredito). O back real decide sozinho.
  genero: Genero;
  perguntas: PerguntaTriagem[];
}

// Salva sinais vitais + questionário de uma vez. NÃO manda o veredito: o back calcula e devolve.
// Apto: a doação vai para "aguardando coleta". Inapto: vai para "cancelada".
export async function registrarTriagem(dados: DadosDaTriagem): Promise<ResultadoRegistroTriagem> {
  if (USAR_MOCK) {
    await esperar(500);
    const resultado = avaliarTriagem(dados.sinais, dados.genero, dados.perguntas, dados.respostas);
    return {
      apto: resultado.apto,
      motivos: resultado.apto ? [] : ["Resultado calculado no modo de teste (dados de mentira)."],
    };
  }

  const resposta = await requisicao<{ triagem: ResultadoRegistroTriagem }>(`/doacoes/${dados.doacaoId}/triagem`, {
    metodo: "POST",
    corpo: {
      peso_kg: lerNumero(dados.sinais.peso) ?? 0,
      pressao_arterial: dados.sinais.pressao,
      hemoglobina: lerNumero(dados.sinais.hemoglobina) ?? 0,
      respostas: Object.entries(dados.respostas).map(([perguntaId, resposta]) => ({
        pergunta_id: Number(perguntaId),
        resposta: resposta === true,
      })),
    },
  });
  return { apto: resposta.triagem.apto, motivos: resposta.triagem.motivos };
}

// "Finalizar coleta": registra o volume e conclui a doação. É aqui que o back vai avisar o estoque (RabbitMQ, depois).
export async function registrarColeta(doacaoId: number, volumeMl: number): Promise<ColetaRegistrada> {
  if (USAR_MOCK) {
    await esperar(500);
    return { codigoBolsa: `BLS-2026-${String(doacaoId).padStart(4, "0")}`, volumeMl };
  }

  const resposta = await requisicao<{ doacao: DoacaoApi; coleta: { volume_ml: number } }>(`/doacoes/${doacaoId}/coleta`, {
    metodo: "POST",
    corpo: { volume_ml: volumeMl },
  });
  return { codigoBolsa: resposta.doacao.doacao_codigo_bolsa, volumeMl: resposta.coleta.volume_ml };
}

// =====================================================================
// Históricos
// =====================================================================

// Histórico de doações de um doador (ficha da recepção). O back devolve só as concluídas.
export async function buscarHistoricoDoDoador(doadorId: number): Promise<ItemHistorico[]> {
  if (USAR_MOCK) {
    await esperar(300);
    return doadoresMock.find((item) => item.doador.doador_id === doadorId)?.historico ?? [];
  }

  const resposta = await requisicao<ListaApi<ItemHistoricoApi>>(`/doadores/${doadorId}/doacoes?limit=${LIMITE}`);
  return resposta.data.map((item) => ({
    data: diaEmBrasilia(item.doacao_data_hora),
    tipo: item.doacao_tipo,
    status: "Concluído" as const,
  }));
}

// Histórico do próprio doador logado (portal do doador).
export async function buscarMeuHistorico(): Promise<DoacaoDoHistorico[]> {
  if (USAR_MOCK) {
    await esperar(300);
    return historicoDoadorMock;
  }

  const resposta = await requisicao<ListaApi<ItemHistoricoApi>>(`/doadores/me/doacoes?limit=${LIMITE}`);
  return resposta.data.map((item) => ({
    id: item.doacao_id,
    tipo: item.doacao_tipo,
    data: diaEmBrasilia(item.doacao_data_hora),
    statusExame: item.doacao_status_devolutiva === 1 ? "Disponível" : "Em análise",
    resultadoExame: item.doacao_resultado_exame ?? "Pendente",
  }));
}