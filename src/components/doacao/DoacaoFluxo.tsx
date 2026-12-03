"use client";

import { Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useSyncExternalStore } from "react";
import { useSessao } from "@/auth/GuardaDeRota";
import { CabecalhoPaciente } from "@/components/painel/CabecalhoPaciente";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { CaixaDestaque } from "@/components/ui/CaixaDestaque";
import { Card } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";
import { resumoDoPaciente } from "@/lib/paciente";
import type { ColetaRegistrada } from "@/models/doacao";
import { mensagemDoErro } from "@/services/api";
import { registrarColeta } from "@/services/doacoesService";
import type { PacienteParaColeta } from "@/services/doacoesService";

// Portaria GM/MS 158/2016 (art. 51): o volume padrão é 450 mL, com variação de 10%.
// O back aceita a mesma faixa (405 a 495 mL).
const VOLUME_MINIMO = 405;
const VOLUME_MAXIMO = 495;

const assinar = () => () => {};
const horaAgora = () => new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

function InfoFixa({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div>
      <p className="text-sm text-preto/60">{rotulo}</p>
      <p className="mt-1 rounded-xl bg-preto/5 px-4 py-3 font-semibold">{valor}</p>
    </div>
  );
}

export function DoacaoFluxo({ paciente }: { paciente: PacienteParaColeta }) {
  const router = useRouter();
  const idVolume = useId();
  // O responsável técnico é quem está logado e vai registrar a coleta (o back também guarda quem foi).
  const responsavel = useSessao().nome;

  const [volume, setVolume] = useState("");
  const [tentouFinalizar, setTentouFinalizar] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erroEnvio, setErroEnvio] = useState("");
  // Só existe depois que o back registrou a coleta.
  const [registrada, setRegistrada] = useState<ColetaRegistrada | null>(null);

  const horario = useSyncExternalStore(assinar, horaAgora, () => "--:--");

  // Em modo real o código vem do back. No mock ele não existe, então inventamos um.
  const codigoBolsa = paciente.codigoBolsa ?? `BLS-2026-${String(paciente.id).padStart(4, "0")}`;

  const volumeNumero = Number(volume);
  const volumeValido = volumeNumero >= VOLUME_MINIMO && volumeNumero <= VOLUME_MAXIMO;
  const erroVolume = tentouFinalizar && !volumeValido ? `Informe o volume coletado, de ${VOLUME_MINIMO} a ${VOLUME_MAXIMO} mL.` : undefined;

  // Grava a coleta no back: a doação vira "concluída".
  async function finalizar() {
    if (enviando) return; // evita registrar duas vezes no clique duplo
    if (!volumeValido) {
      setTentouFinalizar(true);
      return;
    }
    setErroEnvio("");
    setEnviando(true);
    try {
      setRegistrada(await registrarColeta(paciente.id, volumeNumero));
    } catch (erro) {
      setErroEnvio(mensagemDoErro(erro));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-4xl text-azul-1">Registro de Coleta</h1>

      <CabecalhoPaciente
        doador={resumoDoPaciente(paciente)}
        destaque={<CaixaDestaque rotulo="Tipo sanguíneo">{paciente.tipoSanguineo || "Não informado"}</CaixaDestaque>}
      />

      <Card>
        <h2 className="text-2xl text-azul-1">Registro da coleta</h2>
        <p className="mb-6 mt-1 text-preto/60">Confira a identificação da amostra e informe o volume coletado.</p>

        <div className="grid gap-10 md:grid-cols-2">
          <section className="space-y-6">
            <h3 className="text-lg text-azul-1">Identificação da amostra</h3>

            <InfoFixa rotulo="Código da bolsa (ID único)" valor={codigoBolsa} />

            <InfoFixa rotulo="Tipo de doação" valor={paciente.tipoDoacao} />
          </section>

          <section className="space-y-6">
            <h3 className="text-lg text-azul-1">Parâmetros da coleta</h3>

            <div>
              <label htmlFor={idVolume} className="mb-2 block font-bold text-azul-1">
                Volume coletado
              </label>
              <div
                className={`flex items-baseline gap-2 border-b-2 pb-1 transition focus-within:border-azul-2 ${
                  erroVolume ? "border-vermelho-1" : "border-preto/15"
                }`}
              >
                <input
                  id={idVolume}
                  inputMode="numeric"
                  placeholder="450"
                  value={volume}
                  onChange={(e) => setVolume(e.target.value.replace(/\D/g, "").slice(0, 4))}
                  aria-invalid={erroVolume ? true : undefined}
                  aria-describedby={erroVolume ? `${idVolume}-erro` : undefined}
                  className="w-full min-w-0 bg-transparent font-titulo text-3xl outline-none placeholder:text-preto/25"
                />
                <span className="shrink-0 text-sm text-preto/60">mL</span>
              </div>
              {erroVolume && (
                <p id={`${idVolume}-erro`} role="alert" className="mt-2 text-sm text-vermelho-1">
                  {erroVolume}
                </p>
              )}
            </div>

            <InfoFixa rotulo="Horário da coleta" valor={horario} />
            <InfoFixa rotulo="Responsável técnico" valor={responsavel} />
          </section>
        </div>

        {erroEnvio && (
          <div className="mt-6">
            <Alert tipo="erro">{erroEnvio}</Alert>
          </div>
        )}

        <div className="mt-8 flex items-center justify-between gap-4 border-t border-preto/10 pt-6">
          <Button variante="voltar" onClick={() => router.push("/admin")} disabled={enviando}>
            Voltar
          </Button>
          <Button onClick={finalizar} disabled={enviando}>
            {enviando ? "Registrando..." : "Finalizar coleta"}
          </Button>
        </div>
      </Card>

      {/* Fechar esta janela (botão, X, Esc ou clique no fundo) leva para o Início, para não registrar duas vezes. */}
      <Modal
        aberto={registrada !== null}
        aoFechar={() => router.push("/admin")}
        titulo="Coleta registrada"
        pequeno
        icone={
          <span className="flex h-20 w-20 items-center justify-center rounded-full bg-green-600 text-branco">
            <Check size={44} strokeWidth={3} />
          </span>
        }
      >
        <p className="mb-6 text-preto/70">
          Bolsa {registrada?.codigoBolsa} registrada com {registrada?.volumeMl} mL ({paciente.tipoDoacao.toLowerCase()}).
        </p>
        <Button onClick={() => router.push("/admin")}>Voltar para o início</Button>
      </Modal>
    </div>
  );
}