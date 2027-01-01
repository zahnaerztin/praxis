"""Additional patient-friendly practice information; never an official 3c/3d."""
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
from reportlab.platypus import KeepTogether, LongTable, Paragraph, SimpleDocTemplate, Spacer, TableStyle

FONT_DIR = Path(reportlab.__file__).parent / 'fonts'
pdfmetrics.registerFont(TTFont('HkpSupplement', str(FONT_DIR / 'Vera.ttf')))
pdfmetrics.registerFont(TTFont('HkpSupplementBold', str(FONT_DIR / 'VeraBd.ttf')))
INK = colors.HexColor('#173b35')
BODY = ParagraphStyle('body', fontName='HkpSupplement', fontSize=10.2, leading=15, textColor=INK, spaceAfter=7)
HEAD = ParagraphStyle('heading', parent=BODY, fontName='HkpSupplementBold', fontSize=13, leading=18, spaceBefore=11, keepWithNext=True)
TITLE = ParagraphStyle('title', parent=BODY, fontName='HkpSupplementBold', fontSize=21, leading=26, spaceAfter=8, keepWithNext=True)
SMALL = ParagraphStyle('small', parent=BODY, fontSize=8.5, leading=12)
NOTICE = ParagraphStyle('notice', parent=BODY, fontName='HkpSupplementBold', textColor=colors.HexColor('#174f46'))
WIDTH = A4[0] - 90


def text(value):
    value = normalize('NFC', str('' if value is None else value)).translate(str.maketrans({'‑': '-', '–': '-', '—': '-', ' ': ' '}))
    if any(ord(c) not in pdfmetrics.getFont('HkpSupplement').face.charWidths and c not in '\n\r\t' for c in value):
        raise ValueError('unsupported-character')
    return escape(value).replace('\n', '<br/>')


def p(value, style=BODY):
    return Paragraph(text(value), style)


def date(value):
    return '.'.join(reversed(value.split('-')))


def euro(cents):
    return f'{cents // 100:,}'.replace(',', '.') + f',{cents % 100:02d} EUR'


def costs_table(rows):
    result = LongTable([[p(a, BODY), p(b, BODY)] for a, b in rows], colWidths=[WIDTH - 110, 110], hAlign='LEFT',
                       splitByRow=1, splitInRow=1)
    result.setStyle(TableStyle([
        ('VALIGN', (0, 0), (-1, -1), 'TOP'), ('LINEBELOW', (0, 0), (-1, -1), .35, colors.HexColor('#d2e3df')),
        ('LEFTPADDING', (0, 0), (-1, -1), 0), ('RIGHTPADDING', (0, 0), (-1, -1), 7),
        ('TOPPADDING', (0, 0), (-1, -1), 5), ('BOTTOMPADDING', (0, 0), (-1, -1), 3),
    ]))
    return result


def build(data):
    plan, patient, practice, issue, explanation = (data[key] for key in ('plan', 'patient', 'practice', 'issue', 'explanation'))
    h = plan['hkp']
    output = io.BytesIO()
    doc = SimpleDocTemplate(output, pagesize=A4, leftMargin=45, rightMargin=45, topMargin=53, bottomMargin=50,
                            title='Ergänzende Information zum geplanten Zahnersatz', author=practice['name'])
    # Check footer text with the same font coverage check used for body text.
    text(patient['name'])
    rows = [('Zahnärztliches Honorar BEMA', euro(h['hBema'])), ('Zahnärztliches Honorar GOZ', euro(h['hGoz'])),
            ('Material und Labor', euro(h['materials'])), ('Voraussichtliche Gesamtkosten', euro(plan['amount'])),
            ('Abzüglich geschätzter Festzuschuss', euro(plan['subsidy'])),
            ('Voraussichtlicher eigener Anteil', euro(plan['amount'] - plan['subsidy']))]
    story = [p('Information zu Ihrem geplanten Zahnersatz', TITLE),
             p('Zusätzliche Information Ihrer Praxis', NOTICE),
             p('Diese persönliche Übersicht ergänzt das Gespräch und den amtlichen Vordruck 3c beziehungsweise 3d. Sie ersetzt den Vordruck nicht und ist keine Einverständniserklärung.'),
             p('Für wen und für welche Planung?', HEAD),
             p('Patientin oder Patient: ' + patient['name'] + ' | Geburtsdatum: ' + date(patient['details']['birth'])),
             p('Praxis: ' + practice['name'] + ', ' + practice['street'] + ', ' + practice['city']),
             p('Behandelnde Person: ' + issue['clinician']),
             p('Plan vom ' + date(plan['date']) + ' | Planfassung ' + str(issue['planVersion']) + ' | Stand dieser Information: ' + date(issue['date'])),
             p('Was ist geplant?', HEAD), p(explanation['treatment']),
             p('Voraussichtlicher Herstellungsort oder Herstellungsland: ' + h['labLocation']),
             p('Welche Möglichkeiten wurden besprochen?', HEAD), p(explanation['alternatives']),
             p('Welche Risiken und Grenzen sind für Sie wichtig?', HEAD), p(explanation['risks']),
             p('Was ist nach der Behandlung zu beachten?', HEAD), p(explanation['aftercare']),
             p('Mit welchen Kosten können Sie rechnen?', HEAD), costs_table(rows), Spacer(1, 8),
             KeepTogether([p('Die Beträge sind eine Schätzung für diese Planfassung. Tatsächlicher Behandlungsverlauf, Kosten und endgültiger Festzuschuss können abweichen. Klären Sie den Anspruch mit Ihrer Krankenkasse und der Praxis. Bitte klären Sie eine mögliche Beteiligung Ihrer Zusatzversicherung vor der Behandlung.')]),
             p('Versorgungsart laut Plan: ' + h['care'])]
    basis = h.get('subsidyBasis')
    if basis:
        note = 'Der geschätzte Festzuschuss wurde anhand der Tabelle zum voraussichtlichen Bewilligungsdatum ' + date(basis['approvalDate']) + ' ermittelt.'
        if basis.get('provisional'):
            note += ' Die Tabellenwerte stehen unter dem angegebenen Veröffentlichungsvorbehalt.'
        story.append(p(note))
    if h.get('regularReferenceAmount') is not None:
        story.append(p('Vergleichswert der Regelversorgung laut Planung (100-%-Festzuschuss): ' + euro(h['regularReferenceAmount']) + '.'))
    story += [p('Was können Sie als Nächstes tun?', HEAD),
              p('Fragen Sie Ihre Behandlungsperson, wenn etwas unklar ist. Besprechen Sie Änderungen der Behandlung oder Kosten vorab mit der Praxis. Bewahren Sie diese Information zusammen mit dem amtlichen Patientenformular und den Unterlagen Ihrer Krankenkasse auf.'),
              p('Quellen und Stand', HEAD),
              p('Grundlage für die allgemeinen Hinweise: Kassenzahnärztliche Bundesvereinigung, Zahnersatz: Antrag bis Abrechnung; Bundesmantelvertrag - Zahnärzte, Anlage 14a, gültig ab 01.04.2025. Quellenprüfung: 01.01.2027. Die Angaben zu Behandlung, Risiken und Nachsorge stammen aus der dokumentierten individuellen Erläuterung der Praxis.', SMALL),
              p('www.kzbv.de/patienten/patient-und-krankenkasse/zahnersatz/zahnersatz-antrag-bis-abrechnung/', SMALL),
              p('www.kzbv.de/zahnaerzte/rechtsgrundlagen/gesetze-vertraege-richtlinien/bundesmantelvertrag/', SMALL),
              p('Erstellt am ' + date(issue['date']) + ' für die oben genannte Planfassung.', SMALL)]

    def footer(canvas, page):
        canvas.saveState()
        canvas.setFont('HkpSupplement', 8)
        canvas.setFillColor(colors.HexColor('#42635c'))
        canvas.drawString(45, 28, 'Ergänzende Praxisinformation | Planfassung ' + str(issue['planVersion']))
        canvas.drawRightString(A4[0] - 45, 28, 'Seite ' + str(page.page))
        canvas.restoreState()

    doc.build(story, onFirstPage=footer, onLaterPages=footer)
    return output.getvalue()


try:
    sys.stdout.buffer.write(build(json.loads(sys.stdin.buffer.read().decode('utf-8'))))
except ValueError as exc:
    if str(exc) == 'unsupported-character':
        sys.exit(2)
    raise
