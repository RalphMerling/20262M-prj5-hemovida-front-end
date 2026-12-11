"use client";

import { createContext, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { CabecalhoPortal } from "@/components/doador/CabecalhoPortal";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { GotaCarregando } from "@/components/ui/GotaCarregando";
import { mensagemDoErro } from "@/services/api";
import { carregarPortal, marcarAvisoComoLido } from "@/services/portalService";
import type { DadosDoPortal } from "@/services/portalService";

type Estado =
  | { situacao: "carregando" }
  | { situacao: "erro"; mensagem: string }
  | { situacao: "pronto"; dados: DadosDoPortal };

// Além dos dados, as telas recebem a ação de "ler" um aviso (marca como lido no back).
type ValorDoPortal = DadosDoPortal & { lerAviso: (avisoId: number) => void };

const PortalContext = createContext<ValorDoPortal | null>(null);

// As telas do portal usam isso para pegar doador, histórico, avisos e a ação lerAviso.
export function usePortal(): ValorDoPortal {
  const valor = useContext(PortalContext);
  if (!valor) throw new Error("usePortal precisa ficar dentro do PortalProvider");
  return valor;
}

export function PortalProvider({ children }: { children: ReactNode }) {
  const [estado, setEstado] = useState<Estado>({ situacao: "carregando" });
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    let cancelado = false;

    carregarPortal()
      .then((dados) => {
        if (!cancelado) setEstado({ situacao: "pronto", dados });
      })
      .catch((erro) => {
        if (!cancelado) setEstado({ situacao: "erro", mensagem: mensagemDoErro(erro) });
      });

    return () => {
      cancelado = true;
    };
  }, [tentativa]);

  function tentarDeNovo() {
    setEstado({ situacao: "carregando" });
    setTentativa((n) => n + 1);
  }

  // Muda o aviso na tela e ajusta o contador do sininho.
  function atualizarLeitura(avisoId: number, lida: boolean) {
    setEstado((atual) => {
      if (atual.situacao !== "pronto") return atual;
      const avisos = atual.dados.avisos.map((aviso) => (aviso.id === avisoId ? { ...aviso, lida } : aviso));
      const naoLidas = Math.max(0, atual.dados.naoLidas + (lida ? -1 : 1));
      return { situacao: "pronto", dados: { ...atual.dados, avisos, naoLidas } };
    });
  }

  // O doador abriu o aviso: some a bolinha na hora e o back é avisado.
  // Se o back falhar, a bolinha volta (assim a tela nunca mente sobre o que está salvo).
  function lerAviso(avisoId: number) {
    if (estado.situacao !== "pronto") return;
    const aviso = estado.dados.avisos.find((item) => item.id === avisoId);
    if (!aviso || aviso.lida) return;

    atualizarLeitura(avisoId, true);
    marcarAvisoComoLido(avisoId).catch(() => atualizarLeitura(avisoId, false));
  }

  if (estado.situacao === "carregando") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-cinza-azulado">
        <GotaCarregando texto="Carregando seu portal..." />
      </div>
    );
  }

  if (estado.situacao === "erro") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-cinza-azulado px-8">
        <div className="flex w-full max-w-md flex-col items-center gap-4">
          <Alert tipo="erro">{estado.mensagem}</Alert>
          <Button onClick={tentarDeNovo}>Tentar de novo</Button>
        </div>
      </div>
    );
  }

  return (
    <PortalContext.Provider value={{ ...estado.dados, lerAviso }}>
      <div className="min-h-screen bg-cinza-azulado">
        <CabecalhoPortal avisos={estado.dados.avisos} naoLidas={estado.dados.naoLidas} aoLerAviso={lerAviso} />
        <main className="mx-auto max-w-7xl px-4 pb-12 sm:px-8">{children}</main>
      </div>
    </PortalContext.Provider>
  );
}