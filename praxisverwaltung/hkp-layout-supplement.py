"""Independent vector layout study, 3c page 2 / 3d page 3; not an official form."""
from pathlib import Path
from unicodedata import normalize
import reportlab
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

FONT_DIR = Path(reportlab.__file__).parent / 'fonts'
pdfmetrics.registerFont(TTFont('Hkp3c', str(FONT_DIR / 'Vera.ttf')))
pdfmetrics.registerFont(TTFont('Hkp3cBold', str(FONT_DIR / 'VeraBd.ttf')))
W, H = A4

def text(value):
    value = normalize('NFC', str('' if value is None else value)).translate(str.maketrans({'‑':'-', '–':'-', '—':'-', ' ':' '}))
    if any(ord(c) not in pdfmetrics.getFont('Hkp3c').face.charWidths and c not in '\n\r\t' for c in value):
        raise ValueError('unsupported-character')
    return value

def draw_supplement_page(c, h, form, patient_name, plan_date):
    """Draw and finish one review page. h is the structured plan.hkp dictionary."""
    if form not in ('3c', '3d') or len(h.get('findings', [])) > 12 or len(h.get('bema', [])) > 24:
        raise ValueError('field-overflow')
    # Page 2 is independently drawn using the A4 sample's image bounds
    # [76,135]-[579,845] on the 85-dpi reference raster of Anlage 14a p. 4.
    def px(value):
        return (value-76)*W/503

    def py(value):
        return H-(value-135-(11 if form == '3d' else 0))*H/710

    def box2(left,top,right,bottom,fill=False):
        c.setLineWidth(.55)
        c.rect(px(left),py(bottom),px(right)-px(left),py(top)-py(bottom),stroke=not fill,fill=fill)

    def line2(left,top,right,bottom):
        c.setLineWidth(.45)
        c.line(px(left),py(top),px(right),py(bottom))

    def label2(value,left,baseline,size=8,bold=False):
        c.setFont('Hkp3cBold' if bold else 'Hkp3c',size)
        c.drawString(px(left),py(baseline),text(value))

    def fit2(value,left,baseline,right,size=8,field='Angabe'):
        value = text(value).strip()
        if '\n' in value or '\r' in value or pdfmetrics.stringWidth(value,'Hkp3c',size) > px(right)-px(left):
            raise ValueError('field-overflow')
        c.setFont('Hkp3c',size)
        c.drawString(px(left),py(baseline),value)

    c.setFillColor(colors.HexColor('#9b1c1c'))
    c.setFont('Hkp3cBold',9)
    c.drawCentredString(W/2,H-16,'PRÜFEXEMPLAR - KEIN AMTLICHER VORDRUCK')
    c.setFillColor(colors.black)
    patient_line = text((patient_name or 'Person nicht erfasst') + (' · HKP vom ' + plan_date if plan_date else ''))
    if '\n' in patient_line or '\r' in patient_line or pdfmetrics.stringWidth(patient_line,'Hkp3c',8) > W-80:
        raise ValueError('field-overflow')
    c.setFont('Hkp3c',8)
    c.drawCentredString(W/2,H-27,patient_line)
    c.setFillColor(colors.HexColor('#f0f0f0'))
    for band in [(121,218,535,234),(121,333,535,350),(121,513,535,530)]:
        box2(*band,fill=True)
    c.setFillColor(colors.black)
    label2('Ergänzende Angaben für private Zusatzversicherung',125,182,10.5,True)
    label2('Bei Bestehen einer privaten Zusatzversicherung zum Zahnersatz sind der Versicherung zwecks',125,199,7.3)
    label2('Abklärung der Kostenbeteiligung neben ' + ('Seite 1' if form == '3c' else 'den Vorseiten') +
           ' auch diese Seite und der Anhang vorzulegen.',125,209,7.3)
    label2(('VI.' if form == '3c' else 'VII.') + ' Weitere Angaben',125,231,8,True)
    box2(125,235,530,329)
    details = h.get('additionalDetails') or {}
    codes = set(details.get('codes') or [])
    entries = [
        ('01','Unfall oder Unfallfolgen / Berufskrankheit',131,246),('02','SER',341,246),
        ('05','Immediatversorgung OK',131,262),('06','Immediatversorgung UK',341,262),
        ('03','Interimsversorgung OK',131,278),('04','Interimsversorgung UK',341,278),
        ('08','Unbrauchbare Prothese/Brücke/Krone OK',131,294),('09','Unbrauchbare Prothese/Brücke/Krone UK',341,294),
        ('07','NEM',131,319),
    ]
    for code,description,left,baseline in entries:
        box2(left,baseline-6,left+6,baseline)
        if code in codes:
            label2('X',left+.4,baseline-.4,6.2,True)
        label2(description,left+10,baseline,7)
    for code,key,left in [('08','upperAge',143),('09','lowerAge',353)]:
        label2('Alter ca.',left,307,6.8)
        age = details.get(key) if code in codes else None
        fit2('' if age is None else age,left+35,307,left+55,6.8,'Alter')
        line2(left+34,309,left+57,309)
        label2('Jahre',left+61,307,6.8)

    label2(('VII.' if form == '3c' else 'VIII.') + ' Befunde für Festzuschüsse',125,346,8,True)
    box2(125,351,530,509)
    line2(125,363,530,363)
    for divider in (208,464):
        line2(divider,351,divider,509)
    label2('Befund-Nr.',129,360,7,True)
    label2('Zahn/Gebiet',212,360,7,True)
    label2('Anzahl',484,360,7,True)
    for index,row in enumerate(h['findings']):
        baseline = 373 + index*11
        fit2(row['number'],129,baseline,204,7.5,'Befundnummer')
        fit2(', '.join(row['regions']),212,baseline,460,7.5,'Zahn/Gebiet')
        fit2(row['count'],484,baseline,526,7.5,'Befundanzahl')

    label2(('VIII.' if form == '3c' else 'IX.') + ' Kostenplanung',125,527,8,True)
    for left,right,divider in [(125,309,244),(347,530,466)]:
        box2(left,531,right,687)
        line2(left,543,right,543)
        line2(divider,531,divider,687)
        label2('BEMA-Nr.',left+4,540,7,True)
        label2('Anzahl',divider+17,540,7,True)
    for index,row in enumerate(h['bema']):
        left,divider,right = (125,244,309) if index < 12 else (347,466,530)
        baseline = 553 + (index % 12)*11
        fit2(row['number'],left+4,baseline,divider-4,7.5,'BEMA-Nummer')
        fit2(row['count'],divider+17,baseline,right-4,7.5,'BEMA-Anzahl')
    c.setFillColor(colors.HexColor('#9b1c1c'))
    c.setFont('Hkp3cBold',8)
    c.drawCentredString(W/2,12,'PRÜFEXEMPLAR - NICHT ZUR VERWENDUNG')
    c.showPage()
