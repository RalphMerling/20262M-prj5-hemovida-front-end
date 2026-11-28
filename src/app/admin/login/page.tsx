"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import { paginaInicial } from "@/auth/sessao";
import { InputField } from "@/components/form/InputField";
import { AuthSplit } from "@/components/layout/AuthSplit";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { mensagemDoErro } from "@/services/api";
import { entrarComoEquipe } from "@/services/authService";

const emailValido = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginAdmin() {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erros, setErros] = useState<{ email?: string; senha?: string }>({});
  const [erroGeral, setErroGeral] = useState("");
  const [enviando, setEnviando] = useState(false);
  const router = useRouter();

  async function entrar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault(); // impede a página de recarregar

    const novosErros: { email?: string; senha?: string } = {};
    if (!email.trim()) novosErros.email = "Informe o e-mail.";
    else if (!emailValido.test(email)) novosErros.email = "Informe um e-mail válido.";
    if (!senha) novosErros.senha = "Informe a senha.";
    setErros(novosErros);

    setErroGeral("");
    if (Object.keys(novosErros).length > 0) return;

    setEnviando(true);
    try {
      const sessao = await entrarComoEquipe(email, senha);
      router.replace(paginaInicial(sessao.perfil));
    } catch (erro) {
      setErroGeral(mensagemDoErro(erro));
      setEnviando(false);
    }
  }

  return (
    <AuthSplit
      titulo="Bem-vindo admin"
      texto="Painel interno do hemocentro. Recepção, triagem e coleta em um só lugar."
    >
      <form onSubmit={entrar} className="flex flex-col gap-5" noValidate>
        <InputField
          label="E-mail"
          tema="admin"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          erro={erros.email}
        />
        <InputField
          label="Senha"
          tema="admin"
          type="password"
          autoComplete="current-password"
          value={senha}
          onChange={(e) => setSenha(e.target.value)}
          erro={erros.senha}
        />

        {erroGeral && <Alert tipo="erro">{erroGeral}</Alert>}

        <div className="flex justify-center pt-4">
          <Button variante="secundario" type="submit" className="w-64" disabled={enviando}>
            {enviando ? "Entrando..." : "Entrar"}
          </Button>
        </div>
      </form>
    </AuthSplit>
  );
}