"use client";

import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CabecalhoPaciente } from "@/components/painel/CabecalhoPaciente";
import { PassoColeta } from "@/components/triagem/PassoColeta";
import { PassoQuestionario } from "@/components/triagem/PassoQuestionario";
import { PassoResultado } from "@/components/triagem/PassoResultado";
import { PassoSinaisVitais } from "@/components/triagem/PassoSinaisVitais";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { CaixaDestaque } from "@/components/ui/CaixaDestaque";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Modal } from "@/components/ui/Modal";
import { Stepper } from "@/components/ui/Stepper";
import type { PacienteNaFila } from "@/data/mock";
import { resumoDoPaciente } from "@/lib/paciente";
import { avaliarTriagem } from "@/lib/triagem";
import type { ResultadoRegistroTriagem } from "@/models/doacao";
import type { PerguntaTriagem, Respostas, SinaisVitais } from "@/models/triagem";
import { mensagemDoErro } from "@/services/api";
import { cancelarDoacao, registrarTriagem } from "@/services/doacoesService";

const NOMES_DOS_PASSOS = ["Sinais Vitais", "Questionário", "Resultado", "Coleta"];

interface TriagemFluxoProps {
  paciente: PacienteNaFila;
  perguntas: PerguntaTriagem[];
}

// Controla a triagem inteira: em qual passo está e o que já foi preenchido.
// Os passos só mostram e devolvem os dados. Quem guarda tudo é este componente,
// por isso dá para voltar de um passo para o outro sem perder nada (até a triagem ser registrada).
//
// Passo 4 (Coleta) só existe para quem está apto: a coleta acontece na vida real e a tela espera.
export function TriagemFluxo({ paciente, perguntas }: TriagemFluxoProps) {
  const router = useRouter();

  const [passo, setPasso] = useState(1);
  const [sinais, setSinais] = useState<SinaisVitais>({ peso: "", pressao: "", hemoglobina: "" });
  const [respostas, setRespostas] = useState<Respostas>({});
  const [cancelando, setCancelando] = useState(false);

  const [enviando, setEnviando] = useState(false);
  const [erroEnvio, setErroEnvio] = useState("");
  // Só aparece quando o back diz que o doador está INAPTO (a doação é cancelada).
  const [inapto, setInapto] = useState<ResultadoRegistroTriagem | null>(null);

  const [cancelandoColeta, setCancelandoColeta] = useState(false);
  const [erroCancelar, setErroCancelar] = useState("");

  const emColeta = passo === 4;

  // Prévia na tela (passo 3): usa as mesmas regras do back, mas quem decide de verdade é o back.
  const resultado = avaliarTriagem(sinais, paciente.genero, perguntas, respostas);

  function responder(perguntaId: number, resposta: boolean) {
    setRespostas((atuais) => ({ ...atuais, [perguntaId]: resposta }));
  }

  // Registra a triagem no back. Apto: a doação vai para "aguardando coleta" e a tela segue para o passo 4.
  // Inapto: a doação é cancelada e abre a janela com os motivos.
  async function registrar() {
    if (enviando) return; // evita registrar duas vezes no clique duplo
    setErroEnvio("");
    setEnviando(true);
    try {
      const resposta = await registrarTriagem({
        doacaoId: paciente.id,
        sinais,
        respostas,
        genero: paciente.genero,
        perguntas,
      });
      if (resposta.apto) setPasso(4);
      else setInapto(resposta);
    } catch (erro) {
      setErroEnvio(mensagemDoErro(erro));
    } finally {
      setEnviando(false);
    }
  }

  // O botão de cima: nos passos 1 a 3 só sai da triagem (a pessoa continua na fila).
  // No passo 4 a triagem já foi registrada, então cancelar de verdade cancela a doação.
  function aoClicarEmCancelar() {
    setErroCancelar("");
    setCancelando(true);
  }

  async function confirmarCancelamento() {
    if (!emColeta) {
      router.push("/admin");
      return;
    }
    if (cancelandoColeta) return;
    setCancelandoColeta(true);
    try {
      await cancelarDoacao(paciente.id);
      router.push("/admin");
    } catch (erro) {
      setCancelando(false);
      setErroCancelar(mensagemDoErro(erro));
    } finally {
      setCancelandoColeta(false);
    }
  }

  const voltarAoInicio = () => router.push("/admin");

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-4xl text-azul-1">Triagem Clínica</h1>
        <Button variante="cancelar" onClick={aoClicarEmCancelar}>
          {emColeta ? "Cancelar coleta" : "Cancelar triagem"}
        </Button>
      </div>

      {erroCancelar && <Alert tipo="erro">{erroCancelar}</Alert>}

      <CabecalhoPaciente
        doador={resumoDoPaciente(paciente)}
        mostrarTipoSanguineo={false}
        destaque={
          <CaixaDestaque rotulo="Tipo sanguíneo">{paciente.tipoSanguineo || "Não informado"}</CaixaDestaque>
        }
      />

      <Card>
        <Stepper passos={NOMES_DOS_PASSOS} atual={passo} />
      </Card>

      {passo === 1 && (
        <PassoSinaisVitais
          sinais={sinais}
          genero={paciente.genero}
          aoMudar={setSinais}
          aoProximo={() => setPasso(2)}
        />
      )}

      {passo === 2 && (
        <PassoQuestionario
          perguntas={perguntas}
          respostas={respostas}
          aoResponder={responder}
          aoVoltar={() => setPasso(1)}
          aoProximo={() => setPasso(3)}
        />
      )}

      {passo === 3 && (
        <PassoResultado
          nome={paciente.nome}
          genero={paciente.genero}
          sinais={sinais}
          perguntas={perguntas}
          resultado={resultado}
          enviando={enviando}
          erro={erroEnvio}
          aoVoltar={() => setPasso(2)}
          aoFinalizar={registrar}
        />
      )}

      {passo === 4 && <PassoColeta nome={paciente.nome} aoConcluir={() => router.push(`/admin/doacao?id=${paciente.id}`)} />}

      <ConfirmDialog
        aberto={cancelando}
        titulo={emColeta ? "Atenção! Tem certeza que deseja cancelar a coleta?" : "Atenção! Tem certeza que deseja cancelar a triagem?"}
        descricao={emColeta ? "A doação será cancelada e a pessoa sai da fila." : undefined}
        textoCancelar={emColeta ? "Não, voltar" : "Cancelar"}
        textoConfirmar="Sim"
        aoConfirmar={confirmarCancelamento}
        aoCancelar={() => setCancelando(false)}
      />

      {/* Inapto: a doação foi cancelada pelo back. Fechar esta janela leva para o Início. */}
      <Modal
        aberto={inapto !== null}
        aoFechar={voltarAoInicio}
        titulo="Doador inapto"
        pequeno
        icone={
          <span className="flex h-20 w-20 items-center justify-center rounded-full bg-vermelho-1 text-branco">
            <X size={44} strokeWidth={3} />
          </span>
        }
      >
        <div className="mb-6 space-y-2 text-left text-preto/70">
          <p className="text-center">A doação de {paciente.nome} foi cancelada. Motivos:</p>
          <ul className="list-disc space-y-1 pl-6 text-sm text-vermelho-2">
            {inapto?.motivos.map((motivo) => (
              <li key={motivo}>{motivo}</li>
            ))}
          </ul>
        </div>
        <Button onClick={voltarAoInicio}>Voltar para o início</Button>
      </Modal>
    </div>
  );
}