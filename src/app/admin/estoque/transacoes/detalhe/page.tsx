"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";

import {
  Suspense,
  useCallback,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";

// ======================================================
// MS2 - ESTOQUE
// Componentes compartilhados da Bia
// ======================================================

import { MENU_ESTOQUE } from "@/auth/menus";
import { lerSessao, CARGO_POR_PERFIL } from "@/auth/sessao";
import { Sidebar } from "@/components/layout/Sidebar";

import {
  Button,
  ButtonLink,
} from "@/components/ui/Button";

// ======================================================
// MS2 - ESTOQUE
// Importação da base compartilhada de bolsas
// ======================================================

import {
  obterDataHoje,
  formatarData,
} from "@/data/estoque/bolsas";

// ======================================================
// MS2 - ESTOQUE
// Importação da base compartilhada de transações
// ======================================================

import {
  obterTransacoes,
  buscarTransacaoPorId,
  atualizarTransacao,
  cancelarTransacao,
  EVENTO_TRANSACOES_ALTERADAS,
  type Transacao,
  type StatusTransacao,
} from "@/data/estoque/transacoes";

// ======================================================
// IDENTIFICAÇÃO DO NAVEGADOR
// ======================================================

function inscreverNavegador() {
  return () => {};
}

function estaNoNavegador() {
  return true;
}

function estaNoServidor() {
  return false;
}

function obterSnapshotServidor() {
  return "";
}

// ======================================================
// MONITORAR ALTERAÇÕES NAS TRANSAÇÕES
// ======================================================

function inscreverTransacoes(
  atualizar: () => void
) {

  window.addEventListener(
    EVENTO_TRANSACOES_ALTERADAS,
    atualizar
  );

  return () => {

    window.removeEventListener(
      EVENTO_TRANSACOES_ALTERADAS,
      atualizar
    );

  };
}

// ======================================================
// CORES DOS STATUS
//
// Padronizadas com a Lista de Transações.
// ======================================================

function corStatus(
  status: StatusTransacao
): string {

  switch (status) {

    case "Entregue":
      return "bg-[#D0EEE8]";

    case "Pendente":
      return "bg-[#FFF0D4]";

    case "Cancelada":
      return "bg-[#F9D4D8]";
  }
}

// ======================================================
// CAMPO SOMENTE PARA CONSULTA
// ======================================================

function Campo({
  titulo,
  valor,
}: {
  titulo: string;
  valor: string;
}) {

  return (
    <div className="min-w-0">

      <p className="mb-3 text-xl font-semibold text-preto">
        {titulo}
      </p>

      <div className="flex min-h-9 items-center break-all rounded-md border border-gray-300 bg-card px-4 py-2 text-sm font-semibold text-preto">
        {valor}
      </div>

    </div>
  );
}

// ======================================================
// ESTILO DOS CAMPOS EDITÁVEIS
// ======================================================

const classeInput =
  "h-9 w-full rounded-md border border-azul-2 " +
  "bg-card px-4 text-sm font-semibold text-preto " +
  "outline-none focus:ring-1 focus:ring-azul-2";

const classeLabel =
  "mb-3 block text-xl font-semibold text-preto";

// ======================================================
// MS2 - ESTOQUE
// Detalhes da transação
//
// Utiliza a base compartilhada de transações.
//
// Apresenta:
// - Dados da transação
// - Identificação do doador
// - Responsável pela movimentação
// - Bolsas vinculadas
// - Observações
//
// As alterações são armazenadas no sessionStorage.
//
// Dados simulados para fins acadêmicos.
// ======================================================

function DetalhesTransacao({
  id,
  dataReferencia,
}: {
  id: string;
  dataReferencia: string;
}) {

  // ====================================================
  // RECUPERAR USUÁRIO AUTENTICADO
  // ====================================================

  const noNavegador = useSyncExternalStore(
    inscreverNavegador,
    estaNoNavegador,
    estaNoServidor
  );

  const sessao = noNavegador
    ? lerSessao()
    : null;

  const usuarioEstoque = {

    nome: sessao?.nome ?? "",

    cargo: sessao
      ? CARGO_POR_PERFIL[sessao.perfil]
      : "",

  };

  // ====================================================
  // OBTER TRANSAÇÕES DA BASE COMPARTILHADA
  //
  // Inclui as transações originais, novas entradas,
  // novos descartes, edições e cancelamentos.
  // ====================================================

  const obterSnapshotTransacoes = useCallback(
    () =>
      JSON.stringify(
        obterTransacoes(
          dataReferencia
        )
      ),
    [dataReferencia]
  );

  const snapshotTransacoes = useSyncExternalStore(
    inscreverTransacoes,
    obterSnapshotTransacoes,
    obterSnapshotServidor
  );

  const transacoes = useMemo<Transacao[]>(
    () => {

      if (!snapshotTransacoes) {
        return [];
      }

      return JSON.parse(
        snapshotTransacoes
      ) as Transacao[];

    },
    [snapshotTransacoes]
  );

  // ====================================================
  // LOCALIZAR A TRANSAÇÃO
  // ====================================================

  const transacao = useMemo(
    () =>
      buscarTransacaoPorId(
        transacoes,
        id
      ),
    [
      transacoes,
      id,
    ]
  );

  // ====================================================
  // ESTADOS DA EDIÇÃO
  //
  // Os campos editados são temporários até que
  // o usuário clique em Salvar.
  // ====================================================

  const [editando, setEditando] =
    useState(false);

  const [
    solicitanteEditado,
    setSolicitanteEditado,
  ] = useState("");

  const [
    hospitalEditado,
    setHospitalEditado,
  ] = useState("");

  const [
    mensagem,
    setMensagem,
  ] = useState("");

  const [
    erro,
    setErro,
  ] = useState("");

  // ====================================================
  // AGUARDAR CARREGAMENTO DOS DADOS
  // ====================================================

  if (!snapshotTransacoes) {
    return null;
  }

  // ====================================================
  // TRANSAÇÃO NÃO ENCONTRADA
  // ====================================================

  if (!transacao) {

    return (
      <div className="flex min-h-screen bg-cinza-azulado">

        <Sidebar
          itens={MENU_ESTOQUE}
          usuario={usuarioEstoque}
        />

        <main className="flex-1 p-12">

          <h1 className="text-2xl font-bold text-azul-1">
            Transação não encontrada
          </h1>

          <div className="mt-6">

            <ButtonLink
              href="/admin/estoque/transacoes"
              variante="voltar"
              tamanho="sm"
            >
              Voltar para Transações
            </ButtonLink>

          </div>

        </main>

      </div>
    );
  }

  // ====================================================
  // DADOS DA TRANSAÇÃO
  // ====================================================

  const idTransacao =
    transacao.id;

  const status =
    transacao.status;

  const solicitante = editando
    ? solicitanteEditado
    : transacao.solicitante;

  const hospital = editando
    ? hospitalEditado
    : transacao.hospital;

  // ====================================================
  // IDENTIFICAR TIPO DE TRANSAÇÃO
  // ====================================================

  const ehEntrada =
    transacao.tipo === "Entrada por doação";

  const ehSaidaHospital =
    transacao.tipo === "Saída para Hospital";

  const ehDescarte =
    transacao.tipo === "Saída por descarte";

  // ====================================================
  // REGRAS DE NEGÓCIO
  //
  // Cancelamento:
  // somente transações pendentes.
  //
  // Edição:
  // somente saídas pendentes para hospitais.
  // ====================================================

  const pendente =
    status === "Pendente";

  const podeEditar =
    pendente && ehSaidaHospital;

  // ====================================================
  // TIPO RESUMIDO CONFORME FIGMA
  // ====================================================

  const tipoResumido =
    transacao.movimentacao;

  // ====================================================
  // OBSERVAÇÕES
  //
  // Recuperadas diretamente da transação.
  // ====================================================

  const observacoes =
    transacao.observacoes?.trim() ?? "";

  // ====================================================
  // INICIAR EDIÇÃO
  // ====================================================

  function iniciarEdicao() {

    if (!transacao || !podeEditar) {
      return;
    }

    setSolicitanteEditado(
      transacao.solicitante
    );

    setHospitalEditado(
      transacao.hospital
    );

    setEditando(true);

    setErro("");

    setMensagem("");
  }

  // ====================================================
  // SALVAR ALTERAÇÕES
  //
  // Atualiza a base compartilhada da sessão.
  // ====================================================

  function salvarEdicao() {

    if (!podeEditar || !editando) {
      return;
    }

    if (
      !solicitanteEditado.trim() ||
      !hospitalEditado.trim()
    ) {

      setErro(
        "Preencha os campos obrigatórios."
      );

      return;
    }

    const atualizado =
      atualizarTransacao(
        idTransacao,
        {
          solicitante:
            solicitanteEditado,

          hospital:
            hospitalEditado,
        },
        dataReferencia
      );

    if (!atualizado) {

      setErro(
        "Não foi possível atualizar a transação."
      );

      return;
    }

    setEditando(false);

    setSolicitanteEditado("");

    setHospitalEditado("");

    setErro("");

    setMensagem(
      "Transação atualizada com sucesso nesta " +
      "demonstração. As alterações foram salvas " +
      "temporariamente na sessão do navegador."
    );
  }

  // ====================================================
  // DESCARTAR ALTERAÇÕES
  //
  // Descarta somente a edição atual.
  // Não remove alterações anteriormente salvas.
  // ====================================================

  function descartarEdicao() {

    setSolicitanteEditado("");

    setHospitalEditado("");

    setEditando(false);

    setErro("");

    setMensagem("");
  }

  // ====================================================
  // CANCELAR TRANSAÇÃO
  //
  // Atualiza o status na base compartilhada.
  // ====================================================

  function realizarCancelamento() {

    if (!pendente || editando) {
      return;
    }

    const confirmar = window.confirm(
      `Deseja cancelar a transação ${idTransacao}?`
    );

    if (!confirmar) {
      return;
    }

    const cancelada =
      cancelarTransacao(
        idTransacao,
        dataReferencia
      );

    if (!cancelada) {

      setErro(
        "Não foi possível cancelar a transação."
      );

      return;
    }

    setEditando(false);

    setErro("");

    setMensagem(
      "Transação cancelada com sucesso nesta " +
      "demonstração. A alteração foi salva " +
      "temporariamente na sessão do navegador."
    );
  }

  // ====================================================
  // INTERFACE DA PÁGINA
  // ====================================================

  return (
    <div className="flex min-h-screen bg-cinza-azulado">

      {/* ========================================
          MS2 - ESTOQUE
          Sidebar compartilhada da Bia
          ======================================== */}

      <Sidebar
        itens={MENU_ESTOQUE}
        usuario={usuarioEstoque}
      />

      {/* CONTEÚDO PRINCIPAL */}

      <main className="flex min-w-0 flex-1 flex-col px-12 py-12">

        {/* TÍTULO E SETA DE RETORNO */}

        <div className="mb-24 flex items-center gap-5">

          <Link
            href="/admin/estoque/transacoes"
            aria-label="Voltar para Transações"
            className="text-4xl text-preto hover:text-azul-1"
          >
            ←
          </Link>

          <h1 className="text-2xl font-bold text-azul-1">
            Detalhes da transação
          </h1>

        </div>

        {/* ==========================================
            PRIMEIRA LINHA
            ID, TIPO, DATA E STATUS
            ========================================== */}

        <section className="grid grid-cols-[1.4fr_0.85fr_0.85fr_0.65fr] items-end gap-10 px-2">

          {/* ID DA TRANSAÇÃO */}

          <Campo
            titulo="ID da transação"
            valor={transacao.id}
          />

          {/* TIPO */}

          <Campo
            titulo="Tipo"
            valor={tipoResumido}
          />

          {/* DATA */}

          <Campo
            titulo="Data"
            valor={formatarData(
              transacao.data
            )}
          />

          {/* STATUS */}

          <div className="min-w-0">

            <p className="mb-3 text-xl font-semibold text-preto">
              Status
            </p>

            <div className="flex h-9 items-center">

              <span
                className={`inline-flex min-w-28 items-center justify-center rounded-full px-4 py-2 text-sm font-semibold text-azul-1 ${corStatus(
                  status
                )}`}
              >
                {status}
              </span>

            </div>

          </div>

        </section>

        {/* ==========================================
            SEGUNDA LINHA

            ENTRADA:
            - ID do doador
            - Responsável

            SAÍDA PARA HOSPITAL:
            - Solicitante
            - Hospital

            SAÍDA POR DESCARTE:
            - Tipo de transação
            - Responsável
            ========================================== */}

        <section className="mt-20 grid grid-cols-[1fr_1.3fr_auto] items-end gap-8 px-2">

          {/* ========================================
              ENTRADA POR DOAÇÃO
              ======================================== */}

          {ehEntrada && (

            <>

              <Campo
                titulo="ID do doador"
                valor={
                  transacao.doadorId || "—"
                }
              />

              <Campo
                titulo="Responsável"
                valor={
                  transacao.responsavel || "—"
                }
              />

            </>

          )}

          {/* ========================================
              SAÍDA POR DESCARTE
              ======================================== */}

          {ehDescarte && (

            <>

              <Campo
                titulo="Tipo de transação"
                valor={transacao.tipo}
              />

              <Campo
                titulo="Responsável"
                valor={
                  transacao.responsavel || "—"
                }
              />

            </>

          )}

          {/* ========================================
              SAÍDA PARA HOSPITAL
              ======================================== */}

          {ehSaidaHospital && (

            <>

              {/* DADOS DO SOLICITANTE */}

              <div className="min-w-0">

                {editando && podeEditar ? (

                  <>

                    <label
                      htmlFor="solicitante"
                      className={classeLabel}
                    >
                      Dados do solicitante
                    </label>

                    <input
                      id="solicitante"
                      type="text"
                      value={solicitante}
                      onChange={(evento) =>
                        setSolicitanteEditado(
                          evento.target.value
                        )
                      }
                      className={classeInput}
                    />

                  </>

                ) : (

                  <Campo
                    titulo="Dados do solicitante"
                    valor={solicitante}
                  />

                )}

              </div>

              {/* HOSPITAL / UNIDADE */}

              <div className="min-w-0">

                {editando && podeEditar ? (

                  <>

                    <label
                      htmlFor="hospital"
                      className={classeLabel}
                    >
                      Hospital / Unidade
                    </label>

                    <input
                      id="hospital"
                      type="text"
                      value={hospital}
                      onChange={(evento) =>
                        setHospitalEditado(
                          evento.target.value
                        )
                      }
                      className={classeInput}
                    />

                  </>

                ) : (

                  <Campo
                    titulo="Hospital / Unidade"
                    valor={hospital}
                  />

                )}

              </div>

            </>

          )}

          {/* ========================================
              MS2 - ESTOQUE
              Botões compartilhados da Bia
              ======================================== */}

          <div className="flex h-9 items-center gap-3">

            {pendente && (

              <>

                {editando && podeEditar ? (

                  <>

                    {/* SALVAR ALTERAÇÕES */}

                    <Button
                      type="button"
                      variante="secundario"
                      tamanho="sm"
                      onClick={salvarEdicao}
                      className="h-9 px-4 text-sm"
                    >
                      Salvar
                    </Button>

                    {/* DESCARTAR ALTERAÇÕES */}

                    <Button
                      type="button"
                      variante="voltar"
                      tamanho="sm"
                      onClick={descartarEdicao}
                      className="h-9 px-4 text-sm"
                    >
                      Descartar
                    </Button>

                  </>

                ) : (

                  <>

                    {/* EDITAR TRANSAÇÃO */}

                    {podeEditar && (

                      <Button
                        type="button"
                        variante="secundario"
                        tamanho="sm"
                        onClick={iniciarEdicao}
                        className="h-9 px-4 text-sm"
                      >
                        Editar
                      </Button>

                    )}

                    {/* CANCELAR TRANSAÇÃO */}

                    <Button
                      type="button"
                      variante="cancelar"
                      tamanho="sm"
                      onClick={realizarCancelamento}
                      className="h-9 px-4 text-sm"
                    >
                      Cancelar
                    </Button>

                  </>

                )}

              </>

            )}

          </div>

        </section>

        {/* ==========================================
            MS2 - ESTOQUE
            Dados complementares
            ========================================== */}

        {!ehDescarte && (

          <section className="mt-10 grid grid-cols-2 gap-8 px-2">

            <Campo
              titulo="Tipo de transação"
              valor={transacao.tipo}
            />

            {ehSaidaHospital && (

              <Campo
                titulo="Responsável"
                valor={
                  transacao.responsavel || "—"
                }
              />

            )}

          </section>

        )}

        {/* ==========================================
            MS2 - ESTOQUE
            Bolsas vinculadas à transação

            Os IDs são links para a consulta
            detalhada das bolsas.

            Permite consultar inclusive bolsas
            descartadas ou entregues a hospitais.
            ========================================== */}

        <section className="mt-24 px-2">

          <h2 className="mb-6 text-xl font-bold text-preto">
            Bolsas Utilizadas
          </h2>

          <div className="overflow-x-auto bg-card">

            <table className="w-full border-collapse text-center text-sm">

              {/* CABEÇALHO */}

              <thead className="bg-[#D1E1F1] text-azul-1">

                <tr>

                  <th className="px-4 py-3">
                    ID da Bolsa (s)
                  </th>

                  <th className="px-4 py-3">
                    Tipo Sanguíneo
                  </th>

                  <th className="px-4 py-3">
                    Volume (mL)
                  </th>

                  <th className="px-4 py-3">
                    Data da Coleta
                  </th>

                  <th className="px-4 py-3">
                    Validade
                  </th>

                </tr>

              </thead>

              {/* REGISTROS */}

              <tbody>

                {transacao.bolsas.map(
                  (bolsa) => (

                    <tr
                      key={bolsa.id}
                      className="h-[86px] border-b border-gray-100 text-preto"
                    >

                      {/* =================================
                          ID DA BOLSA

                          Link para a consulta detalhada.
                          ================================= */}

                      <td className="px-4 font-semibold">

                        <Link
                          href={`/admin/estoque/consulta/detalhe?id=${encodeURIComponent(
                            bolsa.id
                          )}`}
                          aria-label={`Consultar detalhes da bolsa ${bolsa.id}`}
                          title={`Consultar bolsa ${bolsa.id}`}
                          className="font-semibold text-azul-1 hover:underline"
                        >
                          {bolsa.id}
                        </Link>

                      </td>

                      {/* TIPO SANGUÍNEO */}

                      <td className="px-4 font-semibold">
                        {bolsa.tipoSanguineo}
                      </td>

                      {/* VOLUME */}

                      <td className="px-4 font-semibold">
                        {bolsa.volume}
                      </td>

                      {/* DATA DA COLETA */}

                      <td className="px-4 font-semibold">

                        {formatarData(
                          bolsa.coleta
                        )}

                      </td>

                      {/* VALIDADE */}

                      <td className="px-4 font-semibold">

                        {formatarData(
                          bolsa.validade
                        )}

                      </td>

                    </tr>

                  )
                )}

                {/* NENHUMA BOLSA VINCULADA */}

                {transacao.bolsas.length === 0 && (

                  <tr>

                    <td
                      colSpan={5}
                      className="px-4 py-12 text-gray-600"
                    >
                      Nenhuma bolsa vinculada à transação.
                    </td>

                  </tr>

                )}

              </tbody>

            </table>

          </div>

          {/* INFORMAÇÃO SOBRE CONSULTA DAS BOLSAS */}

          {transacao.bolsas.length > 0 && (

            <p className="mt-3 text-sm text-gray-600">
              Clique no ID de uma bolsa para consultar
              seus detalhes e histórico de movimentações.
            </p>

          )}

        </section>

        {/* ==========================================
            MS2 - ESTOQUE
            Observações da transação

            Exibe as informações registradas
            no momento da criação da transação.

            Para descartes, apresenta o motivo
            informado pelo responsável.
            ========================================== */}

        <section className="mt-14 px-2">

          <h2 className="mb-4 text-xl font-bold text-preto">

            {ehDescarte
              ? "Motivo do descarte / Observações"
              : "Observações"}

          </h2>

          <div className="min-h-[120px] whitespace-pre-wrap break-words rounded-md border border-gray-300 bg-card px-5 py-4 text-sm text-preto">

            {observacoes || (

              <span className="text-gray-500">
                Nenhuma observação registrada.
              </span>

            )}

          </div>

        </section>

        {/* ==========================================
            MENSAGEM DE ERRO
            ========================================== */}

        {erro && (

          <p
            role="alert"
            className="mx-2 mt-6 rounded-md bg-[#F9D4D8] px-4 py-3 font-medium text-red-800"
          >
            {erro}
          </p>

        )}

        {/* ==========================================
            MENSAGEM DE CONFIRMAÇÃO
            ========================================== */}

        {mensagem && (

          <p
            role="status"
            className="mx-2 mt-6 rounded-md bg-card px-4 py-3 font-medium text-azul-1"
          >
            {mensagem}
          </p>

        )}

        {/* ========================================
            MS2 - ESTOQUE
            Botão Voltar padronizado da Bia
            ======================================== */}

        <div className="mt-auto flex justify-end px-2 pt-24">

          <ButtonLink
            href="/admin/estoque/transacoes"
            variante="voltar"
            tamanho="md"
            className="min-w-32"
          >
            Voltar
          </ButtonLink>

        </div>

      </main>

    </div>
  );
}

// ======================================================
// MS2 - ESTOQUE
// Preparar os parâmetros recebidos pela URL
//
// A chave reinicializa os estados da edição quando
// outra transação é consultada.
// ======================================================

function DetalhesTransacaoComParametros() {

  const parametros =
    useSearchParams();

  const id =
    parametros.get("id") ?? "";

  const dataReferencia = useSyncExternalStore(
    inscreverNavegador,
    obterDataHoje,
    obterSnapshotServidor
  );

  if (!dataReferencia) {
    return null;
  }

  return (
    <DetalhesTransacao
      key={`${dataReferencia}:${id}`}
      id={id}
      dataReferencia={dataReferencia}
    />
  );
}

// ======================================================
// MS2 - ESTOQUE
// Suspense necessário para exportação estática
// ======================================================

export default function DetalhesTransacaoPage() {

  return (
    <Suspense fallback={null}>
      <DetalhesTransacaoComParametros />
    </Suspense>
  );
}

// ======================================================
// FIM - DETALHES DA TRANSAÇÃO DO MS2 ESTOQUE
// ======================================================
