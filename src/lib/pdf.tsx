import "server-only";
import { Document, Font, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import path from "node:path";
import { documentTypes } from "./documents";
import { blocks, longDate, type Snapshot } from "./snapshot";

// DejaVu has the naira sign; the built-in PDF fonts do not.
const font = (file: string) => path.join(process.cwd(), "src/assets/fonts", file);
Font.register({
  family: "DejaVu",
  fonts: [{ src: font("DejaVuSans.ttf") }, { src: font("DejaVuSans-Bold.ttf"), fontWeight: "bold" }],
});
Font.registerHyphenationCallback((word) => [word]);

const styles = StyleSheet.create({
  page: { padding: 56, fontFamily: "DejaVu", fontSize: 10, lineHeight: 1.5, color: "#171717" },
  title: { fontSize: 20, fontWeight: "bold", lineHeight: 1.25, marginBottom: 10 },
  meta: { color: "#555555" },
  heading: { fontSize: 12, fontWeight: "bold", marginTop: 16, marginBottom: 4 },
  draft: { color: "#b91c1c", fontWeight: "bold", marginBottom: 12 },
  footer: { position: "absolute", bottom: 28, left: 56, right: 56, fontSize: 8, color: "#777777", textAlign: "center" },
});

export function renderPdf(s: Snapshot, { issuedOn, draft = false }: { issuedOn: string; draft?: boolean }) {
  const label = documentTypes[s.doc_type].label;
  return renderToBuffer(
    <Document title={`${label} for ${s.company_name}`} author="Koya Talent">
      <Page size="A4" style={styles.page}>
        {draft && <Text style={styles.draft}>DRAFT: not approved, not for the client</Text>}
        <Text style={styles.title}>{label} for {s.company_name}</Text>
        <Text style={styles.meta}>Prepared for {s.client_name} by {s.salesperson_name}, Koya Talent</Text>
        <Text style={styles.meta}>Date: {longDate(issuedOn)}</Text>
        {blocks(s).map((block) => (
          <View key={block.title}>
            {/* minPresenceAhead stops a heading being stranded at the foot of a page. */}
            <Text style={styles.heading} minPresenceAhead={40}>{block.title}</Text>
            <Text>{block.body}</Text>
          </View>
        ))}
        <Text style={styles.footer} fixed render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
      </Page>
    </Document>,
  );
}

export const pdfResponse = (pdf: Buffer, name: string) =>
  new Response(new Uint8Array(pdf), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `inline; filename="${name.replace(/[^a-z0-9]+/gi, "-")}.pdf"`,
      "cache-control": "no-store",
    },
  });
