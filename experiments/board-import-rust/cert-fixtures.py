"""Additional synthetic boundaries. Never use production/customer workbooks."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED, ZIP_STORED
import struct
import warnings
import fixtures as f

f.ROOT = Path(__file__).parent / "cert-fixtures"
f.ROOT.mkdir(exist_ok=True)
header = '<row r="1">'+f.inline("A1","Item")+f.inline("B1","Value")+'</row>'
item = '<row r="2">'+f.inline("A2","Item")+f.inline("B2","Value")+'</row>'
small = header+item

def one(name, rows=small, **kw):
    f.workbook(name,[("Sheet1",rows)],**kw)

one("capacity-20000-records",f.dense(20000,2))
one("reject-source-rows",f.dense(20070,2))
one("capacity-256-columns",f.dense(2,256))
one("reject-257-columns",f.dense(2,257))
one("capacity-cell-131072",header+'<row r="2">'+f.inline("A2","Cell")+f.inline("B2","x"*131072)+'</row>')
one("reject-cell-131073",header+'<row r="2">'+f.inline("A2","Cell")+f.inline("B2","x"*131073)+'</row>')
f.workbook("capacity-20-worksheets",[(f"Sheet{i}",small) for i in range(20)])
f.workbook("reject-21-worksheets",[(f"Sheet{i}",small) for i in range(21)])
for n in (100000,100001):
    one(("capacity" if n==100000 else "reject")+f"-{n}-shared-strings",shared=f'<sst xmlns="{f.NS}">'+('<si><t>x</t></si>'*n)+'</sst>')
one("reject-invalid-xml", header+'<row r="2"><c r="A2"><v>7</row>')
one("reject-empty-worksheet","")
one("reject-invalid-row",header+item.replace('r="2"','r="-1"',1))
one("reject-unsafe-cell-address",header+item.replace('r="B2"','r="B0"'))
(f.ROOT/"reject-invalid-zip.xlsx").write_bytes(b"not a ZIP workbook")
(f.ROOT/"reject-empty-file.xlsx").write_bytes(b"")
(f.ROOT/"reject-over-8mib.xlsx").write_bytes(b"x"*(8*1024*1024+1))

def rewrite(name, transform=None, extra=None):
    with ZipFile(f.ROOT/"capacity-20-worksheets.xlsx") as base, ZipFile(f.ROOT/f"{name}.xlsx","w",ZIP_DEFLATED) as out:
        for info in base.infolist():
            data=base.read(info)
            new=transform(info.filename,data) if transform else data
            if new is not None:
                out.writestr(info.filename,new)
        if extra:
            for path,data in extra: out.writestr(path,data)

rewrite("reject-missing-workbook",lambda p,d:None if p=="xl/workbook.xml" else d)
rewrite("reject-missing-rels",lambda p,d:None if p=="xl/_rels/workbook.xml.rels" else d)
rewrite("reject-external-relationship",lambda p,d:d.replace(b'Target="worksheets/sheet1.xml"',b'Target="worksheets/sheet1.xml" TargetMode="External"') if p.endswith("workbook.xml.rels") else d)
rewrite("reject-doctype",lambda p,d:b'<!DOCTYPE workbook [<!ENTITY foo "bar">]>'+d if p=="xl/workbook.xml" else d)
rewrite("reject-traversal",extra=[("../outside.xml",b"x")])
with warnings.catch_warnings():
    warnings.simplefilter("ignore",UserWarning)
    rewrite("reject-duplicate-entry",extra=[("xl/workbook.xml",b"duplicate")])
rewrite("reject-aggregate-xml-limit",extra=[("large.xml",b"x"*(24*1024*1024-500)),("also.xml",b"x"*1000)])
rewrite("reject-entry-xml-limit",extra=[("large.xml",b"x"*(24*1024*1024+1))])
rewrite("reject-zip-entry-count",extra=[(f"extra{i}.xml",b"") for i in range(301)])
# Stored workbook bytes, mutate payload and local metadata independently.
with ZipFile(f.ROOT/"capacity-20-worksheets.xlsx") as base, ZipFile(f.ROOT/"stored-reference.xlsx","w",ZIP_STORED) as out:
    for name in base.namelist():out.writestr(name,base.read(name))
stored=bytearray((f.ROOT/"stored-reference.xlsx").read_bytes())
with ZipFile(f.ROOT/"stored-reference.xlsx") as z:
    offset=z.getinfo("xl/workbook.xml").header_offset
    n,e=struct.unpack_from("<HH",stored,offset+26)
    data_offset=offset+30+n+e
bad=bytearray(stored);bad[data_offset]^=1
(f.ROOT/"reject-crc.xlsx").write_bytes(bad)
bad=bytearray(stored);bad[offset+14]^=1
(f.ROOT/"reject-local-crc.xlsx").write_bytes(bad)
bad=bytearray(stored);bad[offset+30]^=1
(f.ROOT/"reject-local-name.xlsx").write_bytes(bad)
print("CERT FIXTURES",len(list(f.ROOT.glob("*.xlsx"))))
# Exact accepted archive budgets, using unreferenced padding to isolate limits.
with ZipFile(f.ROOT/"stored-reference.xlsx") as base:
    entries=[(info.filename,base.read(info)) for info in base.infolist()]
    total=sum(len(data) for _,data in entries)
    count=len(entries)
rewrite("capacity-24mib-expanded",extra=[("padding.xml",b"x"*(24*1024*1024-total))])
rewrite("capacity-300-zip-entries",extra=[(f"padding{i}.xml",b"") for i in range(300-count)])
def stored_budget(path,pad):
    with ZipFile(path,"w",ZIP_STORED) as out:
        for name,data in entries:out.writestr(name,data)
        out.writestr("padding.xml",b"x"*pad)
exact=f.ROOT/"capacity-8mib-file.xlsx"
stored_budget(exact,0)
padding=8*1024*1024-exact.stat().st_size
stored_budget(exact,padding)
assert exact.stat().st_size==8*1024*1024
print("TOTAL CERT FIXTURES",len(list(f.ROOT.glob("*.xlsx"))))
# Almost the entire expanded XML budget is actual referenced worksheet data.
# This is intentionally larger than the 240,000-cell benchmark.
one("capacity-dense-14000x30",f.dense(14000,30))
with ZipFile(f.ROOT/"capacity-dense-14000x30.xlsx") as z:
    expanded=sum(info.file_size for info in z.infolist())
    assert 23*1024*1024 < expanded <= 24*1024*1024,expanded
    print("DENSE NEAR CAPACITY EXPANDED BYTES",expanded)

# Independent post-certification stress cases: keep the original 56 fixture
# directories/counts, thresholds and pacing unchanged. All variants are within
# the existing expanded-size limit and differ only in late malformed markup.
extra_root = Path(__file__).parent / "cert-malformed-tail"
extra_root.mkdir(exist_ok=True)
for extra_name, invalid_tail in [
    ("late-duplicate-attribute", b'<row r="14002"><c r="A14002" r="B14002"/></row>'),
    ("late-mismatched-xml", b'<row r="14002"><c></row></c>'),
    ("late-undeclared-prefix", b'<row r="14002"><unbound:c r="A14002"/></row>'),
]:
    destination = extra_root / (extra_name + ".xlsx")
    with ZipFile(f.ROOT / "capacity-dense-14000x30.xlsx") as original, ZipFile(destination, "w", ZIP_DEFLATED) as out:
        for entry in original.infolist():
            data = original.read(entry.filename)
            if entry.filename == "xl/worksheets/sheet1.xml":
                marker = b"</sheetData>"
                assert data.count(marker) == 1
                data = data.replace(marker, invalid_tail + marker)
            out.writestr(entry.filename, data)
    with ZipFile(destination) as workbook:
        expanded = sum(info.file_size for info in workbook.infolist())
        assert 23 * 1024 * 1024 < expanded <= 24 * 1024 * 1024, expanded
        assert destination.stat().st_size <= 8 * 1024 * 1024
        print("CERT EXTRA MALFORMED", extra_name, "expanded", expanded)
