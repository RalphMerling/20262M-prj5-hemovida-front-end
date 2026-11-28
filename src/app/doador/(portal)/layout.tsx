import type { ReactNode } from "react";
import { GuardaDeRota } from "@/auth/GuardaDeRota";
import { PortalProvider } from "@/components/doador/PortalProvider";

export const metadata = { title: "Portal do doador" };

// Só entra no portal quem fez login como doador.
export default function PortalDoadorLayout({ children }: { children: ReactNode }) {
  return (
    <GuardaDeRota perfis={["DOADOR"]} login="/doador/login">
      <PortalProvider>{children}</PortalProvider>
    </GuardaDeRota>
  );
}