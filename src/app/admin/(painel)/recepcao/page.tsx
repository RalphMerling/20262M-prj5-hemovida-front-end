"use client";

import { CheckCircle2, Clock, Search, UserSearch } from "lucide-react";
import { useState } from "react";
import type { FormEvent } from "react";
import { EditarDoadorModal } from "@/components/doador/EditarDoadorModal";
import type { DadosEditaveis } from "@/components/doador/EditarDoadorModal";
import { FichaDoador } from "@/components/doador/FichaDoador";
import { FormularioCadastro } from "@/components/doador/FormularioCadastro";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EstadoVazio } from "@/components/ui/EstadoVazio";
import { GotaCarregando } from "@/components/ui/GotaCarregando";
import { Modal } from "@/components/ui/Modal";
import type { DoadorComHistorico, ItemHistorico } from "@/data/mock";
import { formatarDataBR, mascararCpf, somenteDigitos } from "@/lib/formatadores";
import { diasParaProximaDoacao, intervaloEmDias } from "@/lib/regras";
import { TIPOS_DE_DOACAO } from "@/models/doacao";
import type { TipoDeDoacao } from "@/models/doacao";
import type { Doador } from "@/models/doador";
import { mensagemDoErro } from "@/services/api";
import { abrirDoacao, buscarHistoricoDoDoador } from "@/services/doacoesService";
import { atualizarDoador, buscarDoadorPorCpf } from "@/services/doadoresService";

// Explicação curta de cada tipo, para a recepção escolher com segurança.
const DESCRICAO_DO_TIPO: Record<TipoDeDoacao, string> = {
  "Sangue Total": "A doação padrão, de sangue completo.",
  Aférese: "Coleta de componentes específicos, como plaquetas. Combinada com o hemocentro e mais demorada.",
  Autóloga: "O doador doa para si mesmo, para uma cirurgia. Precisa de pedido do cirurgião.",
};

// A data da última doação CONCLUÍDA (doações canceladas não contam para o intervalo).
function ultimaConcluida(historico: ItemHistorico[]): string | null {
  const datas = historico.filter((item) => item.status === "Concluído").map((item) => item.data);
  return datas.length > 0 ? datas.sort().at(-1) ?? null : null;
}

type Mensagem = { tipo: "erro" | "sucesso"; texto: string };

export default function Recepcao() {
  const [cpf, setCpf] = useState("");
  const [erroBusca, setErroBusca] = useState("");
  const [buscando, setBuscando] = useState(false);
  const [encontrado, setEncontrado] = useState<DoadorComHistorico | null>(null);
  const [diasDeEspera, setDiasDeEspera] = useState(0);
  const [doacaoAberta, setDoacaoAberta] = useState(false);
  const [tipoDoacao, setTipoDoacao] = useState<TipoDeDoacao>("Sangue Total");
  const [escolhendoTipo, setEscolhendoTipo] = useState(false);
  const [abrindo, setAbrindo] = useState(false);
  const [editando, setEditando] = useState(false);
  const [cadastrando, setCadastrando] = useState(false);
  const [mensagem, setMensagem] = useState<Mensagem | null>(null);

  async function buscar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setMensagem(null);
    setDoacaoAberta(false);

    if (cpf.length !== 11) {
      setErroBusca("O CPF precisa ter 11 números.");
      setEncontrado(null);
      return;
    }

    setErroBusca("");
    setEncontrado(null);
    setBuscando(true);

    try {
      const doador = await buscarDoadorPorCpf(cpf);
      if (!doador) {
        setErroBusca("Nenhum doador encontrado com esse CPF.");
        return;
      }

      const historico = await buscarHistoricoDoDoador(doador.doador_id);
      setEncontrado({ doador, historico });

      // O cálculo usa a data de hoje
      const ultima = ultimaConcluida(historico);
      setDiasDeEspera(ultima ? diasParaProximaDoacao(doador.doador_genero, ultima) : 0);
    } catch (erro) {
      setErroBusca(mensagemDoErro(erro));
    } finally {
      setBuscando(false);
    }
  }

  // Manda o back abrir a doação. Se ele recusar (já tem doação em andamento, intervalo mínimo não cumprido...),
  // a mensagem vem pronta do back e aparece no alerta.
  async function abrirNovaDoacao() {
    if (!encontrado || abrindo) return;
    setEscolhendoTipo(false);
    setMensagem(null);
    setAbrindo(true);

    try {
      await abrirDoacao(encontrado.doador.doador_id, tipoDoacao);
      setDoacaoAberta(true);
      setMensagem({ tipo: "sucesso", texto: `Doação aberta para ${encontrado.doador.doador_nome}. Ela já aparece na fila de triagem.` });
    } catch (erro) {
      setMensagem({ tipo: "erro", texto: mensagemDoErro(erro) });
    } finally {
      setAbrindo(false);
    }
  }

  async function salvarEdicao(dados: DadosEditaveis) {
    if (!encontrado) return;

    try {
      const atualizado = await atualizarDoador(encontrado.doador.doador_id, dados);
      setEncontrado((atual) => (atual ? { ...atual, doador: atualizado } : atual));
      setMensagem({ tipo: "sucesso", texto: "Dados do doador atualizados." });
    } catch (erro) {
      setMensagem({ tipo: "erro", texto: mensagemDoErro(erro) });
    } finally {
      setEditando(false);
    }
  }

  // Chamado pelo formulário depois que a API cadastrou o doador: fecha a janela e já abre a ficha dele.
  function doadorCadastrado(doador: Doador) {
    setCadastrando(false);
    setErroBusca("");
    setCpf(doador.doador_cpf);
    setEncontrado({ doador, historico: [] }); // doador novo ainda não tem doações
    setDiasDeEspera(0);
    setDoacaoAberta(false);
    setMensagem({ tipo: "sucesso", texto: `Doador ${doador.doador_nome} cadastrado com sucesso.` });
  }

  const podeDoar = encontrado !== null && encontrado.doador.doador_status === 1 && diasDeEspera === 0;

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
      <h1 className="text-3xl text-azul-1 md:col-span-3">Identificação de doador</h1>

      <Card titulo="Digite o CPF do doador" className="md:col-span-3">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="w-full max-w-xl">
            <form onSubmit={buscar} className="flex" noValidate>
              <input
                aria-label="CPF do doador"
                inputMode="numeric"
                placeholder="000.000.000-00"
                value={mascararCpf(cpf)}
                onChange={(e) => setCpf(somenteDigitos(e.target.value).slice(0, 11))}
                className="min-w-0 flex-1 rounded-l-lg border border-preto bg-card px-4 py-3.5 text-lg outline-none focus:ring-2 focus:ring-azul-3"
              />
              <button
                type="submit"
                aria-label="Buscar doador"
                disabled={buscando}
                className="cursor-pointer rounded-r-lg border border-l-0 border-preto bg-azul-3 px-5 text-azul-1 transition hover:brightness-95 disabled:cursor-wait disabled:opacity-60"
              >
                <Search size={22} />
              </button>
            </form>
            <p className="mt-2 text-sm text-preto/70">Pode digitar com ou sem pontos e traço.</p>

            {erroBusca && (
              <div className="mt-3">
                <Alert tipo="erro">{erroBusca}</Alert>
              </div>
            )}
          </div>

          <Button variante="suave" onClick={() => setCadastrando(true)}>
            Cadastrar novo doador
          </Button>
        </div>
      </Card>

      {mensagem && (
        <div className="md:col-span-3">
          <Alert tipo={mensagem.tipo}>{mensagem.texto}</Alert>
        </div>
      )}

      {buscando && (
        <div className="flex justify-center py-8 md:col-span-3">
          <GotaCarregando texto="Buscando doador..." />
        </div>
      )}

      {!encontrado && !buscando && (
        <EstadoVazio
          className="md:col-span-3"
          icone={<UserSearch size={32} />}
          titulo="Nenhum doador selecionado"
          texto="Digite o CPF acima para ver a ficha, o histórico de doações e se o doador já pode doar de novo."
        />
      )}

      {encontrado && (
        <>
          <FichaDoador
            className="md:col-span-3"
            doador={encontrado.doador}
            ultimaDoacao={ultimaConcluida(encontrado.historico)}
            acoes={
              <>
                <Button
                  tamanho="sm"
                  onClick={() => {
                    setTipoDoacao("Sangue Total");
                    setEscolhendoTipo(true);
                  }}
                  disabled={!podeDoar || doacaoAberta || abrindo}
                >
                  {abrindo ? "Abrindo..." : "Abrir nova doação"}
                </Button>
                <Button variante="voltar" tamanho="sm" onClick={() => setEditando(true)}>
                  Editar dados
                </Button>
              </>
            }
          />

          <Card titulo="Histórico do doador" className="md:col-span-2">
            {encontrado.historico.length === 0 ? (
              <p className="text-preto/70">Este doador ainda não tem nenhuma doação.</p>
            ) : (
              // o card não cresce se o histórico for grande.
              <ul className="max-h-60 space-y-4 overflow-y-auto pr-2">
                {[...encontrado.historico]
                  .sort((a, b) => b.data.localeCompare(a.data))
                  .map((item) => (
                    <li key={`${item.data}-${item.tipo}`} className="flex items-center justify-between border-l-2 border-azul-2 pl-4">
                      <div>
                        <p className="font-semibold">{formatarDataBR(item.data)}</p>
                        <p className="text-sm text-preto/70">{item.tipo}</p>
                      </div>
                      <Badge variante={item.status === "Concluído" ? "sucesso" : "erro"}>{item.status}</Badge>
                    </li>
                  ))}
              </ul>
            )}
          </Card>

          <Card titulo="Intervalo entre doações" className="flex flex-col md:col-span-1">
            <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
              {diasDeEspera === 0 ? (
                <>
                  <CheckCircle2 size={64} className="text-green-600" />
                  <p>Apto para nova doação</p>
                </>
              ) : (
                <>
                  <Clock size={64} className="text-amber-600" />
                  <p>
                    Aguarde mais <strong>{diasDeEspera} dias</strong> para uma nova doação
                  </p>
                  <p className="text-sm text-preto/70">
                    Intervalo mínimo: {intervaloEmDias(encontrado.doador.doador_genero)} dias
                  </p>
                </>
              )}
            </div>
          </Card>
        </>
      )}

      {encontrado && editando && (
        <EditarDoadorModal podeEditarSangue doador={encontrado.doador} aoSalvar={salvarEdicao} aoFechar={() => setEditando(false)} />
      )}

      <Modal aberto={escolhendoTipo && encontrado !== null} aoFechar={() => setEscolhendoTipo(false)} titulo="Qual o tipo da doação?">
        {encontrado && (
          <div className="space-y-5">
            <p className="text-preto/70">
              Doador: <strong className="text-preto">{encontrado.doador.doador_nome}</strong>
            </p>

            <fieldset className="space-y-3">
              <legend className="sr-only">Tipo de doação</legend>
              {TIPOS_DE_DOACAO.map((tipo) => (
                <label
                  key={tipo}
                  className={`flex cursor-pointer items-start gap-3 rounded-lg border p-4 transition ${
                    tipoDoacao === tipo ? "border-azul-1 bg-azul-3/20" : "border-preto/30 hover:border-azul-2"
                  }`}
                >
                  <input
                    type="radio"
                    name="tipo-de-doacao"
                    value={tipo}
                    checked={tipoDoacao === tipo}
                    onChange={() => setTipoDoacao(tipo)}
                    className="mt-1 h-4 w-4 accent-azul-2"
                  />
                  <span>
                    <span className="block font-semibold text-azul-1">{tipo}</span>
                    <span className="block text-sm text-preto/70">{DESCRICAO_DO_TIPO[tipo]}</span>
                  </span>
                </label>
              ))}
            </fieldset>

            <div className="flex justify-end gap-3">
              <Button variante="voltar" onClick={() => setEscolhendoTipo(false)}>
                Cancelar
              </Button>
              <Button onClick={abrirNovaDoacao}>Abrir doação</Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal aberto={cadastrando} aoFechar={() => setCadastrando(false)} titulo="Cadastrar novo doador" grande>
        {/* Só monta o formulário com a janela aberta, assim ele sempre começa vazio */}
        {cadastrando && <FormularioCadastro modo="recepcao" aoCadastrar={doadorCadastrado} />}
      </Modal>
    </div>
  );
}