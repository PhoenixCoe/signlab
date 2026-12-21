import json, sys
from playwright.sync_api import sync_playwright
items = json.load(open(sys.argv[1])); cols = int(sys.argv[3]); cw = int(sys.argv[4]); ch = int(sys.argv[5])
cells = ''.join(f'<figure><div>{i["svg"]}</div><figcaption>{i["name"]} · {round(i["w"])} × {round(i["h"])} {i.get("u","mm")}</figcaption></figure>' for i in items)
html = f'<style>body{{margin:0;padding:16px;background:#cfd6dc;display:grid;grid-template-columns:repeat({cols},{cw}px);gap:14px;font:600 14px sans-serif;color:#12313a}}figure{{margin:0;text-align:center}}div{{height:{ch}px;display:flex;align-items:center;justify-content:center}}svg{{max-width:{cw}px;max-height:{ch}px;width:100%;height:100%}}figcaption{{padding-top:6px}}</style>{cells}'
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': cols*(cw+14)+18, 'height': 200})
    pg.set_content(html); pg.screenshot(path=sys.argv[2], full_page=True); b.close()
