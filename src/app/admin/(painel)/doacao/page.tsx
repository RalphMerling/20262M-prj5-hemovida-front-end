"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { DoacaoFluxo } from "@/components/doacao/DoacaoFluxo";
import { Alert } from "@/components/ui/Alert";
import { ButtonLink } from "@/components/ui/Button";
import { GotaCarregando } from "@/components/ui/GotaCarregando";
import { mensagemDoErro } from "@/services/api";
import { buscarParaColeta } from "@/services/doacoesService";
import type { PacienteParaColeta } from "@/services/doacoesService";

function Aviso({ children }: { children: ReactNode }) {
  return (
    <div className="space-y-6">
      <h1 className="text-4xl text-azul-1">Registro de Coleta</h1>
      {children}
      <ButtonLink href="/admin">Ir para a fila</ButtonLink>
    </div>
  );
}

// O endereço chega assim: /admin/doacao?id=1  (o id é o da DOAÇÃO de quem passou na triagem).
function Doacao() {
  const id = Number(useSearchParams().get("id"));

  const [paciente, setPaciente] = useState<PacienteParaColeta | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");

  useEffect(() => {
    let cancelado = false; // se a tela fechar antes da resposta, ignora o resultado

    // Sem id (por exemplo ao clicar em "Doação" no menu), não tem o que buscar.
    const busca = id > 0 ? buscarParaColeta(id) : Promise.resolve(null);

    busca
      .then((achado) => {
        if (!cancelado) setPaciente(achado);
      })
      .catch((e: unknown) => {
        if (!cancelado) setErro(mensagemDoErro(e));
      })
      .finally(() => {
        if (!cancelado) setCarregando(false);
      });

    return () => {
      cancelado = true;
    };
  }, [id]);

  if (carregando) {
    return (
      <div className="flex justify-center py-16">
        <GotaCarregando texto="Carregando coleta..." />
      </div>
    );
  }

  if (erro) {
    return (
      <Aviso>
        <Alert tipo="erro">{erro}</Alert>
      </Aviso>
    );
  }

  if (!paciente) {
    return (
      <Aviso>
        <p className="text-preto/70">
          A coleta começa depois da triagem. Se a triagem já foi feita, a pessoa aparece na aba &quot;Aguardando coleta&quot; do
          início, com o botão &quot;Retomar coleta&quot;.
        </p>
      </Aviso>
    );
  }

  // O key faz o formulário recomeçar do zero quando muda o paciente.
  return <DoacaoFluxo key={paciente.id} paciente={paciente} />;
}

// O Suspense é obrigatório quando a página lê o "?id=" (useSearchParams).
export default function DoacaoPage() {
  return (
    <Suspense fallback={null}>
      <Doacao />
    </Suspense>
  );
}