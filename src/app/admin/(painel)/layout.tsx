import { GuardaDeRota } from "@/auth/GuardaDeRota";
import { MolduraDoPainel } from "@/components/layout/MolduraDoPainel";

// Todas as telas internas passam por aqui: só entra quem fez login como equipe.
// A pasta (painel) entre parênteses não entra na URL. Ela só serve para o menu
// não aparecer em /admin/login.
export default function PainelLayout({ children }: { children: React.ReactNode }) {
  return (
    <GuardaDeRota perfis={["ADMIN", "RECEPCAO", "ENFERMAGEM", "GESTOR_DEMANDA"]} login="/admin/login">
      <MolduraDoPainel>{children}</MolduraDoPainel>
    </GuardaDeRota>
  );
}