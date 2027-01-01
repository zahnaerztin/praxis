"""Internal HKP review preview; never an official 3c/3d form."""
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
from reportlab.platypus import LongTable, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

FONT_DIR = Path(reportlab.__file__).parent / 'fonts'
pdfmetrics.registerFont(TTFont('Hkp', str(FONT_DIR / 'Vera.ttf')))
pdfmetrics.registerFont(TTFont('HkpBold', str(FONT_DIR / 'VeraBd.ttf')))
BODY = ParagraphStyle('body', fontName='Hkp', fontSize=9, leading=13, spaceAfter=5)
HEAD = ParagraphStyle('head', parent=BODY, fontName='HkpBold', fontSize=12, leading=16, spaceBefore=10, keepWithNext=True)
SMALL = ParagraphStyle('small', parent=BODY, fontSize=7.5, leading=10)
WARN = ParagraphStyle('warn', parent=BODY, fontName='HkpBold', textColor=colors.HexColor('#9b1c1c'))
WIDTH = A4[0] - 90


def clean(value):
    value = normalize('NFC', str('' if value is None else value)).translate(str.maketrans({'‑': '-', '–': '-', '—': '-', ' ': ' '}))
    if any(ord(c) not in pdfmetrics.getFont('Hkp').face.charWidths and c not in '\n\r\t' for c in value):
        raise ValueError('unsupported-character')
    return escape(value).replace('\n', '<br/>')


def p(value, style=BODY):
    return Paragraph(clean(value), style)


def euro(cents, whole=False):
    if cents is None:
        return 'Nicht erfasst'
    if whole:
        return f'{(cents + 50) // 100:,}'.replace(',', '.') + ' EUR'
    return f'{cents // 100:,}'.replace(',', '.') + f',{cents % 100:02d} EUR'


def date(value):
    parts = str(value or '').split('-')
    return '.'.join(reversed(parts)) if len(parts) == 3 else 'Nicht erfasst'


def missing(value):
    return value if value not in (None, '') else 'Nicht erfasst'


def table(rows, widths=None, repeat=0):
    cells = [[p(cell, SMALL) for cell in row] for row in rows]
    result = LongTable(cells, colWidths=widths, repeatRows=repeat, splitByRow=1, splitInRow=1, hAlign='LEFT')
    result.setStyle(TableStyle([
        ('VALIGN', (0, 0), (-1, -1), 'TOP'), ('GRID', (0, 0), (-1, -1), .35, colors.HexColor('#b2c5c0')),
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#eef5f2')),
        ('LEFTPADDING', (0, 0), (-1, -1), 4), ('RIGHTPADDING', (0, 0), (-1, -1), 4),
        ('TOPPADDING', (0, 0), (-1, -1), 4), ('BOTTOMPADDING', (0, 0), (-1, -1), 4),
    ]))
    return result


def build(data):
    form, plan, person, practice, issue = (data[key] for key in ('form', 'plan', 'patient', 'practice', 'issue'))
    h, details = plan['hkp'], person['details']
    output = io.BytesIO()
    doc = SimpleDocTemplate(output, pagesize=A4, leftMargin=45, rightMargin=45, topMargin=54, bottomMargin=48,
                            title='Interne HKP-Vorschau - kein amtlicher Vordruck', author='Praxiszimmer',
                            subject='Praxiszimmer/HKP/Pruefausgabe/v1')
    story = [p('Prüfansicht zu Vordruck ' + form, HEAD),
             p('Diese Übersicht ersetzt weder den amtlichen Vordruck noch seine Erläuterungen. Nicht zur Unterschrift oder Weitergabe verwenden.', WARN),
             p('Praxis und versicherte Person', HEAD)]
    for label, value in [
        ('Praxis', practice.get('name')), ('Anschrift Praxis', ', '.join(filter(None, (practice.get('street'), practice.get('city'))))),
        ('Zahnärztin / Zahnarzt', issue.get('clinician')), ('Patientin / Patient', person.get('name')),
        ('Anschrift', ', '.join(filter(None, (details.get('street'), details.get('city'))))),
        ('Geburtsdatum', date(details.get('birth'))), ('Versichertennummer', details.get('member')),
        ('Krankenkasse', details.get('payer')), ('Antragsnummer', issue.get('orderNumber') or 'Noch nicht vergeben'),
        ('Ausstellungsdatum', date(issue.get('date'))), ('Plandatum', date(plan.get('date'))),
        ('Versorgungsart', h.get('care')), ('Herstellungsort', h.get('labLocation')),
    ]:
        story.append(p(label + ': ' + str(missing(value))))
    story += [p('Geplante Versorgung', HEAD), p(missing(plan.get('body'))), p('Regelversorgung: ' + str(missing(h.get('standard')))),
              p('Alternativen: ' + str(missing(h.get('alternatives')))), p('Zahnbefund und Planung (FDI)', HEAD)]
    teeth = {t['tooth']: t for t in h['teeth']}
    for left, right in [([str(x) for x in range(18, 10, -1)], [str(x) for x in range(21, 29)]),
                        ([str(x) for x in range(48, 40, -1)], [str(x) for x in range(31, 39)])]:
        columns = left + right
        rows = [['Nr.'] + columns]
        for label, key in [('B', 'finding'), ('R', 'standard'), ('TP', 'therapy')]:
            rows.append([label] + [teeth.get(n, {}).get(key, '') for n in columns])
        story += [table(rows, [26] + [(WIDTH - 26) / 16] * 16), Spacer(1, 7)]
    story += [p('Bemerkungsschlüssel: ' + (', '.join(h.get('remarkCodes', [])) or 'Keine'), SMALL),
              p('Erläuterung: ' + str(missing(h.get('remarks'))), SMALL), p('Festzuschussbefunde', HEAD)]
    story.append(table([['Befund', 'Zahn / Gebiet', 'Anzahl']] +
                       [[x['number'], ', '.join(x['regions']), x['count']] for x in h['findings']], [90, WIDTH - 150, 60], 1))
    story.append(p('BEMA-Leistungen', HEAD))
    story.append(table([['BEMA', 'Anzahl']] + [[x['number'], x['count']] for x in h['bema']], [WIDTH - 70, 70], 1))
    if form == '3d':
        story.append(p('GOZ-Leistungen', HEAD))
        story.append(table([['Zahn / Gebiet', 'GOZ', 'Leistungsbeschreibung', 'Anzahl', 'Planbetrag', 'Volle Euro']] +
                           [[', '.join(x['regions']), x['number'], x['title'], x['count'], euro(x['amount']), euro(x['amount'], True)]
                            for x in h['goz']], [65, 38, WIDTH - 255, 36, 61, 55], 1))
    story.append(p('Voraussichtliche Kosten', HEAD))
    cost_rows = [('BEMA-Honorar', h['hBema']), ('GOZ-Honorar', h['hGoz']), ('Material und Labor', h['materials']),
                 ('Gesamtkosten', plan['amount']), ('Geschätzter Festzuschuss', plan['subsidy']),
                 ('Voraussichtlicher Eigenanteil', plan['amount'] - plan['subsidy'])]
    if form == '3d':
        story.append(table([['Kostenposition', 'Planbetrag', 'Volle Euro']] +
                           [[label, euro(amount), euro(amount, True)] for label, amount in cost_rows], [WIDTH - 160, 80, 80], 1))
        story.append(p('Die Ganz-EUR-Spalte zeigt jeden Wert aus der Centberechnung einzeln kaufmännisch gerundet. '
                       'Aus gerundeten Einzelwerten können sich Rundungsdifferenzen ergeben.', SMALL))
    else:
        story.extend(p(label + ': ' + euro(amount)) for label, amount in cost_rows)
    rate = issue.get('rate')
    story.append(p('Festzuschuss-Satz: ' + (str(rate) + ' %' if rate is not None else 'Nicht erfasst')))
    rate_context = issue.get('rateContext') or {}
    if rate_context.get('approvalDate'):
        note = 'Voraussichtliches Bewilligungsdatum: ' + date(rate_context['approvalDate'])
        if rate_context.get('provisional') is True:
            note += ' · Vorläufiger Tabellenstand'
        story.append(p(note))
    if form == '3d':
        comparison = data['comparison']
        story.append(p('Vergleich mit der Regelversorgung', HEAD))
        comparison_rows = [('Vergleichswert Regelversorgung (100 %)', comparison['cost']),
                           ('Rechnerischer Festzuschuss zum Vergleich', comparison['subsidy']),
                           ('Rechnerischer Eigenanteil bei Regelversorgung', comparison['share'])]
        story.append(table([['Vergleichsposition', 'Centbetrag', 'Volle Euro']] +
                           [[label, euro(amount), euro(amount, True)] for label, amount in comparison_rows], [WIDTH - 160, 80, 80], 1))
        story.append(p(comparison['basis'], SMALL))
    extra = h.get('additionalDetails') or {}
    story += [p('Weitere Angaben', HEAD), p('Kennzeichen: ' + (', '.join(extra.get('codes', [])) or 'Keine erfasst')),
              p('Alter Oberkiefer: ' + str(missing(extra.get('upperAge')))),
              p('Alter Unterkiefer: ' + str(missing(extra.get('lowerAge')))),
              p('Bonusnachweis: ' + str(missing(h.get('bonus'))) + ' | Härtefall im Plan: ' + ('Ja' if h.get('hardship') else 'Nein')),
              p('Keine Unterschrifts- oder Einverständniserklärung: ausschließlich technische Prüfansicht.', WARN)]

    def page_footer(canvas, doc):
        canvas.saveState()
        canvas.setFont('HkpBold', 8)
        canvas.setFillColor(colors.HexColor('#9b1c1c'))
        canvas.drawString(45, A4[1] - 31, 'INTERNE VORSCHAU - KEIN AMTLICHER VORDRUCK')
        canvas.setFont('Hkp', 8)
        canvas.drawRightString(A4[0] - 45, 25, 'Seite ' + str(doc.page))
        canvas.restoreState()

    doc.build(story, onFirstPage=page_footer, onLaterPages=page_footer)
    return output.getvalue()


try:
    sys.stdout.buffer.write(build(json.loads(sys.stdin.buffer.read().decode('utf-8'))))
except ValueError as exc:
    if str(exc) == 'unsupported-character':
        sys.exit(2)
    raise
