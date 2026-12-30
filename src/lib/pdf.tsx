import "server-only";
import { Document, Font, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import path from "node:path";
import { documentTypes } from "./documents";
import { formatMoney } from "./money";
import { longDate, type Snapshot } from "./snapshot";

// Inter Tight sets everything typed by a person: it has ₦ and accented names (ọ, ẹ, ṣ).
// Outfit is only used for the fixed headings, which it covers.
const font = (file: string) => path.join(process.cwd(), "src/assets/fonts", file);
Font.register({ family: "Body", src: font("InterTight-Regular.ttf") });
Font.register({ family: "Display", src: font("Outfit-Medium.ttf") });
Font.registerHyphenationCallback((word) => [word]);

const ink = "#1b1512", brand = "#b93d0a", muted = "#7a706a", rule = "#e6ded3", paper = "#fbf7ef";
const margin = 52;

const styles = StyleSheet.create({
  page: { paddingTop: 58, paddingBottom: 70, paddingHorizontal: margin, fontFamily: "Body", fontSize: 10, color: ink },
  edge: { position: "absolute", top: 0, left: 0, right: 0, height: 7, backgroundColor: ink },
  masthead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 40 },
  house: { fontFamily: "Display", fontSize: 13, color: ink },
  kind: { fontFamily: "Display", fontSize: 8, letterSpacing: 1.6, color: brand },
  draft: { color: "#b91c1c", fontSize: 9, letterSpacing: 1, marginBottom: 14 },
  title: { fontSize: 30, lineHeight: 1.15, letterSpacing: -0.6, marginBottom: 8 },
  lede: { fontSize: 11, color: muted, marginBottom: 26 },
  facts: { flexDirection: "row", borderTopWidth: 1, borderBottomWidth: 1, borderColor: rule, paddingVertical: 12, marginBottom: 14 },
  fact: { flex: 1, paddingRight: 10 },
  label: { fontFamily: "Display", fontSize: 7, letterSpacing: 1.2, color: muted, marginBottom: 3 },
  section: { flexDirection: "row", marginTop: 24 },
  number: { width: 30, fontFamily: "Display", fontSize: 9, color: brand, paddingTop: 3 },
  content: { flex: 1 },
  itemText: { flex: 1, fontSize: 10, lineHeight: 1.6 },
  heading: { fontFamily: "Display", fontSize: 14, lineHeight: 1.3, marginBottom: 7 },
  paragraph: { marginBottom: 6, fontSize: 10, lineHeight: 1.6 },
  item: { flexDirection: "row", marginBottom: 4 },
  dot: { width: 4, height: 4, backgroundColor: brand, marginTop: 6, marginRight: 9 },
  investment: { marginTop: 30, backgroundColor: ink, borderRadius: 8, padding: 22, color: "#ffffff" },
  price: { fontSize: 28, lineHeight: 1.2, marginTop: 2 },
  investmentNote: { color: "#d8cfc7", marginTop: 8 },
  terms: { marginTop: 22, backgroundColor: paper, borderRadius: 8, padding: 18 },
  footer: { position: "absolute", bottom: 30, left: margin, right: margin, flexDirection: "row", justifyContent: "space-between", borderTopWidth: 1, borderColor: rule, paddingTop: 9, fontSize: 8, color: muted },
});

/** Lines starting "- " become a list; the rest stay paragraphs. */
function Body({ text }: { text: string }) {
  return text.split("\n").filter((line) => line.trim()).map((line, i) =>
    /^\s*[-•*]\s+/.test(line) ? (
      <View key={i} style={styles.item} wrap={false}>
        <View style={styles.dot} />
        <Text style={styles.itemText}>{line.replace(/^\s*[-•*]\s+/, "")}</Text>
      </View>
    ) : (
      <Text key={i} style={styles.paragraph}>{line}</Text>
    ),
  );
}

export function renderPdf(s: Snapshot, { issuedOn, draft = false }: { issuedOn: string; draft?: boolean }) {
  const label = documentTypes[s.doc_type].label;
  const price = s.price_amount === null ? "To be confirmed" : formatMoney(Number(s.price_amount), s.currency ?? "NGN");
  const facts = [
    ["PREPARED BY", s.salesperson_name],
    ["ISSUED", longDate(issuedOn)],
    ["VALID UNTIL", longDate(s.valid_until)],
    ["TIMELINE", s.proposed_timeline ?? "To be confirmed"],
  ];

  return renderToBuffer(
    <Document title={`${label} for ${s.company_name}`} author="Koya Talent">
      <Page size="A4" style={styles.page}>
        <View style={styles.edge} fixed />
        <View style={styles.footer} fixed>
          <Text>Koya Talent · {label} for {s.company_name}</Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
        <View style={styles.masthead}>
          <Text style={styles.house}>Koya Talent</Text>
          <Text style={styles.kind}>{label.toUpperCase()}</Text>
        </View>

        {draft && <Text style={styles.draft}>DRAFT: NOT APPROVED, NOT FOR THE CLIENT</Text>}
        <Text style={styles.title}>{s.company_name}</Text>
        <Text style={styles.lede}>Prepared for {s.client_name}</Text>
        <View style={styles.facts}>
          {facts.map(([name, value]) => (
            <View key={name} style={styles.fact}>
              <Text style={styles.label}>{name}</Text>
              <Text>{value}</Text>
            </View>
          ))}
        </View>

        {s.sections.map((section, i) => (
          // minPresenceAhead stops a heading being stranded at the foot of a page.
          <View key={section.key} style={styles.section} wrap={section.body.length > 900} minPresenceAhead={60}>
            <Text style={styles.number}>{String(i + 1).padStart(2, "0")}</Text>
            <View style={styles.content}>
              <Text style={styles.heading}>{section.title}</Text>
              <Body text={section.body} />
            </View>
          </View>
        ))}

        <View style={styles.investment} wrap={false}>
          <Text style={[styles.label, { color: "#e8702e" }]}>INVESTMENT</Text>
          <Text style={styles.price}>{price}</Text>
          {s.pricing_notes && <Text style={styles.investmentNote}>{s.pricing_notes}</Text>}
          <Text style={styles.investmentNote}>This price holds until {longDate(s.valid_until)}.</Text>
        </View>

        <View style={styles.terms} wrap={false}>
          <Text style={styles.label}>TERMS</Text>
          <Text style={styles.paragraph}>{s.terms}</Text>
          <Text style={{ marginTop: 8, color: muted }}>Questions or changes? Reply to our email and {s.salesperson_name} will help.</Text>
        </View>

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
