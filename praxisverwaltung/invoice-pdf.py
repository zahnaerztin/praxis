import io
import json
import sys
from pathlib import Path
from unicodedata import normalize
from xml.sax.saxutils import escape

import reportlab
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Flowable, KeepTogether, LongTable, Paragraph, SimpleDocTemplate, Spacer


FONT_DIR = Path(reportlab.__file__).parent / "fonts"
pdfmetrics.registerFont(TTFont("Praxis", str(FONT_DIR / "Vera.ttf")))
pdfmetrics.registerFont(TTFont("PraxisBold", str(FONT_DIR / "VeraBd.ttf")))

TEAL = colors.HexColor("#12685e")
INK = colors.HexColor("#183430")
MUTED = colors.HexColor("#435b55")
LINE = colors.HexColor("#dbe6e1")
PALE = colors.HexColor("#eef5f2")
MARGIN = 45
CONTENT = A4[0] - 2 * MARGIN - 12


class UnsupportedCharacter(Exception):
    pass


def text(value, font="Praxis"):
    value = normalize("NFC", str(value or "")).translate(str.maketrans({"‑": "-", "–": "-", "—": "-", " ": " "}))
    known = pdfmetrics.getFont(font).face.charWidths
    if any(ord(char) not in known and char not in "\r\n\t" for char in value):
        raise UnsupportedCharacter()
    return escape(value).replace("\n", "<br/>")


def style(name, size, leading, *, bold=False, color=INK, align=0):
    return ParagraphStyle(name, fontName="PraxisBold" if bold else "Praxis",
                          fontSize=size, leading=leading, textColor=color, alignment=align)


BODY = style("Body", 9.5, 14)
HANDOUT = style("Handout", 11.5, 16)
SMALL = style("Small", 8.3, 11.6, color=MUTED)
LABEL = style("Label", 8, 11, bold=True, color=TEAL)
LARGE = style("Large", 22, 27, bold=True)
SECTION = style("Section", 12, 16, bold=True)
CELL = style("Cell", 8.1, 11.4)
FIGURE = style("Figure", 8.1, 11.4, align=2)
TOTAL = style("Total", 16, 20, bold=True, align=2)
HEAD = style("Header", 7.7, 10.5, bold=True)
FIGURE_HEAD = style("FigureHeader", 7.7, 10.5, bold=True, align=2)


def para(value, appearance=BODY):
    return Paragraph(text(value, appearance.fontName), appearance)


def useful(table, settings=()):
    table.setStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 0),
        ("RIGHTPADDING", (0, 0), (-1, -1), 8),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        *settings,
    ])
    return table


def amount(cents):
    whole, small = divmod(abs(cents), 100)
    return ("-" if cents < 0 else "") + format(whole, ",").replace(",", ".") + f",{small:02d}"


def euro(cents):
    return amount(cents) + " EUR"


def number(hundredths):
    return f"{hundredths / 100:.2f}".replace(".", ",")


def date(iso):
    return ".".join(reversed(iso.split("-"))) if iso else ""


class PaymentQR(Flowable):
    def __init__(self, matrix):
        super().__init__()
        self.matrix = matrix
        self.width = self.height = 108

    def draw(self):
        unit = self.width / len(self.matrix)
        self.canv.setFillColor(colors.white)
        self.canv.rect(0, 0, self.width, self.height, stroke=0, fill=1)
        self.canv.setFillColor(colors.black)
        path = self.canv.beginPath()
        for index, row in enumerate(self.matrix):
            for column, dark in enumerate(row):
                if dark:
                    path.rect(column * unit, self.height - (index + 1) * unit, unit, unit)
        self.canv.drawPath(path, stroke=0, fill=1)


def payment_lines(sender):
    return [para(label + ": " + sender[key], SMALL) for key, label in
            [("accountHolder", "Kontoinhaber"), ("iban", "IBAN"), ("bic", "BIC")] if sender.get(key)]


def payment_box(payment):
    qr = PaymentQR(payment["matrix"])
    details = [
        para("SEPA-Überweisung", SECTION), Spacer(1, 6),
        para("Kontoinhaber: " + payment["beneficiary"]), para("IBAN: " + payment["iban"]),
    ]
    if payment["bic"]:
        details.append(para("BIC: " + payment["bic"]))
    details += [para("Betrag: " + euro(payment["amount"])), para("Verwendungszweck: " + payment["reference"]),
                Spacer(1, 5), para("Zahlungsstand bei Ausstellung. Bitte prüfen Sie den aktuellen offenen Betrag, falls Sie bereits gezahlt haben oder die Rechnung storniert wurde.", SMALL)]
    return KeepTogether([Spacer(1, 12), useful(LongTable([[details, qr]], colWidths=[CONTENT - qr.width - 8, qr.width + 8]))])


def render_letter(letter):
    output = io.BytesIO()
    pdf = SimpleDocTemplate(output, pagesize=A4, topMargin=46, bottomMargin=48,
                            leftMargin=MARGIN, rightMargin=MARGIN,
                            title=letter["number"] + " " + letter["title"], author=letter["sender"]["name"],
                            invariant=True, lang="de-DE")

    def footer(canvas, document):
        canvas.setStrokeColor(TEAL)
        canvas.line(MARGIN, A4[1] - 31, A4[0] - MARGIN, A4[1] - 31)
        canvas.setFont("Praxis", 8)
        canvas.setFillColor(MUTED)
        canvas.drawString(MARGIN, 28, letter["number"])
        canvas.drawRightString(A4[0] - MARGIN, 28, "Seite " + str(document.page))

    def address(label, data):
        return [para(label, LABEL), para(data["name"], SECTION)] + [
            para(data[key]) for key in ["street", "city", "email"] if data.get(key)
        ]

    items = [
        useful(LongTable([[address("Empfang", letter["recipient"]), address("Zahnarztpraxis", letter["sender"])]],
                         colWidths=[CONTENT * 0.57, CONTENT * 0.43])),
        Spacer(1, 18), para(letter["templateTitle"], LABEL), para(letter["title"], LARGE),
        para(letter["number"] + " · " + date(letter["date"]), SMALL), Spacer(1, 12),
        para("Patientin oder Patient", LABEL), para(letter["patient"]["name"]),
        para("Geburtsdatum: " + date(letter["patient"]["birth"])), Spacer(1, 8),
    ]
    if letter.get("replacementNumber"):
        items += [para("Berichtigte Fassung zu " + letter["replacementNumber"], SMALL), Spacer(1, 8)]
    if letter["templateTitle"] == "Begleitschreiben zur Überweisung":
        items += [para("Begleitschreiben für die mitbehandelnde Praxis. Die Überweisung wird separat ausgestellt.", SMALL), Spacer(1, 8)]
    for label, content in letter["sections"]:
        if content:
            heading = para(label, SECTION)
            heading.keepWithNext = True
            items += [Spacer(1, 10), heading, para(content)]
    items += [Spacer(1, 18), para("In der Praxisakte freigegeben durch " + letter["sender"]["clinician"], SMALL)]
    pdf.build(items, onFirstPage=footer, onLaterPages=footer)
    return output.getvalue()


def render_handout(handout):
    output = io.BytesIO()
    practice = handout["practice"]
    english = handout["language"] == "en"
    label, version_label, page_label, for_label, date_label, issue_label, copy_label = (
        ("Patient information", "Version", "Page", "Prepared for", "Document date", "Issued on", "Related separate document")
        if english else
        ("Patientenunterlage", "Fassung", "Seite", "Für", "Dokumentdatum", "Freigegeben am", "Zugehörige separate Unterlage")
    )
    document_date = (lambda value: value) if english else date
    pdf = SimpleDocTemplate(output, pagesize=A4, topMargin=46, bottomMargin=48,
                            leftMargin=MARGIN, rightMargin=MARGIN, title=label,
                            author=practice["name"], invariant=True, lang="en" if english else "de-DE")

    def footer(canvas, document):
        canvas.setStrokeColor(TEAL)
        canvas.line(MARGIN, A4[1] - 31, A4[0] - MARGIN, A4[1] - 31)
        canvas.setFont("Praxis", 8)
        canvas.setFillColor(MUTED)
        canvas.drawString(MARGIN, 28, label + " · " + version_label + " " + str(handout["version"]))
        canvas.drawRightString(A4[0] - MARGIN, 28, page_label + " " + str(document.page))

    items = [para(practice["name"], SECTION)]
    items += [para(practice[key], SMALL) for key in ("street", "city") if practice[key]]
    items += [
        Spacer(1, 21), para(label, LABEL), para(handout["title"], LARGE),
        para(for_label + " " + handout["patientName"], SECTION),
        para(date_label + " " + document_date(handout["date"]) + " · " + issue_label + " " + document_date(handout["issuedDate"]), SMALL),
        Spacer(1, 13),
    ]
    for block in handout["body"].split("\n\n"):
        if block.strip():
            lines = block.strip().split("\n", 1)
            if len(lines) == 2 and 0 < len(lines[0]) <= 110 and not lines[0].endswith("."):
                heading = para(lines[0], SECTION)
                heading.keepWithNext = True
                items.extend([heading, para(lines[1], HANDOUT), Spacer(1, 10)])
            else:
                items.extend([para(block.strip(), HANDOUT), Spacer(1, 10)])
    if handout["copyLabel"]:
        items.append(para(copy_label + " · " + handout["copyLabel"], SMALL))
    pdf.build(items, onFirstPage=footer, onLaterPages=footer)
    return output.getvalue()


def render_filling_agreement(data):
    mkv = data["mkv"]
    prepared = mkv["prepared"]
    version = str(prepared["version"])
    output = io.BytesIO()
    pdf = SimpleDocTemplate(output, pagesize=A4, topMargin=46, bottomMargin=48,
                            leftMargin=MARGIN, rightMargin=MARGIN,
                            title="Mehrkostenvereinbarung für Füllungen - Fassung " + version,
                            author=prepared["practiceName"], invariant=True, lang="de-DE")

    def footer(canvas, document):
        canvas.setStrokeColor(TEAL)
        canvas.line(MARGIN, A4[1] - 31, A4[0] - MARGIN, A4[1] - 31)
        canvas.setFillColor(MUTED)
        canvas.setFont("Praxis", 8)
        canvas.drawString(MARGIN, 28, "Mehrkostenvereinbarung · Fassung " + version)
        canvas.drawRightString(A4[0] - MARGIN, 28, "Seite " + str(document.page))

    def heading(label):
        result = para(label, SECTION)
        result.keepWithNext = True
        return result

    def grid(rows, widths):
        return useful(LongTable(rows, colWidths=widths, repeatRows=1, splitInRow=1), [
            ("BACKGROUND", (0, 0), (-1, 0), PALE),
            ("LINEBELOW", (0, 0), (-1, 0), 0.8, TEAL),
            ("LINEBELOW", (0, 1), (-1, -1), 0.35, LINE),
            ("LEFTPADDING", (0, 0), (-1, -1), 5),
        ])

    address = lambda label, name, street, city: [para(label, LABEL), para(name, BODY), para(street, SMALL), para(city, SMALL)]
    story = [useful(LongTable([[
        address("Zahnarztpraxis", prepared["practiceName"], prepared["street"], prepared["city"]),
        address("Patientin oder Patient", prepared["patientName"], prepared["patientStreet"], prepared["patientCity"]),
    ]], colWidths=[CONTENT / 2, CONTENT / 2])), Spacer(1, 16),
        para("Mehrkostenvereinbarung", LARGE), para("Füllungsversorgung gemäß § 28 Abs. 2 SGB V", SECTION),
        para("Fassung " + version + " · erstellt am " + date(prepared["date"]), SMALL), Spacer(1, 10),
        para(data["title"], SECTION), Spacer(1, 6),
        para("Das Behandlungsteam hat die zuzahlungsfreie Versorgung erläutert. Die versicherte Person oder ihre Vertretung wählt die unten beschriebene weitergehende Versorgung und übernimmt die dadurch entstehenden Mehrkosten. Die Beträge sind voraussichtlich."),
        Spacer(1, 12), heading("Vergleichbare Kassenversorgung"), para(data["standard"]), Spacer(1, 6)]

    rows = [[para(value, HEAD) for value in ["Zahn", "Flächen", "BEMA"]] +
            [para(value, FIGURE_HEAD) for value in ["Punkte", "Kassenanteil"]]]
    for base in mkv["baselines"]:
        rows.append([para(base["tooth"], CELL), para(base["surfaces"], CELL), para(base["bema"], CELL),
                     para(base["points"], FIGURE), para(euro(base["credit"]), FIGURE)])
    story += [grid(rows, [45, 70, 65, 75, CONTENT - 255]), Spacer(1, 12),
              heading("Gewählte Versorgung"), para(data["body"]), Spacer(1, 6)]
    rows = [[para(value, HEAD) for value in ["Zahn", "Leistung"]] +
            [para(value, FIGURE_HEAD) for value in ["Anzahl", "Faktor", "Betrag"]]]
    for item in mkv["items"]:
        description = " · ".join(str(item.get(key) or "") for key in ("type", "code", "description") if item.get(key))
        if item.get("reason"):
            description += "\nBegründung: " + item["reason"]
        rows.append([para(item.get("tooth"), CELL), para(description, CELL), para(number(item["quantity"]), FIGURE),
                     para(number(item["factor"]), FIGURE), para(euro(item["amount"]), FIGURE)])
    story += [grid(rows, [40, CONTENT - 40 - 48 - 48 - 85, 48, 48, 85]),
              KeepTogether([Spacer(1, 12),
                            para("Voraussichtliche Kosten der gewählten Versorgung: " + euro(data["amount"])),
                            para("Abzüglich Kassenanteil: " + euro(data["subsidy"])), Spacer(1, 8),
                            para("Voraussichtliche Mehrkosten: " + euro(data["amount"] - data["subsidy"]), TOTAL)])]
    signature_line = "__________________________________________________________"
    signatures = [Spacer(1, 16), para("Unterschriften", SECTION),
                  para("Ort und Datum: " + signature_line), Spacer(1, 18), para(signature_line),
                  para("Versicherte Person oder Vertretung: " + prepared["signer"], SMALL)]
    if prepared.get("representation"):
        signatures.append(para("Vertretungsgrundlage: " + prepared["representation"], SMALL))
    signatures += [Spacer(1, 18), para(signature_line), para("Zahnärztin oder Zahnarzt: " + prepared["dentist"], SMALL),
                   Spacer(1, 18), para(signature_line),
                   para("Patientin oder Patient (falls von der unterschreibenden versicherten Person abweichend)", SMALL)]
    story.append(KeepTogether(signatures))
    pdf.build(story, onFirstPage=footer, onLaterPages=footer)
    return output.getvalue()


def render(payload):
    if payload.get("fillingAgreement"):
        return render_filling_agreement(payload["fillingAgreement"])
    if payload.get("handout"):
        return render_handout(payload["handout"])
    if payload.get("letter"):
        return render_letter(payload["letter"])
    notice = payload.get("paymentNotice")
    invoice = notice or payload["invoice"]
    cancellation = payload.get("cancellation")
    annexes = payload.get("annexes", [])
    payment = payload.get("payment")
    output = io.BytesIO()
    document_number = cancellation["number"] if cancellation else invoice["number"]
    title = (notice["title"] + " " if notice else "Stornobeleg " if cancellation else "Rechnung ") + document_number
    pdf = SimpleDocTemplate(output, pagesize=A4, topMargin=46, bottomMargin=48,
                            leftMargin=MARGIN, rightMargin=MARGIN, title=title,
                            author=invoice["sender"]["name"], invariant=True, lang="de-DE")

    def page_margins(canvas, document):
        width, height = A4
        canvas.setStrokeColor(TEAL)
        canvas.setLineWidth(2)
        canvas.line(MARGIN, height - 31, width - MARGIN, height - 31)
        canvas.setStrokeColor(LINE)
        canvas.setLineWidth(0.65)
        canvas.line(MARGIN, 39, width - MARGIN, 39)
        canvas.setFillColor(MUTED)
        canvas.setFont("Praxis", 8)
        canvas.drawString(MARGIN, 26, title)
        canvas.drawRightString(width - MARGIN, 26, f"Seite {document.page}")

    def address(label, party):
        return [para(label, LABEL), Spacer(1, 4), para(party.get("name"), SECTION),
                para(party.get("street")), para(party.get("city"))]

    story = [
        useful(LongTable([[address("Rechnungsempfang", invoice["recipient"]), address("Zahnarztpraxis", invoice["sender"])]],
                         colWidths=[CONTENT * 0.57, CONTENT * 0.43])),
        Spacer(1, 20),
        para(title, LARGE),
        Spacer(1, 8),
        para(("Dokumentdatum " + date(notice["date"]) if notice else
              "Stornodatum " + date(cancellation["date"]) if cancellation else "Rechnungsdatum " + date(invoice["date"])), SMALL),
    ]
    if notice:
        story += [Spacer(1, 16), para(f"Unsere Rechnung {notice['invoiceNumber']} vom {date(notice['invoiceDate'])} "
                                       "weist nach den bis zum Ausstellungsdatum erfassten Zahlungen einen offenen Betrag aus."),
                  Spacer(1, 12), para("Rechnungsbetrag  " + euro(notice["amount"])),
                  para("Erfasste Zahlungen nach Rückzahlungen  " + euro(notice["net"])),
                  Spacer(1, 10), para("Offener Betrag  " + euro(notice["open"]), TOTAL),
                  Spacer(1, 14), para("Bitte begleichen Sie den offenen Betrag bis zum " + date(notice["deadline"]) + "."),
                  para("Geben Sie bei einer Überweisung bitte die Rechnungsnummer " + notice["invoiceNumber"] + " an.")]
        if payment:
            story.append(payment_box(payment))
        else:
            story.extend(payment_lines(notice["sender"]))
        story += [Spacer(1, 12), para("Falls Sie inzwischen gezahlt haben oder Rückfragen zur Rechnung haben, melden Sie sich bitte bei uns.")]
    elif cancellation:
        story += [Spacer(1, 12), para(f"Aufhebung der Rechnung {invoice['number']} vom {date(invoice['date'])}."),
                  Spacer(1, 10), para("Grund der Berichtigung", SECTION), para(cancellation["reason"]),
                  Spacer(1, 13), para("Stornobetrag  " + euro(-invoice["amount"]), TOTAL)]
    else:
        if invoice.get("due"):
            story.append(para("Zahlungsziel " + date(invoice["due"]), SMALL))
        if invoice.get("replacementOf"):
            previous = invoice["replacementOf"]
            story.append(para(f"Ersatz für Rechnung {previous['number']} mit Stornobeleg {previous['cancellationNumber']}", SMALL))
        story.append(Spacer(1, 14))
        rows = [[para(value, HEAD) for value in ["Datum", "Leistung / Zahnregion", "Anzahl", "Satz (EUR)", "Faktor", "Betrag (EUR)"]]]
        reasons = []
        for index, item in enumerate(invoice["items"], start=1):
            description = " | ".join(x for x in (item["type"], item.get("code") if not item["type"].endswith(" analog") else "",
                                                    " ".join(item["description"].split())) if x)
            lines = [description]
            if item.get("completion") == "Teilleistung":
                lines.append("T – Teilleistung" + (" zu " + item["type"] + " " + item["partialBasis"] if item.get("partialBasis") else ""))
            if item.get("tooth"):
                lines.append("Zahn / Region: " + item["tooth"])
            if item.get("minutes"):
                lines.append(f"Dokumentierte Dauer je Leistung: {item['minutes']} Minuten")
            if item.get("reason"):
                lines.append(f"Begründung zu Position {index}")
                reasons.append((index, item))
            rows.append([para(date(item["date"]), CELL), para("\n".join(lines), CELL), para(number(item["quantity"]), FIGURE),
                         para(amount(item["fee"]), FIGURE), para(number(item["factor"]), FIGURE), para(amount(item["amount"]), FIGURE)])
        widths = [66, CONTENT - 66 - 43 - 65 - 48 - 80, 43, 65, 48, 80]
        story.append(useful(LongTable(rows, colWidths=widths, repeatRows=1), [
            ("BACKGROUND", (0, 0), (-1, 0), PALE),
            ("LINEBELOW", (0, 0), (-1, 0), 0.8, TEAL),
            ("LINEBELOW", (0, 1), (-1, -1), 0.35, LINE),
            ("LEFTPADDING", (0, 0), (-1, -1), 5),
        ]))
        if invoice.get("mkv"):
            agreement = invoice["mkv"]
            story += [Spacer(1, 12), para("Mehrkostenvereinbarung", SECTION),
                      para("Kosten der gewählten Versorgung: " + euro(agreement["gross"]))]
            for item in agreement["baselines"]:
                story.append(para(f"Abzüglich Kassenanteil BEMA {item['bema']}, Zahn {item['tooth']}: {euro(item['credit'])}"))
        if invoice.get("hkpBilling"):
            billing = invoice["hkpBilling"]
            direct = billing["mode"] == "direct"
            story += [Spacer(1, 12), para(("Zahnersatz · Teilrechnung · " if billing.get("partialReview") else "Zahnersatz · ") +
                                       ("Direktabrechnung" if direct else "Eigenanteil"), SECTION),
                      para(("Behandlungsabbruch: " if billing.get("partialReview") else "Behandlungsabschluss: ") + date(billing["completed"])),
                      para("Gesamtkosten der erbrachten Versorgung: " + euro(billing["gross"]))]
            if direct:
                story += [para(("Geprüfter Teilzuschuss" if billing.get("partialReview") else "Festzuschuss laut Bescheid") + " zur Beantragung bei der Krankenkasse: " + euro(billing["funding"])),
                          para("Für die Auszahlung reichen Sie den beigefügten Vordruck 3e zusammen mit der Rechnung bei Ihrer Krankenkasse ein.")]
            elif billing.get("partialReview"):
                story.append(para("Abzüglich geprüfter Teilzuschuss: " + euro(billing["credit"])))
            elif billing.get("repairWaiver"):
                story.append(para("Abzüglich anrechenbarer Festzuschuss: " + euro(billing["credit"])))
            elif billing.get("coveredCost") is not None:
                story += [para("Festzuschuss laut Bescheid: " + euro(billing["funding"])),
                          para("Abzüglich nachgewiesene Kostenübernahme: " + euro(billing["credit"]))]
            elif billing["credit"] < billing["funding"]:
                story += [para("Festzuschuss laut Bescheid: " + euro(billing["funding"])),
                          para("Abzüglich anrechenbarer Festzuschuss: " + euro(billing["credit"]))]
            else:
                story.append(para("Abzüglich Festzuschuss laut Bescheid: " + euro(billing["credit"])))
            if not direct and invoice["amount"] == 0:
                story.append(para("Für diese Rechnung fällt kein Eigenanteil an."))
        story.append(KeepTogether([Spacer(1, 12), para("Gesamtbetrag  " + euro(invoice["amount"]), TOTAL)]))
        for offset, (index, item) in enumerate(reasons):
            block = [Spacer(1, 12 if offset == 0 else 7)]
            if offset == 0:
                block.append(para("Positionsbezogene Begründungen", SECTION))
            block.extend([para(f"Position {index} - {date(item['date'])}", LABEL), para(" ".join(item["reason"].split()))])
            story.append(KeepTogether(block))
        if invoice.get("body"):
            story += [Spacer(1, 12), para(invoice["body"])]
        if payment:
            story.append(payment_box(payment))
        elif invoice["amount"] > 0 and invoice["sender"].get("iban"):
            story += [Spacer(1, 12), *payment_lines(invoice["sender"])]
        if invoice["sender"].get("tax"):
            story += [Spacer(1, 8), para("Steuernummer: " + invoice["sender"]["tax"], SMALL)]
        if annexes:
            title_and_first = [Spacer(1, 12), para("Anlagen", SECTION), para(annexes[0])]
            story.append(KeepTogether(title_and_first))
            story.extend(para(item) for item in annexes[1:])
    pdf.build(story, onFirstPage=page_margins, onLaterPages=page_margins)
    return output.getvalue()


if __name__ == "__main__":
    try:
        sys.stdout.buffer.write(render(json.loads(sys.stdin.buffer.read())))
    except UnsupportedCharacter:
        sys.stderr.write("unsupported-character")
        raise SystemExit(2)
