"use client";

import { useEffect, useState } from "react";
import { useSessao } from "@/auth/GuardaDeRota";
import { lerConteudoDoToken } from "@/auth/sessao";
import { buscarNomes } from "@/services/usuariosService";

// Devolve o primeiro nome de quem está logado ("Carlos Aureliano Baptista" -> "Carlos").
// Enquanto carrega, ou se não der para descobrir (modo mock, erro de rede), devolve "".
// O id do usuário vem do token ("sub") e o nome vem do MS4 (GET /usuarios/nomes).
export function useNomeDoGestor(): string {
  const { token } = useSessao();
  const [nome, setNome] = useState("");

  useEffect(() => {
    // "sub" = id do usuário no MS4. O tipo ConteudoDoToken (de outro arquivo) ainda não declara esse campo.
    const conteudo = lerConteudoDoToken(token) as { sub?: number } | null;
    const id = conteudo?.sub;
    if (!id) return;

    let cancelado = false;
    buscarNomes([id])
      .then((nomes) => {
        const completo = nomes[id];
        if (!cancelado && completo) setNome(completo.trim().split(/\s+/)[0]);
      })
      .catch(() => {}); // o nome é um enfeite: se falhar, fica "gestor"
    return () => {
      cancelado = true;
    };
  }, [token]);

  return nome;
}
