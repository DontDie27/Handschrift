#!/usr/bin/env python3
"""Erzeugt css/designs.css aus einer kompakten Beschreibung der Designs.

Jedes Design: Variablen für hell und dunkel + eigene Regeln (gelten in beiden Modi und nutzen
die Variablen). Glassmorphism ist das Grund-Design in style.css und braucht hier nichts.
Aufruf: python3 tools/build-designs.py
"""
from pathlib import Path

# Gemeinsame Regeln für alle Designs außer Glas: kein Farbverlauf-Hintergrund, kein Weichzeichner
COMMON = """
.bg { background: var(--bg-paint, var(--bg)); }
.topbar, .bottom-nav { -webkit-backdrop-filter: none; backdrop-filter: none; background: var(--bar); }
.btn.primary, .segmented button.active, .brand-mark, #progress-bar { background: var(--primary-bg); color: var(--primary-ink); }
.tab.active { background: var(--primary-bg); color: var(--primary-ink); border-color: transparent; }
.card { box-shadow: var(--card-shadow); border: var(--card-border); border-radius: var(--radius); }
.btn, .icon-btn, .tab, .tile, .chip { box-shadow: var(--btn-shadow); }
.btn.primary { box-shadow: var(--btn-shadow); }
.bottom-nav { box-shadow: var(--card-shadow); border: var(--card-border); }
.nav-item[aria-current="page"] { background: var(--accent-soft); color: var(--accent); }
.badge { background: var(--accent); color: var(--badge-ink, #fff); }
"""

DESIGNS = {
  'flat': dict(
    light=dict(bg='#eef2f7', glass='#ffffff', glass_strong='#ffffff', glass_edge='#e3e8ef', glass_line='#e3e8ef',
               field='#f3f6fa', text='#1f2a37', muted='#6b7787', accent='#2d7ff9', accent_2='#2d7ff9', accent_soft='rgba(45,127,249,.12)',
               done='#e3f7ea', done_line='#34c26b', pad_bg='#ffffff', primary_bg='#2d7ff9', primary_ink='#ffffff',
               card_shadow='none', card_border='0', btn_shadow='none', bar='#ffffff', radius='10px'),
    dark=dict(bg='#1b2230', glass='#242d3d', glass_strong='#242d3d', glass_edge='#354153', glass_line='#354153',
              field='#2c3647', text='#eef2f8', muted='#9aa6b8', accent='#4c9aff', accent_2='#4c9aff', accent_soft='rgba(76,154,255,.16)',
              done='rgba(52,194,107,.18)', done_line='#34c26b', pad_bg='#202838', primary_bg='#4c9aff', primary_ink='#0c1524', bar='#242d3d'),
    rules="""
.btn, .icon-btn, .tab, .tile, .chip, .segmented, select, input, textarea, .settings-group, .scan-mode, .pad-options { border-color: transparent; background: var(--field); }
.btn.primary { border-color: transparent; }
.bottom-nav { border-radius: 16px; }
.nav-item { border-radius: 10px; }
.tile.done { background: var(--done); border-color: var(--done-line); }
.tile.partial { background: color-mix(in srgb, var(--done) 50%, transparent); border-color: var(--done-line); }
""",
  ),
  'neu': dict(
    light=dict(bg='#e4e8ee', glass='#e4e8ee', glass_strong='#e4e8ee', glass_edge='transparent', glass_line='#d3d9e2',
               field='#e4e8ee', text='#3a4252', muted='#7c8597', accent='#5a6cf0', accent_2='#5a6cf0', accent_soft='rgba(90,108,240,.10)',
               done='#dde9e3', done_line='#7cc29a', pad_bg='#eef1f5', primary_bg='#e4e8ee', primary_ink='#5a6cf0',
               hi='#ffffff', lo='#bcc3cf', bar='#e4e8ee', card_border='0', radius='22px'),
    dark=dict(bg='#262a33', glass='#262a33', glass_strong='#262a33', glass_edge='transparent', glass_line='#333844',
              field='#262a33', text='#dfe3ea', muted='#98a0ae', accent='#8a96ff', accent_2='#8a96ff', accent_soft='rgba(138,150,255,.12)',
              done='#2a3a33', done_line='#5fae84', pad_bg='#2b2f38', primary_bg='#262a33', primary_ink='#8a96ff',
              hi='#343a46', lo='#15171d', bar='#262a33'),
    rules="""
:root { --card-shadow: 9px 9px 18px var(--lo), -9px -9px 18px var(--hi); --btn-shadow: 4px 4px 9px var(--lo), -4px -4px 9px var(--hi); }
.btn, .icon-btn, .tab, .tile, .chip, .segmented, .settings-group, .scan-mode, .pad-options, .preset-save input, .profile-select { border-color: transparent; background: var(--bg); }
select, input, textarea, .preview-frame, .progress { border-color: transparent; background: var(--bg); box-shadow: inset 4px 4px 8px var(--lo), inset -4px -4px 8px var(--hi); }
.settings-group, .scan-mode, .pad-options { box-shadow: 6px 6px 12px var(--lo), -6px -6px 12px var(--hi); }
.btn:active:not(:disabled), .btn[aria-pressed="true"], .tab.active, .segmented button.active, .tile.current, .nav-item[aria-current="page"] {
  box-shadow: inset 4px 4px 8px var(--lo), inset -4px -4px 8px var(--hi); background: var(--bg); color: var(--accent); }
.btn.primary { font-weight: 700; }
.tile.done { box-shadow: inset 3px 3px 6px var(--lo), inset -3px -3px 6px var(--hi); background: var(--bg); color: #3aa36f; }
.segmented { box-shadow: inset 3px 3px 6px var(--lo), inset -3px -3px 6px var(--hi); }
.segmented button { box-shadow: none; }
#progress-bar { background: var(--accent); }
.brand-mark { box-shadow: 3px 3px 6px var(--lo), -3px -3px 6px var(--hi); }
#pad { border-color: transparent; box-shadow: inset 5px 5px 10px var(--lo), inset -5px -5px 10px var(--hi); }
.topbar { border-bottom: 0; box-shadow: 0 6px 12px -6px var(--lo); }
""",
  ),
  'skeuo': dict(
    light=dict(bg='#e9dfc9', glass='#fbf7ec', glass_strong='#fbf7ec', glass_edge='#d9cdb3', glass_line='#d9cdb3',
               field='#fffdf6', text='#3b2f22', muted='#7a6a55', accent='#8a5a2b', accent_2='#8a5a2b', accent_soft='rgba(138,90,43,.14)',
               done='#e4efd6', done_line='#7f9f55', pad_bg='#fffdf6',
               primary_bg='linear-gradient(#6c9be0, #2f5fae)', primary_ink='#ffffff',
               card_shadow='0 1px 0 #fff inset, 0 2px 4px rgba(60,40,10,.18), 0 10px 24px rgba(60,40,10,.14)', card_border='1px solid #d4c6a8',
               btn_shadow='inset 0 1px 0 #fff, 0 1px 2px rgba(60,40,10,.3)',
               bg_paint='repeating-linear-gradient(45deg, rgba(120,90,40,.035) 0 2px, transparent 2px 6px), #e9dfc9',
               bar='linear-gradient(#7a4a2a, #5a3318)', bar_ink='#f6e7cc', radius='8px'),
    dark=dict(bg='#2b2118', glass='#3a2d21', glass_strong='#3a2d21', glass_edge='#57442f', glass_line='#57442f',
              field='#44352a', text='#f1e6d2', muted='#c3b096', accent='#e0a96a', accent_2='#e0a96a', accent_soft='rgba(224,169,106,.16)',
              done='#3a4a2c', done_line='#8fb35f', pad_bg='#f7f1e3',
              card_shadow='0 1px 0 rgba(255,255,255,.06) inset, 0 2px 6px rgba(0,0,0,.5)', card_border='1px solid #57442f',
              btn_shadow='inset 0 1px 0 rgba(255,255,255,.08), 0 1px 2px rgba(0,0,0,.6)',
              bg_paint='repeating-linear-gradient(90deg, rgba(0,0,0,.08) 0 3px, transparent 3px 11px), linear-gradient(#33271c, #2b2118)',
              bar='linear-gradient(#4a2c17, #2f1b0d)', bar_ink='#f6e7cc'),
    rules="""
h2, h3, .brand { font-family: Georgia, "Times New Roman", serif; }
.btn, .icon-btn, .tab, .chip, .segmented { background: linear-gradient(#fdfbf6, #e7dfcf); border-color: #b9ab90; color: #3b2f22; }
.btn.primary { border-color: #24508f; text-shadow: 0 -1px 0 rgba(0,0,0,.3); }
.btn:active:not(:disabled) { box-shadow: inset 0 2px 4px rgba(60,40,10,.35); }
select, input, textarea { box-shadow: inset 0 2px 3px rgba(60,40,10,.18); border-color: #c8b995; }
.topbar { color: var(--bar-ink); border-bottom: 2px solid #3d220f; box-shadow: 0 3px 8px rgba(0,0,0,.3); outline: 1px dashed rgba(246,231,204,.45); outline-offset: -5px; }
.bottom-nav { outline: 1px dashed rgba(246,231,204,.5); outline-offset: -5px; border: 1px solid #3d220f; }
.nav-item { color: #e9d6b4; }
.nav-item[aria-current="page"] { background: rgba(246,231,204,.18); color: #fff; }
.brand-mark { background: linear-gradient(#f3e3c3, #d6bd8f); color: #5a3318; }
.settings-group, .scan-mode, .pad-options { background: #fffdf6; border-color: #d9cdb3; }
#pad { box-shadow: inset 0 0 0 1px #d9cdb3, 0 2px 6px rgba(60,40,10,.2); }
@media (prefers-color-scheme: dark) { :root[data-design="skeuo"]:not([data-theme="light"]) :is(.btn, .icon-btn, .tab, .chip, .segmented) { background: linear-gradient(#5a4635, #45352a); border-color: #6d5640; color: #f1e6d2; }
  :root[data-design="skeuo"]:not([data-theme="light"]) :is(.settings-group, .scan-mode, .pad-options) { background: #44352a; border-color: #57442f; } }
:root[data-design="skeuo"][data-theme="dark"] :is(.btn, .icon-btn, .tab, .chip, .segmented) { background: linear-gradient(#5a4635, #45352a); border-color: #6d5640; color: #f1e6d2; }
:root[data-design="skeuo"][data-theme="dark"] :is(.settings-group, .scan-mode, .pad-options) { background: #44352a; border-color: #57442f; }
""",
  ),
  'minimal': dict(
    light=dict(bg='#ffffff', glass='#ffffff', glass_strong='#ffffff', glass_edge='#ececec', glass_line='#ececec',
               field='#ffffff', text='#111111', muted='#7a7a7a', accent='#111111', accent_2='#111111', accent_soft='#f1f1f1',
               done='#f3f3f3', done_line='#111111', pad_bg='#ffffff', primary_bg='#111111', primary_ink='#ffffff',
               card_shadow='none', card_border='1px solid #ececec', btn_shadow='none', bar='#ffffff', radius='4px'),
    dark=dict(bg='#0e0e0e', glass='#0e0e0e', glass_strong='#0e0e0e', glass_edge='#262626', glass_line='#262626',
              field='#0e0e0e', text='#f2f2f2', muted='#8c8c8c', accent='#f2f2f2', accent_2='#f2f2f2', accent_soft='#1d1d1d',
              done='#1a1a1a', done_line='#f2f2f2', pad_bg='#141414', primary_bg='#f2f2f2', primary_ink='#0e0e0e', badge_ink='#0e0e0e',
              card_border='1px solid #262626', bar='#0e0e0e'),
    rules="""
.btn, .icon-btn, .tab, .tile, .chip, .segmented, select, input, textarea, .settings-group, .scan-mode, .pad-options { border-radius: 4px; background: transparent; }
.tab, .segmented, .segmented button, .nav-item, .bottom-nav { border-radius: 4px; }
.small-title { letter-spacing: .14em; font-weight: 600; }
h2 { font-weight: 600; letter-spacing: -.02em; }
.topbar { border-bottom: 1px solid var(--line); }
.bottom-nav { border: 1px solid var(--line); }
.nav-item[aria-current="page"] { background: transparent; color: var(--text); text-decoration: underline; text-underline-offset: 4px; }
.brand-mark { border-radius: 2px; }
.tile.done { background: var(--done); border-color: var(--done-line); }
.tile.partial { background: color-mix(in srgb, var(--done) 50%, transparent); border-color: var(--done-line); }
""",
  ),
  'brutal': dict(
    light=dict(bg='#fffdf2', glass='#ffffff', glass_strong='#ffffff', glass_edge='#000000', glass_line='#000000',
               field='#ffffff', text='#000000', muted='#333333', accent='#ff3b30', accent_2='#ff3b30', accent_soft='#fff3a3',
               done='#b8f5c4', done_line='#000000', pad_bg='#ffffff', primary_bg='#ffe600', primary_ink='#000000',
               bk='#000000', card_shadow='6px 6px 0 var(--bk)', card_border='3px solid var(--bk)', btn_shadow='3px 3px 0 var(--bk)', bar='#ffe600', radius='0px'),
    dark=dict(bg='#111111', glass='#1b1b1b', glass_strong='#1b1b1b', glass_edge='#f5f5f5', glass_line='#f5f5f5',
              field='#1b1b1b', text='#ffffff', muted='#cfcfcf', accent='#ff6b5e', accent_2='#ff6b5e', accent_soft='#3b3600',
              done='#1f4d2a', done_line='#f5f5f5', pad_bg='#ffffff', primary_bg='#ffe600', primary_ink='#000000',
              bk='#f5f5f5', bar='#1b1b1b'),
    rules="""
body { font-family: ui-monospace, "SFMono-Regular", Menlo, Consolas, "Liberation Mono", "Courier New", monospace; }
h2, .small-title, .brand { text-transform: uppercase; letter-spacing: .04em; }
h2 { font-weight: 800; }
.btn, .icon-btn, .tab, .tile, .chip, .segmented, select, input, textarea, .settings-group, .scan-mode, .pad-options, #pad, .preview-frame, .variant-thumb {
  border: 2px solid var(--bk); border-radius: 0; }
.tab, .segmented, .segmented button, .nav-item, .bottom-nav, .icon-btn, .brand-mark { border-radius: 0; }
.btn:active:not(:disabled) { transform: translate(3px, 3px); box-shadow: none; }
.btn.primary, .tab.active, .segmented button.active { font-weight: 800; }
.topbar { border-bottom: 3px solid var(--bk); color: #000; }
.bottom-nav { border: 3px solid var(--bk); }
.nav-item { color: var(--text); }
.nav-item[aria-current="page"] { background: var(--primary-bg); color: #000; }
#progress-bar { background: var(--accent); }
.progress { border: 2px solid var(--bk); height: 10px; border-radius: 0; }
.nav-item { font-size: .6rem; letter-spacing: -.03em; }
.preview-head { flex-wrap: wrap; }
@media (prefers-color-scheme: dark) { :root[data-design="brutal"]:not([data-theme="light"]) .topbar { color: #fff; } }
:root[data-design="brutal"][data-theme="dark"] .topbar { color: #fff; }
""",
  ),
  'hand': dict(
    light=dict(bg='#fdfaf1', glass='#fffdf6', glass_strong='#fffdf6', glass_edge='#2b2b2b', glass_line='rgba(43,43,43,.35)',
               field='#fffdf6', text='#2b2b2b', muted='#5f5a50', accent='#2b59c3', accent_2='#2b59c3', accent_soft='rgba(255,216,77,.45)',
               done='rgba(120,200,120,.25)', done_line='#2b2b2b', pad_bg='#fffdf6', primary_bg='#ffd84d', primary_ink='#2b2b2b',
               ink='#2b2b2b', card_shadow='2px 3px 0 rgba(0,0,0,.18)', card_border='2px solid var(--ink)', btn_shadow='1px 2px 0 rgba(0,0,0,.18)',
               bg_paint='repeating-linear-gradient(transparent 0 27px, rgba(80,120,200,.16) 27px 28px), #fdfaf1', bar='#fdfaf1', radius='18px'),
    dark=dict(bg='#22302a', glass='rgba(255,255,255,.035)', glass_strong='#22302a', glass_edge='#ece8dc', glass_line='rgba(236,232,220,.35)',
              field='rgba(255,255,255,.04)', text='#f1ede2', muted='#c6c0b1', accent='#8fc1ff', accent_2='#8fc1ff', accent_soft='rgba(247,215,116,.25)',
              done='rgba(140,220,140,.2)', done_line='#ece8dc', pad_bg='#fffdf6', primary_bg='#f7d774', primary_ink='#222222',
              ink='#ece8dc', card_shadow='none', btn_shadow='none',
              bg_paint='radial-gradient(120% 80% at 50% 0%, #2a3a33, #1c2621)', bar='#22302a'),
    rules="""
body { font-family: "Segoe Print", "Bradley Hand", "Chalkboard SE", "Comic Sans MS", "Comic Neue", casual, cursive; }
.card { border-radius: 255px 18px 225px 18px / 18px 225px 18px 255px; }
.btn, .icon-btn, .tab, .chip, .segmented, select, input, textarea, .settings-group, .scan-mode, .pad-options, .tile, .variant-thumb {
  border: 2px solid var(--ink); border-radius: 255px 12px 225px 12px / 12px 225px 12px 255px; }
.segmented button, .nav-item { border-radius: 255px 10px 225px 10px / 10px 225px 10px 255px; }
.bottom-nav { border-radius: 255px 24px 225px 24px / 24px 225px 24px 255px; border: 2px solid var(--ink); }
.topbar { border-bottom: 2px solid var(--ink); }
#pad { border: 2px solid var(--ink); border-radius: 22px 8px 18px 10px / 10px 18px 8px 22px; }
.brand-mark { border: 2px solid var(--ink); border-radius: 50% 40% 55% 45%; }
.btn:hover:not(:disabled) { transform: rotate(-.6deg); }
.progress { border: 2px solid var(--ink); height: 10px; }
.tile, .chip, .scan-item span, .pad-head strong { font-family: inherit; }
""",
  ),
}

def block(selector, vars_):
    lines = [f"  --{k.replace('_', '-')}: {v};" for k, v in vars_.items() if k != 'radius']
    if 'radius' in vars_: lines.append(f"  --radius: {vars_['radius']};")
    return f"{selector} {{\n" + "\n".join(lines) + "\n}\n"

def scope(rules, name):
    """Regeln auf das Design beschränken (Selektoren vor jede Regel setzen)."""
    out = []
    for raw in rules.strip().split('\n'):
        line = raw
        if line.startswith('@media') or line.startswith(':root[') or line.startswith(' ') or not line.strip() or line.startswith('}'):
            out.append(line); continue
        sel, rest = line.split('{', 1)
        if sel.strip() == ':root':
            out.append(f':root[data-design="{name}"] {{' + rest); continue
        sels = [s.strip() for s in sel.split(',')]
        out.append(', '.join(f':root[data-design="{name}"] {s}' for s in sels) + ' {' + rest)
    return '\n'.join(out) + '\n'

def scope_multiline(rules, name):
    # Mehrzeilige Selektorlisten zusammenführen, damit scope() sie Zeile für Zeile verarbeiten kann
    merged, buf = [], ''
    for line in rules.strip().split('\n'):
        if buf:
            buf += ' ' + line.strip()
            if '{' in line: merged.append(buf); buf = ''
            continue
        if line.rstrip().endswith(',') and '{' not in line and not line.startswith('@') and not line.startswith(' '):
            buf = line.rstrip(); continue
        merged.append(line)
    return scope('\n'.join(merged), name)

out = ["/* Automatisch erzeugt von tools/build-designs.py – nicht von Hand bearbeiten. */\n",
       "/* Designs: Glassmorphism ist das Grund-Design (style.css). Auswahl: <html data-design=\"…\">. */\n"]
for name, d in DESIGNS.items():
    out.append(f"\n/* ================= {name} ================= */\n")
    out.append(block(f':root[data-design="{name}"]', d['light']))
    dark = {**d['light'], **d['dark']}
    out.append("@media (prefers-color-scheme: dark) {\n" + block(f':root[data-design="{name}"]:not([data-theme="light"])', dark).replace('\n', '\n  ').rstrip() + "\n}\n")
    out.append(block(f':root[data-design="{name}"][data-theme="dark"]', dark))
    out.append(scope(COMMON, name))
    out.append(scope_multiline(d['rules'], name))
Path(__file__).resolve().parent.parent.joinpath('css/designs.css').write_text(''.join(out))
print('css/designs.css geschrieben')
