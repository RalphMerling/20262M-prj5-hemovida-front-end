"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { TriagemFluxo } from "@/components/triagem/TriagemFluxo";
import { Alert } from "@/components/ui/Alert";
import { ButtonLink } from "@/components/ui/Button";
import { GotaCarregando } from "@/components/ui/GotaCarregando";
import type { PacienteNaFila } from "@/data/mock";
import type { PerguntaTriagem } from "@/models/triagem";
import { mensagemDoErro } from "@/services/api";
import { buscarParaTriagem, buscarPerguntasTriagem } from "@/services/doacoesService";

function Aviso({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="space-y-6">
      <h1 className="text-4xl text-azul-1">{titulo}</h1>
      {children}
      <ButtonLink href="/admin">Ir para a fila</ButtonLink>
    </div>
  );
}

// O endereço chega assim: /admin/triagem?id=1  (o id é o da DOAÇÃO de quem está na fila).
function Triagem() {
  const id = Number(useSearchParams().get("id"));

  const [paciente, setPaciente] = useState<PacienteNaFila | null>(null);
  const [perguntas, setPerguntas] = useState<PerguntaTriagem[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");

  useEffect(() => {
    let cancelado = false; // se a tela fechar antes da resposta, ignora o resultado

    // Sem id (por exemplo ao clicar em "Triagem" no menu), não tem o que buscar.
    const carga: Promise<[PacienteNaFila | null, PerguntaTriagem[]]> =
      id > 0 ? Promise.all([buscarParaTriagem(id), buscarPerguntasTriagem()]) : Promise.resolve([null, []]);

    carga
      .then(([achado, lista]) => {
        if (cancelado) return;
        setPaciente(achado);
        setPerguntas(lista);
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
        <GotaCarregando texto="Carregando triagem..." />
      </div>
    );
  }

  if (erro) {
    return (
      <Aviso titulo="Triagem Clínica">
        <Alert tipo="erro">{erro}</Alert>
      </Aviso>
    );
  }

  if (!paciente) {
    return (
      <Aviso titulo="Triagem Clínica">
        <p className="text-preto/70">
          Nenhum paciente selecionado. Escolha alguém da fila e clique em &quot;Iniciar triagem&quot;. Se a triagem dessa pessoa
          já foi feita, ela aparece na aba &quot;Aguardando coleta&quot; do início.
        </p>
      </Aviso>
    );
  }

  // Sem perguntas cadastradas não dá para aplicar o questionário.
  if (perguntas.length === 0) {
    return (
      <Aviso titulo="Triagem Clínica">
        <Alert tipo="erro">Nenhuma pergunta de triagem cadastrada. Avise a equipe responsável pelo sistema.</Alert>
      </Aviso>
    );
  }

  // O key faz o formulário recomeçar do zero quando muda o paciente.
  return <TriagemFluxo key={paciente.id} paciente={paciente} perguntas={perguntas} />;
}

// O Suspense é obrigatório quando a página lê o "?id=" (useSearchParams).
export default function TriagemPage() {
  return (
    <Suspense fallback={null}>
      <Triagem />
    </Suspense>
  );
}