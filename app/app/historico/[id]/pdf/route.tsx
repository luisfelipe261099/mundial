import { renderToBuffer } from "@react-pdf/renderer";
import { requireClientId } from "@/lib/auth";
import { getOrdem } from "@/lib/client-data";
import { getOrdemParaPdf } from "@/lib/admin-data";
import { registerPdfAssets, getLogoDataUri, carregarFotos } from "../../../../oficina/ordens/[id]/pdf/assets";
import { ServiceOrderPDF } from "../../../../oficina/ordens/[id]/pdf/document";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// slug seguro para o nome do arquivo (remove acentos e caracteres especiais)
function slug(v: string) {
  return v
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// PDF da OS para o cliente: mesmo documento da oficina, mas só para OS do próprio cliente.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const clientId = await requireClientId(); // Route Handlers não herdam o layout — protege explicitamente.
  const { id } = await params;

  // Garante que a OS pertence a quem está logado antes de gerar qualquer coisa.
  const minha = await getOrdem(id, clientId);
  if (!minha) return new Response("Ordem de serviço não encontrada", { status: 404 });

  const os = await getOrdemParaPdf(id);
  if (!os) return new Response("Ordem de serviço não encontrada", { status: 404 });

  registerPdfAssets();
  const geradoEm = new Date().toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
    timeStyle: "short",
  });
  const fotos = await carregarFotos(os.vistoria?.fotos ?? []);

  const pdf = await renderToBuffer(
    <ServiceOrderPDF os={os} logo={getLogoDataUri()} geradoEm={geradoEm} fotos={fotos} />
  );

  // "inline": no iPhone (Safari e app instalado na tela inicial) abre o visualizador
  // de PDF com o botão de compartilhar/salvar; "attachment" costuma falhar ali.
  const filename = `${os.id}-${slug(os.cliente)}.pdf`;
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
