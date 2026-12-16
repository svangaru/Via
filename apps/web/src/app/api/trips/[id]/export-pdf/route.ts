import { NextResponse } from "next/server";
import PDFDocument from "pdfkit";
import { requireUserId, HttpError } from "@/server/session";
import { loadOwnedTrip } from "@/server/trips";
import { loadActiveItinerary } from "@via/db/persist";
import { dbToTripInput } from "@via/db/trip-mapping";
import type { Itinerary } from "@via/core/itinerary/schema";
import type { TripInput } from "@via/core/types";

export const dynamic = "force-dynamic";
// pdfkit needs Node APIs (streams, fs for its built-in font metrics).
export const runtime = "nodejs";

/** GET /api/trips/[id]/export-pdf — downloads the active itinerary as a PDF. Owner only. */
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  try {
    const userId = await requireUserId();
    const trip = await loadOwnedTrip(userId, params.id);
    if (!trip) throw new HttpError(404, "Trip not found");

    const active = await loadActiveItinerary(params.id);
    if (!active) throw new HttpError(404, "No itinerary to export");

    const t = dbToTripInput(trip, trip.preferences);
    const pdf = await renderPdf(t, active.days);
    const filename = `${t.countries[0] ?? "trip"}-${t.startDate}.pdf`;

    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    if (err instanceof HttpError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("[export-pdf] Error:", err);
    return NextResponse.json({ error: "Failed to generate PDF" }, { status: 500 });
  }
}

/** Renders the itinerary into a PDF buffer (pdfkit emits a Node stream; collect it). */
function renderPdf(t: TripInput, days: Itinerary): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument();
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc.fontSize(24).font("Helvetica-Bold").text("Your Itinerary", { align: "center" });
    doc.moveDown(0.5);
    doc.fontSize(12).font("Helvetica");
    doc.text(`${t.countries.join(", ")} · ${t.startDate} to ${t.endDate}`, { align: "center" });
    doc.text(
      `${days.length} days · ${t.groupSize} traveler${t.groupSize > 1 ? "s" : ""}`,
      { align: "center" },
    );
    doc.moveDown(1);

    days.forEach((day, idx) => {
      if (idx > 0) doc.addPage();

      doc.fontSize(16).font("Helvetica-Bold").text(`Day ${day.day_number}: ${day.city}`);
      doc.fontSize(10).font("Helvetica").fillColor("#666666").text(`${day.date} · ${day.day_theme}`);
      doc.fillColor("#000000");
      doc.moveDown(0.5);

      for (const [label, slot] of [
        ["Morning", day.morning],
        ["Afternoon", day.afternoon],
        ["Evening", day.evening],
      ] as const) {
        doc.fontSize(11).font("Helvetica-Bold").text(`${label}: ${slot.activity}`);
        doc.fontSize(10).font("Helvetica").text(slot.location, { indent: 20 });
        if (slot.tips) doc.text(slot.tips, { indent: 20 });
        doc.moveDown(0.3);
      }

      if (day.local_tip) {
        doc.moveDown(0.3);
        doc.fontSize(10).font("Helvetica-Oblique").text(`Tip: ${day.local_tip}`);
      }
      doc.moveDown(0.3);
      doc.fontSize(10).font("Helvetica").text(`Est. cost: $${day.daily_total_cost_usd.toFixed(2)}`);
    });

    doc.end();
  });
}
