"use client";

import { Droplet } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

// 75 vira "01:15".
function formatarTempo(totalSegundos: number): string {
  const minutos = String(Math.floor(totalSegundos / 60)).padStart(2, "0");
  const segundos = String(totalSegundos % 60).padStart(2, "0");
  return `${minutos}:${segundos}`;
}

interface PassoColetaProps {
  nome: string;
  aoConcluir: () => void;
}

// Passo 4 da triagem (só para quem está apto): a coleta acontece na vida real, enquanto a tela espera.
// O botão só é apertado quando a enfermagem termina de coletar. Aí abre o registro da coleta.
export function PassoColeta({ nome, aoConcluir }: PassoColetaProps) {
  const [segundos, setSegundos] = useState(0);

  // Cronômetro só visual: conta um segundo a cada segundo, enquanto esta tela estiver aberta.
  useEffect(() => {
    const relogio = setInterval(() => setSegundos((atual) => atual + 1), 1000);
    return () => clearInterval(relogio);
  }, []);

  return (
    <Card>
      <div role="status" className="rounded-2xl bg-vermelho-1/5 px-6 py-10 text-center">
        <span className="mx-auto mb-5 flex h-20 w-20 animate-pulse items-center justify-center rounded-full bg-vermelho-1 text-branco ring-8 ring-vermelho-1/15">
          <Droplet size={40} strokeWidth={2.5} aria-hidden />
        </span>
        <h2 className="text-3xl text-preto">Coleta em andamento</h2>
        <p className="mx-auto mt-2 max-w-md text-preto/70">
          Realize a coleta de {nome}. Quando terminar, clique em &quot;Coleta concluída&quot; para registrar o volume.
        </p>
        <p className="mt-6 font-titulo text-5xl font-semibold text-vermelho-2" aria-label="Tempo de coleta">
          {formatarTempo(segundos)}
        </p>
      </div>

      <div className="mt-8 flex justify-end border-t border-preto/10 pt-6">
        <Button onClick={aoConcluir}>Coleta concluída</Button>
      </div>
    </Card>
  );
}