"use client";

import { useEffect, useState } from "react";
import type { ColetaConcluida, PacienteNaFila } from "@/data/mock";
import { mensagemDoErro } from "@/services/api";
import { listarAguardandoColeta, listarConcluidas, listarFila } from "@/services/doacoesService";

// Busca as três listas do painel inicial quando a tela abre. A tela usa assim:
//   const { fila, aguardandoColeta, concluidas, carregando, erro, recarregar } = useFilaDoPainel();
// Depois de cancelar alguém, a tela chama recarregar() para as listas ficarem em dia.
export function useFilaDoPainel() {
  const [fila, setFila] = useState<PacienteNaFila[]>([]);
  const [aguardandoColeta, setAguardandoColeta] = useState<PacienteNaFila[]>([]);
  const [concluidas, setConcluidas] = useState<ColetaConcluida[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  // Cada vez que este número muda, as listas são buscadas de novo.
  const [versao, setVersao] = useState(0);

  useEffect(() => {
    let cancelado = false; // se a tela fechar antes da resposta, ignora o resultado
    Promise.all([listarFila(), listarAguardandoColeta(), listarConcluidas()])
      .then(([novaFila, novaColeta, novasConcluidas]) => {
        if (cancelado) return;
        setFila(novaFila);
        setAguardandoColeta(novaColeta);
        setConcluidas(novasConcluidas);
        setErro("");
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
  }, [versao]);

  return { fila, aguardandoColeta, concluidas, carregando, erro, recarregar: () => setVersao((atual) => atual + 1) };
}