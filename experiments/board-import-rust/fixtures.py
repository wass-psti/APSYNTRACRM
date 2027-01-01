"""Synthetic workbooks only. No company data or external files."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from xml.sax.saxutils import escape

ROOT = Path(__file__).parent / "fixtures"
ROOT.mkdir(exist_ok=True)
NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"

def col(n):
    result = ""
    while n:
        n, rem = divmod(n - 1, 26)
        result = chr(65 + rem) + result
    return result

def inline(addr, value):
    return f'<c r="{addr}" t="inlineStr"><is><t xml:space="preserve">{escape(value)}</t></is></c>'

def dense(rows, width):
    result = []
    for r in range(rows + 1):
        cells = []
        for c in range(width):
            addr = f"{col(c + 1)}{r + 1}"
            if r == 0:
                cells.append(inline(addr, f"Field {c}"))
            elif c == 0:
                cells.append(inline(addr, f"Item {r}"))
            elif c % 4 == 0:
                cells.append(f'<c r="{addr}"><v>{r*c}</v></c>')
            elif c % 4 == 1:
                cells.append(f'<c r="{addr}" t="b"><v>{r%2}</v></c>')
            elif c % 4 == 2:
                cells.append(inline(addr, "2026-12-31"))
            else:
                cells.append(inline(addr, "Cebu & Manila — ñ"))
        result.append(f'<row r="{r+1}">' + "".join(cells) + "</row>")
    return "".join(result)

def workbook(name, sheets, *, styles=None, shared=None, date1904=False):
    path = ROOT / f"{name}.xlsx"
    declarations, relationships, types = [], [], []
    with ZipFile(path, "w", ZIP_DEFLATED) as z:
        for i, (label, rows) in enumerate(sheets, 1):
            declarations.append(f'<sheet name="{label}" sheetId="{i}" r:id="rId{i}"/>')
            relationships.append(f'<Relationship Id="rId{i}" Type="{REL}/worksheet" Target="worksheets/sheet{i}.xml"/>')
            types.append(f'<Override PartName="/xl/worksheets/sheet{i}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>')
            z.writestr(f"xl/worksheets/sheet{i}.xml", f'<worksheet xmlns="{NS}"><sheetData>{rows}</sheetData></worksheet>')
        if styles:
            z.writestr("xl/styles.xml", styles)
            relationships.append(f'<Relationship Id="rIdStyles" Type="{REL}/styles" Target="styles.xml"/>')
            types.append('<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>')
        if shared:
            z.writestr("xl/sharedStrings.xml", shared)
            relationships.append(f'<Relationship Id="rIdShared" Type="{REL}/sharedStrings" Target="sharedStrings.xml"/>')
            types.append('<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>')
        z.writestr("xl/workbook.xml", f'<workbook xmlns="{NS}" xmlns:r="{REL}"><workbookPr date1904="{int(date1904)}"/><sheets>{"".join(declarations)}</sheets></workbook>')
        z.writestr("xl/_rels/workbook.xml.rels", '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + "".join(relationships) + '</Relationships>')
        z.writestr("_rels/.rels", f'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="{REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>')
        z.writestr("[Content_Types].xml", '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+"".join(types)+'</Types>')
    print(name, path.stat().st_size)

workbook("dense-1000x10", [("Sheet1", dense(1000, 10))])
workbook("dense-8000x30", [("Sheet1", dense(8000, 30))])
workbook("multi-sheet", [("First", dense(25, 10)), ("Second", dense(40, 6))])
header = '<row r="1">'+inline("A1","Item")+inline("B1","Value")+'</row>'
workbook("sparse", [("Sheet1", header+'<row r="4">'+inline("A4","Item")+inline("C4","Tail")+'</row>')])
workbook("shared-rich", [("Sheet1", header+'<row r="2"><c r="A2" t="s"><v>0</v></c><c r="B2" t="s"><v>1</v></c></row>')], shared=f'<sst xmlns="{NS}" count="2" uniqueCount="2"><si><t>Shared</t></si><si><r><t>Rich </t></r><r><t>Text</t></r></si></sst>')
workbook("cached-formula", [("Sheet1", header+'<row r="2">'+inline("A2","Formula")+'<c r="B2"><f>1+2</f><v>3</v></c></row>')])
workbook("uncached-formula", [("Sheet1", header+'<row r="2">'+inline("A2","Formula")+'<c r="B2"><f>1+2</f></c></row>')])
styles=f'<styleSheet xmlns="{NS}"><cellXfs count="2"><xf numFmtId="0" xfId="0"/><xf numFmtId="14" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>'
for mode in (False, True):
    workbook(f"date-{1904 if mode else 1900}", [("Sheet1", header+'<row r="2">'+inline("A2","Date")+'<c r="B2" s="1"><v>45000</v></c></row>')], styles=styles, date1904=mode)
# Lexical values, Unicode, rich runs, explicit empty vs sparse, formula caches.
workbook("lexical-unicode", [("Sheet1", header+'<row r="2">'+inline("A2","  ñ 東京 🚀 & < >  ")+'<c r="B2"><v>001.2300</v></c><c r="D2" t="inlineStr"><is><r><t>  left </t></r><rPh sb="0" eb="2"><t>IGNORE</t></rPh><r><t> right  </t></r></is></c><c r="E2"/></row>')])
workbook("formula-variants", [("Sheet1", header+'<row r="2">'+inline("A2","Uncached")+'<c r="B2"><f>SUM(1,2)</f></c><c r="C2" t="str"><f>"A"</f><v>A</v></c><c r="D2"><f>0</f><v/></c></row>')])
datetime_styles=f'<styleSheet xmlns="{NS}"><numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy-mm-dd hh:mm:ss.000"/></numFmts><cellXfs count="4"><xf numFmtId="0"/><xf numFmtId="22"/><xf numFmtId="20"/><xf numFmtId="164"/></cellXfs></styleSheet>'
workbook("datetime-variants", [("Sheet1", header+'<row r="2">'+inline("A2","Time")+'<c r="B2" s="1"><v>61.5</v></c><c r="C2" s="2"><v>0.5</v></c><c r="D2" s="3"><v>45000.123456</v></c><c r="E2" t="d"><v>2026-12-31T12:34:56.123Z</v></c></row>')], styles=datetime_styles)
workbook("date1904-zero", [("Sheet1", header+'<row r="2">'+inline("A2","Date")+'<c r="B2" s="1"><v>0</v></c></row>')], styles=styles, date1904=True)
for name,value in [("reject-serial60","60"),("reject-serial0","0"),("reject-negative-serial","-1")]:
    workbook(name, [("Sheet1", header+'<row r="2">'+inline("A2","Date")+f'<c r="B2" s="1"><v>{value}</v></c></row>')],styles=styles)
workbook("reject-invalid-iso", [("Sheet1",header+'<row r="2">'+inline("A2","Date")+'<c r="B2" t="d"><v>2026-02-30</v></c></row>')])
workbook("reject-external-formula", [("Sheet1",header+'<row r="2">'+inline("A2","External")+'<c r="B2"><f>[external.xlsx]Sheet1!A1</f><v>1</v></c></row>')])
workbook("reject-error-cell", [("Sheet1",header+'<row r="2">'+inline("A2","Error")+'<c r="B2" t="e"><v>#REF!</v></c></row>')])
workbook("reject-duplicate-cell", [("Sheet1",header+'<row r="2">'+inline("A2","First")+inline("A2","Second")+'</row>')])
workbook("reject-shared-index", [("Sheet1",header+'<row r="2">'+inline("A2","Index")+'<c r="B2" t="s"><v>9</v></c></row>')])
workbook("reject-boolean", [("Sheet1",header+'<row r="2">'+inline("A2","Bool")+'<c r="B2" t="b"><v>2</v></c></row>')])
