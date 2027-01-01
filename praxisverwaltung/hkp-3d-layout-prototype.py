"""Internal A4 field-placement proof for 3d, pages 1 and 2 (BMV-Z 14a, 01.04.2025)."""

import importlib.util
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

spec = importlib.util.spec_from_file_location('hkp_layout_supplement', Path(__file__).with_name('hkp-layout-supplement.py'))
supplement = importlib.util.module_from_spec(spec)
spec.loader.exec_module(supplement)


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


def header(canvas, data, heading):
    text(canvas, LEFT, 23, 'PRÜFEXEMPLAR · KEIN AMTLICHER VORDRUCK', 11, bold=True, ink=WARNING)
    text(canvas, LEFT, 47, heading, 16, bold=True)
    plan_date = data['plan'].get('date', '').split('-')
    plan_date_label = ' · HKP vom ' + '.'.join(reversed(plan_date)) if len(plan_date) == 3 else ''
    paragraph(canvas, 75, (data['patient'].get('name') or 'Person nicht erfasst') + plan_date_label,
              size=9, max_height=30)


def footer(canvas):
    text(canvas, LEFT, 803, 'Interne Vorschau · Grundlage: BMV-Z Anlage 14a, 01.04.2025', 8, ink=MUTED)
    canvas.showPage()


def cell_paragraph(value):
    return Paragraph(escape(checked_text(value)), ParagraphStyle('cell',fontName='Hkp',fontSize=8,leading=10))


def cell_text(canvas, x, top, value, width, max_height):
    item = cell_paragraph(value)
    _, height = item.wrap(width,max_height)
    if height > max_height:
        raise ValueError('field-overflow')
    item.drawOn(canvas,x,HEIGHT-top-height)
    return height


def draw_teeth(canvas, teeth):
    by_tooth = {row['tooth']:row for row in teeth}
    top, row_height, gap = 241, 13, 12
    half = (RIGHT - LEFT - gap) / 2
    label_width = 23
    width = (half - label_width) / 8
    grid_rows = [('TP','therapy'),('R','standard'),('B','finding'),('',None),('',None),
                 ('B','finding'),('R','standard'),('TP','therapy')]
    for left, upper, lower in [(LEFT,range(18,10,-1),range(48,40,-1)),
                               (LEFT + half + gap,range(21,29),range(31,39))]:
        canvas.setStrokeColor(LINE)
        canvas.setLineWidth(.55)
        canvas.rect(left,HEIGHT-top-8*row_height,half,8*row_height,stroke=1,fill=0)
        for column in range(8):
            x = left + label_width + column * width
            canvas.line(x,HEIGHT-top,x,HEIGHT-top-8*row_height)
        for index,(label,key) in enumerate(grid_rows):
            y = top + index * row_height
            if index:
                rule(canvas,left,y,left+half)
            text(canvas,left+4,y+2,label,7,ink=MUTED)
            for column,number in enumerate(upper if index < 4 else lower):
                value = str(number) if key is None else by_tooth.get(str(number),{}).get(key,'')
                value = checked_text(value or '')
                label_width_pt = pdfmetrics.stringWidth(value,'Hkp',7)
                if label_width_pt > width - 2:
                    raise ValueError('field-overflow')
                x = left + label_width + column * width + (width + label_width_pt) / 2
                text(canvas,x,y+2,value,7,bold=False,right=True)


def goz_table(canvas, data, top):
    widths = [62,55,245,48,72]
    heading = ['Zahn / Gebiet','GOZ','Leistungsbeschreibung','Anzahl','Volle Euro']

    def row(values, y, limit, *, keep=False):
        fields = [cell_paragraph(value) for value in values]
        heights = [field.wrap(width-12,240)[1] for field,width in zip(fields,widths)]
        height = max(22,max(heights)+10)
        if y + height > limit:
            if keep:
                raise ValueError('field-overflow')
            return None
        x = LEFT
        for field,width,field_height in zip(fields,widths,heights):
            canvas.setStrokeColor(LINE)
            canvas.setLineWidth(.55)
            canvas.rect(x,HEIGHT-y-height,width,height,stroke=1,fill=0)
            field.drawOn(canvas,x+6,HEIGHT-y-5-field_height)
            x += width
        return y + height

    y = row(heading,top,780,keep=True)
    for item in data['plan']['hkp']['goz']:
        values = [', '.join(item.get('regions',[])),item.get('number',''),item.get('title',''),item.get('count',''),amount(item['amount'])]
        next_y = row(values,y,780)
        if next_y is None:
            footer(canvas)
            header(canvas,data,'Formular 3d · Zusatzblatt zu IV')
            y = row(heading,127,780,keep=True)
            next_y = row(values,y,780,keep=True)
        y = next_y


def draw_first_page(canvas, data):
    header(canvas,data,'Formular 3d · Feldprobe Seite 1')
    details,practice,issue = data['patient']['details'],data['practice'],data['issue']
    hkp = data['plan']['hkp']
    text(canvas,LEFT,108,'I. Versicherte Person und Praxis',11,bold=True)
    box(canvas,128,95)
    middle = (LEFT + RIGHT) / 2
    for y,key,value in [
        (134,'Versicherte Person',data['patient'].get('name')),
        (156,'Anschrift',', '.join(filter(None,[details.get('street'),details.get('city')]))),
        (178,'Praxis',', '.join(filter(None,[practice.get('name'),practice.get('street'),practice.get('city')]))),
        (200,'Behandelnde Person',issue.get('clinician')),
    ]:
        cell_text(canvas,LEFT+8,y,key + ': ' + str(value or 'Nicht erfasst'),middle-LEFT-16,20)
    for y,key,value in [
        (134,'Geburtsdatum',details.get('birth')),(156,'Versichertennummer',details.get('member')),
        (178,'Krankenkasse',details.get('payer')),(200,'Antragsnummer',issue.get('orderNumber')),
    ]:
        cell_text(canvas,middle+8,y,key + ': ' + str(value or 'Nicht erfasst'),RIGHT-middle-16,20)
    text(canvas,LEFT,225,'II. Befund, Regelversorgung und Therapieplanung',11,bold=True)
    draw_teeth(canvas,hkp['teeth'])
    text(canvas,LEFT,357,'III. Bemerkungen',11,bold=True)
    box(canvas,377,80)
    paragraph(canvas,385,'Kennzeichen: ' + (', '.join(hkp.get('remarkCodes',[])) or 'Keine erfasst'),max_height=14)
    paragraph(canvas,405,hkp.get('remarks') or 'Keine weiteren Angaben erfasst.',size=8,max_height=48)
    text(canvas,LEFT,473,'IV. Geschätzte GOZ-Leistungen der gewünschten Versorgung',11,bold=True)
    goz_table(canvas,data,495)
    footer(canvas)


def build(data):
    plan, issue, comparison = data['plan'], data['issue'], data['comparison']
    hkp = plan['hkp']
    output = io.BytesIO()
    canvas = Canvas(output, pagesize=A4, invariant=True)
    canvas.setTitle('Interne A4-Feldprobe 3d - Seiten 1 bis 3')
    canvas.setSubject('Praxiszimmer/HKP/Pruefausgabe/v1')
    draw_first_page(canvas,data)
    header(canvas,data,'Formular 3d · Feldprobe Seite 2')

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
    rate_context = issue.get('rateContext') or {}
    if rate_context.get('approvalDate'):
        raw_date = rate_context['approvalDate']
        date_parts = raw_date.split('-')
        date_label = '.'.join(reversed(date_parts)) if len(date_parts) == 3 else raw_date
        note = 'Voraussichtliches Bewilligungsdatum: ' + date_label
        if rate_context.get('provisional') is True:
            note += ' · Vorläufiger Tabellenstand'
        paragraph(canvas, 341, note, size=8, max_height=12)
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
    footer(canvas)
    plan_date = '.'.join(reversed(plan['date'].split('-'))) if plan.get('date') else ''
    supplement.draw_supplement_page(canvas, hkp, '3d', data['patient'].get('name'), plan_date)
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
