import { avisosMock, historicoDoadorMock } from "@/data/mock";
import { diaEmBrasilia } from "@/lib/formatadores";
import type { Aviso, DoacaoDoHistorico } from "@/models/portal";
import { USAR_MOCK, esperar, requisicao } from "@/services/api";
import { buscarMeuHistorico } from "@/services/doacoesService";
import { buscarMeuCadastro } from "@/services/doadoresService";

export type DadosDoPortal = {
  doador: Awaited<ReturnType<typeof buscarMeuCadastro>>;
  historico: DoacaoDoHistorico[];
  avisos: Aviso[];
  // Quantos avisos ainda não foram lidos (no total, mesmo que a lista mostre só os mais recentes).
  naoLidas: number;
};

// =====================================================================
// O que o back devolve (snake_case). Só este arquivo conhece esse formato.
// =====================================================================

interface AvisoApi {
  notificacao_id: number;
  notificacao_titulo: string;
  notificacao_mensagem: string;
  notificacao_data_envio: string; // "2026-11-30T21:00:00.000Z"
  notificacao_lida: boolean;
}

interface CaixaDeAvisosApi {
  data: AvisoApi[];
  meta: { total: number; nao_lidas: number; page: number; limit: number; totalPages: number };
}

// O back limita a 100 por página (padrão 10). Pedimos 100 para trazer os avisos mais recentes de uma vez.
const LIMITE = 100;

function paraAviso(aviso: AvisoApi): Aviso {
  return {
    id: aviso.notificacao_id,
    titulo: aviso.notificacao_titulo,
    mensagem: aviso.notificacao_mensagem,
    dataEnvio: diaEmBrasilia(aviso.notificacao_data_envio), // as telas mostram só o dia, no horário de Brasília
    lida: aviso.notificacao_lida,
  };
}

// =====================================================================
// Avisos
// =====================================================================

// Os avisos do doador logado, do mais novo para o mais antigo, e quantos ainda não foram lidos.
export async function buscarMeusAvisos(): Promise<{ avisos: Aviso[]; naoLidas: number }> {
  if (USAR_MOCK) {
    await esperar(200);
    return { avisos: avisosMock, naoLidas: avisosMock.filter((aviso) => !aviso.lida).length };
  }

  const resposta = await requisicao<CaixaDeAvisosApi>(`/doadores/me/notificacoes?page=1&limit=${LIMITE}`);
  return { avisos: resposta.data.map(paraAviso), naoLidas: resposta.meta.nao_lidas };
}

// Marca um aviso como lido. Pode ser chamado de novo sem problema.
export async function marcarAvisoComoLido(avisoId: number): Promise<void> {
  if (USAR_MOCK) {
    await esperar(150);
    return;
  }

  await requisicao<AvisoApi>(`/doadores/me/notificacoes/${avisoId}/lida`, { metodo: "PATCH" });
}

// =====================================================================
// Portal
// =====================================================================

// Carrega tudo que o portal do doador precisa de uma vez só.
export async function carregarPortal(): Promise<DadosDoPortal> {
  const doador = await buscarMeuCadastro();

  if (USAR_MOCK) {
    // Para ver a tela do doador novo (sem doações), troque por: historico: []
    return { doador, historico: historicoDoadorMock, avisos: avisosMock, naoLidas: avisosMock.filter((a) => !a.lida).length };
  }

  const [historico, caixa] = await Promise.all([
    buscarMeuHistorico(),
    // Os avisos são secundários: se falharem, o portal abre normalmente com a lista vazia.
    buscarMeusAvisos().catch(() => ({ avisos: [] as Aviso[], naoLidas: 0 })),
  ]);
  return { doador, historico, avisos: caixa.avisos, naoLidas: caixa.naoLidas };
}