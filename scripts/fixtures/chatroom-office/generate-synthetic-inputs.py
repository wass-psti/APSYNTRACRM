from pathlib import Path
from xml.sax.saxutils import escape
r=Path('input')
ns='''xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:presentation="urn:oasis:names:tc:opendocument:xmlns:presentation:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0"'''
def flat(name,kind,body,styles=''):
    mime='application/vnd.oasis.opendocument.'+kind
    doc='<?xml version="1.0" encoding="UTF-8"?><office:document '+ns+' office:version="1.2" office:mimetype="'+mime+'">'+styles+'<office:body>'+body+'</office:body></office:document>'
    (r/name).write_text(doc)
styles='<office:automatic-styles><style:style style:name="Heading" style:family="paragraph"><style:text-properties fo:font-size="24pt" fo:font-weight="bold" fo:color="#224488"/></style:style><style:style style:name="Break" style:family="paragraph"><style:paragraph-properties fo:break-before="page"/></style:style></office:automatic-styles>'
flat('word.fodt','text','<office:text><text:p text:style-name="Heading">CP-OFFICE-WORD</text:p><text:p>Document qualification alpha</text:p><text:p text:style-name="Break">CP-WORD-PAGE-TWO</text:p></office:text>',styles)
def cell(x):
    return '<table:table-cell office:value-type="string"><text:p>'+escape(x)+'</text:p></table:table-cell>'
def sheet(name,rows):
    return '<table:table table:name="'+name+'"><table:table-column table:style-name="Wide" table:number-columns-repeated="2"/>'+''.join('<table:table-row>'+''.join(cell(x) for x in row)+'</table:table-row>' for row in rows)+'</table:table>'
flat('sheet.fods','spreadsheet','<office:spreadsheet>'+sheet('Costs',[['CP-OFFICE-XLS','Amount'],['Synthetic material','12345']])+sheet('Second',[['CP-XLS-SHEET-TWO','67890']])+'</office:spreadsheet>','<office:automatic-styles><style:style style:name="Wide" style:family="table-column"><style:table-column-properties style:column-width="6cm"/></style:style></office:automatic-styles>')
def slide(name,content):
    return '<draw:page draw:name="'+name+'" draw:master-page-name="Default"><draw:frame svg:x="2cm" svg:y="2cm" svg:width="20cm" svg:height="4cm"><draw:text-box><text:p>'+content+'</text:p></draw:text-box></draw:frame></draw:page>'
pstyles='<office:automatic-styles><style:page-layout style:name="Page"><style:page-layout-properties fo:page-width="28cm" fo:page-height="21cm" style:print-orientation="landscape"/></style:page-layout></office:automatic-styles><office:master-styles><style:master-page style:name="Default" style:page-layout-name="Page"/></office:master-styles>'
flat('slides.fodp','presentation','<office:presentation>'+slide('First','CP-OFFICE-PPT')+slide('Second','CP-PPT-SLIDE-TWO')+'</office:presentation>',pstyles)
(r/'rich.rtf').write_text(r'{\rtf1\ansi\deff0{\fonttbl{\f0 Liberation Sans;}}\f0\fs36\b CP-OFFICE-RTF\b0\par\fs24 Rich document alpha\page CP-RTF-PAGE-TWO\par}')
