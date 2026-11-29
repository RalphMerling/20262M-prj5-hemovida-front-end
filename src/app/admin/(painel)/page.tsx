"use client";

import { ClipboardPlus, Hourglass, Stethoscope } from "lucide-react";
import { BannerSaudacao } from "@/components/painel/BannerSaudacao";
import { PainelFila } from "@/components/painel/PainelFila";
import { useFilaDoPainel } from "@/components/painel/useFilaDoPainel";
import { Alert } from "@/components/ui/Alert";
import { Card } from "@/components/ui/Card";
import { CartaoNumero } from "@/components/ui/CartaoNumero";
import { GotaCarregando } from "@/components/ui/GotaCarregando";
import { Rosquinha } from "@/components/ui/Rosquinha";
import { doacoesPorTipoMock } from "@/data/mock";

const coresDasFatias = [
  "var(--color-vermelho-2)",
  "var(--color-vermelho-1)",
  "color-mix(in srgb, var(--color-vermelho-1) 30%, white)",
];

export default function InicioAdmin() {
  const { fila, aguardandoColeta, concluidas, carregando, erro, recarregar } = useFilaDoPainel();

  // TODO: "Doadores registrados hoje", "Coletas concluídas hoje" e "Doações da semana" ainda são de mentira.
  // O back ainda não tem rota de indicadores.
  const fatias = doacoesPorTipoMock.map((tipo, i) => ({ ...tipo, cor: coresDasFatias[i] }));

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
      <div className="md:col-span-3">
        <BannerSaudacao nome="Laura" />
      </div>

      <CartaoNumero rotulo="Doadores registrados hoje" valor={64} icone={<ClipboardPlus size={18} />} />
      <CartaoNumero rotulo="Aguardando triagem" valor={fila.length} icone={<Hourglass size={18} />} />
      <CartaoNumero rotulo="Coletas concluídas hoje" valor={35} icone={<Stethoscope size={18} />} />
      <Card titulo="Doações da semana" className="flex flex-col md:col-span-3 xl:col-span-1">
        <div className="flex flex-1 items-center justify-center">
          <Rosquinha fatias={fatias} />
        </div>
      </Card>

      {erro && (
        <div className="md:col-span-3 xl:col-span-2">
          <Alert tipo="erro">{erro}</Alert>
        </div>
      )}

      {carregando ? (
        <Card className="flex min-h-[26rem] items-center justify-center md:col-span-3 xl:col-span-2">
          <GotaCarregando texto="Carregando fila..." />
        </Card>
      ) : (
        <PainelFila
          fila={fila}
          aguardandoColeta={aguardandoColeta}
          concluidas={concluidas}
          aoAtualizar={recarregar}
          className="md:col-span-3 xl:col-span-2"
        />
      )}
    </div>
  );
}