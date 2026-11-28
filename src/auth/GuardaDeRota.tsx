"use client";

import { createContext, useContext, useEffect, useMemo, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { GotaCarregando } from "@/components/ui/GotaCarregando";
import type { Perfil } from "@/models/perfil";
import { EVENTO_SESSAO_ENCERRADA, lerSessao, paginaInicial } from "@/auth/sessao";
import type { Sessao } from "@/auth/sessao";

const SessaoContext = createContext<Sessao | null>(null);

// As telas protegidas usam isso para saber quem está logado.
export function useSessao(): Sessao {
  const sessao = useContext(SessaoContext);
  if (!sessao) throw new Error("useSessao precisa ficar dentro do GuardaDeRota");
  return sessao;
}

// "Estou no navegador?" Durante a geração do site (servidor) é false; no navegador é true.
function useNoNavegador(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}

interface GuardaDeRotaProps {
  // Quais perfis podem ver estas telas.
  perfis: Perfil[];
  // Para onde mandar quem não está logado.
  login: string;
  children: ReactNode;
}

// Envolve um grupo de telas. Sem login, vai para a tela de login.
// Logado com perfil errado, vai para a página inicial do próprio perfil.
export function GuardaDeRota({ perfis, login, children }: GuardaDeRotaProps) {
  const router = useRouter();
  const noNavegador = useNoNavegador();
  // Lê o sessionStorage uma vez (só no navegador). Como é a mesma sessão enquanto o layout existe, não precisa reler.
  const sessao = useMemo(() => (noNavegador ? lerSessao() : null), [noNavegador]);
  const permitido = sessao !== null && perfis.includes(sessao.perfil);

  useEffect(() => {
    if (!noNavegador) return;

    if (!sessao) {
      router.replace(login);
      return;
    }
    if (!permitido) {
      router.replace(paginaInicial(sessao.perfil));
      return;
    }

    // Sair (ou 401 da API): volta para o login.
    const aoEncerrar = () => router.replace(login);
    window.addEventListener(EVENTO_SESSAO_ENCERRADA, aoEncerrar);

    // Token venceu com a tela aberta: volta para o login na hora certa.
    const restante = Math.max(sessao.expiraEm - Date.now(), 0);
    const cronometro = window.setTimeout(aoEncerrar, restante);

    return () => {
      window.removeEventListener(EVENTO_SESSAO_ENCERRADA, aoEncerrar);
      window.clearTimeout(cronometro);
    };
  }, [noNavegador, sessao, permitido, router, login]);

  if (!sessao || !permitido) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-cinza-azulado">
        <GotaCarregando texto="Verificando seu acesso..." />
      </div>
    );
  }

  return <SessaoContext.Provider value={sessao}>{children}</SessaoContext.Provider>;
}