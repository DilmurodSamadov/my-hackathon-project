from sqlalchemy import text
from .analytics_service import get_purchases_data
from ..database import PROJECT_ROOT, get_db_path
import sqlite3

def load_public_lots():
    with sqlite3.connect(get_db_path(), timeout=15) as con:
        con.executescript((PROJECT_ROOT/'data'/'AssetGuard_OpenData.sql').read_text(encoding='utf-8'))

def public_lots(db):
    old = get_purchases_data(db)
    links = {p['lot_no']: p for p in old['items']}
    items = []
    for row in db.execute(text('SELECT * FROM ag_public_lots_v1 ORDER BY source_id DESC, lot_no')).mappings():
        item = dict(row)
        match = links.get(item['lot_no'], {})
        item.update(linked_assets_count=match.get('linked_assets_count',0),
                    link_note=match.get('link_note','Bog‘lanmagan'))
        items.append(item)
    compare = [p for p in items if p['initial_uzs'] is not None]
    initial = sum(p['initial_uzs'] for p in compare)
    actual = sum(p['paid_uzs'] for p in compare)
    return dict(items=items,total=len(items),disclaimer=old['disclaimer'],
                totals=dict(lot_count=len(items),paid_uzs=sum(p['paid_uzs'] for p in items),
                            comparable_count=len(compare),initial_uzs=initial,
                            comparable_paid_uzs=actual,difference_uzs=initial-actual))
