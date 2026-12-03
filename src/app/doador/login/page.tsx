"use client";

import Link from "next/link";
import { useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import { paginaInicial } from "@/auth/sessao";
import { InputField } from "@/components/form/InputField";
import { AuthSplit } from "@/components/layout/AuthSplit";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { mensagemDoErro } from "@/services/api";
import { entrarComoDoador } from "@/services/authService";
import { mascararCpf, somenteDigitos } from "@/lib/formatadores";
import { imagem } from "@/lib/imagem";

export default function LoginDoador() {
  const [cpf, setCpf] = useState("");
  const [nascimento, setNascimento] = useState("");
  const [erros, setErros] = useState<{ cpf?: string; nascimento?: string }>({});
  const [erroGeral, setErroGeral] = useState("");
  const [enviando, setEnviando] = useState(false);
  const router = useRouter();

  async function entrar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault(); // impede a página de recarregar

    const novosErros: { cpf?: string; nascimento?: string } = {};
    if (cpf.length !== 11) novosErros.cpf = "O CPF precisa ter 11 números.";
    if (!nascimento) novosErros.nascimento = "Informe a data de nascimento.";
    setErros(novosErros);

    setErroGeral("");
    if (Object.keys(novosErros).length > 0) return;

    setEnviando(true);
    try {
      // O campo de data já entrega AAAA-MM-DD, que é o formato que o back espera.
      const sessao = await entrarComoDoador(cpf, nascimento);
      router.replace(paginaInicial(sessao.perfil));
    } catch (erro) {
      setErroGeral(mensagemDoErro(erro));
      setEnviando(false);
    }
  }

  return (
    <AuthSplit
        titulo="Bem-vindo!"
        texto="Acompanhe seu histórico, veja quando pode doar de novo e confira o impacto de cada doação."
        imagem={imagem("/img/login-doador.jpg")}
    >
      <form onSubmit={entrar} className="flex flex-col gap-5" noValidate>
        <InputField
          label="CPF"
          inputMode="numeric"
          placeholder="000.000.000-00"
          value={mascararCpf(cpf)}
          onChange={(e) => setCpf(somenteDigitos(e.target.value).slice(0, 11))}
          erro={erros.cpf}
        />
        <InputField
          label="Data de nascimento"
          type="date"
          value={nascimento}
          onChange={(e) => setNascimento(e.target.value)}
          erro={erros.nascimento}
        />

        {erroGeral && <Alert tipo="erro">{erroGeral}</Alert>}

        <div className="flex flex-col items-center gap-4 pt-4">
          <Button variante="primario" type="submit" className="w-64" disabled={enviando}>
            {enviando ? "Entrando..." : "Entrar"}
          </Button>
          <p>
            Ainda não tem cadastro?{" "}
            <Link href="/doador/cadastro" className="font-bold underline">
              Clique aqui
            </Link>
          </p>
        </div>
      </form>
    </AuthSplit>
  );
}