"use client";

import { useEffect, useState } from "react";
import {
  ClipboardList,
  Home,
  Inbox,
  Menu,
  Power,
  Syringe,
  X,

  // ==========================================
  // INÍCIO - MS2 ESTOQUE
  // Ícones adicionados para o módulo Estoque
  // ==========================================
  Package,
  ArrowLeftRight,
  FileText,
  // FIM - MS2 ESTOQUE
} from "lucide-react";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { encerrarSessao } from "@/auth/sessao";
import type { ItemMenu } from "@/auth/menus";
import { Logo } from "./Logo";

const icones = {
  // Ícones originais - Bia
  inicio: Home,
  recepcao: Inbox,
  triagem: ClipboardList,
  doacao: Syringe,

  // ==========================================
  // INÍCIO - MS2 ESTOQUE
  // Ícones de navegação do módulo Estoque
  // ==========================================
  estoque: Package,
  transacoes: ArrowLeftRight,
  relatorios: FileText,
  // FIM - MS2 ESTOQUE
};

interface SidebarProps {
  itens: ItemMenu[];
  usuario: { nome: string; cargo: string };
}

// Menu lateral das telas internas.
// Computador (md para cima): barra lateral fixa à esquerda, como sempre foi.
// Celular: uma barra fixa no topo (logo + botão sanduíche) que abre um painel com o menu, o usuário e o Sair.
export function Sidebar({ itens, usuario }: SidebarProps) {
  const rotaAtual = usePathname(); // endereço da página aberta agora
  const router = useRouter();
  const [aberto, setAberto] = useState(false);

  // Esc fecha o painel do celular
  useEffect(() => {
    if (!aberto) return;
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAberto(false);
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [aberto]);

  // Se a tela crescer até o modo computador com o painel aberto, fecha ele
  useEffect(() => {
    const consulta = window.matchMedia("(min-width: 768px)");
    const aoMudar = (e: MediaQueryListEvent) => {
      if (e.matches) setAberto(false);
    };
    consulta.addEventListener("change", aoMudar);
    return () => consulta.removeEventListener("change", aoMudar);
  }, []);

  // Sair: apaga a sessão e volta para o login.
  function sair() {
    encerrarSessao();
    router.replace("/admin/login");
  }

  // ==========================================
  // INÍCIO - MS2 ESTOQUE
  //
  // Regra para identificar a página ativa:
  //
  // Início:
  //   Destaca somente a rota exata
  //   (inclui o Início da Demanda: /admin/demanda,
  //   senão ele ficaria marcado em regular,
  //   emergencial e histórico).
  //
  // Estoque:
  //   Destaca Dashboard e Consulta de Bolsas.
  //
  // Transações:
  //   Destaca Transações e Solicitações.
  //
  // Relatórios:
  //   Destaca os relatórios de Estoque
  //   e de Transações.
  //
  // As rotas administrativas da Bia
  // continuam funcionando normalmente.
  // ==========================================
  function estaAtivo(href: string): boolean {
    return href === "/" || href === "/admin" || href === "/admin/demanda"
      ? rotaAtual === href
      : href === "/admin/estoque"
        ? rotaAtual === "/admin/estoque" || rotaAtual.startsWith("/admin/estoque/consulta")
        : href === "/admin/estoque/transacoes"
          ? rotaAtual.startsWith("/admin/estoque/transacoes") || rotaAtual.startsWith("/admin/estoque/solicitacoes")
          : rotaAtual === href || rotaAtual.startsWith(`${href}/`);
  }
  // FIM - MS2 ESTOQUE

  // Os mesmos links servem para o computador e para o celular. No celular, tocar num link fecha o painel.
  const links = (
    <nav aria-label="Menu principal" className="flex flex-col gap-2">
      {itens.map(({ rotulo, href, icone }) => {
        const Icone = icones[icone];
        const ativo = estaAtivo(href);

        return (
          <Link
            key={href}
            href={href}
            onClick={() => setAberto(false)}
            aria-current={ativo ? "page" : undefined}
            className={`flex items-center gap-3 rounded-md px-4 py-3 text-lg font-semibold text-azul-1 transition ${
              ativo ? "bg-azul-3" : "hover:bg-azul-3/40"
            }`}
          >
            <Icone size={22} />
            {rotulo}
          </Link>
        );
      })}
    </nav>
  );

  // Quem está logado: ajuda a conferir que está na conta certa
  const quemEstaLogado = (
    <div className="border-t border-preto/15 pt-4">
      <p className="break-words font-semibold">{usuario.nome}</p>
      <p className="text-sm text-preto/70">{usuario.cargo}</p>
    </div>
  );

  const botaoSair = (
    <button type="button" onClick={sair} className="flex cursor-pointer items-center gap-3 px-4 font-semibold text-vermelho-2">
      <Power size={20} />
      Sair
    </button>
  );

  return (
    <>
      {/* Computador: barra lateral fixa */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col justify-between bg-branco px-5 py-10 md:flex">
        <div>
          <div className="mb-12 flex justify-center">
            <Logo className="text-3xl" />
          </div>
          {links}
        </div>

        <div className="flex flex-col gap-4">
          {quemEstaLogado}
          {botaoSair}
        </div>
      </aside>

      {/* Celular: barra no topo + painel do menu. O id é usado pelo globals.css para dar espaço ao conteúdo. */}
      <div id="barra-mobile" className="fixed inset-x-0 top-0 z-40 md:hidden">
        <div className="flex h-14 items-center justify-between border-b border-preto/5 bg-branco px-4">
          <Logo className="text-2xl" />
          <button
            type="button"
            onClick={() => setAberto((valor) => !valor)}
            aria-expanded={aberto}
            aria-controls="menu-painel-celular"
            aria-label={aberto ? "Fechar menu" : "Abrir menu"}
            className="-mr-2 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-preto transition hover:bg-preto/5"
          >
            {aberto ? <X size={26} aria-hidden /> : <Menu size={26} aria-hidden />}
          </button>
        </div>

        {aberto && (
          <div
            id="menu-painel-celular"
            className="max-h-[calc(100vh-3.5rem)] overflow-y-auto border-b border-preto/10 bg-branco px-4 pb-5 pt-3 shadow-lg"
          >
            {links}
            <div className="mt-4 flex flex-col gap-4">
              {quemEstaLogado}
              {botaoSair}
            </div>
          </div>
        )}
      </div>
    </>
  );
}