"""Internal A4 field-placement proof for 3d, page 2 (BMV-Z 14a, 01.04.2025)."""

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
from reportlab.pdfgen.canvas import Canvas
from reportlab.platypus import Paragraph


WIDTH, HEIGHT = A4
LEFT, RIGHT = 57, 539
VALUE_RIGHT = 484
TEXT = colors.HexColor('#1e2926')
MUTED = colors.HexColor('#4a5b56')
LINE = colors.HexColor('#919d99')
FILL = colors.HexColor('#f0f3f2')
WARNING = colors.HexColor('#912320')
FONT_DIR = Path(reportlab.__file__).parent / 'fonts'
pdfmetrics.registerFont(TTFont('Hkp', str(FONT_DIR / 'Vera.ttf')))
pdfmetrics.registerFont(TTFont('HkpBold', str(FONT_DIR / 'VeraBd.ttf')))


def amount(cents):
    return 'Nicht erfasst' if cents is None else f'{(cents + 50) // 100:,}'.replace(',', '.')


def checked_text(value, font='Hkp'):
    value = normalize('NFC', ' '.join(str(value).split())).translate(str.maketrans({'‑': '-', '–': '-', '—': '-'}))
    if any(ord(char) not in pdfmetrics.getFont(font).face.charWidths for char in value):
        raise ValueError('unsupported-character')
    return value


def text(canvas, x, top, value, size=9, *, bold=False, ink=TEXT, right=False):
    font = 'HkpBold' if bold else 'Hkp'
    value = checked_text(value, font)
    canvas.setFont(font, size)
    canvas.setFillColor(ink)
    draw = canvas.drawRightString if right else canvas.drawString
    draw(x, HEIGHT - top - size, value)


def rule(canvas, x1, top, x2):
    canvas.setStrokeColor(LINE)
    canvas.setLineWidth(.55)
    canvas.line(x1, HEIGHT - top, x2, HEIGHT - top)


def box(canvas, top, height, *, fill=None):
    canvas.setStrokeColor(LINE)
    canvas.setLineWidth(.55)
    if fill:
        canvas.setFillColor(fill)
    canvas.rect(LEFT, HEIGHT - top - height, RIGHT - LEFT, height, stroke=1, fill=bool(fill))


def paragraph(canvas, top, value, *, size=9, max_height=65, ink=MUTED):
    style = ParagraphStyle('field-note',fontName='Hkp',fontSize=size,leading=size + 3,textColor=ink)
    paragraph = Paragraph(escape(checked_text(value)), style)
    _, height = paragraph.wrap(RIGHT - LEFT - 20, max_height)
    if height > max_height:
        raise ValueError('field-overflow')
    paragraph.drawOn(canvas, LEFT + 10, HEIGHT - top - height)


def amount_row(canvas, top, label, value, *, bold=False):
    text(canvas, LEFT + 10, top + 6, label, 9.5, bold=bold)
    text(canvas, VALUE_RIGHT, top + 6, amount(value), 9.5, bold=bold, right=True)
    if value is not None:
        text(canvas, RIGHT - 10, top + 6, 'EUR', 8, ink=MUTED, right=True)
    rule(canvas, LEFT, top + 24, RIGHT)


def build(data):
    plan, issue, comparison = data['plan'], data['issue'], data['comparison']
    hkp = plan['hkp']
    output = io.BytesIO()
    canvas = Canvas(output, pagesize=A4, invariant=True)
    canvas.setTitle('Interne A4-Feldprobe 3d - Seite 2')
    text(canvas, LEFT, 23, 'PRÜFEXEMPLAR · KEIN AMTLICHER VORDRUCK', 11, bold=True, ink=WARNING)
    text(canvas, LEFT, 47, 'Formular 3d · Feldprobe Seite 2', 16, bold=True)
    plan_date = plan.get('date', '').split('-')
    plan_date_label = ' · HKP vom ' + '.'.join(reversed(plan_date)) if len(plan_date) == 3 else ''
    paragraph(canvas, 75, (data['patient'].get('name') or 'Person nicht erfasst') + plan_date_label,
              size=9, max_height=30)

    text(canvas, LEFT, 111, 'IV. Voraussichtliche Kosten · Fortsetzung', 11, bold=True)
    box(canvas, 132, 144)
    rows = [('Zahnärztliches Honorar nach BEMA', hkp['hBema']), ('Geschätztes Honorar nach GOZ', hkp['hGoz']),
            ('Geschätzte Material- und Laborkosten', hkp['materials']), ('Geschätzte Behandlungskosten', plan['amount']),
            ('Voraussichtlicher Festzuschuss', plan['subsidy']), ('Voraussichtlicher Eigenanteil', plan['amount'] - plan['subsidy'])]
    for index, (label, value) in enumerate(rows):
        amount_row(canvas, 132 + index * 24, label, value, bold=index in (3, 5))

    box(canvas, 289, 96)
    rate = issue.get('rate')
    rate_text = f'{rate} %' if rate is not None else 'nicht erfasst'
    paragraph(canvas, 300, 'Festzuschusssatz im Plan: ' + rate_text + '. '
              'Vorher nicht absehbare Leistungen und Abweichungen beim Aufwand können die tatsächlichen Kosten verändern.', max_height=37)
    rule(canvas, LEFT + 10, 359, RIGHT - 10)
    text(canvas, LEFT + 10, 365, 'Feld für Datum und Bestätigung der Praxis', 8, ink=MUTED)

    text(canvas, LEFT, 398, 'V. Vergleich mit der Regelversorgung', 11, bold=True)
    box(canvas, 419, 124)
    paragraph(canvas, 430, comparison['basis'] + ('.' if not comparison['basis'].endswith('.') else '') +
              ' Festzuschusssatz für den Vergleich: ' + rate_text + '.', max_height=24)
    for index, (label, value) in enumerate([
        ('Vergleichswert der Regelversorgung (100 %)', comparison['cost']),
        ('Erwarteter Kassenanteil für die Regelversorgung', comparison['subsidy']),
        ('Voraussichtlicher Eigenanteil der Regelversorgung', comparison['share']),
    ]):
        amount_row(canvas, 471 + index * 24, label, value, bold=index == 2)

    text(canvas, LEFT, 556, 'VI. Erklärung der versicherten Person', 11, bold=True)
    box(canvas, 577, 134)
    paragraph(canvas, 589, 'Herstellungsort laut Planung: ' + hkp['labLocation'], max_height=28)
    paragraph(canvas, 622, 'Im amtlichen Vordruck folgt hier die Erklärung zur Versicherung, zur Aufklärung und '
              'zur Wahl der von der Regelversorgung abweichenden Behandlung.', max_height=36)
    rule(canvas, LEFT + 10, 684, RIGHT - 10)
    text(canvas, LEFT + 10, 691, 'Feld für Datum und Unterschrift im amtlichen Vordruck', 8, ink=MUTED)

    box(canvas, 728, 47, fill=FILL)
    paragraph(canvas, 737, 'Die Felder zeigen kaufmännisch gerundete volle Euro. Die Centbeträge und mögliche '
              'Rundungsdifferenzen sind in der internen Übersicht nachvollziehbar.', size=8, max_height=27)
    text(canvas, LEFT, 803, 'Interne Vorschau · Grundlage: BMV-Z Anlage 14a, 01.04.2025', 8, ink=MUTED)
    canvas.showPage()
    canvas.save()
    return output.getvalue()


try:
    sys.stdout.buffer.write(build(json.loads(sys.stdin.buffer.read().decode('utf-8'))))
except ValueError as error:
    if str(error) == 'unsupported-character':
        sys.exit(2)
    if str(error) == 'field-overflow':
        sys.exit(3)
    raise
