"""Bridge exact old predicate coverage to fresh base: only remove duplicate rail repeat and old third arm."""
from pathlib import Path
p=Path('scripts/cp-crm-02d21-qualification-generated.py');s=p.read_text()
def one(a,b):
 global s
 assert s.count(a)==1,a
 s=s.replace(a,b)
one('for p in (1,2) for a in arms]','for p in (1,) for a in arms]')
one('  for p in (1,2):','  for p in (1,):')
p.with_name('cp-crm-02d24-functional-generated.py').write_text(s)
