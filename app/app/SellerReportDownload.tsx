"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import type { SellerReportData } from "./seller-summary-pdf";
import s from "./seller-home.module.css";

export default function SellerReportDownload({ data }: { data: SellerReportData }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function download() {
    setBusy(true);
    setError("");
    try {
      const [module, logo] = await Promise.all([
        import("./seller-summary-pdf"),
        fetch("/brand/suba-logo.png").then(async (response) =>
          response.ok ? new Uint8Array(await response.arrayBuffer()) : undefined
        ).catch(() => undefined),
      ]);
      const now = new Date();
      const account = data.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60).toLowerCase() || "conta";
      const date = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" }).format(now);
      module.createSellerReport(data, logo, now).save(`suba-pro-verde-reputacao-${account}-${date}.pdf`);
    } catch {
      setError("Não foi possível gerar o PDF. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button type="button" className={`${s.secondaryButton} ${s.exportButton}`} onClick={() => void download()} disabled={busy}>
        <Download size={16} aria-hidden="true" />{busy ? "Gerando PDF..." : "Exportar relatório PDF"}
      </button>
      {error && <p role="alert" className={s.exportError}>{error}</p>}
    </div>
  );
}
