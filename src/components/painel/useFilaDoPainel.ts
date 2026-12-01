"use client";

import { useEffect, useState } from "react";
import type { ColetaConcluida, PacienteNaFila } from "@/data/mock";
import type { ResumoDoPainel } from "@/models/doacao";
import { mensagemDoErro } from "@/services/api";
import { buscarResumoDoPainel, listarAguardandoColeta, listarConcluidas, listarFila } from "@/services/doacoesService";

// Busca o que o painel inicial precisa quando a tela abre. A tela usa assim:
//   const { fila, aguardandoColeta, concluidas, resumo, carregando, erro, recarregar } = useFilaDoPainel();
// Depois de cancelar alguém, a tela chama recarregar() para tudo ficar em dia.
//
// O resumo (os números e o gráfico) é buscado À PARTE das listas: se ele falhar, a fila continua
// aparecendo normalmente e o resumo fica null (a tela mostra "–").
export function useFilaDoPainel() {
  const [fila, setFila] = useState<PacienteNaFila[]>([]);
  const [aguardandoColeta, setAguardandoColeta] = useState<PacienteNaFila[]>([]);
  const [concluidas, setConcluidas] = useState<ColetaConcluida[]>([]);
  const [resumo, setResumo] = useState<ResumoDoPainel | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  // Cada vez que este número muda, tudo é buscado de novo.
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

  useEffect(() => {
    let cancelado = false;
    buscarResumoDoPainel()
      .then((novoResumo) => {
        if (!cancelado) setResumo(novoResumo);
      })
      .catch(() => {
        // Sem o resumo o painel continua funcionando: os cartões mostram "–" e o gráfico avisa.
        if (!cancelado) setResumo(null);
      });
    return () => {
      cancelado = true;
    };
  }, [versao]);

  return { fila, aguardandoColeta, concluidas, resumo, carregando, erro, recarregar: () => setVersao((atual) => atual + 1) };
}