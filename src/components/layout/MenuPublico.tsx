"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { HOME_PUBLICA } from "@/lib/rotas";

// Links do menu da página inicial. "Home" usa o endereço COM barra no final (veja src/lib/rotas.ts),
// por isso ele é um <a> comum. Os outros apontam para trechos da própria página.
const links = [
  { rotulo: "Home", href: HOME_PUBLICA, ancora: false },
  { rotulo: "Como funciona", href: "#sobre", ancora: true },
  { rotulo: "Quem pode doar", href: "#doacao", ancora: true },
  { rotulo: "Dúvidas", href: "#contato", ancora: true },
];

const estiloLink = "text-sm font-semibold text-preto transition hover:text-vermelho-1";

// Cabeçalho fixo da home. No computador (md para cima) o menu fica no meio e os botões à direita.
// No celular só aparecem o logo e o botão sanduíche, que abre um painel com os links e os botões.
export function MenuPublico() {
  const [aberto, setAberto] = useState(false);

  // Esc fecha o painel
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

  const fechar = () => setAberto(false);

  return (
    <header className="sticky top-0 z-40 border-b border-preto/5 bg-branco/90 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-8 sm:py-4">
        <Logo />

        {/* Computador: o menu fica no meio do cabeçalho */}
        <nav aria-label="Principal" className="hidden items-center gap-8 md:flex">
          {links.map((item) =>
            item.ancora ? (
              <Link key={item.rotulo} href={item.href} className={estiloLink}>
                {item.rotulo}
              </Link>
            ) : (
              <a key={item.rotulo} href={item.href} className={estiloLink}>
                {item.rotulo}
              </a>
            ),
          )}
        </nav>

        {/* Computador: botões à direita */}
        <div className="hidden items-center gap-3 md:flex">
          <Link
            href="/doador/login"
            className="rounded-full border-2 border-preto px-5 py-1.5 text-sm font-semibold text-preto transition hover:bg-preto hover:text-branco"
          >
            Login
          </Link>
          <Link
            href="/doador/cadastro"
            className="rounded-full bg-vermelho-1 px-5 py-2 text-sm font-semibold text-branco transition hover:bg-vermelho-2"
          >
            Cadastre-se
          </Link>
        </div>

        {/* Celular: botão sanduíche */}
        <button
          type="button"
          onClick={() => setAberto((valor) => !valor)}
          aria-expanded={aberto}
          aria-controls="menu-celular"
          aria-label={aberto ? "Fechar menu" : "Abrir menu"}
          className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full text-preto transition hover:bg-preto/5 md:hidden"
        >
          {aberto ? <X size={26} aria-hidden /> : <Menu size={26} aria-hidden />}
        </button>
      </div>

      {/* Celular: painel que abre embaixo do cabeçalho */}
      {aberto && (
        <div id="menu-celular" className="border-t border-preto/5 bg-branco px-4 pb-5 pt-2 md:hidden">
          <nav aria-label="Principal">
            <ul>
              {links.map((item) => (
                <li key={item.rotulo} className="border-b border-preto/10">
                  {item.ancora ? (
                    <Link href={item.href} onClick={fechar} className="block py-3.5 text-base font-semibold text-preto">
                      {item.rotulo}
                    </Link>
                  ) : (
                    <a href={item.href} onClick={fechar} className="block py-3.5 text-base font-semibold text-preto">
                      {item.rotulo}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </nav>

          <div className="mt-5 grid gap-3">
            <Link
              href="/doador/login"
              onClick={fechar}
              className="rounded-full border-2 border-preto px-6 py-2.5 text-center font-semibold text-preto transition hover:bg-preto hover:text-branco"
            >
              Login
            </Link>
            <Link
              href="/doador/cadastro"
              onClick={fechar}
              className="rounded-full bg-vermelho-1 px-6 py-3 text-center font-semibold text-branco transition hover:bg-vermelho-2"
            >
              Cadastre-se
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}