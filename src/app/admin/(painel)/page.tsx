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
import { useSessao } from "@/auth/GuardaDeRota";
import { primeiroNomeDoEmail } from "@/lib/formatadores";

const coresDasFatias = [
  "var(--color-vermelho-2)",
  "var(--color-vermelho-1)",
  "color-mix(in srgb, var(--color-vermelho-1) 30%, white)",
];

export default function InicioAdmin() {
  const { fila, aguardandoColeta, concluidas, resumo, carregando, erro, recarregar } = useFilaDoPainel();
  const sessao = useSessao();

  // Se o resumo não chegou (ainda carregando ou deu erro), os cartões mostram "–".
  const fatias = (resumo?.doacoesDaSemana.porTipo ?? []).map((tipo, i) => ({ ...tipo, cor: coresDasFatias[i] }));
  const semDoacoesNaSemana = resumo !== null && resumo.doacoesDaSemana.total === 0;

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
      <div className="md:col-span-3">
        <BannerSaudacao nome={primeiroNomeDoEmail(sessao.nome)} />
      </div>

      <CartaoNumero rotulo="Atendimentos de hoje" valor={resumo?.atendimentosHoje ?? "–"} icone={<ClipboardPlus size={18} />} />
      <CartaoNumero rotulo="Aguardando triagem" valor={fila.length} icone={<Hourglass size={18} />} />
      <CartaoNumero rotulo="Coletas concluídas hoje" valor={resumo?.coletasConcluidasHoje ?? "–"} icone={<Stethoscope size={18} />} />
      <Card titulo="Doações da semana" className="flex flex-col md:col-span-3 xl:col-span-1">
        <div className="flex flex-1 items-center justify-center">
          {resumo === null ? (
            <p className="text-center text-preto/60">Não foi possível carregar o resumo da semana.</p>
          ) : semDoacoesNaSemana ? (
            <p className="text-center text-preto/60">Nenhuma doação concluída nos últimos 7 dias.</p>
          ) : (
            <Rosquinha fatias={fatias} />
          )}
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