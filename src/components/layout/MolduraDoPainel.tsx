"use client";

import { useEffect, useMemo } from "react";
import type { ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { MENU_POR_PERFIL } from "@/auth/menus";
import { useSessao } from "@/auth/GuardaDeRota";
import { CARGO_POR_PERFIL, paginaInicial } from "@/auth/sessao";
import { Sidebar } from "@/components/layout/Sidebar";

// Estas duas telas só valem na URL exata (senão "/admin" liberaria tudo que começa com /admin).
const SO_URL_EXATA = ["/admin", "/admin/demanda"];

function tirarBarraFinal(caminho: string): string {
  return caminho.length > 1 ? caminho.replace(/\/+$/, "") : caminho;
}

// Moldura de TODAS as telas internas: menu lateral + área cinza com o conteúdo.
// Fica dentro do GuardaDeRota, então aqui a pessoa já está logada.
export function MolduraDoPainel({ children }: { children: ReactNode }) {
  const sessao = useSessao();
  const rotaAtual = tirarBarraFinal(usePathname());
  const router = useRouter();

  const itens = useMemo(() => MENU_POR_PERFIL[sessao.perfil] ?? [], [sessao.perfil]);

  // Digitou na barra do navegador uma tela que o perfil não tem no menu? Volta para o início do perfil.
  const liberada = itens.some(({ href }) =>
    SO_URL_EXATA.includes(href) ? rotaAtual === href : rotaAtual === href || rotaAtual.startsWith(`${href}/`),
  );

  useEffect(() => {
    if (!liberada) router.replace(itens[0]?.href ?? paginaInicial(sessao.perfil));
  }, [liberada, itens, router, sessao.perfil]);

  if (!liberada) return null;

  return (
    <div className="flex min-h-screen">
      <Sidebar itens={itens} usuario={{ nome: sessao.nome, cargo: CARGO_POR_PERFIL[sessao.perfil] }} />
      <main className="min-w-0 flex-1 bg-cinza-azulado px-4 py-6 sm:px-8 sm:py-8">{children}</main>
    </div>
  );
}