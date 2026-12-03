// Guarda e lê a "sessão" de quem está logado (token + perfil).
//
// Onde fica guardado? No sessionStorage do navegador: some quando a aba é fechada.
// (O site é exportado como arquivos estáticos, então não existe servidor do front
// para criar um cookie seguro. O sessionStorage é o caminho mais simples e seguro
// que dá para fazer só no navegador.)

import type { Perfil } from "@/models/perfil";

export interface Sessao {
  token: string;
  perfil: Perfil;
  // Texto para mostrar na tela: o e-mail da equipe ou "Doador".
  nome: string;
  // Quando o token vence, em milissegundos (comparar com Date.now()).
  expiraEm: number;
}

const CHAVE = "hemovida.sessao";

// Aviso interno: "a sessão acabou" (token vencido, 401 da API ou clique em Sair).
export const EVENTO_SESSAO_ENCERRADA = "hemovida:sessao-encerrada";

const PERFIS: Perfil[] = ["ADMIN", "RECEPCAO", "ENFERMAGEM", "GESTOR_ESTOQUE", "GESTOR_DEMANDA", "DOADOR"];

export const CARGO_POR_PERFIL: Record<Perfil, string> = {
  ADMIN: "Administração",
  RECEPCAO: "Recepção",
  ENFERMAGEM: "Enfermagem",
  GESTOR_ESTOQUE: "Gestão de estoque",
  GESTOR_DEMANDA: "Gestão de demanda",
  DOADOR: "Doador",
};

// Para onde cada perfil vai logo depois de entrar.
export function paginaInicial(perfil: Perfil): string {
  switch (perfil) {
    case "DOADOR":
      return "/doador";
    case "GESTOR_ESTOQUE":
      return "/admin/estoque";
    case "GESTOR_DEMANDA":
      return "/admin/demanda";
    default:
      return "/admin";
  }
}

// O navegador pode bloquear o sessionStorage (aba anônima, por exemplo). Por isso o try/catch.
function armazenamento(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

export function lerSessao(): Sessao | null {
  const guardado = armazenamento();
  if (!guardado) return null;

  try {
    const texto = guardado.getItem(CHAVE);
    if (!texto) return null;

    const dados = JSON.parse(texto) as Partial<Sessao>;
    const valida =
      typeof dados.token === "string" &&
      typeof dados.nome === "string" &&
      typeof dados.expiraEm === "number" &&
      PERFIS.includes(dados.perfil as Perfil);

    if (!valida || Date.now() >= (dados.expiraEm as number)) {
      guardado.removeItem(CHAVE);
      return null;
    }
    return dados as Sessao;
  } catch {
    return null;
  }
}

export function salvarSessao(sessao: Sessao): void {
  try {
    armazenamento()?.setItem(CHAVE, JSON.stringify(sessao));
  } catch {
    // Sem armazenamento, o login não "gruda". Nada mais a fazer aqui.
  }
}

// Sair: apaga a sessão e avisa as telas abertas para voltarem ao login.
export function encerrarSessao(): void {
  try {
    armazenamento()?.removeItem(CHAVE);
  } catch {
    // ignora
  }
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENTO_SESSAO_ENCERRADA));
}

// ---------- Leitura do token (só para mostrar coisas na tela) ----------
// ATENÇÃO: quem confere de verdade se o token é válido é o back-end.
// Aqui só lemos o que está escrito dentro dele.

interface ConteudoDoToken {
  role?: string;
  exp?: number;
}

export function lerConteudoDoToken(token: string): ConteudoDoToken | null {
  try {
    const meio = token.split(".")[1];
    if (!meio) return null;
    const base64 = meio.replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(base64)) as ConteudoDoToken;
  } catch {
    return null;
  }
}

export function ehPerfil(valor: unknown): valor is Perfil {
  return PERFIS.includes(valor as Perfil);
}