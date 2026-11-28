// Login de verdade, falando com o MS4 (pelo gateway).
//   POST /auth/login/admin  { email, senha }            -> equipe (admin, recepção, enfermagem...)
//   POST /auth/login/doador { cpf, dataNascimento }     -> doador (data no formato AAAA-MM-DD)
// As duas respostas são { access_token, token_type, expires_in (segundos), role }.

import type { Perfil } from "@/models/perfil";
import { CARGO_POR_PERFIL, ehPerfil, lerConteudoDoToken, salvarSessao } from "@/auth/sessao";
import type { Sessao } from "@/auth/sessao";
import { ErroDeApi, USAR_MOCK, esperar, requisicao } from "@/services/api";

interface RespostaDoLogin {
  access_token: string;
  token_type: string;
  expires_in: number;
  role: string;
}

function montarSessao(resposta: RespostaDoLogin, nome: string): Sessao {
  const conteudo = lerConteudoDoToken(resposta.access_token);
  const perfil = ehPerfil(resposta.role) ? resposta.role : conteudo?.role;

  if (!ehPerfil(perfil)) {
    throw new ErroDeApi(500, "Não foi possível identificar o seu perfil. Fale com a equipe do hemocentro.");
  }

  const expiraEm = conteudo?.exp ? conteudo.exp * 1000 : Date.now() + (resposta.expires_in ?? 3600) * 1000;
  const sessao: Sessao = { token: resposta.access_token, perfil, nome, expiraEm };
  salvarSessao(sessao);
  return sessao;
}

// Na tela de login, 401 quer dizer "dados errados" (e não "sessão expirou").
function traduzirErroDeLogin(erro: unknown, mensagem401: string): never {
  if (erro instanceof ErroDeApi && erro.status === 401) throw new ErroDeApi(401, mensagem401);
  throw erro;
}

// No modo mock, o perfil depende do e-mail: recepcao@..., enfermagem@..., demanda@..., estoque@...
// Qualquer outro e-mail entra como ADMIN. A senha não é conferida.
function perfilDoMock(email: string): Perfil {
  const texto = email.toLowerCase();
  if (texto.includes("recep")) return "RECEPCAO";
  if (texto.includes("enferm")) return "ENFERMAGEM";
  if (texto.includes("demanda")) return "GESTOR_DEMANDA";
  if (texto.includes("estoque")) return "GESTOR_ESTOQUE";
  return "ADMIN";
}

export async function entrarComoEquipe(email: string, senha: string): Promise<Sessao> {
  if (USAR_MOCK) {
    await esperar(400);
    const perfil = perfilDoMock(email);
    const sessao: Sessao = { token: "token-de-mentira", perfil, nome: email, expiraEm: Date.now() + 60 * 60 * 1000 };
    salvarSessao(sessao);
    return sessao;
  }

  try {
    const resposta = await requisicao<RespostaDoLogin>("/auth/login/admin", {
      metodo: "POST",
      corpo: { email: email.trim(), senha },
      semToken: true,
    });
    return montarSessao(resposta, email.trim().toLowerCase());
  } catch (erro) {
    return traduzirErroDeLogin(erro, "E-mail ou senha incorretos.");
  }
}

export async function entrarComoDoador(cpf: string, dataNascimento: string): Promise<Sessao> {
  if (USAR_MOCK) {
    await esperar(400);
    const sessao: Sessao = {
      token: "token-de-mentira",
      perfil: "DOADOR",
      nome: CARGO_POR_PERFIL.DOADOR,
      expiraEm: Date.now() + 60 * 60 * 1000,
    };
    salvarSessao(sessao);
    return sessao;
  }

  try {
    const resposta = await requisicao<RespostaDoLogin>("/auth/login/doador", {
      metodo: "POST",
      corpo: { cpf, dataNascimento },
      semToken: true,
    });
    return montarSessao(resposta, CARGO_POR_PERFIL.DOADOR);
  } catch (erro) {
    return traduzirErroDeLogin(erro, "CPF ou data de nascimento não conferem. Confira e tente de novo.");
  }
}