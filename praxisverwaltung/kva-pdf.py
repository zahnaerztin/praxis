import importlib.util
import io
import json
import sys
from pathlib import Path

from reportlab.lib.pagesizes import A4
from reportlab.platypus import KeepTogether, LongTable, SimpleDocTemplate, Spacer


spec = importlib.util.spec_from_file_location("invoice_pdf", Path(__file__).with_name("invoice-pdf.py"))
pdf_helpers = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pdf_helpers)

MARGIN, CONTENT = pdf_helpers.MARGIN, pdf_helpers.CONTENT
TEAL, MUTED, LINE, PALE = pdf_helpers.TEAL, pdf_helpers.MUTED, pdf_helpers.LINE, pdf_helpers.PALE
LABEL, SECTION, LARGE = pdf_helpers.LABEL, pdf_helpers.SECTION, pdf_helpers.LARGE
SMALL, HEAD, CELL, FIGURE, TOTAL = pdf_helpers.SMALL, pdf_helpers.HEAD, pdf_helpers.CELL, pdf_helpers.FIGURE, pdf_helpers.TOTAL
para, useful, euro, amount, number, date = (pdf_helpers.para, pdf_helpers.useful, pdf_helpers.euro,
                                             pdf_helpers.amount, pdf_helpers.number, pdf_helpers.date)


def render(data):
    issued = data["issued"]
    notice = data["kind"] == "notice"
    reference = issued.get("reference") or "Kostenvoranschlag"
    heading = "Mitteilung zu den voraussichtlichen Laborkosten" if notice else "Kostenvoranschlag"
    pdf_helpers.text(reference)
    output = io.BytesIO()
    document = SimpleDocTemplate(output, pagesize=A4, topMargin=46, bottomMargin=48,
                                 leftMargin=MARGIN, rightMargin=MARGIN, title=heading,
                                 author=issued["sender"]["name"], invariant=True, lang="de-DE")

    def footer(canvas, doc):
        canvas.setStrokeColor(TEAL)
        canvas.setLineWidth(1)
        canvas.line(MARGIN, A4[1] - 31, A4[0] - MARGIN, A4[1] - 31)
        canvas.setStrokeColor(LINE)
        canvas.line(MARGIN, 39, A4[0] - MARGIN, 39)
        canvas.setFillColor(MUTED)
        canvas.setFont("Praxis", 8)
        canvas.drawString(MARGIN, 26, reference)
        canvas.drawRightString(A4[0] - MARGIN, 26, "Seite " + str(doc.page))

    def address(label, party):
        return [para(label, LABEL), Spacer(1, 4), para(party["name"], SECTION),
                para(party.get("street")), para(party.get("city"))]

    story = [useful(LongTable([[address("Empfang / zahlungspflichtige Person", issued["recipient"]),
                                 address("Zahnarztpraxis", issued["sender"])]],
                              colWidths=[CONTENT * .57, CONTENT * .43])),
             Spacer(1, 20), para(heading, LARGE), Spacer(1, 6),
             para(data["title"], SECTION),
             para(reference + " · Fassung " + str(issued["version"]) + " · Ausgestellt am " + date(issued["date"]), SMALL),
             Spacer(1, 10), para("Behandelte Person", LABEL), para(issued["patient"]["name"])]

    if notice:
        forecast = data["forecast"]
        previous_labor = euro(data["labAmount"]) if data.get("lab") else "Keine Laborkosten veranschlagt"
        story += [Spacer(1, 16), para("Neue Kalkulation vom " + date(forecast["date"]), SECTION),
                  Spacer(1, 6), para("Bisher geschätzte Laborkosten: " + previous_labor),
                  para("Aktuell geschätzte Laborkosten: " + euro(forecast["amount"])),
                  Spacer(1, 10), para("Aktuell erwartete Gesamtkosten: " +
                                     euro(data["amount"] - data["labAmount"] + forecast["amount"]), TOTAL),
                  Spacer(1, 5), para("Bei übrigen Positionen gemäß Kostenvoranschlag", SMALL),
                  Spacer(1, 14), para("Grund der Änderung", SECTION), para(forecast.get("reason"))]
    else:
        story += [Spacer(1, 14), para("Geplante Behandlung", SECTION), para(data["body"]),
                  Spacer(1, 14), para("Voraussichtliche Kosten", SECTION), Spacer(1, 4)]
        rows = [[para(value, HEAD) for value in ["Leistung / Zahnregion", "Anzahl", "Einfacher Satz / Einzelbetrag", "Faktor", "Betrag"]]]
        for item in data["items"]:
            description = " | ".join(str(value) for value in (item["type"], item.get("code"), item.get("description")) if value)
            if item.get("tooth"):
                description += "\nZahn / Region: " + item["tooth"]
            rows.append([para(description, CELL), para(number(item["quantity"]), FIGURE),
                         para(euro(item["fee"]), FIGURE), para(number(item["factor"]), FIGURE), para(euro(item["amount"]), FIGURE)])
        widths = [CONTENT - 44 - 88 - 43 - 80, 44, 88, 43, 80]
        story.append(useful(LongTable(rows, colWidths=widths, repeatRows=1, splitInRow=1), [
            ("BACKGROUND", (0, 0), (-1, 0), PALE), ("LINEBELOW", (0, 0), (-1, 0), .8, TEAL),
            ("LINEBELOW", (0, 1), (-1, -1), .3, LINE),
        ]))
        story += [Spacer(1, 5), para("Bei Gebührenpositionen kann die Berechnung wegen der Rundung vom ausgewiesenen einfachen Satz abweichen.", SMALL)]
        if data.get("lab"):
            story += [Spacer(1, 10), para("Labor: " + data["lab"]["name"]),
                      para("Herstellungsort: " + data["lab"]["place"]),
                      para("Geschätzte Laborkosten: " + euro(data["labAmount"]))]
        story.append(KeepTogether([Spacer(1, 12), para("Voraussichtliche Gesamtkosten  " + euro(data["amount"]), TOTAL)]))

    document.build(story, onFirstPage=footer, onLaterPages=footer)
    return output.getvalue()


if __name__ == "__main__":
    try:
        sys.stdout.buffer.write(render(json.loads(sys.stdin.buffer.read())))
    except pdf_helpers.UnsupportedCharacter:
        sys.stderr.write("unsupported-character")
        raise SystemExit(2)
