import { inflateSync } from "node:zlib";
// Descobre o tipo VERDADEIRO de um arquivo olhando os primeiros bytes dele.
// O tipo que o navegador informa ao enviar pode ser mentira; estes bytes não.
//
// Retorna "image/jpeg", "image/png", "application/pdf" ou null (tipo não permitido).
export function detectarTipoPeloConteudo(inicio) {
  if (inicio.length >= 3 && inicio[0] === 0xff && inicio[1] === 0xd8 && inicio[2] === 0xff) {
    return "image/jpeg";
  }

  const assinaturaPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (inicio.length >= 8 && inicio.subarray(0, 8).equals(assinaturaPng)) {
    return "image/png";
  }

  if (inicio.length >= 5 && inicio.subarray(0, 5).toString("latin1") === "%PDF-") {
    return "application/pdf";
  }

  return null;
}

// PDF pode carregar programas (JavaScript), abrir comandos do computador (Launch) ou esconder
// outros arquivos dentro dele. Procuramos esses recursos no conteúdo e recusamos o arquivo.
// É uma proteção extra (não prende PDFs muito disfarçados): por isso o PDF também é entregue com
// "nosniff" e só para quem tem login e pode ver a ideia.
const RECURSOS_PERIGOSOS_DE_PDF = /\/(JavaScript|JS|Launch|EmbeddedFile|RichMedia|XFA)(?![A-Za-z0-9])/;

const decodificarNomes = (t) =>
  t.replace(/#([0-9A-Fa-f]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));

/**
 * Procura recursos perigosos (JavaScript, Launch, arquivos embutidos...) em um PDF.
 *
 * Os dados dentro de "stream...endstream" (imagens, fontes, texto comprimido) são binários e
 * podiam, por acaso, formar a sequência "/JS" e barrar PDFs normais. Por isso o corpo desses
 * streams é ignorado, EXCETO os "object streams" (/ObjStm), onde um PDF malicioso poderia
 * esconder ações: esses são descomprimidos e examinados.
 */
export function pdfTemConteudoAtivo(buffer) {
  const bruto = buffer.toString("latin1");
  let visivel = "";
  let extras = "";
  let pos = 0;
  const re = /stream\r?\n/g;
  let m;
  while ((m = re.exec(bruto)) !== null) {
    const inicio = m.index;
    const fimDados = bruto.indexOf("endstream", re.lastIndex);
    const fim = fimDados === -1 ? bruto.length : fimDados;
    visivel += bruto.slice(pos, inicio);
    const dicionario = bruto.slice(Math.max(pos, inicio - 600), inicio);
    const ehObjStm = /\/ObjStm/.test(decodificarNomes(dicionario.slice(dicionario.lastIndexOf("obj"))));
    if (ehObjStm) {
      const dados = buffer.subarray(re.lastIndex, fim);
      try {
        extras += "\n" + inflateSync(dados, { maxOutputLength: 20 * 1024 * 1024 }).toString("latin1");
      } catch {
        extras += "\n" + dados.toString("latin1"); // sem compressão (ou corrompido)
      }
    }
    pos = fim;
    re.lastIndex = Math.max(re.lastIndex, fim);
  }
  visivel += bruto.slice(pos);

  return RECURSOS_PERIGOSOS_DE_PDF.test(decodificarNomes(visivel + extras));
}
