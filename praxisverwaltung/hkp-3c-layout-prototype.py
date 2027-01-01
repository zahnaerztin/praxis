"""Two-page vector layout study of BMV-Z Anlage 14a, 3c, 04/2025.

Coordinates are traced from the published full-page sample image placement.
No published image is embedded. The result is deliberately not an official form.
"""
import io
import importlib.util
import json
import sys
from datetime import date
from pathlib import Path
from unicodedata import normalize

import reportlab
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.utils import simpleSplit
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

FONTS = Path(reportlab.__file__).parent / 'fonts'
pdfmetrics.registerFont(TTFont('Hkp3c', str(FONTS / 'Vera.ttf')))
pdfmetrics.registerFont(TTFont('Hkp3cBold', str(FONTS / 'VeraBd.ttf')))
W, H = A4
spec = importlib.util.spec_from_file_location('hkp_layout_supplement', Path(__file__).with_name('hkp-layout-supplement.py'))
supplement = importlib.util.module_from_spec(spec)
spec.loader.exec_module(supplement)
draw_supplement_page = supplement.draw_supplement_page
# Reference image on the published 85-dpi page raster: image rect [85,164]-[584,870].
# It is a reduced A4 sample, so all positions are normalized to an actual A4 page.
def x(value):
    return (value - 85) * W / 499


def y(value):
    return H - (value - 164) * H / 706


def text(value):
    value = normalize('NFC', str('' if value is None else value)).translate(str.maketrans({'‑':'-', '–':'-', '—':'-', ' ':' '}))
    if any(ord(c) not in pdfmetrics.getFont('Hkp3c').face.charWidths and c not in '\n\r\t' for c in value):
        raise ValueError('Ein Zeichen wird von der eingebetteten Schrift nicht unterstützt.')
    return value


def euro(cents):
    return f'{cents // 100:,}'.replace(',', '.') + f',{cents % 100:02d}'


def german_date(raw):
    if not raw:
        return ''
    try:
        return date.fromisoformat(raw).strftime('%d.%m.%Y')
    except ValueError:
        raise ValueError('Das Geburtsdatum im Prüfexemplar ist ungültig.')


def build(data):
    plan, patient, practice, issue = (data[key] for key in ('plan','patient','practice','issue'))
    h, person = plan['hkp'], patient['details']
    output = io.BytesIO()
    c = canvas.Canvas(output,pagesize=A4,pageCompression=1,invariant=1)
    c.setTitle('Prüfexemplar 3c - kein amtlicher Vordruck')
    c.setSubject('Praxiszimmer/HKP/Pruefausgabe/v1')
    c.setAuthor('Praxiszimmer')
    c.setLineWidth(.6)
    # Light bands in the published sample separate the section headings and tooth numbers.
    c.setFillColor(colors.HexColor('#f0f0f0'))
    for left,top,right,bottom in [(130,269,541,282),(130,384,541,398),
            (130,491,541,504),(130,560,541,575),(130,727,541,740),
            (133,431.5,329,452.5),(339,431.5,537,452.5),(130,816,541,842)]:
        c.rect(x(left),y(bottom),x(right)-x(left),y(top)-y(bottom),stroke=0,fill=1)
    c.setFillColor(colors.black)

    def line(x1,y1,x2,y2,width=.6):
        c.setLineWidth(width)
        c.line(x(x1),y(y1),x(x2),y(y2))

    def rect(x1,y1,x2,y2,width=.6):
        c.setLineWidth(width)
        c.rect(x(x1),y(y2),x(x2)-x(x1),y(y1)-y(y2),stroke=1,fill=0)

    def label(value,x1,y1,size=8,bold=False):
        c.setFont('Hkp3cBold' if bold else 'Hkp3c',size)
        c.drawString(x(x1),y(y1),text(value))

    def fit(value,x1,y1,x2,size=8,field='Eingabe',align='left'):
        value = text(value).strip()
        if '\n' in value or '\r' in value or pdfmetrics.stringWidth(value,'Hkp3c',size) > x(x2)-x(x1):
            raise ValueError(field + ' passt nicht in das vorgesehene Feld des Prüfexemplars.')
        c.setFont('Hkp3c',size)
        (c.drawRightString if align == 'right' else c.drawString)(x(x2 if align == 'right' else x1),y(y1),value)

    def lines(value,x1,baseline,x2,max_lines,size=8,step=10,field='Eingabe'):
        value = text(value).strip()
        wrapped = []
        for paragraph in value.splitlines() or ['']:
            wrapped.extend(simpleSplit(paragraph,'Hkp3c',size,x(x2)-x(x1)) or [''])
        if len(wrapped) > max_lines:
            raise ValueError(field + ' passt nicht in die vorgesehenen Zeilen des Prüfexemplars.')
        for index,entry in enumerate(wrapped):
            fit(entry,x1,baseline + index*step,x2,size,field)

    c.setFillColor(colors.HexColor('#9b1c1c'))
    c.setFont('Hkp3cBold',9)
    c.drawCentredString(W/2,H-16,'PRÜFEXEMPLAR - KEIN AMTLICHER VORDRUCK')
    c.setFillColor(colors.black)
    label('Informationen zu Ihrem Zahnersatz',133,211,16,True)
    line(133,214,537,214,1)
    label('Planung und Kosten der gewünschten Regelversorgung',133,231,11,True)
    fit(issue.get('clinician',''),133,245,537,8,'Behandelnde Person')
    fit(', '.join(filter(None,[practice.get('name'),practice.get('street'),practice.get('city')])),133,256,537,8,'Praxisanschrift')
    label('I. Versicherte / Versicherter',133,278,9,True)
    rect(133,283,329,377)
    rect(339,283,537,377)
    label('Name, Adresse Zahnarztpraxis',139,293,6.8)
    fit(patient.get('name',''),139,313,322,8.5,'Patientenname')
    fit(person.get('street',''),139,326,322,8.5,'Patientenstraße')
    fit(person.get('city',''),139,339,322,8.5,'Patientenort')
    for label_text,val,baseline in [
        ('Geburtsdatum',german_date(person.get('birth')),304),('Versichertennummer',person.get('member',''),326),
        ('Name der Krankenkasse',person.get('payer',''),348),('Antragsnummer',issue.get('orderNumber',''),370),
    ]:
        label(label_text,346,baseline-12,6.5)
        line(346,baseline+2,526,baseline+2,.45)
        fit(val,346,baseline,525,8,label_text)

    label('II. Befund (B), Regelversorgung (R), Therapieplanung (TP)',133,395,9,True)
    row_height = 10.5
    rows = [('TP','therapy'),('R','standard'),('B','finding'),('',None),('',None),('B','finding'),('R','standard'),('TP','therapy')]
    lookup = {item['tooth']:item for item in h['teeth']}
    quadrants = [([str(n) for n in range(18,10,-1)],[str(n) for n in range(48,40,-1)]),
                 ([str(n) for n in range(21,29)],[str(n) for n in range(31,39)])]
    for side,(upper,lower) in enumerate(quadrants):
        left,right = (133,329) if side == 0 else (339,537)
        column_width = (right-left)/9
        rect(left,400,right,484,.55)
        for col in range(1,9):
            line(left+col*column_width,400,left+col*column_width,484,.4)
        for row in range(1,8):
            line(left,400+row*row_height,right,400+row*row_height,.4)
        for row,(tag,key) in enumerate(rows):
            baseline = 400 + row*row_height + 7.5
            outer = left if side == 0 else right-column_width
            if tag:
                fit(tag,outer+2,baseline,outer+column_width-2,7,'Zeilenbezeichnung')
            numbers = upper if row <= 3 else lower
            for col,tooth in enumerate(numbers):
                cell_left = left + (col+1 if side == 0 else col)*column_width
                value = tooth if row in (3,4) else lookup.get(tooth,{}).get(key,'')
                value = text(value)
                c.setFont('Hkp3c',6.5 if row in (3,4) else 7.5)
                if pdfmetrics.stringWidth(value,'Hkp3c',6.5 if row in (3,4) else 7.5) > x(cell_left+column_width-3)-x(cell_left+3):
                    raise ValueError('Zahn ' + tooth + ' enthält ein zu breites Kürzel.')
                c.drawCentredString((x(cell_left)+x(cell_left+column_width))/2,y(baseline),value)

    label('III. Bemerkungen',133,501,9,True)
    rect(133,506,537,553)
    label('Kennzeichen, s. Anhang:',139,518,7.2)
    line(239,520,527,520,.45)
    fit(', '.join(h['remarkCodes']),241,518,526,7.2,'Bemerkungsschlüssel')
    label('Zusätzliche Erläuterungen:',139,533,7.2)
    line(244,535,527,535,.45)
    line(139,550,527,550,.45)
    # Fixed first and second lines have different widths; reject rather than lose data.
    remark = text(h.get('remarks','')).strip()
    parts = simpleSplit(remark,'Hkp3c',7.2,x(527)-x(244)) if remark else []
    if len(parts) > 2:
        raise ValueError('Die zusätzlichen Erläuterungen passen nicht in das Prüfexemplar.')
    if parts:
        fit(parts[0],245,533,526,7.2,'Zusätzliche Erläuterungen')
    if len(parts) > 1:
        fit(parts[1],139,548,526,7.2,'Zusätzliche Erläuterungen')

    label('IV. Voraussichtliche Kosten für eine Behandlung in Form der Regelversorgung',133,571,8.5,True)
    rect(133,576,537,677)
    for description,value,baseline in [
        ('Zahnärztliches Honorar BEMA:',h['hBema'],589),('Material und Laborkosten (geschätzt):',h['materials'],607),
        ('Behandlungskosten insgesamt (geschätzt):',plan['amount'],625),
        ('Abzüglich des voraussichtlichen Festzuschussbetrages:',plan['subsidy'],649),
        ('Ihr voraussichtlicher Eigenanteil:',plan['amount']-plan['subsidy'],672),
    ]:
        label(description,139,baseline,7.5,description.startswith('Ihr '))
        line(432,baseline+2,493,baseline+2,.4)
        fit(euro(value),433,baseline,491,8,'Betrag',align='right')
        label('(EUR)',506,baseline,7)
    label('(       % Festzuschuss)',139,659,7.2)
    fit('' if issue.get('rate') is None else str(issue['rate']),143,659,156,7.2,'Festzuschusssatz')
    rate_context = issue.get('rateContext') or {}
    if rate_context.get('approvalDate'):
        fit('Voraussichtliches Bewilligungsdatum: ' + german_date(rate_context['approvalDate']),
            133,691,307,6.3,'Bewilligungsdatum')
        if rate_context.get('provisional') is True:
            fit('Vorläufiger Tabellenstand',133,702,307,6.3,'Tabellenstand')
    rect(312,680,537,720)
    line(319,708,527,708,.45)
    label('Datum, Unterschrift der Zahnärztin / des Zahnarztes',319,715,6.2)

    label('V. Erklärung der / des Versicherten',133,737,9,True)
    rect(133,742,537,815)
    declaration = [
        'Ich bin bei der genannten Krankenkasse versichert. Ich bin über Art, Umfang und Kosten der Regelversorgung',
        'und der davon abweichenden Behandlungsalternativen sowie über den voraussichtlichen Herstellungsort',
        'bzw. das voraussichtliche Herstellungsland des Zahnersatzes',
    ]
    for index,value in enumerate(declaration):
        fit(value,139,753+index*10,526,7.3,'Erklärung')
    fit(h.get('labLocation',''),367,773,526,7.3,'Herstellungsort')
    line(365,775,527,775,.45)
    fit('aufgeklärt worden und wünsche die Behandlung entsprechend der Kostenaufstellung zu IV.',139,783,526,7.3,'Erklärung')
    line(139,803,527,803,.45)
    label('Datum, Unterschrift der / des Versicherten',139,811,6.2)
    lines('Bitte bei Einverständnis diese Patienteninformation unterschrieben an die Praxis zurückgeben. Die Beantragung der Behandlung gegenüber der Krankenkasse erfolgt elektronisch durch die Praxis.',
          133,827,537,2,7.5,10,'Hinweis')
    c.saveState()
    c.translate(x(118),y(809))
    c.rotate(90)
    c.setFont('Hkp3c',5.5)
    c.drawString(0,0,'Stand 04/2025')
    c.restoreState()
    c.setFillColor(colors.HexColor('#9b1c1c'))
    c.setFont('Hkp3cBold',8)
    c.drawCentredString(W/2,12,'PRÜFEXEMPLAR - NICHT ZUR VERWENDUNG')
    c.showPage()

    draw_supplement_page(c,h,'3c',patient.get('name'),german_date(plan.get('date')))
    c.save()
    return output.getvalue()


try:
    sys.stdout.buffer.write(build(json.loads(sys.stdin.buffer.read().decode('utf-8'))))
except (ValueError,TypeError,KeyError) as exc:
    print({'field-overflow':'Angaben passen nicht in die zweite Seite der Layoutprüfung.',
           'unsupported-character':'Ein Zeichen wird von der eingebetteten Schrift nicht unterstützt.'}.get(str(exc),str(exc)),file=sys.stderr)
    sys.exit(2)
