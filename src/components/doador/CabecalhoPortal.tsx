"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, LogOut, User } from "lucide-react";
import { encerrarSessao } from "@/auth/sessao";
import { Logo } from "@/components/layout/Logo";
import { ListaAvisos } from "@/components/doador/ListaAvisos";
import type { Aviso } from "@/models/portal";

interface CabecalhoPortalProps {
  avisos: Aviso[];
  naoLidas: number; // vem do back: conta todos os avisos não lidos, não só os que aparecem na lista
  aoLerAviso: (avisoId: number) => void;
}

export function CabecalhoPortal({ avisos, naoLidas, aoLerAviso }: CabecalhoPortalProps) {
  const [avisosAbertos, setAvisosAbertos] = useState(false);
  const areaDoSino = useRef<HTMLDivElement>(null);
  const router = useRouter();

  // Sair: apaga a sessão e volta para o login.
  function sair() {
    encerrarSessao();
    router.replace("/doador/login");
  }

  useEffect(() => {
    if (!avisosAbertos) return;

    const aoClicarFora = (evento: MouseEvent) => {
      if (areaDoSino.current && !areaDoSino.current.contains(evento.target as Node)) {
        setAvisosAbertos(false);
      }
    };
    const aoApertarTecla = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") setAvisosAbertos(false);
    };

    document.addEventListener("mousedown", aoClicarFora);
    document.addEventListener("keydown", aoApertarTecla);
    return () => {
      document.removeEventListener("mousedown", aoClicarFora);
      document.removeEventListener("keydown", aoApertarTecla);
    };
  }, [avisosAbertos]);

  return (
    <header className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-4 sm:px-8 sm:py-5">
      <Logo className="text-2xl sm:text-3xl" />

      <div className="flex items-center gap-2 sm:gap-3">
        <Link
          href="/doador/perfil"
          aria-label="Meu perfil"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-preto text-branco"
        >
          <User size={18} />
        </Link>

        <div ref={areaDoSino} className="relative">
          <button
            type="button"
            aria-label={`Avisos, ${naoLidas} não lidos`}
            aria-haspopup="true"
            aria-expanded={avisosAbertos}
            onClick={() => setAvisosAbertos((aberto) => !aberto)}
            className="relative flex h-10 w-10 items-center justify-center rounded-full bg-preto text-branco"
          >
            <Bell size={18} />
            {naoLidas > 0 && (
              <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-vermelho-1 px-1 text-[11px] font-semibold">
                {naoLidas}
              </span>
            )}
          </button>

          {avisosAbertos && (
            <div className="absolute right-0 top-12 z-30 w-96 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-preto/10 bg-card shadow-lg">
              <h2 className="border-b border-preto/10 px-4 py-3 text-base">Avisos</h2>
              <div className="max-h-96 overflow-y-auto">
                <ListaAvisos avisos={avisos} aoLerAviso={aoLerAviso} />
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={sair}
          className="ml-1 flex cursor-pointer items-center gap-1.5 text-sm font-semibold text-vermelho-1 sm:ml-2"
        >
          Sair
          <LogOut size={16} aria-hidden />
        </button>
      </div>
    </header>
  );
}