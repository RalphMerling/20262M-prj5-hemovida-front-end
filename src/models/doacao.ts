export const TIPOS_DE_DOACAO = ["Sangue Total", "Aférese", "Autóloga"] as const;

export type TipoDeDoacao = (typeof TIPOS_DE_DOACAO)[number];

// Os estados da doação, com os mesmos nomes que o back devolve.
// Fluxo: AGUARDANDO_TRIAGEM -> AGUARDANDO_COLETA -> CONCLUIDA (ou CANCELADA em qualquer ponto antes da coleta).
export type StatusDoacao = "AGUARDANDO_TRIAGEM" | "AGUARDANDO_COLETA" | "CONCLUIDA" | "CANCELADA";

// O que o back responde depois de registrar a triagem. Quem decide é o back, o front só mostra.
export interface ResultadoRegistroTriagem {
  apto: boolean;
  motivos: string[]; // vazio quando apto
}

// O que o back responde depois de registrar a coleta.
export interface ColetaRegistrada {
  codigoBolsa: string;
  volumeMl: number;
}
// Os números do início do painel (GET /doacoes/resumo), já no formato que as telas usam.
export interface ResumoDoPainel {
  atendimentosHoje: number; // doações abertas hoje (a tabela de doador não guarda data de cadastro)
  coletasConcluidasHoje: number;
  doacoesDaSemana: {
    total: number;
    porTipo: { nome: string; valor: number }[]; // sempre os 3 tipos, mesmo com 0
  };
}